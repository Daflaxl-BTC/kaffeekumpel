"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Steam, type SteamHandle } from "@/components/brand/steam";

/**
 * Der große runde "Kaffee"-Knopf: eine Tasse von oben (wie die Bildmarke).
 * Ein Tipp trägt einen Kaffee ein, dabei steigt Dampf auf.
 *
 *   <CoffeeButton
 *     onTap={() => startTransition(() => logCoffee())}
 *     pending={isPending}
 *     label="Kaffee"
 *     priceLabel="0,30 €"
 *   />
 *
 * Der Dampf startet sofort beim Tipp (optimistisch), unabhängig von pending.
 * Solange pending true ist, bleibt der Knopf tippbar gesperrt und dampft leise weiter.
 */

export interface CoffeeButtonProps {
  /** Wird beim Tipp aufgerufen (Klick, Enter, Leertaste). */
  onTap: () => void;
  /** Eintrag läuft gerade: Knopf gesperrt, Dampf in Schleife. */
  pending?: boolean;
  /** Beschriftung im Knopf. Standard "Kaffee". */
  label?: string;
  /** Preis unter der Beschriftung, fertig formatiert, z. B. "0,30 €". */
  priceLabel?: string;
  disabled?: boolean;
  /**
   * sm = 104 px, md = 152 px, lg = 192 px Durchmesser. Standard "lg".
   * "fluid": Breite kommt vom Elternteil bzw. aus className (z. B. "w-2/3"),
   * Schrift und Innenmaße wachsen mit.
   */
  size?: "sm" | "md" | "lg" | "fluid";
  /** Vibration auf Geräten, die das unterstützen (Android). Standard true. */
  haptics?: boolean;
  /** Ausführliche Beschriftung für Screenreader; Standard aus label und priceLabel. */
  ariaLabel?: string;
  className?: string;
}

const DIAMETER = { sm: 104, md: 152, lg: 192 } as const;

export const CoffeeButton = React.forwardRef<HTMLButtonElement, CoffeeButtonProps>(function CoffeeButton(
  { onTap, pending = false, label = "Kaffee", priceLabel, disabled = false, size = "lg", haptics = true, ariaLabel, className },
  ref,
) {
  const steam = React.useRef<SteamHandle>(null);
  const [ring, setRing] = React.useState(0);

  const handleClick = () => {
    if (disabled || pending) return;
    steam.current?.puff();
    setRing((n) => n + 1);
    if (haptics && typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        /* Vibration ist Kür. */
      }
    }
    onTap();
  };

  return (
    <span
      className={cn("kk-cup relative isolate inline-flex aspect-square shrink-0 items-center justify-center", className)}
      style={size === "fluid" ? undefined : { width: DIAMETER[size] }}
    >
      {/* Dampf: steht über dem Knopf und ragt nach oben hinaus. */}
      <span
        className="pointer-events-none absolute bottom-[52%] left-1/2 z-10 h-[115%] w-[90%] -translate-x-1/2"
        aria-hidden="true"
      >
        <Steam ref={steam} active={pending} wisps={size === "sm" ? 3 : 4} />
      </span>

      <button
        ref={ref}
        type="button"
        onClick={handleClick}
        disabled={disabled}
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
        aria-label={ariaLabel ?? (priceLabel ? `${label} eintragen, ${priceLabel}` : `${label} eintragen`)}
        className={cn(
          "group relative h-full w-full rounded-full outline-offset-4",
          "transition-transform duration-150 ease-out active:scale-[0.965]",
          "disabled:opacity-55",
          pending && "cursor-progress",
        )}
      >
        {/* Henkel */}
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 block h-[17%] w-[30%] rounded-full bg-papier shadow-[0_2px_6px_rgba(91,58,30,0.3),inset_0_-2px_3px_rgba(166,124,82,0.35)]"
          style={{ transform: "translate(-50%, -50%) rotate(34deg) translateX(180%)" }}
        />
        {/* Tassenrand */}
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-papier shadow-[0_2px_4px_rgba(91,58,30,0.12),0_18px_36px_-12px_rgba(42,26,15,0.45),inset_0_-3px_6px_rgba(166,124,82,0.28)]"
        />
        {/* Kaffee */}
        <span
          aria-hidden="true"
          className="absolute inset-[8.5%] rounded-full shadow-[inset_0_6px_14px_rgba(0,0,0,0.45)] transition-[filter] duration-200 group-hover:brightness-125"
          style={{ background: "radial-gradient(110% 110% at 32% 24%, #4A2E1A 0%, #2A1A0F 58%, #1F130A 100%)" }}
        />
        {/* Crema-Glanz wie in der Bildmarke */}
        <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
          <path d="M22.5 41 A 29 29 0 0 1 45.5 21.6" fill="none" stroke="#B5622D" strokeWidth="5.6" strokeLinecap="round" />
        </svg>
        {/* Ring, der nach dem Tipp nach außen läuft */}
        {ring > 0 && (
          <span
            key={ring}
            aria-hidden="true"
            className="kk-ring-run absolute inset-[8.5%] rounded-full border-[3px] border-holz-200"
          />
        )}
        <span className="relative flex h-full w-full flex-col items-center justify-center text-crema">
          <span className="kk-cup-label font-display font-semibold leading-none">{label}</span>
          {priceLabel && <span className="kk-cup-price font-medium leading-none text-holz-200 kk-tabular">{priceLabel}</span>}
        </span>
      </button>
    </span>
  );
});
