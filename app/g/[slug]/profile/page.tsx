import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseService } from "@/lib/supabase/server";
import { readSessionCookie } from "@/lib/auth/session";
import { getSettlementSnapshot } from "@/lib/api/settlement";
import { loadGroup } from "@/lib/api/context";
import { ProfileForm } from "./profile-form";
import { LeaveGroup } from "./leave-group";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  const sb = supabaseService();
  const { data: me } = await sb
    .from("members")
    .select("*")
    .eq("id", session.member_id)
    .eq("active", true)
    .maybeSingle();
  // Kasse verlassen oder Mitglied gelöscht: zurück zum Beitritt statt Fehlerseite.
  if (!me) redirect(`/g/${slug}/join`);

  const [group, settlement] = await Promise.all([loadGroup(slug), getSettlementSnapshot(session)]);
  const myBalance = settlement.balances.find((b) => b.member_id === session.member_id)?.balance_cents ?? 0;
  const kasseHeld = settlement.kasse.holder_id === session.member_id ? settlement.kasse.cents : 0;

  return (
    <main className="min-h-screen px-6 py-8 max-w-md mx-auto">
      <Link
        href={`/g/${slug}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-roest hover:text-espresso underline-offset-4 hover:underline"
      >
        Zurück zur Kasse
      </Link>
      <h1 className="font-display text-3xl font-semibold leading-tight text-espresso mt-2 mb-1">
        Mein Bereich
      </h1>
      <p className="text-sm text-roest mb-6">
        Name, E-Mail und PayPal-Handle für die Abrechnung.
      </p>

      <ProfileForm
        slug={slug}
        initialName={me.name}
        initialEmail={me.email ?? ""}
        initialPaypal={me.paypal_handle ?? ""}
      />

      <LeaveGroup slug={slug} groupName={group.name} balanceCents={myBalance} kasseHeldCents={kasseHeld} currency={group.currency} />
    </main>
  );
}
