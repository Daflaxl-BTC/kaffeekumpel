import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Der Aufsteller: kleines, schräg stehendes Holzstück mit NFC-Chip.
 * Reine SVG-Zeichnung mit erzeugter Maserung, keine Bilddatei.
 * `label` erscheint als Gravur (z. B. der Name der Kasse).
 */

export interface WoodStandProps {
  label?: string;
  /** NFC-Bögen über der Tasse zeigen. Standard true. */
  waves?: boolean;
  className?: string;
  title?: string;
}

export function WoodStand({ label, waves = true, className, title }: WoodStandProps) {
  const id = React.useId().replace(/:/g, "");
  const text = (label ?? "").trim();
  // Lange Namen kleiner setzen, damit die Gravur auf das Holz passt.
  const fontSize = text.length > 16 ? 10.5 : text.length > 11 ? 12.5 : 15;
  const shown = text.length > 22 ? `${text.slice(0, 21)}…` : text;

  return (
    <svg
      viewBox="0 0 220 250"
      className={cn("block h-auto w-full", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor="#E0C29B" />
          <stop offset="0.5" stopColor="#CFAA80" />
          <stop offset="1" stopColor="#BB9166" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A67C52" />
          <stop offset="1" stopColor="#7E5A36" />
        </linearGradient>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.26 0.008" numOctaves="3" seed="11" />
          <feColorMatrix values="0 0 0 0 .36  0 0 0 0 .23  0 0 0 0 .12  0 0 0 .75 -.16" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <radialGradient id={`${id}-shadow`}>
          <stop offset="0" stopColor="#2A1A0F" stopOpacity="0.34" />
          <stop offset="1" stopColor="#2A1A0F" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="116" cy="231" rx="100" ry="13" fill={`url(#${id}-shadow)`} />

      {/* Seitenfläche: der Keil, der das Stück schräg stellt */}
      <path d="M160 226 L196 212 L150 34 Z" fill={`url(#${id}-side)`} stroke={`url(#${id}-side)`} strokeWidth="8" strokeLinejoin="round" />

      {/* Vorderfläche */}
      <g>
        <path
          id={`${id}-face`}
          d="M30 226 L160 226 L148 32 L44 32 Z"
          fill={`url(#${id}-front)`}
          stroke={`url(#${id}-front)`}
          strokeWidth="10"
          strokeLinejoin="round"
        />
        <path d="M30 226 L160 226 L148 32 L44 32 Z" fill="#000" stroke="#000" strokeWidth="10" strokeLinejoin="round" filter={`url(#${id}-grain)`} />
        {/* Lichtkante oben */}
        <path d="M46 29 L146 29" stroke="#F1DDBE" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      </g>

      {/* Gravur: Tasse von oben */}
      <g transform="translate(96 132)">
        {waves && (
          <g fill="none" stroke="#6F4A26" strokeLinecap="round" strokeWidth="4.5" opacity="0.72">
            <path d="M-17 -62 a24 24 0 0 1 34 0" />
            <path d="M-29 -74 a41 41 0 0 1 58 0" />
          </g>
        )}
        <g transform="rotate(34)">
          <rect x="30" y="-7.5" width="22" height="15" rx="7.5" fill="#6F4A26" opacity="0.82" />
        </g>
        <circle r="36" fill="#6F4A26" opacity="0.82" />
        <circle r="27" fill="#4A2E1A" opacity="0.9" />
        <path d="M-19 -7 A 20 20 0 0 1 -4 -19.5" fill="none" stroke="#D9B98F" strokeWidth="4.4" strokeLinecap="round" opacity="0.85" />
      </g>

      {shown && (
        <text
          x="95"
          y="201"
          textAnchor="middle"
          fontFamily="var(--font-display)"
          fontWeight="600"
          fontSize={fontSize}
          fill="#5B3A1E"
          style={{ fontVariationSettings: '"SOFT" 100, "WONK" 0' }}
        >
          {shown}
        </text>
      )}
    </svg>
  );
}
