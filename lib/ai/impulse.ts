/**
 * Tagesimpuls (SPEC 2.6): ein freundlicher Satz zur Lage der Kasse.
 *
 * Erst rechnen, dann formulieren: Das Modell bekommt ausschließlich Zahlen
 * (keine Namen von Personen oder Kassen) und formuliert daraus einen Satz.
 *
 * Kostenbremse: höchstens EIN Modellaufruf je Kasse und Tag. Das sichert die
 * Tabelle ai_cache ab (Primärschlüssel group_id + kind + day): Nur wer die
 * Zeile für heute anlegen konnte, darf das Modell aufrufen. Ohne API-Key oder
 * ohne Tabelle gibt es den festen Textbaustein und keinen Aufruf.
 */

import { supabaseService } from "@/lib/supabase/server";
import { aiClient, aiModel, berlinDay, firstText } from "./model";

export interface ImpulseFacts {
  coffees_today: number;
  coffees_7d: number;
  active_members: number;
  open_tasks: number;
  /** null = unbekannt */
  beans_days_left: number | null;
  /** 1 = Montag … 7 = Sonntag */
  weekday: number;
}

const KIND = "impulse";
const IMPULSE_MAX_TOKENS = 90;
const IMPULSE_MAX_CHARS = 180;

/** Fester Textbaustein, wenn kein Modell zur Verfügung steht. */
export function fallbackImpulse(f: ImpulseFacts): string {
  const parts: string[] = [];
  if (f.coffees_today === 0) parts.push("Heute ist noch kein Kaffee eingetragen");
  else if (f.coffees_today === 1) parts.push("Heute steht schon eine Tasse auf der Liste");
  else parts.push(`Heute stehen schon ${f.coffees_today} Tassen auf der Liste`);

  if (f.open_tasks === 1) parts.push("in der Putzbörse wartet eine Aufgabe");
  else if (f.open_tasks > 1) parts.push(`in der Putzbörse warten ${f.open_tasks} Aufgaben`);
  else if (f.beans_days_left !== null && f.beans_days_left <= 5) parts.push("die Bohnen gehen langsam zur Neige");

  return parts.join(", ") + ".";
}

/** Räumt die Modellantwort auf: eine Zeile, keine Anführungszeichen, keine Gedankenstriche. */
export function sanitizeImpulse(raw: string): string | null {
  let text = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'`„“”«»]+|["'`„“”«»]+$/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .trim();
  // Emoji und andere Piktogramme entfernen
  text = text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
  if (text.length < 8) return null;
  if (text.length > IMPULSE_MAX_CHARS) {
    const cut = text.slice(0, IMPULSE_MAX_CHARS);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    text = end > 40 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "") + ".";
  }
  return text;
}

export const IMPULSE_SYSTEM_PROMPT = `Du schreibst für die digitale Kaffeekasse "Kaffeekumpel" einen einzigen Satz,
der die Lage der Kasse heute freundlich zusammenfasst.

Regeln:
- Deutsch, Ihr-Form oder neutral, warm und knapp, höchstens 140 Zeichen.
- Genau ein Satz. Keine Aufzählung, kein Emoji, keine Anführungszeichen.
- Keine Gedankenstriche. Nutze Komma oder Punkt.
- Verwende nur Zahlen aus dem JSON. Erfinde nichts dazu, nenne keine Namen.
- Kein Werbeton, keine Aufforderung zum Kaufen.

Eingabe: JSON mit coffees_today, coffees_7d, active_members, open_tasks,
beans_days_left (null = unbekannt), weekday (1 = Montag).

Gib nur den Satz aus.`;

/** Nutzernachricht: ausschließlich Kennzahlen, keine Namen. */
export function buildImpulseUserMessage(f: ImpulseFacts): string {
  return JSON.stringify({
    coffees_today: f.coffees_today,
    coffees_7d: f.coffees_7d,
    active_members: f.active_members,
    open_tasks: f.open_tasks,
    beans_days_left: f.beans_days_left,
    weekday: f.weekday,
  });
}

async function generateAndStore(groupId: string, day: string, facts: ImpulseFacts): Promise<void> {
  const client = aiClient();
  if (!client) return;
  const sb = supabaseService();
  try {
    const response = await client.messages.create({
      model: aiModel(),
      max_tokens: IMPULSE_MAX_TOKENS,
      system: IMPULSE_SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildImpulseUserMessage(facts) }],
    });
    const text = sanitizeImpulse(firstText(response));
    await sb
      .from("ai_cache")
      .update({ payload: text ? { status: "ready", text } : { status: "empty" } })
      .eq("group_id", groupId)
      .eq("kind", KIND)
      .eq("day", day);
  } catch (err) {
    console.warn("[impulse] Modellaufruf fehlgeschlagen:", err instanceof Error ? err.message : err);
    // Zeile bleibt als "pending" stehen: heute kein zweiter Versuch (Kostenbremse).
    await sb
      .from("ai_cache")
      .update({ payload: { status: "failed" } })
      .eq("group_id", groupId)
      .eq("kind", KIND)
      .eq("day", day)
      .then(
        () => undefined,
        () => undefined,
      );
  }
}

/**
 * Liefert den Satz für heute. Blockiert nie auf das Modell: Beim ersten Abruf
 * des Tages kommt der Textbaustein zurück und die Formulierung wird über
 * `schedule` (in Next.js: `after`) nachgelagert erzeugt; spätere Abrufe lesen
 * sie aus dem Zwischenspeicher.
 */
export async function getDailyImpulse(
  groupId: string,
  facts: ImpulseFacts,
  now: Date,
  schedule: (job: () => Promise<void>) => void,
): Promise<string> {
  const fallback = fallbackImpulse(facts);
  if (!process.env.ANTHROPIC_API_KEY) return fallback;

  try {
    const sb = supabaseService();
    const day = berlinDay(now);
    const { data, error } = await sb
      .from("ai_cache")
      .select("payload")
      .eq("group_id", groupId)
      .eq("kind", KIND)
      .eq("day", day)
      .maybeSingle();
    if (error) return fallback; // Tabelle fehlt o. Ä.: kein Modellaufruf ohne Kostenbremse
    if (data) {
      const text = (data.payload as { text?: unknown } | null)?.text;
      return typeof text === "string" && text.length > 0 ? text : fallback;
    }
    // Noch kein Eintrag für heute: Zeile anlegen = Recht auf den einen Aufruf.
    const { error: claimError } = await sb
      .from("ai_cache")
      .insert({ group_id: groupId, kind: KIND, day, payload: { status: "pending" } });
    if (!claimError) {
      try {
        schedule(() => generateAndStore(groupId, day, facts));
      } catch {
        // Außerhalb eines Request-Kontexts: heute bleibt es beim Textbaustein.
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}
