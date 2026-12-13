"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeEvents } from "@/hooks/use-realtime-events";

interface Props {
  slug: string;
  groupId: string;
  initialEvents: { id: string }[];
  children: React.ReactNode;
}

/**
 * Wrapper der die Gruppenansicht live hält: bei neuen events wird die Page
 * revalidiert. Visueller "Live"-Dot zeigt dem User dass gerade Realtime läuft.
 */
export function LiveGroupView({ slug, groupId, children }: Props) {
  const router = useRouter();
  const { connected } = useRealtimeEvents({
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
        className="fixed right-2 top-2 z-10 flex items-center gap-1.5 rounded-full bg-papier px-2.5 py-1 text-xs text-roest shadow-sm"
        role="status"
      >
        <span
          className={`h-2 w-2 rounded-full ${connected ? "bg-salbei" : "bg-holz-400"}`}
          aria-hidden="true"
        />
        <span>{connected ? "Live" : "Offline"}</span>
        <span className="font-mono text-espresso">{slug}</span>
      </div>
      {children}
    </div>
  );
}
