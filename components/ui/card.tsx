import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Karte. Papierfläche mit weichem, warmem Schatten statt Rahmenlinie.
 * Abwärtskompatibel: <Card className="…"> und <CardTitle> wie bisher.
 */

export type CardTone = "papier" | "hafer" | "holz" | "espresso";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  /** Innenabstand. Standard "md" entspricht dem bisherigen p-4. */
  padding?: "none" | "md" | "lg";
}

const tones: Record<CardTone, string> = {
  papier: "bg-papier text-espresso shadow-warm",
  hafer: "bg-hafer text-espresso",
  holz: "kk-wood text-espresso shadow-warm",
  espresso: "kk-espresso kk-on-dark shadow-warm-lg",
};

const paddings = { none: "", md: "p-4", lg: "p-6 sm:p-8" } as const;

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, tone = "papier", padding = "md", ...props }, ref) => (
    <div
      ref={ref}
      className={cn("rounded-3xl", tones[tone], paddings[padding], className)}
      {...props}
    />
  ),
);
Card.displayName = "Card";

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("font-display text-lg font-semibold leading-snug text-espresso", className)}
      {...props}
    />
  );
}

export function CardText({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-[0.9375rem] leading-relaxed text-roest", className)} {...props} />;
}
