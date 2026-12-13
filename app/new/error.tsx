"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NewGroupError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isKeyInvalid = error.message === "SUPABASE_KEY_INVALID";

  return (
    <main className="mx-auto min-h-screen max-w-md px-6 py-12">
      <Link href="/" className="kk-link inline-flex min-h-[44px] items-center text-[0.9375rem]">
        Zur Startseite
      </Link>
      <div className="mt-4 rounded-4xl bg-papier p-7 shadow-warm">
        <h1 className="kk-h3 text-espresso">Das hat gerade nicht geklappt.</h1>
        {isKeyInvalid ? (
          <p className="mt-3 leading-relaxed text-roest">
            Die Datenbank ist im Moment nicht erreichbar. Versuch es in ein paar Minuten noch einmal.
          </p>
        ) : (
          <p className="mt-3 leading-relaxed text-roest">
            Wir konnten deine Kasse nicht anlegen. Versuch es noch einmal. Wenn es weiter hakt, schreib uns kurz.
          </p>
        )}
        {error.digest && <p className="mt-3 text-sm text-roest kk-tabular">Referenz: {error.digest}</p>}
        <Button onClick={reset} variant="accent" size="lg" className="mt-6 w-full">
          Noch einmal versuchen
        </Button>
      </div>
    </main>
  );
}
