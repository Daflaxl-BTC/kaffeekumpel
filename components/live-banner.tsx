"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { callRoundAction } from "@/app/g/[slug]/actions";
import { useNow } from "@/hooks/use-now";
import { atMachineSentence, LIVE_WINDOW_MINUTES, ROUND_VISIBLE_MINUTES, type LiveState } from "@/lib/live";
import { formatClock } from "@/lib/format";

interface Props {
  slug: string;
  live: LiveState;
  meId: string;
  serverNow: string;
}

/**
 * Live-Kaffeerunde: wer gerade an der Maschine steht, ob jemand zur Runde
 * gerufen hat, und der Knopf "Kaffeerunde ausrufen".
 */
export function LiveBanner({ slug, live, meId, serverNow }: Props) {
  const now = useNow(serverNow, 20_000);
  const [pending, startTransition] = useTransition();

  // Im Browser weiterzählen: Einträge verschwinden, auch wenn gerade kein neues Event kommt.
  const others = live.at_machine.filter(
    (m) => m.member_id !== meId && now - Date.parse(m.at) < LIVE_WINDOW_MINUTES * 60_000,
  );
  const round =
    live.round && now - Date.parse(live.round.at) < ROUND_VISIBLE_MINUTES * 60_000 ? live.round : null;
  const sentence = atMachineSentence(
    others.map((m) => m.name),
    false,
  );

  const call = () => {
    if (pending) return;
    startTransition(async () => {
      const res = await callRoundAction({ slug });
      if (res.ok) toast.success("Runde ausgerufen. Alle in der Kasse sehen es jetzt.");
      else toast.error(res.message);
    });
  };

  const roundByMe = round?.called_by.member_id === meId;

  return (
    <section
      aria-label="Kaffeerunde"
      className={`rounded-3xl p-5 ${round || sentence ? "kk-espresso kk-on-dark shadow-warm" : "bg-hafer text-espresso"}`}
    >
      {(round || sentence) && (
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-holz-200">
          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
            <span className="kk-breathe absolute inset-0 rounded-full bg-salbei" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-salbei" />
          </span>
          {round ? "Kaffeerunde" : "Gerade an der Maschine"}
        </p>
      )}
      <div aria-live="polite">
        {round && (
          <p className="font-display text-xl font-semibold leading-snug">
            {roundByMe
              ? `Du hast um ${formatClock(round.at)} Uhr zur Kaffeerunde gerufen.`
              : `${round.called_by.name} ruft zur Kaffeerunde. Kommst du?`}
          </p>
        )}
        {sentence && <p className={round ? "mt-1 text-[0.9375rem] text-holz-200" : "font-display text-xl font-semibold leading-snug"}>{sentence}</p>}
        {!round && !sentence && (
          <p className="text-[0.9375rem] leading-relaxed text-roest">Gerade ist niemand an der Maschine. Lust auf eine gemeinsame Pause?</p>
        )}
      </div>
      {!roundByMe && (
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="mt-3 min-h-[44px]"
          loading={pending}
          onClick={call}
        >
          Kaffeerunde ausrufen
        </Button>
      )}
    </section>
  );
}
