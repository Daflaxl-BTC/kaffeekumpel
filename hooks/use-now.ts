"use client";

import { useEffect, useState } from "react";

/**
 * Laufende Uhr für Countdowns. Startet mit der Serverzeit des Renderings
 * (kein Hydration-Unterschied) und tickt danach im Browser weiter.
 */
export function useNow(serverNowIso: string, intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.parse(serverNowIso));

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  // Kommt ein frisches Rendering vom Server, dessen Zeit übernehmen, falls sie neuer ist.
  useEffect(() => {
    const server = Date.parse(serverNowIso);
    setNow((prev) => (server > prev ? server : prev));
  }, [serverNowIso]);

  return now;
}
