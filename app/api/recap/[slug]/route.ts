/**
 * GET /api/recap/[slug]?period=month|year&ref=2026-03
 *
 *   ?period   – "month" | "year"        (default: month)
 *   ?ref      – für month: "YYYY-MM"; für year: "YYYY"
 *               fehlt → letzter abgeschlossener Monat / Vorjahr
 *               erlaubt: ab Gründung der Kasse bis heute, sonst 400
 *   ?format   – "html": druckbare Seite für den Browser (Drucken oder als PDF
 *               sichern). Das nutzt die Website, weil Chromium auf Vercel
 *               nicht verlässlich startet.
 *               "pdf" oder fehlend: PDF über Chromium auf dem Server (wie
 *               bisher; läuft im Hetzner-Image, auf Vercel nicht verlässlich).
 *               Scheitert Chromium, antwortet die Route mit 503 und dem Hinweis
 *               auf ?format=html.
 *   ?preview  – "html" liefert das rohe HTML ohne Druckleiste (Debug-Hilfe).
 *
 * Auth: Bearer-Token (App) oder Session-Cookie (Web) eines aktiven Mitglieds
 * der Kasse – der Recap enthält Beträge und Namen, also nicht öffentlich.
 *
 * Kosten: Die Texte kommen höchstens einmal je Kasse, Zeitraum und Tag vom
 * Sprachmodell (lib/recap/cache.ts); weitere Abrufe nutzen den Zwischenspeicher.
 *
 * Runtime: nodejs (Puppeteer braucht's).
 */

import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { ApiError, optionalSession } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";
import { isValidSlug } from "@/lib/slug";
import { buildRecapInput } from "@/lib/recap/aggregate";
import { defaultRecapRef, enrichRecapCached, isRecapRefAllowed } from "@/lib/recap/cache";
import { enrichRecapWithFallbacks } from "@/lib/recap/generate";
import { renderRecapHtml } from "@/lib/recap/template";
import { officeRecap } from "@/lib/office-mode";
import { PdfBusyError, renderHtmlToPdf } from "@/lib/recap/pdf";
import { toPrintView } from "@/lib/recap/print-view";
import type { RecapPeriod } from "@/lib/recap/types";

export const runtime = "nodejs";
export const maxDuration = 60; // Vercel: genug Zeit für Claude + Chromium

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

  // Nur aktive Mitglieder: Der Rückblick enthält Namen und Beträge.
  let group;
  try {
    ({ group } = await loadMemberContext(session));
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
      return new NextResponse("Unauthorized – tritt erst der Gruppe bei.", { status: 401 });
    }
    throw err;
  }

  const url = new URL(req.url);
  const now = new Date();
  const periodParam: RecapPeriod = url.searchParams.get("period") === "year" ? "year" : "month";
  const createdAt = new Date(group.created_at);
  const refParam = url.searchParams.get("ref") ?? defaultRecapRef(periodParam, createdAt, now);
  if (!isRecapRefAllowed(periodParam, refParam, createdAt, now)) {
    return new NextResponse("Für diesen Zeitraum gibt es keinen Rückblick.", { status: 400 });
  }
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
    recap =
      group.office_mode === true
        ? // Büro-Modus: nur Summen und die eigene Karte, feste Texte statt Sprachmodell.
          enrichRecapWithFallbacks(officeRecap(base, session.member_id))
        : // Texte höchstens einmal je Kasse, Zeitraum und Tag vom Modell (Kostenbremse).
          await enrichRecapCached(base, group.id, periodParam, refParam, now);
  } catch (err) {
    console.error("[recap] Aggregation/Claude failed", err);
    return new NextResponse(
      "Der Rückblick konnte gerade nicht erstellt werden. Bitte versuch es gleich noch einmal.",
      { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } },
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
    if (err instanceof PdfBusyError) {
      return new NextResponse(err.message, {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "30" },
      });
    }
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
