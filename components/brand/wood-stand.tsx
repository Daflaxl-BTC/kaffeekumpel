import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Der Aufsteller ("Kaffeekumpel Tap"): kleiner Keil aus Nussbaum mit NFC-Chip,
 * 56 mm breit, 48 mm tief, 48 mm hoch, Fläche um 40° geneigt.
 * Auf der schrägen Fläche: vertiefter Kreis mit der Bildmarke, darunter die
 * Wortmarke und der Hinweis "Handy hier dranhalten". Sonst nichts.
 *
 * Reine SVG-Zeichnung mit erzeugter Maserung, keine Bilddatei.
 */

export interface WoodStandProps {
  /** Kleine Hinweiszeile unter der Wortmarke zeigen. Bei sehr kleiner Darstellung besser aus. Standard true. */
  hint?: boolean;
  className?: string;
  /** Gesetzt: Zeichnung bekommt role="img" und diese Beschreibung. Sonst gilt sie als Schmuck. */
  title?: string;
}

// Schräge Fläche in der Ansicht: Ecken oben links, oben rechts, unten rechts, unten links.
const FACE = "M82 6 L222.5 41.5 L147.6 197.5 L7.2 162 Z";
const LIP = "M7.2 162 L147.6 197.5 L147.6 219 L7.2 183.5 Z";
const SIDE = "M222.5 41.5 L222.5 170 L147.6 219 L147.6 197.5 Z";
// Bildet die wahre Ansicht der Fläche (56 × 62,5 mm) auf das Parallelogramm ab.
const FACE_MATRIX = "matrix(2.509 0.634 -1.197 2.496 82 6)";

export function WoodStand({ hint = true, className, title }: WoodStandProps) {
  const id = React.useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 232 240"
      className={cn("block h-auto w-full", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={`${id}-face`} x1="0.3" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#A0703F" />
          <stop offset="0.55" stopColor="#8E6238" />
          <stop offset="1" stopColor="#7C532E" />
        </linearGradient>
        <linearGradient id={`${id}-lip`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#80562F" />
          <stop offset="1" stopColor="#694425" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#643F21" />
          <stop offset="1" stopColor="#4C2E17" />
        </linearGradient>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.2" numOctaves="3" seed="23" />
          <feColorMatrix values="0 0 0 0 .2  0 0 0 0 .11  0 0 0 0 .05  0 0 0 .85 -.2" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <radialGradient id={`${id}-shadow`}>
          <stop offset="0" stopColor="#2A1A0F" stopOpacity="0.36" />
          <stop offset="1" stopColor="#2A1A0F" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={FACE} />
        </clipPath>
      </defs>

      <ellipse cx="118" cy="214" rx="112" ry="20" fill={`url(#${id}-shadow)`} />

      {/* Seitenfläche und vordere Kante */}
      <path d={SIDE} fill={`url(#${id}-side)`} stroke={`url(#${id}-side)`} strokeWidth="3" strokeLinejoin="round" />
      <path d={LIP} fill={`url(#${id}-lip)`} stroke={`url(#${id}-lip)`} strokeWidth="3" strokeLinejoin="round" />

      {/* Schräge Fläche */}
      <path d={FACE} fill={`url(#${id}-face)`} stroke={`url(#${id}-face)`} strokeWidth="3" strokeLinejoin="round" />
      <g clipPath={`url(#${id}-clip)`}>
        <g transform={FACE_MATRIX}>
          <rect x="-2" y="-2" width="60" height="66.5" filter={`url(#${id}-grain)`} />
        </g>
      </g>
      {/* Lichtkante oben */}
      <path d="M83 6.3 L221.5 41.3" stroke="#C39A68" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />

      {/* Gravur in wahrer Ansicht (Maße in mm), perspektivisch auf die Fläche gelegt */}
      <g transform={FACE_MATRIX}>
        {/* vertiefter Kreis Ø 34: die Stelle zum Dranhalten */}
        <circle cx="28" cy="25" r="17" fill="#5B3A1E" opacity="0.34" />
        <circle cx="28" cy="25" r="17" fill="none" stroke="#3B2413" strokeWidth="0.45" opacity="0.6" />
        {/* Bildmarke, 21 mm breit */}
        <g transform="translate(28 25) scale(0.0482) translate(-273 -257)">
          <g transform="rotate(-35 346 184)">
            <rect x="424.6" y="163.8" width="66.5" height="40.3" rx="20.2" fill="#2A1A0F" />
          </g>
          <circle cx="346" cy="184" r="100.8" fill="#2A1A0F" />
          <circle cx="346" cy="184" r="79.6" fill="#55361C" />
          <path d="M293 164.7 A56.4 56.4 0 0 1 338.1 128.1" fill="none" stroke="#B08355" strokeWidth="13.1" strokeLinecap="round" />
          <circle cx="202" cy="284.8" r="146.5" fill="#7C532E" />
          <g transform="rotate(150 202 284.8)">
            <rect x="305.9" y="258.2" width="87.9" height="53.3" rx="26.6" fill="#2A1A0F" />
          </g>
          <circle cx="202" cy="284.8" r="133.2" fill="#2A1A0F" />
          <circle cx="202" cy="284.8" r="105.2" fill="#4A2E1A" />
          <path d="M131.9 259.3 A74.6 74.6 0 0 1 191.6 210.9" fill="none" stroke="#B08355" strokeWidth="17.3" strokeLinecap="round" />
        </g>
        {/* Wortmarke, 30 mm breit */}
        <text
          x="28"
          y="50.4"
          textAnchor="middle"
          textLength="30"
          lengthAdjust="spacingAndGlyphs"
          fontFamily="var(--font-display)"
          fontWeight="600"
          fontSize="5.6"
          fill="#2A1A0F"
          opacity="0.88"
          style={{ fontVariationSettings: '"SOFT" 100, "WONK" 0' }}
        >
          Kaffeekumpel
        </text>
        {hint && (
          <text x="28" y="55.6" textAnchor="middle" fontFamily="var(--font-text)" fontWeight="500" fontSize="2.5" letterSpacing="0.08" fill="#2A1A0F" opacity="0.7">
            Handy hier dranhalten
          </text>
        )}
      </g>
    </svg>
  );
}
