"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Sheet / Dialog auf Basis des nativen <dialog>-Elements:
 * Fokusfalle, Escape und Hintergrundsperre kommen vom Browser.
 * Auf dem Handy fährt die Fläche von unten ein, ab sm steht sie mittig.
 *
 * <Sheet open={open} onClose={() => setOpen(false)} title="Einkauf eintragen">…</Sheet>
 */

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Aktionen unten (z. B. Knöpfe). */
  footer?: React.ReactNode;
  className?: string;
}

export function Sheet({ open, onClose, title, description, children, footer, className }: SheetProps) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const descId = React.useId();

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Tipp auf den abgedunkelten Hintergrund schließt.
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "kk-sheet fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-4xl bg-papier p-0 text-espresso shadow-warm-lg",
        "sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-4xl",
        "backdrop:bg-espresso/55",
        className,
      )}
    >
      <div className="max-h-[86dvh] overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="kk-h3 text-espresso">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1.5 text-[0.9375rem] leading-relaxed text-roest">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-roest transition-colors hover:bg-hafer hover:text-espresso"
          >
            <span className="sr-only">Schließen</span>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="mt-5">{children}</div>
        {footer && <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </dialog>
  );
}

/** Alias: dieselbe Komponente, wenn im Code von einem Dialog die Rede ist. */
export const Dialog = Sheet;
