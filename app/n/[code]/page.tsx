import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { getTagStatus } from "@/lib/api/tags";
import { supabaseService } from "@/lib/supabase/server";
import { parseTagCode } from "@/lib/tags";
import { connectTagAction, startNewGroupAction, useExistingGroupAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Schild einrichten",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  forbidden: "Nur Admins der Kasse können ein Schild verbinden.",
  tag_already_claimed: "Dieses Schild gehört schon zu einer anderen Kasse.",
  tag_not_found: "Dieses Schild kennen wir nicht.",
  invalid_slug: "Das Kürzel hat sechs Zeichen aus Buchstaben und Ziffern.",
  feature_unavailable: "Schilder lassen sich gerade nicht verbinden. Bitte versuch es später noch einmal.",
  unauthenticated: "Bitte tritt der Kasse erst bei.",
  server_error: "Das hat gerade nicht geklappt. Bitte versuch es noch einmal.",
};

const primaryButton =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-nuss px-5 py-3 text-base font-semibold text-papier transition-colors hover:bg-roest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";
const secondaryButton =
  "inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-holz-400 bg-papier px-5 py-3 text-base font-semibold text-espresso transition-colors hover:bg-hafer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-md bg-crema px-6 py-12 text-espresso">
      <p className="font-display text-xl font-semibold text-nuss">Kaffeekumpel</p>
      {children}
    </main>
  );
}

function UnknownTag() {
  return (
    <Shell>
      <h1 className="mt-6 font-display text-3xl font-semibold leading-tight">Dieses Schild kennen wir nicht</h1>
      <p className="mt-3 text-roest">
        Der Code auf dem Schild passt zu keiner Kaffeekasse. Vielleicht ist der Aufkleber beschädigt oder der Link
        wurde unvollständig kopiert.
      </p>
      <Link href="/" className={`${primaryButton} mt-8`}>
        Zur Startseite
      </Link>
    </Shell>
  );
}

export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ fehler?: string }>;
}) {
  const { code: rawCode } = await params;
  const { fehler } = await searchParams;
  const code = parseTagCode(safeDecode(rawCode));
  if (!code) return <UnknownTag />;

  const status = await getTagStatus(code);
  if (status.status === "unknown") return <UnknownTag />;

  // Verbunden: direkt zur Kasse. Ohne Session leitet die Middleware auf die
  // Beitrittsseite um und behält ?tap=1, danach geht es zurück zur Kasse.
  if (status.status === "claimed") redirect(`/g/${status.slug}?tap=1`);

  const session = await readSessionCookie();
  let ownGroup: { name: string; slug: string; isAdmin: boolean } | null = null;
  if (session) {
    const sb = supabaseService();
    const [{ data: group }, { data: me }] = await Promise.all([
      sb.from("groups").select("name, slug").eq("id", session.group_id).maybeSingle(),
      sb.from("members").select("role").eq("id", session.member_id).eq("group_id", session.group_id).maybeSingle(),
    ]);
    if (group) {
      ownGroup = { name: group.name as string, slug: group.slug as string, isAdmin: me?.role === "admin" };
    }
  }
  const errorText = fehler ? (ERRORS[fehler] ?? ERRORS.server_error) : null;

  return (
    <Shell>
      <h1 className="mt-6 font-display text-3xl font-semibold leading-tight">Schild einrichten</h1>
      <p className="mt-3 text-roest">
        Dieses Schild ist noch frei. Verbinde es mit eurer Kaffeekasse, dann genügt künftig ein Tipp mit dem Handy,
        um einen Kaffee einzutragen.
      </p>
      <p className="mt-2 text-sm text-roest">
        Code auf dem Schild: <span className="font-mono tracking-widest text-espresso">{code}</span>
      </p>

      {errorText && (
        <p role="alert" className="mt-5 rounded-xl border border-kirsche bg-papier px-4 py-3 text-sm text-kirsche">
          {errorText}
        </p>
      )}

      {ownGroup && (
        <section className="mt-8 rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="connect-heading">
          <h2 id="connect-heading" className="font-display text-xl font-semibold">
            {ownGroup.name}
          </h2>
          {ownGroup.isAdmin ? (
            <form action={connectTagAction} className="mt-4">
              <input type="hidden" name="code" value={code} />
              <button type="submit" className={primaryButton}>
                Mit dieser Kasse verbinden
              </button>
            </form>
          ) : (
            <p className="mt-2 text-sm text-roest">
              Du bist in dieser Kasse angemeldet, aber kein Admin. Bitte gib das Schild einer Person mit Adminrechten,
              sie kann es verbinden.
            </p>
          )}
        </section>
      )}

      <section className="mt-8 rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="new-heading">
        <h2 id="new-heading" className="font-display text-xl font-semibold">
          {ownGroup ? "Andere Kasse" : "Noch keine Kasse?"}
        </h2>
        <p className="mt-2 text-sm text-roest">
          Leg in einer Minute eine neue Kasse an. Das Schild merken wir uns, du verbindest es danach mit einem Tipp.
        </p>
        <form action={startNewGroupAction} className="mt-4">
          <input type="hidden" name="code" value={code} />
          <button type="submit" className={ownGroup ? secondaryButton : primaryButton}>
            Neue Kasse anlegen
          </button>
        </form>
      </section>

      <section className="mt-6 rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="existing-heading">
        <h2 id="existing-heading" className="font-display text-xl font-semibold">
          Ich habe schon eine Kasse
        </h2>
        <form action={useExistingGroupAction} className="mt-3 space-y-3">
          <input type="hidden" name="code" value={code} />
          <label htmlFor="slug" className="block text-sm text-roest">
            Kürzel der Kasse (sechs Zeichen)
          </label>
          <input
            id="slug"
            name="slug"
            required
            maxLength={10}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="H3K7QP"
            className="w-full rounded-xl border border-holz-400 bg-papier px-4 py-3 text-center font-mono text-xl uppercase tracking-[0.3em] text-espresso focus:outline-none focus:ring-2 focus:ring-kupfer"
          />
          <button type="submit" className={secondaryButton}>
            Weiter zur Kasse
          </button>
          <p className="text-xs text-roest">Verbinden können nur Admins der Kasse.</p>
        </form>
      </section>
    </Shell>
  );
}

/** Kaputte Prozentzeichen in der Adresse führen zur Seite „unbekanntes Schild“ statt zu einem Fehler. */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
