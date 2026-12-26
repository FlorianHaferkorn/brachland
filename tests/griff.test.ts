/** D1327 — Griff der Hände: gerechnete Daten vollständig und menschlich, Setzen und Lösen ohne Rest. Lauf: `npx tsx tests/griff.test.ts`. */
import { readFileSync } from 'node:fs';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import DATEN from '../src/kampf/griffe.json';
import { anschlag } from '../src/kampf/abflammgeraet.js';
import { GREIFT, baueGeraethalt, baueGriff, griffgestalt, richteGelenke } from '../src/kampf/griff.js';
import { gleiteAmStiel, legeAnHeldHand } from '../src/kampf/waffenhand.js';

/** Blickrichtung aus den Schultern: links nach rechts, dazu nach vorn (−Z bei Blick 0). */
const blickAusSchultern = (l: THREE.Vector3, r: THREE.Vector3) => Math.atan2(-(r.z - l.z), r.x - l.x);
let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean, mehr = '') => { if (ok) gut++; else { schlecht++; console.error(`FEHLER ${name} ${mehr}`); } };
type Haltung = { ort: number[]; vorn: number[]; finger: number[][] }; type Hand = Haltung & { quer?: Haltung };
const griffe = DATEN.griffe as unknown as Record<string, Record<string, { r?: Hand; l?: Hand }>>;

// Beim Brachgänger liegt der Fingeransatz 11,5 cm vor dem Handgelenk (Frau 8,6): Sein Skelett hat eine lange Mittelhand (D1348).
// Daten: jede Figur, die im Kampf eine Waffe trägt, hat für jede Waffe einen Griff.
for (const f of ['w-waldlaeufer', 'w-waldlaeufer-fein', 'm-waldlaeufer', 'm-waldlaeufer-fein', 'w-bauer', 'm-bauer']) for (const w of ['klinge', 'gatterblatt', 'axt', 'einsatzaxt', 'speer', 'jagdspiess']) {
  const g = griffe[f]?.[w], zwei = !/klinge|gatter/.test(w);
  pruefe(`${f} ${w} vorhanden`, !!g?.r && !!g.l === zwei);
  // D1329/D1351: Je Hand zwei Lagen, Stiel fast quer und schräg entlang der Knöchel; dazwischen blendet `griff.ts`.
  for (const h of [g?.r, g?.l]) if (h) { const n = (v?: number[]) => Math.asin(v?.[1] ?? 0) * 180 / Math.PI; pruefe(`${f} ${w} quer und schräg`, Math.abs(n(h.quer?.vorn) - 4) < 3 && n(h.vorn) > 18 && n(h.vorn) < 32, `${n(h.quer?.vorn).toFixed(0)} ${n(h.vorn).toFixed(0)}`); }
  for (const h of [g?.r, g?.l, g?.r?.quer, g?.l?.quer]) if (h) {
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
/** Mitte der Faust im Raum der Waffe, je Hand; der Griff mischt zwischen beiden Lagen, gezählt wird die nächste Stelle dazwischen. */
const mitte = (waffe: THREE.Object3D, hand: THREE.Object3D, h: Hand) => { let b = new THREE.Vector3(9, 9, 9); for (let i = 0; i <= 10; i++) { const o = waffe.worldToLocal(hand.localToWorld(new THREE.Vector3().fromArray(h.quer!.ort).lerp(new THREE.Vector3().fromArray(h.ort), i / 10))); if (Math.hypot(o.x, o.z) < Math.hypot(b.x, b.z)) b = o; } return b; };
const faust = () => mitte(axt, f.getObjectByName('hand_l')!, griffe['w-waldlaeufer'].axt.l!);
pruefe('linke Faust auf der Stielachse', w1 === 1 && Math.hypot(faust().x, faust().z) < 0.004, `${w1} ${faust().toArray().map(v => v.toFixed(3))}`);
pruefe('linke Faust auf dem Stiel', faust().y > 0.1 && faust().y < 0.585, faust().y.toFixed(3));
for (let i = 0; i < 50; i++) { g.loese(); g.schritt(); }
f.updateMatrixWorld(true);
pruefe('steht der Clip, wandert nichts', Math.hypot(faust().x, faust().z) < 0.004);
{ // Mit Zwischenknochen im Unterarm (figuren, `unterarm.ts`) bleibt dessen Drehung ihnen; die Hand steht in beiden Fällen gleich.
  const u = f.getObjectByName('lowerarm_l')!, h = f.getObjectByName('hand_l')!, z = new THREE.Bone(); z.name = 'unterarm_ende_l';
  g.loese(); g.schritt(); f.updateMatrixWorld(true); const ohne = u.quaternion.clone(), handOhne = h.getWorldQuaternion(new THREE.Quaternion());
  u.add(z); g.loese(); g.schritt(); f.updateMatrixWorld(true);
  const achse = h.position.clone().normalize(), d = ohne.clone().invert().multiply(u.quaternion), quer = Math.hypot(...[d.x, d.y, d.z].map((v, i) => v - (d.x * achse.x + d.y * achse.y + d.z * achse.z) * achse.getComponent(i)));
  pruefe('Zwischenknochen: Unterarm dreht nur um sich weniger', quer < 1e-3 && ohne.angleTo(u.quaternion) > 0.01 && handOhne.angleTo(h.getWorldQuaternion(new THREE.Quaternion())) < 1e-3, `${quer.toFixed(4)} ${ohne.angleTo(u.quaternion).toFixed(3)}`);
  z.removeFromParent(); g.loese(); g.schritt(); f.updateMatrixWorld(true);
}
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
    // Wie im Spiel an den feinen Figuren: Zwischenknochen im Unterarm (`spieler/unterarm.ts` von figuren) nehmen die Drehung der Hand auf.
    for (const s of ['r', 'l']) { const z = new THREE.Bone(); z.name = `unterarm_ende_${s}`; k.get(`lowerarm_${s}`)!.add(z); }
    /** Handgelenk, Grad: Beugung und Seitknick der Hand gegen den Unterarm. */
    const gelenk = (s: 'l' | 'r') => {
      const h = k.get(`hand_${s}`)!, qi = h.getWorldQuaternion(new THREE.Quaternion()).invert(), o = (n: string) => h.worldToLocal(k.get(`${n}_${s}`)!.getWorldPosition(new THREE.Vector3()));
      const F = o('middle_01').normalize(), I = o('index_01').sub(o('pinky_01')); I.addScaledVector(F, -I.dot(F)).normalize();
      const u = h.getWorldPosition(new THREE.Vector3()).sub(k.get(`lowerarm_${s}`)!.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(qi);
      return [Math.abs(Math.atan2(u.dot(new THREE.Vector3().crossVectors(F, I)), u.dot(F))), Math.abs(Math.asin(u.dot(I)))].map(v => v * 180 / Math.PI);
    };
    for (const art of ['klinge', 'axt', 'speer']) {
      const w = new THREE.Group(); legeAnHeldHand(w); k.get('hand_r')!.add(w); const griff = baueGriff(p, w, art, gestalt)!, G = griffe[gestalt][art], haende = (G.l ? ['r', 'l'] : ['r']) as ('r' | 'l')[];
      const becken = k.get('pelvis')!, brust = k.get('spine_03')!; let eng = 9, engWo = '', seite = 1;
      /** Abstand der Schaftmitte von der Achse des Rumpfs, auf der Seite, auf der der Schaft im Clip liegt. */
      const vorRumpf = (neu: boolean) => {
        const a = becken.getWorldPosition(new THREE.Vector3()), n = brust.getWorldPosition(new THREE.Vector3()).sub(a).normalize().cross(new THREE.Vector3(0, 1, 0).applyQuaternion(w.getWorldQuaternion(new THREE.Quaternion()))).normalize(), d = w.getWorldPosition(new THREE.Vector3()).sub(a).dot(n);
        if (neu) seite = Math.sign(d); return d * seite;
      };
      /** Drehung des Oberarms um seine Länge gegen den hängenden Arm, der auf kürzestem Weg dorthin geschwenkt ist, Grad. */
      const verdreht = (s: 'l' | 'r') => {
        const x = s === 'l' ? 1 : -1, arm = new THREE.Vector3(x * 0.44, 0.9, 0).normalize(), innen = new THREE.Vector3(x * 0.9, -0.44, 0).normalize(), q = k.get(`upperarm_${s}`)!.quaternion;
        const jetzt = k.get(`lowerarm_${s}`)!.position.clone().normalize().applyQuaternion(q); return new THREE.Vector3(0, 0, 1).applyQuaternion(q).angleTo(innen.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(arm, jetzt))) * 180 / Math.PI;
      };
      const schulter = { r: 0, l: 0 };
      const letzte = { r: new THREE.Quaternion(), l: new THREE.Quaternion() }; let spruenge = 0;
      const ab = { r: 0, l: 0 }, wo = { r: '', l: '' }, stand = { r: 0, l: 0 }, beuge: Record<string, number[]> = { r: [], l: [] }; let dreht = 0, abstand = 0;
      for (const c of clips) {
        if (!c.getName().startsWith({ klinge: 'Klinge_', axt: 'Axt', speer: 'Speer' }[art]!) || /Klinge_U|Trage/.test(c.getName())) continue;
        const spuren = c.listChannels().filter(s => s.getTargetPath() === 'rotation' && k.has(s.getTargetNode()!.getName())).map(s => ({ o: k.get(s.getTargetNode()!.getName())!, z: [...s.getSampler()!.getInput()!.getArray()!], w: s.getSampler()!.getOutput()! }));
        const ende = Math.max(...spuren.map(s => s.z.at(-1)!)), A = new THREE.Quaternion(), B = new THREE.Quaternion(), N = Math.round(ende * 60), steht = /Stand/.test(c.getName());
        // Zwanzig Bilder Anlauf im ersten Bild: Im Spiel blendet der Übergang, hier springt der Clip.
        for (let i = -20; i <= N; i++) {
          const t = ende * Math.max(0, i) / N;
          griff.loese();
          for (const s of spuren) {
            const b = Math.max(0, s.z.findIndex(z => z >= t) < 0 ? s.z.length - 1 : s.z.findIndex(z => z >= t)), a = Math.max(0, b - 1), u = b > a ? Math.min(1, (t - s.z[a]) / (s.z[b] - s.z[a])) : 0;
            s.o.quaternion.copy(A.fromArray(s.w.getElement(a, [])).slerp(B.fromArray(s.w.getElement(b, [])), u));
          }
          p.updateMatrixWorld(true);
          if (art === 'axt') gleiteAmStiel(w, k.get('hand_r')!, hand, 0.58, GREIFT);
          p.updateMatrixWorld(true); const vorQ = w.getWorldQuaternion(new THREE.Quaternion());
          const clipD = vorRumpf(true); griff.schritt(); p.updateMatrixWorld(true); if (i < 0) continue;
          if (art === 'speer') { const m = vorRumpf(false) - Math.min(0.235, clipD); if (m < eng) { eng = m; engWo = `${c.getName()} ${t.toFixed(2)} s, ${(vorRumpf(false) * 100).toFixed(0)} statt ${(clipD * 100).toFixed(0)} cm`; } }
          dreht = Math.max(dreht, w.getWorldQuaternion(new THREE.Quaternion()).angleTo(vorQ) * 180 / Math.PI);
          for (const s of haende) { const q = k.get(`hand_${s}`)!.quaternion; if (i > 0 && q.angleTo(letzte[s]) > Math.PI / 2) spruenge++; letzte[s].copy(q); }
          for (const s of haende) {
            const o = mitte(w, k.get(`hand_${s}`)!, G[s]!), d = Math.hypot(o.x, o.z), [b, q] = gelenk(s);
            if (d > ab[s]) { ab[s] = d; wo[s] = c.getName(); }
            if (steht) { stand[s] = Math.max(stand[s], b, q); schulter[s] = Math.max(schulter[s], verdreht(s)); } if (/Hieb|Schwer|Quer|Stoss|Weit|Stich/.test(c.getName())) beuge[s].push(b);
          }
          if (steht && G.l) abstand = Math.abs(mitte(w, k.get('hand_l')!, G.l).y - mitte(w, k.get('hand_r')!, G.r!).y);
        }
      }
      pruefe(`${gestalt} ${art}: Richtung der Waffe bleibt`, dreht < 0.1, `${dreht.toFixed(2)}°`);
      // Der alte Männerkörper (`?heldfein=0`) erreicht den Speer im Lauf für einzelne Bilder nicht ganz, seit der Schaft vor der Jacke bleibt (D1330).
      for (const s of haende) {
        pruefe(`${gestalt} ${art} ${s}: Faust in jedem Clip auf dem Stiel`, ab[s] < (gestalt === 'm-waldlaeufer' && art === 'speer' ? 0.04 : 0.02), `${(ab[s] * 100).toFixed(1)} cm in ${wo[s]}`);
        pruefe(`${gestalt} ${art} ${s}: Handgelenk im Stand in menschlichen Grenzen`, stand[s] < 40, `${stand[s].toFixed(0)}°`);
        // Beugen kann ein Handgelenk 70 bis 80°. Neun von zehn Bildern der Schläge bleiben darunter; vor D1329 waren es rechts bis 177°.
        const l = beuge[s].sort((x, y) => x - y), q9 = l[Math.floor(l.length * 0.9)]; pruefe(`${gestalt} ${art} ${s}: Handgelenk in den Schlägen`, q9 < 70, `${q9.toFixed(0)}°`);
      }
      // Vor D1330 schlug der Ellbogen am fast gestreckten Arm in einem Bild auf die andere Seite, und Ärmel und Hand sprangen mit (Axt: 11 bis 14 Bilder). An der Axt bleiben einzelne im schnellsten Schwung.
      pruefe(`${gestalt} ${art}: Hand schlägt am Unterarm nicht um`, spruenge <= (art === 'axt' ? gestalt === 'm-waldlaeufer' ? 10 : 4 : 2), `${spruenge} Bilder über 90°`);
      for (const s of haende) pruefe(`${gestalt} ${art} ${s}: Oberarm im Stand nicht in der Schulter verdreht`, schulter[s] < 45, `${schulter[s].toFixed(0)}°`);
      if (art === 'speer') pruefe(`${gestalt} speer: Schaft bleibt vor der Jacke`, eng > -0.085, `${(eng * 100).toFixed(1)} cm, ${engWo}`);
      if (art === 'speer') pruefe(`${gestalt} speer: Fäuste schulterbreit auseinander`, abstand > 0.45 && abstand < 0.75, `${abstand.toFixed(2)} m`);
      griff.weg(); w.removeFromParent();
    }
    // D1380: linke Hand am Pistolengriff des Abflammgeräts, im Clip und im Anschlag, den das Spiel nimmt.
    {
      const halt = baueGeraethalt(p, gestalt)!, c = clips.find(a => a.getName() === 'Geraet_Blasebalg')!, dreher = new THREE.Group(); dreher.add(p);
      const spuren = c.listChannels().filter(s => s.getTargetPath() === 'rotation' && k.has(s.getTargetNode()!.getName())).map(s => ({ o: k.get(s.getTargetNode()!.getName())!, z: [...s.getSampler()!.getInput()!.getArray()!], w: s.getSampler()!.getOutput()! }));
      let ab = 0, knick = 0, seit = 0, fern = 0; const q = new THREE.Quaternion(), ort = new THREE.Vector3(), G = griffe[gestalt].einsatzaxt.l!, g = new THREE.Object3D();
      const vorher = spuren.map(s => s.o.quaternion.clone());
      for (let i = -20; i <= 60; i++) {
        halt.loese(); for (const s of spuren) { const t = Math.max(0, i) / 60 * s.z.at(-1)!, b = Math.max(1, s.z.findIndex(z => z >= t)); s.o.quaternion.fromArray(s.w.getElement(b, [])); }
        p.updateMatrixWorld(true);
        const l = k.get('upperarm_l')!.getWorldPosition(new THREE.Vector3()), r = k.get('upperarm_r')!.getWorldPosition(new THREE.Vector3()), blick = blickAusSchultern(l, r);
        for (const senke of [-0.7, -0.16, 0.15]) { anschlag(ort, q, halt.schulter(new THREE.Vector3()), halt.arm(), blick, senke); halt.loese(); for (let n = 0; n < (i < 0 ? 4 : 6); n++) { halt.schritt(ort, q, 1); if (n < 5) halt.loese(); }
          p.updateMatrixWorld(true); if (i < 0) continue;
          g.position.copy(ort); g.quaternion.copy(q); g.updateMatrixWorld(true); const o = mitte(g, hand, G), m = gelenk('l'); ab = Math.max(ab, o.length()); knick = Math.max(knick, m[0]); seit = Math.max(seit, m[1]); fern = Math.max(fern, halt.messe().weit / halt.messe().reicht); }
      }
      pruefe(`${gestalt} Abflammgerät: Faust um die Griffmitte`, ab < 0.012, `${(ab * 100).toFixed(1)} cm`);
      pruefe(`${gestalt} Abflammgerät: Handgelenk`, knick < 45 && seit < 30, `Beugung ${knick.toFixed(0)}°, seitlich ${seit.toFixed(0)}°`);
      pruefe(`${gestalt} Abflammgerät: Arm nicht durchgestreckt`, fern < 0.97, fern.toFixed(2));
      halt.loese(); spuren.forEach((s, i) => s.o.quaternion.copy(vorher[i])); p.removeFromParent(); p.updateMatrixWorld(true);
      console.log(`  ${gestalt} Gerät: Faust ${(ab * 1000).toFixed(0)} mm, Beugung ${knick.toFixed(0)}°, seitlich ${seit.toFixed(0)}°, Arm ${(fern * 100).toFixed(0)} %`);
    }
  }
}

console.log(`${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
