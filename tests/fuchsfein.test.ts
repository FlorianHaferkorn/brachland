/**
 * D980–D994, D1304–D1307: Spürfuchs als Marionette (`?tierfein=1`) am Zielbild g150-spuerfuchs-studie-06. Geprüft wird das verformte Netz in der Schritthaltung
 * des Bilds und der Gang über der Welt. Am Stand D840 scheitert jeder Teil. Gegenprobe: `env spuerfuchs-marionette=<alte.glb> npx tsx tests/fuchsfein.test.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Quaternion, Skeleton, Vector3, type Bone, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';
import { FUCHSMASS, baueSpuerfuchsBewegung } from '../src/world/spuerfuchs-bewegung.js';
import { baueFuchs } from '../src/scenes/Marionette.js';

const modell = await lade('spuerfuchs-marionette'), v = new Vector3();
const gelenk = (n: string) => { const o = modell.scene.getObjectByName(n.replace('.', '')); assert(o, `Gelenk ${n}`); return o as Bone; };
/** Ecken eines Netzes in der Haltung, dazu je Ecke das stärkste Gelenk. */
function ecken(name: string) {
  const m = modell.scene.getObjectByName(name) as SkinnedMesh; m.skeleton.update(); const { position, skinIndex, skinWeight } = m.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => { let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; return { p: m.getVertexPosition(i, v).clone().applyMatrix4(m.matrixWorld), g: m.skeleton.bones[skinIndex.getComponent(i, k)].name }; });
}
function stelle(clip: string, zeit: number) { const mx = new AnimationMixer(modell.scene); mx.clipAction(modell.animations.find(a => a.name === clip)!).play(); mx.setTime(zeit); modell.scene.updateMatrixWorld(true); }

test('Umriss am Zielbild: kleiner tiefer Kopf, lange Ohren, dicke Lunte, Bögen bis 62 cm', () => {
  stelle('Schritt', .56);
  const fell = ecken('Fell'), geflecht = ecken('Geflecht'), ruecken = gelenk('Becken').getWorldPosition(new Vector3());
  const kopf = fell.filter(e => /^(Kopf|Kiefer)$/.test(e.g)).map(e => e.p), nase = kopf.reduce((a, b) => (b.z < a.z ? b : a)), kopfgelenk = gelenk('Kopf').getWorldPosition(new Vector3());
  const lang = nase.distanceTo(kopfgelenk); assert(lang > .10 && lang < .135, `Kopfgelenk bis Nase ${(lang * 100).toFixed(1)} cm, im Bild 12`);
  assert(nase.y > .13 && nase.y < .19, `Nase ${(nase.y * 100).toFixed(1)} cm über dem Boden, im Bild 16`);
  const ohr = fell.filter(e => e.g === 'OhrL').map(e => e.p), ansatz = gelenk('Ohr.L').getWorldPosition(new Vector3()), ohrlang = Math.max(...ohr.map(p => p.distanceTo(ansatz))); assert(ohrlang > .07, `Ohr ${(ohrlang * 100).toFixed(1)} cm, im Bild 9`);
  // Lunte: senkrecht gemessen 6 cm hinter ihrem Ansatz, Haut ohne Haar. Im Bild mit Haar 18 cm, Haut 13 cm.
  const z0 = ruecken.z + .10, schnitt = fell.filter(e => /^Lunte/.test(e.g) && Math.abs(e.p.z - z0) < .012).map(e => e.p.y), dick = Math.max(...schnitt) - Math.min(...schnitt); assert(dick > .10, `Lunte ${(dick * 100).toFixed(1)} cm, im Bild 13`);
  const hoch = Math.max(...geflecht.map(e => e.p.y)); assert(hoch > .57 && hoch < .66, `Bögen ${(hoch * 100).toFixed(0)} cm hoch, im Bild 61`);
});

test('Der Gang trägt das Gewicht: lange Schritte, stehende Pfoten, kein Bein überstreckt', () => {
  const pose = baueSpuerfuchsBewegung(modell, FUCHSMASS, () => 0), dt = 1 / 60, tempo = .5, fest = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, seit: -1, weit: 0, zug: 0 })); let umlauf = 0, alt = 0, tief = 1;
  try {
    for (let i = 0; i < 360; i++) {
      const s = pose.zeichne({ x: 0, y: 0, z: -tempo * dt * i, kurs: 0, tempo: 1, gang: 1 }, dt); if (i > 60) { if (s.zeit < alt - .05) umlauf++; } alt = s.zeit;
      s.fuesse.forEach((f, k) => { const p = f.zeh.getWorldPosition(new Vector3()), e = fest[k]; tief = Math.min(tief, p.y); if (!f.halt.fest) { e.seit = -1; return; } if (e.seit < 0) { e.seit = i; e.x = p.x; e.z = p.z; return; } if (i < 60) return; e.weit = Math.max(e.weit, Math.hypot(p.x - e.x, p.z - e.z)); e.zug = Math.max(e.zug, Math.hypot(f.halt.ox, f.halt.oz)); });
    }
    const jeSekunde = umlauf / (299 * dt); assert(jeSekunde < 1.1, `${jeSekunde.toFixed(2)} Umläufe je Sekunde bei 0,5 m/s, ein Fuchs braucht rund einen`);
    for (const [k, e] of fest.entries()) { assert(e.weit < .004, `Pfote ${k} rutscht ${(e.weit * 1000).toFixed(1)} mm`); assert(e.zug < .012, `Pfote ${k}: Führung zieht ${(e.zug * 1000).toFixed(1)} mm nach`); }
    assert(tief > .015, `Zehengelenk ${(tief * 1000).toFixed(0)} mm über dem Boden`);
  } finally { pose.loese(); }
});

test('Im Stand am Hang bleiben die Pfoten liegen', () => {
  const hang = (x: number) => x * .18, pose = baueSpuerfuchsBewegung(modell, FUCHSMASS, hang), q0: Quaternion[] = []; let dreht = 0;
  try {
    for (let i = 0; i < 300; i++) { const s = pose.zeichne({ x: 0, y: 0, z: 0, kurs: 0, tempo: 0, gang: 0 }, 1 / 60); if (i < 120) continue; s.fuesse.forEach((f, k) => { const q = f.zeh.getWorldQuaternion(new Quaternion()); q0[k] ??= q; dreht = Math.max(dreht, q.angleTo(q0[k])); }); }
    assert(dreht < .02, `Pfoten drehen im Stand um ${(dreht * 57.3).toFixed(0)}° weiter`);
  } finally { pose.loese(); }
});

// D1053/D1054: dieselbe Bewegung mit der ausgelieferten Datei, ohne Schalter.
const alt = await lade('spuerfuchs-endwirt');
test('Ausgelieferter Fuchs: Im Stand am Hang bleiben die Pfoten liegen', () => {
  const hang = (x: number) => x * .18, pose = baueSpuerfuchsBewegung(alt, FUCHSMASS, hang), q0: Quaternion[] = []; let dreht = 0;
  for (let i = 0; i < 180; i++) { const s = pose.zeichne({ x: 0, y: 0, z: 0, kurs: 0, tempo: 0, gang: 0 }, 1 / 60); s.fuesse.forEach((b, k) => { const q = b.zeh.getWorldQuaternion(new Quaternion()); if (i === 90) q0[k] = q; else if (i > 90) dreht = Math.max(dreht, q.angleTo(q0[k]) * 57.3); }); }
  pose.loese(); assert(dreht < 1, `Pfote dreht ${dreht.toFixed(1)}° in 1,5 s`);
});
test('Ausgelieferter Fuchs: Kein Lauf klappt beim Gehen um', () => {
  for (const [tempo, steig] of [[.5, 0], [1, 0], [1, .18]]) {
    const pose = baueSpuerfuchsBewegung(alt, FUCHSMASS, (_x, z) => -z * steig); let vor: Quaternion[][] = [], sprung = 0, falsch = 0; const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = 0; i < 300; i++) {
      const w = tempo / 60 * i, s = pose.zeichne({ x: 0, y: w * steig, z: -w, kurs: 0, tempo, gang: 1 }, 1 / 60), jetzt = s.fuesse.map(f => [f.oben, f.unten].map(o => o.getWorldQuaternion(new Quaternion())));
      if (i > 12) s.fuesse.forEach((f, k) => {
        jetzt[k].forEach((q, j) => { sprung = Math.max(sprung, q.angleTo(vor[k][j]) * 57.3); });
        if (k > 1) return;   // Der Ellbogen steht hinter der Linie Schulter–Pfote (halber Millimeter Spiel).
        f.oben.getWorldPosition(a); f.unten.getWorldPosition(b).sub(a); f.zeh.getWorldPosition(c).sub(a).normalize(); b.addScaledVector(c, -b.dot(c)); if (b.z < -.0005) falsch++;
      }); vor = jetzt;
    }
    pose.loese(); assert(sprung < 60, `${tempo} m/s, Steigung ${steig}: ${sprung.toFixed(0)}° in einem Bild`); assert.equal(falsch, 0, `${tempo} m/s, Steigung ${steig}: Ellbogen vor dem Lauf`);
  }
});
test('Die Zugfäden kommen ohne eigene Gelenke aus', () => {
  const m = modell.scene.getObjectByName('Fell') as SkinnedMesh; assert(m.skeleton.bones.length <= 45, `${m.skeleton.bones.length} Gelenke`);
});

test('Das Rot der Lunte ist gebrochen wie im Zielbild', () => {
  const m = modell.scene.getObjectByName('Haare') as SkinnedMesh, { color, skinIndex, skinWeight } = m.geometry.attributes, rot: number[] = [];
  for (let i = 0; i < color.count; i++) { const b = m.skeleton.bones[skinIndex.getX(i)]?.name ?? ''; if (!b.startsWith('Lunte') || skinWeight.getX(i) < .5) continue; const q = color.getX(i) / Math.max(1e-4, color.getY(i)); if (q > 1.35) rot.push(q); }
  rot.sort((a, b) => a - b); assert(rot.length > 200, `${rot.length} rote Haarecken an der Lunte`);
  const mitte = rot[rot.length >> 1]; assert(mitte > 1.7 && mitte < 2.8, `Rot zu Grün ${mitte.toFixed(2)}, im Zielbild rund 2,2`);
});

test('Der ferne Vorderlauf greift im Schritt vor die Schulter bis unter die Nase', t => {
  let weit = -1, hoch = 0; const kopf = new Vector3(); for (let z = 0; z < .9; z += .015) { stelle('Schritt', z); gelenk('Kopf').getWorldPosition(kopf); const p = gelenk('Vorderzehen.R').getWorldPosition(new Vector3()); if (p.y < .05 && kopf.z - p.z > weit) { weit = kopf.z - p.z; hoch = gelenk('Becken').getWorldPosition(new Vector3()).y; } }
  t.diagnostic(`Zehengelenk ${(weit * 100).toFixed(1)} cm vor dem Kopfgelenk, Becken dabei ${(hoch * 100).toFixed(1)} cm hoch`);
  assert(weit > .025, `Zehengelenk ${(weit * 100).toFixed(1)} cm vor dem Kopfgelenk, im Bild 3 bis 4`);
  assert(hoch > .271, `Becken ${(hoch * 100).toFixed(1)} cm hoch: Der Griff kommt aus der Schulter, nicht aus dem Absenken (D991)`);
});

test('Nichts am Fuchs leuchtet von selbst: Die Tropfen sind Bernstein, keine zweite Signalfarbe', () => {
  const m = modell.scene.getObjectByName('Haare') as SkinnedMesh, { position, color, uv } = m.geometry.attributes; let faeden = 0, blau = 0;
  for (let i = 0; i < position.count; i++) { if (color.getZ(i) > color.getX(i)) blau++; if (uv.getX(i) < .5 && uv.getY(i) > .75) faeden++; }
  assert(faeden > 700, `${faeden} Ecken an hängenden Fäden`); assert.equal(blau, 0, `${blau} bläuliche Ecken`);
  modell.scene.traverse(o => { const s = (o as SkinnedMesh).material as { emissive?: { r: number; g: number; b: number } } | undefined; if (s?.emissive) assert.equal(s.emissive.r + s.emissive.g + s.emissive.b, 0); });
});

test('Jede Pfote trägt Krallen vor den Zehen', () => {
  stelle('Schritt', .3); const geflecht = ecken('Geflecht');
  for (const n of ['Vorderzehen', 'Hinterzehen']) for (const s of ['L', 'R']) { const k = geflecht.filter(e => e.g === n + s); assert(k.length >= 40, `${n}.${s}: ${k.length} Ecken an Krallen`); }
});

test('Das letzte Drittel der Lunte ist weiss', t => {
  stelle('Halt', .5); const m = modell.scene.getObjectByName('Haare') as SkinnedMesh, { color, skinIndex, skinWeight } = m.geometry.attributes, achse = [1, 2, 3, 4, 5].map(i => gelenk('Lunte' + i).getWorldPosition(new Vector3()));
  /** Ort entlang der Rute in Metern ab dem Ansatz. */
  const laengs = (p: Vector3) => { let best = 9, ort = 0, bis = 0; for (let i = 0; i < 4; i++) { const e = achse[i + 1].clone().sub(achse[i]), l = e.length(), t = Math.max(0, i === 3 ? p.clone().sub(achse[i]).dot(e) / (l * l) : Math.min(1, p.clone().sub(achse[i]).dot(e) / (l * l))), d = p.distanceTo(achse[i].clone().addScaledVector(e, t)); if (d < best) { best = d; ort = bis + t * l; } bis += l; } return ort; };
  const haar = ecken('Haare').flatMap((e, i) => (/^Lunte/.test(e.g) && skinWeight.getX(i) > .5 && skinIndex.getX(i) >= 0 ? [{ l: laengs(e.p), weiss: color.getX(i) > .25 && color.getX(i) / color.getY(i) < 1.4 }] : [])), ende = Math.max(...haar.map(h => h.l));
  let ab = 1; for (let q = 1; q > .3; q -= .05) { const teil = haar.filter(h => h.l <= q * ende && h.l > (q - .05) * ende); if (teil.length > 5 && teil.filter(h => h.weiss).length < teil.length / 2) break; ab = q - .05; }
  t.diagnostic(`Weiss ab ${(ab * 100).toFixed(0)} % der Länge`);
  assert(ab < .675, `Weiss ab ${(ab * 100).toFixed(0)} % der Länge, im Bild ab 61 %`);
});

test('Die Hüte an der Schulter zeigen ihre Lamellen zur Seite', t => {
  stelle('Halt', .5); const m = modell.scene.getObjectByName('Geflecht') as SkinnedMesh, { uv, normal } = m.geometry.attributes, becken = gelenk('Becken').getWorldPosition(new Vector3()); let summe = 0, zahl = 0;
  ecken('Geflecht').forEach((e, i) => { const z = e.p.z - becken.z; if (uv.getY(i) > .755 && e.p.x < -.03 && z < -.24 && z > -.46 && e.p.y > .20 && e.p.y < .44) { summe -= normal.getX(i) / Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)); zahl++; } });
  t.diagnostic(`${zahl} Lamellenecken, im Mittel ${(100 * summe / Math.max(1, zahl)).toFixed(1)} % zur Seite`);
  assert(zahl > 60, `${zahl} Lamellenecken`); assert(summe / zahl > .25, `Lamellen zeigen zu ${(100 * summe / zahl).toFixed(0)} % zur Seite`);
});

test('Fell und Haar streuen, nasses Geflecht spiegelt den Himmel (D1304)', async () => {
  const an = new Map<string, unknown>(); modell.scene.traverse(o => { const m = (o as SkinnedMesh).material as { name: string; userData: { streulicht?: number[]; himmelsglanz?: number } } | undefined; if (m?.userData.streulicht) an.set(m.name, [m.userData.streulicht, m.userData.himmelsglanz]); });
  assert.deepEqual(Object.fromEntries(an), Object.fromEntries([...an.keys()].map(n => [n, /^Geflecht/.test(n) ? [[.9, 2], 1.8] : [[.6, 2.4], undefined]]))); for (const n of ['Fell', 'Haare', 'Fell_fern', 'Geflecht', 'Geflecht_fern']) assert(an.has(n), n);
  const { streulicht } = await import('../src/world/haarzug.js'), { MeshStandardMaterial, ShaderLib } = await import('three'), nass = new MeshStandardMaterial(), trocken = new MeshStandardMaterial(); nass.userData.himmelsglanz = 1.8; streulicht(nass); streulicht(trocken);
  const kern = { fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} }; nass.onBeforeCompile(kern as never, undefined as never); assert.match(kern.fragmentShader, /radiance \+= 0\.5730 \* mix\( hemisphereLights/); assert(kern.fragmentShader.indexOf('radiance += 0.5730') < kern.fragmentShader.indexOf('#include <lights_fragment_end>'));
  assert.notEqual(nass.customProgramCacheKey(), trocken.customProgramCacheKey()); assert.doesNotMatch(trocken.customProgramCacheKey(), /himmel/);
});
test('Das Geflecht am Rumpf ist ein dichter Verband dünner Stränge', t => {
  const m = modell.scene.getObjectByName('Geflecht') as SkinnedMesh, { position, uv, skinIndex, skinWeight } = m.geometry.attributes, I = m.geometry.index!, teil = Int32Array.from({ length: position.count }, (_, i) => i), wurzel = (i: number) => { while (teil[i] !== i) i = teil[i] = teil[teil[i]]; return i; };
  for (let i = 0; i < I.count; i += 3) for (const k of [1, 2]) teil[wurzel(I.getX(i + k))] = wurzel(I.getX(i));
  /** Je Strang die Ringe gleicher Längslage; ihr Halbmesser ist die Dicke. Hüte und Krallen liegen in anderen Streifen des Atlas. */
  const ringe = new Map<number, Map<string, Vector3[]>>(); for (let i = 0; i < position.count; i++) { if (uv.getY(i) > .51) continue; let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; if (!/^(Brust|Becken|Hals|Schulterblatt|Oberschenkel)/.test(m.skeleton.bones[skinIndex.getComponent(i, k)].name)) continue; const r = ringe.get(wurzel(i)) ?? new Map<string, Vector3[]>(); ringe.set(wurzel(i), r); const w = uv.getX(i).toFixed(3); r.set(w, [...(r.get(w) ?? []), new Vector3().fromBufferAttribute(position, i)]); }
  const dick = [...ringe.values()].flatMap(r => { const l = [...r.values()].filter(p => p.length > 2).map(p => { const c = p.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.length); return 2 * p.reduce((s, q) => s + q.distanceTo(c), 0) / p.length; }).sort((a, b) => a - b); return l.length > 2 ? [l[l.length >> 1]] : []; }).sort((a, b) => a - b), duenn = dick.filter(q => q < .0085).length;
  t.diagnostic(`${dick.length} Stränge am Rumpf, Mitte ${(dick[dick.length >> 1] * 1000).toFixed(1)} mm, dickstes Zehntel ab ${(dick[Math.floor(dick.length * .9)] * 1000).toFixed(1)} mm, ${duenn} unter 8,5 mm`);
  assert(duenn > 220, `${duenn} dünne Stränge am Rumpf`); assert(dick[Math.floor(dick.length * .9)] < .0095, `dickstes Zehntel ab ${(dick[Math.floor(dick.length * .9)] * 1000).toFixed(1)} mm`);
});

test('An Schulter und Hüfte überwiegt die Decke der Hüte, die Lamellen bleiben ein schmaler Fächer', t => {
  stelle('Halt', .5); const m = modell.scene.getObjectByName('Geflecht') as SkinnedMesh, e = ecken('Geflecht'), { uv } = m.geometry.attributes, I = m.geometry.index!, becken = gelenk('Becken').getWorldPosition(new Vector3()), flaeche = { decke: 0, lamellen: 0 };
  for (let i = 0; i < I.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => I.getX(i + k)), v0 = Math.min(uv.getY(a), uv.getY(b), uv.getY(c)), A = e[a].p; if (v0 < .505 || A.x > -.03 || A.y > .42 || A.y < .18) continue; const z = A.z - becken.z; if (!(z < -.24 && z > -.46) && !(z > -.09 && z < .09)) continue; flaeche[v0 > .752 ? 'lamellen' : 'decke'] += Math.abs((e[b].p.y - A.y) * (e[c].p.z - A.z) - (e[b].p.z - A.z) * (e[c].p.y - A.y)) / 2; }
  const anteil = flaeche.lamellen / (flaeche.lamellen + flaeche.decke); t.diagnostic(`Lamellen ${(anteil * 100).toFixed(0)} % der seitlichen Hutfläche (${(flaeche.lamellen * 1e4).toFixed(0)} von ${((flaeche.lamellen + flaeche.decke) * 1e4).toFixed(0)} cm²)`);
  assert(anteil < .30, `Lamellen ${(anteil * 100).toFixed(0)} % der seitlichen Hutfläche`);
});

test('Moos sitzt gelbgrün oben auf den Bögen, darunter hängen nur Fäden', t => {
  stelle('Halt', .5); const m = modell.scene.getObjectByName('Haare') as SkinnedMesh, { uv, color } = m.geometry.attributes, e = ecken('Haare'), G = ecken('Geflecht'), I = (modell.scene.getObjectByName('Geflecht') as SkinnedMesh).geometry.index!; let ueber = 0, unter = 0, gelb = 0;
  /** Trifft ein Strahl senkrecht nach oben in 4 bis 50 mm Höhe auf Geflecht? Höher hängt schon der nächste Bogen. */
  const bedeckt = (p: Vector3) => { for (let i = 0; i < I.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => G[I.getX(i + k)].p), D = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(D) < 1e-12) continue; const u = ((p.x - a.x) * (c.z - a.z) - (c.x - a.x) * (p.z - a.z)) / D, w = ((b.x - a.x) * (p.z - a.z) - (p.x - a.x) * (b.z - a.z)) / D; if (u < 0 || w < 0 || u + w > 1) continue; const h = a.y + u * (b.y - a.y) + w * (c.y - a.y) - p.y; if (h > .004 && h < .05) return true; } return false; };
  for (let i = 0; i < e.length; i++) { if (!(uv.getX(i) > .5 && uv.getX(i) < .75 && uv.getY(i) > .75) || !/^Haken/.test(e[i].g)) continue; if (bedeckt(e[i].p)) unter++; else ueber++; if (color.getY(i) > .15) gelb++; }
  t.diagnostic(`${ueber} Moosecken oben, ${unter} unter dem Bogen, ${gelb} hell gelbgrün`); assert(ueber > 200, `${ueber} Moosecken oben`); assert(unter < ueber * .35, `${unter} Moosecken unter dem Bogen, ${ueber} oben`);
});


test('Alle Netze einer Bindung teilen ein Skelett, auch nach Ab- und Neuaufbau', () => {
  const bindungen = new Set<Skeleton>(); modell.scene.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) bindungen.add((o as SkinnedMesh).skeleton); });
  const frei = new Map<Skeleton, number>(), dispose = Skeleton.prototype.dispose; Skeleton.prototype.dispose = function () { frei.set(this, (frei.get(this) ?? 0) + 1); dispose.call(this); };
  const orte: number[][] = [];
  try {
    for (let lauf = 0; lauf < 2; lauf++) {
      const pose = baueFuchs(modell, () => 0), netze: SkinnedMesh[] = []; pose.objekt.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) netze.push(o as SkinnedMesh); });
      const skelette = new Set(netze.map(n => n.skeleton)), eins = netze[0]!.skeleton; assert(netze.length >= 5, `${netze.length} Netze`); assert.equal(skelette.size, bindungen.size, 'Jedes weitere Skelett lädt seine Knochentextur einzeln hoch');
      assert(netze.filter(n => n.name === 'Haare').every(n => n.renderOrder < 0), 'Haarkarten zuerst');
      for (let i = 0; i < 40; i++) pose.zeichne({ x: 0, y: 0, z: -.5 * i / 60, kurs: 0, tempo: 1, gang: 1 }, 1 / 60);
      pose.objekt.updateMatrixWorld(true); eins.update(); eins.computeBoneTexture(); let weg = 0; pose.objekt.traverse(o => { if ((o as SkinnedMesh).name === 'Fell') { const m = o as SkinnedMesh, a = m.geometry.attributes.position, l: number[] = []; for (let i = 0; i < a.count; i += 97) { m.getVertexPosition(i, v); weg = Math.max(weg, v.distanceTo(new Vector3().fromBufferAttribute(a, i))); l.push(v.x, v.y, v.z); } orte.push(l); } });
      assert(weg > .02, 'Das Fell steht in Bindehaltung'); pose.loese(); assert.equal(eins.boneTexture, null, 'Knochentextur nicht freigegeben'); assert.equal(frei.get(eins), 1, 'Das gemeinsame Skelett wird genau einmal freigegeben');
    }
  } finally { Skeleton.prototype.dispose = dispose; }
  assert(orte[0]!.every((x, i) => Math.abs(x - orte[1]![i]!) < 1e-6), 'Nach dem Neuaufbau steht das Fell anders');
});
