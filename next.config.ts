import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  // Ab @sparticuz/chromium 158 erkennt das File-Tracing den bin/-Ordner nicht
  // mehr von selbst (Pfad wird zur Laufzeit berechnet). Ohne diese Zeile fehlt
  // /var/task/node_modules/@sparticuz/chromium/bin und das PDF bricht mit 503 ab.
  outputFileTracingIncludes: {
    "/api/recap/[slug]": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  // Sicherheits-Header für alle Seiten. Die CSP schränkt bewusst keine Skripte
  // ein (Next.js braucht Inline-Skripte), verbietet aber Einbetten in fremde
  // Seiten, fremde <base>-Adressen, Plugins und Formulare an fremde Ziele.
  // Kamera nur für den QR-Scanner beim Anmelden.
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
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
