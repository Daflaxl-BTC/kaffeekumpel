import { cn } from "@/lib/utils";

/**
 * Kaffeekumpel-Logo.
 *
 * Die Dateien liegen unter public/brand/ und werden nur eingetauscht, wenn sich
 * die Marke ändert (gleiche Dateinamen, gleiches Seitenverhältnis):
 *   logo.svg                 Bildmarke + Wortmarke, dunkel auf hell
 *   logo-hell-auf-dunkel.svg dasselbe für dunkle Flächen
 *   wordmark.svg             nur der Schriftzug
 *   icon.svg                 nur die Bildmarke (zwei Tassen von oben)
 */

export type LogoVariant = "logo" | "wordmark" | "mark";

export interface LogoProps {
  variant?: LogoVariant;
  /** "hell" für dunkle Flächen (nur bei variant "logo" wirksam). */
  tone?: "dunkel" | "hell";
  /** Höhe in Pixeln; die Breite folgt dem Seitenverhältnis. */
  height?: number;
  className?: string;
  /** Leerer Alternativtext, wenn daneben bereits "Kaffeekumpel" steht. */
  decorative?: boolean;
}

const FILES: Record<LogoVariant, { src: string; w: number; h: number }> = {
  logo: { src: "/brand/logo.svg", w: 1159, h: 260 },
  wordmark: { src: "/brand/wordmark.svg", w: 891, h: 200 },
  mark: { src: "/brand/icon.svg", w: 512, h: 512 },
};

export function Logo({ variant = "logo", tone = "dunkel", height = 36, className, decorative = false }: LogoProps) {
  const file = FILES[variant];
  const src = variant === "logo" && tone === "hell" ? "/brand/logo-hell-auf-dunkel.svg" : file.src;
  const width = Math.round((height * file.w) / file.h);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={decorative ? "" : "Kaffeekumpel"}
      width={width}
      height={height}
      className={cn("block h-auto max-w-none select-none", className)}
      style={{ width, height }}
      draggable={false}
    />
  );
}
