"use client";

import { useState, useTransition } from "react";
import { Coffee, Sparkles, Milk, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { tapEvent } from "@/app/g/[slug]/actions";
import { formatEuro } from "@/lib/utils";

interface Props {
  slug: string;
  memberId: string;
  coffeePriceCents: number;
  currency: string;
  /** Mit Putzbörse entfällt der freie "Geputzt"-Knopf, erledigt wird dort. */
  bountyEnabled?: boolean;
}

type TapType = "coffee" | "cleaning" | "refill";

const SUCCESS_TEXT: Record<TapType, string> = {
  coffee: "Kaffee eingetragen",
  cleaning: "Geputzt. Danke dir!",
  refill: "Aufgefüllt. Danke dir!",
};

export function EventButtons({ slug, coffeePriceCents, currency, bountyEnabled = false }: Props) {
  const [pending, startTransition] = useTransition();
  const [activeTap, setActiveTap] = useState<TapType | null>(null);
  const [justDone, setJustDone] = useState<TapType | null>(null);

  const tap = (type: TapType) => {
    if (pending) return;
    setActiveTap(type);
    // Sofortige Rückmeldung (optimistisch); bei Fehler wird sie zurückgenommen.
    setJustDone(type);
    startTransition(async () => {
      try {
        await tapEvent({ slug, type });
        toast.success(SUCCESS_TEXT[type]);
        setTimeout(() => setJustDone((prev) => (prev === type ? null : prev)), 1600);
      } catch {
        setJustDone(null);
        toast.error("Das hat nicht geklappt. Bitte tipp noch einmal.");
      } finally {
        setActiveTap(null);
      }
    });
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => tap("coffee")}
        disabled={pending}
        aria-busy={activeTap === "coffee" || undefined}
        className="relative col-span-2 flex min-h-[96px] items-center justify-center gap-4 overflow-visible rounded-2xl bg-kupfer px-5 py-5 text-papier transition-transform duration-150 active:scale-[0.98] disabled:opacity-80 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-espresso"
      >
        {justDone === "coffee" && <Steam />}
        <span className="relative flex h-8 w-8 items-center justify-center" aria-hidden="true">
          {justDone === "coffee" ? <Check className="h-8 w-8" strokeWidth={3} /> : <Coffee className="h-8 w-8" />}
        </span>
        <span className="flex flex-col items-start">
          <span className="font-display text-2xl font-semibold leading-tight">Kaffee</span>
          <span className="mt-1 rounded-full bg-papier px-2.5 py-0.5 text-sm font-semibold text-espresso">
            {formatEuro(coffeePriceCents, currency)}
          </span>
        </span>
      </button>

      {!bountyEnabled && (
        <SecondaryTap
          onClick={() => tap("cleaning")}
          disabled={pending}
          loading={activeTap === "cleaning"}
          success={justDone === "cleaning"}
          icon={<Sparkles className="h-6 w-6" />}
          title="Geputzt"
          subtitle="setzt die Reihenfolge"
        />
      )}
      <SecondaryTap
        onClick={() => tap("refill")}
        disabled={pending}
        loading={activeTap === "refill"}
        success={justDone === "refill"}
        icon={<Milk className="h-6 w-6" />}
        title="Nachgefüllt"
        subtitle="Milch, Wasser, Bohnen"
      />
      <a
        href={`/api/qr/${slug}?format=png`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl bg-hafer px-4 py-4 text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer"
      >
        <span className="text-base font-semibold">QR-Code</span>
        <span className="text-xs text-roest">für die Maschine</span>
      </a>
    </div>
  );
}

function SecondaryTap({
  onClick,
  disabled,
  loading,
  success,
  icon,
  title,
  subtitle,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  success?: boolean;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={loading || undefined}
      className="flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl bg-nuss px-4 py-4 text-papier transition-transform duration-150 active:scale-[0.97] disabled:opacity-70 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-espresso"
    >
      <span className="flex h-6 w-6 items-center justify-center" aria-hidden="true">
        {loading && !success ? (
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" />
        ) : success ? (
          <Check className="h-6 w-6" strokeWidth={3} />
        ) : (
          icon
        )}
      </span>
      <span className="text-base font-semibold">{title}</span>
      <span className="text-xs">{subtitle}</span>
    </button>
  );
}

/**
 * Signatur-Moment (SPEC 1): weiche Dampfschwaden steigen auf, leicht versetzt,
 * rund 1,4 Sekunden. Mit prefers-reduced-motion nur ein kurzes Aufblenden.
 * Die Keyframes liegen bewusst hier, damit die Komponente für sich steht.
 */
function Steam() {
  const wisps = [
    { left: "34%", delay: "0ms", height: 44 },
    { left: "44%", delay: "140ms", height: 56 },
    { left: "54%", delay: "60ms", height: 48 },
    { left: "64%", delay: "220ms", height: 40 },
  ];
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-10 h-16">
      <style>{`
        @keyframes kk-steam {
          0% { opacity: 0; transform: translateY(14px) scaleX(0.8); }
          30% { opacity: 0.55; }
          100% { opacity: 0; transform: translateY(-22px) scaleX(1.25); }
        }
        @keyframes kk-steam-fade {
          0% { opacity: 0; }
          40% { opacity: 0.4; }
          100% { opacity: 0; }
        }
        .kk-wisp { animation: kk-steam 1400ms ease-out both; }
        @media (prefers-reduced-motion: reduce) {
          .kk-wisp { animation: kk-steam-fade 500ms ease-out both; }
        }
      `}</style>
      {wisps.map((w) => (
        <span
          key={w.left}
          className="kk-wisp absolute bottom-0 w-3 rounded-full bg-holz-400 blur-[6px]"
          style={{ left: w.left, height: w.height, animationDelay: w.delay }}
        />
      ))}
    </span>
  );
}
