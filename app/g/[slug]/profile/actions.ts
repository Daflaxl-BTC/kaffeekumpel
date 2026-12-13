"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "@/lib/auth/session";
import { saveProfileCore } from "@/lib/api/profile";
import { leaveGroupCore } from "@/lib/api/leave";

export async function saveProfile(
  slug: string,
  input: { name: string; email: string; paypalHandle: string },
) {
  const session = await readSessionCookie(slug);
  if (!session) throw new Error("Keine Session");

  const { name } = await saveProfileCore(session, input);
  await setSessionCookie({ ...session, name });

  revalidatePath(`/g/${slug}`);
  revalidatePath(`/g/${slug}/profile`);
}

/** Kasse verlassen: persönliche Daten löschen, Gerät abmelden, zurück zur Startseite. */
export async function leaveGroup(slug: string) {
  const session = await readSessionCookie(slug);
  if (!session) throw new Error("Keine Session");

  await leaveGroupCore(session);
  await clearSessionCookie();
  revalidatePath(`/g/${slug}`);
  redirect("/");
}
