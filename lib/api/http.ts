/**
 * Gemeinsame Helfer für den JSON-API-Layer (`/api/v1/*`).
 *
 * Auth-Modell: Die native App schickt `Authorization: Bearer <jwt>` — dasselbe
 * slug-scoped HS256-JWT, das die Website als HttpOnly-Cookie nutzt (siehe
 * lib/auth/session.ts). `requireSession` akzeptiert beide Wege: Bearer zuerst,
 * sonst Cookie. So teilen Web und App exakt eine Auth-Logik.
 */

import { NextResponse } from "next/server";
import { verifySession, readSessionCookie, type SessionPayload } from "@/lib/auth/session";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    /** Zusätzliche, additive Felder der Fehlerantwort (z. B. retry_after_seconds). */
    public details?: Record<string, string | number | boolean | null>,
  ) {
    super(message ?? code);
  }
}

function bearerFromHeader(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1]!.trim() : null;
}

/**
 * Liest die Session aus Bearer-Token (App) oder Cookie (Web-Fallback).
 * `expectedSlug` erzwingt, dass das Token/Cookie zu genau dieser Gruppe gehört
 * (Cross-Group-Schutz, wie bei der Website).
 */
export async function requireSession(
  req: Request,
  expectedSlug?: string,
): Promise<SessionPayload> {
  const token = bearerFromHeader(req);
  if (token) {
    const session = await verifySession(token, expectedSlug, { app: true });
    if (!session) throw new ApiError(401, "unauthenticated", "Ungültiges oder abgelaufenes Token");
    return session;
  }

  const cookieSession = await readSessionCookie(expectedSlug);
  if (!cookieSession) throw new ApiError(401, "unauthenticated", "Nicht eingeloggt");
  return cookieSession;
}

/**
 * Wie requireSession, wirft aber nicht — gibt null zurück, wenn weder gültiges
 * Bearer-Token noch Cookie vorliegt. Für Routes mit eigener 401-Antwort.
 */
export async function optionalSession(
  req: Request,
  expectedSlug?: string,
): Promise<SessionPayload | null> {
  try {
    return await requireSession(req, expectedSlug);
  } catch {
    return null;
  }
}

/** Größte Anfrage, die die Schnittstelle liest. Ein Einkauf hat rund 200 Zeichen. */
export const MAX_JSON_BYTES = 32 * 1024;

/**
 * Liest den Anfragekörper als JSON, aber nur bis MAX_JSON_BYTES. Ohne Grenze
 * ließe sich der Server mit riesigen Listen beschäftigen, noch bevor eine
 * Anmeldung geprüft ist.
 */
export async function readJson(req: Request): Promise<unknown> {
  const tooLarge = () => new ApiError(413, "payload_too_large", "Die Anfrage ist zu groß.");
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_JSON_BYTES) throw tooLarge();
  if (!req.body) return JSON.parse("");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_JSON_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(all));
}

export function jsonOk(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/** Allgemeine Meldung für interne Fehler. Details gehören ins Log, nicht zum Client. */
export const GENERIC_ERROR_MESSAGE = "Das hat gerade nicht geklappt. Bitte versuch es noch einmal.";

/** Meldung bei ungültiger Eingabe. Welche Felder es sind, steht maschinenlesbar in `fields`. */
export const INVALID_INPUT_MESSAGE = "Bitte prüf deine Eingaben.";

/** Namen der beanstandeten Felder aus einem ZodError, ohne Eingabewerte. */
function invalidFields(err: Error): string[] {
  const issues = (err as { issues?: { path?: (string | number)[] }[] }).issues;
  if (!Array.isArray(issues)) return [];
  return [...new Set(issues.map((i) => (i.path ?? []).join(".")).filter((p) => p.length > 0))];
}

/** Codes, deren Meldung rohe Datenbank- oder Systemtexte tragen kann. */
const INTERNAL_CODES = new Set(["db_error", "server_error", "settlement_failed"]);

/**
 * Was der Client von einem ApiError zu sehen bekommt. Interne Fehler (500 oder
 * ein interner Code) werden geloggt und durch eine allgemeine Meldung ersetzt;
 * alle übrigen Meldungen sind von Hand geschrieben und bleiben.
 */
export function publicErrorMessage(err: ApiError): string {
  if (err.status === 500 || INTERNAL_CODES.has(err.code)) {
    console.error(`[api] ${err.code}:`, err.message);
    return GENERIC_ERROR_MESSAGE;
  }
  return err.message;
}

export function jsonError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    const headers: Record<string, string> = {};
    const retry = err.details?.retry_after_seconds;
    if (typeof retry === "number") headers["Retry-After"] = String(retry);
    return NextResponse.json(
      { error: err.code, message: publicErrorMessage(err), ...(err.details ?? {}) },
      { status: err.status, headers },
    );
  }
  if (err instanceof SyntaxError) {
    // req.json() bei leerem oder kaputtem Body
    return NextResponse.json(
      { error: "invalid_json", message: "Der Anfragekörper ist kein gültiges JSON." },
      { status: 400 },
    );
  }
  if (err instanceof Error && err.name === "ZodError") {
    return NextResponse.json(
      { error: "invalid_input", message: INVALID_INPUT_MESSAGE, fields: invalidFields(err) },
      { status: 422 },
    );
  }
  console.error("[api] unhandled error:", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: "server_error", message: GENERIC_ERROR_MESSAGE }, { status: 500 });
}
