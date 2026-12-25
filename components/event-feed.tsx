import { Coffee, Sparkles, Milk, ShoppingBag, BellRing } from "lucide-react";
import { formatEuro, relativeDayDE, relativeTimeDE } from "@/lib/utils";
import { VoidEventButton } from "@/components/void-event-button";
import { canOfferVoid } from "@/lib/void-rules";
import { coffeePriceOf } from "@/lib/settlement/calculate";

interface Event {
  id: string;
  type: string;
  member_id: string;
  product_id: string | null;
  cost_cents: number | null;
  note: string | null;
  created_at: string;
  task_id?: string | null;
  reward_cents?: number | null;
  voided_at?: string | null;
}

interface Member { id: string; name: string }
interface Product { id: string; name: string }

interface Props {
  events: Event[];
  members: Member[];
  products: Product[];
  coffeePriceCents: number;
  currency: string;
  /** Titel der Putzbörsen-Aufgaben, um erledigte Aufgaben beim Namen zu nennen. */
  tasks?: { id: string; title: string }[];
  /** Für den Storno-Knopf. Ohne Angabe gibt es keinen. */
  storno?: { slug: string; meId: string; isAdmin: boolean; coveredFrom: string };
  /** Büro-Modus: eigene Kennung. Bei Buchungen anderer steht dann nur der Tag. */
  dayOnlyExcept?: string | null;
}

const KNOWN_TYPES = new Set(["coffee", "cleaning", "refill", "purchase", "round"]);

export function EventFeed({ events, members, products, coffeePriceCents, currency, tasks = [], storno, dayOnlyExcept = null }: Props) {
  const visible = events.filter((e) => KNOWN_TYPES.has(e.type));
  if (visible.length === 0) {
    return (
      <div className="rounded-2xl bg-papier p-6 text-center text-sm text-roest shadow-warm-sm">
        Noch nichts los. Tipp oben auf „Kaffee“, um loszulegen.
      </div>
    );
  }

  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? "Jemand";
  const productName = (id: string | null) => products.find((p) => p.id === id)?.name ?? "Einkauf";
  const taskTitle = (id: string | null | undefined) => (id ? tasks.find((t) => t.id === id)?.title : undefined);

  return (
    <ul className="grid gap-1.5">
      {visible.map((e) => (
        <li key={e.id} className="flex items-center gap-3 rounded-xl bg-papier px-4 py-3 shadow-warm-sm">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hafer text-nuss"
            aria-hidden="true"
          >
            <Icon type={e.type} />
          </div>
          <div className="min-w-0 flex-1">
            <div className={`text-sm ${e.voided_at ? "text-roest line-through decoration-roest/60" : "text-espresso"}`}>
              <span className="font-semibold">{memberName(e.member_id)}</span>{" "}
              {labelFor(e, productName, taskTitle, coffeePriceCents, currency)}
            </div>
            <div className="text-xs text-roest">
              {e.voided_at ? "Storniert, zählt nicht mehr. " : ""}
              {dayOnlyExcept && e.member_id !== dayOnlyExcept && e.type !== "round"
                ? relativeDayDE(new Date(e.created_at))
                : relativeTimeDE(new Date(e.created_at))}
              {e.note ? `, ${e.note}` : ""}
            </div>
          </div>
          {storno && canOfferVoid(e, storno) && (
            <VoidEventButton slug={storno.slug} eventId={e.id} foreign={e.member_id !== storno.meId} />
          )}
        </li>
      ))}
    </ul>
  );
}

function Icon({ type }: { type: string }) {
  if (type === "coffee") return <Coffee className="h-4 w-4" />;
  if (type === "cleaning") return <Sparkles className="h-4 w-4" />;
  if (type === "refill") return <Milk className="h-4 w-4" />;
  if (type === "round") return <BellRing className="h-4 w-4" />;
  return <ShoppingBag className="h-4 w-4" />;
}

function labelFor(
  e: Event,
  productName: (id: string | null) => string,
  taskTitle: (id: string | null | undefined) => string | undefined,
  coffeePriceCents: number,
  currency: string,
): string {
  if (e.type === "coffee") return `hat einen Kaffee getrunken (${formatEuro(coffeePriceOf(e, coffeePriceCents), currency)})`;
  if (e.type === "round") return "hat zur Kaffeerunde gerufen";
  if (e.type === "cleaning" || e.type === "refill") {
    const title = taskTitle(e.task_id);
    const base = title
      ? `hat erledigt: ${title}`
      : e.type === "cleaning"
        ? "hat die Maschine geputzt"
        : "hat nachgefüllt";
    const reward = e.reward_cents && e.reward_cents > 0 ? `, Dankeschön ${formatEuro(e.reward_cents, currency)}` : "";
    return base + reward;
  }
  const cost = e.cost_cents ? ` für ${formatEuro(e.cost_cents, currency)}` : "";
  return `hat ${productName(e.product_id)}${cost} gekauft`;
}
