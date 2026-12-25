/**
 * Orchestriert die Claude-Calls für einen Recap:
 *   - 1× Titel
 *   - 1× Fun-Fact (gruppenweit)
 *   - n× persönlicher Kommentar (einer pro Mitglied, parallel)
 *
 * Modell: Umgebungsvariable ANTHROPIC_MODEL, Standard claude-haiku-5-5
 * (siehe lib/ai/model.ts; schnell, günstig, ausreichend kreativ).
 * Prompt-Caching: System-Prompts werden mit `cache_control: ephemeral`
 * markiert. Bei vielen Mitgliedern greift der Cache sofort → kostet fast nix.
 *
 * Das Modul schreibt die Ergebnisse direkt in ein `RecapInput` zurück
 * (`headline_title`, `fun_fact`, `members[*].personal_comment`).
 *
 * Fehler: Wenn ein einzelner Member-Call fehlschlägt oder der
 * ANTHROPIC_API_KEY fehlt, fallen wir auf einen harmlosen statischen Text
 * zurück statt den ganzen Recap zu kippen. Das PDF soll IMMER generierbar sein.
 */

import type Anthropic from "@anthropic-ai/sdk";
import { aiClient, aiModel } from "@/lib/ai/model";
import type { RecapInput, RecapMember } from "./types";
import {
  FUN_FACT_SYSTEM_PROMPT,
  PERSONAL_COMMENT_SYSTEM_PROMPT,
  TITLE_SYSTEM_PROMPT,
  buildGroupUserMessage,
  buildMemberUserMessage,
  insertMemberName,
} from "./prompts";

const MAX_TOKENS_TITLE = 40;
const MAX_TOKENS_FUNFACT = 80;
const MAX_TOKENS_MEMBER = 120;
/** Höchstzahl persönlicher Modellsätze je Rückblick. */
export const MAX_MODEL_COMMENTS = 30;

/**
 * Gemeinsamer Client mit 10 s Zeitlimit und ohne Wiederholungen: Hängt die
 * API, greift je Aufruf der Textbaustein, statt die ganze Route ins
 * 60-Sekunden-Limit laufen zu lassen.
 */
function getClient(): Anthropic | null {
  return aiClient();
}

/**
 * Extrahiert die erste Text-Block-Antwort; trimmt umschließende Zeichen,
 * die Claude gelegentlich doch ausgibt (Backticks, Anführungszeichen).
 */
function extractText(response: Anthropic.Message): string {
  for (const block of response.content) {
    if (block.type === "text") {
      return cleanModelLine(block.text);
    }
  }
  return "";
}

/**
 * Nur die erste Zeile zählt, und Selbstkommentare des Modells fliegen raus
 * („Hinweis: Der Satz hat 152 Zeichen …“). Sonst landen sie im Rückblick.
 */
export function cleanModelLine(raw: string): string {
  const firstLine = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  const withoutMeta = firstLine.split(/\s*\(?\b(?:Hinweis|Anmerkung|Notiz|Note|Erklärung)\s*:/i)[0] ?? "";
  return withoutMeta
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    // Gedankenstriche zwischen Satzteilen werden zum Komma; Bereiche wie "1–2" bleiben lesbar.
    .replace(/\s[–—]\s/g, ", ")
    .replace(/(\d)[–—](\d)/g, "$1 bis $2")
    .replace(/[–—]/g, "-")
    .trim();
}

/**
 * Ein abgeschnittener Satz (Token-Grenze) wird auf den letzten vollständigen
 * gekürzt. Ohne vollständigen Satz bleibt nichts, dann greift der Textbaustein.
 */
export function completeSentence(text: string): string {
  const t = text.trim();
  if (/[.!?…]$/.test(t)) return t;
  const lastEnd = Math.max(t.lastIndexOf(". "), t.lastIndexOf("! "), t.lastIndexOf("? "));
  return lastEnd > 0 ? t.slice(0, lastEnd + 1) : "";
}

interface CallArgs {
  client: Anthropic;
  system: string;
  user: string;
  maxTokens: number;
}

async function callClaude({ client, system, user, maxTokens }: CallArgs): Promise<string> {
  const response = await client.messages.create({
    model: aiModel(),
    max_tokens: maxTokens,
    system: [
      {
        type: "text",
        text: system,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: user }],
  });
  return extractText(response);
}

// ---------------------------------------------------------------------------
// Fallbacks (wenn API fehlt oder fehlschlägt)
// ---------------------------------------------------------------------------

function fallbackTitle(input: RecapInput): string {
  return `${input.period.short_label_de}: Der Rückblick`;
}

function fallbackFunFact(input: RecapInput): string {
  const peak = input.stats.peak_day;
  if (peak) {
    const day = parseInt(peak.date.slice(-2), 10);
    return `Am ${day}. wart ihr besonders aktiv: ${peak.coffees} Tassen an diesem Tag.`;
  }
  return `Zusammen ${input.stats.total_coffees} Tassen. Die Maschine dankt.`;
}

function fallbackMemberComment(m: RecapMember): string {
  if (m.coffees === 0) {
    return `${m.name}, du hast diesen Zeitraum ohne eine einzige Tasse überstanden. Respekt.`;
  }
  if (m.archetype === "supply_hero") {
    return `${m.name}, dein Einkaufs-Beitrag hält die Runde am Laufen. Danke fürs Mitdenken.`;
  }
  return `${m.name}, ${m.coffees === 1 ? "eine Tasse" : `${m.coffees} Tassen`} in diesem Zeitraum. Solide.`;
}

// ---------------------------------------------------------------------------
// Haupt-Funktion
// ---------------------------------------------------------------------------

/** Rückblick ganz ohne Modell: feste Textbausteine. Kostet nichts und gelingt immer. */
export function enrichRecapWithFallbacks(input: RecapInput): RecapInput {
  return {
    ...input,
    headline_title: fallbackTitle(input),
    fun_fact: fallbackFunFact(input),
    members: input.members.map((m) => ({
      ...m,
      personal_comment: fallbackMemberComment(m),
    })),
  };
}

/** true, wenn ein Modell erreichbar ist (API-Key gesetzt). */
export function recapModelAvailable(): boolean {
  return getClient() !== null;
}

export async function enrichRecapWithClaude(input: RecapInput): Promise<RecapInput> {
  const client = getClient();

  if (!client) {
    // kein API-Key → alle Felder mit Fallbacks füllen, trotzdem ein PDF liefern
    return enrichRecapWithFallbacks(input);
  }

  const groupUserMessage = buildGroupUserMessage(input);

  // Gruppen-Calls parallel
  const [titleResult, funFactResult] = await Promise.allSettled([
    callClaude({
      client,
      system: TITLE_SYSTEM_PROMPT,
      user: groupUserMessage,
      maxTokens: MAX_TOKENS_TITLE,
    }),
    callClaude({
      client,
      system: FUN_FACT_SYSTEM_PROMPT,
      user: groupUserMessage,
      maxTokens: MAX_TOKENS_FUNFACT,
    }),
  ]);

  const headline_title =
    titleResult.status === "fulfilled" && titleResult.value
      ? titleResult.value
      : fallbackTitle(input);
  const funFactText = funFactResult.status === "fulfilled" ? completeSentence(funFactResult.value) : "";
  const fun_fact = funFactText || fallbackFunFact(input);

  // Persönliche Kommentare – parallel für alle Mitglieder
  const activeDrinkers = input.members.filter((m) => m.coffees > 0);
  const avgCoffees =
    activeDrinkers.length > 0
      ? activeDrinkers.reduce((a, b) => a + b.coffees, 0) / activeDrinkers.length
      : 0;

  // Kostenbremse: persönliche Sätze vom Modell nur für Mitglieder, die im Zeitraum
  // getrunken haben, und höchstens für die MAX_MODEL_COMMENTS fleißigsten.
  // Alle übrigen bekommen den festen Textbaustein.
  const withModel = new Set(
    [...input.members]
      .filter((m) => m.coffees > 0)
      .sort((a, b) => b.coffees - a.coffees)
      .slice(0, MAX_MODEL_COMMENTS)
      .map((m) => m.id),
  );

  const memberResults = await Promise.allSettled(
    input.members.map((m) =>
      !withModel.has(m.id)
        ? Promise.resolve(null)
        : callClaude({
            client,
            system: PERSONAL_COMMENT_SYSTEM_PROMPT,
            user: buildMemberUserMessage(m, avgCoffees, input.stats.total_coffees, input.period.label_de),
            maxTokens: MAX_TOKENS_MEMBER,
          }),
    ),
  );

  const enrichedMembers: RecapMember[] = input.members.map((m, i) => {
    const res = memberResults[i];
    const sentence = res.status === "fulfilled" && res.value ? completeSentence(res.value) : "";
    const text = sentence ? insertMemberName(sentence, m.name) : fallbackMemberComment(m);
    return { ...m, personal_comment: text };
  });

  return {
    ...input,
    headline_title,
    fun_fact,
    members: enrichedMembers,
  };
}
