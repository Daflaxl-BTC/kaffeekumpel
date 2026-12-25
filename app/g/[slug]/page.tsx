import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { after } from "next/server";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadGroupState, type GroupState } from "@/lib/api/groups";
import { getTagStatus } from "@/lib/api/tags";
import { parseTagCode } from "@/lib/tags";
import { PENDING_TAG_COOKIE } from "@/lib/tag-setup";
import { LiveGroupView } from "@/components/live-group-view";
import { GroupView } from "@/components/group-view";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ welcome?: string; tap?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join${sp.tap === "1" ? "?tap=1" : ""}`);

  const now = new Date();
  let state: GroupState;
  try {
    state = await loadGroupState(session, { now, schedule: (job) => after(job) });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    // Kasse verlassen: das alte Cookie gilt nicht mehr, also zum Beitritt.
    if (err instanceof ApiError && err.status === 401) redirect(`/g/${slug}/join`);
    throw err;
  }
  const { snapshot } = state;
  const isAdmin = snapshot.me.role === "admin";
  const serverNow = now.toISOString();

  // Wurde über /n/<code> ein freies Schild vorgemerkt? Dann hier zum Verbinden anbieten.
  const pendingCode = parseTagCode((await cookies()).get(PENDING_TAG_COOKIE)?.value ?? "");
  const pendingTag =
    pendingCode && (await getTagStatus(pendingCode)).status === "unclaimed" ? pendingCode : null;

  return (
    <LiveGroupView slug={slug} initialEvents={snapshot.events} groupId={state.group_id} officeMode={snapshot.group.office_mode}>
      <GroupView
        slug={slug}
        snapshot={snapshot}
        serverNow={serverNow}
        eventsTruncated={state.events_truncated}
        welcome={sp.welcome === "1"}
        tap={sp.tap === "1"}
        pendingTag={pendingTag}
      />
    </LiveGroupView>
  );
}
