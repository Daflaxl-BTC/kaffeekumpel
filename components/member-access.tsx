"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  addMemberAction,
  createAccessCodeAction,
  removeMemberAction,
  saveSettingsAction,
  setMemberRoleAction,
  signOutMemberAction,
} from "@/app/g/[slug]/actions";

interface Props {
  slug: string;
  openJoin: boolean;
  /** Dürfen neue Mitglieder mit dem Kürzel allein beitreten? */
  joinsOpen: boolean;
  /** Im Büro-Modus lässt sich der Wiedereinstieg ohne Code nicht öffnen. */
  officeMode: boolean;
  members: { id: string; name: string; has_email: boolean; is_admin: boolean }[];
  /** Eigenes Mitglied: sich selbst entfernt man über „Kasse verlassen“. */
  meId: string;
}

/**
 * Verwaltung: Zugang für Mitglieder. Wer das Gerät wechselt, braucht einen Code.
 * Per E-Mail kommt er von allein, sonst erzeugt ihn hier die Verwaltung.
 */
export function MemberAccess({ slug, openJoin, joinsOpen, officeMode, members, meId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [issued, setIssued] = useState<{ memberId: string; name: string; code: string; link: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (pending || name === "") return;
    startTransition(async () => {
      const res = await addMemberAction({ slug, name });
      if (res.ok) {
        setIssued({ memberId: res.memberId, name: res.name, code: res.code, link: res.link });
        setNewName("");
        toast.success(`${res.name} ist angelegt.`);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const signOut = (memberId: string) => {
    if (pending) return;
    startTransition(async () => {
      const res = await signOutMemberAction({ slug, memberId });
      if (res.ok) {
        toast.success(`${res.name} ist auf allen Geräten abgemeldet und braucht einen neuen Zugangscode.`);
        setSigningOut(null);
        if (issued?.memberId === memberId) setIssued(null);
      } else {
        toast.error(res.message);
      }
    });
  };

  const setJoins = (value: boolean) => {
    if (pending) return;
    startTransition(async () => {
      const res = await saveSettingsAction({ slug, settings: { joins_open: value } });
      if (res.ok) {
        toast.success(value ? "Mit dem QR-Code kann jetzt jede Person beitreten." : "Neue Mitglieder legt ab jetzt ihr an.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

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
        setIssued({ memberId, name: res.name, code: res.code, link: res.link });
      } else {
        toast.error(res.message);
      }
    });
  };

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(done);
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
            24 Stunden gültig, einmal verwendbar. Er steht nur jetzt hier, also gleich weitergeben. Der Link öffnet
            die Anmeldung mit Name und Code; gib ihn nur {issued.name} persönlich.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => copy(issued.link, "Link kopiert.")}>
              Link kopieren
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => copy(issued.code, "Code kopiert.")}>
              Code kopieren
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setIssued(null)}>
              Ausblenden
            </Button>
          </div>
        </div>
      )}

      <form onSubmit={add} className="mt-4 rounded-2xl bg-crema p-4">
        <label htmlFor="new-member" className="block text-sm font-medium text-espresso">
          Mitglied anlegen
        </label>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          <input
            id="new-member"
            maxLength={50}
            autoComplete="off"
            placeholder="Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-holz-400 bg-papier px-3 py-2 text-base text-espresso focus:outline-none focus:ring-2 focus:ring-kupfer"
          />
          <Button type="submit" size="sm" className="shrink-0" disabled={pending || newName.trim() === ""}>
            Anlegen
          </Button>
        </div>
        <p className="mt-1.5 text-xs text-roest">Du bekommst einen persönlichen Link, den du weitergibst.</p>
      </form>

      <p className="mt-3 text-sm text-roest">
        Handy verloren? „Geräte abmelden“ macht alle bisherigen Anmeldungen dieser Person sofort ungültig. Wer nicht mehr dazugehört oder unberechtigt beigetreten ist, lässt sich entfernen. Die Buchungen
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
            {signingOut === m.id ? (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Geräte von ${m.name} abmelden bestätigen`}>
                <Button type="button" size="sm" variant="danger" loading={pending} onClick={() => signOut(m.id)}>
                  Alle Geräte abmelden
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setSigningOut(null)}>
                  Abbrechen
                </Button>
              </div>
            ) : removing === m.id ? (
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
                  <>
                    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setSigningOut(m.id)}>
                      Geräte abmelden
                    </Button>
                    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setRemoving(m.id)}>
                      Entfernen
                    </Button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-5 rounded-2xl bg-crema p-4">
        <p className="font-medium text-espresso">
          {joinsOpen ? "Beitritt: offen für alle mit dem QR-Code" : "Beitritt: nur über die Verwaltung"}
        </p>
        <p className="mt-1 text-sm text-roest">
          {joinsOpen
            ? "Wer den QR-Code scannt oder das Kürzel kennt, kann beitreten. Im Büro erreicht das auch Besuch und Dienstleister."
            : "Neue Mitglieder legst du oben an. Der QR-Code führt weiter zur Kasse, aber niemand kann damit allein beitreten."}
        </p>
        <Button
          type="button"
          size="sm"
          variant={joinsOpen ? "primary" : "ghost"}
          className="mt-3"
          disabled={pending}
          onClick={() => setJoins(!joinsOpen)}
        >
          {joinsOpen ? "Beitritt schließen" : "Beitritt für alle öffnen"}
        </Button>
      </div>

      <div className="mt-3 rounded-2xl bg-crema p-4">
        <p className="font-medium text-espresso">
          {openJoin ? "Offene Kasse: Wiedereinstieg ohne Code" : "Wiedereinstieg nur mit Code"}
        </p>
        <p className="mt-1 text-sm text-roest">
          {openJoin
            ? "Wer euer Kürzel kennt, kann sich als jedes Mitglied anmelden. Bequem für eine WG, in der sich alle vertrauen. Für Büros empfehlen wir den Code."
            : `Das Kürzel allein reicht nicht, um sich als jemand anderes anzumelden.${officeMode ? " Im Büro-Modus bleibt das so." : ""}`}
        </p>
        <div className="mt-3">
          {openJoin ? (
            <Button type="button" size="sm" disabled={pending} onClick={() => setOpen(false)}>
              Code verlangen
            </Button>
          ) : (
            !officeMode && (
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(true)}>
                Kasse öffnen (ohne Code)
              </Button>
            )
          )}
        </div>
      </div>
    </section>
  );
}
