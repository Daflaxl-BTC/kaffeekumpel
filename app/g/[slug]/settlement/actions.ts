"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readSessionCookie } from "@/lib/auth/session";
import { finalizeSettlementCore, markDebtPaidCore } from "@/lib/api/settlement";
import { ApiError, publicErrorMessage } from "@/lib/api/http";

const FinalizeSchema = z.object({
  slug: z.string().min(6).max(6),
  holderId: z.string().uuid().nullable(),
});

export async function finalizeSettlement(formData: FormData) {
  const holder = formData.get("holderId");
  const input = FinalizeSchema.parse({
    slug: formData.get("slug"),
    holderId: typeof holder === "string" && holder ? holder : null,
  });
  const session = await readSessionCookie(input.slug);
  if (!session) throw new Error("Nicht eingeloggt");

  try {
    await finalizeSettlementCore(session, { kasseHolderId: input.holderId });
  } catch (err) {
    // Server-Actions geben in der Produktion keine Fehlertexte weiter; deshalb als Rückgabewert.
    if (err instanceof ApiError) {
      // Hat jemand anderes gerade abgeschlossen, zeigt die neu geladene Seite das Ergebnis.
      if (err.code === "already_settled") revalidatePath(`/g/${input.slug}/settlement`);
      return { ok: false as const, message: publicErrorMessage(err) };
    }
    throw err;
  }

  revalidatePath(`/g/${input.slug}/settlement`);
  revalidatePath(`/g/${input.slug}`);
  return { ok: true as const };
}

const MarkPaidSchema = z.object({
  slug: z.string().min(6).max(6),
  debtId: z.string().uuid(),
});

/** Offene Überweisung abhaken: als zahlende Person ("habe überwiesen") oder als empfangende ("habe erhalten"). */
export async function markDebtAsPaid(input: { slug: string; debtId: string }) {
  const { slug, debtId } = MarkPaidSchema.parse(input);
  const session = await readSessionCookie(slug);
  if (!session) throw new Error("Nicht eingeloggt");

  try {
    await markDebtPaidCore(session, debtId);
  } catch (err) {
    // Server-Actions geben in der Produktion keine Fehlertexte weiter; deshalb als Rückgabewert.
    if (err instanceof ApiError) return { ok: false as const, message: publicErrorMessage(err) };
    throw err;
  }

  revalidatePath(`/g/${slug}/settlement`);
  revalidatePath(`/g/${slug}`);
  return { ok: true as const };
}
