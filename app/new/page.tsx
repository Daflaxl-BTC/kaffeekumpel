import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { NewGroupForm } from "./new-group-form";

export const metadata: Metadata = {
  title: "Kaffeekasse anlegen",
  description: "Drei Angaben, dann steht eure digitale Kaffeekasse. Kostenlos und ohne Konto.",
  alternates: { canonical: "/new" },
};

export default function NewGroupPage() {
  return (
    <div className="mx-auto w-full max-w-[1080px] px-5 pb-20 pt-5 sm:px-8 sm:pt-7">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Kaffeekumpel, zur Startseite" className="-ml-1 inline-flex min-h-[44px] items-center rounded-xl px-1">
          <Logo height={30} decorative />
        </Link>
        <Link href="/login" className="kk-link inline-flex min-h-[44px] items-center text-[0.9375rem]">
          Ich habe schon eine Kasse
        </Link>
      </header>

      <main className="pt-8 sm:pt-12">
        <h1 className="kk-h2 text-espresso">Eure Kasse in drei Angaben</h1>
        <p className="kk-lead mt-3 max-w-[36rem] text-roest">
          Name der Kasse, dein Name, Preis je Tasse. Danach bekommst du den QR-Code für die Maschine.
        </p>
        <div className="mt-8 sm:mt-10">
          <NewGroupForm />
        </div>
      </main>
    </div>
  );
}
