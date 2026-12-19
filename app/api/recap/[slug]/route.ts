/**
 * GET /api/recap/[slug]?period=month|year&ref=2026-03
 *
 *   ?period   – "month" | "year"        (default: month)
 *   ?ref      – für month: "YYYY-MM"; für year: "YYYY"
 *               fehlt → letzter abgeschlossener Monat / Vorjahr
 *   ?format   – "html": druckbare Seite für den Browser (Drucken oder als PDF
 *               sichern). Das nutzt die Website, weil Chromium auf Vercel
 *               nicht verlässlich startet.
 *               "pdf" oder fehlend: PDF über Chromium auf dem Server (wie
 *               bisher; läuft im Hetzner-Image, auf Vercel nicht verlässlich).
 *               Scheitert Chromium, antwortet die Route mit 503 und dem Hinweis
 *               auf ?format=html.
 *   ?preview  – "html" liefert das rohe HTML ohne Druckleiste (Debug-Hilfe).
 *
 * Auth: Bearer-Token (App) oder Session-Cookie (Web) für den Slug muss
 * vorhanden sein – der Recap enthält Beträge und Namen, also nicht öffentlich.
 *
 * Runtime: nodejs (Puppeteer braucht's).
 */

import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { optionalSession } from "@/lib/api/http";
import { isValidSlug } from "@/lib/slug";
import { buildRecapInput } from "@/lib/recap/aggregate";
import { enrichRecapWithClaude } from "@/lib/recap/generate";
import { renderRecapHtml } from "@/lib/recap/template";
import { renderHtmlToPdf } from "@/lib/recap/pdf";
import { toPrintView } from "@/lib/recap/print-view";
import type { RecapPeriod } from "@/lib/recap/types";

export const runtime = "nodejs";
export const maxDuration = 60; // Vercel: genug Zeit für Claude + Chromium

function defaultRefForPeriod(period: RecapPeriod): string {
  const now = new Date();
  if (period === "year") {
    return String(now.getUTCFullYear() - 1);
  }
  // letzter abgeschlossener Monat
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth(); // 0..11; Vormonat = m-1
  const prev = new Date(Date.UTC(y, m - 1, 1));
  const pm = String(prev.getUTCMonth() + 1).padStart(2, "0");
  return `${prev.getUTCFullYear()}-${pm}`;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!isValidSlug(slug)) {
    return new NextResponse("Invalid slug", { status: 400 });
  }

  const session = await optionalSession(req, slug);
  if (!session) {
    return new NextResponse("Unauthorized – tritt erst der Gruppe bei.", {
      status: 401,
    });
  }

  const url = new URL(req.url);
  const periodParam = url.searchParams.get("period") === "year" ? "year" : "month";
  const refParam = url.searchParams.get("ref") ?? defaultRefForPeriod(periodParam);
  const preview = url.searchParams.get("preview");
  const format = url.searchParams.get("format");
  // Recap-PDFs werden geteilt, gespeichert und gedruckt – der eingebettete
  // QR-Code und die Footer-URL müssen unabhängig vom Deploy-Host immer auf
  // die Produktions-Domain zeigen, sonst friert ein Vercel-Preview-Host
  // dauerhaft im PDF ein.
  const appUrl = SITE_URL;

  let recap;
  try {
    const base = await buildRecapInput({
      slug,
      period: periodParam,
      ref: refParam,
      appUrl,
    });
    recap = await enrichRecapWithClaude(base);
  } catch (err) {
    console.error("[recap] Aggregation/Claude failed", err);
    return new NextResponse(
      "Recap konnte nicht generiert werden: " +
        (err instanceof Error ? err.message : "unbekannter Fehler"),
      { status: 500 },
    );
  }

  const html = renderRecapHtml(recap);

  if (format === "html" || preview === "html") {
    return new NextResponse(format === "html" ? toPrintView(html) : html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  let pdf: Uint8Array;
  try {
    pdf = await renderHtmlToPdf(html);
  } catch (err) {
    console.error("[recap] PDF rendering failed", err);
    return new NextResponse(
      "Das PDF konnte auf dem Server nicht erzeugt werden. Die druckbare Ansicht funktioniert weiterhin: ?format=html",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  const fileName = `kaffeekumpel-${slug}-${refParam}.pdf`;
  // pdf ist Uint8Array – via Blob in eine BodyInit-kompatible Form bringen
  const body = new Blob([new Uint8Array(pdf)], { type: "application/pdf" });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
