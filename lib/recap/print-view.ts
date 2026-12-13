/**
 * Macht aus dem Rückblick-HTML eine druckbare Seite für den Browser.
 *
 * Hintergrund: Die PDF-Erzeugung mit Chromium auf dem Server läuft auf Vercel
 * nicht verlässlich. Das HTML ist bereits vollständig eigenständig (alles
 * inline, feste A4-Seiten über @page). Der Browser kann es also selbst
 * drucken oder als PDF sichern; wir ergänzen nur eine Leiste mit Knopf, die
 * im Druck verschwindet.
 *
 * Die Leiste wird direkt hinter <body> eingefügt, nicht am Ende: Sonst wäre
 * die letzte .page nicht mehr :last-child und der Druck bekäme eine Leerseite.
 */

const PRINT_STYLE = `<style>
  .kk-print-bar {
    position: sticky; top: 0; z-index: 10;
    display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px 20px;
    padding: 14px 16px; background: #2A1A0F; color: #FFFCF7;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 16px;
  }
  .kk-print-bar button {
    min-height: 48px; padding: 0 22px; border: 0; border-radius: 12px;
    background: #FFFCF7; color: #2A1A0F; font: inherit; font-weight: 600; cursor: pointer;
  }
  .kk-print-bar button:focus-visible { outline: 3px solid #C9A27A; outline-offset: 2px; }
  @media screen {
    body { background: #EFE5D6; }
    .page { margin: 16px auto; box-shadow: 0 2px 12px rgba(42, 26, 15, 0.15); }
  }
  @media print {
    .kk-print-bar { display: none !important; }
  }
</style>`;

const PRINT_BAR = `<div class="kk-print-bar" role="region" aria-label="Drucken">
  <span>Über „Drucken“ kannst du den Rückblick auch als PDF sichern.</span>
  <button type="button" onclick="window.print()">Drucken oder als PDF sichern</button>
</div>`;

export function toPrintView(html: string): string {
  let out = html;
  out = out.includes("</head>") ? out.replace("</head>", `${PRINT_STYLE}\n</head>`) : PRINT_STYLE + out;
  const bodyOpen = /<body[^>]*>/.exec(out);
  if (bodyOpen) {
    const at = bodyOpen.index + bodyOpen[0].length;
    out = `${out.slice(0, at)}\n${PRINT_BAR}${out.slice(at)}`;
  } else {
    out = PRINT_BAR + out;
  }
  return out;
}
