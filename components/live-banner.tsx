"use client";

import { useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { callRoundAction } from "@/app/g/[slug]/actions";
import { useNow } from "@/hooks/use-now";
import { atMachineSentence, LIVE_WINDOW_MINUTES, ROUND_VISIBLE_MINUTES, type LiveState } from "@/lib/live";
import { formatClock } from "@/lib/format";
import { showMoment } from "@/components/moments";

interface Props {
  slug: string;
  live: LiveState;
  meId: string;
  serverNow: string;
  /** Büro-Modus: Es gibt keine Anzeige, wer an der Maschine steht. */
  officeMode?: boolean;
}

/**
 * Live-Kaffeerunde: wer gerade an der Maschine steht, ob jemand zur Runde
 * gerufen hat, und der Knopf "Kaffeerunde ausrufen".
 */
export function LiveBanner({ slug, live, meId, serverNow, officeMode = false }: Props) {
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
    // Sofort losschmettern: Der Ton braucht den Tipp als Anlass, und es fühlt sich direkter an.
    showMoment("round");
    startTransition(async () => {
      const res = await callRoundAction({ slug });
      if (!res.ok) toast.error(res.message);
    });
  };

  const roundByMe = round?.called_by.member_id === meId;

  // Ruft jemand anderes gerade eben zur Runde, kommt der Alarm auch hier an (kleiner, ohne Ton).
  // Zwei Minuten: Sperrt ein Firmennetz den Live-Kanal, lädt die Ansicht erst nach einer Minute nach.
  const seenRound = useRef<string | null>(null);
  const roundAt = round?.at ?? null;
  const callerName = round?.called_by.name ?? null;
  useEffect(() => {
    if (!roundAt || seenRound.current === roundAt) return;
    seenRound.current = roundAt;
    if (!roundByMe && callerName && Date.now() - Date.parse(roundAt) < 120_000) {
      showMoment("round", { quiet: true, title: "Kaffee-Alarm!", sub: `${callerName} ruft zum Kaffee. Kommst du?` });
    }
  }, [roundAt, roundByMe, callerName]);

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
          <p className="text-[0.9375rem] leading-relaxed text-roest">
            {officeMode ? "Lust auf eine gemeinsame Pause? Ruf die anderen dazu." : "Gerade ist niemand an der Maschine. Lust auf eine gemeinsame Pause?"}
          </p>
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
