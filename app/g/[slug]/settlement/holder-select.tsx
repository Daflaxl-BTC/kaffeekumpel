"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

interface Props {
  slug: string;
  members: { id: string; name: string }[];
  /** Wer die Kasse nach diesem Abschluss verwahrt. */
  value: string | null;
}

/**
 * Übergabe der Kasse: Die Verwaltung wählt, wer sie künftig verwahrt. Die Seite
 * rechnet mit der Auswahl neu, damit die Überweisungen vor dem Abschluss sichtbar sind.
 */
export function HolderSelect({ slug, members, value }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="mt-3 block text-sm text-roest">
      <span className="font-medium text-espresso">Wer verwahrt die Kasse künftig?</span>
      <select
        className="mt-1 block min-h-[44px] w-full rounded-xl border border-holz-200 bg-crema px-3 text-espresso disabled:opacity-60"
        value={value ?? ""}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          startTransition(() => {
            router.replace(`/g/${slug}/settlement${id ? `?verwahrer=${id}` : ""}`, { scroll: false });
          });
        }}
      >
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <span className="mt-1 block">
        Wechselt die Kasse, überweist die bisherige Person den Bestand an die neue. Das steht dann unten bei den
        Überweisungen.
      </span>
    </label>
  );
}
