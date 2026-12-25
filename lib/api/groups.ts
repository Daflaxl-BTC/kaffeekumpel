/**
 * Gruppen-Kernlogik — geteilt von Web-Server-Actions und /api/v1-Routes.
 * Reine DB-Operationen ohne Cookie-/Revalidate-Seiteneffekte: der Aufrufer
 * entscheidet, ob er ein Cookie setzt (Web) oder ein Token zurückgibt (App).
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { generateSlug, isValidSlug, normalizeSlug } from "@/lib/slug";
import { computeCleaningStatus } from "@/lib/cleaning";
import { siteUrl } from "@/lib/site";
import { coffeeTimesSentence, parseCoffeeTimes } from "@/lib/calendar/times";
import { calendarLinks } from "@/lib/calendar/token";
import { loadMyOpenDebtCents } from "@/lib/api/settlement";
import { parseCarry, settleWithKasse } from "@/lib/settlement/calculate";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { isCurrentSession, loadGroup, toGroupBlock, NOT_A_MEMBER, SIGNED_OUT } from "@/lib/api/context";
import { MIN_MEMBERS_FOR_PATTERNS, officeCleaning, officeEvents, officeTasks, startOfBerlinDay } from "@/lib/office-mode";
import { freeFormerName, nameTaken, UNIQUE_VIOLATION } from "@/lib/api/member-names";
import { isLiveEvent, loadEventsAfter, normalizeEvent } from "@/lib/api/events-load";
import { initBountyForNewGroup } from "@/lib/bounty/seed";
import { listTasks } from "@/lib/bounty/store";
import { presentTasks } from "@/lib/bounty/present";
import { computeHeroes, isChoreEvent, DAY_MS, KONTO_WINDOW_DAYS } from "@/lib/bounty/logic";
import { computeLive } from "@/lib/live";
import { forecastBeans, type BeanForecast } from "@/lib/insights/forecast";
import { planCoffeeTimes, type CoffeePlan } from "@/lib/insights/planner";
import { getDailyImpulse, type ImpulseFacts } from "@/lib/ai/impulse";
import { berlinDay } from "@/lib/ai/model";
import { getPublicRecommendations, type AffiliateEnv, type LinkChannel } from "@/lib/affiliate";
import { buildTips } from "@/lib/tips";
import type {
  MemberRow,
  EventRow,
  ProductRow,
  GroupSnapshot,
  PublicMember,
  JoinMember,
} from "@/lib/api/types";

export const CreateGroupSchema = z.object({
  groupName: z.string().trim().min(1).max(80),
  myName: z.string().trim().min(1).max(50),
  coffeePrice: z.coerce.number().min(0).max(100),
});
export type CreateGroupInput = z.infer<typeof CreateGroupSchema>;

/** Legt Gruppe + ersten Admin an, gibt die neue Session zurück. */
export async function createGroupCore(input: CreateGroupInput): Promise<SessionPayload> {
  const sb = supabaseService();
  const coffeePriceCents = Math.round(input.coffeePrice * 100);

  let slug = "";
  let groupId = "";
  for (let i = 0; i < 5; i++) {
    const candidate = generateSlug();
    const { data, error } = await sb
      .from("groups")
      .insert({ slug: candidate, name: input.groupName, coffee_price_cents: coffeePriceCents })
      .select("id, slug")
      .single();
    if (!error && data) {
      slug = data.slug;
      groupId = data.id;
      break;
    }
    if (error?.message?.includes("Invalid API key") || error?.code === "PGRST301") {
      throw new ApiError(500, "supabase_key_invalid", "SUPABASE_KEY_INVALID");
    }
    if (error && error.code !== "23505") {
      throw new ApiError(500, "db_error", error.message ?? "unbekannt");
    }
  }
  if (!slug) throw new ApiError(500, "slug_generation_failed", "Konnte keinen eindeutigen Slug generieren.");

  const { data: member, error: memberErr } = await sb
    .from("members")
    .insert({ group_id: groupId, name: input.myName, role: "admin" })
    .select("id, name")
    .single();
  if (memberErr || !member) {
    throw new ApiError(500, "member_create_failed", memberErr?.message ?? "Mitglied konnte nicht angelegt werden");
  }

  // Neue Kassen starten mit Putzbörse (SPEC 2.1, Punkt 7). Wirft nie: Fehlen
  // die Migrationen noch, bleibt die Kasse ohne Putzbörse.
  await initBountyForNewGroup(groupId);

  return { group_id: groupId, slug, member_id: member.id, name: member.name };
}

export const JoinSchema = z.object({
  slug: z
    .string()
    .max(20)
    .transform((v) => normalizeSlug(v))
    .refine((v) => isValidSlug(v), "Ungültiges Kürzel"),
  mode: z.enum(["existing", "new"]),
  existingMemberId: z.string().uuid().optional(),
  newName: z.string().trim().min(1).max(50).optional(),
});
export type JoinInput = z.infer<typeof JoinSchema>;

/**
 * Braucht der Wiedereinstieg als bestehendes Mitglied einen Code?
 * Nur wenn die Kasse ausdrücklich geschlossen ist. Fehlt die Spalte noch
 * (Migration nicht eingespielt), bleibt es beim alten, offenen Einstieg.
 */
export function joinNeedsVerification(group: { open_join?: unknown }): boolean {
  return group.open_join === false;
}

/** Dürfen neue Mitglieder mit dem Kürzel allein beitreten? Fehlt die Spalte noch, ja. */
export function joinsAreOpen(group: { joins_open?: unknown }): boolean {
  return group.joins_open !== false;
}

export const JOINS_CLOSED_MESSAGE =
  "Diese Kasse nimmt neue Mitglieder nur über die Verwaltung auf. Bitte sie, dich anzulegen; du bekommst dann einen persönlichen Zugang.";

/** So viele neue Mitglieder je Kasse und Stunde. Ein großes Büro kommt damit hin, ein Skript nicht. */
export const MAX_JOINS_PER_HOUR = 60;

async function enforceJoinBrake(sb: ReturnType<typeof supabaseService>, groupId: string, now: Date): Promise<void> {
  const { count, error } = await sb
    .from("members")
    .select("id", { count: "exact", head: true })
    .eq("group_id", groupId)
    .gt("created_at", new Date(now.getTime() - 60 * 60 * 1000).toISOString());
  // Zählen ist eine Bremse, keine Voraussetzung.
  if (error) {
    console.error("[join] Beitrittsbremse nicht prüfbar:", error.code);
    return;
  }
  if ((count ?? 0) >= MAX_JOINS_PER_HOUR) {
    throw new ApiError(
      429,
      "too_many_joins",
      "Gerade treten sehr viele auf einmal bei. Bitte versuch es in einer Stunde noch einmal.",
      { retry_after_seconds: 3600 },
    );
  }
}

/**
 * Legt ein Mitglied an. Trägt den Namen nur noch ein entferntes Mitglied, darf er wieder
 * benutzt werden. Geteilt von Beitritt und „Mitglied anlegen“ der Verwaltung.
 */
export async function insertMember(
  sb: ReturnType<typeof supabaseService>,
  groupId: string,
  name: string,
  now: Date = new Date(),
): Promise<{ id: string; name: string }> {
  await enforceJoinBrake(sb, groupId, now);
  const insert = () => sb.from("members").insert({ group_id: groupId, name }).select("id, name").single();
  let { data: member, error } = await insert();
  if (error?.code === UNIQUE_VIOLATION) {
    if (!(await freeFormerName(sb, groupId, name))) throw nameTaken();
    ({ data: member, error } = await insert());
    if (error?.code === UNIQUE_VIOLATION) throw nameTaken();
  }
  if (error || !member) {
    if (error) console.error("[join] Beitritt fehlgeschlagen:", error.code, error.message);
    throw new ApiError(409, "join_failed", "Der Beitritt hat nicht geklappt. Bitte versuch es noch einmal.");
  }
  return member as { id: string; name: string };
}

/** Tritt einer bestehenden Gruppe bei (als bestehendes oder neues Mitglied). */
export async function joinGroupCore(input: JoinInput): Promise<SessionPayload> {
  const sb = supabaseService();
  // "*": open_join gibt es erst nach 20261219110000_access_codes.sql.
  const { data: group } = await sb.from("groups").select("*").eq("slug", input.slug).single();
  if (!group) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");

  let memberId: string;
  let memberName: string;
  let version = 0;

  if (input.mode === "existing" && input.existingMemberId) {
    const { data: member } = await sb
      .from("members")
      // "*": session_version gibt es erst nach 20261225180000_firmenpaket.sql.
      .select("*")
      .eq("id", input.existingMemberId)
      .eq("group_id", group.id)
      .eq("active", true)
      .maybeSingle();
    if (!member) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");
    // Das Kürzel allein genügt nicht mehr, um sich als bestehendes Mitglied anzumelden.
    if (joinNeedsVerification(group as { open_join?: unknown })) {
      throw new ApiError(
        409,
        "verification_required",
        "Bitte bestätige mit einem Code, dass du es bist. Du bekommst ihn per E-Mail oder von eurer Verwaltung.",
      );
    }
    memberId = member.id;
    memberName = member.name;
    version = (member as MemberRow).session_version ?? 0;
  } else if (input.mode === "new" && input.newName) {
    if (!joinsAreOpen(group as { joins_open?: unknown })) {
      throw new ApiError(403, "joins_closed", JOINS_CLOSED_MESSAGE);
    }
    const member = await insertMember(sb, group.id, input.newName);
    memberId = member.id;
    memberName = member.name;
  } else {
    throw new ApiError(422, "invalid_input", "Ungültige Eingabe");
  }

  return { group_id: group.id, slug: input.slug, member_id: memberId, name: memberName, v: version };
}

/** Öffentliche Mitgliederliste (ohne PII) für den Join-Screen. */
export async function listPublicMembers(
  slug: string,
): Promise<{ name: string; verification_required: boolean; joins_open: boolean; members: JoinMember[] }> {
  const sb = supabaseService();
  const { data: group } = await sb.from("groups").select("*").eq("slug", slug).single();
  if (!group) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");

  // Ohne Rolle: Wer nur das Kürzel kennt, soll nicht sehen, wer die Kasse verwaltet.
  // Die App liest die Rolle hier tolerant und nimmt sonst "member" an.
  const { data: members } = await sb
    .from("members")
    .select("id, name")
    .eq("group_id", group.id)
    .eq("active", true)
    .order("created_at", { ascending: true });

  return {
    name: group.name,
    // Additiv: sagt der App vorab, ob bestehende Mitglieder einen Code brauchen.
    verification_required: joinNeedsVerification(group as { open_join?: unknown }),
    joins_open: joinsAreOpen(group as { joins_open?: unknown }),
    members: (members ?? []) as JoinMember[],
  };
}

/** Basisadresse für absolute Links in API-Antworten. */
export function appBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return siteUrl(env);
}

export interface GroupState {
  snapshot: GroupSnapshot;
  /** Interne ID (nicht Teil des API-Vertrags), z. B. für den Realtime-Kanal. */
  group_id: string;
  /** Aktive Mitglieder mit allen Spalten (nur serverseitig verwenden). */
  members: MemberRow[];
  forecast: BeanForecast | null;
  plan: CoffeePlan;
  /** Beginn des laufenden Abrechnungszeitraums. */
  covered_from: string;
  /** true, wenn nicht alle Events des Zeitraums geladen werden konnten. */
  events_truncated: boolean;
}

export interface GroupStateOptions {
  now?: Date;
  /** Nachgelagerte Arbeit (in Next.js: `after`). Ohne Angabe gibt es keinen Modellaufruf. */
  schedule?: (job: () => Promise<void>) => void;
  /** Wer liest: Website (Standard) oder iOS-App über die API. Steuert die Partnerlinks. */
  channel?: LinkChannel;
}

/**
 * Voller Lesezustand einer Kasse: Stammdaten, Salden des laufenden
 * Abrechnungszeitraums, Putzbörse, Live-Lage, Kaffeehelden und Tipps.
 * Geteilt von der Web-Kassenansicht und GET /api/v1/groups/:slug.
 */
export async function loadGroupState(session: SessionPayload, opts: GroupStateOptions = {}): Promise<GroupState> {
  const now = opts.now ?? new Date();
  const sb = supabaseService();
  const group = await loadGroup(session.slug);
  const bountyEnabled = group.bounty_enabled === true;
  const officeMode = group.office_mode === true;
  const windowStart = new Date(now.getTime() - KONTO_WINDOW_DAYS * DAY_MS).toISOString();

  const [membersRes, productsRes, recentRes, lastSettlementRes, windowEvents, taskRows, myOpenDebtCents] = await Promise.all([
    sb.from("members").select("*").eq("group_id", group.id).eq("active", true).order("created_at", { ascending: true }),
    sb.from("products").select("*").eq("group_id", group.id).order("name"),
    (officeMode
      ? // Schon in der Abfrage: Sonst füllten fremde Kaffees die 30 Zeilen, und vom Rest bliebe fast nichts.
        sb.from("events").select("*").eq("group_id", group.id).or(`type.neq.coffee,member_id.eq.${session.member_id}`)
      : sb.from("events").select("*").eq("group_id", group.id)
    )
      .order("created_at", { ascending: false })
      .limit(30),
    sb
      .from("settlements")
      // "*": carry gibt es erst nach 20261213100400_settlement_carry.sql.
      .select("*")
      .eq("group_id", group.id)
      .order("finalized_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    loadEventsAfter(sb, group.id, windowStart),
    bountyEnabled ? listTasks(group.id) : Promise.resolve(null),
    loadMyOpenDebtCents(sb, session.member_id),
  ]);

  const memberList = (membersRes.data ?? []) as MemberRow[];
  const productList = (productsRes.data ?? []) as ProductRow[];
  // Verlauf: Die Website zeigt Stornos durchgestrichen. Die App kennt das Feld noch nicht und
  // würde sie wie gültige Buchungen anzeigen, also bekommt sie nur gültige.
  const loadedRecent = ((recentRes.data ?? []) as EventRow[])
    .map(normalizeEvent)
    .filter((e) => opts.channel !== "app" || isLiveEvent(e));

  const coveredFrom = lastSettlementRes.data?.covered_to
    ? new Date(lastSettlementRes.data.covered_to as string).toISOString()
    : new Date(group.created_at).toISOString();

  const recentEvents = officeMode ? officeEvents(loadedRecent, session.member_id, coveredFrom) : loadedRecent;

  // Reicht der Abrechnungszeitraum weiter zurück als das 90-Tage-Fenster, den Rest nachladen.
  let allEvents = windowEvents.events;
  let truncated = windowEvents.truncated;
  if (coveredFrom < windowStart && !truncated) {
    const older = await loadEventsAfter(sb, group.id, coveredFrom, windowStart);
    allEvents = [...allEvents, ...older.events];
    truncated = older.truncated;
  }

  const cleaning = computeCleaningStatus(
    memberList,
    allEvents.filter((e) => e.type === "cleaning"),
    group.cleaning_interval_days,
    now,
  );

  const coveredFromMs = Date.parse(coveredFrom);
  // Persönliche Stände samt Übertrag aus der letzten Abrechnung; der Kassenbestand zählt nicht dazu.
  const { balances, kasse_cents: kasseCents } = settleWithKasse(
    allEvents
      .filter((e) => Date.parse(e.created_at) > coveredFromMs)
      .map((e) => ({ member_id: e.member_id, type: e.type, cost_cents: e.cost_cents, reward_cents: e.reward_cents })),
    group.coffee_price_cents,
    memberList.map((m) => m.id),
    { carry: parseCarry((lastSettlementRes.data as { carry?: unknown } | null)?.carry) },
  );

  const names = new Map(memberList.map((m) => [m.id, m.name]));
  const choreEvents = allEvents.filter(isChoreEvent);
  const tasks =
    bountyEnabled && taskRows ? presentTasks(taskRows, memberList, choreEvents, group.coffee_price_cents, now) : [];
  const live = computeLive(officeMode ? allEvents.filter((e) => e.type === "round") : allEvents, names, now);
  const heroes = bountyEnabled && !officeMode
    ? computeHeroes(memberList, choreEvents, now).map((h) => ({ ...h, name: names.get(h.member_id) ?? "?" }))
    : [];

  const forecast = forecastBeans({
    events: allEvents,
    products: productList,
    grams_per_cup: group.grams_per_cup,
    beans_price_cents_per_kg: group.beans_price_cents_per_kg,
    now,
  });
  const showPattern = !officeMode || memberList.length >= MIN_MEMBERS_FOR_PATTERNS;
  const plan = planCoffeeTimes(showPattern ? allEvents : [], now);

  let impulse: string | null = null;
  // Im Büro-Modus geht nichts an ein Sprachmodell, auch keine Summen.
  if (opts.schedule && !officeMode && allEvents.length > 0) {
    const today = berlinDay(now);
    const weekAgo = now.getTime() - 7 * DAY_MS;
    let coffeesToday = 0;
    let coffees7d = 0;
    for (const e of allEvents) {
      if (e.type !== "coffee") continue;
      const t = Date.parse(e.created_at);
      if (t > weekAgo) coffees7d += 1;
      if (berlinDay(new Date(t)) === today) coffeesToday += 1;
    }
    const facts: ImpulseFacts = {
      coffees_today: coffeesToday,
      coffees_7d: coffees7d,
      active_members: memberList.length,
      open_tasks: tasks.filter((t) => t.state === "open" || t.state === "assigned").length,
      beans_days_left: forecast.days_left,
      weekday: ((now.getUTCDay() + 6) % 7) + 1,
    };
    impulse = await getDailyImpulse(group.id, facts, now, opts.schedule);
  }

  const coffeeTimes = parseCoffeeTimes(group.coffee_times);
  const calendar = calendarLinks(group.slug, group.id);

  const tips = buildTips({
    appUrl: appBaseUrl(),
    slug: group.slug,
    tasks,
    forecast,
    bestSlot: plan.best,
    fixedTimesSentence: coffeeTimesSentence(coffeeTimes),
    calendarUrl: calendar.https_url,
    impulse,
    recommendations: getPublicRecommendations(process.env as AffiliateEnv, opts.channel ?? "web"),
  });

  // Namen ehemaliger oder entfernter Mitglieder, die im Verlauf noch vorkommen.
  const activeIdsForFeed = new Set(memberList.map((m) => m.id));
  const missingIds = [...new Set(recentEvents.map((e) => e.member_id))].filter((id) => !activeIdsForFeed.has(id));
  let formerMembers: { id: string; name: string }[] = [];
  if (missingIds.length > 0) {
    const { data } = await sb.from("members").select("id, name").eq("group_id", group.id).in("id", missingIds);
    formerMembers = (data ?? []) as { id: string; name: string }[];
  }

  const me = memberList.find((m) => m.id === session.member_id);
  // Wer die Kasse verlassen hat, liest mit einem alten Cookie oder Token nichts mehr.
  if (!me) throw new ApiError(401, "unauthenticated", NOT_A_MEMBER);
  if (!isCurrentSession(session, me)) throw new ApiError(401, "unauthenticated", SIGNED_OUT);
  const isAdmin = me.role === "admin";
  const activeIds = new Set(memberList.map((m) => m.id));

  return {
    group_id: group.id,
    members: memberList,
    forecast,
    plan,
    covered_from: coveredFrom,
    events_truncated: truncated,
    snapshot: {
      group: toGroupBlock(group),
      me: {
        member_id: session.member_id,
        name: me.name,
        role: me.role === "admin" ? "admin" : "member",
        email: me.email ?? null,
        paypal_handle: me.paypal_handle ?? null,
      },
      my_open_debt_cents: myOpenDebtCents,
      covered_from: coveredFrom,
      kasse_cents: kasseCents,
      coffee_times: coffeeTimes,
      calendar,
      members: memberList.map((m) => ({ id: m.id, name: m.name, role: m.role })),
      former_members: formerMembers,
      events: recentEvents,
      // Ein Artikel entsteht mit dem ersten Einkauf: Auch seine Uhrzeit ist im Büro-Modus keine Auskunft wert.
      products: officeMode
        ? productList.map((p) => ({ ...p, created_at: startOfBerlinDay(p.created_at).toISOString() }))
        : productList,
      // Offene Beträge ehemaliger Mitglieder stehen nur in der Abrechnung.
      // Im Büro-Modus sieht nur die Verwaltung die Stände anderer: Aus einem Stand, der sich
      // bewegt, ließe sich sonst ablesen, wer gerade getrunken hat.
      balances: balances.filter(
        (b) => activeIds.has(b.member_id) && (!officeMode || isAdmin || b.member_id === me.id),
      ),
      cleaning: officeMode ? officeCleaning(cleaning, me.id) : cleaning,
      tasks: officeMode ? officeTasks(tasks, me.id) : tasks,
      live,
      heroes,
      tips,
    },
  };
}

/** GET /api/v1/groups/:slug */
export async function getGroupSnapshot(session: SessionPayload, opts: GroupStateOptions = {}): Promise<GroupSnapshot> {
  return (await loadGroupState(session, opts)).snapshot;
}
