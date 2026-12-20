/** Texte der E-Mails. Bewusst schlicht: ein Code, ein Link, kein Tracking. */

import type { MailMessage } from "@/lib/mail/resend";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Betreffzeilen dürfen keine Zeilenumbrüche tragen. */
function oneLine(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").trim();
}

export interface AccessCodeMailInput {
  to: string;
  memberName: string;
  groupName: string;
  code: string;
  link: string;
  minutes: number;
}

export function accessCodeMail(input: AccessCodeMailInput): MailMessage {
  const group = oneLine(input.groupName);
  const name = oneLine(input.memberName);
  // Fester Betreff ohne Kassennamen: Der ist frei wählbar und darf keine Botschaft in unserem Namen tragen.
  const subject = `${input.code} ist dein Code für Kaffeekumpel`;
  const text = [
    `Hallo ${name},`,
    "",
    `dein Code für die Kasse "${group}" bei Kaffeekumpel:`,
    "",
    `    ${input.code}`,
    "",
    `Er gilt ${input.minutes} Minuten und nur einmal. Du kannst ihn eintippen oder diesen Link öffnen:`,
    input.link,
    "",
    "Du hast keinen Code angefordert? Dann musst du nichts tun. Ohne den Code kommt niemand in deine Kasse.",
    "",
    "Kaffeekumpel",
  ].join("\n");

  const html = `<!doctype html>
<html lang="de">
  <body style="margin:0;padding:24px;background:#f6efe4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#3b2616;">
    <div style="max-width:440px;margin:0 auto;background:#fffaf2;border-radius:20px;padding:28px;">
      <p style="margin:0 0 12px;font-size:16px;">Hallo ${escapeHtml(name)},</p>
      <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">dein Code für die Kasse <strong>${escapeHtml(group)}</strong> bei Kaffeekumpel:</p>
      <p style="margin:0 0 16px;font-size:34px;font-weight:700;letter-spacing:6px;text-align:center;background:#f1e4d0;border-radius:14px;padding:16px 8px;">${escapeHtml(input.code)}</p>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">Er gilt ${input.minutes} Minuten und nur einmal. Du kannst ihn eintippen oder direkt weitergehen:</p>
      <p style="margin:0 0 24px;text-align:center;"><a href="${escapeHtml(input.link)}" style="display:inline-block;background:#5b3a1e;color:#fffaf2;text-decoration:none;font-weight:600;font-size:16px;padding:14px 22px;border-radius:14px;">Zur Kasse</a></p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#7a5a3c;">Du hast keinen Code angefordert? Dann musst du nichts tun. Ohne den Code kommt niemand in deine Kasse.</p>
    </div>
  </body>
</html>`;

  return { to: input.to, subject, text, html };
}
