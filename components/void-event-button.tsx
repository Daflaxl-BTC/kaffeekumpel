"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { voidEventAction } from "@/app/g/[slug]/actions";

interface Props {
  slug: string;
  eventId: string;
  /** Fremde Buchung (nur Verwaltung): andere Rückfrage. */
  foreign: boolean;
}

/**
 * Storno mit Rückfrage an Ort und Stelle. Gelöscht wird nichts: Die Buchung
 * bleibt im Verlauf sichtbar, zählt aber nicht mehr.
 */
export function VoidEventButton({ slug, eventId, foreign }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);

  const confirm = () => {
    if (pending) return;
    startTransition(async () => {
      const res = await voidEventAction({ slug, eventId });
      if (res.ok) {
        toast.success("Storniert. Die Buchung zählt nicht mehr.");
        setAsking(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-[44px] shrink-0 rounded-lg px-2 text-xs font-semibold text-roest underline-offset-4 hover:text-espresso hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-kupfer"
      >
        Stornieren
      </button>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Storno bestätigen">
      <span className="hidden text-xs text-roest sm:inline">{foreign ? "Fremde Buchung stornieren?" : "Wirklich stornieren?"}</span>
      <Button type="button" size="sm" variant="danger" loading={pending} onClick={confirm}>
        Ja
      </Button>
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
        Nein
      </Button>
    </div>
  );
}
