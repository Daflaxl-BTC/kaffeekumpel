import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadGroupState, type GroupState } from "@/lib/api/groups";
import {
  AMAZON_DISCLOSURE,
  SPONSORED_LABEL,
  amazonDisclosureRequired,
  getPublicRecommendations,
  type AffiliateCategory,
  type Recommendation,
} from "@/lib/affiliate";
import { forecastSentence } from "@/lib/insights/forecast";
import { plannerSentence } from "@/lib/insights/planner";
import { formatCups, formatDayClock, formatDuration } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import type { ApiTask } from "@/lib/bounty/types";
import { CoffeeTimes } from "./coffee-times";

export const metadata = { title: "Vorrat und Pflege" };

const card = "rounded-3xl bg-papier p-5 shadow-warm";
const linkButton =
  "inline-flex min-h-[44px] items-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

const CATEGORY_ORDER: { category: AffiliateCategory; heading: string; intro: string }[] = [
  { category: "beans", heading: "Bohnen", intro: "Wenn der Vorrat zur Neige geht." },
  { category: "cleaning_tabs", heading: "Reinigungstabletten", intro: "Für die regelmäßige Reinigung der Brühgruppe." },
  { category: "milk_cleaner", heading: "Milchsystemreiniger", intro: "Für Maschinen mit Milchaufschäumer." },
  { category: "descaler", heading: "Entkalker", intro: "Je nach Wasserhärte alle paar Wochen fällig." },
];

function taskStatus(task: ApiTask, now: number): string {
  if (task.state === "idle") return `Wieder fällig in ${formatDuration(Date.parse(task.due_at) - now)}.`;
  if (task.state === "claimed") return `Reserviert${task.claimed_by ? ` von ${task.claimed_by.name}` : ""}.`;
  if (task.state === "assigned") {
    return `Wartet seit ${formatDayClock(task.due_at)} Uhr${task.assigned_to ? `, ${task.assigned_to.name} ist dran` : ""}.`;
  }
  return `Fällig seit ${formatDayClock(task.due_at)} Uhr, Dankeschön ${formatCups(task.reward_cups)}.`;
}

function RecommendationLink({ rec }: { rec: Recommendation }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl bg-crema p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-espresso">
          {rec.title} <span className="font-normal text-roest">bei {rec.partner_label}</span>
        </p>
        {rec.sponsored && (
          <Badge tone="kupfer" className="shrink-0">
            {SPONSORED_LABEL}
          </Badge>
        )}
      </div>
      <p className="text-sm text-roest">{rec.description}</p>
      <a href={rec.href} target="_blank" rel={rec.rel} className={`${linkButton} self-start bg-papier`}>
        Bei {rec.partner_label} ansehen
      </a>
    </li>
  );
}

export default async function VorratPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  const now = new Date();
  let state: GroupState;
  try {
    state = await loadGroupState(session, { now });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    if (err instanceof ApiError && err.status === 401) redirect(`/g/${slug}/join`);
    throw err;
  }
  const { group, tasks, me } = state.snapshot;
  const forecast = state.forecast;
  const sentence = forecast ? forecastSentence(forecast) : null;
  const recs = getPublicRecommendations();
  const nowMs = now.getTime();

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pb-24 pt-6 text-espresso">
      <Link
        href={`/g/${slug}`}
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-nuss underline-offset-4 hover:underline"
      >
        Zurück zur Kasse
      </Link>
      <h1 className="mt-1 font-display text-3xl font-semibold">Vorrat und Pflege</h1>
      <p className="mt-1 text-sm text-roest">{group.name}</p>

      <div className="mt-6 grid gap-5">
        <section className={card} aria-labelledby="beans-heading">
          <h2 id="beans-heading" className="font-display text-xl font-semibold">
            Bohnen
          </h2>
          {forecast && forecast.status !== "unknown" ? (
            <>
              <p className="mt-2 font-display text-2xl leading-snug">
                {sentence ?? "Der Vorrat reicht, in den letzten 14 Tagen wurde kein Kaffee eingetragen."}
              </p>
              <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm text-roest">
                <dt>Letzter Bohnenkauf</dt>
                <dd>
                  {forecast.last_purchase_at
                    ? new Date(forecast.last_purchase_at).toLocaleDateString("de-DE", {
                        day: "numeric",
                        month: "long",
                        timeZone: "Europe/Berlin",
                      })
                    : "unbekannt"}
                </dd>
                <dt>Tassen in den letzten 14 Tagen</dt>
                <dd className="tabular-nums">{forecast.cups_last_14d}</dd>
                <dt>Rechnerischer Rest</dt>
                <dd className="tabular-nums">{forecast.remaining_grams ?? 0} g</dd>
              </dl>
              <p className="mt-3 text-xs text-roest">
                Das ist eine Schätzung aus euren Buchungen.{" "}
                {forecast.assumed_package
                  ? "Wir gehen von einer 1-kg-Packung beim letzten Kauf aus. Mit hinterlegtem Kilopreis wird es genauer."
                  : "Die Kaufmenge leiten wir aus Kaufbetrag und hinterlegtem Kilopreis ab."}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-roest">
              Noch kein Bohnenkauf eingetragen. Trag den nächsten Einkauf in der Kasse mit dem Namen „Bohnen“ ein,
              dann schätzen wir, wie lange der Vorrat reicht.
            </p>
          )}
          {me.role === "admin" && (
            <Link href={`/g/${slug}/settings`} className={`${linkButton} mt-4`}>
              Kilopreis und Gramm je Tasse einstellen
            </Link>
          )}
        </section>

        <section className={card} aria-labelledby="care-heading">
          <h2 id="care-heading" className="font-display text-xl font-semibold">
            Pflege
          </h2>
          {group.machine_model && <p className="mt-1 text-sm text-roest">Maschine: {group.machine_model}</p>}
          {group.bounty_enabled && tasks.length > 0 ? (
            <ul className="mt-3 grid gap-2">
              {tasks.map((task) => (
                <li key={task.id} className="rounded-xl bg-crema px-4 py-3">
                  <p className="font-medium">{task.title}</p>
                  <p className="text-sm text-roest">{taskStatus(task, nowMs)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-roest">
              {state.snapshot.cleaning.days_since_last === null
                ? "Bisher ist keine Reinigung eingetragen."
                : state.snapshot.cleaning.days_since_last === 0
                  ? "Heute wurde zuletzt geputzt."
                  : `Zuletzt geputzt vor ${state.snapshot.cleaning.days_since_last} ${state.snapshot.cleaning.days_since_last === 1 ? "Tag" : "Tagen"}.`}{" "}
              Mit der Putzbörse seht ihr hier, was wann fällig ist.
            </p>
          )}
          <p className="mt-3 text-xs text-roest">
            Intervalle sind Richtwerte. Bitte gleicht sie mit der Anleitung des Herstellers ab.
          </p>
        </section>

        <section className={card} aria-labelledby="time-heading" id="kaffeezeiten">
          <h2 id="time-heading" className="font-display text-xl font-semibold">
            Kaffeezeiten
          </h2>
          <CoffeeTimes
            slug={slug}
            initialTimes={state.snapshot.coffee_times}
            usualSentence={state.plan.best ? plannerSentence(state.plan.best) : null}
            calendar={state.snapshot.calendar}
          />
        </section>

        <section className={card} aria-labelledby="recs-heading">
          <h2 id="recs-heading" className="font-display text-xl font-semibold">
            Nachschub
          </h2>
          <p className="mt-1 text-sm text-roest">
            Hier findet ihr passende Kategorien bei Händlern. Mit „{SPONSORED_LABEL}“ markierte Links sind Werbung:
            Kauft ihr darüber ein, erhält Kaffeekumpel eine Provision, für euch bleibt der Preis gleich. Ein Klick
            oder Kauf ändert nichts an eurer Kasse.
          </p>
          <div className="mt-4 grid gap-5">
            {CATEGORY_ORDER.map(({ category, heading, intro }) => {
              const items = recs.filter((r) => r.category === category);
              if (items.length === 0) return null;
              return (
                <div key={category}>
                  <h3 className="font-display text-lg font-semibold">{heading}</h3>
                  <p className="text-sm text-roest">{intro}</p>
                  <ul className="mt-2 grid gap-2">
                    {items.map((rec) => (
                      <RecommendationLink key={rec.id} rec={rec} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {amazonDisclosureRequired(recs) && <p className="mt-4 text-xs text-roest">{AMAZON_DISCLOSURE}</p>}
        </section>
      </div>
    </main>
  );
}
