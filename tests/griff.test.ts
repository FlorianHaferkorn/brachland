/** D1327 — Griff der Hände: gerechnete Daten vollständig und menschlich, Setzen und Lösen ohne Rest. Lauf: `npx tsx tests/griff.test.ts`. */
import { readFileSync } from 'node:fs';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import DATEN from '../src/kampf/griffe.json';
import { GREIFT, baueGriff, griffgestalt, richteGelenke } from '../src/kampf/griff.js';
import { gleiteAmStiel, legeAnHeldHand } from '../src/kampf/waffenhand.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean, mehr = '') => { if (ok) gut++; else { schlecht++; console.error(`FEHLER ${name} ${mehr}`); } };
type Hand = { ort: number[]; vorn: number[]; finger: number[][] };
const griffe = DATEN.griffe as unknown as Record<string, Record<string, { r?: Hand; l?: Hand }>>;

// Beim Brachgänger liegt der Fingeransatz 11,5 cm vor dem Handgelenk (Frau 8,6): Sein Skelett hat eine lange Mittelhand (D1348).
// Daten: jede Figur, die im Kampf eine Waffe trägt, hat für jede Waffe einen Griff.
for (const f of ['w-waldlaeufer', 'w-waldlaeufer-fein', 'm-waldlaeufer', 'm-waldlaeufer-fein', 'w-bauer', 'm-bauer']) for (const w of ['klinge', 'gatterblatt', 'axt', 'einsatzaxt', 'speer', 'jagdspiess']) {
  const g = griffe[f]?.[w], zwei = !/klinge|gatter/.test(w);
  pruefe(`${f} ${w} vorhanden`, !!g?.r && !!g.l === zwei);
  for (const h of [g?.r, g?.l]) if (h) {
    pruefe(`${f} ${w} Finger`, h.finger.length === DATEN.reihe.length && h.finger.every(q => Math.abs(Math.hypot(...q) - 1) < 2e-3));
    // Mittel- und Endgelenk beugen nur, und nicht weiter, als ein Mensch kann.
    const zuWeit = DATEN.reihe.filter((n, i) => /^(index|middle|ring|pinky)_0[23]/.test(n) && (h.finger[i][0] < 0 || 2 * Math.asin(h.finger[i][0]) > 106 * Math.PI / 180));
    pruefe(`${f} ${w} Beugung`, zuWeit.length === 0, zuWeit.join(' '));
    pruefe(`${f} ${w} Stiel im Handteller`, h.ort[1] > 0.06 && h.ort[1] < (f === 'm-waldlaeufer-fein' ? 0.115 : 0.1) && Math.abs(h.ort[0]) > 0.02 && Math.abs(h.ort[0]) < 0.055, h.ort.join(' '));
  }
}

// Ein Skelett aus Ruhelagen: Arm, Hand, Finger beider Seiten.
function figur() {
  const w = new THREE.Group(), finger = (hand: THREE.Object3D, s: string) => { for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) { let e = hand; for (const i of [1, 2, 3]) { const b = new THREE.Bone(); b.name = `${f}_0${i}_${s}`; b.position.set(0, i === 1 ? 0.086 : 0.03, 0); e.add(b); e = b; } } };
  for (const s of ['l', 'r']) { const x = s === 'l' ? -0.2 : 0.2; let e: THREE.Object3D = w; for (const [n, p] of [['upperarm', [x, 1.4, 0]], ['lowerarm', [0, 0.24, 0]], ['hand', [0, 0.25, 0]]] as const) { const b = new THREE.Bone(); b.name = `${n}_${s}`; b.position.fromArray(p as unknown as number[]); e.add(b); e = b; } finger(e, s); }
  w.getObjectByName('upperarm_r')!.quaternion.setFromEuler(new THREE.Euler(-1.7, 0, 0.5)); w.getObjectByName('upperarm_l')!.quaternion.setFromEuler(new THREE.Euler(-1.7, 0, -0.5)); w.getObjectByName('lowerarm_l')!.quaternion.setFromEuler(new THREE.Euler(1.2, 0, 0));
  return w;
}
const f = figur(), axt = new THREE.Group(); legeAnHeldHand(axt); f.getObjectByName('hand_r')!.add(axt); f.updateMatrixWorld(true);
const ort0 = axt.position.clone(), knochen: THREE.Object3D[] = []; f.traverse(o => { if ((o as THREE.Bone).isBone) knochen.push(o); });
const vor = knochen.map(k => k.quaternion.clone());
pruefe('unbekannte Waffe: kein Griff', baueGriff(f, axt, 'besen', 'w-bauer') === null && axt.position.equals(ort0));
const g = baueGriff(f, axt, 'axt', 'w-waldlaeufer')!;
pruefe('Griff gebaut', !!g);
// Das linke Handgelenk an die Stiellinie bringen, 40 cm hinter der rechten; dann muss die Faust den Stiel treffen.
const stelle = (y: number, quer: number) => { g.loese(); f.updateMatrixWorld(true); const r = axt.worldToLocal(f.getObjectByName('hand_r')!.getWorldPosition(new THREE.Vector3())), z = axt.localToWorld(new THREE.Vector3(r.x + quer, r.y + y, r.z)), u = f.getObjectByName('upperarm_l')!; const s = z.clone().sub(f.getObjectByName('hand_l')!.getWorldPosition(new THREE.Vector3())); u.position.add(s); f.updateMatrixWorld(true); };
stelle(0.4, 0.05); const w1 = g.schritt(); f.updateMatrixWorld(true);
const faust = () => axt.worldToLocal(f.getObjectByName('hand_l')!.localToWorld(new THREE.Vector3().fromArray(griffe['w-waldlaeufer'].axt.l!.ort)));
pruefe('linke Faust auf der Stielachse', w1 === 1 && Math.hypot(faust().x, faust().z) < 0.004, `${w1} ${faust().toArray().map(v => v.toFixed(3))}`);
pruefe('linke Faust auf dem Stiel', faust().y > 0.1 && faust().y < 0.585, faust().y.toFixed(3));
for (let i = 0; i < 50; i++) { g.loese(); g.schritt(); }
f.updateMatrixWorld(true);
pruefe('steht der Clip, wandert nichts', Math.hypot(faust().x, faust().z) < 0.004);
stelle(0.4, GREIFT.los + 0.02); const arm = f.getObjectByName('upperarm_l')!.quaternion.clone();
pruefe('Hand weit weg: bleibt frei', g.schritt() === 0 && f.getObjectByName('upperarm_l')!.quaternion.equals(arm));
g.weg();
pruefe('gelöst: alle Knochen wie im Clip', knochen.every((k, i) => k.quaternion.angleTo(vor[i]) < 1e-6));
pruefe('gelöst: Waffe wie vorher', axt.position.distanceTo(ort0) < 1e-9);

// Gelenke der Männer: Drehpunkt verschoben, Haut in Ruhe unverändert.
const m = figur(), b: THREE.Bone[] = []; m.traverse(o => { if ((o as THREE.Bone).isBone) b.push(o as THREE.Bone); });
const geo = new THREE.BufferGeometry(), netz = new THREE.SkinnedMesh(geo); m.updateMatrixWorld(true); m.add(netz); netz.bind(new THREE.Skeleton(b), new THREE.Matrix4());
const punkt = (k: THREE.Bone) => new THREE.Vector3(0.21, 1.3, 0.1).applyMatrix4(netz.skeleton.boneInverses[b.indexOf(k)]).applyMatrix4(k.matrixWorld);
const alt = b.map(punkt); richteGelenke(m, 'm-bauer'); m.updateMatrixWorld(true);
pruefe('Haut bleibt in Ruhe', b.every((k, i) => punkt(k).distanceTo(alt[i]) < 1e-4));
pruefe('Drehpunkt verschoben', m.getObjectByName('middle_01_r')!.position.distanceTo(new THREE.Vector3(0, 0.086, 0)) > 0.003);
// D1348: Die feinen Figuren sind auf ihr Skelett gebaut. Ein Ausgleich verschöbe dort richtige Gelenke um 2 bis 4 cm.
{
  const p = figur(), stelle = p.getObjectByName('middle_01_r')!.position.clone(); richteGelenke(p, griffgestalt('/figuren/held/m-waldlaeufer-fein.glb'));
  pruefe('feiner Brachgänger: Gelenke bleiben', p.getObjectByName('middle_01_r')!.position.equals(stelle) && !!griffe['m-waldlaeufer-fein'] && !('m-waldlaeufer-fein' in DATEN.gelenke));
}
pruefe('Einbau: Spielfigur und Gegner', /baueGriff\(scene/.test(readFileSync('src/scenes/RegionsSzene.tsx', 'utf8')) && /baueGriff\(obj/.test(readFileSync('src/kampf/Kampfplatz.tsx', 'utf8')));

// Alle Axt- und Speerclips an beiden Spielfiguren: Die linke Faust bleibt auf dem Stiel, das Handgelenk in den ruhigen Haltungen gerade.
{
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const clips = (await io.read('public/figuren/held/held-clips.glb')).getRoot().listAnimations();
  for (const [datei, gestalt] of [['w-waldlaeufer-fein', 'w-waldlaeufer-fein'], ['m-waldlaeufer-fein', 'm-waldlaeufer-fein'], ['m-waldlaeufer', 'm-waldlaeufer']]) {
    const k = new Map<string, THREE.Object3D>();
    const baue = (n: Node): THREE.Object3D => { const o = new THREE.Object3D(); o.name = n.getName(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); k.set(o.name, o); for (const c of n.listChildren()) o.add(baue(c)); return o; };
    const p = baue((await io.read(`public/figuren/held/${datei}.glb`)).getRoot().listNodes().find(n => n.getName() === 'pelvis')!), hand = k.get('hand_l')!;
    for (const art of ['axt', 'speer']) {
      const w = new THREE.Group(); legeAnHeldHand(w); k.get('hand_r')!.add(w); const griff = baueGriff(p, w, art, gestalt)!, ort = griffe[gestalt][art].l!.ort;
      let ab = 0, wo = '', knick = 0;
      for (const c of clips) {
        if (!c.getName().startsWith(art === 'axt' ? 'Axt' : 'Speer')) continue;
        const spuren = c.listChannels().filter(s => s.getTargetPath() === 'rotation' && k.has(s.getTargetNode()!.getName())).map(s => ({ o: k.get(s.getTargetNode()!.getName())!, z: [...s.getSampler()!.getInput()!.getArray()!], w: s.getSampler()!.getOutput()! }));
        const ende = Math.max(...spuren.map(s => s.z.at(-1)!)), A = new THREE.Quaternion(), B = new THREE.Quaternion();
        for (let i = 0; i <= 40; i++) {
          const t = ende * i / 40;
          griff.loese();
          for (const s of spuren) {
            const b = Math.max(0, s.z.findIndex(z => z >= t) < 0 ? s.z.length - 1 : s.z.findIndex(z => z >= t)), a = Math.max(0, b - 1), u = b > a ? Math.min(1, (t - s.z[a]) / (s.z[b] - s.z[a])) : 0;
            s.o.quaternion.copy(A.fromArray(s.w.getElement(a, [])).slerp(B.fromArray(s.w.getElement(b, [])), u));
          }
          p.updateMatrixWorld(true);
          if (art === 'axt') gleiteAmStiel(w, k.get('hand_r')!, hand, 0.58, GREIFT);
          griff.schritt(); p.updateMatrixWorld(true);
          const o = w.worldToLocal(hand.localToWorld(new THREE.Vector3().fromArray(ort))), d = Math.hypot(o.x, o.z);
          if (d > ab) { ab = d; wo = c.getName(); }
          if (/Stand/.test(c.getName())) { const h = hand.getWorldPosition(new THREE.Vector3()), e = k.get('lowerarm_l')!.getWorldPosition(new THREE.Vector3()); knick = Math.max(knick, h.clone().sub(e).angleTo(k.get('middle_01_l')!.getWorldPosition(new THREE.Vector3()).sub(h)) * 180 / Math.PI); }
        }
      }
      pruefe(`${gestalt} ${art}: linke Faust in jedem Clip am Stiel`, ab > 0 && ab < 0.015, `${(ab * 100).toFixed(1)} cm in ${wo}`);
      pruefe(`${gestalt} ${art}: Handgelenk im Stand gerade`, knick < 25, `${knick.toFixed(0)}°`);
      griff.weg(); w.removeFromParent();
    }
  }
}

console.log(`${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
