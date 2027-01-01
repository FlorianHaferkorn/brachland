/** D1788: Umgebung des Wehrs mit `?flut=1&wehrziel=1`: Kiesbett, freier Blick, tiefe Schwellen, brechende Stämme; ohne den Schalter ändert sich nichts. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js'), { mitWehr } = await import('../src/world/staubecken.js');
const { feldsteine, kiesanteil, wassersteine, wehrbestand, wehrsteine } = await import('../src/world/wehrumgebung.js'), { propsWieSzene } = await import('../src/world/szenenprops.js'), { baueTerrain } = await import('../src/world/terrain.js'), { WELSFELD } = await import('../src/world/welslang.js'), { FELDSTROM } = await import('../src/world/flutpegel.js');
const { trittsteine } = await import('../src/world/lesesteine.js'), { trittflaeche } = await import('../src/world/trittflaeche.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt), roh = JSON.parse(readFileSync('content/staubecken.json', 'utf8'));
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, W = becken.plan.wehr!, Z = W.ziel!, P = Z.umgebung, X = becken.plan.damm.linie[0]![0], boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);

test('Schwellen der äusseren Felder liegen so tief, wie der See ausläuft; Mauer bleibt, die Mitte ist gleich tief', () => {
  const A = becken.plan.auslauf!; for (const s of Z.schwellen!) { assert(W.felder.includes(s.z)); assert(Math.abs(s.tiefe - A.tiefe - A.bachhoehe) < 1e-9, 'Sohle = Auslauf plus Bach'); for (const q of [-2, 0, 2]) assert(boden(X, s.z + q) < S - s.tiefe + .15 && boden(X, s.z + q) > S - s.tiefe - .3, `${s.z + q}: ${boden(X, s.z + q)}`); assert(boden(X, s.z + W.weite / 2 + W.pfeiler / 2) > S - .5, 'Pfeiler'); }
  assert(boden(X, WELSFELD) < S - 3, 'Der Durchlass der Mitte ist so tief wie in D1813'); const plan = { ...roh, ...roh.flut }; assert.equal(mitWehr(plan, true).damm.schwellen, undefined); assert.equal(mitWehr(plan, true, true).damm.schwellen!.length, 2);
});
test('Genau die benannten Bäume fallen weg, Blöcke und Holz kommen dazu, sonst rührt sich nichts', () => {
  const alle = propsWieSzene(welt, baueTerrain(welt), feld), neu = wehrbestand(P, alle, boden), alt = new Set(alle), geblieben = neu.filter(p => alt.has(p)), weg = alle.filter(p => !neu.includes(p));
  assert.deepEqual(geblieben, alle.filter(p => neu.includes(p)), 'Reihenfolge'); assert.equal(neu.length - geblieben.length, P.bloecke.length + P.holz.length);
  for (const p of weg) assert(P.lichten.some(([x, z]: readonly number[]) => Math.hypot(p.position[0] - x!, p.position[2] - z!) < 1) || kiesanteil(P, p.position[0], p.position[2]) > 0, `${p.art} ${p.position}`); for (const [x, z] of P.lichten) assert(weg.some(p => Math.hypot(p.position[0] - x, p.position[2] - z) < 1), `${x}/${z}`);
});
test('Kies endet vor Straße und Hütte, Steine liegen nur im Kies', () => {
  for (const [x, z] of [[1103, 869], [1091, 872], [1111, 852], [1114, 863], [1087, 845]]) assert.equal(kiesanteil(P, x!, z!), 0, `${x}/${z}`); assert(kiesanteil(P, 1096, 858) > .9);
  const st = wehrsteine(P, boden, feld.wasserTiefe); assert(st.length > 300); assert.deepEqual(st.length, wehrsteine(P, boden, feld.wasserTiefe).length);
  // Im Bach stehen sie auf dem Grund und schauen heraus; wo nach dem Bruch der Weg durch die Felder führt, steht kein grosser.
  const nass = wassersteine(P, boden, feld.wasserTiefe, X, W.felder); assert(nass.length > 120 && nass.length <= P.wassersteine.zahl);
  for (const s of nass) { const g = boden(s.x, s.z), spiegel = g + feld.wasserTiefe(s.x, s.z), oben = s.y + s.hoehe; assert(s.y <= g && oben > spiegel && oben < spiegel + P.wassersteine.ueber + .1, `${s.x}/${s.z}: ${oben - spiegel}`); assert(s.breite <= 1.25); if (s.breite > .75 && s.x < X + 5) assert(W.felder.every(m => Math.abs(s.z - m) > s.breite / 2 + .5)); }
});
test('Geröll bricht die Uferstufe in den Feldern: liegt auf, bleibt zwischen den Pfeilern und lässt den Weg durch die Mitte frei', () => {
  const st = feldsteine(P, boden, X, W.felder, W.weite); assert(st.length > 150 && st.length <= P.feldsteine.zahl * 3, `${st.length}`); const stufe = st.filter(s => Math.abs(boden(s.x + .3, s.z) - boden(s.x - .3, s.z)) > .4);
  assert(stufe.length > 25, `${stufe.length} auf der Stufe`); for (const s of st) { const g = boden(s.x, s.z), m = W.felder.reduce((a, b) => (Math.abs(b - s.z) < Math.abs(a - s.z) ? b : a)), q = Math.abs(s.z - m); assert(s.y < g && s.y + s.hoehe > g); assert(q + s.breite / 2 <= W.weite / 2 + 1e-9); assert(s.breite <= .34 || q >= .9 + s.breite / 2); }
});
test('Die Sohle steht auf den Steinen am Wehr, nicht darin, und keine Stufe ist höher als ein Schritt', () => {
  const netz = trittsteine(feld), lot = trittflaeche(feld), ab = lot.anmelden(netz, true), lagen = [...wehrsteine(P, boden, feld.wasserTiefe), ...feldsteine(P, boden, X, W.felder, W.weite)].filter(s => s.hoehe > .2); let hoch = 0;
  for (const s of lagen) { const h = lot.hoehe(s.x, s.z) - boden(s.x, s.z); assert(h < .45, `${h}`); if (h > .07) hoch++; }
  assert(hoch > lagen.length * .8, `${hoch} von ${lagen.length}`); ab(); assert(Math.abs(lot.hoehe(lagen[0]!.x, lagen[0]!.z) - boden(lagen[0]!.x, lagen[0]!.z)) < 1e-6);
});
test('Was in den äusseren Feldern klemmt, bricht mit ihnen; Verhau und Treibholz nicht', () => {
  const holz = treibholz(feld, WELSFELD, true), b = holz.filter(h => h.bricht); assert(b.length > 60); assert.equal(FELDSTROM.length, 3);
  for (const h of b) { assert(Math.abs((h.a[2] + h.b[2]) / 2 - W.felder[h.bricht!.feld]!) < W.weite / 2 + .3); assert(Math.min(h.a[0], h.b[0]) > X - .8, `${h.a}`); assert(W.felder[h.bricht!.feld] !== WELSFELD); }
  assert(holz.every(h => h.bricht || Math.max(h.a[0], h.b[0]) < X + 2)); assert(treibholz(feld, WELSFELD).every(h => !h.bricht), 'ohne Schalter');
});

test('Pfosten und hohes Gras stehen am Südufer, im Boden und nicht im Kampfplatz', async () => {
  const { ufergras } = await import('../src/world/wehrumgebung.js'), { treibholz, endhoehe } = await import('../src/world/treibholz.js'), { hoeheAufFlaeche } = await import('../src/world/lod.js');
  const holz = treibholz(feld, W.felder[1], true);
  for (const [x, z, hoch] of P.pfosten.stehend) {
    const g = hoeheAufFlaeche(feld, x, z), h = holz.find(h => h.art === 'moder' && Math.hypot((h.a[0] + h.b[0]) / 2 - x, (h.a[2] + h.b[2]) / 2 - z) < .3)!;
    assert.ok(h && h.b[1] > S + .25, `Pfosten bei ${x}/${z} ragt aus dem Wasser`); assert.ok(h.a[1] < g - .3 && hoch < 1.5);
    // Fällt der See um 2,9 m, bleibt er stehen.
    assert.ok(Math.abs(endhoehe(h.b[1], 2.9, hoeheAufFlaeche(feld, h.b[0], h.b[2]), h.ruht[1]) - h.b[1]) < .02);
  }
  assert.ok(ufergras(P, 1066, 880) > .9 && ufergras(P, 1072, 862) === 0 && ufergras(P, 1067, 852) === 0);
});

test('Der Schlammweg folgt der kartierten Strasse, bleibt frei von Gras und liegt über dem See', async () => {
  const { ufergras, schlammabstand } = await import('../src/world/wehrumgebung.js'), { zerlegeBaender } = await import('../src/world/baender.js');
  const strasse = [...zerlegeBaender(welt, feld).wege.values()].flat().filter(b => b.osmWeg === 188944020 && b.ax > 1049 && b.bx < 1074 && Math.hypot(b.ax - 1062, b.az - 887) < 16);
  assert.ok(strasse.length >= 5); for (const b of strasse) assert.ok(schlammabstand(P, (b.ax + b.bx) / 2, (b.az + b.bz) / 2) < .3, `${b.ax}/${b.az}`);
  for (const [x, z] of P.schlammweg.linie) { assert.equal(ufergras(P, x, z), 0); assert.ok(feld.wasserTiefe(x, z) < .25, `${x}/${z}`); }
});

test('Schrittklang am Wehr: Schlammweg gibt Schlamm statt Stein der kartierten Strasse, flaches Wasser Wasser', async () => {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js'), { Group } = await import('three');
  const figur = new Group(), folge: unknown[] = [], spuren = baueSpuren(welt, feld, feld, { current: figur }, false, { spiele: art => folge.push(art) });
  const hoere = (x: number, z: number) => { folge.length = 0; figur.position.set(x, feld.hoehe(x, z), z); spuren.fuer('spieler')!(x, z, 0, 1, 1); return folge[0]; };
  const L = P.schlammweg.linie;
  for (let i = 1; i < L.length; i++) assert.equal(hoere((L[i - 1]![0] + L[i]![0]) / 2, (L[i - 1]![1] + L[i]![1]) / 2), 'schlamm', `Abschnitt ${i}`);
  assert.equal(hoere(1040, 840), 'wasser');
  spuren.entsorge();
});
