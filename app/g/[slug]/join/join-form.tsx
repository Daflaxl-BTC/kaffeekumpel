"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinGroup, redeemAccessCodeAction, requestAccessCodeAction } from "../actions";

interface Props {
  slug: string;
  members: { id: string; name: string }[];
  /** true: nach dem Beitritt mit ?tap=1 zur Kasse (Einstieg über das Schild). */
  tap?: boolean;
  /** false: Neue Mitglieder legt nur die Verwaltung an; der Punkt „Ich bin neu“ entfällt. */
  joinsOpen?: boolean;
  /** Aus dem persönlichen Link (E-Mail oder Verwaltung): Mitglied und Code sind schon bekannt. */
  initialMemberId?: string;
  initialCode?: string;
}

const RESEND_SECONDS = 30;
const fieldClass =
  "w-full rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-3 py-2 disabled:opacity-50";

export function JoinForm({ slug, members, tap = false, joinsOpen = true, initialMemberId, initialCode }: Props) {
  const router = useRouter();
  const linked = members.find((m) => m.id === initialMemberId);
  // Wer den QR-Code scannt, ist meist zum ersten Mal da. Früher war die erste Person der Liste
  // vorausgewählt: Neue tippten auf „Weiter“ und lösten für eine Kollegin einen Anmeldecode aus.
  const [mode, setMode] = useState<"existing" | "new">(linked || !joinsOpen ? "existing" : "new");
  const [selectedId, setSelectedId] = useState<string>(linked?.id ?? "");
  const [newName, setNewName] = useState("");
  const [pending, startTransition] = useTransition();

  // Zweiter Schritt: Code eingeben. Mit Link aus der E-Mail geht es direkt hier los.
  const [step, setStep] = useState<"choose" | "code">(linked && initialCode ? "code" : "choose");
  const [code, setCode] = useState(linked && initialCode ? initialCode : "");
  const [hint, setHint] = useState<string>(
    linked && initialCode ? "Dein Code ist schon eingetragen. Tipp auf „Anmelden“." : "",
  );
  const [mailSent, setMailSent] = useState<boolean>(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const selectedName = members.find((m) => m.id === selectedId)?.name ?? "";
  const done = () => {
    toast.success("Willkommen!");
    router.replace(tap ? `/g/${slug}?tap=1` : `/g/${slug}`);
  };

  const requestCode = () => {
    startTransition(async () => {
      const res = await requestAccessCodeAction({ slug, memberId: selectedId });
      if (res.ok) {
        setHint(res.message);
        setMailSent(res.sent);
        setStep("code");
        if (res.sent) setWait(RESEND_SECONDS);
      } else {
        // Auch ohne frischen Code bleibt die Eingabe offen: Ein Code der Verwaltung gilt weiter.
        setHint(res.message);
        setStep("code");
        toast.error(res.message);
      }
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.set("slug", slug);
    fd.set("mode", mode);
    if (mode === "existing") fd.set("existingMemberId", selectedId);
    if (mode === "new") fd.set("newName", newName.trim());
    startTransition(async () => {
      const res = await joinGroup(fd);
      if (res.ok) {
        done();
        return;
      }
      if (res.code === "verification_required") {
        requestCode();
        return;
      }
      toast.error(res.message);
    });
  };

  const redeem = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await redeemAccessCodeAction({ slug, memberId: selectedId, code });
      if (res.ok) {
        done();
        return;
      }
      toast.error(res.message);
      setHint(res.message);
    });
  };

  if (step === "code") {
    return (
      <form onSubmit={redeem} className="space-y-5 bg-papier rounded-3xl p-6 shadow-warm">
        <div>
          <h2 className="font-display text-xl font-semibold text-espresso">
            Bist du es, {selectedName}?
          </h2>
          <p className="mt-1 text-sm text-roest" aria-live="polite">
            {hint || "Bitte gib deinen sechsstelligen Code ein."}
          </p>
        </div>

        <div>
          <label htmlFor="access-code" className="block text-sm font-medium text-espresso">
            Sechsstelliger Code
          </label>
          <input
            id="access-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            className={`${fieldClass} mt-1 min-h-[52px] text-center text-2xl font-semibold tracking-[0.4em]`}
          />
          <p className="mt-1.5 text-xs text-roest">
            Den Code bekommst du per E-Mail oder von einer Verwalterin oder einem Verwalter eurer Kasse
            (Einstellungen, Zugang für Mitglieder).
          </p>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={pending || code.length !== 6}>
          {pending ? "Einen Moment …" : "Anmelden"}
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setStep("choose");
              setCode("");
              setHint("");
            }}
          >
            Zurück
          </Button>
          <Button type="button" variant="secondary" size="sm" disabled={pending || wait > 0} onClick={requestCode}>
            {wait > 0
              ? `Neuer Code in ${wait} s`
              : mailSent
                ? "Code erneut senden"
                : "Code per E-Mail anfordern"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 bg-papier rounded-3xl p-6 shadow-warm"
    >
      {!joinsOpen && (
        <p className="rounded-2xl bg-crema p-4 text-sm text-espresso">
          Diese Kasse nimmt neue Mitglieder nur über die Verwaltung auf. Bitte sie, dich anzulegen; du bekommst dann
          einen persönlichen Link.
        </p>
      )}
      {joinsOpen && (
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="radio"
          name="mode"
          value="new"
          checked={mode === "new"}
          onChange={() => setMode("new")}
          className="mt-1.5"
        />
        <div className="flex-1">
          <div className="font-medium text-espresso">
            Ich bin neu in der Kasse
          </div>
          <div className="text-sm text-roest mb-2">
            Dein Name, wie er in der Übersicht auftauchen soll.
          </div>
          <input
            type="text"
            disabled={mode !== "new"}
            maxLength={50}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Dein Vorname"
            aria-label="Dein Name"
            className={fieldClass}
          />
        </div>
      </label>
      )}

      {members.length > 0 && (
        <>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="radio"
              name="mode"
              value="existing"
              checked={mode === "existing"}
              onChange={() => setMode("existing")}
              className="mt-1.5"
            />
            <div className="flex-1">
              <div className="font-medium text-espresso">
                Ich bin schon dabei
              </div>
              <div className="text-sm text-roest mb-2">
                Neues Gerät oder abgemeldet? Wähl deinen Namen.
              </div>
              <select
                disabled={mode !== "existing"}
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className={fieldClass}
                aria-label="Dein Name in der Kasse"
              >
                <option value="" disabled>
                  Bitte wählen
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </label>

        </>
      )}

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={
          pending ||
          (mode === "existing" && !selectedId) ||
          (mode === "new" && newName.trim().length === 0)
        }
      >
        {pending ? "Einen Moment …" : mode === "existing" ? "Weiter" : "Beitreten"}
      </Button>
    </form>
  );
}
