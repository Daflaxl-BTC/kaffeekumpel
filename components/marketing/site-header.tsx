import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";

/** Kopfzeile der öffentlichen Seiten. */
export function SiteHeader({ current }: { current?: "start" | "aufsteller" | "empfehlungen" | "unternehmen" | "neu" | "recht" }) {
  const link =
    "inline-flex min-h-[44px] items-center rounded-xl px-3 text-[0.9375rem] font-medium text-roest transition-colors hover:bg-hafer hover:text-espresso aria-[current=page]:text-espresso aria-[current=page]:font-semibold";
  return (
    <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between gap-4 px-5 pt-5 sm:px-8 sm:pt-7">
      <Link href="/" aria-label="Kaffeekumpel, zur Startseite" className="-ml-1 inline-flex min-h-[44px] items-center rounded-xl px-1">
        <Logo height={34} decorative className="hidden sm:block" />
        <Logo height={30} decorative className="sm:hidden" />
      </Link>
      <nav aria-label="Hauptnavigation" className="flex items-center gap-1">
        <Link href="/#so-gehts" className={`${link} hidden lg:inline-flex`}>
          So funktioniert&apos;s
        </Link>
        <Link href="/#putzboerse" className={`${link} hidden lg:inline-flex`}>
          Putzbörse
        </Link>
        <Link href="/aufsteller" aria-current={current === "aufsteller" ? "page" : undefined} className={`${link} hidden md:inline-flex`}>
          Aufsteller
        </Link>
        <Link href="/unternehmen" aria-current={current === "unternehmen" ? "page" : undefined} className={`${link} hidden md:inline-flex`}>
          Unternehmen
        </Link>
        <Link href="/empfehlungen" aria-current={current === "empfehlungen" ? "page" : undefined} className={`${link} hidden md:inline-flex`}>
          Empfehlungen
        </Link>
        <Link href="/login" className={buttonClasses({ variant: "secondary", size: "sm", className: "ml-2" })}>
          Zu meiner Kasse
        </Link>
      </nav>
    </header>
  );
}
