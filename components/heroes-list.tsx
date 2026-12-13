import type { Hero } from "@/lib/api/types";

interface Props {
  heroes: Hero[];
  meId: string;
}

/** Kaffeehelden: wer in den letzten 30 Tagen Aufgaben an der Maschine erledigt hat. */
export function HeroesList({ heroes, meId }: Props) {
  if (heroes.length === 0) return null;
  return (
    <section aria-labelledby="heroes-heading">
      <h2 id="heroes-heading" className="font-display text-xl text-espresso">
        Kaffeehelden
      </h2>
      <p className="mt-1 text-sm text-roest">Erledigte Aufgaben in den letzten 30 Tagen.</p>
      <ol className="mt-3 grid gap-2">
        {heroes.map((h, i) => (
          <li key={h.member_id} className="flex items-center gap-3 rounded-xl bg-papier px-4 py-3 shadow-sm">
            <span className="font-display text-lg tabular-nums text-nuss" aria-hidden="true">
              {i + 1}
            </span>
            <span className="flex-1 font-medium text-espresso">
              {h.name}
              {h.member_id === meId ? " (du)" : ""}
            </span>
            <span className="text-sm tabular-nums text-roest">
              {h.tasks_done_30d === 1 ? "1 Aufgabe" : `${h.tasks_done_30d} Aufgaben`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
