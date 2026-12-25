import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const CONTACT = "felix.ventures.contact@proton.me";

/** Fußbereich der öffentlichen Seiten. */
export function SiteFooter() {
  const link =
    "inline-flex min-h-[44px] items-center text-[0.9375rem] font-medium text-holz-200 underline-offset-4 transition-colors hover:text-papier hover:underline";
  return (
    <footer className="kk-espresso kk-on-dark mt-24 sm:mt-32">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-10 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-14 sm:px-8 md:flex-row md:items-end md:justify-between">
        <div className="max-w-sm">
          <Logo tone="hell" height={38} />
          <p className="mt-5 text-[0.9375rem] leading-relaxed text-holz-200">
            Die digitale Kaffeekasse für Büros und WGs. Ein Projekt von Felix Ventures.
          </p>
        </div>
        <nav aria-label="Fußnavigation">
          <ul className="grid grid-cols-2 gap-x-10 sm:flex sm:flex-wrap sm:gap-x-8">
            <li>
              <Link className={link} href="/empfehlungen">
                Empfehlungen
              </Link>
            </li>
            <li>
              <Link className={link} href="/aufsteller">
                Aufsteller
              </Link>
            </li>
            <li>
              <Link className={link} href="/unternehmen">
                Unternehmen
              </Link>
            </li>
            <li>
              <a className={link} href={`mailto:${CONTACT}`}>
                Kontakt
              </a>
            </li>
            <li>
              <Link className={link} href="/impressum">
                Impressum
              </Link>
            </li>
            <li>
              <Link className={link} href="/datenschutz">
                Datenschutz
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
