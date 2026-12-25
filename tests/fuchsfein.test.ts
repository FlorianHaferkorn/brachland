/**
 * D980–D991: Spürfuchs als Marionette (`?tierfein=1`) am Zielbild g150-spuerfuchs-studie-06. Geprüft wird das verformte Netz in der Schritthaltung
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

test('Nur Fell und Haar tragen das Streulicht, Geflecht nicht', () => {
  const an: string[] = []; modell.scene.traverse(o => { const m = (o as SkinnedMesh).material as { name: string; userData: { streulicht?: number[] } } | undefined; if (m?.userData.streulicht) { assert.equal(m.userData.streulicht.length, 2); an.push(m.name); } });
  assert.deepEqual([...new Set(an)].sort(), ['Fell', 'Fell_fern', 'Haare']);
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
