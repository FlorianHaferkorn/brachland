/** D1028: Das gestaute Becken des Flussvaters. Ein ebener Spiegel, dichte Ufer, eine Rinne für den Wels, eine Kiesbank für die Figur, und der Bach läuft weiter. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&staubecken=1&tierfein=0'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche, baueKachelraster, KACHEL } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWasserKachel, senkePegel } = await import('../src/world/baender.js'), { wehrlager, wehrhoehe, bauchhoehe, TIEFGANG } = await import('../src/world/wehrlager.js');
const { uferholzLagen } = await import('../src/world/uferholz.js'), { wehrBaeume, propsWieSzene } = await import('../src/world/szenenprops.js'), { baueTerrain } = await import('../src/world/terrain.js');
const { baueRegentenkampf, simuliereRegent } = await import('../src/spiel/regentenkampf.js'), { blickAuf, imBogen } = await import('../src/kampf/echtzeit.js'), { ladeRegent } = await import('../tools/regentsim.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, OHNE = becken?.ohne, S = becken?.spiegel, plan = becken?.plan, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
/** Frei schwimmend braucht er 1,1 m, zum Abtauchen um einen halben Meter 1,7 m Wasser unter dem ganzen Rumpf. */
const TIEFE = 1.7;
/** Ort des Regenten, den die Szene aus der Karte ableitet (`main.tsx`). */
const REGENT = [1072.17, 870.52], satz = zerlegeBaender(welt, feld), F = [1040, 836, 1112, 890];
const lager = becken && wehrlager(boden, REGENT[0], REGENT[1], 6, becken.einlass), sn = Math.sin(lager?.drehung ?? 0), cs = Math.cos(lager?.drehung ?? 0), am = (x: number, z: number): [number, number] => [lager.x + x * cs + z * sn, lager.z - x * sn + z * cs];

test('Pegel: die Flutlinie der Region, beide Arme kommen ohne Stufe an, unterhalb gelten ihre eigenen Pegel', () => {
  assert(Math.abs(S - (region.flutlinie - welt.hoeheMin) * 1.15) < 1e-9 && Math.abs(S - 43.585) < 1e-3, `Spiegel ${S}`);
  for (const nord of [false, true]) {
    const xe = nord ? plan.zulauf.nord : plan.zulauf.sued, achse = (x: number) => { let z = 0, nah = 9; for (let q = F[1]; q < F[3]; q += .05) { const p = OHNE.wehrbett!.profil(x, q); if (p && p.nord === nord && Math.abs(p.u) < nah) { nah = Math.abs(p.u); z = q; } } return z; };
    let vor = NaN; for (let x = xe - 8; x <= xe + 2; x += .5) { const p = feld.wehrbett!.profil(x, achse(x))!; assert(p, `${x}: kein Wasser`); if (x > xe - 8) assert(p.pegel <= vor + .004 && vor - p.pegel < .08, `${nord ? 'Nord' : 'Süd'} ${x.toFixed(1)}: ${(p.pegel - vor).toFixed(3)} m auf einen halben Meter`); vor = p.pegel; } assert(Math.abs(vor - S) < 1e-6);
    for (let x = plan.damm.linie[0][0] + 8; x < 1150; x += 1) { const z = achse(x), a = feld.wehrbett!.profil(x, z)!, b = OHNE.wehrbett!.profil(x, z)!; assert.equal(a.pegel, b.pegel); assert.equal(feld.hoehe(x, z), OHNE.hoehe(x, z)); }
  }
});

test('Unberührt: Wege, Zähler, Regentenort und alles ausserhalb', () => {
  let wege = 0; for (const s of [...satz.wege.values()].flat()) for (let k = 0; k <= 8; k++) { const x = s.ax + (s.bx - s.ax) * k / 8, z = s.az + (s.bz - s.az) * k / 8; if (x < F[0] || x > F[2] || z < F[1] || z > F[3]) continue; wege++; assert(!becken.nimmt(x, z) && feld.wasserTiefe(x, z) === OHNE.wasserTiefe(x, z), `Weg bei ${x.toFixed(1)}/${z.toFixed(1)} liegt im Wasser`); assert.equal(feld.hoehe(x, z), OHNE.hoehe(x, z)); }
  assert(wege > 100, `nur ${wege} Wegproben`);
  let gleich = 0; for (let x = 1015; x <= 1170; x += .5) for (let z = 830; z <= 905; z += .5) { if (becken.umfasst(x, z, 0)) continue; gleich++; for (const k of ['hoehe', 'wasserTiefe', 'nass'] as const) assert.equal(feld[k](x, z), OHNE[k](x, z), `${k} ${x}/${z}`); } assert(gleich > 25000);
  for (const [x, z] of [[1049.7, 860.5]]) for (let a = 0; a < 8; a++) assert(!becken.umfasst(x + 1.5 * Math.cos(a * .785), z + 1.5 * Math.sin(a * .785), 0), 'Platz des Zählers');
  // Fundstück und Regent liegen am selben Punkt: lesbar aus 9 m, wählbar aus 18 m, von trockenem Boden aus.
  let nah = 9e9; for (let x = 1060; x < 1090; x += .5) for (let z = 862; z < 884; z += .5) if (!becken.riegel(x, z) && feld.wasserTiefe(x, z) === 0 && boden(x, z) > S + .1) nah = Math.min(nah, Math.hypot(x - REGENT[0], z - REGENT[1])); assert(nah < 8, `trockenes Ufer erst nach ${nah.toFixed(1)} m`);
  for (let k = 0; k <= 60; k++) { const x = 1076 + (REGENT[0] - 1076) * k / 60, z = 880 + (REGENT[1] - 880) * k / 60; assert(S - boden(x, z) < .31, `Zugang bei ${x.toFixed(1)}/${z.toFixed(1)}: ${(S - boden(x, z)).toFixed(2)} m tief`); }
});

test('Wasser: der Spiegel ist überall gleich hoch, auch nach der Heilung', () => {
  let ecken = 0; const netze = [];
  for (const k of baueKachelraster(feld)) if (Math.abs(k.mitte[0] - 1076) < 40 + KACHEL && Math.abs(k.mitte[1] - 863) < 30 + KACHEL) { const g = baueWasserKachel(feld, satz, k, 0); if (g) netze.push(g); }
  for (const senke of [0, .35]) for (const g of netze) {
    if (senke) senkePegel(g, { x: REGENT[0], z: REGENT[1], radius: 45, tiefe: senke, kern: 32 });
    const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) if (becken.innen(p.getX(i), p.getZ(i)) > .05) { ecken++; assert(Math.abs(p.getY(i) - S + senke) < 2e-3, `${p.getX(i).toFixed(1)}/${p.getZ(i).toFixed(1)}: ${(p.getY(i) - S).toFixed(3)} m neben dem Spiegel`); }
  }
  assert(ecken > 5000, `nur ${ecken} Ecken`);
});

test('Ufer: ringsum höher als der Spiegel, ausser an den Zuläufen und Scharten', () => {
  const U = plan.umriss;
  for (let i = 0; i < U.length; i++) { const [ax, az] = U[i], [bx, bz] = U[(i + 1) % U.length], n = Math.ceil(Math.hypot(bx - ax, bz - az) / .2);
    for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, r = becken.riegel(x, z), p = feld.wehrbett!.profil(x, z); if (r && r.ab > -.6 || p && p.gewicht > 0 && x < (p.nord ? plan.zulauf.nord : plan.zulauf.sued) + 1) continue; assert(boden(x, z) > S, `undicht bei ${x.toFixed(1)}/${z.toFixed(1)}: ${(boden(x, z) - S).toFixed(2)} m`); } }
  const L = plan.damm.linie; let frei = 0;
  for (let i = 1; i < L.length; i++) for (let k = 0; k <= 60; k++) { const x = L[i - 1][0] + (L[i][0] - L[i - 1][0]) * k / 60, z = L[i - 1][1] + (L[i][1] - L[i - 1][1]) * k / 60, r = becken.riegel(x, z)!; if (r.scharte > .05) { frei++; continue; } assert(boden(x, z) > S + .04, `Krone bei ${x.toFixed(1)}/${z.toFixed(1)} nur ${(boden(x, z) - S).toFixed(2)} m über dem Wasser`); }
  assert(frei > 2, 'Scharte fehlt');
});

test('Bach: läuft über den Riegel ab und führt unterhalb weiter Wasser', () => {
  for (const nord of [false, true]) {
    const lauf = [...satz.baeche.values()].flat().filter(s => s.ax > plan.damm.linie[0][0] - 6 && s.ax < plan.damm.linie[0][0] + 14 && feld.wehrbett!.profil(s.ax, s.az)?.nord === nord && s.az > F[1] && s.az < F[3]).sort((a, b) => a.ax - b.ax); assert(lauf.length > 3, `Arm ${nord ? 'Nord' : 'Süd'} fehlt`);
    let hoch = S + 1e-6; for (const s of lauf) { const p = feld.wehrbett!.profil(s.ax, s.az)!; assert(p.pegel <= hoch + 1e-6, `${s.ax.toFixed(1)}: Wasser steigt`); hoch = p.pegel; assert(feld.wasserTiefe(s.ax, s.az + p.mitte) > .12, `${nord ? 'Nord' : 'Süd'} ${s.ax.toFixed(1)}: ${feld.wasserTiefe(s.ax, s.az + p.mitte).toFixed(2)} m`); }
  }
});

test('Lager: in der Rinne, tief genug, Kopf zum Zulauf, höchstens wenige Meter vom Ort des Regenten', () => {
  assert(Math.hypot(lager.x - REGENT[0], lager.z - REGENT[1]) < 6);
  for (const z of [-4, -2, 0, 2, 4]) for (const x of [-.65, 0, .65]) assert(S - boden(...am(x, z)) > TIEFE, `${x}/${z}: nur ${(S - boden(...am(x, z))).toFixed(2)} m Wasser`);
  const kopf = am(0, -4), schwanz = am(0, 4), weit = (p: [number, number]) => Math.hypot(p[0] - becken.einlass[0], p[1] - becken.einlass[1]); assert(weit(kopf) < weit(schwanz));
  // Im Becken bestimmt der Spiegel die Höhe, im flachen Bach das Bett.
  assert(Math.abs(wehrhoehe(boden(lager.x, lager.z), S, TIEFGANG.fein) - S - TIEFGANG.fein.schwimmt) < 1e-9); assert(Math.abs(wehrhoehe(42.5, 43.5, TIEFGANG.fein) - 43.6) < 1e-9 && Math.abs(wehrhoehe(43, 43.5, TIEFGANG.fein) - 44.1) < 1e-9);
});

test('Kolk: ringsum fünf Meter mit mindestens 1,1 m Wasser, nah am Lager', () => {
  const [x0, z0] = plan.wende.ort; for (let r = 0; r <= 5; r += .25) for (let a = 0; a < 64; a++) { const x = x0 + r * Math.cos(a * Math.PI / 32), z = z0 + r * Math.sin(a * Math.PI / 32); assert(S - boden(x, z) >= 1.1, `${x.toFixed(1)}/${z.toFixed(1)}: ${(S - boden(x, z)).toFixed(2)} m`); }
  assert(Math.hypot(x0 - lager.x, z0 - lager.z) < 5.2, `${Math.hypot(x0 - lager.x, z0 - lager.z).toFixed(1)} m von der Körpermitte`);
});

test('Reichweiten: die Klinge trifft aus flachem Wasser, sein Wehrschlag erreicht die Kiesbank', () => {
  const klinge = Math.min(...JSON.parse(readFileSync('content/waffen/klinge.json', 'utf8')).leicht.map((s: { reichweite: number }) => s.reichweite)), kampf = JSON.parse(readFileSync('content/regentenkampf/flussvater.json', 'utf8')), wehrschlag = kampf.schlaege.find((s: { move: string }) => s.move === 'wehrschlag').reichweite;
  const seite = Math.sign(becken.lokal(...am(1, 0))[1] - becken.lokal(lager.x, lager.z)[1]);
  for (let z = -3.5; z <= 3.5; z += .5) { let frei = 0; for (let q = 1; q < 8; q += .1) { if (S - boden(...am(seite * q, z)) > .30) continue; if (q - kampf.koerper.radius <= klinge && Math.hypot(q, z) <= wehrschlag) frei += .1; } assert(frei > .7, `Station ${z}: nur ${frei.toFixed(1)} m Kiesbank in beiden Reichweiten`); }
});

test('Kampf: im tiefen Wasser treffen sich beide, auf dem Grund des Beckens träfe keiner', () => {
  const daten = JSON.parse(readFileSync('content/regentenkampf/flussvater.json', 'utf8')), bett = boden(lager.x, lager.z), y = bauchhoehe(bett, S - bett);
  assert(Math.abs(y - (S - 1)) < 1e-9 && bauchhoehe(43, .85) === 43 && Math.abs(bauchhoehe(42, 2, TIEFGANG.alt) - bauchhoehe(42, 2)) < 1e-9);
  const seite = Math.sign(becken.lokal(...am(1, 0))[1] - becken.lokal(lager.x, lager.z)[1]);
  for (const [hoch, trifft] of [[y, true], [bett, false]] as const) for (const q of [2.4, 3.5, 4.5]) {
    const [x, z] = am(seite * q, -.4), k = baueRegentenkampf(daten, ladeRegent('flussvater').regent, { x: lager.x, z: lager.z, achse: lager.drehung }, { x, z, blick: blickAuf(x, z, lager.x, lager.z) }, 1), g = k.welt.gegner[0], s = k.welt.spielerin;
    g.y = hoch; s.y = boden(x, z); g.blick = lager.drehung; assert(Math.abs(s.y - y) < 1.1, "deutlich unter seiner Körperhöhe von 1,8 m");
    if (q === 2.4) assert.equal(imBogen(s, g), trifft, `Klinge aus ${q} m, Bauch auf ${hoch.toFixed(2)}`);
    let schlaege = 0; for (let i = 0; i < 60 * 6; i++) schlaege += simuliereRegent(k.welt, k.lauf, 1 / 60).treffer.length; assert.equal(schlaege > 0, trifft, `Regent auf ${q} m, Bauch auf ${hoch.toFixed(2)}: ${schlaege} Treffer`);
  }
});

test('Kiesbank: watbar bis dicht an die Flanke', () => {
  const seite = Math.sign(becken.lokal(...am(1, 0))[1] - becken.lokal(lager.x, lager.z)[1]);
  for (const z of [-3, -1.5, 0, 1.5, 3]) {
    let ab = .65; while (ab < 6 && S - boden(...am(seite * ab, z)) > .30) ab += .05; assert(ab - .65 < 1.75, `Station ${z}: flaches Wasser erst ${(ab - .65).toFixed(2)} m neben dem Rumpf`);
    for (let q = ab + .05; q < ab + 4; q += .1) { const t = S - boden(...am(seite * q, z)); assert(t <= .305, `Station ${z}, ${q.toFixed(1)} m: ${t.toFixed(2)} m tief`); }
  }
});

test('Riegel aus Treibholz, kein Baum und kein Haus im Wasser', () => {
  const holz = uferholzLagen(feld, satz.baeche).filter(g => becken.riegel(g.fuss.x, g.fuss.z)); assert(holz.length >= 5, `${holz.length} Haufen`);
  for (const g of holz) for (const t of g.teile) { const e = t.matrix.elements; assert(e[13] < S + 1.6 && e[13] > boden(e[12], e[14]) - .5, `Stamm bei ${e[12].toFixed(1)}/${e[14].toFixed(1)} auf ${(e[13] - S).toFixed(2)} m`); }
  // Vorher standen hier Bäume im Boden, der jetzt unter Wasser liegt.
  const baeume = (l: { art: string; position: [number, number, number] }[]) => l.filter(p => (p.art === 'laubbaum' || p.art === 'nadelbaum') && becken.nimmt(p.position[0], p.position[2]));
  assert(baeume(wehrBaeume(feld)).length > 0, 'Der Fall kommt gar nicht vor'); assert.equal(baeume(propsWieSzene(welt, baueTerrain(welt), feld)).length, 0);
  for (const g of welt.gebaeude) for (const [x, z] of g.punkte.map(p => [((p[1] - welt.bbox[1]) / (welt.bbox[3] - welt.bbox[1]) - .5) * feld.breiteMeter, ((welt.bbox[2] - p[0]) / (welt.bbox[2] - welt.bbox[0]) - .5) * feld.tiefeMeter])) assert(!(becken.umfasst(x, z, 0) && becken.innen(x, z) > 0), 'Haus im Becken');
});

test('Lagersuche: findet eine Rinne fünf Meter neben dem Ort und wendet den Kopf zum Zulauf', () => {
  for (const grad of [0, 40, 110, 250]) {
    const w = grad * Math.PI / 180, ax = Math.sin(w), az = Math.cos(w);
    const grund = (x: number, z: number) => { const l = Math.max(0, Math.abs(x * ax + z * az) - 5), q = Math.max(0, Math.abs(x * az - z * ax) - .9); return 8 + Math.min(1.9, Math.hypot(l, q) * .9); };
    const l = wehrlager(grund, az * 5, -ax * 5, 6, [ax * 20, az * 20]); assert(Math.abs(l.x * az - l.z * ax) < .6, `${grad}°: ${Math.abs(l.x * az - l.z * ax).toFixed(2)} m neben der Rinne`);
    assert(-Math.sin(l.drehung) * ax - Math.cos(l.drehung) * az > .97, `${grad}°: Kopf zeigt nicht zum Zulauf`);
  }
});
