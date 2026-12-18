/**
 * Geheimer Link für das Kalenderabo. Kalenderprogramme können sich nicht
 * anmelden, deshalb trägt die Adresse selbst das Geheimnis: ein Kennwort, das
 * aus der Kasse und dem Servergeheimnis abgeleitet wird. Wer den Link nicht
 * hat, kann ihn nicht erraten; in der Datenbank steht nichts dazu.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL, siteUrl } from "@/lib/site";

const TOKEN_LENGTH = 24;

export function feedToken(groupId: string, secret: string | undefined = process.env.SESSION_SECRET): string {
  if (!secret) throw new Error("SESSION_SECRET fehlt");
  return createHmac("sha256", secret).update(`calendar-feed:v1:${groupId}`).digest("base64url").slice(0, TOKEN_LENGTH);
}

export function isValidFeedToken(groupId: string, token: string, secret?: string): boolean {
  const expected = Buffer.from(feedToken(groupId, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface CalendarLinks {
  /** Die Abo-Adresse selbst (https). Zum Kopieren und für Programme, die https erwarten. */
  https_url: string;
  /** Dieselbe Adresse als webcal-Link: öffnet auf iPhone, Mac und in Outlook den Abo-Dialog. */
  webcal_url: string;
  /** Öffnet Google Kalender mit dem Abo. */
  google_url: string;
}

export function calendarLinks(slug: string, groupId: string, env: Record<string, string | undefined> = process.env): CalendarLinks {
  const base = siteUrl(env);
  const path = `/api/cal/${slug}/${feedToken(groupId, env.SESSION_SECRET)}.ics`;
  const https = `${base}${path}`;
  // webcal kennt keinen Port-Wechsel und kein Schema: Der Server leitet auf https um.
  const webcal = `webcal://${new URL(base.startsWith("http") ? base : SITE_URL).host}${path}`;
  return {
    https_url: https,
    webcal_url: webcal,
    google_url: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
  };
}
