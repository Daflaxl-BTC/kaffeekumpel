import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hostingProvider } from "@/lib/hosting";
import type { GroupSnapshot } from "@/lib/api/types";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";
import { GroupView } from "@/components/group-view";

/**
 * Nur für die Entwicklung: Kassenansicht mit festen Beispieldaten, ohne Datenbank.
 * Dient der Sichtprüfung (Putzbörse offen, reserviert, Pflichtrunde; zwei Personen
 * an der Maschine; Tipps samt Werbelink). In Produktion (Vercel-Production oder
 * Hetzner) liefert die Route 404. Knöpfe rufen echte Server Actions auf und
 * schlagen hier ohne Sitzung fehl; das ist gewollt.
 */

export const metadata: Metadata = {
  title: "Kassenansicht (Entwicklung)",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const SLUG = "H3K7QP";
const GROUP_ID = "00000000-0000-4000-8000-000000000001";
const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

function sample(now: Date): GroupSnapshot {
  const t = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const jana = { member_id: id(11), name: "Jana" };
  const tom = { member_id: id(12), name: "Tom" };
  const anna = { member_id: id(13), name: "Anna" };
  const mira = { member_id: id(14), name: "Mira" };
  const ev = (n: number, member_id: string, type: "coffee" | "cleaning" | "refill" | "purchase" | "round", minutesAgo: number, extra: Partial<GroupSnapshot["events"][number]> = {}) => ({
    id: id(40 + n),
    group_id: GROUP_ID,
    member_id,
    type,
    product_id: null,
    cost_cents: null,
    note: null,
    created_at: t(-minutesAgo),
    task_id: null,
    reward_cents: null,
    voided_at: null,
    ...extra,
  });

  return {
    group: {
      slug: SLUG,
      name: "Büro 2. OG",
      coffee_price_cents: 30,
      currency: "EUR",
      cleaning_interval_days: 7,
      bounty_enabled: true,
      machine_model: "DeLonghi Magnifica S",
      machine_price_cents: 60000,
      machine_lifetime_cups: 10000,
      beans_price_cents_per_kg: 1800,
      grams_per_cup: 9,
      extras_cents_per_cup: 3,
      open_join: false,
      office_mode: false,
      joins_open: true,
      created_at: t(-60 * 24 * 90),
    },
    me: { ...jana, role: "admin", email: null, paypal_handle: null },
    my_open_debt_cents: 0,
    covered_from: t(-60 * 24 * 7),
    kasse_cents: 0,
    coffee_times: [],
    calendar: {
      https_url: `https://www.kaffeekumpel.eu/api/cal/${SLUG}/beispiel.ics`,
      webcal_url: `webcal://www.kaffeekumpel.eu/api/cal/${SLUG}/beispiel.ics`,
      google_url: "https://calendar.google.com/calendar/render",
    },
    members: [
      { id: jana.member_id, name: jana.name, role: "admin" },
      { id: tom.member_id, name: tom.name, role: "member" },
      { id: anna.member_id, name: anna.name, role: "member" },
      { id: mira.member_id, name: mira.name, role: "member" },
    ],
    former_members: [],
    events: [
      ev(1, tom.member_id, "coffee", 3),
      ev(2, anna.member_id, "coffee", 6),
      ev(3, mira.member_id, "round", 8),
      ev(4, jana.member_id, "cleaning", 190, { task_id: id(21), reward_cents: 60 }),
      ev(5, mira.member_id, "purchase", 1500, { product_id: id(31), cost_cents: 1799 }),
      ev(6, tom.member_id, "refill", 1700),
    ],
    products: [{ id: id(31), group_id: GROUP_ID, name: "Bohnen", created_at: t(-40000) }],
    balances: [
      { member_id: jana.member_id, balance_cents: -420 },
      { member_id: tom.member_id, balance_cents: -1260 },
      { member_id: anna.member_id, balance_cents: 0 },
      { member_id: mira.member_id, balance_cents: 1680 },
    ],
    cleaning: { next_up: null, last_cleaned_by: null, last_cleaned_at: null, days_since_last: null, urgency: "ok" },
    tasks: [
      {
        id: id(22),
        kind: "weekly",
        title: "Brühgruppe und Milchsystem reinigen",
        state: "open",
        due_at: t(-26 * 60),
        reward_cups: 4,
        reward_max_cups: 6,
        reward_cents: 120,
        next_raise_at: t(22 * 60 - 12),
        claimed_by: null,
        claimed_until: null,
        assigned_to: null,
        last_done_at: t(-8 * 24 * 60),
        last_done_by: mira,
        reward_base_cups: 2,
        assign_at: null,
        interval_hours: 168,
      },
      {
        id: id(21),
        kind: "daily",
        title: "Tresterbehälter und Schale leeren",
        state: "claimed",
        due_at: t(-9 * 60),
        reward_cups: 2,
        reward_max_cups: 3,
        reward_cents: 60,
        next_raise_at: null,
        claimed_by: tom,
        claimed_until: t(95),
        assigned_to: null,
        last_done_at: t(-33 * 60),
        last_done_by: jana,
        reward_base_cups: 1,
        assign_at: null,
        interval_hours: 24,
      },
      {
        id: id(23),
        kind: "descale",
        title: "Entkalken",
        state: "assigned",
        due_at: t(-9 * 24 * 60),
        reward_cups: 4,
        reward_max_cups: 8,
        reward_cents: 120,
        next_raise_at: null,
        claimed_by: null,
        claimed_until: null,
        assigned_to: jana,
        last_done_at: t(-39 * 24 * 60),
        last_done_by: anna,
        reward_base_cups: 4,
        assign_at: t(-20 * 60),
        interval_hours: 720,
      },
      {
        id: id(24),
        kind: "refill",
        title: "Bohnen und Wasser auffüllen",
        state: "idle",
        due_at: t(14 * 60),
        reward_cups: 0,
        reward_max_cups: 2,
        reward_cents: 0,
        next_raise_at: null,
        claimed_by: null,
        claimed_until: null,
        assigned_to: null,
        last_done_at: t(-10 * 60),
        last_done_by: tom,
        reward_base_cups: 1,
        assign_at: null,
        interval_hours: 24,
      },
    ],
    live: {
      window_minutes: 10,
      at_machine: [
        { ...tom, at: t(-3) },
        { ...anna, at: t(-6) },
      ],
      round: { called_by: mira, at: t(-8) },
    },
    heroes: [
      { ...mira, tasks_done_30d: 6 },
      { ...jana, tasks_done_30d: 4 },
      { ...tom, tasks_done_30d: 1 },
    ],
    tips: [
      {
        id: "beans_low",
        kind: "forecast",
        title: "Bohnen reichen noch etwa 4 Tage",
        body: "Bei eurem Verbrauch der letzten zwei Wochen ist der Vorrat am Freitag aufgebraucht.",
        cta_label: null,
        cta_url: null,
        sponsored: false,
        disclosure: null,
      },
      {
        id: "planner",
        kind: "planner",
        title: "Eure übliche Kaffeezeit",
        body: "Dienstags trefft ihr euch meist gegen 9:30 an der Maschine.",
        cta_label: "In den Kalender",
        cta_url: `https://kaffeekumpel.eu/api/v1/groups/${SLUG}/planner.ics`,
        sponsored: false,
        disclosure: null,
      },
      {
        id: "affiliate_descaler",
        kind: "affiliate",
        title: "Entkalker zur Hand?",
        body: "Das Entkalken ist fällig. Flüssig oder als Tablette, bitte die Angaben des Maschinenherstellers beachten.",
        cta_label: "Entkalker bei Amazon",
        cta_url: "https://kaffeekumpel.eu/r/entkalker-amazon",
        sponsored: true,
        disclosure: AMAZON_DISCLOSURE,
      },
      {
        id: "impulse",
        kind: "impulse",
        title: "Heute",
        body: "Sieben Tassen bis zum Mittag, und die Schale ist schon reserviert. Läuft bei euch.",
        cta_label: null,
        cta_url: null,
        sponsored: false,
        disclosure: null,
      },
    ],
  };
}

export default async function DevKassePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; tap?: string; tag?: string }>;
}) {
  const production = process.env.NODE_ENV === "production";
  if (production && (process.env.VERCEL_ENV === "production" || hostingProvider() === "hetzner")) notFound();

  const sp = await searchParams;
  const now = new Date();
  return (
    <GroupView
      slug={SLUG}
      snapshot={sample(now)}
      serverNow={now.toISOString()}
      welcome={sp.welcome === "1"}
      tap={sp.tap === "1"}
      pendingTag={sp.tag === "1" ? "7K3M9QXT" : null}
    />
  );
}
