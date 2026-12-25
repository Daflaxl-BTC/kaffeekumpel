import Link from "next/link";
import { redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { loadMemberContext, toGroupBlock } from "@/lib/api/context";
import { supabaseService } from "@/lib/supabase/server";
import { GroupSettingsForm } from "@/components/group-settings-form";
import { MemberAccess } from "@/components/member-access";
import { OwnTags, type OwnTag } from "@/components/own-tags";
import { OfficeSettings } from "@/components/office-settings";
import { ExportCard } from "@/components/export-card";
import { listGroupTagsCore } from "@/lib/api/tags";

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

  // Nur für die Verwaltung: Wer hat eine E-Mail hinterlegt? Die Adresse selbst verlässt den Server nicht.
  let accessMembers: { id: string; name: string; has_email: boolean; is_admin: boolean }[] = [];
  if (isAdmin) {
    const { data } = await supabaseService()
      .from("members")
      .select("id, name, email, role")
      .eq("group_id", ctx.group.id)
      .eq("active", true)
      .order("name");
    accessMembers = ((data ?? []) as { id: string; name: string; email: string | null; role: string }[]).map((m) => ({
      id: m.id,
      name: m.name,
      has_email: Boolean(m.email && m.email.trim()),
      is_admin: m.role === "admin",
    }));
  }

  // Nur für die Verwaltung: Schilder der Kasse. Fehlt die Tabelle, bleibt die Liste leer.
  let ownTags: OwnTag[] = [];
  if (isAdmin) {
    try {
      ownTags = (await listGroupTagsCore(session)).map((t) => ({ code: t.code, url: t.url, diy: t.diy }));
    } catch {
      ownTags = [];
    }
  }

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
          <div className="space-y-6">
            <GroupSettingsForm group={group} />
            <OfficeSettings slug={slug} officeMode={group.office_mode} openJoin={group.open_join} />
            <MemberAccess
              slug={slug}
              openJoin={group.open_join}
              joinsOpen={group.joins_open}
              officeMode={group.office_mode}
              members={accessMembers}
              meId={ctx.me.id}
            />
            <OwnTags slug={slug} tags={ownTags} />
            <ExportCard slug={slug} />
          </div>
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
