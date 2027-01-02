/** D1852: Risse der Fahrbahndecke — lang, quer und als Netz nur am nachgebenden Unterbau; heile Flächen dazwischen; gleiche Karte für Belag und Gras. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?strassenrisse=1'), configurable: true });
const { ladeSpielwelt } = await import('../tools/spielwelt.js');
const welt = await ladeSpielwelt('oental', 'strassenrisse=1');
const { baueRisse, rissBei, rissKarte, streifenort, STREIFEN } = await import('../src/world/strassenrisse.js');
const risse = baueRisse();
assert.deepEqual(risse, baueRisse(), 'gleiche Saat, gleiche Risse');

const laenge = (p: readonly (readonly number[])[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const lange = risse.filter(r => !r.netz);
assert.ok(lange.filter(r => laenge(r.punkte) > 4).length >= 10, 'lange Risse an Naht, Radspur und Rand');
const breiten = risse.flatMap(r => r.punkte.map(p => 2 * p[2]));
assert.ok(Math.max(...breiten) > .02 && Math.max(...breiten) <= .0401 && Math.min(...breiten) < .0015, 'haarfein bis wenige Zentimeter');
for (const r of lange.filter(r => laenge(r.punkte) > 2)) {
  const h = r.punkte.map(p => p[2]), m = Math.max(...h);
  assert.ok(h[0] < .25 * m && h[h.length - 1] < .25 * m, 'jeder Riss läuft an beiden Enden aus');
}
for (const r of risse) for (const [s] of r.punkte) assert.ok(s > .1 && s < STREIFEN.lang - .1, 'Anfang und Ende bleiben rissfrei, sonst risse die Spiegelung ab');

// Heile Flächen: Felder von 1 m ohne jeden Riss. Die alten Vielecke ließen kein einziges zu.
const { daten, breite, hoehe } = rissKarte(), m = Math.round(1 / STREIFEN.schritt), rand = Math.round((hoehe - 5 / STREIFEN.schritt) / 2);
let heil = 0, felder = 0, offen = 0, punkte = 0;
for (let y = rand; y + m <= hoehe - rand; y += m) for (let x = 0; x + m <= breite; x += m) {
  let riss = 0; for (let j = y; j < y + m; j += 2) for (let i = x; i < x + m; i += 2) { const o = (j * breite + i) * 4, im = +(daten[o + 2] > 127); riss += im; offen += im; punkte++; }
  felder++; if (!riss) heil++;
}
assert.ok(heil / felder > .12 && heil / felder < .6, `heile Meterfelder ${(heil / felder).toFixed(2)}`);
assert.ok(offen / punkte > .003 && offen / punkte < .05, `Rissfläche ${(offen / punkte).toFixed(3)}`);
for (const s of [-70.3, 3.1, 32.7, 32.9, 65.4, 98.2, 131.2]) { const [a] = streifenort(s, 1); assert.ok(a >= 0 && a <= STREIFEN.lang); }
assert.deepEqual(streifenort(140, .7), streifenort(140 - 4 * STREIFEN.lang, .7));

// Haarrisse dürfen nicht perlen: Entlang der Mittellinie muss die gemittelte Karte überall den Riss treffen.
let daneben = 0, messpunkte = 0;
for (const r of risse.slice(0, 400)) for (let i = 1; i < r.punkte.length; i++) {
  const [s, v, h] = r.punkte[i]; if (h < .0015) continue;
  const fx = s / STREIFEN.schritt - .5, fy = (v + STREIFEN.breit / 2) / STREIFEN.schritt - .5, x = Math.floor(fx), y = Math.floor(fy); if (x < 0 || y < 0 || x + 1 >= breite || y + 1 >= hoehe) continue;
  const lies = (k: number) => { const w = (i: number, j: number) => daten[((y + j) * breite + x + i) * 4 + k], a = fx - x, b = fy - y; return (w(0, 0) * (1 - a) + w(1, 0) * a) * (1 - b) + (w(0, 1) * (1 - a) + w(1, 1) * a) * b; };
  messpunkte++; if (Math.hypot(lies(0) - 127.5, lies(1) - 127.5) / 127.5 * .048 > .0022) daneben++;
}
assert.ok(messpunkte > 3000 && daneben / messpunkte < .08, `${(100 * daneben / messpunkte).toFixed(1)} % der Haarrisse unterbrochen`);

// Graswurzeln und Belag benutzen dieselben Straßenkoordinaten: Station und Seite am gezeichneten Netz nachmessen.
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const { zerlegeBaender, baueWegKachel } = await import('../src/world/baender.js') as any;
const { baueKachelraster } = await import('../src/world/lod.js');
const wuchs = baueStrassenwuchsfeld(welt.welt, [], welt.bewohnt), satz = zerlegeBaender(welt.welt, welt.feld);
let geprueft = 0, weiteste = 0;
for (const k of baueKachelraster(welt.feld)) {
  if (Math.hypot(k.mitte[0] - 1350, k.mitte[1] - 418) > 160) continue;
  const netz = baueWegKachel(welt.feld, satz, k, 0, true, wuchs.aufgabeFuer) as THREE.BufferGeometry | null; if (!netz) continue;
  const { position: p, uv, bruchschicht } = netz.attributes;
  for (let i = 0; i < p.count; i += 3) {
    if (bruchschicht.getX(i) !== 0) continue;
    const mitte = (f: (j: number) => number) => (f(i) + f(i + 1) + f(i + 2)) / 3, x = mitte(j => p.getX(j)), z = mitte(j => p.getZ(j)), u = mitte(j => uv.getX(j)), s = mitte(j => uv.getY(j)), ort = wuchs.probe(x, z);
    if (!ort || ort.rand > -.2 || Math.abs(u) < .15 || ort.osmWeg !== 198749032) continue;
    geprueft++; weiteste = Math.max(weiteste, Math.abs(ort.station - s));
    assert.equal(ort.seite, Math.sign(u), 'gleiche Straßenseite im Belag und beim Gras');
    assert.ok(Math.abs(ort.seite! * (1 + ort.rand / ort.halbbreite) - u) < .09, 'gleiche Querlage');
  }
}
assert.ok(geprueft > 40, `nur ${geprueft} Dreiecke`); assert.ok(weiteste < .3, `Station weicht ${weiteste.toFixed(2)} m ab`);

// Gras steht nur, wo der Riss weit ist; ein Haarriss trägt keins.
const { rissgras, zumRiss } = await import('../src/world/strassenbrache.js');
let gras = 0; for (let s = 0; s < 30; s += .02) { const r = rissBei(s, .1, 2.5); if (r.weit === 0 && r.tiefe > 0) assert.ok(rissgras(0, s, s, .04, 2.5, 1) < 1); if (zumRiss({ station: s, halbbreite: 2.5, rand: -2.4, nx: 1, nz: 0, seite: 1 }, 0, s)) gras++; }
assert.ok(gras > 100, 'an der Baunaht finden Wurzeln offene Stellen');

const { baueWegMaterial } = await import('../src/world/bandmaterial.js');
const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as any, stoff = baueWegMaterial();
stoff.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
assert.ok(shader.fragmentShader.includes('rissprobe(bahn') && !shader.fragmentShader.includes('schollenfuge') && shader.uniforms.uStrassenrisse, 'die Vielecke sind ersetzt');
assert.match(stoff.customProgramCacheKey(), /-risse/);
// Die Decke der Hofzufahrt trägt dieselben Risse und hat zwischen ihnen heile Flächen.
const { risse: hofrisse, DECKE, bruchabstand, bordkante } = await import('../src/world/hofzufahrt.js');
const hof = hofrisse(); assert.ok(hof.length > 40 && hof.every(r => r.punkte.every(([u, v]) => u >= DECKE.u0 && u <= DECKE.u1 && bruchabstand(u, v) >= -.05 && v <= bordkante(u) + .1)), `Hofdecke: ${hof.length} Züge`);
console.log(`Hofdecke ${hof.length} Züge, Haarrisse unterbrochen ${(100 * daneben / messpunkte).toFixed(1)} % von ${messpunkte}`);
console.log(`Straßenrisse: ${risse.length} Züge, ${(100 * heil / felder).toFixed(0)} % heile Meterfelder, ${geprueft} Dreiecke verglichen, Station auf ${(100 * weiteste).toFixed(0)} cm`);
