import { notFound } from "next/navigation";
import { supabaseService } from "@/lib/supabase/server";
import { JoinForm } from "./join-form";

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tap?: string }>;
}) {
  const { slug } = await params;
  // Vom Schild gekommen (/n/<code> → ?tap=1): nach dem Beitritt zurück zum großen Kaffee-Knopf.
  const tap = (await searchParams).tap === "1";
  const sb = supabaseService();

  const { data: group } = await sb
    .from("groups")
    .select("id, name")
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
        Wer bist du? Das merken wir uns auf diesem Gerät, du musst dich nicht
        registrieren.
      </p>

      <JoinForm slug={slug} members={members ?? []} tap={tap} />
    </main>
  );
}
