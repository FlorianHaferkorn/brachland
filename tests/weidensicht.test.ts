import { test } from 'node:test';
import { deepStrictEqual, doesNotMatch, equal, match, notEqual, ok } from 'node:assert/strict';
import * as T from 'three';
import { baueWindMaterial } from '../src/world/windmaterial.js';
import { mitWeidensicht, WEIDENSICHT as w } from '../src/world/weidensicht.js';

const gl = {} as T.WebGLRenderer;
function quelle(m: T.Material, basis = T.ShaderLib.standard) {
  const sh = { vertexShader: basis.vertexShader, fragmentShader: basis.fragmentShader,
    uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh, gl);
  return sh;
}

function wehrfurt() {
  const figur = new T.Object3D();
  figur.position.set(1120.75, 41.30050702930432, 845.25);
  figur.updateMatrixWorld();
  const kamera = new T.PerspectiveCamera(55, 16 / 9, 0.2, 12000);
  kamera.position.set(1120.75, 44.68790639300103, 850.9454125084947);
  kamera.quaternion.set(-0.15931820661424587, 0, 0, 0.987227283375627);
  kamera.updateMatrixWorld();
  const { material, tiefe } = baueWindMaterial({ amplitude: 0, randFarbe: new T.Color(), randStaerke: 0.15,
    loecher: 0.42, loecherSkala: 9, durchlass: 0.55, himmel: true });
  ok(tiefe);
  const ziel: { current: T.Object3D | null } = { current: figur };
  return { material, tiefe, ziel, kamera, figur };
}

function binde() {
  const { material, ziel, kamera, figur } = wehrfurt();
  mitWeidensicht(material, kamera, ziel);
  const sh = quelle(material);
  const oben: T.Vector3 = sh.uniforms.uWeideOben.value, unten: T.Vector3 = sh.uniforms.uWeideUnten.value;
  const zeichne = (k: T.Camera) => material.onBeforeRender(gl, new T.Scene(), k, new T.BufferGeometry(), figur, new T.Group());
  zeichne(kamera);
  return { oben, unten, kamera, zeichne, ziel, figur };
}

test('Weidenkrone erweitert nur den Farbshader und verwendet die vorhandenen Blattlöcher', () => {
  const { material, tiefe, ziel, kamera } = wehrfurt();
  const vorher = quelle(material), alt = quelle(tiefe, T.ShaderLib.depth);
  const schluessel = material.customProgramCacheKey();
  mitWeidensicht(material, kamera, ziel);
  const neu = quelle(material);
  notEqual(material.customProgramCacheKey(), schluessel);
  equal(neu.vertexShader, vorher.vertexShader);
  match(neu.fragmentShader, /schwelle \*= 1\.0 - offen;\s*\}\s*if \(schwelle < 0\.875\)/);
  equal(neu.fragmentShader.match(/lochRauschen\(/g)?.length, vorher.fragmentShader.match(/lochRauschen\(/g)?.length);
  doesNotMatch(neu.fragmentShader, /gl_FragCoord.*offen|uZeit.*offen/);
  const schatten = quelle(tiefe, T.ShaderLib.depth);
  equal(schatten.fragmentShader, alt.fragmentShader);
  equal(schatten.vertexShader, alt.vertexShader);
  equal(schatten.uniforms.uWeideOben, undefined);
});

test('Nur die Spielkamera öffnet den Blick, auch bei gleicher Spiegelmatrix und nach Zielwechsel', () => {
  const { oben, unten, kamera, zeichne, ziel, figur } = binde();
  const alt = oben.clone();
  ok(oben.z > 5.9 && oben.z < 6 && unten.z > 6);
  zeichne(kamera.clone());
  equal(oben.z, 0);
  zeichne(kamera);
  deepStrictEqual(oben, alt);
  figur.position.x += 1;
  figur.updateMatrixWorld();
  zeichne(kamera);
  ok(Math.abs(oben.x * oben.z - 1) < 1e-8);
  figur.visible = false;
  zeichne(kamera);
  equal(oben.z, 0);
  ziel.current = null;
  zeichne(kamera);
  equal(oben.z, 0);
});

test('Aufgenommene Wehrfurt lässt die Mitte frei, erreicht weder Bildrand noch Blätter hinter der Figur', () => {
  const { oben, unten } = binde();
  const glatt = T.MathUtils.smoothstep;
  const f = 270 / Math.tan(55 * Math.PI / 360);
  // Die gemessene Blickachse hat weder seitlichen Versatz noch Rollwinkel.
  const offen = (x: number, y: number, z: number) => {
    const sx = (x - 480) / f, sy = (270 - y) / f;
    const t = T.MathUtils.clamp((sy - oben.y) / (unten.y - oben.y), 0, 1);
    const d = 1 / T.MathUtils.lerp(1 / oben.z, 1 / unten.z, t);
    const quer = Math.hypot(sx, sy - T.MathUtils.lerp(oben.y, unten.y, t)) * Math.max(w.mindesttiefe, d);
    return (1 - glatt(quer, w.innen, w.aussen)) * (1 - glatt(z * Math.hypot(1, sx, sy), w.nah, w.fern))
      * glatt(d - z, 0.06, 0.38);
  };
  equal(offen(480, 270, 1.1), 1);
  equal(offen(480, 350, 1.55), 1);
  equal(offen(580, 270, 1.1), 0);
  equal(offen(480, 450, 1.1), 0);
  equal(offen(480, 270, 3.2), 0);
  let wert = 1;
  for (let i = 1; i <= 350; i++) {
    const neu = offen(480, 270, i / 100);
    ok(neu <= wert && wert - neu < 0.012);
    wert = neu;
  }
  oben.z = unten.z = 1.3;
  equal(offen(480, 270, 1.32), 0);
  equal(offen(480, 270, 0.75), 1);
});

test('Die Auflichtung nutzt die vorhandene Lochprobe ohne zusätzlichen harten Schnitt', () => {
  const { material, kamera, ziel } = wehrfurt();
  const vorher = quelle(material).fragmentShader;
  mitWeidensicht(material, kamera, ziel);
  const neu = quelle(material).fragmentShader;
  match(neu, /float entfernung = length\(vViewPosition\);/);
  ok(neu.includes(`float amAuge = ${w.auflichtung} * (1.0 - smoothstep(${w.auge}, ${w.auslauf}, entfernung))`));
  ok(neu.includes(`float amKoerper = ${w.durchblick} * (1.0 - smoothstep(${w.rumpf}, ${w.schulter}, seitlich))`));
  ok(neu.includes(`smoothstep(${(w.bis-1).toFixed(1)}, ${w.bis.toFixed(1)}, entfernung)`));
  match(neu, /schwelle \*= 1\.0 - davor \* max\(amAuge, amKoerper\);\s*schwelle \*= 1\.0 - offen;/);
  equal(neu.match(/discard;/g)!.length, (vorher.match(/discard;/g)?.length ?? 0) + 1);
  match(neu, /if \(offen >= 1\.0\) discard;/);
});

test('Nur vor der Figur, weich am Auge und in der zweiten Blattlage eng begrenzt', () => {
  const glatt = T.MathUtils.smoothstep;
  // Rest der Lochschwelle zusätzlich zur schmalen Öffnung der D677-Spielkamera.
  function rest(meter: number, seitlich: number, vorsprung: number) {
    const auge = w.auflichtung * (1 - glatt(meter, w.auge, w.auslauf));
    const rumpf = w.durchblick * (1 - glatt(seitlich, w.rumpf, w.schulter))
      * (1 - glatt(meter, w.bis-1, w.bis));
    return 1 - glatt(vorsprung, .06, .38) * Math.max(auge, rumpf);
  }
  ok(rest(.31, 1.8, 4) > 0 && rest(.31, 1.8, 4) < .1);
  ok(rest(1.1, 1.8, 4) < .4);
  equal(rest(2.25, 1.8, 3), 1);
  ok(rest(3.9, .18, 2) > 0 && rest(3.9, .18, 2) < .2);
  equal(rest(3.9, .58, 2), 1);
  equal(rest(6, .18, 1), 1);
  equal(rest(1, .1, -.02), 1);
  for (const quer of [0, .35, .58, 2]) {
    let alt = rest(.2, quer, 5.8);
    for (let i = 21; i <= 620; i++) {
      const neu = rest(i/100, quer, 6-i/100);
      ok(neu >= alt && neu - alt < .017 && neu <= 1);
      alt = neu;
    }
  }
});

test('D1817: Ruten hängen in Büscheln bis kurz über die Unterkante, mit Lücken und als geschlossene Kette', async () => {
  const { weidenruten, WEIDENWUCHS: wuchs } = await import('../src/world/laubkarten.js');
  const { mulberry } = await import('../src/world/props.js');
  const zuf = mulberry(7);
  // Halbe Hohlkugel wie die Kronenhülle, 9 m breit und 6 m hoch.
  const punkte = Array.from({ length: 2400 }, () => {
    const a = zuf() * Math.PI * 2, h = zuf(), r = 4.5 * Math.sqrt(1 - h * h);
    return [r * Math.cos(a), 6 * h, r * Math.sin(a)] as const;
  });
  const glieder = weidenruten(punkte, zuf);
  ok(glieder.length > wuchs.ruten && glieder.length < 4500, String(glieder.length));
  const ketten = new Map<string, typeof glieder>();
  for (const g of glieder) { const k = [g.x, g.z, g.hoehe].join('|'); ketten.set(k, [...ketten.get(k) ?? [], g]); }
  for (const kette of ketten.values()) for (const g of kette) {
    ok(g.y - g.hoehe / 2 > -.1, 'Rute endet nicht unter der Krone');
    ok(g.haengt < g.hoehe * .6 || kette.some(h => Math.abs(h.haengt - g.haengt) > .1 && Math.abs(h.y - g.y) < g.hoehe * 1.01), 'Lücke in der Rute');
  }
  // Von vorn im 10-cm-Raster: Eine Karte deckt rund 40 % ihrer Fläche. Das Laub bleibt durchsichtig, der Baum aber nicht kahl.
  const deckung = (karten: readonly { x: number; y: number; hoehe: number }[]) => {
    const lagen = new Map<string, number>();
    for (const g of karten) for (let y = g.y - g.hoehe / 2; y < g.y + g.hoehe / 2; y += .1) for (let x = g.x - .08; x < g.x + .08; x += .1) { const k = Math.floor(x * 10) + ',' + Math.floor(y * 10); lagen.set(k, (lagen.get(k) ?? 0) + 1); }
    let summe = 0; for (const n of lagen.values()) summe += 1 - .6 ** n;
    return summe / (Math.PI * 45 * 60 / 2);
  };
  const neu = deckung(glieder), alt = deckung(Array.from({ length: 17_600 }, () => { const [x, y] = punkte[Math.floor(zuf() * punkte.length)]!; return { x: x + (zuf() - .5) * .35, y: y + (zuf() - .5) * .35, hoehe: .9 }; }));
  ok(neu > .5 && neu < .85, 'Deckung ' + neu.toFixed(2));
  ok(alt > .95, 'Gegenprobe, geschlossene Kuppel: ' + alt.toFixed(2));
  // Mit Astholz beginnt jede Rute am Ast, Triebe höchstens 35 cm darüber.
  const holz = Array.from({ length: 600 }, (_, i) => { const a = i % 24 / 24 * Math.PI * 2, h = .56 + .44 * (i / 600), r = 4.5 * Math.sqrt(1 - h * h); return [r * Math.cos(a), 6 * h, r * Math.sin(a)] as const; });
  for (const g of weidenruten(punkte, zuf, holz)) if (g.haengt < g.hoehe * .6) {
    const oben = g.y + g.haengt, ab = Math.min(...holz.map(h => Math.hypot(h[0] - g.x, h[1] - oben, h[2] - g.z)));
    ok(ab < .4, 'Rute ohne Ast, Abstand ' + ab.toFixed(2));
  }
  console.log('Deckung Ruten', neu.toFixed(2), 'Kuppel davor', alt.toFixed(2));
});

test('D1817: Die neuen Weiden gibt es nur mit wehrziel=1; ohne Schalter oder mit beiden =0 bleibt der alte Stand', async () => {
  const { execFileSync } = await import('node:child_process');
  // Die Schalter sind Konstanten beim Laden: je Adresse ein eigener Prozess.
  const stand = (suche: string) => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental${suche}'), configurable: true });
    const b = await import('./src/world/bauwerke.ts'), l = await import('./src/world/laubkarten.ts'), t = await import('./src/world/treibholz.ts');
    const feld = { hoehe: () => 42, breiteMeter: 4096, tiefeMeter: 4096, staubecken: { spiegel: 46.5, plan: { verhau: true } } };
    const nah = (x, z) => b.SZENEN_STAEMME.some(k => Math.hypot(k[0] - x, k[1] - z) < .5);
    process.stdout.write(JSON.stringify({ platz: !!b.WEIDENPLATZ, ruten: l.WEIDENRUTEN_AN, treibgut: t.weidentreibgut(feld).length > 0, holz: l.weidenholzteil('stauwehr', 'gruen'), alt: nah(1068.75, 861.38), neu: nah(1068.96, 855) }));
  `], { encoding: 'utf8' }).split('\n').at(-1)!);
  const davor = { platz: false, ruten: false, treibgut: false, holz: 'gruen', alt: true, neu: false }, danach = { platz: true, ruten: true, treibgut: true, holz: 'bauten', alt: false, neu: true };
  deepStrictEqual(stand(''), davor);
  deepStrictEqual(stand('&weltlook=1&flut=1'), davor);
  deepStrictEqual(stand('&weltlook=1&flut=1&wehrziel=1'), danach);
  deepStrictEqual(stand('&weltlook=1&flut=1&wehrziel=1&weidenplatz=0&weidenruten=0'), davor);
});

test('D1817: Der Bruchstamm liegt westlich an der versetzten Weide, kein treibender Stamm fährt durch sie, sonst bleibt alles Holz, wie es ist', async () => {
  const { execFileSync } = await import('node:child_process');
  // Echtes Gelände, je Adresse ein eigener Prozess; der Stammring kommt aus dem Bauwerk selbst.
  const stand = (zusatz: string) => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1${zusatz}'), configurable: true });
    const fs = await import('node:fs'), { entpackeWelt } = await import('./src/world/osm.ts'), { baueHoehenfeld } = await import('./src/world/lod.ts'), t = await import('./src/world/treibholz.ts'), { WELSFELD } = await import('./src/world/welslang.ts'), b = await import('./src/world/bauwerke.ts');
    const region = JSON.parse(fs.readFileSync('content/regions/oental.json', 'utf8')), feld = baueHoehenfeld(entpackeWelt(JSON.parse(fs.readFileSync('public/world/oental.json', 'utf8')).welt), undefined, undefined, region.nahhoehen);
    const holz = t.treibholz(feld, WELSFELD, true), w = b.WEIDENPLATZ;
    const bahnen = holz.filter(h => h.weg && (h.art === 'bruch' || h.art === 'moder')).map(h => ({ r: h.r, von: h.weg.von, nach: h.weg.nach, bahn: t.treibbahn(h.weg, (h.b[0] - h.a[0]) / 2, (h.b[2] - h.a[2]) / 2) }));
    let ring = null;
    if (w) {
      const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions'), { MeshoptDecoder } = await import('meshoptimizer'), { Matrix4, Vector3 } = await import('three');
      await MeshoptDecoder.ready;
      const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/bauten/stauwehr-bauten.glb'), bau = b.BAUWERKE.find(o => o.name === 'stauwehr');
      const node = doc.getRoot().listNodes().find(n => n.getName() === w.name + '_Holz'), m = new Matrix4().fromArray(node.getWorldMatrix()).premultiply(new Matrix4().makeTranslation(new Vector3(bau.ursprung.x, bau.h0, bau.ursprung.z)));
      const prim = node.getMesh().listPrimitives()[0], pos = prim.getAttribute('POSITION'), ix = prim.getIndices(), v = new Vector3(), p = [], hoehe = feld.staubecken.spiegel - .03;
      const ort = Array.from({ length: pos.getCount() }, (_, i) => { v.fromArray(pos.getElement(i, p)).applyMatrix4(m); const [x, z] = b.anWeidenplatz(v.x, v.z); return [x, v.y + w.hoch, z]; });
      const q = [];
      for (let i = 0; i < ix.getCount(); i += 3) for (const [k, l] of [[0, 1], [1, 2], [2, 0]]) { const a = ort[ix.getScalar(i + k)], c = ort[ix.getScalar(i + l)]; if ((a[1] - hoehe) * (c[1] - hoehe) >= 0) continue; const s = (hoehe - a[1]) / (c[1] - a[1]), x = a[0] + (c[0] - a[0]) * s, z = a[2] + (c[2] - a[2]) * s; if (Math.hypot(x - w.stamm.mitte[0], z - w.stamm.mitte[1]) < .45) q.push([x, z]); }
      const xs = q.map(e => e[0]), zs = q.map(e => e[1]);
      ring = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, r: (Math.max(...xs) - Math.min(...xs)) / 2 };
    }
    const kahl = l => JSON.stringify(l.map(h => [h.art, h.a, h.b, h.r, h.rolle, h.ruht, h.schwimmt]));
    process.stdout.write('\\n' + JSON.stringify({ stamm: w?.stamm ?? null, ring, holz: [kahl(t.treibholz(feld)), kahl(t.treibholz(feld, WELSFELD)), kahl(holz)], bahnen, fahrten: holz.map(h => (h.weg ? JSON.stringify([h.weg.nach, h.weg.dauer, h.weg.versatz]) : null)), liegend: holz.filter(h => !h.weg && h.schwimmt && (h.art === 'bruch' || h.art === 'moder')).map(h => [h.a, h.b, h.r]), gut: t.weidentreibgut(feld, holz).map(h => [h.a, h.b]), ohne: t.weidentreibgut(feld, []).length }));
  `], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').at(-1)!);
  const neu = stand(''), alt = stand('&weidenplatz=0');
  deepStrictEqual(neu.holz, alt.holz);
  const { mitte: [mx, mz], r } = neu.stamm;
  ok(Math.abs(neu.ring.x - mx) < .04 && Math.abs(neu.ring.z - mz) < .04 && Math.abs(neu.ring.r - r) < .04, 'Stamm am Wasser: ' + JSON.stringify(neu.ring));
  const strecke = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const lx = bx - ax, lz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz || 1))); return Math.hypot(ax + lx * t - x, az + lz * t - z); };
  const am = (neu.liegend as [number[], number[], number][]).map(([a, b, dick]) => ({ a, b, dick, luft: strecke(mx, mz, a[0]!, a[2]!, b[0]!, b[2]!) - dick - r })).reduce((a, b) => (a.luft < b.luft ? a : b));
  ok(am.luft >= 0 && am.luft <= .08, 'Luft am Bruchstamm ' + am.luft.toFixed(3));
  const achse = (z: number) => am.a[0]! + (am.b[0]! - am.a[0]!) * (z - am.a[2]!) / (am.b[2]! - am.a[2]!);
  ok(achse(mz) < mx - r, 'Der Stamm liegt westlich, wo die Strömung ihn hält');
  // Ein Stamm aus Westen findet keinen freien Weg und liegt angeschwemmt; alle anderen Fahrten behalten Ziel, Dauer und Versatz.
  const liegt = (alt.fahrten as (string | null)[]).flatMap((f, i) => (f && !neu.fahrten[i] ? [i] : []));
  // Stamm, Wurzelteller und Aeste teilen sich einen Weg.
  equal(new Set(liegt.map(i => alt.fahrten[i])).size, 1);
  deepStrictEqual(neu.fahrten.map((f: string | null, i: number) => (liegt.includes(i) ? alt.fahrten[i] : f)), alt.fahrten);
  const [ruhe] = (alt.bahnen as { nach: number[] }[]).filter(h => !(neu.bahnen as { nach: number[] }[]).some(n => n.nach[0] === h.nach[0] && n.nach[1] === h.nach[1]));
  ok(Math.hypot(ruhe!.nach[0]! - 1080.4, ruhe!.nach[1]! - 851.4) < .1);
  const stamm = (neu.liegend as [number[], number[], number][]).find(([a, b]) => Math.hypot((a[0]! + b[0]!) / 2 - ruhe!.nach[0]!, (a[2]! + b[2]!) / 2 - ruhe!.nach[1]!) < .01)!;
  ok(stamm, 'liegt an der Ruhelage');
  let geaendert = 0;
  for (const h of neu.bahnen as { r: number; von: number[]; nach: number[]; bahn: number[][] }[]) {
    const luft = Math.min(...h.bahn.map(([a, b, c, d]) => strecke(mx, mz, a!, b!, c!, d!))) - h.r - r;
    ok(luft >= .049, `treibend durch die Weide: ${luft.toFixed(2)}`);
    const vorher = (alt.bahnen as { nach: number[]; von: number[] }[]).find(x => x.nach[0] === h.nach[0] && x.nach[1] === h.nach[1])!;
    if (JSON.stringify(h.von) !== JSON.stringify(vorher.von)) geaendert++;
  }
  console.log('Luft am Bruchstamm', am.luft.toFixed(3), 'verlegte Wege', geaendert);
  equal(geaendert, 3);
  ok(neu.gut.length > 100 && neu.gut.length >= neu.ohne - 0, 'Treibgut');
  for (const [a, b] of neu.gut as [number[], number[]][]) for (const t of [0, .25, .5, .75, 1]) ok(strecke(a[0]! + (b[0]! - a[0]!) * t, a[2]! + (b[2]! - a[2]!) * t, am.a[0]!, am.a[2]!, am.b[0]!, am.b[2]!) >= am.dick, 'Zweig im Stamm');
});
