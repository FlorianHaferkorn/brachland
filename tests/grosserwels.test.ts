/** D1313 bis D1315, D1318, D1360, D1361: Der 15 m lange Flussvater im Staubecken (`?staubecken=1&tierfein=1`): Lage, Tiefe, Schwanz im Kolk, Reichweiten, Fairness, trübes Wasser, Deckel darunter, Fundstück am Ufer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&staubecken=1&tierfein=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche, baueKachelraster, KACHEL } = await import('../src/world/lod.js'), { zerlegeBaender, baueWasserKachel, baueBeckentiefe, baueBeckendeckel, DECKEL } = await import('../src/world/baender.js');
const { DECKEL_SINKT, DECKEL_AUGE } = await import('../src/world/bandmaterial.js');
const { wehrlager, wehrhoehe, bauchhoehe, TIEFGANG, WELSGROESSE } = await import('../src/world/wehrlager.js'), { baueRegentenkampf, grosseFassung, regentenbild, simuliereRegent } = await import('../src/spiel/regentenkampf.js'), { blickAuf, imBogen } = await import('../src/kampf/echtzeit.js');
const { ladeRegent, regentenkampf } = await import('../tools/regentsim.js'), { PROFILE } = await import('../tools/kampfbot.js'), { SCHWANZLAGE } = await import('../src/scenes/Flussvater.js'), { FUND_AB } = await import('../src/spiel/fundstelle.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, plan = becken.plan, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const REGENT = [1072.17, 870.52], M = WELSGROESSE, lager = wehrlager(boden, REGENT[0], REGENT[1], 6, becken.einlass, M), sn = Math.sin(lager.drehung), cs = Math.cos(lager.drehung);
/** Vom Raum des Tiers (Meter der Welt) in die Welt. */
const am = (x: number, z: number): [number, number] => [lager.x + x * cs + z * sn, lager.z - x * sn + z * cs], tiefe = (x: number, z: number) => S - boden(...am(x, z));
const klein = ladeRegent('flussvater'), gross = { ...klein, daten: grosseFassung(klein.daten) }, vor = klein.daten.gross!.vor, bank = Math.sign(becken.lokal(...am(1, 0))[1] - becken.lokal(lager.x, lager.z)[1]);

test('Lage: in der Rinne, Kopf zum Zulauf, der gerade Teil schwimmt frei', () => {
  assert(Math.hypot(lager.x - REGENT[0], lager.z - REGENT[1]) < 7); const weit = (p: number[]) => Math.hypot(p[0] - becken.einlass[0], p[1] - becken.einlass[1]); assert(weit(am(0, -5)) < weit(am(0, 5)));
  // Vom Maul bis zur Schwanzwurzel, halbe Breite des Rumpfs 1,24 m.
  for (let z = -6; z <= 2; z += 1) for (const x of [-1.2, 0, 1.2]) assert(tiefe(x, z) > TIEFGANG.gross.auflage - TIEFGANG.gross.schwimmt + .2, `${x}/${z}: nur ${tiefe(x, z).toFixed(2)} m Wasser`);
  const y = wehrhoehe(boden(lager.x, lager.z), S, TIEFGANG.gross); assert(Math.abs(y - S - TIEFGANG.gross.schwimmt) < 1e-9);
});

test('Schwanz: liegt im Bogen im Kolk, nicht auf dem Ufer, und kommt aus dem Wasser', () => {
  // Gelenke in Metern der Welt: Schwanzwurzel, zwei Glieder, Flosse (Generator, `NEU`).
  const Z = [-.40, .72, 1.92, 2.98, 3.7].map(z => z * 1.2 * M); let x = 0, z = Z[0], w = 0, hub = 0, y = -.35 * M; const hoehen: number[] = [];
  SCHWANZLAGE.forEach(([, bogen, h], i) => { w += bogen; hub += h; const l = Z[i + 1] - Z[i]; x += Math.sin(w) * Math.cos(hub) * l; z += Math.cos(w) * Math.cos(hub) * l; y += Math.sin(hub) * l; hoehen.push(y); assert(tiefe(x, z) > 1, `Glied ${i + 1} bei ${x.toFixed(1)}/${z.toFixed(1)}: ${tiefe(x, z).toFixed(2)} m`); });
  assert(x > 2.5, `Schwanz liegt nur ${x.toFixed(1)} m zur Seite`); assert(hoehen.at(-1)! > .1, `Flosse auf ${hoehen.at(-1)!.toFixed(2)} m`);
});

test('D1318 Takt: jede Dauer wächst mit der Wurzel seiner Länge, die Bewegung im Modell läuft im selben Mass langsamer, die kleine Fassung bleibt', () => {
  const andere = ladeRegent('brutmutter').daten; assert.equal(grosseFassung(andere), andere); const { takt } = klein.daten.gross!, nah = (a: number, b: number, was: string) => assert(Math.abs(a - b) < 1e-9, `${was}: ${a} statt ${b}`);
  assert(Math.abs(takt - Math.sqrt(M)) < .02, `Takt ${takt}, Froude verlangt ${Math.sqrt(M).toFixed(2)}`);
  gross.daten.schlaege.forEach((s, i) => { const a = klein.daten.schlaege[i]; for (const k of ['vorlauf', 'aktiv', 'erholung'] as const) nah(s[k], a[k] * takt, `${s.move} ${k}`); nah(s.nachdrehen * s.vorlauf, a.nachdrehen * a.vorlauf, `${s.move} dreht mit`);
    assert(s.schaden > a.schaden && s.reichweite > a.reichweite && s.reichweite <= a.reichweite * M); assert.deepEqual([s.move, s.phasen, s.halbwinkelGrad, s.haltungsschaden], [a.move, a.phasen, a.halbwinkelGrad, a.haltungsschaden]); });
  nah(gross.daten.betaeubt, klein.daten.betaeubt * takt, 'Betäubung'); nah(gross.daten.umschalten, klein.daten.umschalten * takt, 'Umschalten'); assert(gross.daten.koerper.radius > klein.daten.koerper.radius);
  // Eine Runde aus Ansage, Treffer, Ausklang und Pause dauert so lange wie vorher: Er schlägt gleich oft, nur schwerer.
  const runde = (d: typeof klein.daten) => { const s = d.schlaege.find(x => x.move === 'wehrschlag')!; return s.vorlauf + s.aktiv + s.erholung + d.pausen[0]; }; assert(Math.abs(runde(gross.daten) / runde(klein.daten) - 1) < .02, `${runde(gross.daten).toFixed(2)} s gegen ${runde(klein.daten).toFixed(2)} s`);
  // Die Darstellung liest die Zeit im Takt des Modells: Am Ende der Ansage steht die Bewegung genau dort, wo sie aufschlägt.
  const k = baueRegentenkampf(gross.daten, gross.regent, { x: 0, z: 0, achse: 0 }, { x: 5, z: 0, blick: 0 }, 1), g = k.welt.gegner[0]; let geprueft = 0;
  for (let i = 0; i < 60 * 12; i++) { const vorher = g.phase; simuliereRegent(k.welt, k.lauf, 1 / 60); if (vorher !== 'vorlauf' || g.phase !== 'aktiv') continue; const a = klein.daten.schlaege.find(s => s.move === k.lauf.laufend!.daten.move)!; geprueft++; assert(regentenbild(k.lauf, g, 0).zeit < a.aktiv, 'Bild läuft im falschen Takt'); }
  assert(geprueft > 1, 'kein Schlag geprüft');
});

test('D1318 Schwierigkeit: Der lange Takt gewinnt nicht mehr und nicht weniger Kämpfe als der alte, über alle Waffen, Könnensstufen und mit und ohne Flasche', () => {
  const alt = { ...klein, daten: grosseFassung({ ...klein.daten, gross: { ...klein.daten.gross!, takt: 1, schaden: 1, pausen: klein.daten.pausen } }) }, wasser = (_: number, z: number) => Math.abs(z) > 4, N = 40; let a = 0, n = 0, zahl = 0;
  for (const w of ['klinge', 'axt', 'speer'] as const) for (const p of PROFILE) for (const s of [0, 3]) for (let i = 1; i <= N; i++) { a += +regentenkampf('flussvater', w, p, i, s, alt, wasser).sieg; n += +regentenkampf('flussvater', w, p, i, s, gross, wasser).sieg; zahl++; }
  console.log(`Siege ${(a / zahl * 100).toFixed(1)} % im alten Takt, ${(n / zahl * 100).toFixed(1)} % im neuen, je ${zahl} Kämpfe`); assert(Math.abs(a - n) / zahl < .06, `${(a / zahl * 100).toFixed(1)} % gegen ${(n / zahl * 100).toFixed(1)} %`);
});

test('Reichweiten: watbar bis an die Flanke, die Klinge trifft, sein Wehrschlag erreicht die Bank', () => {
  const klinge = Math.min(...JSON.parse(readFileSync('content/waffen/klinge.json', 'utf8')).leicht.map((s: { reichweite: number }) => s.reichweite)), { koerper, schlaege } = gross.daten, wehrschlag = schlaege.find(s => s.move === 'wehrschlag')!.reichweite;
  for (let z = -vor - 3; z <= -vor + 3; z += .5) { let frei = 0; for (let q = koerper.radius + .35; q < 9; q += .1) { if (tiefe(bank * q, z) > .35) continue; if (q - koerper.radius <= klinge && Math.hypot(q, z + vor) <= wehrschlag) frei += .1; } assert(frei > .5, `Station ${z.toFixed(1)}: nur ${frei.toFixed(1)} m Kiesbank in beiden Reichweiten`); }
  const bett = boden(lager.x, lager.z), y = bauchhoehe(bett, S - bett, TIEFGANG.gross), mitte = am(0, -vor);
  for (const q of [5.0, 5.6, 6.2]) {
    const [x, z] = am(bank * q, -vor), k = baueRegentenkampf(gross.daten, gross.regent, { x: mitte[0], z: mitte[1], achse: lager.drehung }, { x, z, blick: blickAuf(x, z, mitte[0], mitte[1]) }, 1), g = k.welt.gegner[0], s = k.welt.spielerin;
    g.y = y; s.y = boden(x, z); g.blick = lager.drehung; assert(s.y - y < koerper.hoehe && s.y > y - .1, `Figur ${(s.y - y).toFixed(2)} m über seinem Bauch`);
    if (q === 5.0) assert(imBogen(s, g), 'Klinge verfehlt ihn von der Bankkante');
    let schlaege = 0; for (let i = 0; i < 60 * 6; i++) schlaege += simuliereRegent(k.welt, k.lauf, 1 / 60).treffer.length; assert(schlaege > 0, `Regent trifft auf ${q} m nicht`);
  }
});

test('Fairness: auch gross gewinnt, wer aufpasst; ohne Flasche bleibt er schwer', () => {
  const quote = (p: number, schluecke: number) => { const e = Array.from({ length: 30 }, (_, i) => regentenkampf('flussvater', 'klinge', PROFILE[p], i + 1, schluecke, gross)); assert(e.every(x => x.sieg || x.rest <= 0), 'Patt'); return e.filter(x => x.sieg).length / 30; };
  assert(quote(0, 3) >= .75); assert(quote(1, 3) >= .25); assert(quote(1, 0) < .6);
});

test('D1314 Wasser: im Becken trüb, an den Zuläufen und in den Armen klar, ohne Stufe dazwischen', () => {
  const satz = zerlegeBaender(welt, feld); let trueb = 0, klar = 0;
  for (const k of baueKachelraster(feld)) if (Math.abs(k.mitte[0] - 1076) < 40 + KACHEL && Math.abs(k.mitte[1] - 863) < 30 + KACHEL) { const g = baueWasserKachel(feld, satz, k, 0); if (!g) continue; const p = g.getAttribute('position'), w = g.getAttribute('wasserlauf');
    for (let i = 0; i < p.count; i++) { const art = w.getW(i), x = p.getX(i), z = p.getZ(i); if (art < -1.001) { assert(art >= -2 && becken.umfasst(x, z, .5), `trüb ausserhalb bei ${x.toFixed(1)}/${z.toFixed(1)}`); if (art < -1.95) trueb++; } else klar++; if (Math.hypot(x - becken.einlass[0], z - becken.einlass[1]) < .5) assert(art > -1.05); }
    for (let i = 0; i + 2 < p.count; i += 3) if (w.getW(i) < -1.001) assert(Math.max(w.getW(i), w.getW(i + 1), w.getW(i + 2)) - Math.min(w.getW(i), w.getW(i + 1), w.getW(i + 2)) < .25, 'Stufe in der Trübung'); }
  assert(trueb > 1500 && klar > 200, `${trueb} trübe, ${klar} klare Ecken`);
});

test('D1314 Bildtiefe: die Oberfläche deckt Rinne und Kolk, liegt auf dem Spiegel und schaut nach oben', () => {
  const p = baueBeckentiefe(feld)!.getAttribute('position'), da = new Set<string>(); assert(p.count > 3000 && p.count < 30000, `${p.count} Ecken`);
  for (let i = 0; i < p.count; i += 3) { assert(Math.abs(p.getY(i) - S) < 1e-3); const n = (p.getZ(i + 1) - p.getZ(i)) * (p.getX(i + 2) - p.getX(i)) - (p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)); assert(n > 0, 'Dreieck schaut nach unten');
    for (let k = 0; k < 3; k++) { const x = p.getX(i + k), z = p.getZ(i + k); da.add(`${Math.round(x)}:${Math.round(z)}`); assert(S - boden(x, z) > .03, `Tiefe über flachem Wasser bei ${x}/${z}`); } }
  for (let z = -5; z <= 5; z++) { const [x, w] = am(0, z); assert(da.has(`${Math.round(x)}:${Math.round(w)}`), `Loch über der Rinne bei ${z}`); }
});

test('D1360 Deckel: nur unter undurchsichtigem Wasser, unter der Rinne ohne Loch, tiefer als jedes Wellental', () => {
  const p = baueBeckendeckel(feld)!.getAttribute('position'), da = new Set<string>(); assert(p.count > 1500 && p.count < baueBeckentiefe(feld)!.getAttribute('position').count, `${p.count} Ecken`);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); da.add(`${Math.round(x)}:${Math.round(z)}`); assert(Math.abs(p.getY(i) - S) < 1e-3 && S - boden(x, z) > DECKEL.ab - .03, `nur ${(S - boden(x, z)).toFixed(2)} m Wasser bei ${x}/${z}`); assert(becken.umfasst(x, z, .5)); }
  for (let z = -5; z <= 5; z++) { const [x, w] = am(0, z); assert(da.has(`${Math.round(x)}:${Math.round(w)}`), `Loch unter der Rinne bei ${z}`); }
  // Deckkraft wie in `bandmaterial.ts`, an der klarsten Schliere (.78) und ohne Spiegelung.
  const rest = Math.exp(-(.90 + 8.5 * DECKEL.trueb * .78) * DECKEL.ab); assert(rest < .015, `${(rest * 100).toFixed(2)} % scheinen durch`);
  const quelle = readFileSync('src/world/bandmaterial.ts', 'utf8'); assert(/\.90\s*\+\s*8\.5\s*\*/.test(quelle), 'Trübungsformel geändert, Grenze des Deckels neu rechnen');
  // Tiefstes Tal der Bugwelle und des Schlags (`feldhoehe` in `welswasser.ts`): .040·1.7 + .020·1.7 + .07 je volle Kraft.
  assert(DECKEL_SINKT > (.040 + .020) * 1.7 * 1.16 + .07 * 1.16 + .1);
  // Steilster Strahl in der Bildecke bei 55° und 21:9: Vor der Nahebene darf nirgends offenes Wasser liegen, solange der Deckel gezeichnet wird.
  const nah = Number(/near: ([\d.]+), far: KAMERA_FERN/.exec(readFileSync('src/scenes/RegionsSzene.tsx', 'utf8'))![1]), hoch = Math.tan(27.5 * Math.PI / 180); assert(DECKEL_AUGE > nah * Math.hypot(1, hoch, hoch * 21 / 9));
});

test('D1315 Fundstück: steht trocken am Ufer, ist lesbar und liegt ausser Reichweite seines Arms', () => {
  const [x, z] = plan.fund, h = boden(x, z) - S; assert(h > .2 && h < .9 && feld.wasserTiefe(x, z) === 0, `${h.toFixed(2)} m über dem Wasser`);
  for (let k = 0; k <= 40; k++) { const t = k / 40, a = 1076 + (x - 1076) * t, b = 880 + (z - 880) * t; assert(S - boden(a, b) < .1, 'Weg zum Fundstück führt durchs Wasser'); }
  const mitte = am(0, -vor), wehrschlag = gross.daten.schlaege.find(s => s.move === 'wehrschlag')!.reichweite; assert(Math.hypot(x - mitte[0], z - mitte[1]) > wehrschlag + .5); assert(Math.hypot(x - REGENT[0], z - REGENT[1]) < FUND_AB, 'vom alten Ort aus nicht lesbar');
});

test('D1361, D1365 Vorgabe: der grosse Flussvater ist an, Schalter und Vorratsspeicher sagen dasselbe, die anderen Tiere bleiben hinter `?tierfein=1`', async () => {
  const { WELSVORGABE } = await import('../src/world/echt.js'), aus = /creatures\/\{([^}]*)\}\.glb/.exec(readFileSync('vite.config.ts', 'utf8'))![1].split(',');
  assert.equal(WELSVORGABE, true, 'Flo, 26.12.2026: Vorgabe');
  assert.equal(aus.includes('flussvater-fein'), !WELSVORGABE, 'Umdrehen heisst: Schalter in echt.ts und Ausnahme in vite.config.ts'); for (const t of ['spuerfuchs-marionette', 'k7-wolf-fein', 'myzelmolch-fein']) assert(aus.includes(t));
  assert.match(readFileSync('src/world/gelenktier.ts', 'utf8'), /TIERFEIN = typeof location !== 'undefined' && new URLSearchParams\(location\.search\)\.get\('tierfein'\) === '1'/);
});
