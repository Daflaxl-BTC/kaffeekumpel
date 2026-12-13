"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Dampf. Das Erkennungszeichen von Kaffeekumpel.
 *
 * Drei bis fünf weiche Schwaden steigen leicht versetzt auf, werden breiter und
 * lösen sich auf (Dauer 1,2 bis 1,6 s). Reine SVG-Pfade plus CSS-Keyframes
 * (app/globals.css, Abschnitt "Dampf"). Bei prefers-reduced-motion blendet der
 * Dampf nur kurz ein und aus.
 *
 * Auslösen, drei Wege:
 *   1. Imperativ:   const ref = useRef<SteamHandle>(null); ref.current?.puff();
 *   2. Über Prop:   <Steam burstKey={zaehler} />  (jede Änderung löst einen Stoß aus)
 *   3. Dauerhaft:   <Steam active />              (Schleife, z. B. als Ladeanzeige)
 *
 * Die Komponente füllt ihren Container (absolute inset-0 im Elternteil mit
 * position: relative empfohlen). Der Dampf entspringt unten in der Mitte.
 */

export interface SteamHandle {
  /** Löst einen einzelnen Dampfstoß aus. */
  puff: () => void;
}

export interface SteamProps {
  /** Dauerschleife, solange true (Ladezustand). */
  active?: boolean;
  /** Ändert sich der Wert, steigt ein Stoß auf. Der Anfangswert löst nichts aus. */
  burstKey?: number | string;
  /** Anzahl Schwaden, 3 bis 5. Standard 4. */
  wisps?: 3 | 4 | 5;
  /** Dauer eines Stoßes in ms, wird auf 1200 bis 1600 begrenzt. Standard 1400. */
  durationMs?: number;
  /**
   * "auto": heller Kern mit warmem Hof, auf hellen und dunklen Flächen sichtbar (Standard).
   * "hell": nur heller Dampf für dunkle Flächen. "warm": nur warmer, rauchiger Dampf für helle Flächen.
   */
  tone?: "auto" | "hell" | "warm";
  /** Wird aufgerufen, wenn ein Stoß ausgeklungen ist. */
  onDone?: () => void;
  className?: string;
}

interface Wisp {
  d: string;
  width: number;
  delay: number;
  /** Anteil der Gesamtdauer, damit die Schwaden nicht im Gleichschritt laufen. */
  speed: number;
  drift: string;
  peak: number;
}

// Reihenfolge = Priorität: bei wisps={3} werden die ersten drei gezeichnet.
const WISPS: Wisp[] = [
  { d: "M60 156 C 46 132, 72 114, 58 90 S 48 52, 62 26", width: 11, delay: 0, speed: 1, drift: "5%", peak: 0.9 },
  { d: "M42 158 C 30 136, 52 120, 40 98 S 32 66, 44 46", width: 9, delay: 140, speed: 0.93, drift: "-8%", peak: 0.7 },
  { d: "M78 158 C 92 134, 68 118, 82 94 S 90 60, 76 40", width: 9, delay: 230, speed: 0.9, drift: "9%", peak: 0.72 },
  { d: "M52 158 C 60 138, 44 124, 53 104 S 64 78, 52 58", width: 7, delay: 320, speed: 0.86, drift: "-4%", peak: 0.55 },
  { d: "M69 158 C 62 140, 78 124, 69 106 S 60 82, 71 64", width: 7, delay: 90, speed: 0.88, drift: "6%", peak: 0.55 },
];

const MAX_DELAY = 320;

function clampDuration(ms: number | undefined): number {
  if (ms == null || Number.isNaN(ms)) return 1400;
  return Math.min(1600, Math.max(1200, Math.round(ms)));
}

export const Steam = React.forwardRef<SteamHandle, SteamProps>(function Steam(
  { active = false, burstKey, wisps = 4, durationMs, tone = "auto", onDone, className },
  ref,
) {
  const dur = clampDuration(durationMs);
  const filterId = React.useId().replace(/:/g, "");
  // run: Zähler; jede Erhöhung setzt die CSS-Animation neu auf (über key).
  const [run, setRun] = React.useState(0);
  const [bursting, setBursting] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDoneRef = React.useRef(onDone);
  onDoneRef.current = onDone;

  const puff = React.useCallback(() => {
    setRun((n) => n + 1);
    setBursting(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setBursting(false);
      onDoneRef.current?.();
    }, dur + MAX_DELAY + 60);
  }, [dur]);

  React.useImperativeHandle(ref, () => ({ puff }), [puff]);

  const firstKey = React.useRef(burstKey);
  React.useEffect(() => {
    if (burstKey === firstKey.current) return;
    firstKey.current = burstKey;
    puff();
  }, [burstKey, puff]);

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const mode = active ? "loop" : bursting ? "burst" : undefined;
  const list = WISPS.slice(0, wisps);
  const showHalo = tone !== "hell";
  const showCore = tone !== "warm";

  return (
    <svg
      key={active ? "loop" : run}
      className={cn("kk-steam h-full w-full", className)}
      viewBox="0 0 120 160"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
      data-run={mode}
      style={{ ["--kk-steam-dur" as string]: `${dur}ms` }}
    >
      <defs>
        <filter id={`${filterId}-soft`} x="-60%" y="-30%" width="220%" height="160%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <filter id={`${filterId}-halo`} x="-80%" y="-40%" width="260%" height="180%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
      </defs>
      {mode &&
        list.map((w, i) => {
          const style = {
            ["--kk-steam-delay" as string]: `${w.delay}ms`,
            ["--kk-steam-dur" as string]: `${Math.round(dur * w.speed)}ms`,
            ["--kk-steam-drift" as string]: w.drift,
          } as React.CSSProperties;
          return (
            <g key={i} fill="none" strokeLinecap="round">
              {showHalo && (
                <path
                  className="kk-steam-wisp"
                  d={w.d}
                  pathLength={1}
                  stroke="#8B5A2B"
                  strokeWidth={w.width + 7}
                  filter={`url(#${filterId}-halo)`}
                  style={{ ...style, ["--kk-steam-peak" as string]: String(w.peak * (tone === "warm" ? 0.62 : 0.4)) }}
                />
              )}
              {showCore && (
                <path
                  className="kk-steam-wisp"
                  d={w.d}
                  pathLength={1}
                  stroke="#FFFCF7"
                  strokeWidth={w.width}
                  filter={`url(#${filterId}-soft)`}
                  style={{ ...style, ["--kk-steam-peak" as string]: String(w.peak) }}
                />
              )}
            </g>
          );
        })}
    </svg>
  );
});
