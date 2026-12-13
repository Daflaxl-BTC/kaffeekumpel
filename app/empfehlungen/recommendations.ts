/**
 * Kaufberatung für die öffentliche Seite /empfehlungen: worauf es je Kategorie ankommt.
 * Reine Texte ohne Links. Die Links zu Händlern kommen aus lib/affiliate.ts
 * (getPublicRecommendations) und werden auf der Seite darunter eingeblendet.
 */

import type { AffiliateCategory } from "@/lib/affiliate";

export interface Advice {
  id: string;
  category: AffiliateCategory;
  title: string;
  body: string;
}

export const CATEGORY_ORDER: AffiliateCategory[] = ["beans", "cleaning_tabs", "descaler", "milk_cleaner"];

export const CATEGORY_TITLES: Record<AffiliateCategory, string> = {
  beans: "Bohnen",
  cleaning_tabs: "Reinigungstabletten",
  descaler: "Entkalker",
  milk_cleaner: "Milchsystemreiniger",
};

export const CATEGORY_INTRO: Record<AffiliateCategory, string> = {
  beans: "Der größte Posten in jeder Kaffeekasse und der, den man am meisten schmeckt.",
  cleaning_tabs: "Für das Reinigungsprogramm der Brühgruppe.",
  descaler: "Kalk ist der häufigste Grund, warum Vollautomaten früh ausfallen.",
  milk_cleaner: "Nur nötig, wenn eure Maschine Milch aufschäumt.",
};

export const ADVICE: Advice[] = [
  {
    id: "bohnen-roestung",
    category: "beans",
    title: "Mittlere Röstung, trockene Bohne",
    body: "Für Vollautomaten eignen sich mittel geröstete Bohnen, die matt aussehen. Sehr dunkle, ölig glänzende Bohnen verkleben auf Dauer das Mahlwerk.",
  },
  {
    id: "bohnen-menge",
    category: "beans",
    title: "Lieber öfter kaufen als horten",
    body: "Achtet auf das Röstdatum und kauft so viel, wie ihr in vier bis sechs Wochen trinkt. Ein Kilo reicht bei 9 Gramm je Tasse für rund 110 Tassen.",
  },
  {
    id: "tabletten-zweck",
    category: "cleaning_tabs",
    title: "Lösen Kaffeefett, nicht Kalk",
    body: "Reinigungstabletten entfernen Kaffeeöle aus Brühgruppe und Auslauf. Sie ersetzen kein Entkalken. Die Anleitung eurer Maschine sagt, welche Tabletten passen und wie oft das Programm laufen soll.",
  },
  {
    id: "entkalker-art",
    category: "descaler",
    title: "Flüssigentkalker für Vollautomaten",
    body: "Nehmt einen Entkalker, der für Kaffeevollautomaten freigegeben ist, meist auf Basis von Milchsäure oder Amidosulfonsäure. Essig gehört nicht in die Maschine, er greift Dichtungen und Schläuche an.",
  },
  {
    id: "entkalker-takt",
    category: "descaler",
    title: "Der Takt hängt am Wasser",
    body: "Bei hartem Wasser ist das Entkalken deutlich öfter fällig. Ein Wasserfilter im Tank streckt den Abstand. Meldet sich die Maschine, nicht aufschieben.",
  },
  {
    id: "milch-taeglich",
    category: "milk_cleaner",
    title: "Täglich spülen, wöchentlich reinigen",
    body: "Milchreste sind der empfindlichste Teil der Maschine. Nach dem letzten Milchgetränk des Tages spülen, einmal je Woche mit einem Milchsystemreiniger durchlaufen lassen, der Eiweiß und Fett löst.",
  },
];
