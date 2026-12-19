"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Kurze Vollbild-Momente nach einer Aktion: Kaffee-Alarm, Wasser beim Nachfüllen,
 * Glanz beim Putzen, Scheine beim Einkauf. Sie sollen Freude machen und nie
 * aufhalten: rund anderthalb Sekunden, antippen überspringt, und sie laufen nur
 * über transform und opacity, damit nichts ruckelt.
 *
 * Auslösen von überall: showMoment("refill"). Gezeigt wird in <MomentHost />,
 * das einmal im Layout liegt.
 */

export type MomentKind = "round" | "refill" | "clean" | "purchase";

export interface MomentOptions {
  title?: string;
  sub?: string;
  /** Kleinere Fassung ohne Ton, z. B. wenn jemand anderes zur Runde ruft. */
  quiet?: boolean;
}

interface MomentEvent extends MomentOptions {
  kind: MomentKind;
}

const EVENT = "kk-moment";

const DEFAULTS: Record<MomentKind, { title: string; sub: string; ms: number }> = {
  round: { title: "Kaffee-Alarm!", sub: "Alle in der Kasse wissen Bescheid.", ms: 2000 },
  refill: { title: "Aufgefüllt. Danke!", sub: "Die Maschine hat wieder Wasser.", ms: 1700 },
  clean: { title: "Blitzsauber. Danke!", sub: "Das merkt man beim nächsten Kaffee.", ms: 1700 },
  purchase: { title: "Eingetragen.", sub: "Danke fürs Besorgen!", ms: 1800 },
};

export function showMoment(kind: MomentKind, options: MomentOptions = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<MomentEvent>(EVENT, { detail: { kind, ...options } }));
  if (kind === "round" && !options.quiet) playFanfare();
}

/** Kurze Fanfare aus vier Tönen, im Browser erzeugt. Ohne Erlaubnis des Browsers bleibt es still. */
function playFanfare(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes: [number, number, number][] = [
      [392.0, 0.0, 0.13],
      [523.25, 0.14, 0.13],
      [659.25, 0.28, 0.13],
      [783.99, 0.42, 0.42],
    ];
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    for (const [freq, at, len] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      const t = ctx.currentTime + at;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(1, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + len + 0.02);
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 1400);
  } catch {
    // Ton ist Zugabe; ohne ihn bleibt der Moment vollständig.
  }
}

function Trumpet() {
  return (
    <svg viewBox="0 0 220 120" className="kk-m-trumpet h-28 w-52" aria-hidden>
      <g fill="#D9A441">
        <path d="M150 60 L206 22 Q214 60 206 98 Z" />
        <rect x="34" y="52" width="122" height="16" rx="8" />
        <rect x="14" y="48" width="26" height="24" rx="9" />
      </g>
      <g fill="#B5622D">
        <rect x="70" y="34" width="12" height="52" rx="6" />
        <rect x="92" y="34" width="12" height="52" rx="6" />
        <rect x="114" y="34" width="12" height="52" rx="6" />
      </g>
      <g fill="#F7F1E8">
        <circle cx="76" cy="30" r="7" />
        <circle cx="98" cy="30" r="7" />
        <circle cx="120" cy="30" r="7" />
      </g>
    </svg>
  );
}

function Scene({ kind }: { kind: MomentKind }) {
  if (kind === "round") {
    return (
      <>
        <div className="kk-m-beacon" />
        <div className="kk-m-horn">
          <Trumpet />
          <span className="kk-m-blast kk-m-blast-1" />
          <span className="kk-m-blast kk-m-blast-2" />
          <span className="kk-m-blast kk-m-blast-3" />
        </div>
      </>
    );
  }
  if (kind === "refill") {
    return (
      <>
        <div className="kk-m-water">
          <svg viewBox="0 0 1200 80" preserveAspectRatio="none" className="kk-m-wave" aria-hidden>
            <path d="M0 40 C150 0 300 80 450 40 S750 0 900 40 S1100 70 1200 40 V80 H0 Z" fill="#8FB7C6" />
          </svg>
          <div className="kk-m-water-body" />
        </div>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="kk-m-drop" style={{ left: `${8 + i * 10.5}%`, animationDelay: `${(i % 4) * 110}ms` }} />
        ))}
      </>
    );
  }
  if (kind === "clean") {
    return (
      <>
        <div className="kk-m-ring">
          <div className="kk-m-ring-sweep" />
        </div>
        {[
          ["12%", "18%"],
          ["84%", "14%"],
          ["90%", "62%"],
          ["16%", "78%"],
          ["48%", "9%"],
          ["55%", "88%"],
        ].map(([left, top], i) => (
          <span key={i} className="kk-m-spark" style={{ left, top, animationDelay: `${200 + i * 130}ms` }} />
        ))}
      </>
    );
  }
  return (
    <>
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className="kk-m-note"
          style={{
            left: `${(i * 7.3 + 3) % 94}%`,
            animationDelay: `${(i % 7) * 90}ms`,
            animationDuration: `${1250 + (i % 5) * 120}ms`,
          }}
        >
          <span className="kk-m-note-coin" />
        </span>
      ))}
    </>
  );
}

export function MomentHost() {
  const [moment, setMoment] = useState<(MomentEvent & { id: number }) | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let n = 0;
    const onMoment = (e: Event) => {
      const detail = (e as CustomEvent<MomentEvent>).detail;
      if (timer.current) window.clearTimeout(timer.current);
      setMoment({ ...detail, id: ++n });
      timer.current = window.setTimeout(() => setMoment(null), DEFAULTS[detail.kind].ms);
    };
    window.addEventListener(EVENT, onMoment);
    return () => {
      window.removeEventListener(EVENT, onMoment);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  if (!moment) return null;
  const d = DEFAULTS[moment.kind];

  return (
    <div
      key={moment.id}
      className={`kk-moment kk-moment-${moment.kind}${moment.quiet ? " kk-moment-quiet" : ""}`}
      role="status"
      aria-live="polite"
      onClick={() => setMoment(null)}
    >
      <Scene kind={moment.kind} />
      <div className="kk-m-text">
        <p className="kk-m-title font-display">{moment.title ?? d.title}</p>
        <p className="kk-m-sub">{moment.sub ?? d.sub}</p>
      </div>
    </div>
  );
}
