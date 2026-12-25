import type { NextConfig } from "next";

/** Datenbankadresse für den Live-Kanal, als https- und wss-Quelle für die CSP. */
function supabaseSources(raw: string | undefined): string {
  if (!raw) return "";
  try {
    const { origin } = new URL(raw);
    return ` ${origin} ${origin.replace(/^http/, "ws")}`;
  } catch {
    return "";
  }
}

const dev = process.env.NODE_ENV !== "production";

/**
 * Inhaltsregeln: Alles kommt vom eigenen Server, nur der Live-Kanal spricht mit
 * der Datenbank. Skripte dürfen inline stehen, weil Next.js seine Startdaten so
 * ausliefert; fremde Skriptquellen sind gesperrt.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob: mediastream:",
  `connect-src 'self'${supabaseSources(process.env.NEXT_PUBLIC_SUPABASE_URL)}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Self-hosted auf Hetzner: standalone-Build kopiert nur die nötigen
  // node_modules in .next/standalone → schlankes Docker-Image ohne dev-deps.
  output: "standalone",
  experimental: {
    typedRoutes: false,
  },
  // Puppeteer + @sparticuz/chromium dürfen nicht gebündelt werden:
  // Webpack würde sonst die brotli-komprimierten Binaries (chromium.br,
  // libnss3.so.br, …) im bin/-Ordner entfernen, die das Modul zur Laufzeit
  // nach /tmp entpackt. Ohne diese Libs scheitert der Start mit
  // "libnss3.so: cannot open shared object file".
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Sicherheits-Header für alle Seiten. Kamera nur für den QR-Scanner beim Anmelden.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
          },
          { key: "Content-Security-Policy", value: CSP },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
