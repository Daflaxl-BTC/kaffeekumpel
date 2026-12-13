import type { MetadataRoute } from "next";

/**
 * Web-App-Manifest (Android: "Zum Startbildschirm hinzufügen" / "App installieren").
 * Startadresse ist fest /login; das Kürzel einer Kasse steht bewusst nicht im Manifest.
 * Kein Service Worker.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Kaffeekumpel",
    short_name: "Kaffeekumpel",
    description: "Die digitale Kaffeekasse für Büro und WG: ein Tipp je Kaffee, faire Abrechnung, Putzbörse für die Maschine.",
    lang: "de",
    dir: "ltr",
    start_url: "/login?quelle=app",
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
