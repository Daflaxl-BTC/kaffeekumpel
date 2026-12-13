import * as React from "react";
import { cn } from "@/lib/utils";

/** Kleines Etikett für Zustände ("In Arbeit", "Werbelink", "Fällig"). */

export type BadgeTone = "neutral" | "holz" | "kupfer" | "salbei" | "kirsche" | "dunkel";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Kleiner Punkt vor dem Text, z. B. für "live". */
  dot?: boolean;
}

const tones: Record<BadgeTone, string> = {
  neutral: "bg-hafer text-roest",
  holz: "bg-holz-200 text-espresso",
  kupfer: "bg-[#F3DCCB] text-[#7A3D15]",
  salbei: "bg-[#DFE8DC] text-[#35502F]",
  kirsche: "bg-[#F4D9D2] text-[#7E2F1E]",
  dunkel: "bg-espresso text-crema",
};

const dots: Record<BadgeTone, string> = {
  neutral: "bg-holz-600",
  holz: "bg-nuss",
  kupfer: "bg-kupfer",
  salbei: "bg-salbei",
  kirsche: "bg-kirsche",
  dunkel: "bg-holz-200",
};

export function Badge({ className, tone = "neutral", dot = false, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.8125rem] font-semibold leading-none",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dots[tone])} aria-hidden="true" />}
      {children}
    </span>
  );
}
