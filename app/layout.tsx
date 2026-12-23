import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { MomentHost } from "@/components/moments";
import { Analytics } from "@vercel/analytics/next";
import { vercelAnalyticsEnabled } from "@/lib/hosting";
import { APP_STORE_ID, SITE_URL, siteUrl } from "@/lib/site";
// Schriften liegen im eigenen Bundle (fontsource), kein Abruf bei Google.
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "./globals.css";

function metadataBase(): URL {
  try {
    return new URL(siteUrl());
  } catch {
    return new URL(SITE_URL);
  }
}

const TITLE = "Kaffeekumpel: Die digitale Kaffeekasse für Büro und WG";
const DESCRIPTION =
  "Ein Tipp je Kaffee, am Monatsende ein Tipp zu PayPal. Kaffeekumpel führt die Kaffeekasse, verteilt das Putzen der Maschine fair und kommt ohne Konto aus.";

export const metadata: Metadata = {
  metadataBase: metadataBase(),
  title: {
    default: TITLE,
    template: "%s | Kaffeekumpel",
  },
  description: DESCRIPTION,
  applicationName: "Kaffeekumpel",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Kaffeekumpel",
    statusBarStyle: "default",
  },
  openGraph: {
    type: "website",
    locale: "de_DE",
    siteName: "Kaffeekumpel",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Kaffeekumpel, die digitale Kaffeekasse für Büro und WG",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
  formatDetection: { telephone: false },
  // Smart App Banner in Safari auf dem iPhone: „Öffnen“ oder „Laden“.
  itunes: { appId: APP_STORE_ID },
};

export const viewport: Viewport = {
  themeColor: "#8B5A2B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de">
      <body className="min-h-screen font-sans antialiased">
        {children}
        <MomentHost />
        <Toaster
          position="top-center"
          closeButton
          toastOptions={{
            classNames: {
              toast: "!bg-papier !text-espresso !border-0 !shadow-warm !font-sans !rounded-2xl",
              error: "!text-kirsche",
              closeButton: "!bg-papier !text-roest !border-0 !shadow-warm-sm",
            },
          }}
        />
        {vercelAnalyticsEnabled() && <Analytics />}
      </body>
    </html>
  );
}
