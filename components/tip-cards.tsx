import { SPONSORED_LABEL, SPONSORED_REL } from "@/lib/affiliate";
import type { Tip } from "@/lib/tips";
import { Badge } from "@/components/ui/badge";

interface Props {
  tips: Tip[];
}

/** Interne Ziele (Zähl-Link /r/…, Kalenderdatei) relativ verlinken, damit sie auch auf Vorschau-Hosts funktionieren. */
function localHref(url: string): { href: string; external: boolean } {
  try {
    const u = new URL(url);
    if (u.pathname.startsWith("/r/")) return { href: u.pathname, external: true };
    // Kalenderabo: Im Web führt der Hinweis zu den Kaffeezeiten mit allen Abo-Wegen (die App öffnet die Adresse selbst).
    const cal = /^\/api\/cal\/([^/]+)\//.exec(u.pathname);
    if (cal) return { href: `/g/${cal[1]}/vorrat#kaffeezeiten`, external: false };
    if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/g/")) {
      return { href: u.pathname + u.search, external: false };
    }
    return { href: url, external: true };
  } catch {
    return { href: url, external: false };
  }
}

/**
 * Tipp-Karten der Kasse: Prognose, übliche Kaffeezeit, Pflegehinweise,
 * Tagesimpuls und (klar gekennzeichnet) Empfehlungen.
 */
export function TipCards({ tips }: Props) {
  if (tips.length === 0) return null;
  const disclosures = [...new Set(tips.map((t) => t.disclosure).filter((d): d is string => Boolean(d)))];

  return (
    <section aria-labelledby="tips-heading">
      <h2 id="tips-heading" className="kk-h3 text-espresso">
        Gut zu wissen
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {tips.map((tip) => {
          const link = tip.cta_url ? localHref(tip.cta_url) : null;
          return (
            <li key={tip.id}>
              <article className="flex h-full flex-col rounded-3xl bg-papier p-5 shadow-warm">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold leading-snug text-espresso">{tip.title}</h3>
                  {tip.sponsored && (
                    <Badge tone="kupfer" className="shrink-0">
                      {SPONSORED_LABEL}
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 flex-1 text-[0.9375rem] leading-relaxed text-roest">{tip.body}</p>
                {link && tip.cta_label && (
                  <a
                    href={link.href}
                    {...(link.external ? { target: "_blank" } : {})}
                    rel={tip.sponsored ? SPONSORED_REL : "noopener"}
                    className="mt-3 inline-flex min-h-[44px] items-center self-start rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer"
                  >
                    {tip.cta_label}
                  </a>
                )}
              </article>
            </li>
          );
        })}
      </ul>
      {disclosures.map((d) => (
        <p key={d} className="mt-2 text-xs text-roest">
          {d}
        </p>
      ))}
    </section>
  );
}
