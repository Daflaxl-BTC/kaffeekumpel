"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "@/lib/auth/session";
import { saveProfileCore } from "@/lib/api/profile";
import { leaveGroupCore } from "@/lib/api/leave";
import { ApiError, GENERIC_ERROR_MESSAGE, publicErrorMessage } from "@/lib/api/http";

export async function saveProfile(
  slug: string,
  input: { name: string; email: string; paypalHandle: string },
) {
  // Fehler als Rückgabewert: Geworfene Meldungen ersetzt Next.js in Produktion durch einen englischen Platzhalter.
  const session = await readSessionCookie(slug);
  if (!session) return { ok: false as const, message: "Bitte tritt der Kasse noch einmal bei." };

  try {
    const { name } = await saveProfileCore(session, input);
    await setSessionCookie({ ...session, name });
  } catch (err) {
    if (err instanceof ApiError) return { ok: false as const, message: publicErrorMessage(err) };
    if (err instanceof ZodError) {
      const field = err.issues[0]?.path[0];
      return {
        ok: false as const,
        message: field === "email" ? "Diese E-Mail-Adresse stimmt so nicht." : "Bitte prüf deine Eingaben.",
      };
    }
    console.error("[profile] Speichern fehlgeschlagen:", err instanceof Error ? err.message : err);
    return { ok: false as const, message: GENERIC_ERROR_MESSAGE };
  }

  revalidatePath(`/g/${slug}`);
  revalidatePath(`/g/${slug}/profile`);
  return { ok: true as const };
}

/** Kasse verlassen: persönliche Daten löschen, Gerät abmelden, zurück zur Startseite. */
export async function leaveGroup(slug: string) {
  const session = await readSessionCookie(slug);
  if (!session) throw new Error("Keine Session");

  try {
    await leaveGroupCore(session);
  } catch (err) {
    // Offene Posten: Server-Actions geben in der Produktion keine Fehlertexte weiter; deshalb als Rückgabewert.
    if (err instanceof ApiError && err.status === 409) return { ok: false as const, message: err.message };
    throw err;
  }
  await clearSessionCookie(slug);
  revalidatePath(`/g/${slug}`);
  redirect("/");
}
