"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { claimTagCore } from "@/lib/api/tags";
import { parseTagCode } from "@/lib/tags";
import { isValidSlug, normalizeSlug } from "@/lib/slug";
import { PENDING_TAG_COOKIE, PENDING_TAG_MAX_AGE_SECONDS } from "@/lib/tag-setup";

async function rememberTag(code: string): Promise<void> {
  (await cookies()).set(PENDING_TAG_COOKIE, code, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: PENDING_TAG_MAX_AGE_SECONDS,
    path: "/",
  });
}

/** Admin mit Session: Schild direkt mit der eigenen Kasse verbinden. */
export async function connectTagAction(formData: FormData): Promise<void> {
  const code = parseTagCode(String(formData.get("code") ?? ""));
  if (!code) redirect("/");
  const session = await readSessionCookie();
  if (!session) redirect(`/n/${code}`);

  let target: string;
  try {
    const result = await claimTagCore(session, code);
    target = `/g/${result.slug}?tap=1`;
  } catch (err) {
    const reason = err instanceof ApiError ? err.code : "server_error";
    target = `/n/${code}?fehler=${encodeURIComponent(reason)}`;
  }
  redirect(target);
}

/** Ohne Kasse: Code vormerken und zum Anlegen einer neuen Kasse. */
export async function startNewGroupAction(formData: FormData): Promise<void> {
  const code = parseTagCode(String(formData.get("code") ?? ""));
  if (!code) redirect("/");
  await rememberTag(code);
  redirect(`/new?tag=${code}`);
}

/** "Ich habe schon eine Kasse": Code vormerken, zur Kasse (bzw. deren Beitrittsseite). */
export async function useExistingGroupAction(formData: FormData): Promise<void> {
  const code = parseTagCode(String(formData.get("code") ?? ""));
  if (!code) redirect("/");
  const slug = normalizeSlug(String(formData.get("slug") ?? ""));
  if (!isValidSlug(slug)) redirect(`/n/${code}?fehler=invalid_slug`);
  await rememberTag(code);
  redirect(`/g/${slug}`);
}
