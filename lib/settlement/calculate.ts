/**
 * Settlement-Berechnung:
 *   1) Aus Events pro Mitglied einen Saldo in Cents bilden.
 *      - Wer Kaffee getrunken hat: minus Preis zum Zeitpunkt der Buchung
 *        (cost_cents am Kaffee; fehlt er bei älteren Buchungen, der Preis der Kasse)
 *      - Wer eingekauft hat (purchase): +cost_cents
 *      - cleaning, refill: kostenneutral (affect nichts an den Schulden;
 *        refill nur dann mit Kosten wenn cost_cents gesetzt ist — dann wie purchase)
 *      - Putzbörse: reward_cents > 0 (Dankeschön für eine erledigte Aufgabe) wird
 *        der Person gutgeschrieben wie ein Einkauf — die Kasse bezahlt.
 *      - round (Kaffeerunde ausrufen): kostenneutral.
 *
 *   2) Greedy-Minimierung: größter Schuldner zahlt dem größten Gläubiger,
 *      bis alle ausgeglichen sind. Resultiert in höchstens (n-1) Überweisungen
 *      bei n Mitgliedern — oft weniger.
 *
 *   3) Alle Beträge in ganzen Cents → rundungssicher.
 */

export type EventType = "coffee" | "cleaning" | "refill" | "purchase" | "round";

export interface SettlementEvent {
  member_id: string;
  type: EventType;
  cost_cents?: number | null;
  /** Putzbörse: Dankeschön in Cents, das die Kasse der Person gutschreibt. */
  reward_cents?: number | null;
}

export interface MemberBalance {
  member_id: string;
  balance_cents: number; // positiv = Guthaben, negativ = Schulden
}

export interface Transfer {
  from_member_id: string;
  to_member_id: string;
  amount_cents: number;
}

/**
 * Was dieser Kaffee kostet: der Preis, der beim Eintragen galt. Buchungen von
 * vor Dezember 2026 tragen keinen; für sie gilt der Preis der Kasse.
 */
export function coffeePriceOf(e: Pick<SettlementEvent, "cost_cents">, groupPriceCents: number): number {
  const own = e.cost_cents;
  return typeof own === "number" && Number.isInteger(own) && own >= 0 ? own : groupPriceCents;
}

/**
 * Rechnet aus Events die Salden pro Mitglied aus.
 *
 * @param events die Events im Abrechnungs-Zeitraum
 * @param coffeePriceCents Preis pro Kaffee für Buchungen ohne eigenen Preis (group.coffee_price_cents)
 * @param memberIds alle Mitglieder der Gruppe (damit auch die mit 0-Saldo auftauchen)
 */
export function calculateBalances(
  events: SettlementEvent[],
  coffeePriceCents: number,
  memberIds: string[],
): MemberBalance[] {
  const balances = new Map<string, number>();
  for (const id of memberIds) balances.set(id, 0);

  for (const e of events) {
    if (e.type === "round") continue; // kostenneutral, zählt nirgends
    const before = balances.get(e.member_id) ?? 0;
    let current = before;
    if (e.type === "coffee") {
      current -= coffeePriceOf(e, coffeePriceCents);
    } else if (e.type === "purchase" || (e.type === "refill" && e.cost_cents)) {
      const cost = e.cost_cents ?? 0;
      if (cost > 0) current += cost;
    }
    // cleaning + cost-less refill sind kostenneutral, solange kein Dankeschön dranhängt.
    // Kaffee-Events tragen nie ein Dankeschön; ein Wert dort wird ignoriert.
    const reward = e.type === "coffee" ? 0 : (e.reward_cents ?? 0);
    if (Number.isInteger(reward) && reward > 0) current += reward;
    if (current !== before) balances.set(e.member_id, current);
  }

  return [...balances.entries()].map(([member_id, balance_cents]) => ({
    member_id,
    balance_cents,
  }));
}

/**
 * Greedy-Minimierung der Transfers.
 */
export function minimizeTransfers(balances: MemberBalance[]): Transfer[] {
  // Kopien, nicht Originale mutieren
  const creditors: MemberBalance[] = [];
  const debtors: MemberBalance[] = [];

  for (const b of balances) {
    if (b.balance_cents > 0) creditors.push({ ...b });
    else if (b.balance_cents < 0) debtors.push({ ...b });
  }

  // Rundungs-Invariante: Summe aller Salden muss 0 sein (Cents).
  // Kleine Differenz durch Integer-Division in coffee_price darf es nicht geben,
  // weil wir eh nur in Cents operieren.
  const sum = balances.reduce((acc, b) => acc + b.balance_cents, 0);
  if (sum !== 0) {
    // Defensive: größtem Gläubiger die Differenz abziehen bzw. schenken,
    // damit 0-Summe garantiert ist (passiert eigentlich nur bei Datenkorruption).
    if (creditors.length > 0) {
      creditors.sort((a, b) => b.balance_cents - a.balance_cents);
      creditors[0].balance_cents -= sum;
    }
  }

  creditors.sort((a, b) => b.balance_cents - a.balance_cents);
  debtors.sort((a, b) => a.balance_cents - b.balance_cents); // negativstes zuerst

  const transfers: Transfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const cred = creditors[ci];
    const deb = debtors[di];

    const amount = Math.min(cred.balance_cents, -deb.balance_cents);
    if (amount > 0) {
      transfers.push({
        from_member_id: deb.member_id,
        to_member_id: cred.member_id,
        amount_cents: amount,
      });
    }
    cred.balance_cents -= amount;
    deb.balance_cents += amount;
    if (cred.balance_cents === 0) ci++;
    if (deb.balance_cents === 0) di++;
  }

  return transfers;
}

/**
 * Convenience: Events → fertige Transfer-Liste.
 */
export function computeSettlement(
  events: SettlementEvent[],
  coffeePriceCents: number,
  memberIds: string[],
): { balances: MemberBalance[]; transfers: Transfer[] } {
  const balances = calculateBalances(events, coffeePriceCents, memberIds);
  const transfers = minimizeTransfers(balances);
  return { balances, transfers };
}

// ---------------------------------------------------------------------------
// Kassenbestand: Überschuss bleibt in der Kasse
// ---------------------------------------------------------------------------

/**
 * Was nach einer Abrechnung nicht ausgeglichen ist, geht als Übertrag in den
 * nächsten Zeitraum, statt jemandem geschenkt oder abgezogen zu werden.
 *
 * - kind "kasse": Die Person verwahrt Geld der Kasse (cents < 0, sie schuldet es
 *   der Kasse). Das ist der Kassenbestand. Er zählt nicht zum persönlichen Stand.
 * - kind "personal": persönlicher Übertrag. cents > 0: Die Kasse konnte ein
 *   Guthaben nicht ganz auszahlen. cents < 0: Eine Schuld blieb offen.
 */
export type CarryKind = "kasse" | "personal";

export interface CarryEntry {
  member_id: string;
  cents: number;
  kind: CarryKind;
}

/** Liest den gespeicherten Übertrag tolerant: Unbrauchbares wird verworfen, nie geraten. */
export function parseCarry(raw: unknown): CarryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: CarryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { member_id, cents, kind } = item as Record<string, unknown>;
    if (typeof member_id !== "string" || member_id.length === 0) continue;
    if (typeof cents !== "number" || !Number.isInteger(cents) || cents === 0) continue;
    if (kind !== "kasse" && kind !== "personal") continue;
    // Kassengeld kann man nur verwahren, nicht von der Kasse bekommen.
    if (kind === "kasse" && cents > 0) continue;
    out.push({ member_id, cents, kind });
  }
  return out;
}

export interface KasseSettlement {
  /** Persönliche Stände: Buchungen des Zeitraums plus persönliche Überträge. Ohne verwahrtes Kassengeld. */
  balances: MemberBalance[];
  transfers: Transfer[];
  /** Übertrag in den nächsten Zeitraum, wenn genau diese Überweisungen gelten. */
  carry: CarryEntry[];
  /** Kassenbestand vor dieser Abrechnung (Cents, nie negativ). */
  kasse_cents: number;
  /** Wer den größten Teil davon verwahrt. */
  kasse_holder_id: string | null;
  /** Verwahrtes Kassengeld je Person vor dieser Abrechnung (nur Beträge über 0). */
  kasse_held: { member_id: string; cents: number }[];
  /** Kassenbestand nach dieser Abrechnung und wer ihn dann verwahrt. */
  kasse_after_cents: number;
  kasse_holder_after_id: string | null;
}

/** Greedy ohne Ausgleich: größter Schuldner zahlt dem größten Gläubiger. Was übrig bleibt, kommt zurück. */
function settleGreedy(working: Map<string, number>): { transfers: Transfer[]; leftovers: Map<string, number> } {
  const creditors: MemberBalance[] = [];
  const debtors: MemberBalance[] = [];
  for (const [member_id, balance_cents] of working) {
    if (balance_cents > 0) creditors.push({ member_id, balance_cents });
    else if (balance_cents < 0) debtors.push({ member_id, balance_cents });
  }
  // Bei Gleichstand entscheidet die ID, damit Vorschau und Abschluss dieselben Überweisungen ergeben.
  creditors.sort((a, b) => b.balance_cents - a.balance_cents || a.member_id.localeCompare(b.member_id));
  debtors.sort((a, b) => a.balance_cents - b.balance_cents || a.member_id.localeCompare(b.member_id));

  const transfers: Transfer[] = [];
  let ci = 0;
  let di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const cred = creditors[ci]!;
    const deb = debtors[di]!;
    const amount = Math.min(cred.balance_cents, -deb.balance_cents);
    transfers.push({ from_member_id: deb.member_id, to_member_id: cred.member_id, amount_cents: amount });
    cred.balance_cents -= amount;
    deb.balance_cents += amount;
    if (cred.balance_cents === 0) ci++;
    if (deb.balance_cents === 0) di++;
  }

  const leftovers = new Map<string, number>();
  for (const b of [...creditors, ...debtors]) {
    if (b.balance_cents !== 0) leftovers.set(b.member_id, b.balance_cents);
  }
  return { transfers, leftovers };
}

/**
 * Abrechnung mit Kassenbestand.
 *
 * Alle zahlen genau, was sie verbraucht haben, und bekommen genau, was sie
 * ausgelegt haben. Die Differenz bleibt in der Kasse:
 *   - Überschuss (mehr Kaffee bezahlt als eingekauft): Er geht an die Person, die
 *     die Kasse verwahrt (`holderId`), und wird dort als Kassenbestand geführt.
 *   - Fehlbetrag: Zuerst zahlt die Kasse aus ihrem Bestand. Reicht er nicht,
 *     bleibt der Rest als Guthaben der Auslegenden für den nächsten Zeitraum stehen.
 *
 * Ohne `holderId` verwahrt die Person mit dem größten Guthaben.
 */
export function settleWithKasse(
  events: SettlementEvent[],
  coffeePriceCents: number,
  memberIds: string[],
  opts: { carry?: CarryEntry[]; holderId?: string | null } = {},
): KasseSettlement {
  const carry = opts.carry ?? [];

  // 1. Persönliche Stände: Buchungen plus persönliche Überträge.
  const personal = new Map<string, number>();
  for (const b of calculateBalances(events, coffeePriceCents, memberIds)) personal.set(b.member_id, b.balance_cents);
  for (const c of carry) {
    if (c.kind === "personal") personal.set(c.member_id, (personal.get(c.member_id) ?? 0) + c.cents);
  }

  // 2. Verwahrtes Kassengeld je Person.
  const held = new Map<string, number>();
  for (const c of carry) {
    if (c.kind === "kasse" && c.cents < 0) held.set(c.member_id, (held.get(c.member_id) ?? 0) - c.cents);
  }
  let kasseCents = 0;
  let kasseHolderId: string | null = null;
  let largestHeld = 0;
  for (const [id, cents] of held) {
    kasseCents += cents;
    if (cents > largestHeld) {
      largestHeld = cents;
      kasseHolderId = id;
    }
  }

  // 3. Rechenstand: Wer Kassengeld verwahrt, schuldet es der Kasse.
  const working = new Map(personal);
  for (const [id, cents] of held) working.set(id, (working.get(id) ?? 0) - cents);

  let sum = 0;
  for (const v of working.values()) sum += v;

  // 4. Überschuss: Die Verwahrerin bekommt ihn und führt ihn als Kassenbestand.
  let holder: string | null = opts.holderId ?? null;
  if (!holder) {
    let best = 0;
    for (const [id, v] of personal) {
      if (v > best || (v === best && v > 0 && holder !== null && id.localeCompare(holder) < 0)) {
        best = v;
        holder = id;
      }
    }
  }
  const surplus = sum < 0 && holder ? -sum : 0;
  if (surplus > 0 && holder) working.set(holder, (working.get(holder) ?? 0) + surplus);

  // 5. Überweisungen und was übrig bleibt.
  const { transfers, leftovers } = settleGreedy(working);

  const nextCarry: CarryEntry[] = [];
  if (surplus > 0 && holder) nextCarry.push({ member_id: holder, cents: -surplus, kind: "kasse" });
  for (const [member_id, cents] of leftovers) nextCarry.push({ member_id, cents, kind: "personal" });

  return {
    balances: [...personal.entries()].map(([member_id, balance_cents]) => ({ member_id, balance_cents })),
    transfers,
    carry: nextCarry,
    kasse_cents: kasseCents,
    kasse_holder_id: kasseHolderId,
    kasse_held: [...held.entries()].map(([member_id, cents]) => ({ member_id, cents })),
    kasse_after_cents: surplus,
    kasse_holder_after_id: surplus > 0 ? holder : null,
  };
}
