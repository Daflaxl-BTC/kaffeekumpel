/**
 * Empfehlungen mit Partnerlinks (SPEC 2.7).
 *
 * Grundsätze:
 *   - Ziele sind ausschließlich Kategorie- oder Suchseiten der Händler.
 *     Keine einzelnen Produkte, keine Preise, keine erfundenen Adressen.
 *   - Tracking nur, wenn die jeweilige Partner-ID gesetzt ist. Fehlt sie, geht
 *     der Link ohne Tracking raus und wird NICHT als Werbung markiert.
 *   - Jeder getrackte Link trägt sichtbar "Werbelink" und
 *     rel="sponsored nofollow noopener".
 *   - Niemals Prämien, Freitassen oder andere Anreize an Klick oder Kauf koppeln.
 *   - Klicks laufen über /r/<id> und werden ohne Personenbezug gezählt.
 */

export type AffiliatePartner = "roastmarket" | "amazon";
export type AffiliateCategory = "beans" | "cleaning_tabs" | "descaler" | "milk_cleaner";

export const AWIN_ROASTMARKET_MID = "16916";
export const SPONSORED_LABEL = "Werbelink";
export const SPONSORED_REL = "sponsored nofollow noopener";
export const PLAIN_REL = "noopener";
export const AMAZON_DISCLOSURE = "Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.";

interface CatalogEntry {
  id: string;
  category: AffiliateCategory;
  partner: AffiliatePartner;
  title: string;
  description: string;
  /** Kategorie- oder Suchseite des Händlers. */
  target_url: string;
}

const CATEGORY_LABEL: Record<AffiliateCategory, string> = {
  beans: "Bohnen",
  cleaning_tabs: "Reinigungstabletten",
  descaler: "Entkalker",
  milk_cleaner: "Milchsystemreiniger",
};

const PARTNER_LABEL: Record<AffiliatePartner, string> = {
  roastmarket: "roastmarket",
  amazon: "Amazon",
};

const CATALOG: readonly CatalogEntry[] = [
  {
    id: "bohnen-roastmarket",
    category: "beans",
    partner: "roastmarket",
    title: "Kaffeebohnen",
    description: "Ganze Bohnen von kleinen und großen Röstereien, sortiert nach Geschmack und Zubereitung.",
    target_url: "https://www.roastmarket.de/kaffee/kaffeebohnen.html",
  },
  {
    id: "espressobohnen-roastmarket",
    category: "beans",
    partner: "roastmarket",
    title: "Espressobohnen",
    description: "Dunklere Röstungen für Siebträger und Vollautomat.",
    target_url: "https://www.roastmarket.de/kaffee/espresso/espressobohnen.html",
  },
  {
    id: "vollautomat-bohnen-roastmarket",
    category: "beans",
    partner: "roastmarket",
    title: "Bohnen für Vollautomaten",
    description: "Sorten, die im Vollautomaten gut funktionieren.",
    target_url: "https://www.roastmarket.de/kaffee/kaffeezubereitung/kaffee-vollautomaten.html",
  },
  {
    id: "reinigungstabletten-amazon",
    category: "cleaning_tabs",
    partner: "amazon",
    title: "Reinigungstabletten",
    description: "Für die Brühgruppe. Bitte zur Maschine passende Tabletten wählen.",
    target_url: "https://www.amazon.de/s?k=reinigungstabletten+kaffeevollautomat",
  },
  {
    id: "entkalker-amazon",
    category: "descaler",
    partner: "amazon",
    title: "Entkalker",
    description: "Flüssig oder als Tablette. Bitte die Angaben des Maschinenherstellers beachten.",
    target_url: "https://www.amazon.de/s?k=entkalker+kaffeevollautomat",
  },
  {
    id: "milchsystemreiniger-amazon",
    category: "milk_cleaner",
    partner: "amazon",
    title: "Milchsystemreiniger",
    description: "Löst Milchreste in Schläuchen und Aufschäumer.",
    target_url: "https://www.amazon.de/s?k=milchsystemreiniger+kaffeevollautomat",
  },
] as const;

export interface AffiliateEnv {
  AWIN_AFFILIATE_ID?: string | undefined;
  AMAZON_PARTNER_TAG?: string | undefined;
  /**
   * "true", sobald die iOS-App im Amazon PartnerNet eingetragen und freigegeben
   * ist. Vorher vergütet Amazon Klicks aus der App nicht, und ein Tag in der App
   * verstößt gegen die Regeln für mobile Apps. Bis dahin trägt nur das Web den Tag.
   */
  AMAZON_TAG_IN_APP?: string | undefined;
}

/** Wo der Link angezeigt wird: Website oder iOS-App. */
export type LinkChannel = "web" | "app";

/** Liest den Kanal aus ?via=…; alles außer "app" zählt als Web. */
export function linkChannel(value: string | null | undefined): LinkChannel {
  return value === "app" ? "app" : "web";
}

const AWIN_ID_RE = /^\d{3,12}$/;
const AMAZON_TAG_RE = /^[A-Za-z0-9_-]{3,40}$/;

function awinId(env: AffiliateEnv): string | null {
  const v = env.AWIN_AFFILIATE_ID?.trim();
  return v && AWIN_ID_RE.test(v) ? v : null;
}

function amazonTag(env: AffiliateEnv, channel: LinkChannel): string | null {
  if (channel === "app" && env.AMAZON_TAG_IN_APP?.trim() !== "true") return null;
  const v = env.AMAZON_PARTNER_TAG?.trim();
  return v && AMAZON_TAG_RE.test(v) ? v : null;
}

export interface ResolvedLink {
  id: string;
  partner: AffiliatePartner;
  /** Endgültige Zieladresse (mit oder ohne Tracking). */
  url: string;
  /** true = Partner-ID gesetzt, Link ist Werbung und muss gekennzeichnet werden. */
  tracked: boolean;
}

function resolveEntry(entry: CatalogEntry, env: AffiliateEnv, channel: LinkChannel): ResolvedLink {
  if (entry.partner === "roastmarket") {
    const id = awinId(env);
    if (!id) return { id: entry.id, partner: entry.partner, url: entry.target_url, tracked: false };
    const url =
      `https://www.awin1.com/cread.php?awinmid=${AWIN_ROASTMARKET_MID}` +
      `&awinaffid=${id}&ued=${encodeURIComponent(entry.target_url)}`;
    return { id: entry.id, partner: entry.partner, url, tracked: true };
  }
  const tag = amazonTag(env, channel);
  if (!tag) return { id: entry.id, partner: entry.partner, url: entry.target_url, tracked: false };
  const u = new URL(entry.target_url);
  u.searchParams.set("tag", tag);
  return { id: entry.id, partner: entry.partner, url: u.toString(), tracked: true };
}

const LINK_ID_RE = /^[a-z0-9-]{1,60}$/;

/** Für /r/<linkId>: null bei unbekannter oder ungültiger ID (kein offener Redirect). */
export function resolveAffiliateLink(
  linkId: string,
  env: AffiliateEnv = process.env as AffiliateEnv,
  channel: LinkChannel = "web",
): ResolvedLink | null {
  if (!LINK_ID_RE.test(linkId)) return null;
  const entry = CATALOG.find((e) => e.id === linkId);
  return entry ? resolveEntry(entry, env, channel) : null;
}

export interface Recommendation {
  id: string;
  category: AffiliateCategory;
  category_label: string;
  partner: AffiliatePartner;
  partner_label: string;
  title: string;
  description: string;
  /** Interner Zähl-Link: /r/<id>, in der App /r/<id>?via=app. */
  href: string;
  /** true → Label "Werbelink" zeigen und rel = SPONSORED_REL setzen. */
  sponsored: boolean;
  /** Passendes rel-Attribut für den Link. */
  rel: string;
}

function toRecommendation(entry: CatalogEntry, env: AffiliateEnv, channel: LinkChannel): Recommendation {
  const link = resolveEntry(entry, env, channel);
  return {
    id: entry.id,
    category: entry.category,
    category_label: CATEGORY_LABEL[entry.category],
    partner: entry.partner,
    partner_label: PARTNER_LABEL[entry.partner],
    title: entry.title,
    description: entry.description,
    href: channel === "app" ? `/r/${entry.id}?via=app` : `/r/${entry.id}`,
    sponsored: link.tracked,
    rel: link.tracked ? SPONSORED_REL : PLAIN_REL,
  };
}

/** Kompletter Katalog für die öffentliche Seite /empfehlungen und die Vorratsseite. */
export function getPublicRecommendations(
  env: AffiliateEnv = process.env as AffiliateEnv,
  channel: LinkChannel = "web",
): Recommendation[] {
  return CATALOG.map((e) => toRecommendation(e, env, channel));
}

export function getRecommendationsFor(
  category: AffiliateCategory,
  env: AffiliateEnv = process.env as AffiliateEnv,
  channel: LinkChannel = "web",
): Recommendation[] {
  return CATALOG.filter((e) => e.category === category).map((e) => toRecommendation(e, env, channel));
}

/** Der Amazon-Pflichtsatz ist nötig, sobald mindestens ein Amazon-Link getrackt ist. */
export function amazonDisclosureRequired(recs: Pick<Recommendation, "partner" | "sponsored">[]): boolean {
  return recs.some((r) => r.partner === "amazon" && r.sponsored);
}
