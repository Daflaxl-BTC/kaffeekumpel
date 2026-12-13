/**
 * Empfehlungen für die öffentliche Seite /empfehlungen.
 *
 * TODO(relaunch-core): Sobald lib/affiliate.ts steht, die statische Liste unten
 * durch `getPublicRecommendations()` ersetzen (gleiche Form, siehe
 * PublicRecommendation). In app/empfehlungen/page.tsx ist dafür nur die eine
 * markierte Zeile zu ändern.
 */

export type RecommendationCategory = "bohnen" | "reinigungstabletten" | "entkalker" | "milchsystemreiniger";

export interface PublicRecommendation {
  id: string;
  category: RecommendationCategory;
  title: string;
  body: string;
  /** Ziel beim Händler. null = reine Kaufberatung ohne Link. */
  url: string | null;
  /** true = getrackter Partnerlink, wird sichtbar als "Werbelink" gekennzeichnet. */
  sponsored: boolean;
  /** Optional: Text des Links, z. B. "Bei roastmarket ansehen". */
  linkLabel?: string;
  /** Optional: Partner, falls die URL über /r/… läuft und der Händler daraus nicht erkennbar ist. */
  partner?: "amazon" | "awin" | null;
}

export const CATEGORY_TITLES: Record<RecommendationCategory, string> = {
  bohnen: "Bohnen",
  reinigungstabletten: "Reinigungstabletten",
  entkalker: "Entkalker",
  milchsystemreiniger: "Milchsystemreiniger",
};

export const CATEGORY_ORDER: RecommendationCategory[] = ["bohnen", "reinigungstabletten", "entkalker", "milchsystemreiniger"];

/** Vorläufige Liste: nur Kaufberatung, bewusst ohne Produkt-Links. */
export const STATIC_RECOMMENDATIONS: PublicRecommendation[] = [
  {
    id: "bohnen-roestung",
    category: "bohnen",
    title: "Mittlere Röstung, trockene Bohne",
    body: "Für Vollautomaten eignen sich mittel geröstete Bohnen, die matt aussehen. Sehr dunkle, ölig glänzende Bohnen verkleben auf Dauer das Mahlwerk.",
    url: null,
    sponsored: false,
  },
  {
    id: "bohnen-menge",
    category: "bohnen",
    title: "Lieber öfter kaufen als horten",
    body: "Achtet auf das Röstdatum und kauft so viel, wie ihr in vier bis sechs Wochen trinkt. Ein Kilo reicht bei 9 Gramm je Tasse für rund 110 Tassen.",
    url: null,
    sponsored: false,
  },
  {
    id: "tabletten-zweck",
    category: "reinigungstabletten",
    title: "Lösen Kaffeefett, nicht Kalk",
    body: "Reinigungstabletten entfernen Kaffeeöle aus Brühgruppe und Auslauf. Sie ersetzen kein Entkalken. Die Anleitung eurer Maschine sagt, welche Tabletten passen und wie oft das Programm laufen soll.",
    url: null,
    sponsored: false,
  },
  {
    id: "entkalker-art",
    category: "entkalker",
    title: "Flüssigentkalker für Vollautomaten",
    body: "Nehmt einen Entkalker, der für Kaffeevollautomaten freigegeben ist, meist auf Basis von Milchsäure oder Amidosulfonsäure. Essig gehört nicht in die Maschine, er greift Dichtungen und Schläuche an.",
    url: null,
    sponsored: false,
  },
  {
    id: "entkalker-takt",
    category: "entkalker",
    title: "Der Takt hängt am Wasser",
    body: "Bei hartem Wasser ist das Entkalken deutlich öfter fällig. Ein Wasserfilter im Tank streckt den Abstand. Meldet sich die Maschine, nicht aufschieben.",
    url: null,
    sponsored: false,
  },
  {
    id: "milch-taeglich",
    category: "milchsystemreiniger",
    title: "Täglich spülen, wöchentlich reinigen",
    body: "Milchreste sind der empfindlichste Teil der Maschine. Nach dem letzten Milchgetränk des Tages spülen, einmal je Woche mit einem Milchsystemreiniger durchlaufen lassen, der Eiweiß und Fett löst.",
    url: null,
    sponsored: false,
  },
];

/** Enthält die Liste einen Amazon-Link? Dann ist der Partnerhinweis Pflicht. */
export function hasAmazonLink(items: PublicRecommendation[]): boolean {
  return items.some((item) => {
    if (!item.url) return false;
    if (item.partner === "amazon") return true;
    try {
      const host = new URL(item.url, "https://kaffeekumpel.eu").hostname.toLowerCase();
      return /(^|\.)amazon\.[a-z.]+$/.test(host) || host === "amzn.to" || host === "amzn.eu";
    } catch {
      return false;
    }
  });
}
