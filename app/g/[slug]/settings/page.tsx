import Link from "next/link";
import { redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { loadMemberContext, toGroupBlock } from "@/lib/api/context";
import { GroupSettingsForm } from "@/components/group-settings-form";

export const metadata = { title: "Einstellungen" };

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  let ctx;
  try {
    ctx = await loadMemberContext(session);
  } catch {
    redirect(`/g/${slug}/join`);
  }
  const group = toGroupBlock(ctx.group);
  const isAdmin = ctx.me.role === "admin";

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pb-24 pt-6 text-espresso">
      <Link
        href={`/g/${slug}`}
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-nuss underline-offset-4 hover:underline"
      >
        Zurück zur Kasse
      </Link>
      <h1 className="mt-1 font-display text-3xl font-semibold">Einstellungen</h1>
      <p className="mt-1 text-sm text-roest">{group.name}</p>

      <div className="mt-6">
        {isAdmin ? (
          <GroupSettingsForm group={group} />
        ) : (
          <p className="rounded-2xl bg-papier p-5 text-sm text-roest shadow-warm-sm">
            Die Einstellungen der Kasse können nur Admins ändern. Aktuell kostet eine Tasse{" "}
            {(group.coffee_price_cents / 100).toLocaleString("de-DE", { style: "currency", currency: group.currency })}
            {group.bounty_enabled ? ", die Putzbörse ist eingeschaltet." : ", die Putzbörse ist ausgeschaltet."}
          </p>
        )}
      </div>
    </main>
  );
}
