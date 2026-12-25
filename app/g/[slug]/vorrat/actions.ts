"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError, publicErrorMessage } from "@/lib/api/http";
import { saveCoffeeTimes } from "@/lib/api/coffee-times";
import type { CoffeeTime } from "@/lib/calendar/times";

type Result = { ok: true; times: CoffeeTime[] } | { ok: false; message: string };

/** Feste Kaffeezeiten speichern. Fehlertexte kommen als Rückgabewert, weil Server-Actions sie sonst verschlucken. */
export async function saveCoffeeTimesAction(
  slug: string,
  times: { id?: string; weekdays: number[]; start_minute: number }[],
): Promise<Result> {
  const session = await readSessionCookie(slug);
  if (!session) return { ok: false, message: "Bitte tritt der Kasse noch einmal bei." };
  try {
    const state = await saveCoffeeTimes(session, { times });
    revalidatePath(`/g/${slug}`);
    revalidatePath(`/g/${slug}/vorrat`);
    return { ok: true, times: state.times };
  } catch (err) {
    if (err instanceof ZodError) return { ok: false, message: err.issues[0]?.message ?? "Die Eingabe passt nicht." };
    if (err instanceof ApiError) return { ok: false, message: publicErrorMessage(err) };
    throw err;
  }
}
