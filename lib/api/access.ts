/**
 * Anmeldung bestehender Mitglieder auf einem neuen Gerät.
 *
 * Wer das Kürzel kennt, sieht die Namen der Kasse. Um sich als eines dieser
 * Mitglieder anzumelden, braucht es einen sechsstelligen Code: per E-Mail an die
 * im Profil hinterlegte Adresse oder von der Verwaltung erzeugt. Kassen mit
 * `open_join` bleiben beim alten, offenen Einstieg.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";
import { isSchemaMissing } from "@/lib/db/errors";
import { siteUrl } from "@/lib/site";
import { mailConfigured, sendMail } from "@/lib/mail/resend";
import { accessCodeMail } from "@/lib/mail/templates";
import {
  ADMIN_CODES_PER_HOUR,
  ADMIN_CODE_TTL_SECONDS,
  EMAIL_CODE_TTL_SECONDS,
  decideEmailBudget,
  decideEmailSend,
  escapeLikePattern,
  generateAccessCode,
  type EmailBudgetDecision,
  hashAccessCode,
  isAccessCode,
  maskEmail,
} from "@/lib/auth/access-code";

const NOT_READY = "Die Anmeldung per Code ist gerade nicht verfügbar. Bitte versuch es später noch einmal.";
export const NO_EMAIL_MESSAGE =
  "Für dieses Mitglied ist keine E-Mail hinterlegt. Bitte eine Verwalterin oder einen Verwalter eurer Kasse um einen Zugangscode.";

export const CodeRequestSchema = z.object({
  slug: z.string().min(6).max(6),
  member_id: z.string().uuid(),
});

export const CodeRedeemSchema = CodeRequestSchema.extend({
  code: z.string().max(40),
});

interface TargetMember {
  group: { id: string; name: string; slug: string };
  member: { id: string; name: string; email: string | null; session_version?: number | null };
}

async function loadTarget(slug: string, memberId: string): Promise<TargetMember> {
  const sb = supabaseService();
  const { data: group } = await sb.from("groups").select("id, name, slug").eq("slug", slug).maybeSingle();
  if (!group) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");
  const { data: member } = await sb
    .from("members")
    // "*": session_version gibt es erst nach 20261225180000_firmenpaket.sql.
    .select("*")
    .eq("id", memberId)
    .eq("group_id", group.id)
    .eq("active", true)
    .maybeSingle();
  if (!member) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");
  return {
    group: group as TargetMember["group"],
    member: member as TargetMember["member"],
  };
}

export interface CodeRequestResult {
  sent: boolean;
  email_hint: string | null;
  expires_in: number | null;
  message: string;
}

/** Link aus der E-Mail: öffnet die App (Universal Link) oder die Beitrittsseite mit vorausgefülltem Code. */
export function accessCodeLink(slug: string, memberId: string, code: string): string {
  const query = new URLSearchParams({ m: memberId, code });
  return `${siteUrl()}/g/${slug}/join?${query.toString()}`;
}

const BUDGET_MESSAGES: Record<Exclude<EmailBudgetDecision, { allowed: true }>["reason"], string> = {
  member_day: "Für heute haben wir dir schon genug Codes geschickt. Bitte schau in dein Postfach oder frag eure Verwaltung nach einem Zugangscode.",
  failed_day: "Heute gab es zu viele falsche Eingaben. Bitte frag eure Verwaltung nach einem Zugangscode.",
  address_day: "An diese Adresse sind heute schon genug Codes gegangen. Bitte frag eure Verwaltung nach einem Zugangscode.",
  global_hour: "Der Versand von Codes ist gerade gebremst. Bitte versuch es später noch einmal oder frag eure Verwaltung.",
};

/**
 * Tagesbudgets vor jedem E-Mail-Code: je Mitglied, nach Fehlversuchen, je
 * Empfängeradresse über alle Kassen und insgesamt je Stunde. Schützt vor Raten
 * über Wochen und davor, dass unser Absender als Spamschleuder dient.
 */
async function enforceEmailBudget(
  sb: ReturnType<typeof supabaseService>,
  memberId: string,
  email: string,
  now: Date,
): Promise<void> {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();

  const [memberDay, attempts, sameAddress, globalHour] = await Promise.all([
    sb.from("access_codes").select("id", { count: "exact", head: true }).eq("member_id", memberId).eq("via", "email").gt("created_at", dayAgo),
    sb.from("access_codes").select("attempts").eq("member_id", memberId).gt("created_at", dayAgo),
    sb.from("members").select("id").ilike("email", escapeLikePattern(email)).limit(100),
    sb.from("access_codes").select("id", { count: "exact", head: true }).eq("via", "email").gt("created_at", hourAgo),
  ]);
  const firstError = memberDay.error ?? attempts.error ?? sameAddress.error ?? globalHour.error;
  if (firstError) {
    if (isSchemaMissing(firstError)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", firstError.message);
  }

  const ids = ((sameAddress.data ?? []) as { id: string }[]).map((m) => m.id);
  let addressDay = 0;
  if (ids.length > 0) {
    const { count, error } = await sb
      .from("access_codes")
      .select("id", { count: "exact", head: true })
      .in("member_id", ids)
      .eq("via", "email")
      .gt("created_at", dayAgo);
    if (error) throw new ApiError(500, "db_error", error.message);
    addressDay = count ?? 0;
  }

  const decision = decideEmailBudget({
    memberDay: memberDay.count ?? 0,
    failedDay: ((attempts.data ?? []) as { attempts: number }[]).reduce((sum, r) => sum + (r.attempts ?? 0), 0),
    addressDay,
    globalHour: globalHour.count ?? 0,
  });
  if (!decision.allowed) {
    if (decision.reason === "global_hour") {
      console.error("[access] Globales Stundenlimit für E-Mail-Codes erreicht:", globalHour.count);
      throw new ApiError(503, "mail_throttled", BUDGET_MESSAGES.global_hour, { retry_after_seconds: 3600 });
    }
    throw new ApiError(429, "too_many_codes", BUDGET_MESSAGES[decision.reason], { retry_after_seconds: 3600 });
  }
}

/** POST /api/v1/auth/code */
export async function requestAccessCodeCore(raw: unknown, now: Date = new Date()): Promise<CodeRequestResult> {
  const input = CodeRequestSchema.parse(raw);
  const { group, member } = await loadTarget(input.slug, input.member_id);

  const email = member.email?.trim() ?? "";
  if (!email) {
    return { sent: false, email_hint: null, expires_in: null, message: NO_EMAIL_MESSAGE };
  }
  if (!mailConfigured()) {
    throw new ApiError(503, "mail_unavailable", "Der E-Mail-Versand ist gerade nicht verfügbar. Bitte eure Verwaltung um einen Zugangscode.");
  }

  const sb = supabaseService();
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const { data: recent, error: recentErr } = await sb
    .from("access_codes")
    .select("created_at")
    .eq("member_id", member.id)
    .eq("via", "email")
    .gt("created_at", hourAgo);
  if (recentErr) {
    if (isSchemaMissing(recentErr)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", "Der Code konnte nicht erzeugt werden.");
  }
  const decision = decideEmailSend(
    ((recent ?? []) as { created_at: string }[]).map((r) => r.created_at),
    now,
  );
  if (!decision.allowed) {
    const message =
      decision.reason === "cooldown"
        ? "Wir haben dir gerade erst einen Code geschickt. Bitte schau in dein Postfach, auch in den Spam-Ordner."
        : "Zu viele Codes in kurzer Zeit. Bitte versuch es später noch einmal oder frag eure Verwaltung nach einem Zugangscode.";
    throw new ApiError(429, "too_many_codes", message, { retry_after_seconds: decision.retry_after_seconds });
  }

  await enforceEmailBudget(sb, member.id, email, now);

  const code = generateAccessCode();
  const { data: row, error: insertErr } = await sb
    .from("access_codes")
    .insert({
      group_id: group.id,
      member_id: member.id,
      code_hash: hashAccessCode(member.id, code),
      via: "email",
      expires_at: new Date(now.getTime() + EMAIL_CODE_TTL_SECONDS * 1000).toISOString(),
    })
    .select("id")
    .single();
  if (insertErr || !row) {
    if (isSchemaMissing(insertErr)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", "Der Code konnte nicht erzeugt werden.");
  }

  const mail = await sendMail(
    accessCodeMail({
      to: email,
      memberName: member.name,
      groupName: group.name,
      code,
      link: accessCodeLink(group.slug, member.id, code),
      minutes: Math.round(EMAIL_CODE_TTL_SECONDS / 60),
    }),
  );
  if (!mail.ok) {
    // Ohne zugestellte E-Mail ist der Code wertlos und soll die Sendebremse nicht belasten.
    await sb.from("access_codes").delete().eq("id", (row as { id: string }).id);
    throw new ApiError(503, "mail_unavailable", "Die E-Mail konnte gerade nicht verschickt werden. Bitte versuch es gleich noch einmal oder frag eure Verwaltung nach einem Zugangscode.");
  }

  const hint = maskEmail(email);
  return {
    sent: true,
    email_hint: hint,
    expires_in: EMAIL_CODE_TTL_SECONDS,
    message: `Wir haben dir einen Code an ${hint} geschickt.`,
  };
}

/** POST /api/v1/auth/redeem → neue Session für das Mitglied. */
export async function redeemAccessCodeCore(raw: unknown): Promise<SessionPayload> {
  const input = CodeRedeemSchema.parse(raw);
  // Leerzeichen aus dem Einfügen verzeihen, sonst streng sechs Ziffern.
  const code = input.code.replace(/\s+/g, "");
  if (!isAccessCode(code)) {
    throw new ApiError(401, "invalid_code", "Der Code hat sechs Ziffern.");
  }
  const { group, member } = await loadTarget(input.slug, input.member_id);

  const sb = supabaseService();
  const { data, error } = await sb.rpc("redeem_access_code", {
    p_group_id: group.id,
    p_member_id: member.id,
    p_code_hash: hashAccessCode(member.id, code),
  });
  if (error) {
    if (isSchemaMissing(error) || error.code === "PGRST202" || error.code === "42883") {
      throw new ApiError(503, "feature_unavailable", NOT_READY);
    }
    throw new ApiError(500, "db_error", "Der Code konnte nicht geprüft werden.");
  }

  const outcome = typeof data === "string" ? data : "";
  if (outcome === "ok") {
    return {
      group_id: group.id,
      slug: group.slug,
      member_id: member.id,
      name: member.name,
      v: member.session_version ?? 0,
    };
  }
  if (outcome === "locked") {
    throw new ApiError(429, "too_many_attempts", "Zu viele Fehlversuche. Bitte fordere einen neuen Code an.");
  }
  if (outcome === "wrong") {
    throw new ApiError(401, "invalid_code", "Der Code stimmt nicht. Bitte prüf die sechs Ziffern.");
  }
  throw new ApiError(401, "invalid_code", "Der Code ist nicht mehr gültig. Bitte fordere einen neuen an.");
}

export interface AdminCodeResult {
  code: string;
  /** Persönlicher Link: öffnet die Anmeldung mit Mitglied und Code vorausgefüllt. */
  link: string;
  expires_in: number;
  member: { id: string; name: string };
}

/** POST /api/v1/groups/:slug/members/:id/access-code (nur Verwaltung). */
export async function createAdminAccessCodeCore(
  session: SessionPayload,
  memberId: string,
  now: Date = new Date(),
  opts: { silent?: boolean } = {},
): Promise<AdminCodeResult> {
  const targetId = z.string().uuid().parse(memberId);
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);

  const sb = supabaseService();
  const { data: target } = await sb
    .from("members")
    .select("id, name")
    .eq("id", targetId)
    .eq("group_id", group.id)
    .eq("active", true)
    .maybeSingle();
  if (!target) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");

  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const { count, error: countErr } = await sb
    .from("access_codes")
    .select("id", { count: "exact", head: true })
    .eq("group_id", group.id)
    .eq("via", "admin")
    .gt("created_at", hourAgo);
  if (countErr) {
    if (isSchemaMissing(countErr)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", "Der Code konnte nicht erzeugt werden.");
  }
  if ((count ?? 0) >= ADMIN_CODES_PER_HOUR) {
    throw new ApiError(429, "too_many_codes", "Zu viele Zugangscodes in kurzer Zeit. Bitte versuch es später noch einmal.");
  }

  const code = generateAccessCode();
  const { error } = await sb.from("access_codes").insert({
    group_id: group.id,
    member_id: (target as { id: string }).id,
    code_hash: hashAccessCode((target as { id: string }).id, code),
    via: "admin",
    created_by: me.id,
    expires_at: new Date(now.getTime() + ADMIN_CODE_TTL_SECONDS * 1000).toISOString(),
  });
  if (error) {
    if (isSchemaMissing(error)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", "Der Code konnte nicht erzeugt werden.");
  }

  if (!opts.silent) {
    await logAudit({ group_id: group.id, actor_id: me.id, target_id: targetId, action: "access_code_created" });
  }

  return {
    code,
    link: accessCodeLink(group.slug, targetId, code),
    expires_in: ADMIN_CODE_TTL_SECONDS,
    member: { id: (target as { id: string }).id, name: (target as { name: string }).name },
  };
}
