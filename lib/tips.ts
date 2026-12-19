/**
 * Tipp-Karten der Kasse (SPEC 3, Feld `tips`). Reine Funktion: Die Statistik
 * entsteht im Code, ein Modell formuliert höchstens den Tagesimpuls.
 *
 * Empfehlungslinks erscheinen nur im passenden Moment (Bohnen knapp,
 * Reinigen oder Entkalken fällig) und nie mit einem Anreiz verknüpft.
 */

import type { ApiTask } from "@/lib/bounty/types";
import type { BeanForecast } from "@/lib/insights/forecast";
import { forecastSentence } from "@/lib/insights/forecast";
import type { CoffeeSlot } from "@/lib/insights/planner";
import { plannerSentence } from "@/lib/insights/planner";
import { AMAZON_DISCLOSURE, type Recommendation } from "@/lib/affiliate";

export type TipKind = "forecast" | "planner" | "care" | "impulse" | "affiliate";

export interface Tip {
  id: string;
  kind: TipKind;
  title: string;
  body: string;
  cta_label: string | null;
  cta_url: string | null;
  sponsored: boolean;
  /**
   * Additiv zu SPEC 3: Pflichthinweis, der zusammen mit der Karte angezeigt
   * werden muss (derzeit der Amazon-Partner-Satz), sonst null.
   */
  disclosure: string | null;
}

export const MAX_TIPS = 5;

export interface TipsInput {
  /** Basisadresse ohne Slash am Ende, z. B. https://kaffeekumpel.eu */
  appUrl: string;
  slug: string;
  tasks: ApiTask[];
  forecast: BeanForecast | null;
  bestSlot: CoffeeSlot | null;
  /** Feste Kaffeezeiten als Satz ("Feste Kaffeezeit: werktags um 9:30 Uhr"); gewinnt gegen die übliche Zeit. */
  fixedTimesSentence?: string | null;
  /** https-Adresse des Kalenderabos. */
  calendarUrl?: string | null;
  impulse: string | null;
  recommendations: Recommendation[];
}

function absolute(appUrl: string, path: string): string {
  return `${appUrl.replace(/\/+$/, "")}${path}`;
}

function affiliateTip(
  id: string,
  title: string,
  body: string,
  rec: Recommendation | undefined,
  appUrl: string,
): Tip | null {
  if (!rec) return null;
  return {
    id,
    kind: "affiliate",
    title,
    body,
    cta_label: `Bei ${rec.partner_label} ansehen`,
    cta_url: absolute(appUrl, rec.href),
    sponsored: rec.sponsored,
    disclosure: rec.partner === "amazon" && rec.sponsored ? AMAZON_DISCLOSURE : null,
  };
}

export function buildTips(input: TipsInput): Tip[] {
  const tips: Tip[] = [];
  const rec = (category: Recommendation["category"]) => input.recommendations.find((r) => r.category === category);
  const due = (kind: ApiTask["kind"]) =>
    input.tasks.find((t) => t.kind === kind && (t.state === "open" || t.state === "assigned" || t.state === "claimed"));

  if (input.impulse) {
    tips.push({
      id: "impulse",
      kind: "impulse",
      title: "Heute an der Maschine",
      body: input.impulse,
      cta_label: null,
      cta_url: null,
      sponsored: false,
      disclosure: null,
    });
  }

  const beansLow = input.forecast && (input.forecast.status === "low" || input.forecast.status === "empty");
  if (input.forecast && beansLow) {
    const sentence = forecastSentence(input.forecast);
    if (sentence) {
      tips.push({
        id: "beans_low",
        kind: "forecast",
        title: "Bohnen werden knapp",
        body: sentence,
        cta_label: null,
        cta_url: null,
        sponsored: false,
        disclosure: null,
      });
    }
    const t = affiliateTip(
      "affiliate_beans",
      "Nachschub gesucht?",
      "Eine Auswahl an Bohnen findest du hier.",
      rec("beans"),
      input.appUrl,
    );
    if (t) tips.push(t);
  }

  const descale = due("descale");
  if (descale) {
    tips.push({
      id: "care_descale",
      kind: "care",
      title: "Entkalken steht an",
      body: "Bitte nach der Anleitung des Herstellers vorgehen und nur passenden Entkalker verwenden.",
      cta_label: null,
      cta_url: null,
      sponsored: false,
      disclosure: null,
    });
    const t = affiliateTip(
      "affiliate_descaler",
      "Entkalker zur Hand?",
      "Falls keiner mehr im Schrank steht.",
      rec("descaler"),
      input.appUrl,
    );
    if (t) tips.push(t);
  }

  if (due("weekly")) {
    const t = affiliateTip(
      "affiliate_cleaning_tabs",
      "Reinigungstabletten noch da?",
      "Für die Reinigung der Brühgruppe.",
      rec("cleaning_tabs"),
      input.appUrl,
    );
    if (t) tips.push(t);
  }

  if (input.fixedTimesSentence || input.bestSlot) {
    tips.push({
      id: "coffee_time",
      kind: "planner",
      title: "Kaffeerunde",
      body: input.fixedTimesSentence ?? plannerSentence(input.bestSlot!),
      cta_label: "In den Kalender",
      cta_url: input.calendarUrl ?? absolute(input.appUrl, `/api/v1/groups/${input.slug}/planner.ics`),
      sponsored: false,
      disclosure: null,
    });
  }

  return tips.slice(0, MAX_TIPS);
}
