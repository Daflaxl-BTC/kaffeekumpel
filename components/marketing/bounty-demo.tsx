"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Putzbörse zum Ausprobieren. Bildet die Regeln der wöchentlichen Reinigung nach
 * (Basis 2, Schritt 2, Deckel 6, Erhöhung je Tag; danach Pflichtrunde zurück auf Basis).
 * Reine Vorführung, es wird nichts gespeichert.
 */

const BASE = 2;
const STEP = 2;
const CAP = 6;

interface Stage {
  label: string;
  cups: number;
  mandatory: boolean;
  text: string;
}

const STAGES: Stage[] = [
  { label: "heute", cups: BASE, mandatory: false, text: "Gerade fällig geworden. Das Dankeschön startet bei 2 Freitassen." },
  { label: "1 Tag", cups: BASE + STEP, mandatory: false, text: "Niemand hat zugegriffen, also steigt das Dankeschön auf 4 Freitassen." },
  { label: "2 Tagen", cups: CAP, mandatory: false, text: "Höchststand. Mehr als 6 Freitassen gibt es nicht." },
  {
    label: "3 Tagen",
    cups: BASE,
    mandatory: true,
    text: "Pflichtrunde. Das Dankeschön fällt auf 2 Freitassen zurück und die Aufgabe ist jetzt der Person zugeteilt, die zuletzt am wenigsten geputzt hat.",
  },
];

type Phase = "open" | "claimed" | "done";

function Cup({ filled, index }: { filled: boolean; index: number }) {
  return (
    <svg viewBox="0 0 48 48" className="h-9 w-9 sm:h-11 sm:w-11" aria-hidden="true">
      <g transform="rotate(34 22 26)">
        <rect x="36" y="21.5" width="11" height="9" rx="4.5" fill={filled ? "#F7F1E8" : "#5B3A1E"} />
      </g>
      <circle cx="22" cy="26" r="18" fill={filled ? "#F7F1E8" : "#5B3A1E"} />
      <circle cx="22" cy="26" r="13.6" fill={filled ? "#B5622D" : "#3B2616"} />
      {filled && (
        <path
          key={index}
          d="M12.5 22.5 A 10.5 10.5 0 0 1 20.5 15.6"
          fill="none"
          stroke="#F3DCCB"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function BountyDemo() {
  const [stage, setStage] = React.useState(1);
  const [phase, setPhase] = React.useState<Phase>("open");
  const [frozen, setFrozen] = React.useState(STAGES[1].cups);
  const groupId = React.useId();

  const current = STAGES[stage];
  const cups = phase === "open" ? current.cups : frozen;

  const choose = (i: number) => {
    setStage(i);
    setPhase("open");
  };

  return (
    <div className="rounded-4xl bg-[#3B2616] p-5 shadow-[inset_0_1px_0_rgba(255,252,247,0.06),0_30px_60px_-24px_rgba(0,0,0,0.6)] sm:p-8">
      <p className="text-sm font-medium text-holz-200">Aufgabe in der Putzbörse</p>
      <p className="mt-1 font-display text-xl font-semibold leading-snug text-papier sm:text-2xl">
        Brühgruppe und Milchsystem reinigen
      </p>

      <div className="mt-6" role="group" aria-labelledby={`${groupId}-label`}>
        <p id={`${groupId}-label`} className="text-sm text-holz-200">
          Fällig seit
        </p>
        <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-2xl bg-espresso p-1.5">
          {STAGES.map((s, i) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={stage === i}
              onClick={() => choose(i)}
              className={cn(
                "min-h-[44px] rounded-xl px-1 text-sm font-semibold transition-colors duration-150",
                stage === i ? "bg-holz-200 text-espresso" : "text-holz-200 hover:bg-[#3B2616] hover:text-papier",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4" aria-live="polite">
        <p className="flex items-baseline gap-3 text-papier">
          <span key={`${stage}-${phase}`} className="kk-pop inline-block font-display text-7xl font-semibold leading-[0.85] kk-tabular sm:text-8xl">
            {cups}
          </span>
          <span className="text-base leading-tight text-holz-200">
            Freitassen
            <br />
            Dankeschön
          </span>
        </p>
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: CAP }, (_, i) => (
            <Cup key={i} index={i} filled={i < cups} />
          ))}
        </div>
      </div>

      <p className="mt-5 min-h-[4.5rem] text-[0.9375rem] leading-relaxed text-holz-200 sm:min-h-[3.25rem]" aria-live="polite">
        {phase === "open" && current.text}
        {phase === "claimed" && `Für dich reserviert, zwei Stunden lang. Das Dankeschön bleibt bei ${frozen} Freitassen stehen, bis du fertig bist.`}
        {phase === "done" && `${frozen} Freitassen sind dir gutgeschrieben. Danke, Kaffeeheld.`}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {phase === "open" && (
          <Button
            variant="accent"
            size="lg"
            onClick={() => {
              setFrozen(current.cups);
              setPhase("claimed");
            }}
          >
            Mach ich
          </Button>
        )}
        {phase === "claimed" && (
          <Button variant="accent" size="lg" onClick={() => setPhase("done")}>
            Erledigt
          </Button>
        )}
        {phase === "done" && (
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setStage(0);
              setPhase("open");
            }}
          >
            Noch mal von vorn
          </Button>
        )}
        <span className="text-sm text-[#C8B49A]">Nur zum Ausprobieren, hier wird nichts gespeichert.</span>
      </div>
    </div>
  );
}
