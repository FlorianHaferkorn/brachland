/**
 * D1000 ff.: Myzelmolch, feine Fassung. Gemessen wird am verformten Netz aus der Datei, nicht am Generator.
 * Jede Prüfung scheitert am Modell von D842; die gemeinsamen Anforderungen stehen in `tiergelenke.test.ts`.
 */
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';
import { MOLCH_FEIN, MOLCH_SCHWIMMT, baueMolch, haeuteDurchlicht, molchStoff } from '../src/world/molch-bewegung.js';

const { scene, animations } = await lade('myzelmolch-fein');
const netz = (n: string) => { const o = scene.getObjectByName(n) as SkinnedMesh | undefined; assert(o?.isSkinnedMesh, 'Netz fehlt: ' + n); return o; };
const mixer = new AnimationMixer(scene);
/** Stellt einen Clip auf einen Zeitanteil und gibt seine Dauer zurück. */
function stelle(clip: string, anteil: number) {
  const c = animations.find(a => a.name === clip); assert(c, 'Clip fehlt: ' + clip);
  mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(c.duration * Math.min(.9999, anteil)); scene.updateMatrixWorld(true); return c.duration;
}
const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
/** Verformte Ecken eines Netzes, deren Gewicht zur Hälfte oder mehr auf den genannten Gelenken liegt. */
function ecken(o: SkinnedMesh, gelenke?: RegExp) {
  o.skeleton.update(); const P: Vector3[] = [], J = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight;
  for (let i = 0; i < J.count; i++) { let g = 0; for (let k = 0; k < 4; k++) if (!gelenke || gelenke.test(o.skeleton.bones[J.getComponent(i, k)].name)) g += W.getComponent(i, k); if (g >= .5) P.push(o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld)); }
  assert(P.length > 20, `keine Ecken an ${gelenke}`); return P;
}
const spanne = (P: Vector3[], k: 'x' | 'y' | 'z') => { let a = Infinity, b = -Infinity; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b, b - a] as const; };

test('Kein Dreieck liegt gegen seine Eckennormalen: Die Häute des Befalls werden richtig beleuchtet', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3();
  for (const [name, doppelt] of [['Befall', true], ['Befall_fern', true], ['Koerper', false], ['Augen', false]] as const) {
    const g = netz(name).geometry, i = g.index!, P = g.attributes.position, N = g.attributes.normal; let falsch = 0;
    for (let t = 0; t < i.count; t += 3) {
      const [e, f, h] = [i.getX(t), i.getX(t + 1), i.getX(t + 2)]; a.fromBufferAttribute(P, e); b.fromBufferAttribute(P, f).sub(a); c.fromBufferAttribute(P, h).sub(a); b.cross(c).normalize();
      n.fromBufferAttribute(N, e).add(m.fromBufferAttribute(N, f)).add(m.fromBufferAttribute(N, h)).normalize(); if (b.lengthSq() > .5 && b.dot(n) < (doppelt ? -.05 : -.55)) falsch++;
    }
    assert(falsch <= i.count / 3 * .002, `${name}: ${falsch} von ${i.count / 3} Dreiecken verkehrt`);
  }
});

test('Grundform: lange Zehen, schlanke Läufe, flacher Schwanz mit Saum, Hals ohne Kante, sichtbare Rippenfurchen', () => {
  stelle('Idle', .1); const K = netz('Koerper');
  for (const [b, soll] of [['vl', .24], ['vr', .24], ['hl', .24], ['hr', .24]] as const) { const F = ecken(K, new RegExp('^Fuss_' + b)), lang = Math.max(spanne(F, 'z')[2], spanne(F, 'x')[2]); assert(lang > soll && lang < .40, `Fuss ${b}: ${lang.toFixed(3)} m`); }
  // Hinterer Schwanz: höher als breit, oben und unten eine Kante.
  const S = ecken(K, /^Schwanz[45]$/), scheibe = S.filter(p => Math.abs(p.z - .87) < .035); assert(spanne(scheibe, 'y')[2] / spanne(scheibe, 'x')[2] > 1.1, `Schwanz: ${spanne(scheibe, 'y')[2].toFixed(3)} hoch, ${spanne(scheibe, 'x')[2].toFixed(3)} breit`);
  // Furchen: Wie weit liegt eine Ecke der Flanke unter dem Mittel ihrer Umgebung (7 cm längs, 3 cm hoch)? Die Nachbarn dürfen ausserhalb des Streifens liegen, sonst misst der Rand die Verjüngung zur Hüfte mit.
  const L = ecken(K, /^(Rumpf|Brust|Becken)/).filter(p => p.x < 0), F = L.filter(p => p.y > .32 && p.y < .40 && p.z > -.26 && p.z < .04), tief = F.map(p => { const N = L.filter(q => Math.abs(q.z - p.z) < .035 && Math.abs(q.y - p.y) < .015); return p.x - N.reduce((s, q) => s + q.x, 0) / N.length; }).sort((x, y) => x - y);
  const furche = tief[Math.floor(tief.length * .97)]; assert(furche > .0020 && furche < .0055, `Furchentiefe ${(furche * 1000).toFixed(1)} mm`);
  // Unterarm: mittlere Dicke quer zum Knochen in der Mitte des Glieds, im Zielbild 8 bis 11 cm.
  for (const b of ['vl', 'vr']) { const U = ort('Unter_' + b), A = ort('Fuss_' + b).sub(U), l = A.length(); A.normalize(); const q = ecken(K, new RegExp(`^(Unter|Fuss)_${b}`)).map(p => p.sub(U)).filter(p => p.dot(A) > .42 * l && p.dot(A) < .66 * l).map(p => p.addScaledVector(A, -p.dot(A)).length()), d = 2 * q.reduce((s, x) => s + x, 0) / q.length; assert(d > .08 && d < .112, `Unterarm ${b}: ${d.toFixed(3)} m`); }
  // Vom Kopf zum Rumpf: keine Stufe im Rücken, keine Taille.
  const H = ecken(K, /^(Kopf|Kiefer|Kehle|Hals|Brust|Rumpf)/).filter(p => p.y > .38), schnitt = (z: number, k: 'x' | 'y') => spanne(H.filter(p => Math.abs(p.z - z) < .02), k), kopf = schnitt(-.84, 'x')[2];
  for (let z = -.80; z < -.55; z += .04) { const stufe = schnitt(z, 'y')[1] - schnitt(z + .04, 'y')[1]; assert(stufe < .0205, `Stufe im Nacken bei ${z.toFixed(2)}: ${(stufe * 1000).toFixed(0)} mm`); }
  assert(schnitt(-.64, 'x')[2] > kopf * .87, `Hals ${schnitt(-.64, 'x')[2].toFixed(3)} m, Kopf ${kopf.toFixed(3)} m`);
});

test('Gänge: Jeder Fuss steht in der Stützphase, Schulter und Becken drehen gegeneinander', () => {
  const beginn = { hl: 0, vr: .06, hr: .5, vl: .56 }, gaenge = [...MOLCH_FEIN.gaenge!.krank, ...MOLCH_FEIN.gaenge!.gesund];
  for (const [clip, weite] of [...gaenge.map(g => [g.clip, g.weite] as const), [MOLCH_FEIN.gaenge!.rueck.clip, -MOLCH_FEIN.gaenge!.rueck.weite] as const]) {
    for (const [b, ab] of Object.entries(beginn)) {
      const w: Vector3[] = []; for (let i = 0; i <= 16; i++) { const u = .03 + .62 * i / 16; stelle(clip, (ab + u) % 1); const p = ort('Fuss_' + b); p.z -= u * weite; w.push(p); }
      for (const k of ['x', 'y', 'z'] as const) assert(spanne(w, k)[2] < .012, `${clip} ${b}: ${(spanne(w, k)[2] * 1000).toFixed(1)} mm ${k}`);
    }
    let summe = 0, kraft = 0; for (let i = 0; i < 12; i++) { stelle(clip, i / 12); const gier = (n: string) => { const a = ort(`Ober_${n}l`), b = ort(`Ober_${n}r`); return Math.atan2(a.z - b.z, b.x - a.x); }, v = gier('v'), h = gier('h'); summe += v * h; kraft = Math.max(kraft, Math.abs(v - h)); }
    assert(summe < 0 && kraft > .2, `${clip}: Biegung ${kraft.toFixed(2)} rad`);
  }
});

test('Schwimmen: Die Welle wächst zum Schwanz, die Beine liegen am Leib', () => {
  const kopf: Vector3[] = [], ende: Vector3[] = []; let breit = 0;
  for (let i = 0; i < 16; i++) { stelle('Schwimmen', i / 16); kopf.push(ort('Kopf')); ende.push(ort('Schwanz5')); for (const b of ['vl', 'vr', 'hl', 'hr']) breit = Math.max(breit, ort('Fuss_' + b).distanceTo(ort('Ober_' + b).lerp(ort(b[0] === 'v' ? 'Rumpf2' : 'Schwanz2'), .8))); }
  const k = spanne(kopf, 'x')[2], s = spanne(ende, 'x')[2]; assert(s > .20 && s > k * 1.6, `Kopf ${k.toFixed(2)} m, Schwanz ${s.toFixed(2)} m`); assert(breit < .30, `Fuss ${breit.toFixed(2)} m vom Leib`);
  assert.equal(MOLCH_FEIN.schwimmt, MOLCH_SCHWIMMT);
});

test('In der Welt: Am Ufer watet er, im Tiefen trägt ihn das Wasser ohne Sprung, der Schwanz treibt (D1310)', async () => {
  // Ufer mit 1 : 2,5 bis auf 1,6 m Tiefe, der Spiegel liegt bei 0. Hinein, stehen bleiben, umkehren, hinaus.
  const grund = (_x: number, z: number) => Math.min(.3, Math.max(-1.6, z * .4)), spiegel = (x: number, z: number) => (grund(x, z) < -.05 ? 0 : undefined);
  const molch = baueMolch(await lade('myzelmolch-fein'), grund, true, MOLCH_FEIN), l = { x: 0, y: 0, z: 1, kurs: 0 }; molch.setzeWasser(spiegel);
  const schwanz = molch.objekt.getObjectByName('Schwanz5')!, p = new Vector3(), hoehen: number[] = []; let schlag: number[] = [];
  const lauf = (sek: number, tempo: number) => { schlag = []; for (let i = 0; i < sek * 60; i++) { l.z -= tempo / 60 * Math.cos(l.kurs); molch.zeichne(l, 1 / 60); molch.objekt.updateMatrixWorld(true); hoehen.push(molch.objekt.position.y); schlag.push(schwanz.getWorldPosition(p).x); } };
  const weit = () => Math.max(...schlag) - Math.min(...schlag);
  lauf(10, .5); assert(Math.abs(molch.objekt.position.y + MOLCH_SCHWIMMT.tiefgang) < .005, `Bauch ${molch.objekt.position.y.toFixed(3)} m, Grund ${grund(0, l.z).toFixed(2)} m`);
  assert(weit() > .20, `Schwanz schlägt ${weit().toFixed(2)} m`); assert(Math.abs(molch.objekt.rotation.x) < .02, 'liegt schräg im Wasser');
  lauf(5, 0); assert(weit() > .15, `Treibend schlägt der Schwanz ${weit().toFixed(2)} m`);
  l.kurs = Math.PI; lauf(10, .5); assert(Math.abs(molch.objekt.position.y - .3) < .12 && l.z > .5, 'kommt nicht an Land');
  const ruck = Math.max(...hoehen.slice(1).map((y, i) => Math.abs(y - hoehen[i]))); assert(ruck < .012, `Sprung ${(ruck * 1000).toFixed(0)} mm in einem Bild`);
  // Ein Bachrand, an dem das Wasser gleich 40 cm tief beginnt, hebt ihn sanft.
  const jaeh = baueMolch(await lade('myzelmolch-fein'), (_x, z) => (z < 0 ? -.8 : 0), true, MOLCH_FEIN), q = { x: 0, y: 0, z: -.6, kurs: 0 }; let da = false; jaeh.setzeWasser(() => (da ? 0 : undefined)); jaeh.zeichne(q, 1 / 60); da = true;
  let vor = jaeh.objekt.position.y, schub = 0; for (let i = 0; i < 60; i++) { q.z -= .005; jaeh.zeichne(q, 1 / 60); schub = Math.max(schub, Math.abs(jaeh.objekt.position.y - vor)); vor = jaeh.objekt.position.y; } assert(schub < .03 && Math.abs(vor + MOLCH_SCHWIMMT.tiefgang) < .005, `Ruck ${(schub * 1000).toFixed(0)} mm, Bauch ${vor.toFixed(2)} m`);
  // Ohne Angabe zum Wasser bleibt alles wie zuvor: Er geht auf dem Grund.
  molch.setzeWasser(null); l.z = -4; lauf(.5, 0); assert(molch.objekt.position.y < -1.5);
});

test('Nichts steht ab: Kein Dreieck ist länger als eine Haut breit ist, in Nah- und Fernstufe (D1308)', () => {
  // Ein Faden neben dem Leib fand keinen Halt und reichte 9 m weit. In den Standbildern lag er hinter dem Tier.
  for (const n of ['Koerper', 'Befall', 'Koerper_fern', 'Befall_fern']) for (const clip of ['Idle', 'Lauern', 'Schwimmen']) {
    stelle(clip, .3); const o = netz(n), I = o.geometry.index!, e = Array.from({ length: o.geometry.attributes.position.count }, (_, i) => o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld)); let lang = 0;
    for (let t = 0; t < I.count; t += 3) for (let k = 0; k < 3; k++) lang = Math.max(lang, e[I.getX(t + k)].distanceTo(e[I.getX(t + (k + 1) % 3)])); assert(lang < .45, `${n} ${clip}: Kante ${lang.toFixed(2)} m`); assert(spanne(e, 'x')[2] < 1.4, `${n} ${clip}: ${spanne(e, 'x')[2].toFixed(2)} m breit`);
  }
});

test('Gewicht: Krank liegt der Bauch tiefer und schleift im Gang, der Fächer hebt sich mit dem Atem', () => {
  const K = netz('Koerper'), B = netz('Befall'), bauch = () => spanne(ecken(K, /^(Rumpf|Brust|Becken)/), 'y')[0];
  stelle('Idle', .2); const frei = bauch(); stelle('Lauern', .2); const last = bauch(); assert(frei > .10, `frei ${frei.toFixed(3)} m`); assert(last < frei - .04, `frei ${frei.toFixed(3)} m, Last ${last.toFixed(3)} m`);
  let tief = 9; for (let i = 0; i < 8; i++) { stelle('Schleppen', i / 8); tief = Math.min(tief, bauch()); } assert(tief > -.025 && tief < .03, `Schleppen ${tief.toFixed(3)} m`);
  const hoch: number[] = []; for (let i = 0; i < 10; i++) { stelle('Lauern', i / 20); hoch.push(spanne(ecken(B, /^Faecher3$/), 'y')[1]); }
  const hub = Math.max(...hoch) - Math.min(...hoch); assert(hub > .04 && hub < .20, `Fächerhub ${hub.toFixed(3)} m`);
});

test('Im Spiel: Krank schleppt und lauert er, beim Reinigen schüttelt er den Befall ab', async () => {
  const molch = baueMolch(await lade('myzelmolch-fein'), () => 0, true, MOLCH_FEIN), l = { x: 0, y: 0, z: 0, kurs: 0 }, bild = (t: number, tempo = 0) => { for (let i = 0; i < t * 60; i++) { l.z -= tempo / 60; molch.zeichne(l, 1 / 60); } molch.objekt.updateMatrixWorld(true); };
  const hoehe = () => molch.objekt.getObjectByName('Brust')!.getWorldPosition(new Vector3()).y;
  bild(1); const krank = hoehe(); bild(1, .5); assert(hoehe() < krank); bild(1);
  const befall = molch.objekt.getObjectByName('Befall')!; assert(befall.visible); molch.setzeBefall(false); bild(1); assert(befall.visible); bild(2); assert(!befall.visible); assert(hoehe() > krank + .04, `${krank.toFixed(3)} → ${hoehe().toFixed(3)} m`);
  molch.loese();
});

test('Riss „Schwer“: Der Schwanz setzt kräftig und hoch an, hinter der Rumpfmitte bleibt die Flanke unter dem Fächer frei', () => {
  stelle('Lauern', .1); const K = ecken(netz('Koerper'), /^(Rumpf|Brust|Becken|Schwanz)/), B = ecken(netz('Befall'));
  const dicke = (z: number, breit = .03) => spanne(K.filter(p => Math.abs(p.z - z) < breit && Math.abs(p.x) < .2), 'y'), rumpf = dicke(-.15)[2];
  // Im Zielbild 0,52 der Rumpfhöhe an der Wurzel (z = 0,52) und 0,26 bis 0,32 auf halber Länge.
  const wurzel = dicke(.52)[2] / rumpf, mitte = dicke(.72)[2] / rumpf; assert(wurzel > .47 && wurzel < .62, `Schwanzwurzel ${wurzel.toFixed(2)} der Rumpfhöhe`); assert(mitte > .27 && mitte < .42, `Schwanzmitte ${mitte.toFixed(2)}`);
  assert(dicke(.36)[1] > .44, `Schwanzansatz ${dicke(.36)[1].toFixed(3)} m hoch`);
  // Er trägt ihn: Bei z = 0,9 liegt die Mitte in beiden Rissen 11 bis 13 cm hoch.
  const lage = (dicke(.9)[0] + dicke(.9)[1]) / 2; assert(lage > .10 && lage < .145, `Schwanz hinten auf ${lage.toFixed(3)} m`);
  const unten = Math.min(...B.filter(p => p.z > .10 && p.z < .32).map(p => p.y)); assert(unten > .34, `Fächer reicht über der Hüfte bis ${unten.toFixed(3)} m`);
});

test('Durchlicht: Die Datei nennt die Häute, der Eingriff greift in die Lichtrechnung von three', () => {
  const m = netz('Befall').material as unknown as { userData: { haut?: number[] }; onBeforeCompile: (s: object) => void }; assert.equal(m.userData.haut?.length, 2); haeuteDurchlicht(scene);
  const s = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <shadowmap_vertex>', fragmentShader: '#include <lights_physical_pars_fragment>\n#include <lights_fragment_begin>' }; m.onBeforeCompile(s);
  assert(s.uniforms.uHaut); assert.match(s.vertexShader, /shadowWorldNormal = - shadowWorldNormal/); assert.match(s.fragmentShader, /#define RE_Direct hautlicht/); assert.match(s.fragmentShader, /hautFarbe = uHaut/); assert.match(s.fragmentShader, /RE_Direct\( directLight/);
});

/** Farbkarte aus der Datei; `karte` gibt ihr lineares Mittel über einen Kasten in UV. */
async function kartenbild(material: string) {
  const roh = await readFile(process.env['myzelmolch-fein'] ?? new URL('../public/creatures/myzelmolch-fein.glb', import.meta.url)), n = roh.readUInt32LE(12), kopf = JSON.parse(roh.subarray(20, 20 + n).toString('utf8'));
  const m = kopf.materials.find((x: { name: string }) => x.name === material), t = kopf.textures[m.pbrMetallicRoughness.baseColorTexture.index], bild = kopf.images[t.extensions?.EXT_texture_webp?.source ?? t.source], sicht = kopf.bufferViews[bild.bufferView], ab = 20 + n + 8 + (sicht.byteOffset ?? 0);
  return roh.subarray(ab, ab + sicht.byteLength);
}
async function karte(material: string) {
  const { default: sharp } = await import('sharp'), { data, info } = await sharp(await kartenbild(material)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), lin = (v: number) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return (u0: number, u1: number, v0: number, v1: number) => { const s = [0, 0, 0]; let z = 0; for (let y = Math.floor(v0 * info.height); y < v1 * info.height; y++) for (let x = Math.floor(u0 * info.width); x < u1 * info.width; x++, z++) for (let k = 0; k < 3; k++) s[k] += lin(data[(y * info.width + x) * 3 + k]); return s.map(v => v / z); };
}

test('Häute: am Ansatz dunkel und warm braun, zum Saum hell und kühler', async () => {
  const farbe = await karte('Befall'), [h0, h1] = (netz('Befall').material as unknown as { userData: { haut: [number, number] } }).userData.haut, v = (t: number) => h0 + (h1 - h0) * t;
  const [ar, ag, ab] = farbe(.02, .16, v(.2), v(.8)), [sr, , sb] = farbe(.45, .95, v(.945), v(.99)), [fr, , fb] = farbe(.45, .95, v(.35), v(.85));
  // D1308, am Zielbild gemessen: Ansatz Rot zu Blau 2,0 bis 2,6, also vor der Sonne 1,0 bis 1,4. Die frühere Vorgabe „lila“ traf nicht zu.
  assert(ar / ag > 1.08 && ar / ab > 1.0 && ar / ab < 1.45, `Ansatz ${[ar, ag, ab].map(x => x.toFixed(3)).join('/')}: nicht braun`); assert(sr > ar * 2.5, `Saum ${sr.toFixed(3)}, Ansatz ${ar.toFixed(3)}`);
  // Die Sonne unter `klartag` verdoppelt Rot gegen Blau; im Zielbild liegt das Verhältnis am Saum bei 1,3.
  assert(sr / sb < 1.15 && fr / fb < 1.75, `Rot gegen Blau: Saum ${(sr / sb).toFixed(2)}, Fläche ${(fr / fb).toFixed(2)}`);
});

/** Dreiecke des Befalls in der Seitenansicht: je Ecke Höhe, Länge, Quermass, Helligkeit. Ein Strahl von links trifft die äusserste. */
function seitlich(teil: [number, number] = [-1, 9]) {
  const g = netz('Befall').geometry, P = g.attributes.position, C = g.attributes.color, U = g.attributes.uv, I = g.index!, T: number[][] = [];
  for (let t = 0; t < I.count; t += 3) { const e = [0, 1, 2].map(k => I.getX(t + k)); if (e.every(i => U.getY(i) > teil[0] && U.getY(i) < teil[1])) T.push(e.flatMap(i => [P.getY(i), P.getZ(i), P.getX(i), C.getY(i)])); }
  return (y: number, z: number) => { let lagen = 0, x = Infinity, hell = 0;
    for (const [ay, az, ax, ac, by, bz, bx, bc, cy, cz, cx, cc] of T) { const F = (by - ay) * (cz - az) - (bz - az) * (cy - ay); if (Math.abs(F) < 1e-9) continue; const q = ((y - ay) * (cz - az) - (z - az) * (cy - ay)) / F, r = ((by - ay) * (z - az) - (bz - az) * (y - ay)) / F; if (q >= 0 && r >= 0 && q + r <= 1) { lagen++; const w = ax + (bx - ax) * q + (cx - ax) * r; if (w < x) { x = w; hell = ac + (bc - ac) * q + (cc - ac) * r; } } }
    return { lagen, x, hell }; };
}

test('Häute nach dem Zielbild: viele Säume übereinander, unter jedem springt die Fläche in eine dunkle Tasche zurück (D1308)', () => {
  const strahl = seitlich(); let taschen = 0, dunkel = 0; const zahl: number[] = [];
  for (const z of [-.40, -.30, -.20, -.10, 0]) { let n = 0, vor = strahl(1.12, z); for (let y = 1.115; y > .2; y -= .005) { const a = strahl(y, z); if (Number.isFinite(vor.x) && a.x > vor.x + .04) { n++; if (a.hell < vor.hell * .5) dunkel++; } vor = a; } zahl.push(n); taschen += n; }
  console.log(`# Säume mit Tasche an fünf Schnitten: ${zahl.join(', ')}, davon ${dunkel} dunkel`); assert(Math.min(...zahl) >= 6 && taschen >= 33, `nur ${zahl.join(', ')} Säume`); assert(dunkel > taschen * .6, `${dunkel} von ${taschen} Taschen dunkel`);
});

test('Mantel: eine geschlossene Fläche in einer Lage, die Fasern setzen an einer Linie vom Nacken zur Schulter an, nicht in einem Punkt (D1308)', () => {
  const m = (netz('Befall').material as unknown as { userData: { mantel?: [number, number]; kern?: [number, number, number]; ansatz?: number[] } }).userData; assert(m.mantel && m.kern && m.ansatz, 'Die Datei nennt den Ansatz nicht');
  const A = Array.from({ length: m.ansatz.length / 3 }, (_, i) => new Vector3(...m.ansatz!.slice(i * 3, i * 3 + 3))), hoch = spanne(A, 'y'), lang = spanne(A, 'z'); assert(hoch[2] > .28 && hoch[2] < .34, `Ansatz ${hoch[2].toFixed(3)} m hoch`); assert(lang[2] < .13, `Ansatz ${lang[2].toFixed(3)} m lang`);
  // Oben liegt er weiter vorn als unten, wie im Riss „Schwer“.
  const oben = A.reduce((a, b) => (b.y > a.y ? b : a)), unten = A.reduce((a, b) => (b.y < a.y ? b : a)); assert(oben.z < unten.z - .07, 'Ansatz ohne Neigung');
  // Von links gesehen: 6 bis 20 cm vor und 3 cm hinter der Linie wird jeder Punkt genau einmal getroffen; weiter unten und hinten liegen die Netze zum Vorderlauf davor.
  const strahl = seitlich([m.mantel[0] - .002, m.mantel[1] + .002]); let zahl = 0, lagen = 0, offen = 0; const reliefs: number[][] = [];
  for (const ab of [-.20, -.13, -.10, -.06, .03]) { const reihe: number[] = []; for (let i = 0; i <= 40; i++) { const t = .46 + .44 * i / 40, y = unten.y + (oben.y - unten.y) * t, z = unten.z + (oben.z - unten.z) * t + ab, a = strahl(y, z); zahl++; lagen += a.lagen; if (a.lagen) reihe.push(a.x); else offen++; } reliefs.push(reihe); }
  assert(offen <= zahl * .03, `${offen} von ${zahl} Stellen offen`); assert(lagen < zahl * 1.05, `${(lagen / zahl).toFixed(2)} Lagen`);
  // Relief quer zu den Fasern: Abweichung vom Mittel der Nachbarn 3 cm darüber und darunter.
  const rauh = reliefs.map(r => r.slice(5, -5).reduce((s, x, i) => s + Math.abs(x - (r[i] + r[i + 10]) / 2), 0) / (r.length - 10)); assert(rauh.slice(0, 3).every(x => x > .0015), `Relief ${rauh.map(x => (x * 1000).toFixed(1)).join(', ')} mm`);
});

test('Gespinst: blasse, dünne Fäden, dazwischen bleibt die Haut frei, Netze spannen sich zum Vorderlauf (D1309)', async () => {
  const { default: sharp } = await import('sharp'), [f0, f1] = (netz('Befall').material as unknown as { userData: { mantel: [number, number] } }).userData.mantel, bild = await kartenbild('Befall'), { data, info } = await sharp(bild).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lin = (v: number) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); let hell = 0, alle = 0, wechsel = 0, vor = false;
  // Vordere Hälfte des Streifens, äusserer Teil: Dort lässt `klareHaeute` alles unter 0,13 verschwinden.
  for (let y = Math.floor((f0 + (f1 - f0) * .70) * info.height); y < (f0 + (f1 - f0) * .86) * info.height; y++) for (let x = Math.floor(info.width * .62); x < info.width * .97; x++) { const h = lin(data[(y * info.width + x) * 3 + 1]) > .17; if (h) hell++; if (h !== vor) wechsel++; vor = h; alle++; }
  const anteil = hell / alle, breit = 2 * hell / wechsel; console.log(`# Fäden decken ${(anteil * 100).toFixed(0)} %, im Mittel ${breit.toFixed(1)} Bildpunkte breit`); assert(anteil > .12 && anteil < .5, `Fäden decken ${(anteil * 100).toFixed(0)} %`); assert(breit < 6, `Fäden ${breit.toFixed(1)} Bildpunkte breit`);
  stelle('Lauern', .1); const L = ecken(netz('Befall'), /^(Ober|Unter|Fuss)_vl$/); assert(L.some(p => p.y < .12), 'kein Netz am Unterarm');
});

test('Auge: fast schwarz und über den Umriss des Kopfes gewölbt', () => {
  const A = netz('Augen'), C = A.geometry.attributes.color, a = ecken(A), K = ecken(netz('Koerper'), /^Kopf$/); let hell = 0; for (let i = 0; i < C.count; i++) hell = Math.max(hell, C.getX(i), C.getY(i), C.getZ(i)); assert(hell < .015, `hellste Stelle ${hell.toFixed(3)}`);
  for (const s of [-1, 1]) { const e = a.filter(p => p.x * s > 0), mz = (spanne(e, 'z')[0] + spanne(e, 'z')[1]) / 2, my = (spanne(e, 'y')[0] + spanne(e, 'y')[1]) / 2, aussen = Math.max(...e.map(p => p.x * s)), haut = Math.max(...K.filter(p => p.x * s > 0 && Math.abs(p.z - mz) < .02 && Math.abs(p.y - my) < .03).map(p => p.x * s)); assert(aussen > haut + .008, `Auge ${aussen.toFixed(3)} m, Lid ${haut.toFixed(3)} m`); }
});

test('Stoff: Nasse Haut spiegelt den Himmel, klare Häute lassen durch, in einem Durchgang und von innen nach aussen', () => {
  const B = netz('Befall'), g = B.geometry, satz = () => { const I = g.index!.array, l: string[] = []; for (let i = 0; i < I.length; i += 3) l.push([I[i], I[i + 1], I[i + 2]].join()); return l; }, zuvor = satz().sort(); molchStoff(scene); molchStoff(scene);
  const m = B.material as unknown as { transparent: boolean; depthWrite: boolean; forceSinglePass: boolean; onBeforeCompile: (s: object) => void; customProgramCacheKey: () => string }; assert(m.transparent && m.depthWrite && m.forceSinglePass, 'nicht in einem Durchgang');
  assert.deepEqual(satz().sort(), zuvor, 'Dreiecke verloren'); const P = g.attributes.position, tief = satz().map(d => d.split(',').reduce((s, i) => s + P.getX(+i), 0)); assert(tief.every((v, i) => !i || v <= tief[i - 1] + 1e-6), 'nicht von innen nach aussen');
  const s = { uniforms: {}, vertexShader: '#include <shadowmap_vertex>', fragmentShader: '#include <lights_physical_pars_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>\n#include <opaque_fragment>' }; m.onBeforeCompile(s);
  assert.equal(s.fragmentShader.match(/hemisphereLights\[ 0 \]\.skyColor/g)?.length, 1, 'Himmel nicht genau einmal'); assert.match(s.fragmentShader, /diffuseColor\.a \*= deckt/); assert.match(s.fragmentShader, /#define RE_Direct hautlicht/); assert.match(m.customProgramCacheKey(), /haut.*klar|klar.*haut/);
});
