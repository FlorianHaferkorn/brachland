/**
 * D1806. Schlüsselt zwei Sammelposten aus `ladezeit.mjs` weiter auf: „React und Aufbau der Bauteile“ und „Übriges“.
 *   node tools/mess/ladeposten.mjs <laden-….cpuprofile> [Zahl der Zeilen]
 *   node tools/mess/ladeposten.mjs <laden-….cpuprofile> --zweig <Zeile im Bündel> [Tiefe] [ab ms]
 * Die erste Form nennt die ersten eigenen Aufrufe je Posten, die zweite den Aufrufbaum unter einer davon. Zeilen beziehen sich auf den
 * gemessenen Bau (`--minify false`). Liest nur, braucht weder Browser noch Grafikkarte.
 */
import { readFileSync } from 'node:fs';

const [datei, art, ...rest] = process.argv.slice(2), profil = JSON.parse(readFileSync(datei, 'utf8'));
const knoten = new Map(profil.nodes.map(x => [x.id, x])), eigen = new Map();
for (const x of profil.nodes) for (const k of x.children ?? []) knoten.get(k).vater = x;
profil.samples.forEach((id, i) => eigen.set(id, (eigen.get(id) ?? 0) + (profil.timeDeltas[i + 1] ?? 0) / 1000));
const name = x => `${x.callFrame.functionName || '?'}:${x.callFrame.url.split('/').pop().replace(/-[\w-]{8}\.js$/, '')}:${x.callFrame.lineNumber + 1}`;
const lege = (m, k, ms) => m.set(k, (m.get(k) ?? 0) + ms), zeige = (m, n) => { for (const [k, ms] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${ms.toFixed(0).padStart(7)} ms  ${k}`); };

if (art === '--zweig') {
  const zeile = Number(rest[0]) - 1, tiefe = Number(rest[1] ?? 4), ab = Number(rest[2] ?? 40), hier = x => x.callFrame.lineNumber === zeile;
  const summe = x => x.summe ??= (eigen.get(x.id) ?? 0) + (x.children ?? []).reduce((s, k) => s + summe(knoten.get(k)), 0);
  const baum = (eltern, stufe) => {
    const je = new Map(); for (const e of eltern) for (const k of e.children ?? []) { const x = knoten.get(k); je.set(name(x), [...je.get(name(x)) ?? [], x]); }
    for (const [k, xs, ms] of [...je].map(([k, xs]) => [k, xs, xs.reduce((s, x) => s + summe(x), 0)]).filter(z => z[2] >= ab).sort((a, b) => b[2] - a[2])) { console.log(`${'  '.repeat(stufe)}${ms.toFixed(0)} ms ${k}`); if (stufe < tiefe) baum(xs, stufe + 1); }
  };
  baum(profil.nodes.filter(x => { if (!hier(x)) return false; for (let y = x.vater; y; y = y.vater) if (hier(y)) return false; return true; }), 0);
} else {
  const zeilen = Number(art ?? 20), schon = /^(onFirstUse|getProgram|WebGLProgram|initMaterial|uploadTexture|initTexture|WebGLRenderer\.render)$/;
  // Die Innereien von React stehen zwischen Auslöser und eigenem Bauteil und sagen nichts.
  const react = /^(performWorkUntilDeadline|render(With|Root)|performWork|performUnit|performSync|workLoop|beginWork|updateFunction|updateMemo|updateSimple|complete|commit|flush|recursively|react|mount|update(Ref|Effect)?$|processRoot|runWithFiber|use[A-Z]|.{1,3}\d?$)/;
  const posten = { 'React und Aufbau der Bauteile': [new Map(), new Map()], 'Übriges': [new Map(), new Map()] };
  for (const [id, ms] of eigen) {
    const weg = []; for (let y = knoten.get(id); y; y = y.vater) weg.unshift(y); const f = weg.map(x => x.callFrame.functionName);
    if (/^\((idle|program|garbage collector)\)$/.test(f.at(-1)) || f.some(x => schon.test(x))) continue;
    const [kopf, selbst] = posten[f.includes('performWorkUntilDeadline') ? 'React und Aufbau der Bauteile' : 'Übriges'], eigene = weg.slice(1).filter(x => !react.test(x.callFrame.functionName));
    lege(kopf, eigene.slice(0, 2).map(name).join(' > ') || 'React selbst', ms); lege(selbst, name(weg.at(-1)), ms);
  }
  for (const [k, [kopf, selbst]] of Object.entries(posten)) { console.log(`\n${k}: ${([...kopf.values()].reduce((s, x) => s + x, 0) / 1000).toFixed(1)} s\n erste eigene Aufrufe`); zeige(kopf, zeilen); console.log(' selbst gerechnet'); zeige(selbst, 12); }
}
