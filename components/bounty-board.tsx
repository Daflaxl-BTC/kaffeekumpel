"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { claimTaskAction, completeTaskAction, releaseTaskAction } from "@/app/g/[slug]/actions";
import { useNow } from "@/hooks/use-now";
import { formatClock, formatCups, formatDayClock, formatDuration } from "@/lib/format";
import { formatEuro, relativeTimeDE } from "@/lib/utils";
import type { ApiTask } from "@/lib/bounty/types";

interface Props {
  slug: string;
  tasks: ApiTask[];
  meId: string;
  isAdmin: boolean;
  coffeePriceCents: number;
  currency: string;
  /** Serverzeit des Renderings (ISO), Startwert für die Countdowns. */
  serverNow: string;
}

type Busy = { taskId: string; action: "claim" | "release" | "complete" } | null;

const STATE_LABEL: Record<ApiTask["state"], string> = {
  idle: "Erledigt",
  open: "Fällig",
  claimed: "Reserviert",
  assigned: "Pflichtrunde",
};

const STATE_BADGE: Record<ApiTask["state"], string> = {
  idle: "bg-hafer text-roest",
  open: "bg-holz-200 text-espresso",
  claimed: "bg-hafer text-espresso",
  assigned: "bg-espresso text-papier",
};

/**
 * Putzbörse: eine Karte je Aufgabe mit Dankeschön, Countdown bis zur nächsten
 * Erhöhung und den Aktionen "Mach ich", "Erledigt" und "Der Kasse schenken".
 */
export function BountyBoard({ slug, tasks, meId, isAdmin, coffeePriceCents, currency, serverNow }: Props) {
  const now = useNow(serverNow);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<Busy>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (tasks.length === 0) return null;

  const run = (next: NonNullable<Busy>, job: () => Promise<void>) => {
    if (pending) return;
    setBusy(next);
    startTransition(async () => {
      try {
        await job();
      } finally {
        setBusy(null);
      }
    });
  };

  const claim = (task: ApiTask) =>
    run({ taskId: task.id, action: "claim" }, async () => {
      const res = await claimTaskAction({ slug, taskId: task.id });
      if (res.ok) toast.success("Reserviert. Du hast zwei Stunden Zeit.");
      else toast.error(res.message);
    });

  const release = (task: ApiTask) =>
    run({ taskId: task.id, action: "release" }, async () => {
      const res = await releaseTaskAction({ slug, taskId: task.id });
      if (res.ok) toast.success("Die Aufgabe ist wieder frei.");
      else toast.error(res.message);
    });

  const complete = (task: ApiTask, donate: boolean) =>
    run({ taskId: task.id, action: "complete" }, async () => {
      const res = await completeTaskAction({ slug, taskId: task.id, donate });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setConfirmId(null);
      if (res.donated_cups > 0) {
        toast.success(`Danke! Du hast der Kasse ${formatCups(res.donated_cups)} geschenkt.`);
      } else if (res.reward_cups > 0) {
        toast.success(
          `Danke! ${formatCups(res.reward_cups)} gutgeschrieben (${formatEuro(res.reward_cents, currency)}).`,
        );
      } else {
        toast.success("Erledigt. Danke dir!");
      }
    });

  return (
    <section aria-labelledby="bounty-heading">
      <h2 id="bounty-heading" className="font-display text-xl text-espresso">
        Putzbörse
      </h2>
      <p className="mt-1 text-sm text-roest">
        Wer anpackt, bekommt ein Dankeschön in Freitassen. Je länger eine Aufgabe wartet, desto größer wird es.
      </p>

      <ul className="mt-3 grid gap-3">
        {tasks.map((task) => {
          const mine = task.claimed_by?.member_id === meId;
          const claimedByOther = task.state === "claimed" && !mine;
          const isBusy = (action: NonNullable<Busy>["action"]) =>
            busy?.taskId === task.id && busy.action === action;
          const confirming = confirmId === task.id;
          const due = task.state !== "idle";

          return (
            <li key={task.id}>
              <article
                className={`rounded-2xl p-4 shadow-sm ${due ? "bg-papier" : "bg-hafer"}`}
                aria-label={`${task.title}, ${STATE_LABEL[task.state]}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-lg leading-snug text-espresso">{task.title}</h3>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATE_BADGE[task.state]}`}
                  >
                    {STATE_LABEL[task.state]}
                  </span>
                </div>

                {due ? (
                  <p className="mt-2 text-espresso">
                    <span className="text-sm text-roest">Dankeschön </span>
                    <span className="font-display text-2xl tabular-nums">{formatCups(task.reward_cups)}</span>
                    {coffeePriceCents > 0 && task.reward_cups > 0 && (
                      <span className="text-sm text-roest"> ({formatEuro(task.reward_cents, currency)})</span>
                    )}
                  </p>
                ) : null}

                <TaskStatusLine task={task} now={now} meId={meId} />

                {confirming ? (
                  <div className="mt-3 rounded-xl bg-crema p-3" role="group" aria-label="Aufgabe abschließen">
                    <p className="text-sm text-espresso">
                      {!due
                        ? "Die Aufgabe ist noch nicht fällig. Du setzt damit die Uhr zurück, ein Dankeschön gibt es erst ab Fälligkeit."
                        : task.reward_cups > 0
                          ? `Dein Dankeschön: ${formatCups(task.reward_cups)}. Annehmen oder der Kasse schenken?`
                          : "Aufgabe als erledigt eintragen?"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="md"
                        className="min-h-[44px]"
                        loading={isBusy("complete")}
                        disabled={pending}
                        onClick={() => complete(task, false)}
                      >
                        {due && task.reward_cups > 0 ? "Dankeschön annehmen" : "Ja, erledigt"}
                      </Button>
                      {due && task.reward_cups > 0 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          className="min-h-[44px]"
                          disabled={pending}
                          onClick={() => complete(task, true)}
                        >
                          Der Kasse schenken
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        className="min-h-[44px]"
                        disabled={pending}
                        onClick={() => setConfirmId(null)}
                      >
                        Abbrechen
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(task.state === "open" || task.state === "assigned") && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="min-h-[44px]"
                        loading={isBusy("claim")}
                        disabled={pending}
                        onClick={() => claim(task)}
                      >
                        Mach ich
                      </Button>
                    )}
                    {due && !claimedByOther && (
                      <Button
                        type="button"
                        size="md"
                        className="min-h-[44px]"
                        disabled={pending}
                        onClick={() => setConfirmId(task.id)}
                      >
                        Erledigt
                      </Button>
                    )}
                    {task.state === "claimed" && (mine || isAdmin) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        className="min-h-[44px]"
                        loading={isBusy("release")}
                        disabled={pending}
                        onClick={() => release(task)}
                      >
                        {mine ? "Doch nicht" : "Freigeben"}
                      </Button>
                    )}
                    {!due && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-[44px]"
                        disabled={pending}
                        onClick={() => setConfirmId(task.id)}
                      >
                        Schon erledigt
                      </Button>
                    )}
                  </div>
                )}
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TaskStatusLine({ task, now, meId }: { task: ApiTask; now: number; meId: string }) {
  const until = (iso: string) => formatDuration(Date.parse(iso) - now);
  const lines: string[] = [];

  if (task.state === "idle") {
    lines.push(`Wieder fällig in ${until(task.due_at)}.`);
    if (task.last_done_at) {
      const who = task.last_done_by ? ` von ${task.last_done_by.name}` : "";
      lines.push(`Zuletzt erledigt ${relativeTimeDE(new Date(task.last_done_at), new Date(now))}${who}.`);
    }
    lines.push(`Dankeschön ab Fälligkeit: ${formatCups(task.reward_base_cups)}, höchstens ${formatCups(task.reward_max_cups)}.`);
  } else if (task.state === "open") {
    if (task.next_raise_at && Date.parse(task.next_raise_at) > now) {
      lines.push(`Nächste Erhöhung in ${until(task.next_raise_at)}, höchstens ${formatCups(task.reward_max_cups)}.`);
    } else if (task.assign_at && Date.parse(task.assign_at) > now) {
      lines.push(
        `Mehr wird es nicht. In ${until(task.assign_at)} beginnt die Pflichtrunde, dann gilt wieder die Basis von ${formatCups(task.reward_base_cups)}.`,
      );
    }
  } else if (task.state === "claimed") {
    const who = task.claimed_by?.member_id === meId ? "Du hast" : `${task.claimed_by?.name ?? "Jemand"} hat`;
    lines.push(
      task.claimed_until
        ? `${who} reserviert bis ${formatClock(task.claimed_until)} Uhr. Das Dankeschön bleibt so lange stehen.`
        : `${who} reserviert.`,
    );
  } else {
    const who =
      task.assigned_to === null
        ? "Die Aufgabe wartet schon lange."
        : task.assigned_to.member_id === meId
          ? "Du bist dran."
          : `${task.assigned_to.name} ist dran.`;
    lines.push(`${who} Erledigen darf weiterhin jede Person, es gibt die Basis von ${formatCups(task.reward_base_cups)}.`);
    if (task.assign_at) lines.push(`Pflichtrunde seit ${formatDayClock(task.assign_at)} Uhr.`);
  }

  return (
    <div className="mt-1 space-y-0.5 text-sm text-roest" aria-live="polite">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
