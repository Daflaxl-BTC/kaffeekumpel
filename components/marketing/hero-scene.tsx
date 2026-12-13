"use client";

import * as React from "react";
import { Steam } from "@/components/brand/steam";
import { CoffeeButton } from "@/components/brand/coffee-button";
import { WoodStand } from "@/components/brand/wood-stand";

/**
 * Hero-Szene: Maschine mit Tasse, daneben der Aufsteller, davor ein Handy mit
 * dem echten Kaffee-Knopf. Ein Tipp zählt mit und lässt Dampf aufsteigen.
 * Alles SVG und CSS, keine Bilddatei.
 */

const PRICE_CENTS = 30;

function euro(cents: number): string {
  const whole = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, "0");
  return `${whole},${rest} €`;
}

export function HeroScene() {
  const [count, setCount] = React.useState(0);
  const [cupSteam, setCupSteam] = React.useState(0);

  // Ein einziger Bewegungsmoment beim Laden: Die Tasse an der Maschine dampft kurz.
  React.useEffect(() => {
    const t = setTimeout(() => setCupSteam((n) => n + 1), 650);
    return () => clearTimeout(t);
  }, []);

  const tap = () => {
    setCount((n) => n + 1);
    setCupSteam((n) => n + 1);
  };

  return (
    <div className="relative mx-auto w-full max-w-[620px]">
      <div className="relative aspect-[560/500] w-full">
        {/* Wandnische, Tresen, Maschine */}
        <svg viewBox="0 0 560 500" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="hs-counter" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#D8B78F" />
              <stop offset="1" stopColor="#B78D62" />
            </linearGradient>
            <linearGradient id="hs-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#4A2E1A" />
              <stop offset="0.55" stopColor="#2A1A0F" />
              <stop offset="1" stopColor="#1F130A" />
            </linearGradient>
            <linearGradient id="hs-metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#E3CDAF" />
              <stop offset="1" stopColor="#A67C52" />
            </linearGradient>
            <filter id="hs-grain" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.007 0.2" numOctaves="3" seed="5" />
              <feColorMatrix values="0 0 0 0 .36  0 0 0 0 .23  0 0 0 0 .12  0 0 0 .8 -.18" />
              <feComposite in2="SourceGraphic" operator="in" />
            </filter>
            <radialGradient id="hs-glow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#FFFCF7" stopOpacity="0.9" />
              <stop offset="1" stopColor="#FFFCF7" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Nische */}
          <path d="M34 390 V150 A130 130 0 0 1 164 20 H396 A130 130 0 0 1 526 150 V390 Z" fill="#EFE5D6" />
          <ellipse cx="300" cy="150" rx="210" ry="120" fill="url(#hs-glow)" opacity="0.55" />

          {/* Tresen */}
          <rect x="0" y="388" width="560" height="64" rx="16" fill="url(#hs-counter)" />
          <rect x="0" y="388" width="560" height="64" rx="16" filter="url(#hs-grain)" />
          <rect x="6" y="390" width="548" height="5" rx="2.5" fill="#F1DDBE" opacity="0.7" />
          <ellipse cx="280" cy="470" rx="250" ry="12" fill="#2A1A0F" opacity="0.1" />

          {/* Maschine */}
          <g>
            <ellipse cx="150" cy="390" rx="112" ry="9" fill="#2A1A0F" opacity="0.28" />
            {/* Bohnenbehälter */}
            <rect x="92" y="70" width="116" height="52" rx="12" fill="#5B3A1E" />
            <g fill="#2A1A0F" opacity="0.55">
              <ellipse cx="116" cy="102" rx="9" ry="6" transform="rotate(-20 116 102)" />
              <ellipse cx="140" cy="96" rx="9" ry="6" transform="rotate(25 140 96)" />
              <ellipse cx="164" cy="103" rx="9" ry="6" transform="rotate(-35 164 103)" />
              <ellipse cx="186" cy="97" rx="9" ry="6" transform="rotate(15 186 97)" />
              <ellipse cx="128" cy="112" rx="9" ry="6" transform="rotate(40 128 112)" />
              <ellipse cx="176" cy="113" rx="9" ry="6" transform="rotate(-10 176 113)" />
            </g>
            <rect x="84" y="60" width="132" height="16" rx="8" fill="#2A1A0F" />
            {/* Korpus */}
            <rect x="54" y="112" width="192" height="278" rx="26" fill="url(#hs-body)" />
            <rect x="62" y="118" width="10" height="250" rx="5" fill="#FFFCF7" opacity="0.06" />
            {/* Bedienfeld */}
            <circle cx="104" cy="160" r="21" fill="url(#hs-metal)" />
            <circle cx="104" cy="160" r="13" fill="#2A1A0F" />
            <circle cx="104" cy="151" r="2.6" fill="#E3CDAF" />
            <rect x="142" y="146" width="80" height="28" rx="14" fill="#1F130A" />
            <circle cx="158" cy="160" r="6" fill="#B5622D" />
            <circle cx="182" cy="160" r="6" fill="#6B4A2E" />
            <circle cx="206" cy="160" r="6" fill="#6B4A2E" />
            {/* Brühraum */}
            <rect x="80" y="204" width="140" height="158" rx="18" fill="#150C06" />
            <rect x="124" y="204" width="52" height="34" rx="8" fill="url(#hs-metal)" />
            <rect x="134" y="236" width="9" height="12" rx="3" fill="#8B5A2B" />
            <rect x="157" y="236" width="9" height="12" rx="3" fill="#8B5A2B" />
            {/* Abtropfschale */}
            <rect x="70" y="350" width="160" height="18" rx="9" fill="url(#hs-metal)" />
            <g fill="#8B5A2B" opacity="0.55">
              <circle cx="110" cy="359" r="2.4" />
              <circle cx="130" cy="359" r="2.4" />
              <circle cx="150" cy="359" r="2.4" />
              <circle cx="170" cy="359" r="2.4" />
              <circle cx="190" cy="359" r="2.4" />
            </g>
            {/* Tasse */}
            <path d="M190 312 q22 0 20 15 q-2 13 -24 12" fill="none" stroke="#FFFCF7" strokeWidth="7" strokeLinecap="round" />
            <path d="M118 298 h64 l-6 44 a10 10 0 0 1 -10 8.6 h-32 a10 10 0 0 1 -10 -8.6 z" fill="#FFFCF7" />
          </g>
        </svg>

        {/* Dampf über der Tasse an der Maschine */}
        <div className="pointer-events-none absolute left-[26.8%] top-[29.5%] h-[31%] w-[16%] -translate-x-1/2" aria-hidden="true">
          <Steam burstKey={cupSteam} tone="hell" wisps={3} />
        </div>

        {/* Aufsteller */}
        <div className="absolute bottom-[17.5%] left-[40%] z-10 w-[24%] sm:left-[44%] sm:z-0 sm:w-[23%]">
          <WoodStand hint={false} />
        </div>

        {/* Handy */}
        <div
          className="absolute bottom-[6%] right-[3%] w-[43%] origin-bottom rotate-[5deg] rounded-[13%/6.6%] bg-espresso p-[2.2%] shadow-warm-lg sm:right-[2%] sm:w-[38%]"
        >
          <div className="relative flex aspect-[9/17.6] w-full flex-col items-center overflow-hidden rounded-[11%/5.6%] bg-crema px-[8%] pb-[9%] pt-[13%] text-center">
            <span className="absolute left-1/2 top-[3%] h-[2.6%] w-[26%] -translate-x-1/2 rounded-full bg-espresso" aria-hidden="true" />
            <p className="font-display text-[clamp(0.78rem,3.6vw,1.2rem)] font-semibold leading-tight text-espresso sm:text-[clamp(0.95rem,1.5vw,1.25rem)]">
              Büro 2. OG
            </p>
            <p className="mt-[2%] text-[clamp(0.625rem,2.7vw,0.8125rem)] leading-tight text-roest sm:text-[clamp(0.6875rem,1vw,0.8125rem)]">
              Hallo Jana
            </p>
            <div className="flex w-full flex-1 items-center justify-center">
              <CoffeeButton
                size="fluid"
                className="w-[86%]"
                onTap={tap}
                label="Kaffee"
                priceLabel={euro(PRICE_CENTS)}
                ariaLabel="Vorführung: Kaffee eintragen"
              />
            </div>
            <div
              className="w-full rounded-[0.9em] bg-papier px-[6%] py-[7%] text-[clamp(0.625rem,2.7vw,0.8125rem)] leading-snug text-roest shadow-warm-sm sm:text-[clamp(0.6875rem,1vw,0.8125rem)]"
              aria-live="polite"
            >
              <span className="block font-display text-[1.5em] font-semibold leading-none text-espresso kk-tabular">
                {euro(count * PRICE_CENTS)}
              </span>
              <span className="mt-[0.35em] block">
                {count === 0 ? "Heute noch kein Kaffee" : count === 1 ? "1 Kaffee heute" : `${count} Kaffee heute`}
              </span>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-roest" aria-live="polite">
        {count === 0 ? "Probier es aus und tipp auf die Tasse." : "So schnell geht das an der Maschine auch."}
      </p>
    </div>
  );
}
