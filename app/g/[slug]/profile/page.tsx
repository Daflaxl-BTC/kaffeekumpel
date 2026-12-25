import { redirect } from "next/navigation";
import Link from "next/link";
import { readSessionCookie } from "@/lib/auth/session";
import { leaveBlockers, loadLeaveFacts } from "@/lib/api/leave";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, type MemberContext } from "@/lib/api/context";
import { ProfileForm } from "./profile-form";
import { LeaveGroup } from "./leave-group";
import { DevicesAndData } from "./devices-and-data";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  let ctx: MemberContext;
  try {
    ctx = await loadMemberContext(session);
  } catch (err) {
    // Kasse verlassen, entfernt oder Gerät abgemeldet: zurück zum Beitritt statt Fehlerseite.
    if (err instanceof ApiError && (err.status === 401 || err.status === 404)) redirect(`/g/${slug}/join`);
    throw err;
  }
  const { group, me } = ctx;
  const facts = await loadLeaveFacts(session);
  const blockers = leaveBlockers(facts);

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
        Name, E-Mail und PayPal.Me-Name für die Abrechnung.
      </p>

      <ProfileForm
        slug={slug}
        initialName={me.name}
        initialEmail={me.email ?? ""}
        initialPaypal={me.paypal_handle ?? ""}
      />

      <DevicesAndData slug={slug} />

      <LeaveGroup
        slug={slug}
        groupName={group.name}
        blockers={blockers}
        creditCents={facts.othersActive > 0 && facts.balanceCents > 0 ? facts.balanceCents : 0}
        currency={group.currency}
      />
    </main>
  );
}
