"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { finalizeSettlement } from "./actions";

export function FinalizeButton({ slug, holderId }: { slug: string; holderId?: string | null }) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const handle = () => {
    const fd = new FormData();
    fd.set("slug", slug);
    if (holderId) fd.set("holderId", holderId);
    startTransition(async () => {
      try {
        const res = await finalizeSettlement(fd);
        if (res.ok) toast.success("Abrechnung abgeschlossen");
        else toast.error(res.message);
        setOpen(false);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Das hat nicht geklappt.");
      }
    });
  };

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)} size="md">
        Jetzt abschließen
      </Button>
    );
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
        Abbrechen
      </Button>
      <Button type="button" onClick={handle} loading={pending}>
        {pending ? "Schließt ab…" : "Ja, abschließen"}
      </Button>
    </div>
  );
}
