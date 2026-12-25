"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { readSessionCookie, setSessionCookie } from "@/lib/auth/session";
import { createEvent } from "@/lib/api/events";
import { joinGroupCore, JoinSchema } from "@/lib/api/groups";
import {
  createAdminAccessCodeCore,
  redeemAccessCodeCore,
  requestAccessCodeCore,
  type CodeRequestResult,
} from "@/lib/api/access";
import { ApiError, publicErrorMessage } from "@/lib/api/http";
import { claimTaskCore, completeTaskCore, releaseTaskCore } from "@/lib/api/tasks";
import { callRoundCore } from "@/lib/api/round";
import { addMemberCore } from "@/lib/api/roster";
import { signOutMemberCore, signOutOtherDevicesCore } from "@/lib/api/devices";
import { setMemberRoleCore, type MemberRole } from "@/lib/api/roles";
import { removeMemberCore, voidEventCore } from "@/lib/api/void";
import { updateSettingsCore, type SettingsInput } from "@/lib/api/settings";
import { claimTagCore, createGroupTagCore, releaseGroupTagCore, type GroupTag } from "@/lib/api/tags";
import { parseTagCode } from "@/lib/tags";
import { PENDING_TAG_COOKIE } from "@/lib/tag-setup";

const TapSchema = z.object({
  slug: z.string().min(6).max(6),
  type: z.enum(["coffee", "cleaning", "refill"]),
});

export async function tapEvent(input: { slug: string; type: "coffee" | "cleaning" | "refill" }): Promise<ActionResult> {
  try {
    const { slug, type } = TapSchema.parse(input);
    const session = await sessionFor(slug);
    await createEvent(session, { type });
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

const PurchaseSchema = z.object({
  slug: z.string().min(6).max(6),
  productName: z.string().min(1).max(60),
  amountEuro: z.coerce.number().min(0.01).max(10000),
  note: z.string().max(200).optional(),
});

export async function addPurchase(formData: FormData): Promise<ActionResult> {
  try {
    const input = PurchaseSchema.parse({
      slug: formData.get("slug"),
      productName: formData.get("productName"),
      amountEuro: formData.get("amountEuro"),
      note: formData.get("note") ?? undefined,
    });
    const session = await sessionFor(input.slug);
    await createEvent(session, {
      type: "purchase",
      productName: input.productName,
      amountEuro: input.amountEuro,
      note: input.note,
    });
    revalidatePath(`/g/${input.slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ---------------------------------------------------------------------------
// Relaunch 1.0: Putzbörse, Kaffeerunde, Einstellungen, Schild verbinden
//
// Diese Actions werfen nicht, sondern geben ein Ergebnis zurück: Next.js
// ersetzt in Produktion die Meldung geworfener Fehler durch einen
// Platzhalter, und wir wollen verständliche deutsche Hinweise zeigen.
// ---------------------------------------------------------------------------

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; code: string; message: string };

function fail(err: unknown): { ok: false; code: string; message: string } {
  if (err instanceof ApiError) return { ok: false, code: err.code, message: publicErrorMessage(err) };
  if (err instanceof z.ZodError) return { ok: false, code: "invalid_input", message: "Die Eingabe ist ungültig." };
  console.error("[actions]", err instanceof Error ? err.message : err);
  return { ok: false, code: "server_error", message: "Das hat gerade nicht geklappt. Bitte versuch es noch einmal." };
}

const SlugSchema = z.string().min(6).max(6);
const TaskActionSchema = z.object({ slug: SlugSchema, taskId: z.string().uuid() });

async function sessionFor(slug: string) {
  const session = await readSessionCookie(slug);
  if (!session) throw new ApiError(401, "unauthenticated", "Bitte tritt der Kasse erst bei.");
  return session;
}

export async function claimTaskAction(input: { slug: string; taskId: string }): Promise<ActionResult> {
  try {
    const { slug, taskId } = TaskActionSchema.parse(input);
    await claimTaskCore(await sessionFor(slug), taskId);
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function releaseTaskAction(input: { slug: string; taskId: string }): Promise<ActionResult> {
  try {
    const { slug, taskId } = TaskActionSchema.parse(input);
    await releaseTaskCore(await sessionFor(slug), taskId);
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function completeTaskAction(input: {
  slug: string;
  taskId: string;
  donate: boolean;
}): Promise<ActionResult<{ reward_cups: number; reward_cents: number; donated_cups: number }>> {
  try {
    const { slug, taskId } = TaskActionSchema.parse(input);
    const result = await completeTaskCore(await sessionFor(slug), taskId, { donate: input.donate === true });
    revalidatePath(`/g/${slug}`);
    return {
      ok: true,
      reward_cups: result.reward_cups,
      reward_cents: result.reward_cents,
      donated_cups: result.donated_cups,
    };
  } catch (err) {
    return fail(err);
  }
}

export async function callRoundAction(input: { slug: string }): Promise<ActionResult> {
  try {
    const slug = SlugSchema.parse(input.slug);
    await callRoundCore(await sessionFor(slug));
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function saveSettingsAction(input: { slug: string; settings: SettingsInput }): Promise<ActionResult> {
  try {
    const slug = SlugSchema.parse(input.slug);
    await updateSettingsCore(await sessionFor(slug), input.settings);
    revalidatePath(`/g/${slug}`);
    revalidatePath(`/g/${slug}/settings`);
    revalidatePath(`/g/${slug}/vorrat`);
    revalidatePath(`/g/${slug}/settlement`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Verbindet das Schild, das über /n/<code> vorgemerkt wurde, mit dieser Kasse. */
export async function connectPendingTagAction(input: { slug: string }): Promise<ActionResult> {
  try {
    const slug = SlugSchema.parse(input.slug);
    const session = await sessionFor(slug);
    const cookieStore = await cookies();
    const code = parseTagCode(cookieStore.get(PENDING_TAG_COOKIE)?.value ?? "");
    if (!code) return { ok: false, code: "tag_not_found", message: "Es ist kein Schild vorgemerkt." };
    await claimTagCore(session, code);
    cookieStore.delete(PENDING_TAG_COOKIE);
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function dismissPendingTagAction(): Promise<ActionResult> {
  try {
    (await cookies()).delete(PENDING_TAG_COOKIE);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ---------------------------------------------------------------------------
// Beitritt und Anmeldung per Code
// ---------------------------------------------------------------------------

/**
 * Beitritt als neues oder bestehendes Mitglied. Bei geschlossenen Kassen
 * antwortet der Weg für bestehende Mitglieder mit `verification_required`;
 * dann geht es mit requestAccessCodeAction und redeemAccessCodeAction weiter.
 */
export async function joinGroup(formData: FormData): Promise<ActionResult> {
  try {
    const input = JoinSchema.parse({
      slug: formData.get("slug"),
      mode: formData.get("mode"),
      existingMemberId: formData.get("existingMemberId") ?? undefined,
      newName: formData.get("newName") ?? undefined,
    });
    const session = await joinGroupCore(input);
    await setSessionCookie(session);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function requestAccessCodeAction(input: {
  slug: string;
  memberId: string;
}): Promise<ActionResult<CodeRequestResult>> {
  try {
    const result = await requestAccessCodeCore({ slug: input.slug, member_id: input.memberId });
    return { ok: true, ...result };
  } catch (err) {
    return fail(err);
  }
}

export async function redeemAccessCodeAction(input: {
  slug: string;
  memberId: string;
  code: string;
}): Promise<ActionResult> {
  try {
    const session = await redeemAccessCodeCore({ slug: input.slug, member_id: input.memberId, code: input.code });
    await setSessionCookie(session);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Verwaltung: Zugangscode für ein Mitglied erzeugen (24 Stunden gültig, einmal verwendbar). */
export async function createAccessCodeAction(input: {
  slug: string;
  memberId: string;
}): Promise<ActionResult<{ code: string; link: string; expires_in: number; name: string }>> {
  try {
    const slug = SlugSchema.parse(input.slug);
    const result = await createAdminAccessCodeCore(await sessionFor(slug), input.memberId);
    return { ok: true, code: result.code, link: result.link, expires_in: result.expires_in, name: result.member.name };
  } catch (err) {
    return fail(err);
  }
}

/** Verwaltung: eigenes Schild anlegen (Adresse zum Selbstbeschreiben eines NFC-Stickers). */
export async function createOwnTagAction(input: { slug: string }): Promise<ActionResult<{ tag: GroupTag }>> {
  try {
    const slug = SlugSchema.parse(input.slug);
    const tag = await createGroupTagCore(await sessionFor(slug));
    revalidatePath(`/g/${slug}/settings`);
    return { ok: true, tag };
  } catch (err) {
    return fail(err);
  }
}

/** Verwaltung: Schild von der Kasse lösen (eigene Schilder werden gelöscht). */
export async function releaseOwnTagAction(input: { slug: string; code: string }): Promise<ActionResult> {
  try {
    const slug = SlugSchema.parse(input.slug);
    await releaseGroupTagCore(await sessionFor(slug), input.code);
    revalidatePath(`/g/${slug}/settings`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ---------------------------------------------------------------------------
// Storno und Mitglied entfernen (Daten bleiben erhalten, siehe lib/api/void.ts)
// ---------------------------------------------------------------------------

const VoidSchema = z.object({ slug: SlugSchema, eventId: z.string().uuid() });

export async function voidEventAction(input: { slug: string; eventId: string }): Promise<ActionResult> {
  try {
    const { slug, eventId } = VoidSchema.parse(input);
    await voidEventCore(await sessionFor(slug), eventId);
    revalidatePath(`/g/${slug}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

const RemoveSchema = z.object({ slug: SlugSchema, memberId: z.string().uuid() });

export async function removeMemberAction(input: { slug: string; memberId: string }): Promise<ActionResult<{ name: string }>> {
  try {
    const { slug, memberId } = RemoveSchema.parse(input);
    const res = await removeMemberCore(await sessionFor(slug), memberId);
    revalidatePath(`/g/${slug}`);
    revalidatePath(`/g/${slug}/settings`);
    return { ok: true, name: res.name };
  } catch (err) {
    return fail(err);
  }
}

/** Verwaltung teilen oder zurücknehmen (lib/api/roles.ts). */
export async function setMemberRoleAction(input: {
  slug: string;
  memberId: string;
  role: MemberRole;
}): Promise<ActionResult<{ name: string; role: MemberRole }>> {
  try {
    const { slug, memberId } = RemoveSchema.parse(input);
    const res = await setMemberRoleCore(await sessionFor(slug), memberId, input.role);
    revalidatePath(`/g/${slug}`);
    revalidatePath(`/g/${slug}/settings`);
    return { ok: true, ...res };
  } catch (err) {
    return fail(err);
  }
}

// ---------------------------------------------------------------------------
// Firmenpaket: Mitglied anlegen, Geräte abmelden
// ---------------------------------------------------------------------------

/** Verwaltung: Mitglied anlegen; der persönliche Link gilt 24 Stunden und einmal. */
export async function addMemberAction(input: {
  slug: string;
  name: string;
}): Promise<ActionResult<{ memberId: string; name: string; code: string; link: string }>> {
  try {
    const slug = SlugSchema.parse(input.slug);
    const res = await addMemberCore(await sessionFor(slug), { name: input.name });
    revalidatePath(`/g/${slug}`);
    revalidatePath(`/g/${slug}/settings`);
    return { ok: true, memberId: res.member.id, name: res.member.name, code: res.code, link: res.link };
  } catch (err) {
    return fail(err);
  }
}

/** Verwaltung: ein Mitglied auf allen Geräten abmelden. */
export async function signOutMemberAction(input: { slug: string; memberId: string }): Promise<ActionResult<{ name: string }>> {
  try {
    const { slug, memberId } = RemoveSchema.parse(input);
    const res = await signOutMemberCore(await sessionFor(slug), memberId);
    return { ok: true, name: res.name };
  } catch (err) {
    return fail(err);
  }
}

/** Eigene andere Geräte abmelden; dieses bekommt sofort ein neues Cookie. */
export async function signOutOtherDevicesAction(input: { slug: string }): Promise<ActionResult> {
  try {
    const slug = SlugSchema.parse(input.slug);
    await setSessionCookie(await signOutOtherDevicesCore(await sessionFor(slug)));
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
