/**
 * Bohnenprognose (SPEC 2.6), ganz ohne Modell:
 * Verbrauch der letzten 14 Tage × Gramm je Tasse gegen den letzten Bohnenkauf.
 *
 * Alles Integer (Gramm, Cents, Tage). Die Menge des letzten Kaufs kennen wir
 * nicht exakt: Ist ein Kilopreis hinterlegt, schätzen wir sie aus dem
 * Kaufbetrag, sonst nehmen wir eine 1-kg-Packung an.
 */

export const FORECAST_WINDOW_DAYS = 14;
export const DEFAULT_GRAMS_PER_CUP = 8;
export const DEFAULT_PACKAGE_GRAMS = 1000;
export const LOW_DAYS_THRESHOLD = 5;
/** Darüber nennen wir keine Tageszahl mehr. */
export const LONG_DAYS_THRESHOLD = 60;

const DAY_MS = 86_400_000;

export interface ForecastEvent {
  type: string;
  created_at: string;
  product_id?: string | null;
  cost_cents?: number | null;
}

export interface ForecastProduct {
  id: string;
  name: string;
}

export interface ForecastInput {
  events: ForecastEvent[];
  products: ForecastProduct[];
  grams_per_cup?: number | null;
  beans_price_cents_per_kg?: number | null;
  now: Date;
}

export type ForecastStatus = "unknown" | "ok" | "low" | "empty";

export interface BeanForecast {
  status: ForecastStatus;
  /** Ganze Tage, die die Bohnen rechnerisch noch reichen. */
  days_left: number | null;
  remaining_grams: number | null;
  last_purchase_at: string | null;
  /** Tassen in den letzten 14 Tagen. */
  cups_last_14d: number;
  /** true, wenn die Kaufmenge mangels Kilopreis als 1 kg angenommen wurde. */
  assumed_package: boolean;
}

const BEAN_RE = /(bohne|espresso|kaffee|coffee|beans|crema|röst|roest|arabica|robusta)/i;
const NOT_BEAN_RE = /(filter|milch|sahne|zucker|tabs|tablette|reinig|entkalk|becher|tasse|löffel|kapsel|pad)/i;

/** Erkennt Bohnenkäufe am Produktnamen ("Bohnen", "Espresso Crema 1kg" …). */
export function isBeanProduct(name: string): boolean {
  return BEAN_RE.test(name) && !NOT_BEAN_RE.test(name);
}

function divFloor(a: number, b: number): number {
  return (a - (a % b)) / b;
}

function positiveInt(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

export function forecastBeans(input: ForecastInput): BeanForecast {
  const nowMs = input.now.getTime();
  const grams = positiveInt(input.grams_per_cup) ?? DEFAULT_GRAMS_PER_CUP;
  const pricePerKg = positiveInt(input.beans_price_cents_per_kg);
  const beanProductIds = new Set(input.products.filter((p) => isBeanProduct(p.name)).map((p) => p.id));

  let lastPurchaseMs: number | null = null;
  let lastPurchaseCost: number | null = null;
  let cups14 = 0;
  const windowStart = nowMs - FORECAST_WINDOW_DAYS * DAY_MS;

  for (const e of input.events) {
    const t = Date.parse(e.created_at);
    if (!Number.isFinite(t) || t > nowMs) continue;
    if (e.type === "coffee") {
      if (t > windowStart) cups14 += 1;
    } else if (e.type === "purchase" && e.product_id && beanProductIds.has(e.product_id)) {
      if (lastPurchaseMs === null || t > lastPurchaseMs) {
        lastPurchaseMs = t;
        lastPurchaseCost = positiveInt(e.cost_cents);
      }
    }
  }

  if (lastPurchaseMs === null) {
    return {
      status: "unknown",
      days_left: null,
      remaining_grams: null,
      last_purchase_at: null,
      cups_last_14d: cups14,
      assumed_package: false,
    };
  }

  let bought = DEFAULT_PACKAGE_GRAMS;
  let assumed = true;
  if (pricePerKg !== null && lastPurchaseCost !== null) {
    bought = Math.min(10_000, Math.max(100, divFloor(lastPurchaseCost * 1000, pricePerKg)));
    assumed = false;
  }

  let cupsSince = 0;
  for (const e of input.events) {
    if (e.type !== "coffee") continue;
    const t = Date.parse(e.created_at);
    if (Number.isFinite(t) && t > lastPurchaseMs && t <= nowMs) cupsSince += 1;
  }

  const remaining = Math.max(0, bought - cupsSince * grams);
  const base = {
    remaining_grams: remaining,
    last_purchase_at: new Date(lastPurchaseMs).toISOString(),
    cups_last_14d: cups14,
    assumed_package: assumed,
  };

  if (remaining === 0) return { status: "empty", days_left: 0, ...base };
  if (cups14 === 0) return { status: "ok", days_left: null, ...base };

  // Tage = Restgramm / (Tassen je Tag × Gramm) = Rest × 14 / (Tassen14 × Gramm)
  const daysLeft = divFloor(remaining * FORECAST_WINDOW_DAYS, cups14 * grams);
  return { status: daysLeft <= LOW_DAYS_THRESHOLD ? "low" : "ok", days_left: daysLeft, ...base };
}

/** "Bohnen reichen noch etwa 4 Tage." */
export function forecastSentence(f: BeanForecast): string | null {
  if (f.status === "unknown") return null;
  if (f.status === "empty") return "Rechnerisch sind die Bohnen aufgebraucht. Zeit für Nachschub.";
  if (f.days_left === null) return null;
  if (f.days_left === 0) return "Die Bohnen reichen rechnerisch nur noch für heute.";
  if (f.days_left === 1) return "Bohnen reichen noch etwa einen Tag.";
  // Bei wenigen Buchungen käme sonst „noch etwa 1750 Tage“ heraus: genau gerechnet, aber unsinnig.
  if (f.days_left > LONG_DAYS_THRESHOLD) return "Die Bohnen reichen voraussichtlich länger als zwei Monate.";
  return `Bohnen reichen noch etwa ${f.days_left} Tage.`;
}
