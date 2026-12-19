"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { createOwnTagAction, releaseOwnTagAction } from "@/app/g/[slug]/actions";

export interface OwnTag {
  code: string;
  url: string;
  diy: boolean;
}

interface Props {
  slug: string;
  tags: OwnTag[];
}

/** Web NFC (Chrome auf Android). Nicht in den TypeScript-Typen, daher schmal beschrieben. */
interface NdefWriter {
  write(message: { records: { recordType: "url"; data: string }[] }): Promise<void>;
}
type NdefWriterCtor = new () => NdefWriter;

function ndefWriter(): NdefWriterCtor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { NDEFReader?: NdefWriterCtor }).NDEFReader;
  return typeof ctor === "function" ? ctor : null;
}

/**
 * Verwaltung: eigene NFC-Schilder. Jedes Schild hat eine feste Adresse, die man
 * selbst auf einen Sticker schreibt. Antippen führt direkt zu "Kaffee eintragen".
 */
export function OwnTags({ slug, tags }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [canWrite, setCanWrite] = useState(false);
  const [writing, setWriting] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => setCanWrite(ndefWriter() !== null), []);

  const create = () => {
    if (pending) return;
    startTransition(async () => {
      const res = await createOwnTagAction({ slug });
      if (res.ok) {
        toast.success("Schild angelegt. Jetzt die Adresse auf den Sticker schreiben.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const release = (code: string) => {
    if (pending) return;
    startTransition(async () => {
      const res = await releaseOwnTagAction({ slug, code });
      setConfirming(null);
      if (res.ok) {
        toast.success("Schild entfernt.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Adresse kopiert.");
    } catch {
      toast.error("Kopieren hat nicht geklappt. Bitte die Adresse abschreiben.");
    }
  };

  const write = async (tag: OwnTag) => {
    const Ctor = ndefWriter();
    if (!Ctor || writing) return;
    setWriting(tag.code);
    try {
      await new Ctor().write({ records: [{ recordType: "url", data: tag.url }] });
      toast.success("Sticker beschrieben. Einmal antippen zum Testen.");
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      toast.error(
        name === "NotAllowedError"
          ? "NFC ist nicht erlaubt. Bitte NFC einschalten und den Zugriff erlauben."
          : "Schreiben hat nicht geklappt. Sticker ruhig an die Rückseite halten und noch einmal versuchen.",
      );
    } finally {
      setWriting(null);
    }
  };

  return (
    <section className="rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="own-tags-title">
      <h2 id="own-tags-title" className="font-display text-xl font-semibold text-espresso">
        Eigenes NFC-Schild
      </h2>
      <p className="mt-1 text-sm text-roest">
        Leg ein Schild an und schreib seine Adresse auf einen NFC-Sticker. Wer ihn mit dem Handy antippt, landet
        direkt bei „Kaffee eintragen“. Gut geeignet sind Sticker vom Typ NTAG213 oder NTAG215, auf Metall nur
        Anti-Metall-Sticker.
      </p>

      <div className="mt-4">
        <Button type="button" disabled={pending} onClick={create}>
          Neues Schild anlegen
        </Button>
      </div>

      {tags.length > 0 && (
        <ul className="mt-4 divide-y divide-holz-200">
          {tags.map((t) => (
            <li key={t.code} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-mono text-base font-semibold tracking-wider text-espresso">{t.code}</p>
                <p className="text-xs text-roest">{t.diy ? "Eigenes Schild" : "Aufsteller"}</p>
              </div>
              <p className="mt-0.5 break-all text-xs text-roest">{t.url}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {canWrite && (
                  <Button type="button" size="sm" disabled={writing !== null} onClick={() => write(t)}>
                    {writing === t.code ? "Sticker jetzt ans Handy halten" : "Auf Sticker schreiben"}
                  </Button>
                )}
                <Button type="button" size="sm" variant="secondary" onClick={() => copy(t.url)}>
                  Adresse kopieren
                </Button>
                <a
                  href={`/api/qr/n/${t.code}`}
                  target="_blank"
                  rel="noopener"
                  className={buttonClasses({ variant: "ghost", size: "sm" })}
                >
                  QR-Code
                </a>
                {confirming === t.code ? (
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => release(t.code)}>
                    {t.diy ? "Ja, entfernen" : "Ja, lösen"}
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(t.code)}>
                    {t.diy ? "Entfernen" : "Lösen"}
                  </Button>
                )}
              </div>
              {confirming === t.code && (
                <p className="mt-1 text-xs text-roest">
                  {t.diy
                    ? "Der Sticker führt danach ins Leere. Du kannst ihn mit einem neuen Schild überschreiben."
                    : "Der Aufsteller ist danach wieder frei und lässt sich mit einer anderen Kasse verbinden."}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 rounded-2xl bg-crema p-4 text-sm text-roest">
        <p className="font-medium text-espresso">So kommt die Adresse auf den Sticker</p>
        <p className="mt-1">
          {canWrite
            ? "Hier im Browser: „Auf Sticker schreiben“ tippen und den Sticker an die Rückseite des Handys halten."
            : "Am iPhone mit der Kaffeekumpel-App (ab Version 1.1, Einstellungen) oder einer NFC-App wie „NFC Tools“: Schreiben, Datensatz hinzufügen, URL, Adresse einfügen. Auf Android geht es direkt hier in Chrome."}
        </p>
      </div>

      <p className="mt-4 text-sm text-roest">
        Lieber edel statt selbst geklebt?{" "}
        <Link href="/aufsteller" className="font-medium text-nuss underline-offset-4 hover:underline">
          Unser Aufsteller aus Holz
        </Link>
      </p>
    </section>
  );
}
