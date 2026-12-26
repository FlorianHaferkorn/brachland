/** D1430: Torfstadel, Mulden, Pfützen, Laterne und Bodennebel. Eigener Prozess, die Adresse muss vor den Weltmodulen stehen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';

const w = await ladeSpielwelt('fahlmoos', 'torfstadel=1');
const T = await import('../src/world/torfstadel.js');
const { baueTorfboden, baueTorfstadel, horstgeometrie } = await import('../src/world/torfstadelbau.js');
const { nimmHausAuf } = await import('../src/world/hausaufnahme.js');
const { dachmoos, streueDachbewuchs } = await import('../src/world/dachbewuchs.js');
const { hoeheAufFlaeche } = await import('../src/world/lod.js');
const { imPolygon } = await import('../src/world/osm.js');
const { himmelslicht, laternenstaerke } = await import('../src/world/moorabend.js');
const { MOORNEBEL, sichtweite } = await import('../src/world/moornebel.js');

const feld = { ...w.feld, feinrelief: T.torfrelief(w.feld.feldwegrelief) }, hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const nr = w.welt.gebaeude.findIndex(g => imPolygon([T.STADEL.x, T.STADEL.z], g.punkte.map(p => w.nachWelt(p as [number, number]))));
const mass = nimmHausAuf(() => w.baueHaus(nr))!;

test('Torwand und Aufmaß decken sich', () => {
  const kante = mass.umriss.slice(0, -1).findIndex((p, i) => { const q = mass.umriss[i + 1]; return Math.hypot(q[0] - T.TORWAND.x, q[1] - T.TORWAND.z) < .03 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 5; });
  assert.ok(kante >= 0, 'die Torwand liegt nicht auf dem Umriss');
  const t = T.inTorwand(mass.tuer!.x, mass.tuer!.z); assert.ok(Math.abs(t[0] - T.TOR.s) < .06 && Math.abs(t[1]) < .06, 'das Tor sitzt neben der Tür des Generators');
  assert.ok(Math.abs(mass.boden - T.DIELE) < .02);
});

test('Wasser steht nur in Senken: waagerecht, flach, ohne Überlauf', () => {
  const p = T.fuellePfuetzen(hoehe); assert.ok(p.length >= 4, `nur ${p.length} Pfützen`);
  for (const q of p) {
    let nass = 0, tief = 0;
    for (let j = 0; j < q.n; j++) for (let i = 0; i < q.n; i++) {
      const d = q.tiefe[j * q.n + i]; if (d <= 0) continue; nass++; tief = Math.max(tief, d);
      assert.ok(i > 0 && j > 0 && i < q.n - 1 && j < q.n - 1, 'eine Pfütze läuft aus ihrem Ausschnitt');
for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = hoehe(q.x0 + (i + a) * q.schritt, q.z0 + (j + b) * q.schritt); assert.ok(q.tiefe[(j + b) * q.n + i + a] > 0 || h >= q.pegel - 1e-3, 'Wasser steht über tieferem Boden'); }
    }
    assert.ok(nass * q.schritt ** 2 > .08 && nass * q.schritt ** 2 < 8 && tief < .13, `Pfütze ${(nass * q.schritt ** 2).toFixed(2)} m², ${(tief * 100).toFixed(1)} cm`);
  }
});

test('das Gelände bleibt außerhalb der Mulden unverändert', () => {
  for (let x = -560; x < -516; x += 1.7) for (let z = 556; z < 598; z += 1.7) if (!T.MULDEN.some(m => Math.hypot(x - m.x, z - m.z) < 2 * m.lang + .8))
    assert.ok(Math.abs(hoeheAufFlaeche(feld, x, z) - hoeheAufFlaeche(w.feld, x, z)) < 1e-9);
  assert.ok(T.muldenversatz(T.MULDEN[0].x, T.MULDEN[0].z) < -.06);
});

test('Netze sind vollständig, endlich und bleiben im Rahmen', () => {
  const b = baueTorfstadel(mass, hoehe).netze, boden = baueTorfboden(hoehe, T.fuellePfuetzen(hoehe)); let dreiecke = 0;
  for (const [name, g] of [...Object.entries(b), ['boden', boden], ...(['pfeifengras', 'segge', 'wollgras', 'heide', 'duerr'] as const).map(a => [a, horstgeometrie(a, 1)] as const)] as [string, typeof boden][]) {
    for (const a of Object.values(g.attributes)) for (const v of a.array) assert.ok(Number.isFinite(v), name);
    const n = g.getAttribute('position').count; for (const a of Object.values(g.attributes)) assert.equal(a.count, n, name);
    dreiecke += (g.index?.count ?? n) / 3;
  }
  assert.ok(dreiecke < 75000, `${dreiecke} Dreiecke`);
  assert.ok(boden.getAttribute('normal').getY(boden.index!.array[0]) > .8, 'der Torfboden zeigt nach unten');
  assert.deepEqual([...baueTorfstadel(mass, hoehe).netze.holz.getAttribute('position').array.slice(0, 3000)], [...b.holz.getAttribute('position').array.slice(0, 3000)]);
});

test('Horste, Gehölz und Hindernisse halten Haus, Tor und Weg frei', () => {
  const h = T.moorhorste(hoehe); for (const art of ['pfeifengras', 'segge', 'wollgras', 'heide', 'duerr']) assert.ok(h.filter(q => q.art === art).length > 5, art);
  for (const q of [...h, ...T.GEHOELZ]) { const [s, t] = T.inTorwand(q.x, q.z); assert.ok(!(s > 0 && s < T.TORWAND.lang && t < 0 && t > -T.TORWAND.tief), 'eine Pflanze steht im Stadel'); }
  assert.ok(T.TORFKREISE.length > 0);
  for (const [x, z, r] of T.TORFKREISE) { const [s, t] = T.inTorwand(x, z); assert.ok(s + r < T.TOR.s - T.TOR.breite / 2 || t - r > .9 || s - r > T.TORWAND.lang, 'ein Torfstapel versperrt das Tor'); }
});

test('Laterne, Nebel und Abend folgen den genannten Größen', () => {
  assert.ok(Math.abs(laternenstaerke() / himmelslicht() - T.LATERNE.candela / T.LATERNE.himmelLux) < 1e-9);
  assert.ok(sichtweite() > 50 && sichtweite() < 1000, 'Nebel heißt unter einem Kilometer Sicht'); assert.ok(MOORNEBEL.hoehe < 2);
  assert.equal(T.abendstunde(.8), 1); assert.equal(T.abendstunde(.39), 0); assert.equal(T.abendstunde(.95), 0);
  assert.equal(T.laterneBrennt(.5), 0); assert.equal(T.nebelstunde(.5), 0); assert.equal(T.abendnaehe(0, 0), 0);
});

test('Dachbewuchs folgt der Moosrechnung der Dachfarbe', () => {
  const mitte = { feld: .5, traufe: 0, first: 0, norden: 0 };
  for (const feucht of [{ traufe: 1 }, { norden: 1 }, { kehle: 1 }, { baum: 1 }]) assert.ok(dachmoos({ ...mitte, ...feucht }) > dachmoos(mitte), JSON.stringify(feucht));
  assert.ok(dachmoos({ ...mitte, first: 1 }) < dachmoos(mitte)); assert.equal(dachmoos({ ...mitte, traufe: 1, norden: 1, glatt: 1 }), 0);
  const { dach } = baueTorfstadel(mass, hoehe), { polster, halme } = streueDachbewuchs(dach, 1434);
  assert.ok(polster.length > 300 && polster.length < 2600, `${polster.length} Polster`); assert.ok(halme.length > 10 && halme.length < 260, `${halme.length} Halmbüschel`);
  // Je m² mehr Polster, wo die Farbe mehr Moos zeigt.
  const dicht = (von: number, bis: number) => { const f = dach.filter(s => s.moos >= von && s.moos < bis).reduce((a, s) => a + Math.hypot(...s.quer) * Math.hypot(...s.hoch), 0); return polster.filter(p => p.moos >= von && p.moos < bis).length / f; };
  assert.ok(dicht(.7, 1.01) > 2 * dicht(.3, .5) && dicht(.3, .5) > dicht(0, .15));
  for (const p of [...polster, ...halme]) { const [s, t] = T.inTorwand(p.ort[0], p.ort[2]); assert.ok(p.ort[1] > T.DIELE + 1.9 && p.ort[1] < T.DIELE + 2.9 && s > -.7 && s < T.TORWAND.lang + .7 && t < .65 && t > -T.TORWAND.tief - .65, 'ein Polster liegt neben dem Dach'); }
  assert.deepEqual(streueDachbewuchs(dach, 1434).polster.slice(0, 40), polster.slice(0, 40));
});

test('Der Ankunftsweg enthüllt Laterne, Tor und Stapel erst an der Stadelecke; die Bank sieht den Weg nach Norden', () => {
  const L = T.TORWAND, ecken = [T.vorTor(0, 0), T.vorTor(L.lang, 0), T.vorTor(L.lang, -L.tief), T.vorTor(0, -L.tief)], seite = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const frei = (a: number[], b: number[]) => !ecken.some((p, i) => { const q = ecken[(i + 1) % 4]; return seite(a, b, p) * seite(a, b, q) < 0 && seite(p, q, a) * seite(p, q, b) < 0; });
  // Wirtschaftsweg von Osten (OSM), so beschreibt ihn `content/orte/torfstadel/ankunft.json`.
  const ziele = [T.vorTor(T.LATERNE.s, T.LATERNE.t), T.vorTor(T.TOR.s, .1), T.vorTor(.9, .8)];
  for (const p of [[-492, 589], [-501, 571], [-507, 565], [-515, 561], [-520, 563], [-526, 569], [-530, 572]]) for (const z of ziele) assert.ok(!frei(p, z), `von ${p} schon zu sehen`);
  for (const z of ziele) assert.ok(frei([-541, 583], z));
  const bank = T.vorGiebel(1.2, T.SITZBANK.t); for (const p of [[-532, 575], [-526, 569], [-540, 583]]) assert.ok(frei(bank, p));
  const [s, t] = T.inTorwand(...bank); assert.ok(s > L.lang && t < 0 && t > -L.tief, 'die Bank steht nicht am Giebel');
  for (const f of [T.FRISCHTORF]) assert.ok(f.s0 > T.TOR.s + T.TOR.breite / 2 + .3 && f.s1 < L.lang, 'frischer Torf versperrt das Tor');
});

test('Trittkachel: nahtlos, Abdrücke in Schuhgröße, Boden so rot wie am Foto', async () => {
  const { abdruck, KACHEL, SCHUH, SPANNE, trittkachel } = await import('../src/world/trittboden.js'), n = 256, a = trittkachel(n), h = (i: number, j: number) => (a[(j * n + i) * 4 + 2] / 255 - .5) * SPANNE;
  let innen = 0, kante = 0; for (let k = 0; k < n; k++) { innen += Math.abs(h(100, k) - h(99, k)) + Math.abs(h(k, 100) - h(k, 99)); kante += Math.abs(h(0, k) - h(n - 1, k)) + Math.abs(h(k, 0) - h(k, n - 1)); }
  assert.ok(kante < innen * 1.6, 'an der Kachelkante springt die Höhe'); assert.deepEqual(trittkachel(64), trittkachel(64));
  let lang = 0, breit = 0; for (let l = -.2; l < .2; l += .002) if (abdruck(l, .002) < -.3) lang += .002; for (let q = -.1; q < .1; q += .002) if (abdruck(.058, q) < -.3) breit += .002;
  assert.ok(Math.abs(lang - SCHUH.lang) < .03 && Math.abs(breit - SCHUH.ballen) < .02, `${lang.toFixed(3)} × ${breit.toFixed(3)} m`); assert.ok(KACHEL > 6 * SCHUH.lang);
  const { TORFFARBE } = await import('../src/world/torfstadelmaterial.js'); for (const c of [TORFFARBE.trocken, TORFFARBE.nass]) assert.ok(c[0] / c[1] > 1.15 && c[0] / c[1] < 1.7);
});

test('Radspuren liegen beiderseits der Wegachse, Wülste nur daneben', () => {
  for (const [x, z] of [[-541, 584], [-535.5, 578.5]]) {
    let spuren = 0, vorher = 0; for (let q = -1.6; q <= 1.6; q += .05) { const r = T.radspur(x + .7 * q, z + .7 * q)[2]; if (r > .5 && vorher <= .5) spuren++; vorher = r; const w = T.wulst(x + .7 * q, z + .7 * q); assert.ok(w >= 0 && w < .06); if (r > .9) assert.ok(w < .012, 'in der Spur liegt ein Wulst'); }
    assert.equal(spuren, 2);
  }
});

test('D1441: Am Stadel gibt es Pfeifengras über der Duckhöhe', () => {
  const spitzen = [31, 38].map(saat => {
    const g = horstgeometrie('pfeifengras', saat);
    g.computeBoundingBox();
    return g.boundingBox!.max.y;
  });
  assert.ok(T.moorhorste(hoehe).some((h, i) => h.art === 'pfeifengras' && spitzen[i % 2] * h.mass - .01 > BEWEGUNG.schleichen.hoehe));
});
