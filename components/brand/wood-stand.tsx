import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Der Aufsteller ("Kaffeekumpel Tap"), Entwurf "Kiesel": gedrechselter Nussbaum,
 * Durchmesser 62 mm, schräg angeschnitten, Messingring um die Stelle zum
 * Dranhalten, Bildmarke eingelegt, Wortmarke an der Vorderkante.
 *
 * Gezeigt wird das Rendering des Entwurfs (public/brand/tap-kiesel.png,
 * freigestellt). Die Muster sind noch in Arbeit, Details können sich ändern.
 */

export interface WoodStandProps {
  /** Früher: Hinweiszeile auf der Zeichnung. Das Rendering trägt keine, die Angabe bleibt ohne Wirkung. */
  hint?: boolean;
  className?: string;
  /** Gesetzt: Das Bild bekommt diese Beschreibung. Sonst gilt es als Schmuck. */
  title?: string;
}

export function WoodStand({ className, title }: WoodStandProps) {
  return (
    <Image
      src="/brand/tap-kiesel.png"
      width={594}
      height={570}
      sizes="(min-width: 768px) 320px, 60vw"
      alt={title ?? ""}
      aria-hidden={title ? undefined : true}
      className={cn("block h-auto w-full drop-shadow-[0_14px_18px_rgba(42,26,15,0.28)]", className)}
    />
  );
}
