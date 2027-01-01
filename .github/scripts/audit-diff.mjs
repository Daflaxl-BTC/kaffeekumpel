// Vergleicht zwei `npm audit --json`-Ausgaben und schlägt fehl,
// wenn der PR neue Lücken der Stufe "high" oder "critical" einbringt.
// Aufruf: node audit-diff.mjs <basis.json> <pr.json>
import { readFileSync } from 'node:fs';

const SCHWERE = new Set(['high', 'critical']);

function lies(pfad) {
  try {
    return JSON.parse(readFileSync(pfad, 'utf8'));
  } catch {
    return { vulnerabilities: {} };
  }
}

// Schlüssel je Lücke: Paket plus Advisory-Quelle, damit neue Advisories erkannt werden
function schluessel(audit) {
  const ergebnis = new Map();
  for (const [paket, info] of Object.entries(audit.vulnerabilities ?? {})) {
    if (!SCHWERE.has(info.severity)) continue;
    for (const via of info.via ?? []) {
      if (typeof via === 'object' && SCHWERE.has(via.severity)) {
        ergebnis.set(`${paket}#${via.source ?? via.url ?? via.title}`, `${paket}: ${via.title} (${via.severity})`);
      }
    }
  }
  return ergebnis;
}

const [basisPfad, prPfad] = process.argv.slice(2);
const basis = schluessel(lies(basisPfad));
const pr = schluessel(lies(prPfad));
const neu = [...pr].filter(([k]) => !basis.has(k));

console.log(`Hohe/kritische Lücken auf main: ${basis.size}, im PR: ${pr.size}, neu: ${neu.length}`);
if (neu.length > 0) {
  for (const [, text] of neu) console.log(`::error::Neue Lücke: ${text}`);
  process.exit(1);
}
