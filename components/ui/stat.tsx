import * as React from "react";
import { cn } from "@/lib/utils";

/** Kennzahl: große Zahl in Fraunces, darunter in Klartext, was sie bedeutet. */

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  value: React.ReactNode;
  label: React.ReactNode;
  /** Zusatz hinter der Zahl, z. B. "Tassen" oder "€". */
  unit?: React.ReactNode;
  size?: "md" | "lg";
  onDark?: boolean;
}

export function Stat({ value, label, unit, size = "md", onDark = false, className, ...props }: StatProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)} {...props}>
      <span
        className={cn(
          "font-display font-semibold leading-none kk-tabular",
          size === "lg" ? "text-5xl sm:text-6xl" : "text-3xl",
          onDark ? "text-papier" : "text-espresso",
        )}
      >
        {value}
        {unit != null && (
          <span className={cn("ml-1.5 font-sans font-medium", size === "lg" ? "text-xl" : "text-base", onDark ? "text-holz-200" : "text-roest")}>
            {unit}
          </span>
        )}
      </span>
      <span className={cn("text-sm leading-snug", onDark ? "text-holz-200" : "text-roest")}>{label}</span>
    </div>
  );
}
