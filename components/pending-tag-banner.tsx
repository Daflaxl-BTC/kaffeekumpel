"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { connectPendingTagAction, dismissPendingTagAction } from "@/app/g/[slug]/actions";

interface Props {
  slug: string;
  code: string;
  isAdmin: boolean;
}

/** Nach dem Scannen eines freien Schilds: hier wird es mit der Kasse verbunden. */
export function PendingTagBanner({ slug, code, isAdmin }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const connect = () =>
    startTransition(async () => {
      const res = await connectPendingTagAction({ slug });
      if (res.ok) {
        toast.success("Schild verbunden. Ab jetzt genügt ein Tipp an der Maschine.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });

  const dismiss = () =>
    startTransition(async () => {
      await dismissPendingTagAction();
      router.refresh();
    });

  return (
    <section aria-label="Schild verbinden" className="rounded-3xl bg-papier p-5 shadow-warm">
      <h2 className="font-display text-lg font-semibold text-espresso">Schild verbinden</h2>
      <p className="mt-1 text-sm text-roest">
        Du hast das Schild <span className="font-mono tracking-widest text-espresso">{code}</span> gescannt.{" "}
        {isAdmin
          ? "Soll es zu dieser Kasse gehören?"
          : "Verbinden können nur Admins dieser Kasse. Bitte gib das Schild weiter."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {isAdmin && (
          <Button type="button" size="md" className="min-h-[44px]" loading={pending} onClick={connect}>
            Mit dieser Kasse verbinden
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="md"
          className="min-h-[44px]"
          disabled={pending}
          onClick={dismiss}
        >
          {isAdmin ? "Nicht jetzt" : "Verstanden"}
        </Button>
      </div>
    </section>
  );
}
