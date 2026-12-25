import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health → 200, wenn Website und Datenbank antworten, sonst 503.
 * Für Überwachungsdienste. Nennt bewusst keine Versionen und keine Fehlertexte.
 */
export async function GET() {
  let ok = false;
  try {
    const { error } = await supabaseService()
      .from("groups")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(4000));
    ok = !error;
    if (error) console.error("[health] Datenbank:", error.code);
  } catch (err) {
    console.error("[health]", err instanceof Error ? err.message : err);
  }
  return NextResponse.json(
    { status: ok ? "ok" : "gestoert" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
