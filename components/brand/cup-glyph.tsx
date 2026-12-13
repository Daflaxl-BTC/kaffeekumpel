import { cn } from "@/lib/utils";

/**
 * Kleine Tasse von oben, als Zählzeichen für Freitassen.
 * filled = verdiente Tasse (voll), sonst leerer Platz.
 */
export function CupGlyph({ filled, onDark = false, className }: { filled: boolean; onDark?: boolean; className?: string }) {
  const rim = filled ? (onDark ? "#F7F1E8" : "#8B5A2B") : onDark ? "#5B3A1E" : "#E3CDAF";
  const inner = filled ? (onDark ? "#B5622D" : "#2A1A0F") : onDark ? "#3B2616" : "#F7F1E8";
  return (
    <svg viewBox="0 0 48 48" className={cn("h-8 w-8", className)} aria-hidden="true">
      <g transform="rotate(34 22 26)">
        <rect x="36" y="21.5" width="11" height="9" rx="4.5" fill={rim} />
      </g>
      <circle cx="22" cy="26" r="18" fill={rim} />
      <circle cx="22" cy="26" r="13.6" fill={inner} />
      {filled && (
        <path d="M12.5 22.5 A 10.5 10.5 0 0 1 20.5 15.6" fill="none" stroke={onDark ? "#F3DCCB" : "#B5622D"} strokeWidth="2.6" strokeLinecap="round" />
      )}
    </svg>
  );
}
