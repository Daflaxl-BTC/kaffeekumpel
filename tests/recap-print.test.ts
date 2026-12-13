import { describe, it, expect } from "vitest";
import { toPrintView } from "../lib/recap/print-view";

const html = `<!doctype html>
<html lang="de">
<head><style>.page:last-child { page-break-after: auto; }</style>
</head>
<body>
  <div class="page">Seite 1</div>
  <div class="page">Seite 2</div>
</body>
</html>`;

describe("Rückblick als druckbare Seite", () => {
  it("fügt die Druckleiste direkt hinter <body> ein, damit die letzte Seite :last-child bleibt", () => {
    const out = toPrintView(html);
    const body = out.indexOf("<body>");
    const bar = out.indexOf('<div class="kk-print-bar"');
    const firstPage = out.indexOf('<div class="page">');
    expect(bar).toBeGreaterThan(body);
    expect(bar).toBeLessThan(firstPage);
    // nach der letzten Seite folgt nur noch </body>
    expect(out.slice(out.lastIndexOf("Seite 2")).replace(/\s/g, "")).toBe("Seite2</div></body></html>");
  });

  it("Leiste verschwindet im Druck und hat einen Knopf für window.print()", () => {
    const out = toPrintView(html);
    expect(out).toContain("@media print");
    expect(out).toContain(".kk-print-bar { display: none !important; }");
    expect(out).toContain('onclick="window.print()"');
    expect(out.indexOf("@media print")).toBeLessThan(out.indexOf("</head>"));
  });

  it("lässt den eigentlichen Inhalt unverändert und lädt nichts von außen nach", () => {
    const out = toPrintView(html);
    expect(out).toContain('<div class="page">Seite 1</div>');
    expect(out).not.toMatch(/https?:\/\//);
    expect(out).not.toContain("<script");
  });

  it("kommt auch mit HTML ohne head oder body klar", () => {
    const out = toPrintView("<p>nur Inhalt</p>");
    expect(out).toContain("kk-print-bar");
    expect(out).toContain("<p>nur Inhalt</p>");
  });
});
