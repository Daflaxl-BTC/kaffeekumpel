/**
 * Gemeinsame Claude-Anbindung für kleine Hinweise (SPEC 2.6).
 * Modell über ANTHROPIC_MODEL, Standard laut Spezifikation "claude-haiku-5-5".
 * Ohne ANTHROPIC_API_KEY gibt es keinen Client; Aufrufer nutzen dann Textbausteine.
 */

import Anthropic from "@anthropic-ai/sdk";

export const DEFAULT_MODEL = "claude-haiku-5-5";
/** Obergrenze für Hinweise laut SPEC 2.6. */
export const MAX_HINT_TOKENS = 300;

export function aiModel(env: Record<string, string | undefined> = process.env): string {
  const v = env.ANTHROPIC_MODEL?.trim();
  return v && /^[A-Za-z0-9._:-]{3,80}$/.test(v) ? v : DEFAULT_MODEL;
}

export function aiClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  return new Anthropic({ apiKey: key, timeout: 10_000, maxRetries: 0 });
}

export function firstText(response: Anthropic.Message): string {
  for (const block of response.content) {
    if (block.type === "text") return block.text;
  }
  return "";
}

/** Kalendertag in Europe/Berlin als YYYY-MM-DD (Schlüssel für ai_cache.day). */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
