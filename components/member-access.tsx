"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createAccessCodeAction, removeMemberAction, saveSettingsAction, setMemberRoleAction } from "@/app/g/[slug]/actions";

interface Props {
  slug: string;
  openJoin: boolean;
  members: { id: string; name: string; has_email: boolean; is_admin: boolean }[];
  /** Eigenes Mitglied: sich selbst entfernt man über „Kasse verlassen“. */
  meId: string;
}

/**
 * Verwaltung: Zugang für Mitglieder. Wer das Gerät wechselt, braucht einen Code.
 * Per E-Mail kommt er von allein, sonst erzeugt ihn hier die Verwaltung.
 */
export function MemberAccess({ slug, openJoin, members, meId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [issued, setIssued] = useState<{ memberId: string; name: string; code: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const remove = (memberId: string) => {
    if (pending) return;
    startTransition(async () => {
      const res = await removeMemberAction({ slug, memberId });
      if (res.ok) {
        toast.success(`${res.name} ist nicht mehr in der Kasse. Die Buchungen bleiben erhalten.`);
        setRemoving(null);
        if (issued?.memberId === memberId) setIssued(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const setRole = (memberId: string, role: "admin" | "member") => {
    if (pending) return;
    startTransition(async () => {
      const res = await setMemberRoleAction({ slug, memberId, role });
      if (res.ok) {
        toast.success(role === "admin" ? `${res.name} verwaltet die Kasse jetzt mit.` : `${res.name} verwaltet die Kasse nicht mehr.`);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const adminCount = members.filter((m) => m.is_admin).length;

  const create = (memberId: string) => {
    if (pending) return;
    startTransition(async () => {
      const res = await createAccessCodeAction({ slug, memberId });
      if (res.ok) {
        setIssued({ memberId, name: res.name, code: res.code });
      } else {
        toast.error(res.message);
      }
    });
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code kopiert.");
    } catch {
      toast.error("Kopieren hat nicht geklappt. Bitte tipp den Code ab.");
    }
  };

  const setOpen = (value: boolean) => {
    if (pending) return;
    startTransition(async () => {
      const res = await saveSettingsAction({ slug, settings: { open_join: value } });
      if (res.ok) {
        toast.success(value ? "Die Kasse ist jetzt offen." : "Der Wiedereinstieg braucht jetzt einen Code.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <section className="rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="member-access-title">
      <h2 id="member-access-title" className="font-display text-xl font-semibold text-espresso">
        Zugang für Mitglieder
      </h2>
      <p className="mt-1 text-sm text-roest">
        Wer das Gerät wechselt oder den Browser leert, meldet sich mit einem sechsstelligen Code wieder
        an. Mit hinterlegter E-Mail kommt der Code von allein. Ohne E-Mail erzeugst du ihn hier und gibst
        ihn persönlich weiter.
      </p>

      {issued && (
        <div className="mt-4 rounded-2xl bg-hafer p-4" role="status" aria-live="polite">
          <p className="text-sm text-espresso">
            Zugangscode für <strong>{issued.name}</strong>
          </p>
          <p className="mt-1 font-display text-4xl font-semibold tracking-[0.3em] text-espresso">{issued.code}</p>
          <p className="mt-1 text-xs text-roest">
            24 Stunden gültig, einmal verwendbar. Er steht nur jetzt hier, also gleich weitergeben.
          </p>
          <div className="mt-3 flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => copy(issued.code)}>
              Kopieren
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setIssued(null)}>
              Ausblenden
            </Button>
          </div>
        </div>
      )}

      <p className="mt-3 text-sm text-roest">
        Wer nicht mehr dazugehört oder unberechtigt beigetreten ist, lässt sich entfernen. Die Buchungen
        bleiben für Abrechnung und Jahresrückblick erhalten; falsche Buchungen storniert ihr im Verlauf.
      </p>

      {adminCount < 2 && members.length > 1 && (
        <p className="mt-3 rounded-2xl bg-crema p-4 text-sm text-espresso">
          Die Kasse hat nur eine Verwaltung. Ernenne eine zweite Person, damit Abrechnung und Zugangscodes auch im
          Urlaub funktionieren.
        </p>
      )}

      <ul className="mt-4 divide-y divide-holz-200">
        {members.map((m) => (
          <li key={m.id} className="grid gap-2 py-3">
            <div className="min-w-0">
              <p className="font-medium text-espresso [overflow-wrap:anywhere]">
                {m.name}
                {m.is_admin && <span className="ml-2 text-xs font-semibold text-roest">Verwaltung</span>}
              </p>
              <p className="text-xs text-roest">
                {m.has_email ? "E-Mail hinterlegt, Code kommt per E-Mail" : "Keine E-Mail hinterlegt"}
              </p>
            </div>
            {removing === m.id ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`${m.name} entfernen bestätigen`}>
                <Button type="button" size="sm" variant="danger" loading={pending} onClick={() => remove(m.id)}>
                  Entfernen
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setRemoving(null)}>
                  Abbrechen
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => create(m.id)}>
                  Zugangscode
                </Button>
                {!m.is_admin ? (
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setRole(m.id, "admin")}>
                    Zur Verwaltung
                  </Button>
                ) : (
                  adminCount > 1 && (
                    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setRole(m.id, "member")}>
                      {m.id === meId ? "Verwaltung abgeben" : "Verwaltung entziehen"}
                    </Button>
                  )
                )}
                {m.id !== meId && (
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setRemoving(m.id)}>
                    Entfernen
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-5 rounded-2xl bg-crema p-4">
        <p className="font-medium text-espresso">
          {openJoin ? "Offene Kasse: Wiedereinstieg ohne Code" : "Wiedereinstieg nur mit Code"}
        </p>
        <p className="mt-1 text-sm text-roest">
          {openJoin
            ? "Wer euer Kürzel kennt, kann sich als jedes Mitglied anmelden. Bequem für eine WG, in der sich alle vertrauen. Für Büros empfehlen wir den Code."
            : "Das Kürzel allein reicht nicht, um sich als jemand anderes anzumelden. Neue Mitglieder treten weiter ohne Code bei."}
        </p>
        <div className="mt-3">
          {openJoin ? (
            <Button type="button" size="sm" disabled={pending} onClick={() => setOpen(false)}>
              Code verlangen
            </Button>
          ) : (
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(true)}>
              Kasse öffnen (ohne Code)
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
