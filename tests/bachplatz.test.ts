/** D1081: Bachlauf am Unterstand. Wasser läuft bergab und bleibt im Bett, Plätze und Wege der Leute bleiben trocken, die Straße bleibt ganz. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
(globalThis as { location?: unknown }).location = { search: '?weltlook=1&stueck=1' };
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { mitBachplatz, DURCHLASS, BACHLINIE } = await import('../src/world/bachplatz.js');
const { bewuchs, FREI, kniesteine, saumsteine, stufenbloecke, vonDerStrasse, ZAUN } = await import('../src/world/bachplatzbau.js');
const { STEG } = await import('../src/world/bachsteg.js');

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const roh = baueHoehenfeld(welt), feld = mitBachplatz(roh, hoeheAufFlaeche), platz = feld.bachplatz;
const h = (x: number, z: number) => hoeheAufFlaeche(feld, x, z), vorher = (x: number, z: number) => hoeheAufFlaeche(roh, x, z);

test('Das Wasser läuft bergab, steht unter der Grasnarbe und hat ein Bett', () => {
  let tief = 0;
  platz.achse.forEach((p, i) => {
    if (i) assert.ok(p.y <= platz.achse[i - 1].y + 1e-9, `Gegensteigung bei x ${p.x.toFixed(1)}`);
    if (p.x < -110 || p.x > DURCHLASS.ein) return;
    assert.ok(p.y < vorher(p.x, p.z) - .08, `Spiegel über dem Gelände bei x ${p.x.toFixed(1)}`);
    assert.ok(p.y - h(p.x, p.z) > .06, `kein Wasser bei x ${p.x.toFixed(1)}: ${(p.y - h(p.x, p.z)).toFixed(2)}`);
    tief = Math.max(tief, p.y - h(p.x, p.z));
  });
  assert.ok(tief > .35 && tief < .75, `tiefste Stelle ${tief.toFixed(2)} m`);
});

test('Plätze bleiben trocken und auf alter Höhe, das Schöpfbecken liegt in Reichweite', () => {
  for (const [x, z] of [[-62, 20.7], [-60.4, 21.5], [-61.5, 24.6], [-56, 20], [-57.8, 20.3], [-67.1, 26]]) {
    assert.equal(feld.wasserTiefe(x, z), 0, `${x}/${z}`);
    assert.ok(Math.abs(h(x, z) - vorher(x, z)) < .06, `${x}/${z}`);
  }
  const weit = Math.min(...platz.achse.map(p => Math.hypot(p.x + 60.4, p.z - 21.5) - p.halb));
  assert.ok(weit > .25 && weit < .8, `Wasser ${weit.toFixed(2)} m vor den Knien`);
});

test('Beide Enden des Stegs liegen auf dem Ufer, dazwischen fließt Wasser', () => {
  const an = (s: number): [number, number] => [STEG.x + STEG.dx * s, STEG.z + STEG.dz * s];
  for (const s of [-STEG.lang / 2, STEG.lang / 2]) assert.ok(Math.abs(h(...an(s)) - vorher(...an(s))) < .08, `Ende ${s}`);
  assert.ok(Array.from({ length: 21 }, (_, i) => feld.wasserTiefe(...an(i / 10 - 1))).some(t => t > .15));
});

test('Die Fahrbahn wird nicht unterspült, unter ihr steht kein Wasser', () => {
  for (let x = -69; x < -50; x += .25) for (let q = -1.8; q <= 1.8; q += .3) {
    const l = (x + 69.4) / .8797, px = -69.4 + .8797 * l - .4755 * q, pz = 14.6 + .4755 * l + .8797 * q;
    assert.ok(Math.abs(h(px, pz) - vorher(px, pz)) < .02, `${px.toFixed(1)}/${pz.toFixed(1)}`);
    assert.ok(feld.wasserTiefe(px, pz) < .02);
  }
});

test('Am Rand des Betts schließt der Boden ohne Stufe an', () => {
  for (const p of platz.achse) for (const seite of [-1, 1]) for (let q = p.halb; q < 2.8; q += .1) {
    const an = (w: number) => h(p.x + p.nx * w * seite, p.z + p.nz * w * seite);
    assert.ok(Math.abs(an(q) - an(q + .1)) < .32, `x ${p.x.toFixed(1)} q ${q.toFixed(1)}: ${Math.abs(an(q) - an(q + .1)).toFixed(2)}`);
  }
});

test('Jedes Bandstück der Karte bekommt sein Wasser genau einmal', () => {
  const [a, b, c] = BACHLINIE;
  let meter = 0;
  for (const [p, q] of [[a, b], [b, c]]) {
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4), an = (i: number) => [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n] as const;
    for (let i = 0; i < n; i++) for (const t of platz.folge(...an(i), ...an(i + 1)) ?? []) meter += t.laenge;
  }
  const bis = platz.achse.filter(p => p.x < DURCHLASS.ein + 1.1).at(-1)!.s;
  assert.ok(Math.abs(meter - bis) < 1.2, `${meter.toFixed(1)} von ${bis.toFixed(1)} m`);
  assert.equal(platz.folge(-300, 5, -296, 5), undefined);
});

test('Steine, Bewuchs und Zaun lassen Wege und Straße frei', () => {
  const knie = kniesteine(platz, h);
  assert.equal(knie.length, 4);
  for (const k of knie.slice(0, 3)) assert.ok(k.y - platz.profil(k.x, k.z)!.pegel > .04 && k.y - vorher(k.x, k.z) < .15);
  const pflanzen = bewuchs(platz, h);
  assert.ok(pflanzen.length > 60 && pflanzen.length < 500, `${pflanzen.length} Pflanzen`);
  for (const p of pflanzen) {
    assert.ok(feld.wasserTiefe(p.x, p.z) < .02 && Math.abs(vonDerStrasse(p.x, p.z)) > 2);
    for (const [x, z, r] of FREI) assert.ok(Math.hypot(p.x - x, p.z - z) > r);
  }
  for (const p of ZAUN.pfosten) assert.ok(vonDerStrasse(p.x, p.z) < -2.6 && FREI.every(([x, z, r]) => Math.hypot(p.x - x, p.z - z) > r));
  for (const s of [...stufenbloecke(platz, h), ...saumsteine(platz, h)]) assert.ok(s.breit > 0 && s.hoch > 0 && s.hoch < .7 && Number.isFinite(s.y));
});

test('D1082: Die Wasserkante endet im Ufer und steht nirgends frei über dem Boden', async () => {
  const { ladeSpielwelt } = await import('../tools/spielwelt.js');
  const { baueWasserKachel } = await import('../src/world/baender.js');
  const spiel = await ladeSpielwelt('fahlmoos', 'uferschluss=1'), satz = spiel.baender();
  let ecken = 0;
  for (const k of spiel.kacheln()) {
    const netz = baueWasserKachel(spiel.feld, satz, k, 0);
    if (!netz) continue;
    const p = netz.getAttribute('position'), uv = netz.getAttribute('uv'), lauf = netz.getAttribute('wasserlauf');
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getX(i)) > spiel.feld.breiteMeter / 2 || Math.abs(p.getZ(i)) > spiel.feld.tiefeMeter / 2) continue;
      if (Math.abs(Math.abs(uv.getX(i)) - 1) > .01 || lauf.getW(i) >= 0) continue;
      ecken++;
      assert.ok(p.getY(i) - hoeheAufFlaeche(spiel.feld, p.getX(i), p.getZ(i)) < .1, `${p.getX(i).toFixed(0)}/${p.getZ(i).toFixed(0)}`);
    }
  }
  assert.ok(ecken > 10000);
});

test('D1083: Neben dem Bett trägt auch das Bodennetz die Radspuren, der Weg taucht nicht unter', async () => {
  const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
  const { baueKachelGeometrie, baueKachelraster } = await import('../src/world/lod.js');
  const mitSpur = { ...feld, feldwegrelief: baueFeldwegrelief(welt, feld, new Set(), false) };
  let proben = 0;
  for (const k of baueKachelraster(mitSpur).filter(k => Math.hypot(k.mitte[0] + 59, k.mitte[1] - 28) < 50)) {
    const netz = baueKachelGeometrie(mitSpur, k, 0), p = netz.getAttribute('position'), n = netz.getAttribute('normal');
    for (let i = 0; i < p.count; i += 3) {
      if (n.getY(i) < .5) continue;
      const mitte = (a: 'getX' | 'getY' | 'getZ') => (p[a](i) + p[a](i + 1) + p[a](i + 2)) / 3, x = mitte('getX'), z = mitte('getZ');
      const grund = Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i)));
      // Nur der Weg am Unterstand; Bett und Schürze der Kachel messen andere Fälle.
      if (Math.hypot(x + 58, z - 28) > 7 || platz.profil(x, z) || grund < 1e-4) continue;
      const hoch = mitte('getY') - hoeheAufFlaeche(mitSpur, x, z);
      proben++;
      assert.ok(Math.abs(hoch) < .02, `${x.toFixed(2)}/${z.toFixed(2)}: ${(hoch * 100).toFixed(1)} cm`);
    }
  }
  assert.ok(proben > 300, `${proben} Proben`);
});
