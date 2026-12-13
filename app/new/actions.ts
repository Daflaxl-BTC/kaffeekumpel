"use server";

import { redirect } from "next/navigation";
import { setSessionCookie } from "@/lib/auth/session";
import { createGroupCore, CreateGroupSchema } from "@/lib/api/groups";
import { supabaseService } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/http";
import {
  centsToDecimalString,
  parsePriceToCents,
  type CreateGroupFieldErrors,
  type CreateGroupState,
} from "./state";

/**
 * Kasse anlegen.
 *
 * Die Datenlogik liegt unverändert in createGroupCore (lib/api/groups.ts).
 * Hier nur: Eingaben prüfen, Fehler als Zustand zurückgeben (statt die ganze
 * Seite durch die Fehlergrenze zu ersetzen) und den Ablauf beschleunigen.
 *
 * Tempo: Mit JavaScript (Feld enhanced=1) antwortet die Action sofort nach dem
 * Anlegen mit dem Kürzel. Der Browser wechselt dann selbst zur Kasse und sieht
 * dort sofort das Lade-Gerüst (app/g/[slug]/loading.tsx). Vorher hing die
 * Antwort zusätzlich am vollständigen Rendern der Kassenansicht.
 * Ohne JavaScript bleibt es beim serverseitigen redirect().
 */

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function createGroupAction(
  _prev: CreateGroupState,
  formData: FormData,
): Promise<CreateGroupState> {
  const groupName = text(formData, "groupName");
  const myName = text(formData, "myName");
  const custom = text(formData, "coffeePriceCustom");
  const preset = text(formData, "coffeePrice");

  const fieldErrors: CreateGroupFieldErrors = {};
  if (!groupName) fieldErrors.groupName = "Gib eurer Kasse einen Namen.";
  else if (groupName.length > 80) fieldErrors.groupName = "Höchstens 80 Zeichen.";
  if (!myName) fieldErrors.myName = "Trag deinen Namen ein.";
  else if (myName.length > 50) fieldErrors.myName = "Höchstens 50 Zeichen.";

  const priceCents = parsePriceToCents(custom || preset || "0.30");
  if (priceCents == null) fieldErrors.coffeePrice = "Bitte einen Betrag wie 0,35 eingeben, höchstens 100 €.";

  if (Object.keys(fieldErrors).length > 0 || priceCents == null) {
    return { status: "error", fieldErrors };
  }

  const parsed = CreateGroupSchema.safeParse({
    groupName,
    myName,
    coffeePrice: centsToDecimalString(priceCents),
  });
  if (!parsed.success) {
    return { status: "error", message: "Die Angaben passen noch nicht. Bitte prüfe die Felder." };
  }

  let slug: string;
  try {
    const session = await createGroupCore(parsed.data);
    await setSessionCookie(session);
    slug = session.slug;
  } catch (err) {
    const code = err instanceof ApiError ? err.code : "unknown";
    console.error("[new] Kasse anlegen fehlgeschlagen:", code);
    return {
      status: "error",
      message:
        code === "supabase_key_invalid"
          ? "Die Datenbank ist gerade nicht erreichbar. Deine Angaben bleiben stehen, versuch es in ein paar Minuten noch einmal."
          : "Das Anlegen hat nicht geklappt. Deine Angaben bleiben stehen, tipp einfach noch einmal auf den Knopf.",
    };
  }

  if (text(formData, "enhanced") === "1") {
    return { status: "created", slug };
  }
  redirect(`/g/${slug}?welcome=1`);
}

/**
 * Wärmt Serverfunktion und Datenbankverbindung vor, sobald jemand das Formular
 * anfasst. So trifft das eigentliche Anlegen nicht auf einen Kaltstart.
 * Liest nichts aus und gibt nichts zurück.
 */
export async function warmUp(): Promise<void> {
  try {
    await supabaseService().from("groups").select("id", { head: true }).limit(1);
  } catch {
    /* Vorwärmen ist Kür. */
  }
}

/** Bisherige Signatur, bleibt für bestehende Aufrufer erhalten. */
export async function createGroup(formData: FormData) {
  const input = CreateGroupSchema.parse({
    groupName: formData.get("groupName"),
    myName: formData.get("myName"),
    coffeePrice: formData.get("coffeePrice") || "0.30",
  });

  const session = await createGroupCore(input);
  await setSessionCookie(session);

  redirect(`/g/${session.slug}?welcome=1`);
}
