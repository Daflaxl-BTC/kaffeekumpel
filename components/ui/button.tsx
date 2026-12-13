import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Knopf. Ruhig, warm, mindestens 44 px hoch.
 *
 * primary   = nuss, die normale Hauptaktion
 * accent    = kupfer, nur für die EINE wichtigste Aktion einer Ansicht
 * secondary = hafer, Nebenaktion
 * ghost     = ohne Fläche
 * danger    = kirsche
 *
 * Abwärtskompatibel zur bisherigen API (variant, size, loading).
 * Für Links im Knopf-Look: buttonClasses() auf <Link> anwenden.
 */

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const base =
  "relative inline-flex select-none items-center justify-center gap-2 font-semibold leading-none " +
  "transition-[background-color,box-shadow,transform,color] duration-150 ease-out " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-55 " +
  "aria-busy:pointer-events-none";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-nuss text-papier shadow-[inset_0_1px_0_rgba(255,252,247,0.18),0_1px_2px_rgba(42,26,15,0.25),0_6px_14px_-6px_rgba(91,58,30,0.55)] hover:bg-roest",
  accent:
    "bg-kupfer-tief text-papier shadow-[inset_0_1px_0_rgba(255,252,247,0.22),0_1px_2px_rgba(42,26,15,0.25),0_8px_18px_-6px_rgba(164,85,33,0.6)] hover:bg-[#8F4819]",
  secondary:
    "bg-hafer text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.28)] hover:bg-holz-200",
  ghost: "bg-transparent text-roest hover:bg-hafer hover:text-espresso",
  danger:
    "bg-kirsche text-papier shadow-[0_1px_2px_rgba(42,26,15,0.25)] hover:bg-[#8E3825]",
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-[44px] px-4 text-sm rounded-xl",
  md: "min-h-[44px] px-5 text-base rounded-xl",
  lg: "min-h-[52px] px-6 text-[1.0625rem] rounded-2xl",
  xl: "min-h-[60px] px-8 text-lg rounded-2xl",
};

export function buttonClasses(
  opts: { variant?: ButtonVariant; size?: ButtonSize; className?: string; loading?: boolean } = {},
): string {
  const { variant = "primary", size = "md", className, loading = false } = opts;
  // Im Ladezustand bleibt der Knopf voll deckend (lesbar), ist aber gesperrt.
  return cn(base, variants[variant], sizes[size], loading && "cursor-progress disabled:opacity-100", className);
}

/** Drei Punkte, die nacheinander aufsteigen: ruhiger als ein Drehkreisel. */
export function PendingDots({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-end gap-[3px]", className)} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-[5px] w-[5px] rounded-full bg-current animate-[kk-dot_900ms_ease-in-out_infinite]"
          style={{ animationDelay: `${i * 140}ms` }}
        />
      ))}
    </span>
  );
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={buttonClasses({ variant, size, className, loading })}
        {...props}
      >
        {children}
        {loading && <PendingDots className="ml-1" />}
      </button>
    );
  },
);
Button.displayName = "Button";
