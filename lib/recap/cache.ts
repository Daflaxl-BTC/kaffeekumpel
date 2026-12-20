/**
 * Kostenbremse für den Rückblick.
 *
 * Die Texte des Rückblicks (Titel, Fun Fact, persönliche Kommentare) kommen vom
 * Sprachmodell. Ohne Bremse würde jeder Abruf mehrere Modellaufrufe auslösen,
 * und die App öffnet den Rückblick als Karte. Deshalb gilt wie beim Tagesimpuls:
 * höchstens EIN Durchlauf je Kasse, Zeitraum und Tag. Das sichert die Tabelle
 * ai_cache ab (Primärschlüssel group_id + kind + day): Nur wer die Zeile für
 * heute anlegen konnte, darf das Modell aufrufen. Alle weiteren Abrufe des Tages
 * bekommen die gespeicherten Texte; die Zahlen im Rückblick bleiben aktuell.
 *
 * Ohne Tabelle oder bei einem Fehler gibt es die festen Textbausteine und
 * keinen Modellaufruf: lieber ein schlichter Rückblick als offene Kosten.
 */

import { supabaseService } from "@/lib/supabase/server";
import { berlinDay } from "@/lib/ai/model";
import {
  cleanModelLine,
  completeSentence,
  enrichRecapWithClaude,
  enrichRecapWithFallbacks,
  recapModelAvailable,
} from "./generate";
import type { RecapInput, RecapPeriod } from "./types";

/** Höchstzahl Rückblicke mit Modelltexten je Tag, über alle Kassen zusammen. */
export const RECAP_MODEL_RUNS_PER_DAY = 200;

export interface RecapTexts {
  headline_title: string;
  fun_fact: string;
  /** Persönlicher Kommentar je Mitglied (Schlüssel: Mitglieds-ID). */
  comments: Record<string, string>;
}

/** Schlüssel in ai_cache.kind, höchstens 40 Zeichen: "recap:month:2026-12". */
export function recapCacheKind(period: RecapPeriod, ref: string): string {
  return `recap:${period}:${ref}`;
}

export function pickRecapTexts(recap: RecapInput): RecapTexts {
  const comments: Record<string, string> = {};
  for (const m of recap.members) {
    if (m.personal_comment) comments[m.id] = m.personal_comment;
  }
  return { headline_title: recap.headline_title, fun_fact: recap.fun_fact, comments };
}

/** Liest gespeicherte Texte tolerant. Alles außer einem fertigen Eintrag ergibt null. */
export function parseRecapTexts(payload: unknown): RecapTexts | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (p.status !== "ready") return null;
  if (typeof p.headline_title !== "string" || typeof p.fun_fact !== "string") return null;
  const comments: Record<string, string> = {};
  if (p.comments && typeof p.comments === "object" && !Array.isArray(p.comments)) {
    for (const [id, text] of Object.entries(p.comments as Record<string, unknown>)) {
      if (typeof text === "string" && text.length > 0) comments[id] = text;
    }
  }
  return { headline_title: p.headline_title, fun_fact: p.fun_fact, comments };
}

/**
 * Setzt gespeicherte Texte auf frische Zahlen. Wer seit dem Speichern neu
 * dazugekommen ist, bekommt den Textbaustein; leere Texte ebenso.
 */
export function applyRecapTexts(base: RecapInput, texts: RecapTexts): RecapInput {
  const fallback = enrichRecapWithFallbacks(base);
  return {
    ...base,
    headline_title: texts.headline_title || fallback.headline_title,
    // Auch Gespeichertes säubern: Ältere Einträge können noch Selbstkommentare des Modells tragen.
    fun_fact: completeSentence(cleanModelLine(texts.fun_fact)) || fallback.fun_fact,
    members: fallback.members.map((m) => {
      const stored = texts.comments[m.id];
      const cleaned = stored ? completeSentence(cleanModelLine(stored)) : "";
      return { ...m, personal_comment: cleaned || m.personal_comment };
    }),
  };
}

function monthIndex(isoDay: string): number {
  return Number.parseInt(isoDay.slice(0, 4), 10) * 12 + Number.parseInt(isoDay.slice(5, 7), 10) - 1;
}

/**
 * Erlaubte Zeiträume: vom Monat (oder Jahr), in dem die Kasse entstand, bis
 * heute. So lässt sich die Kostenbremse nicht über beliebig viele erfundene
 * Monate umgehen.
 */
export function isRecapRefAllowed(period: RecapPeriod, ref: string, groupCreatedAt: Date, now: Date): boolean {
  const created = berlinDay(groupCreatedAt);
  const today = berlinDay(now);
  if (period === "year") {
    if (!/^\d{4}$/.test(ref)) return false;
    const y = Number.parseInt(ref, 10);
    return y >= Number.parseInt(created.slice(0, 4), 10) && y <= Number.parseInt(today.slice(0, 4), 10);
  }
  const m = /^(\d{4})-(\d{2})$/.exec(ref);
  if (!m) return false;
  const month = Number.parseInt(m[2]!, 10);
  if (month < 1 || month > 12) return false;
  const idx = monthIndex(`${m[1]}-${m[2]}-01`);
  return idx >= monthIndex(created) && idx <= monthIndex(today);
}

/**
 * Standardzeitraum ohne Angabe: der letzte abgeschlossene Monat bzw. das
 * Vorjahr. Gab es die Kasse da noch nicht, der Monat bzw. das Jahr ihrer Gründung.
 */
export function defaultRecapRef(period: RecapPeriod, groupCreatedAt: Date, now: Date): string {
  const created = berlinDay(groupCreatedAt);
  const today = berlinDay(now);
  if (period === "year") {
    const prev = Number.parseInt(today.slice(0, 4), 10) - 1;
    return String(Math.max(prev, Number.parseInt(created.slice(0, 4), 10)));
  }
  const idx = Math.max(monthIndex(today) - 1, monthIndex(created));
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Texte für den Rückblick: aus dem Zwischenspeicher, sonst einmal am Tag vom Modell. */
export async function enrichRecapCached(
  base: RecapInput,
  groupId: string,
  period: RecapPeriod,
  ref: string,
  now: Date = new Date(),
): Promise<RecapInput> {
  const fallback = () => enrichRecapWithFallbacks(base);
  if (!recapModelAvailable()) return fallback();

  try {
    const sb = supabaseService();
    const kind = recapCacheKind(period, ref);
    const day = berlinDay(now);

    const { data, error } = await sb
      .from("ai_cache")
      .select("payload")
      .eq("group_id", groupId)
      .eq("kind", kind)
      .eq("day", day)
      .maybeSingle();
    if (error) return fallback(); // Tabelle fehlt o. Ä.: kein Modellaufruf ohne Kostenbremse
    if (data) {
      const texts = parseRecapTexts(data.payload);
      // "pending" oder "failed": heute kein zweiter Versuch.
      return texts ? applyRecapTexts(base, texts) : fallback();
    }

    // Tagesbudget über alle Kassen: Viele frisch angelegte Kassen dürfen die Modellkosten
    // nicht treiben. Ist es aufgebraucht, gibt es heute die festen Textbausteine.
    const { count: runsToday, error: countError } = await sb
      .from("ai_cache")
      .select("group_id", { count: "exact", head: true })
      .like("kind", "recap:%")
      .eq("day", day);
    if (countError) return fallback();
    if ((runsToday ?? 0) >= RECAP_MODEL_RUNS_PER_DAY) {
      console.warn("[recap] Tagesbudget für Modellaufrufe erreicht:", runsToday);
      return fallback();
    }

    // Noch kein Eintrag für heute: Zeile anlegen = Recht auf den einen Durchlauf.
    const { error: claimError } = await sb
      .from("ai_cache")
      .insert({ group_id: groupId, kind, day, payload: { status: "pending" } });
    if (claimError) return fallback(); // Jemand anderes erzeugt gerade.

    // Texte von gestern und davor braucht niemand mehr.
    await sb.from("ai_cache").delete().eq("group_id", groupId).eq("kind", kind).lt("day", day);

    try {
      const enriched = await enrichRecapWithClaude(base);
      await sb
        .from("ai_cache")
        .update({ payload: { status: "ready", ...pickRecapTexts(enriched) } })
        .eq("group_id", groupId)
        .eq("kind", kind)
        .eq("day", day);
      return enriched;
    } catch (err) {
      console.warn("[recap] Modellaufruf fehlgeschlagen:", err instanceof Error ? err.message : err);
      await sb
        .from("ai_cache")
        .update({ payload: { status: "failed" } })
        .eq("group_id", groupId)
        .eq("kind", kind)
        .eq("day", day);
      return fallback();
    }
  } catch {
    return fallback();
  }
}
