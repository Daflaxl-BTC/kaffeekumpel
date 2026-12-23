/**
 * Die eine öffentliche Adresse von Kaffeekumpel.
 *
 * Kanonisch ist die Adresse MIT www: Die Domain ohne www leitet nur weiter,
 * und iOS lädt die Datei für Universal Links nicht über eine Weiterleitung.
 * Schilder, QR-Codes und alle absoluten Links müssen deshalb auf www zeigen,
 * sonst öffnet ein Tipp am Schild die App nicht direkt.
 *
 * In der Produktion auf Vercel gilt immer diese Adresse, egal was in
 * NEXT_PUBLIC_APP_URL steht. Lokal und in Vorschauen darf die Variable
 * die Adresse überschreiben (z. B. http://localhost:3000).
 */

export const SITE_URL = "https://www.kaffeekumpel.eu";

export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.VERCEL_ENV === "production") return SITE_URL;
  const v = env.NEXT_PUBLIC_APP_URL?.trim();
  return v && /^https?:\/\//.test(v) ? v.replace(/\/+$/, "") : SITE_URL;
}

/** Kaffeekumpel im App Store (Apple-ID der App, öffentlich). */
export const APP_STORE_ID = "6790180388";
export const APP_STORE_URL = `https://apps.apple.com/de/app/kaffeekumpel/id${APP_STORE_ID}`;
