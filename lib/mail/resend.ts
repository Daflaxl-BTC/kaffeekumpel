/**
 * E-Mail-Versand über Resend, direkt per fetch (keine zusätzliche Abhängigkeit).
 * Der Schlüssel bleibt serverseitig (RESEND_API_KEY), der Absender steht in MAIL_FROM.
 */

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type MailResult = { ok: true } | { ok: false; reason: "not_configured" | "rejected" | "network" };

export function mailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.MAIL_FROM?.trim());
}

export async function sendMail(
  message: MailMessage,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<MailResult> {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.MAIL_FROM?.trim();
  if (!key || !from) return { ok: false, reason: "not_configured" };

  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return { ok: true };
    // Nur Status und Fehlername protokollieren, nie Empfänger, Inhalt oder Schlüssel.
    let name = "unknown";
    try {
      const body = (await res.json()) as { name?: unknown };
      if (typeof body.name === "string") name = body.name;
    } catch {
      // Antwort ohne JSON: Status genügt.
    }
    console.error(`[mail] Resend lehnt ab: status=${res.status} name=${name}`);
    return { ok: false, reason: "rejected" };
  } catch (err) {
    console.error("[mail] Versand fehlgeschlagen:", err instanceof Error ? err.name : "unknown");
    return { ok: false, reason: "network" };
  }
}
