/** D1788: Hydraulik des Sturzbachs gegen die Vorgabe der Leitung (rund 50 m³/s je Feld, gut 7 m/s) und gegen Handrechnung. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { anfangsstand, FELDSTROM, zieheFlutpegel } from '../src/world/flutpegel.js';
import { lenkeSprint } from '../src/spieler/tempo.js'; import { driftSchritt } from '../src/spieler/wegphysik.js';
import { abtrieb, anteil, feldsturz, G, ohneSchub, soganteil, zieheWasser, STURZ, STURZLAGE, sturzdruck, sturzschub, sturzstand, taltiefe, zieheSturz, type Sturzplan } from '../src/world/wehrsturz.js';
const P: Sturzplan = STURZ, WEITE = 5.4, FALL = 46.5 - 3.35 - 42.45;

test('Volles Feld: Grenztiefe, Tempo und Wechselsprung stimmen mit der Handrechnung', () => {
  const f = feldsturz(50, WEITE, FALL); assert(Math.abs(f.grenz - 2.06) < .02, `${f.grenz}`); assert(f.fusstempo > 6.6 && f.fusstempo < 7.5, `${f.fusstempo}`);
  assert(Math.abs(f.fusstempo * f.fuss - f.q) < .01, 'Kontinuität'); assert(Math.abs(f.fusstempo ** 2 / 2 / G + f.fuss - (1.5 * f.grenz + FALL)) < .02, 'Energie');
  // Stützkraft vor und hinter dem Sprung ist gleich.
  const kraft = (h: number) => h * h / 2 + f.q * f.q / (G * h); assert(Math.abs(kraft(f.fuss) - kraft(f.sprung)) < .02, 'Impuls'); assert(f.froude > 1.5);
});
test('Weniger Wasser: flacher und langsamer, ohne Wasser nichts', () => {
  let alt = Infinity; for (const Q of [50, 30, 15, 6, 2.6]) { const f = feldsturz(Q, WEITE, FALL); assert(f.grenz < alt); alt = f.grenz; assert(f.sprung > f.fuss); }
  assert.equal(feldsturz(0, WEITE, FALL).fusstempo, 0); assert(taltiefe(P, 149) > 1.2 && taltiefe(P, 149) < 2.2, `${taltiefe(P, 149)}`); assert(taltiefe(P, 7.8) < .35);
});
test('Die Welle läuft erst mit dem Durchbruch los; beim Bach drückt niemanden etwas', () => {
  const s = sturzstand(); zieheSturz(s, P, [0, 0, 0], 1); assert.deepEqual(s.welle, [0, 0, 0]); for (let i = 0; i < 40; i++) zieheSturz(s, P, [0, 50, 0], .1);
  assert(s.welle[1] > 12 && s.welle[1] < 40, `${s.welle[1]}`); assert.equal(s.welle[0], 0); assert(sturzdruck(P, [0, 50, 0], s, 4, 1, 0, WEITE, 46.5, 42.4).tempo > 5); assert.equal(sturzdruck(P, [0, 50, 0], s, 90, 1, 0, WEITE, 46.5, 41).tempo, 0, 'Vor der Welle ist es trocken');
  for (let i = 0; i < 3; i++) zieheSturz(s, P, [2.6, 2.6, 2.6], .1); assert.equal(sturzdruck(P, [2.6, 2.6, 2.6], s, 4, 1, 0, WEITE, 46.5, 42.4).tempo, 0);
});
test('Stämme schiessen hinaus, treiben talab und verschwinden; keiner springt', () => {
  for (const los of [0, .5, 1]) for (const quer of [0, .5, 1]) {
    const h = { mitte: [1088, 45, 866] as const, los, quer }; let alt = abtrieb(STURZ, 0, h, 46.5); assert(alt.da && alt.weg === 0 && alt.sinkt === 0 && alt.dreh === 0 || los > 0 || quer !== .5);
    for (let t = .05; t < STURZ.fort; t += .05) { const f = abtrieb(STURZ, t, h, 46.5); assert(f.weg >= alt.weg && f.weg - alt.weg < .05 * 7.5, `${t}: ${f.weg - alt.weg}`); assert(Math.abs(f.sinkt - alt.sinkt) < .05 * 8, `${t} fällt ${f.sinkt - alt.sinkt}`); assert(Math.abs(f.dreh - alt.dreh) < .12); alt = f; }
    assert(!abtrieb(STURZ, STURZ.fort, h, 46.5).da);
  }
});
test('Der Strom schiebt nur im Wasser, talab und zum Ufer', () => {
  const L = STURZLAGE; assert.equal(sturzschub(1090, 859, 42.4), null); const stand = sturzstand(); for (let i = 0; i < 300; i++) zieheSturz(stand, P, [50, 50, 50], .1);
  Object.assign(L, { an: true, achse: 1087, spiegel: 46.5, weite: WEITE, felder: [866, 859, 852], strom: [50, 50, 50], stand });
  const s = sturzschub(1092, 859, 42.4)!; assert(s[0] > 3 && s[0] < 8, `${s}`); assert(sturzschub(1092, 851, 42.4)![1] < 0); assert(sturzschub(1092, 866, 42.4)![1] > 0);
  assert.equal(sturzschub(1088, 845, 46.7), null, 'auf dem Hüttenboden'); assert.equal(sturzschub(1080, 859, 42.6), null, 'im See'); assert.equal(sturzschub(1100, 868, 45.8), null, 'auf der Straße'); L.an = false;
});
test('Reissend, solange der Durchlass gesperrt ist (Tiefe mal Tempo ab 1 m²/s), danach bald nur noch Bach', () => {
  const a = JSON.parse(readFileSync('content/staubecken.json', 'utf8')).flut.auslauf, stand = anfangsstand(false), bruch = Math.max(...a.felder.map((f: { bruch: number; dauer: number }) => f.bruch + f.dauer)); let frei = 0;
  for (let t = .05; t < 300; t += .05) { zieheFlutpegel(stand, .05, true, a); if (t < bruch) continue; const q = FELDSTROM[1]! / WEITE, k = anteil(P, FELDSTROM[1]!);
    if (q >= 1) assert(k > .8, `bei ${t.toFixed(0)} s noch gesperrt, aber nur ${k.toFixed(2)}`); else { frei ||= t; if (t > frei + 30) assert(k < .05, `bei ${t.toFixed(0)} s frei, aber noch ${k.toFixed(2)}`); } }
  assert(frei > 150 && frei < 200, `frei nach ${frei}`);
});
test('Beim Ausklingen wird der Sturzbach nie schneller: Tal-Tempo und Schub fallen mit der Menge', t => {
  const L = STURZLAGE, merke = { ...L }; t.after(() => Object.assign(L, merke)); const stand = sturzstand(); stand.welle.fill(400); const alt = [Infinity, Infinity, Infinity];
  for (let summe = 150; summe >= -1e-9; summe -= .1) {
    const q = Math.max(0, summe) / 3, strom = [q, q, q];
    Object.assign(L, { an: true, achse: 1087, spiegel: 46.5, weite: WEITE, felder: [866, 859, 852], strom, stand });
    const jetzt = [sturzdruck(P, strom, stand, 24, 1, 0, WEITE, 46.5, 41.9).tempo, Math.hypot(...(sturzschub(1096.5, 859, 42) ?? [0, 0])), Math.hypot(...(sturzschub(1099, 859, 41.9) ?? [0, 0]))];
    jetzt.forEach((v, i) => { assert(v <= alt[i]! + 1e-6, `${['Tal', 'x 9,5', 'x 12'][i]} bei ${summe.toFixed(1)} m³/s: ${alt[i]!.toFixed(2)} -> ${v.toFixed(2)}`); alt[i] = v; });
  }
});
test('Ein Schub bleibt nicht im Nachlauf stecken: sonst käme er in jedem Bild noch einmal dazu', () => {
  assert.equal(ohneSchub(4, 0, 2), 4, 'ohne Schub wie bisher'); assert.equal(ohneSchub(-1.4, 0, 2), -1.4);
  assert.equal(ohneSchub(-1.9 + 1.25, 1.25, -1.9), -1.9 + 1.25 - 1.25, 'gegen die Strömung'); assert(Math.abs(ohneSchub(-.65, 1.25, -1.9) + 1.9) < 1e-9);
  assert(Math.abs(ohneSchub(4.9, 3, 1.9) - 1.9) < 1e-9, 'mit der Strömung'); assert.equal(ohneSchub(0, 2.9, 1.9), 0, 'an der Wand kein Rückwärtstempo'); assert.equal(ohneSchub(0, -2.9, -1.9), 0); assert.equal(ohneSchub(0, 2.9, 0), 0);
  // 60 Bilder: Der Nachlauf merkt sich nur das Eigene und wächst nicht.
  let lauf = 1.9; for (let i = 0; i < 60; i++) lauf = ohneSchub(lauf + 2.94, 2.94, lauf); assert(Math.abs(lauf - 1.9) < 1e-9, `${lauf}`);
});

/** 60 Bilder je Sekunde an der Sogkante: Eigenschwung, Watbremse, Wasser, Ort und Nachlauf wie in der Figur. `ufer` ist der Schub des Sturzbachs dort (null: trockener Kies). */
function kante(neu: boolean, richtung: number, start: number, ufer: number | null) {
  const dt = 1 / 60, ENDE = 14, SOG: [number, number] = [6.21, 0], schub: [number, number] | null = ufer === null ? null : [ufer, 0], lauf = { x: richtung * 1.9, z: 0 }, zug = { x: 0, z: 0 }, v: number[] = [];
  let x = start; zug.x = neu ? soganteil(x, ENDE) * 6.21 + (1 - soganteil(x, ENDE)) * (ufer ?? 0) : x <= ENDE ? 6.21 : 0;
  for (let i = 0; i < 600; i++) {
    lenkeSprint(lauf, richtung * 1.9, 0, dt, false); let dx = lauf.x * dt, mit = 0, eigen: number, geschoben: number;
    if (neu) { zieheWasser(zug, soganteil(x, ENDE), SOG, schub, dt, ufer === null); mit = zug.x * dt; eigen = dx / dt; geschoben = zug.x; }
    else if (x <= ENDE) { driftSchritt(zug, SOG, dt); mit = zug.x * dt; eigen = dx / dt; geschoben = zug.x; }
    else { zug.x = 0; eigen = dx / dt; geschoben = ufer ?? 0; dx += geschoben * dt; }
    x += dx + mit; v.push((dx + mit) / dt); lauf.x = ohneSchub((dx + mit) / dt, geschoben, eigen);
  }
  const sprung = Math.max(...v.slice(1).map((w, i) => Math.abs(w - v[i]!)));
  // Richtungswechsel mit 0,2 m/s Totband.
  let lage = 0, wechsel = 0; for (const w of v) { const s = w > .2 ? 1 : w < -.2 ? -1 : 0; if (s && lage && s !== lage) wechsel++; if (s) lage = s; }
  return { sprung, wechsel, x, zurueck: Math.max(...v), ruhe: Math.max(...v.slice(-120).map(Math.abs)) };
}
test('Eine Übergabe statt zwei Kanten: an der Sogkante kein Sprung, kein Zittern, beim Dagegenlaufen kein Hin und Her', () => {
  assert.equal(soganteil(12.4, 14), 1); assert.equal(soganteil(15.6, 14), 0); assert.equal(soganteil(14, 14), .5);
  for (const ufer of [2.98, 1.25, null]) for (const [richtung, start] of [[-1, 17], [1, 11], [0, 11]] as const) {
    const n = kante(true, richtung, start, ufer), was = `Ufer ${ufer}, Richtung ${richtung}: Sprung ${n.sprung.toFixed(2)}, Wechsel ${n.wechsel}, Ende ${n.x.toFixed(2)}`;
    assert(n.sprung <= .3, was); if (richtung >= 0) continue;
    // Auf trockenem Kies liegt ein Ruhepunkt: Der Schwung trägt einmal darüber, dann steht die Figur.
    if (ufer !== null) assert.equal(n.wechsel, 0, was); else assert(n.wechsel <= 1 && n.zurueck <= .3 && n.ruhe < .1, `${was}, zurück ${n.zurueck.toFixed(2)} m/s, am Ende ${n.ruhe.toFixed(2)}`);
  }
  const alt = kante(false, -1, 17, null); console.log('Gegenprobe alt', alt.sprung.toFixed(2), alt.wechsel); assert(alt.sprung > .3, 'die alte Kante springt');
});

test('D1788: Auf trockenem Kies steht man nach Reibung µ·g, nicht erst nach dem Wasserwiderstand', () => {
  for (const v0 of [3.2, 6.21]) {
    const zug = { x: v0, z: 0 }, dt = 1 / 60; let t = 0, weit = 0;
    while (zug.x && t < 5) { zieheWasser(zug, 0, [6.21, 0], null, dt, true); weit += zug.x * dt; t += dt; }
    const soll = v0 / (.5 * 9.81);
    console.log(`Aus ${v0} m/s an Land: ${t.toFixed(2)} s, ${weit.toFixed(2)} m`);
    assert(Math.abs(t - soll) < 2 * dt && Math.abs(weit - v0 * soll / 2) < .1); assert(t <= 1.5); assert.deepEqual(zug, { x: 0, z: 0 });
  }
  // Im Strom bleibt es beim Wasser, auch mit Stand.
  const a = { x: 0, z: 0 }, b = { x: 0, z: 0 }; zieheWasser(a, .5, [6.21, 0], null, 1 / 60, true); zieheWasser(b, .5, [6.21, 0], null, 1 / 60); assert.deepEqual(a, b);
});

test('D1788 P1: Kantenlicht nur mit wehrziel=1 und nur am Wehr, weich auslaufend, Maximum mit dem Ortslicht', async () => {
  const { wehrkantenlicht, KANTENORT: K } = await import('../src/world/wehrstimmung.js');
  // Diese Datei lädt ohne Schalter: Vorgabe null, auch an den zwei festen Kameras.
  const kameras: [number, number][] = [[1063.07, 863.5], [1104.59, 860.83]];
  for (const [x, z] of kameras) { assert.equal(wehrkantenlicht(x, z), 0); assert.equal(wehrkantenlicht(x, z, true), 1); }
  let davor = 1;
  for (let x = K.x1; x <= K.x1 + 20; x += .5) { const a = wehrkantenlicht(x, 860, true); assert(a <= davor && davor - a < .1, `${x}: ${a}`); davor = a; }
  assert.equal(davor, 0); assert.equal(wehrkantenlicht(0, 0, true), 0);
  assert.match(readFileSync('src/scenes/Kontur.tsx', 'utf8'), /uAOLicht\.value = Math\.max\(amOrt, wehrkantenlicht\(k\.position\.x, k\.position\.z\)\);/);
});
