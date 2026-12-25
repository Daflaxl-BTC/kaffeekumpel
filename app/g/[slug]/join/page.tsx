import { notFound } from "next/navigation";
import { supabaseService } from "@/lib/supabase/server";
import { joinsAreOpen } from "@/lib/api/groups";
import { JoinForm } from "./join-form";

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tap?: string; m?: string; code?: string }>;
}) {
  const { slug } = await params;
  // Vom Schild gekommen (/n/<code> → ?tap=1): nach dem Beitritt zurück zum großen Kaffee-Knopf.
  const query = await searchParams;
  const tap = query.tap === "1";
  // Link aus der E-Mail: Mitglied und Code vorausfüllen. Eingelöst wird erst auf Knopfdruck,
  // damit Vorschau-Abrufe von Mailprogrammen den Code nicht verbrauchen.
  const linkedMember = typeof query.m === "string" && /^[0-9a-f-]{36}$/i.test(query.m) ? query.m : undefined;
  const linkedCode = typeof query.code === "string" && /^\d{6}$/.test(query.code) ? query.code : undefined;
  const sb = supabaseService();

  const { data: group } = await sb
    .from("groups")
    // "*": joins_open gibt es erst nach 20261225180000_firmenpaket.sql.
    .select("*")
    .eq("slug", slug)
    .single();
  if (!group) notFound();

  const { data: members } = await sb
    .from("members")
    .select("id, name")
    .eq("group_id", group.id)
    .eq("active", true)
    .order("name");

  return (
    <main className="min-h-screen px-6 py-12 max-w-md mx-auto">
      <h1 className="font-display text-3xl font-semibold leading-tight text-espresso mb-1">
        Willkommen bei<br />
        <span className="text-roest">{group.name}</span>
      </h1>
      <p className="text-roest mb-6">
        Wer bist du? Das merken wir uns auf diesem Gerät. Ein Konto mit Passwort
        brauchst du nicht.
      </p>

      <JoinForm
        slug={slug}
        members={members ?? []}
        tap={tap}
        joinsOpen={joinsAreOpen(group as { joins_open?: unknown })}
        initialMemberId={linkedMember}
        initialCode={linkedMember ? linkedCode : undefined}
      />
    </main>
  );
}
