/**
 * DB-Row- und API-Response-Typen für den JSON-Layer.
 * Der Supabase-Client ist untypisiert (`select("*")` → any), deshalb casten
 * wir die Rows hier in explizite Formen — das ist zugleich der Vertrag, gegen
 * den die native iOS-App dekodiert.
 */

import type { CoffeeTime } from "@/lib/calendar/times";
import type { CalendarLinks } from "@/lib/calendar/token";
import type { EventType, MemberBalance, Transfer } from "@/lib/settlement/calculate";
import type { CleaningStatus } from "@/lib/cleaning";
import type { ApiTask } from "@/lib/bounty/types";
import type { LiveState } from "@/lib/live";
import type { Tip } from "@/lib/tips";

export interface GroupRow {
  id: string;
  slug: string;
  name: string;
  coffee_price_cents: number;
  currency: "EUR" | "CHF" | "USD" | "GBP";
  cleaning_interval_days: number;
  created_at: string;
  // Relaunch 1.0: Spalten aus 20261213100100_putzboerse.sql. Fehlen sie noch
  // (Migration nicht eingespielt), sind die Felder undefined.
  bounty_enabled?: boolean | null;
  machine_model?: string | null;
  machine_price_cents?: number | null;
  machine_lifetime_cups?: number | null;
  beans_price_cents_per_kg?: number | null;
  grams_per_cup?: number | null;
  extras_cents_per_cup?: number | null;
  /** Feste Kaffeezeiten (20261218100000_coffee_times.sql); roh aus der Datenbank, siehe parseCoffeeTimes. */
  coffee_times?: unknown;
  /** Offener Wiedereinstieg ohne Code (20261219110000_access_codes.sql); fehlt die Spalte, ist das Feld undefined. */
  open_join?: boolean | null;
  /** Büro-Modus und geschlossener Beitritt (20261225180000_firmenpaket.sql). */
  office_mode?: boolean | null;
  joins_open?: boolean | null;
}

export interface MemberRow {
  id: string;
  group_id: string;
  name: string;
  email: string | null;
  paypal_handle: string | null;
  role: "admin" | "member";
  active: boolean;
  created_at: string;
  last_seen_at: string;
  /** Siehe SessionPayload.v; fehlt die Spalte noch, gilt 0. */
  session_version?: number | null;
}

export interface EventRow {
  id: string;
  group_id: string;
  member_id: string;
  type: EventType;
  product_id: string | null;
  cost_cents: number | null;
  note: string | null;
  created_at: string;
  /** Putzbörse: erledigte Aufgabe (null bei freien Events). */
  task_id: string | null;
  /** Putzbörse: Dankeschön in Cents (null bei freien Events). */
  reward_cents: number | null;
  /** Storniert am (null = gültig). Stornierte Buchungen zählen nirgends mit, bleiben aber erhalten. */
  voided_at: string | null;
}

export interface ProductRow {
  id: string;
  group_id: string;
  name: string;
  created_at: string;
}

/** Mitglied im Snapshot (nur für angemeldete Mitglieder): mit Rolle, ohne PII. */
export interface PublicMember {
  id: string;
  name: string;
  role: "admin" | "member";
}

/** Mitglied auf dem Beitrittsbildschirm (ohne Anmeldung sichtbar): nur ID und Name. */
export interface JoinMember {
  id: string;
  name: string;
}

/** `group`-Block des Snapshots; auch Antwort von PATCH …/settings. */
export interface GroupBlock {
  slug: string;
  name: string;
  coffee_price_cents: number;
  currency: GroupRow["currency"];
  cleaning_interval_days: number;
  bounty_enabled: boolean;
  machine_model: string | null;
  // Additiv zu SPEC 3: Kostenrechner-Einstellungen (null = nicht gesetzt).
  machine_price_cents: number | null;
  machine_lifetime_cups: number | null;
  beans_price_cents_per_kg: number | null;
  grams_per_cup: number | null;
  extras_cents_per_cup: number | null;
  /** Additiv: true = bestehende Mitglieder kommen ohne Code wieder hinein (offene Kasse). */
  open_join: boolean;
  /** Additiv: Büro-Modus. Kaffees anderer Mitglieder stehen dann nirgends in der Antwort. */
  office_mode: boolean;
  /** Additiv: false = neue Mitglieder legt nur die Verwaltung an. */
  joins_open: boolean;
  /** Additiv: Gründung der Kasse (ISO). Begrenzt die Auswahl im Rückblick. */
  created_at: string;
}

export interface Hero {
  member_id: string;
  name: string;
  tasks_done_30d: number;
}

export interface GroupSnapshot {
  group: GroupBlock;
  /** Eigenes Mitglied. E-Mail und PayPal-Name gibt es nur hier, nie in `members`. */
  me: { member_id: string; name: string; role: "admin" | "member"; email: string | null; paypal_handle: string | null };
  /** Was ich aus abgeschlossenen Abrechnungen noch zu überweisen habe (Summe in Cents, 0 = nichts offen). */
  my_open_debt_cents: number;
  /** Additiv: Beginn des laufenden, noch nicht abgerechneten Zeitraums (ISO). Nur darin lässt sich stornieren. */
  covered_from: string;
  /** Kassenbestand in Cents (0 = leer). Liegt bei der Person, die die Kasse verwahrt. */
  kasse_cents: number;
  /** Feste Kaffeezeiten der Kasse (leer = keine eingetragen). */
  coffee_times: CoffeeTime[];
  /** Adressen des Kalenderabos dieser Kasse. Geheim: Wer sie kennt, sieht Name der Kasse und Kaffeezeiten. */
  calendar: CalendarLinks;
  members: PublicMember[];
  /** Additiv: Namen nicht mehr aktiver Mitglieder, die im Verlauf (`events`) vorkommen. */
  former_members: { id: string; name: string }[];
  events: EventRow[];
  products: ProductRow[];
  balances: MemberBalance[];
  cleaning: CleaningStatus;
  tasks: ApiTask[];
  live: LiveState;
  heroes: Hero[];
  tips: Tip[];
}

export interface SettlementTransfer extends Transfer {
  from_name: string;
  to_name: string;
  /** paypal.me-Deep-Link, falls Empfänger einen Handle hinterlegt hat. */
  paypal_url: string | null;
}

/** Überweisung aus einer abgeschlossenen Abrechnung, die noch nicht als bezahlt markiert ist. */
export interface OpenDebt {
  id: string;
  from_member_id: string;
  to_member_id: string;
  from_name: string;
  to_name: string;
  amount_cents: number;
  /** paypal.me-Link zum Bezahlen, falls die empfangende Person einen PayPal-Namen hinterlegt hat. */
  paypal_url: string | null;
  created_at: string;
}

export interface SettlementSnapshot {
  covered_from: string;
  balances: (MemberBalance & { name: string })[];
  transfers: SettlementTransfer[];
  /** Offene Überweisungen aus früheren, abgeschlossenen Abrechnungen der Kasse. */
  open_debts: OpenDebt[];
  /**
   * Kassenbestand: Überschuss bleibt in der Kasse und liegt bei der Person, die sie
   * verwahrt. `cents` gilt jetzt, `after_cents` nach einem Abschluss mit den gezeigten Überweisungen.
   */
  kasse: {
    cents: number;
    holder_id: string | null;
    holder_name: string | null;
    after_cents: number;
    holder_after_id: string | null;
    holder_after_name: string | null;
  };
  is_admin: boolean;
}
