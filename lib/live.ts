/**
 * Live-Kaffeerunde (SPEC 2.3): wer ist gerade an der Maschine, wurde eine
 * Runde ausgerufen? Reine Funktionen über die Event-Liste.
 */

export const LIVE_WINDOW_MINUTES = 10;
export const ROUND_VISIBLE_MINUTES = 15;
export const ROUND_COOLDOWN_MINUTES = 30;

const MINUTE_MS = 60_000;

export interface LiveEvent {
  member_id: string;
  type: string;
  created_at: string;
}

export interface LiveMemberRef {
  member_id: string;
  name: string;
}

export interface LiveState {
  window_minutes: number;
  at_machine: (LiveMemberRef & { at: string })[];
  round: { called_by: LiveMemberRef; at: string } | null;
}

export function computeLive(events: LiveEvent[], names: Map<string, string>, now: Date): LiveState {
  const nowMs = now.getTime();
  const coffeeFrom = nowMs - LIVE_WINDOW_MINUTES * MINUTE_MS;
  const roundFrom = nowMs - ROUND_VISIBLE_MINUTES * MINUTE_MS;

  const latestCoffee = new Map<string, number>();
  let round: { member_id: string; at: number } | null = null;

  for (const e of events) {
    const t = Date.parse(e.created_at);
    if (!Number.isFinite(t) || t > nowMs) continue;
    if (e.type === "coffee" && t > coffeeFrom) {
      const prev = latestCoffee.get(e.member_id);
      if (prev === undefined || t > prev) latestCoffee.set(e.member_id, t);
    } else if (e.type === "round" && t > roundFrom) {
      if (!round || t > round.at) round = { member_id: e.member_id, at: t };
    }
  }

  const atMachine = [...latestCoffee.entries()]
    .filter(([id]) => names.has(id))
    .sort((a, b) => b[1] - a[1])
    .map(([member_id, t]) => ({ member_id, name: names.get(member_id)!, at: new Date(t).toISOString() }));

  return {
    window_minutes: LIVE_WINDOW_MINUTES,
    at_machine: atMachine,
    round:
      round && names.has(round.member_id)
        ? {
            called_by: { member_id: round.member_id, name: names.get(round.member_id)! },
            at: new Date(round.at).toISOString(),
          }
        : null,
  };
}

/**
 * Höchstens eine Runde je Person je 30 Minuten.
 * Gibt die verbleibende Sperrzeit in Sekunden zurück (0 = darf rufen).
 */
export function roundCooldownSeconds(lastRoundAtIso: string | null, now: Date): number {
  if (!lastRoundAtIso) return 0;
  const last = Date.parse(lastRoundAtIso);
  if (!Number.isFinite(last)) return 0;
  const remaining = last + ROUND_COOLDOWN_MINUTES * MINUTE_MS - now.getTime();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

/** "Anna und Tom sind gerade an der Maschine. Kommst du dazu?" */
export function atMachineSentence(names: string[], selfIncluded: boolean): string | null {
  if (names.length === 0) return null;
  const list =
    names.length === 1
      ? names[0]!
      : names.length === 2
        ? `${names[0]} und ${names[1]}`
        : `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
  const verb = names.length === 1 ? "ist" : "sind";
  return `${list} ${verb} gerade an der Maschine.${selfIncluded ? "" : " Kommst du dazu?"}`;
}
