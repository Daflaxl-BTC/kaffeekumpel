import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Abschnittsüberschrift: Überschrift in Fraunces, darunter optional ein Satz Einordnung.
 * Bewusst ohne Zierlinie und ohne Versalien-Etikett darüber.
 */

export interface SectionHeadingProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title: React.ReactNode;
  lead?: React.ReactNode;
  as?: "h1" | "h2" | "h3";
  onDark?: boolean;
  align?: "left" | "center";
}

export function SectionHeading({
  title,
  lead,
  as: Tag = "h2",
  onDark = false,
  align = "left",
  className,
  ...props
}: SectionHeadingProps) {
  return (
    <div className={cn("max-w-[40rem]", align === "center" && "mx-auto text-center", className)} {...props}>
      <Tag className={cn(Tag === "h1" ? "kk-h1" : Tag === "h3" ? "kk-h3" : "kk-h2", onDark ? "text-papier" : "text-espresso")}>
        {title}
      </Tag>
      {lead && <p className={cn("kk-lead mt-4", onDark ? "text-holz-200" : "text-roest")}>{lead}</p>}
    </div>
  );
}
