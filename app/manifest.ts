import type { MetadataRoute } from "next";
import { readSessionCookie } from "@/lib/auth/session";

/**
 * Web-App-Manifest (Android: "Zum Startbildschirm hinzufügen" / "App installieren").
 *
 * Wer bereits in einer Kasse ist, bekommt diese Kasse als Startadresse: Die
 * installierte App öffnet dann direkt die eigene Kasse statt der Startseite.
 * Dafür wird das Manifest mit Cookie abgerufen (crossOrigin="use-credentials"
 * am <link> in app/layout.tsx). Ohne Kasse startet die App auf /login.
 * Kein Service Worker.
 */
// Je Besucher verschieden: nie zwischenspeichern.
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let startUrl = "/login?quelle=app";
  try {
    const session = await readSessionCookie();
    if (session?.slug && /^[0-9A-Z]{6}$/.test(session.slug)) {
      startUrl = `/g/${session.slug}?quelle=app`;
    }
  } catch {
    /* Ohne lesbares Cookie bleibt es bei /login. */
  }

  return {
    id: "/",
    name: "Kaffeekumpel",
    short_name: "Kaffeekumpel",
    description: "Die digitale Kaffeekasse für Büro und WG: ein Tipp je Kaffee, faire Abrechnung, Putzbörse für die Maschine.",
    lang: "de",
    dir: "ltr",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F1E8",
    theme_color: "#8B5A2B",
    categories: ["productivity", "food", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Neue Kaffeekasse anlegen",
        short_name: "Neue Kasse",
        url: "/new",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
