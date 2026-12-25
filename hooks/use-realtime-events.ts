"use client";

import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

interface Options {
  slug: string;
  groupId: string;
  /** false: kein Live-Kanal (Büro-Modus). Die Ansicht lädt dann im Minutentakt nach. */
  enabled?: boolean;
  onInsert: (row: Record<string, unknown>) => void;
}

// Token lebt 1h (siehe /api/realtime-token). 10 Minuten Puffer, dann neu.
const REFRESH_INTERVAL_MS = 50 * 60 * 1000;

async function fetchRealtimeToken(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/realtime-token?slug=${encodeURIComponent(slug)}`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    return data.token ?? null;
  } catch {
    return null;
  }
}

/**
 * Abonniert Events-Tabelle gefiltert auf die eigene Gruppe.
 *
 * Seit dem Security-Audit 2026-04-19 ist die events-RLS-Policy auf JWT-Claims
 * gescoped: Der Browser holt vor dem Subscribe ein kurzlebiges JWT über
 * /api/realtime-token und setzt es via `realtime.setAuth()`. Ohne Token sieht
 * die Policy keine group_ids und das Abo bleibt leer.
 *
 * Voraussetzung: Realtime für public.events ist in der Publication.
 */
export function useRealtimeEvents({ slug, groupId, enabled = true, onInsert }: Options) {
  const [connected, setConnected] = useState(false);
  const onInsertRef = useRef(onInsert);
  onInsertRef.current = onInsert;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return;
    }
    const client = supabaseBrowser();
    let cancelled = false;
    let channel: ReturnType<typeof client.channel> | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | null = null;

    async function start() {
      const token = await fetchRealtimeToken(slug);
      if (cancelled) return;
      if (!token) {
        setConnected(false);
        return;
      }
      await client.realtime.setAuth(token);
      if (cancelled) return;

      channel = client
        .channel(`group:${groupId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "events",
            filter: `group_id=eq.${groupId}`,
          },
          (payload) => {
            onInsertRef.current(payload.new);
          },
        )
        .subscribe((status) => {
          setConnected(status === "SUBSCRIBED");
        });

      refreshTimer = setInterval(async () => {
        const fresh = await fetchRealtimeToken(slug);
        if (cancelled || !fresh) return;
        await client.realtime.setAuth(fresh);
      }, REFRESH_INTERVAL_MS);
    }

    start();

    return () => {
      cancelled = true;
      if (refreshTimer) clearInterval(refreshTimer);
      if (channel) client.removeChannel(channel);
    };
  }, [slug, groupId, enabled]);

  return { connected };
}
