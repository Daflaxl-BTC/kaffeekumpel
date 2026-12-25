"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeEvents } from "@/hooks/use-realtime-events";

interface Props {
  slug: string;
  groupId: string;
  initialEvents: { id: string }[];
  /** Büro-Modus: Über den Live-Kanal kommen nur Kaffeerunden, alles andere lädt minütlich nach. */
  officeMode?: boolean;
  children: React.ReactNode;
}

/**
 * Wrapper der die Gruppenansicht live hält: bei neuen events wird die Page
 * revalidiert. Der Punkt unten rechts zeigt, ob das sofort geschieht ("Live")
 * oder im Minutentakt. "Offline" stand hier früher auch dann, wenn nur der
 * Live-Kanal fehlte (manche Firmennetze sperren ihn), obwohl alles funktioniert.
 */
export function LiveGroupView({ slug, groupId, officeMode = false, children }: Props) {
  const router = useRouter();
  const { connected } = useRealtimeEvents({
    slug,
    groupId,
    onInsert: () => router.refresh(),
  });

  useEffect(() => {
    // Page auch bei Tab-Fokus refreshen
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    // Reservierungen in der Putzbörse erzeugen kein Event und kommen deshalb
    // nicht über Realtime an: solange der Tab sichtbar ist, einmal je Minute
    // nachladen. Hält auch Countdowns und das Live-Banner ehrlich.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, [router]);

  return (
    <div className="relative">
      <div
        className="fixed bottom-3 right-3 z-10 flex items-center gap-1.5 rounded-full bg-papier px-3 py-1.5 text-xs font-medium text-roest shadow-warm"
        role="status"
      >
        <span
          className={`h-2 w-2 rounded-full ${connected && !officeMode ? "bg-salbei" : "bg-holz-400"}`}
          aria-hidden="true"
        />
        <span>{connected && !officeMode ? "Live" : "Minütlich aktuell"}</span>
        <span className="kk-tabular tracking-wider text-espresso">{slug}</span>
      </div>
      {children}
    </div>
  );
}
