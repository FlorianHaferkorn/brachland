/**
 * D1690 · node --import tsx tools/schneiderei/einkleiden.mjs .cache/schneiderei/tragbar-r6
 * Alle Längen in m. Stand und Ruhelage im Binderaum des Spiels (vorn −Z).
 * Der Schneider sieht die Figur um Y um 180° gedreht, siehe koerper.mjs.
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BAUTEN, baueHaltung, leseBindung, menschlicheMasse } from '../../src/spieler/koerpermass.ts';
import { ausputz } from './ausputz.mjs';
import { zugausgleich } from './zugausgleich.mjs';
import { drehtMit } from '../../src/spieler/unterarm.ts';

const ORT = '.cache/schneiderei', HELD = 'public/figuren/held/', BAU = 'foersterSchneider';
const TEILE = ['hemd', 'weste', 'hose'];
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
export const bereit = Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
export const knoten = (d, name) => d.getRoot().listNodes().find(n => n.getName() === name && n.getMesh());
export const netz = (d, name) => knoten(d, name).getMesh().listPrimitives()[0];
const zahl = p => p.getIndices().getCount() / 3;
export const vektor = (a, i) => new T.Vector3().fromArray(a.getElement(i, []));
const drehe = p => p.set(-p.x, p.y, -p.z);
const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const addiere = (m, g, f) => { for (const [b, w] of g) m.set(b, (m.get(b) ?? 0) + f * w); };

export function normiere(g) {
  const beste = [...g].filter(([, w]) => w > 1e-8).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const summe = beste.reduce((s, [, w]) => s + w, 0);
  assert(summe > 0 && Number.isFinite(summe), 'Keine gültige Bindung');
  return beste.map(([b, w]) => [b, w / summe]);
}

// Der Körperexport ab D1690 führt die MPFB-Gewichte in derselben Eckenfolge.
// Beim älteren Stand mit nur zwei Formzielen die Bindung der vorhandenen
// Spielfigur auf die Körperfläche übertragen. Kein Zugriff aufs Blender-Profil.
async function hautquelle(gelenke, rig, kleid) {
  const d = await io.read(join(ORT, 'koerper.glb')), p = netz(d, 'Förster');
  const I = p.getIndices().getArray(), A = p.getAttribute('POSITION'), S = p.listTargets()[0].getAttribute('POSITION');
  const P = Array.from({ length: A.getCount() }, (_, i) => drehe(vektor(A, i).add(vektor(S, i))));
  const { gewichte } = p.getExtras();
  if (gewichte) {
    const namen = new Set(gelenke.map(b => b.getName()));
    assert(gewichte.length === P.length && gewichte.every(g => g.every(([b]) => namen.has(b))));
    return { P, I, G: gewichte.map(normiere) };
  }
  console.log('Körper ohne Gewichtsfeld. Übertrage die Bindung aus m-foerster-fein auf die Standhaut.');
  const ort = kleid.getAttribute('POSITION'), J = kleid.getAttribute('JOINTS_0'), W = kleid.getAttribute('WEIGHTS_0');
  const Q = Array.from({ length: ort.getCount() }, (_, i) => vektor(ort, i));
  const G = Q.map((_, i) => {
    const j = J.getElement(i, []);
    return normiere(W.getElement(i, []).map((w, k) => [gelenke[j[k]].getName(), w]));
  });
  const m = rig.ziehe(Q, G), suche = hautsuche({ P: Q.map((_, i) => m.getVertexPosition(i, new T.Vector3())),
    I: kleid.getIndices().getArray(), G });
  const g = baum(P, I).geometry;
  g.computeVertexNormals();
  return { P, I, G: P.map((q, i) => suche(q, vektorNormal(i), () => true)) };
  function vektorNormal(i) { return new T.Vector3().fromBufferAttribute(g.attributes.normal, i); }
}

function baum(P, I) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P.flatMap(p => p.toArray()), 3));
  g.setIndex(Array.from(I));
  return new MeshBVH(g, { indirect: true });
}

// Kürzester Abstand zur Fläche, nicht zur nächsten Ecke. Keine Übernahme
// durch die abgewandte Seite des Arms hindurch. Bei umgelegten Kanten gilt
// die anatomisch passende Fläche bei umgekehrter Stoffnormalen.
export function hautsuche({ P, I, G }) {
  const bvh = baum(P, I), ort = new T.Vector3(), n = new T.Vector3(), bary = new T.Vector3();
  return (p, normal, erlaubt) => {
    let abstand = Infinity, beste;
    for (const richtung of [1, -1]) {
      bvh.shapecast({
        boundsTraverseOrder: box => box.distanceToPoint(p),
        intersectsBounds: (_, __, d) => d < abstand,
        intersectsTriangle: (t, i) => {
          if (richtung * t.getNormal(n).dot(normal) < 0) return;
          const d = t.closestPointToPoint(p, ort).distanceTo(p);
          if (d >= abstand || !t.getBarycoord(ort, bary)) return;
          const anteile = new Map();
          for (let k = 0; k < 3; k++) addiere(anteile, G[I[3 * i + k]], bary.getComponent(k));
          const passend = [...anteile].filter(([b]) => erlaubt(b));
          if (passend.reduce((s, [, w]) => s + w, 0) < .15) return;
          abstand = d;
          beste = normiere(passend);
        },
      });
      if (beste && abstand < .085) break;
    }
    assert(beste, 'Kein passender Hautpunkt bei ' + p.toArray());
    return beste;
  };
}

function bezirk(name, p) {
  const s = p.x < 0 ? 'l' : 'r';
  if (/guertel|schnalle|hose-bund/.test(name)) return 'bund';
  if (name.startsWith('hose')) {
    if (name.endsWith('-p')) return 'bein_l';
    if (name.endsWith('-m')) return 'bein_r';
    if (name.endsWith('schlitzleiste')) return 'bund';
    return 'bein_' + s;
  }
  if (/kragen|steg/.test(name)) return 'kragen';
  // Der exportierte Übertritt teilt sein Netz mit den Manschettenkanten.
  if (/manschette/.test(name) && Math.abs(p.x) > .16 && p.y < 1.03) return 'hand_' + s;
  if (/aermel/.test(name)) return 'arm_' + s;
  return 'rumpf';
}

function regel(zonen, p) {
  const s = p.x < 0 ? 'l' : 'r', arm = 'arm_' + s, schulter = 'clavicle_' + s;
  // Gemeinsame Schulterkante beider Bahnen nur am Schlüsselbein. Das
  // vermeidet zwei verschiedene Bewegungen derselben Nahtmarke.
  if (zonen.has('bund')) return ['pelvis'];
  if (zonen.has('hand_' + s)) return ['lowerarm_' + s];
  if (zonen.has('kragen')) return ['neck_01', 'spine_03'];
  if (zonen.has(arm)) return zonen.has('rumpf') ? [schulter] : [schulter, 'upperarm_' + s, 'lowerarm_' + s];
  if (zonen.has('bein_l') && zonen.has('bein_r')) return ['pelvis'];
  for (const seite of ['l', 'r']) if (zonen.has('bein_' + seite)) return ['pelvis', 'thigh_' + seite, 'calf_' + seite];
  return p.y < 1.15 ? ['pelvis', 'spine_01', 'spine_02', 'spine_03'] : ['pelvis', 'spine_02', 'spine_03', schulter];
}

// Gewichtsgefälle in beiden Flächenrichtungen dämpfen. Ein winziger
// Wechsel quer zur langen Kante eines sehr schmalen Dreiecks kann beim
// Heben des Arms viel mehr scheren als die Kantenlängen erkennen lassen.
// Die Projektionen mindern den Gradienten jeder Gelenkfunktion in 1/m.
// Setzungen für die Übergangsbreite, keine Dehnungsgarantie.
function glaetteGefalle(teile, naht) {
  const bedingungen = [];
  // Am Hals läuft die Knopfleiste auf null Dicke aus, dort liegen Ecken aufeinander (Wirt: 16 von 1269, D1767). Höchstens 1,5 % je Teil.
  for (const t of teile) {
    if (/knopf|knoepfe/.test(t.name)) continue;
    const I = []; for (let i = 0; i < t.I.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => t.punkte[t.I[i + k]].p); if (b.clone().sub(a).cross(c.clone().sub(a)).length() > 1e-12) I.push(t.I[i], t.I[i + 1], t.I[i + 2]); }
    const leer = (t.I.length - I.length) / 3; if (!leer) continue;
    assert(leer <= t.I.length / 3 * .015, `${leer} entartete Dreiecke in ${t.name}`);
    console.log('Entartet und entfernt', t.name, leer); t.I = I;
  }
  for (const e of naht.values()) e.w = new Map(e.b.map(k => [k, new Map(e.g).get(k) ?? 0]));
  for (const t of teile) {
    if (/knopf|knoepfe/.test(t.name)) continue;
    for (let i = 0; i < t.I.length; i += 3) {
      const e = [t.punkte[t.I[i]], t.punkte[t.I[i + 1]], t.punkte[t.I[i + 2]]];
      const u = e[1].p.clone().sub(e[0].p), v = e[2].p.clone().sub(e[0].p);
      const b = u.length(), l = v.dot(u.normalize()), h = v.addScaledVector(u, -l).length();
      assert(b * h > 0, 'Entartetes Dreieck ' + t.name);
      for (const k of new Set(e.flatMap(a => [...a.w.keys()]))) {
        const frei = e.map(a => a.w.size > 1 && a.w.has(k));
        if (!frei.some(Boolean)) continue;
        const grenze = /arm|clavicle/.test(k) ? 6 : /pelvis|thigh|calf/.test(k) ? 5 : 6;
        bedingungen.push({ e, b, l, h, k, frei, grenze });
      }
    }
  }
  const d = [0, 0, 0];
  for (let r = 0; r < 72; r++) {
    for (const { e, b, l, h, k, frei, grenze } of bedingungen) {
      const a = e[0].w.get(k) ?? 0;
      const x = ((e[1].w.get(k) ?? 0) - a) / b;
      const y = ((e[2].w.get(k) ?? 0) - a - l * x) / h;
      const laenge = Math.sqrt(x * x + y * y);
      if (laenge <= grenze) continue;
      d[2] = y / h;
      d[1] = (x - d[2] * l) / b;
      d[0] = -d[1] - d[2];
      let summe = 0;
      for (let j = 0; j < 3; j++) if (frei[j]) summe += d[j] * d[j];
      if (!summe) continue;
      const faktor = (laenge - grenze) * laenge / summe;
      for (let j = 0; j < 3; j++) if (frei[j]) {
        const w = e[j].w;
        w.set(k, T.MathUtils.clamp(w.get(k) - faktor * d[j], 0, 1));
      }
    }
    for (const e of naht.values()) if (e.w.size > 1) {
      let summe = 0;
      for (const w of e.w.values()) summe += w;
      if (!summe) e.w = new Map(e.g);
      else for (const [k, w] of e.w) e.w.set(k, w / summe);
    }
  }
  for (const e of naht.values()) e.g = normiere(e.w);
}

// Große Hebel verlangen einen stetigen Übergang. Den Verlauf entlang
// der Glieder vorgeben, mit der lokalen Bindung der Haut verfeinern.
// Stützstellen in m aus der Standhaltung (masse.json und Skelett).
function fuehre(e) {
  const { x, y } = e.p, [a, b, c, d] = e.b;
  if (!b) return;
  const anteile = new Map();
  if (b.startsWith('upperarm')) {
    const oben = T.MathUtils.clamp((y - 1.07) / .20, 0, 1);
    const unten = T.MathUtils.clamp((1.23 - y) / .24, 0, 1);
    anteile.set(a, oben).set(b, 1 - oben - unten).set(c, unten);
  } else if (b.startsWith('thigh')) {
    const becken = T.MathUtils.clamp((y - .68) / .34, 0, 1);
    const knie = T.MathUtils.clamp((.69 - y) / .30, 0, 1);
    anteile.set(a, becken).set(b, 1 - becken - knie).set(c, knie);
  } else if (a === 'neck_01') {
    const hals = stufe(1.43, 1.565, y);
    anteile.set(a, hals).set(b, 1 - hals);
  } else if (b === 'spine_01') {
    const f = stufe(1.025, 1.28, y);
    anteile.set(a, 1 - f).set(c, f);
  } else {
    const brust = T.MathUtils.clamp((y - 1.04) / .36, 0, 1);
    const schulter = stufe(.07, .16, Math.abs(x + .013)) * stufe(1.11, 1.29, y);
    const mitte = brust * (1 - brust);
    anteile.set(a, (1 - brust - mitte) * (1 - schulter)).set(b, 2 * mitte * (1 - schulter))
      .set(c, (brust - mitte) * (1 - schulter)).set(d, schulter);
  }
  addiere(anteile, e.g, .12);
  e.g = normiere(anteile);
}

// Die Weste sitzt auf dem Hemd. Die Abbildung wird vor dem Ausschneiden
// erstellt, damit auch die verdeckten Bahnen die Bewegung bestimmen.
function unterlage(teile) {
  const P = [], I = [], G = [];
  for (const t of teile) if (/^hemd-(vorderteil|ruecken|passe|kragen|steg)/.test(t.name)) {
    for (const i of t.I) I.push(P.length + i);
    P.push(...t.P);
    for (const e of t.punkte) G.push(e.g);
  }
  return I.length ? hautsuche({ P, I, G }) : null;
}

export function uebertrage(teile, haut, rig, frei = 42000, reserve = .025) {
  const suche = hautsuche(haut), naht = new Map();
  for (const t of teile) {
    t.punkte = t.P.map((p, i) => {
      const id = t.art + p.toArray().map(x => Math.round(x * 1e6)).join('/');
      if (!naht.has(id)) naht.set(id, { p, n: t.N[i], zonen: new Set(), nachbarn: new Set() });
      const e = naht.get(id);
      e.zonen.add(bezirk(t.name, p));
      return e;
    });
    for (let i = 0; i < t.I.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = t.punkte[t.I[i + k]], b = t.punkte[t.I[i + (k + 1) % 3]];
      a.nachbarn.add(b); b.nachbarn.add(a);
    }
  }
  for (const e of naht.values()) {
    e.b = regel(e.zonen, e.p);
    e.g = e.b.length === 1 ? [[e.b[0], 1]] : suche(e.p, e.n, b => e.b.includes(b));
    // Zwischen Schritt und Bund läuft der Beckenanteil auf eins zu.
    if ([...e.zonen].some(z => z.startsWith('bein_'))) {
      const f = stufe(.835, 1, e.p.y), m = new Map([['pelvis', f]]);
      addiere(m, e.g, 1 - f); e.g = normiere(m);
    }
  }
  const schnittmodell = teile.some(t => t.name === 'hemd-passe');
  if (schnittmodell) for (const e of naht.values()) fuehre(e);
  // Diffusion über wirkliche Nähte, nicht quer durch den engen Achselspalt.
  for (let r = 0; r < 14; r++) {
    for (const e of naht.values()) {
      if (e.b.length === 1) continue;
      const m = new Map();
      addiere(m, e.g, .45);
      for (const a of e.nachbarn) addiere(m, a.g, .55 / e.nachbarn.size);
      e.neu = normiere([...m].filter(([b]) => e.b.includes(b)));
    }
    for (const e of naht.values()) if (e.neu) e.g = e.neu;
  }
  const hemd = unterlage(teile);
  if (hemd) for (const t of teile) if (t.art === 'weste') for (const e of t.punkte) {
    e.g = hemd(e.p, e.n, b => e.b.includes(b));
  }
  glaetteGefalle(teile, naht);
  if (rig && schnittmodell) {
    for (const e of naht.values()) if (e.zonen.has('kragen')) e.g = halsgewicht(e.p.y);
    hemdrand(teile, reserve);
    // Seitlich unter dem Arm läuft der Stoff über die Rippen. Die
    // Schulter zieht nur den oberen Rand mit. Setzung aus der Probe
    // beim Vorgriff, am Ärmelansatz ist die Korrektur ausgelaufen.
    for (const e of naht.values()) if (e.b.includes('spine_02')) {
      const p = e.p;
      const brust = .64 * stufe(1.10, 1.216, p.y) * (1 - stufe(1.234, 1.266, p.y))
        * stufe(.115, .14, Math.abs(p.x + .014)) * (1 - stufe(.03, .085, Math.abs(p.z - .005)));
      if (brust) {
        const w = new Map([['spine_02', brust]]);
        addiere(w, e.g, 1 - brust);
        e.g = normiere(w);
      }
    }
    // Vor der Zugrechnung ausdünnen. Neue lange Kanten nach der
    // Rechnung würden die kontrollierte Hauptstreckung verändern.
    for (const t of teile) if (t.name.startsWith('hemd-vorderteil')) {
      t.I = [...vereinfache(t.P.flatMap(p => p.toArray()), t.I, t.I.length / 3 - 210, true)];
    }
    begrenze(teile, frei);
    zugausgleich(teile, rig);
  }
  for (const t of teile) {
    // Hornknöpfe haben je eine starre Befestigung. Ein einziger Knochen
    // vermeidet die Scherung einer gewichteten Drehmatrix. Getrennte
    // Knöpfe in derselben GLB-Bahn folgen unabhängig der jeweiligen Naht.
    if (/knopf|knoepfe/.test(t.name)) {
      const offen = new Set(t.punkte);
      for (const start of offen) {
        const gruppe = [start], m = new Map();
        offen.delete(start);
        for (const e of gruppe) {
          addiere(m, e.g, 1);
          for (const a of e.nachbarn) if (offen.delete(a)) gruppe.push(a);
        }
        const knochen = normiere(m)[0][0];
        for (const e of gruppe) e.g = [[knochen, 1]];
      }
    }
    t.G = t.punkte.map(e => e.g);
    t.punkte = undefined;
  }
}

export async function skelett(d, bau = BAU, art = 'm') {
  const gelenke = d.getRoot().listSkins()[0].listJoints();
  const knochen = gelenke.map(g => {
    const b = new T.Bone();
    b.name = g.getName(); b.position.fromArray(g.getTranslation()); b.quaternion.fromArray(g.getRotation());
    return b;
  });
  const nr = new Map(knochen.map((b, i) => [b.name, i])), wurzel = knochen[nr.get('root')];
  for (const [i, g] of gelenke.entries()) {
    if (knochen[i] !== wurzel) knochen[nr.get(g.getParentNode().getName())].add(knochen[i]);
    else wurzel.quaternion.fromArray(g.getWorldRotation());
  }
  wurzel.updateMatrixWorld(true);
  const alt = new T.Skeleton(knochen);
  function ziehe(P, G) {
    const g = new T.BufferGeometry(), J = [], W = [];
    for (const anteile of G) for (let i = 0; i < 4; i++) {
      const a = anteile[i];
      J.push(a ? nr.get(a[0]) : 0); W.push(a?.[1] ?? 0);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(P.flatMap(p => p.toArray()), 3));
    g.setAttribute('skinIndex', new T.Uint8BufferAttribute(J, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(W, 4));
    const m = new T.SkinnedMesh(g);
    m.bind(alt, new T.Matrix4());
    m.userData.bau = bau;
    menschlicheMasse(m, art);
    drehtMit(m);
    return m;
  }
  const probe = ziehe([], []);
  const clips = (await io.read(HELD + 'held-clips.glb')).getRoot().listAnimations();
  const proben = [['Koerper_Gang', 0], ['Koerper_Gang', .5], ['Koerper_Gang', 1/6], ['Koerper_Gang', 2/3],
    ...[0, 2, 3, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 18, 20, 22].map(i => ['Koerper_Laufschritt', i / 24]),
    ['Koerper_Griff', .99], ['Koerper_Landung_Hart', .25], ['Idle', 0]];
  const bindung = leseBindung(probe.skeleton);
  const arm = {};
  for (const s of ['l', 'r']) {
    const ort = bindung.get('lowerarm_' + s).ort;
    const achse = bindung.get('hand_' + s).ort.clone().sub(ort);
    arm[s] = { ort, achse: achse.multiplyScalar(1 / achse.lengthSq()) };
  }
  const lagen = proben.map(([clip, zeit]) => {
    const spuren = clips.find(c => c.getName() === clip).listChannels().map(c => {
      const s = c.getSampler(), dreh = c.getTargetPath() === 'rotation';
      const Spur = dreh ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
      return new Spur(c.getTargetNode().getName() + (dreh ? '.quaternion' : '.position'), s.getInput().getArray(), s.getOutput().getArray());
    });
    const [pose] = baueHaltung([new T.AnimationClip(clip, -1, spuren)], bindung, art, BAUTEN[bau]);
    for (const spur of pose.tracks) {
      const [name, feld] = spur.name.split('.');
      if (name !== 'root') knochen[nr.get(name)][feld].fromArray(spur.createInterpolant().evaluate(zeit * pose.duration));
    }
    wurzel.updateMatrixWorld(true);
    return new Map(probe.skeleton.bones.map((b, i) =>
      [b.name, b.matrixWorld.clone().multiply(probe.skeleton.boneInverses[i])]));
  });
  lagen.unshift(lagen.pop());
  const bein = ['l', 'r'].map(seite => ['thigh_', 'calf_', 'foot_'].map(name =>
    knochen[nr.get(name + seite)].getWorldPosition(new T.Vector3())));
  return { ziehe, nr, gelenke, lagen, arm, bein };
}

export function matrizen(m) {
  const { bones, boneInverses } = m.skeleton, { skinIndex: J, skinWeight: W } = m.geometry.attributes;
  const M = bones.map((b, i) => b.matrixWorld.clone().multiply(boneInverses[i]).elements);
  return i => {
    const a = new T.Matrix4(); a.elements.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = W.getComponent(i, k), b = M[J.getComponent(i, k)];
      if (w) for (let j = 0; j < 16; j++) a.elements[j] += w * b[j];
    }
    assert(Math.abs(a.determinant()) > .01, 'Singuläre Bindung');
    return a;
  };
}

// Das Spiel zieht die Ecken VOR der Bewegung auf menschliche Maße und
// verteilt den Handdrall abhängig vom resultierenden Ort. Beide Schritte
// im Fixpunkt mit dem echten Ladecode rückgängig machen. three.js wendet
// skinnormal_vertex auf Richtungen mit w=0 an, daher dieselbe Inverse.
export function rueckbindung(rig, P, N, G) {
  const bindung = P.map(p => p.clone()), normale = [], q = new T.Vector3();
  for (let r = 0; r < 32; r++) {
    const m = rig.ziehe(bindung, G), matrix = matrizen(m);
    let fehler = 0;
    for (let i = 0; i < P.length; i++) {
      const invers = matrix(i).invert();
      const aktuell = q.fromBufferAttribute(m.geometry.attributes.position, i);
      const delta = P[i].clone().applyMatrix4(invers).sub(aktuell);
      fehler = Math.max(fehler, delta.length());
      bindung[i].add(delta);
      normale[i] = N[i].clone().transformDirection(invers);
    }
    if (fehler < .000002) return { bindung, normale };
  }
  throw new Error('Rückbindung konvergiert nicht auf 2 µm');
}

export function schnitt(d) {
  const teile = [];
  for (const n of d.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) {
    const name = n.getName().toLowerCase(), art = name.split('-')[0];
    assert(TEILE.includes(art), 'Unbekanntes Teil ' + name);
    const M = new T.Matrix4().fromArray(n.getWorldMatrix()), N = new T.Matrix3().getNormalMatrix(M);
    const a = k => p.getAttribute(k), alle = f => Array.from({ length: a('POSITION').getCount() }, (_, i) => f(i));
    assert(a('TEXCOORD_0') && a('TEXCOORD_1') && a('NORMAL'), 'UV oder Normale fehlt an ' + name);
    teile.push({ name, art, I: [...p.getIndices().getArray()],
      P: alle(i => drehe(vektor(a('POSITION'), i).applyMatrix4(M))),
      N: alle(i => drehe(vektor(a('NORMAL'), i).applyNormalMatrix(N))),
      uv: alle(i => a('TEXCOORD_0').getElement(i, [])), faden: alle(i => a('TEXCOORD_1').getElement(i, [])) });
  }
  for (const art of TEILE) assert(teile.some(t => t.art === art), art + ' fehlt');
  assert(teile.reduce((s, t) => s + t.I.length / 3, 0) <= 42000, 'Kleidung über 42.000 Dreiecken');
  return teile;
}

function filter(I, gilt) {
  const aus = [];
  for (let i = 0; i < I.length; i += 3) {
    const f = [I[i], I[i + 1], I[i + 2]];
    if (gilt(f)) aus.push(...f);
  }
  return aus;
}

// Nur innerhalb der Überdeckung schneiden. Neun Strahlen aus einem
// Tangentenkreis lassen den Saum, das offene V und die Armlöcher stehen.
export function deckung(teile, art, rand) {
  const P = [], I = [];
  for (const t of teile) if (t.art === art && !t.name.includes('besatz')) {
    for (const i of t.I) I.push(i + P.length);
    for (const p of t.P) P.push(p);
  }
  assert(I.length, 'Auflage fehlt ' + art);
  const aussen = baum(P, I), ray = new T.Ray(), u = new T.Vector3(), v = new T.Vector3();
  return (p, n) => {
    u.set(Math.abs(n.y) < .9 ? 0 : 1, Math.abs(n.y) < .9 ? 1 : 0, 0).cross(n).normalize();
    v.crossVectors(n, u);
    ray.direction.copy(n);
    for (let k = -1; k < 8; k++) {
      ray.origin.copy(p).addScaledVector(n, -.002);
      if (k >= 0) ray.origin.addScaledVector(u, rand * Math.cos(k * Math.PI / 4)).addScaledVector(v, rand * Math.sin(k * Math.PI / 4));
      if (!aussen.raycastFirst(ray, T.DoubleSide, 0, .085)) return false;
    }
    return true;
  };
}

// Der Spielkopf ist im Nacken unter dem alten Kragen ausgeschnitten.
// Den fehlenden Halsbogen mit dem Kopfatlas bis unter den Steg fortführen.
// Halbachsen und Neigung in m aus Querschnitten des Kopfnetzes, unter
// dem Schlüsselbein als Setzung bis zur verdeckten Brust verlängert.
function halsprofil(y) {
  const brust = 1 - stufe(1.43, 1.486, y), oben = stufe(1.51, 1.56, y);
  return { x: -.0145, z: .017 - .006 * oben - .016 * brust,
    rx: .067 - .003 * oben, rz: .056 + .031 * brust };
}

// Der Steg liegt an Hals und oberer Brust. Gemeinsame Gewichte auf
// beiden Seiten der Kontaktfläche, sonst zieht das Schlüsselbein die
// seitliche Brusthaut beim Vorschwingen durch das Leinen.
function halsgewicht(y) {
  const w = stufe(1.43, 1.545, y);
  return [['neck_01', w], ['spine_03', 1 - w]];
}

function halsansatz(kopf, rig, stand, G, haut) {
  const a = k => kopf.getAttribute(k), ursprung = [], orte = [], richtungen = [], anteile = [];
  const anschluss = [...new Set(haut)].filter(i => stand[i].y > 1.5 && stand[i].y < 1.56 && stand[i].z > .02);
  const anfang = stand.length, schritte = 28;
  // Die offenen Ränder seitlich reichen bis unter den Schlüsselbeinansatz.
  // Nur die verdeckten Ausläufer der alten Brustfläche zurücknehmen.
  const rand = [];
  for (const i of new Set(haut)) {
    const p = stand[i];
    if (p.y > 1.55 || p.y < 1.4) continue;
    const h = halsprofil(p.y);
    const x = p.x - h.x, z = p.z - h.z;
    const radius = Math.hypot(x / h.rx, z / h.rz);
    const f = T.MathUtils.lerp(Math.min(1, 1 / radius), 1, stufe(1.523, 1.55, p.y));
    const alt = stufe(1.528, 1.552, p.y);
    if (alt < 1) {
      const w = new Map();
      addiere(w, G[i], alt);
      addiere(w, halsgewicht(p.y), 1 - alt);
      const neu = normiere(w);
      const j = [0, 0, 0, 0], g = [0, 0, 0, 0];
      neu.forEach(([b, v], k) => { j[k] = rig.nr.get(b); g[k] = Math.round(v * 255); });
      g[0] += 255 - g.reduce((s, v) => s + v, 0);
      a('JOINTS_0').setElement(i, j);
      a('WEIGHTS_0').setElement(i, g.map(v => v / 255));
      G[i] = neu.map(([b], k) => [b, g[k] / 255]);
    } else if (f === 1) continue;
    const q = new T.Vector3(h.x + x * f, p.y, h.z + z * f);
    stand[i] = q;
    rand.push(i);
  }
  const brust = rueckbindung(rig, rand.map(i => stand[i]), rand.map(i => vektor(a('NORMAL'), i)), rand.map(i => G[i]));
  rand.forEach((i, k) => a('POSITION').setElement(i, brust.bindung[k].toArray()));
  for (let j = 0; j <= 6; j++) for (let k = 0; k <= schritte; k++) {
    const y = 1.483 + j * .013, h = halsprofil(y);
    const winkel = (2 * k / schritte - 1) * 1.72;
    const x = Math.sin(winkel), z = Math.cos(winkel);
    const f = 1 - .08 * stufe(1.528, 1.56, y) - .07 * stufe(1.28, 1.72, Math.abs(winkel));
    const p = new T.Vector3(h.x + x * h.rx * f, y, h.z + z * h.rz * f);
    orte.push(p);
    richtungen.push(new T.Vector3(x / h.rx, 1, z / h.rz).normalize());
    anteile.push(halsgewicht(y));
    ursprung.push(anschluss.reduce((a, b) => stand[a].distanceToSquared(p) < stand[b].distanceToSquared(p) ? a : b));
    if (k && j) {
      const i = anfang + orte.length - 1, u = i - schritte - 1;
      haut.push(u - 1, u, i, u - 1, i, i - 1);
    }
  }
  const { bindung, normale } = rueckbindung(rig, orte, richtungen, anteile);
  for (const feld of new Set([kopf, ...kopf.listTargets()].flatMap(t => t.listAttributes()))) {
    const alt = feld.getArray();
    const neu = new alt.constructor((anfang + orte.length) * feld.getElementSize());
    neu.set(alt);
    feld.setArray(neu);
  }
  for (const [k, i] of ursprung.entries()) {
    const j = anfang + k;
    for (const feld of kopf.listAttributes()) feld.setElement(j, feld.getElement(i, []));
    a('POSITION').setElement(j, bindung[k].toArray());
    a('NORMAL').setElement(j, normale[k].toArray());
    a('JOINTS_0').setElement(j, [rig.nr.get('neck_01'), rig.nr.get('spine_03'), 0, 0]);
    a('WEIGHTS_0').setElement(j, [...anteile[k].map(([, w]) => w), 0, 0]);
  }
}

function verdecktes(teile, kopf, rig) {
  // Der bestehende Kopfatlas enthält Kopf, Hände und einen Brustansatz.
  // Keine Haut unter den geschlossenen Ärmeln und Hosenbeinen ergänzen.
  const bedeckt = deckung(teile, 'hemd', .012), a = k => kopf.getAttribute(k);
  const P = [], G = [];
  for (let i = 0; i < a('POSITION').getCount(); i++) {
    P.push(vektor(a('POSITION'), i));
    const j = a('JOINTS_0').getElement(i, []);
    G.push(normiere(a('WEIGHTS_0').getElement(i, []).map((w, k) => [rig.gelenke[j[k]].getName(), w])));
  }
  const m = rig.ziehe(P, G), matrix = matrizen(m);
  // Brustansatz bis zur Überdeckung kürzen. Gesicht und Hände bleiben unverändert.
  const stand = P.map((_, i) => m.getVertexPosition(i, new T.Vector3()));
  const kragen = teile.some(t => t.name === 'hemd-kragen');
  const weg = P.map((p, i) => {
    const q = stand[i];
    if (q.y > (kragen ? 1.519 : 1.53) || Math.abs(p.x) > .71) return false;
    // Setzungen nach r8. Unter dem V (Steg ab 1,458 m) 20 mm
    // Überdeckung, seitlich und hinten liegt die Schulter unter der Passe.
    if (kragen && q.y > 1.3 && Math.abs(q.x) < .22) {
      // Den geschlossenen Hals und den Brustansatz bis unter den
      // Steg behalten, auch seitlich am Schlüsselbein und im Nacken.
      return q.y < 1.437 || Math.abs(q.x + .014) > .048 + .026 * stufe(1.448, 1.51, q.y);
    }
    return bedeckt(q, vektor(a('NORMAL'), i).transformDirection(matrix(i)));
  });
  const haut = filter(kopf.getIndices().getArray(), f => !f.every(i => weg[i]));
  if (kragen) halsansatz(kopf, rig, stand, G, haut);
  kopf.getIndices().setArray(Uint16Array.from(haut));
  compactPrimitive(kopf);
}

// Der Schneider hat den Stand aus m-bauer übernommen. Die tatsächlichen
// Ketten beider GLBs vergleichen, pro Glied entlang der Beinachse übertragen.
function beinlage(von, nach, rig, alt) {
  const feld = k => alt.getAttribute(k);
  const P = [], G = [];
  for (let i = 0; i < feld('POSITION').getCount(); i++) {
    const p = vektor(feld('POSITION'), i);
    if (p.y > .28 || Math.round(feld('_LAGE').getScalar(i)) !== 2) continue;
    P.push(p);
    const j = feld('JOINTS_0').getElement(i, []);
    G.push(feld('WEIGHTS_0').getElement(i, []).map((w, k) => [rig.gelenke[j[k]].getName(), w]));
  }
  const m = rig.ziehe(P, G);
  const schuhe = P.map((_, i) => m.getVertexPosition(i, new T.Vector3()));
  return von.map((kette, seite) => {
    const ziel = nach[seite];
    const glieder = [0, 1].map(i => {
      const a = kette[i + 1].clone().sub(kette[i]), b = ziel[i + 1].clone().sub(ziel[i]);
      const faktor = b.length() / a.length();
      console.log(seite ? 'rechts' : 'links', i ? 'Unterschenkel' : 'Oberschenkel',
        'Schnitt/Spiel mm', (a.length() * 1000).toFixed(2), (b.length() * 1000).toFixed(2), 'Faktor', faktor);
      const dreh = new T.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
      return p => {
        const r = p.clone().sub(kette[i]);
        return r.addScaledVector(a, r.dot(a) * (faktor - 1)).applyQuaternion(dreh).add(ziel[i]);
      };
    });
    const bein = p => Number(p.x > 0) === seite;
    const schuh = schuhe.filter(bein);
    const oben = Math.max(...schuh.map(q => q.y));
    const rand = schuh.filter(q => q.y >= oben - .04);
    const box = new T.Box3().setFromPoints(rand), mitte = box.getCenter(new T.Vector3());
    // Ellipse um den gesamten Schaft, 4 mm Reserve für die Polygonsehnen.
    const r = box.getSize(new T.Vector3()).multiplyScalar(.5);
    const weite = Math.max(...rand.map(q => Math.hypot((q.x - mitte.x) / r.x, (q.z - mitte.z) / r.z)));
    const rx = weite * r.x + .004, rz = weite * r.z + .004;
    console.log('Schaft oben, Umschlag Halbachsen mm', ...[oben, rx, rz].map(x => (1000 * x).toFixed(1)));
    // Näherung für den Ellipsenumfang nach Ramanujan. UV1 der vier
    // Bahnen ist der Flachschnitt in m, U läuft um das Bein, V nach oben.
    const umfang = Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
    return (p, faden, name) => {
      const q = glieder[0](p).lerp(glieder[1](p), 1 - stufe(kette[1].y - .045, kette[1].y + .045, p.y));
      p.lerp(q, 1 - stufe(kette[0].y, 1.03, p.y));
      // R5: 55 mm tiefer als R4. Der Umfang folgt unten der engeren
      // Knöchelpartie und vorn dem schrägen Spann. Maße in m aus den
      // Querschnitten der Spielstiefel. Am Schaftrand volle Weite lassen.
      const y = p.y, hub = (oben - .085 - .161) * (1 - stufe(.19, .48, y));
      p.y += hub;
      const f = 1 - stufe(.26, .425, y);
      if (f > 0) {
        const x = p.x - mitte.x, z = p.z - mitte.z;
        const winkel = Math.atan2(z / rz, x / rx);
        const unten = 1 - stufe(.138, .203, p.y);
        const vorn = Math.max(0, -Math.sin(winkel));
        // Die zusätzliche Stofflänge staut sich über dem Schaft. Drei
        // schräge Brüche mit wechselnder Tiefe, nicht ringsum auf einer
        // Höhe. Statische Näherung der Auflage, alle Werte Setzungen.
        const phase = winkel + seite * 2.3;
        const wulst = (ort, breite) => Math.exp(-(((p.y - ort) / breite) ** 2));
        const falte = (.006 + .003 * Math.cos(phase)) * wulst(.184 + .009 * Math.sin(phase), .014)
          + (.010 - .003 * Math.sin(phase)) * wulst(.235 - .012 * Math.cos(phase), .018)
          + (.007 + .004 * Math.sin(phase)) * wulst(.296 + .015 * Math.sin(phase + .5), .022);
        const besatz = name?.endsWith('umschlagkante') ? .003 : name?.endsWith('saumbruch') ? .002 : 0;
        const quer = rx - .005 * unten + falte + besatz;
        const tief = rz + unten * (.005 + .021 * vorn) + falte + besatz;
        // Links läuft der Schuh am Knöchel bis 6 mm weiter zur
        // Beinmitte als am oberen Rand, besonders beim Abrollen.
        const versatz = seite ? 0 : .006 * unten * stufe(-1, .35, Math.cos(winkel));
        p.x += f * (versatz + quer * Math.cos(winkel) - x);
        p.z += f * (tief * Math.sin(winkel) - z);
      }
      if (faden && y < .48) {
        const bahn = /^hose-(vorder|hinter)/.test(name);
        // R3: 306 mm am Bruch, 352 mm an der oberen Umschlagkante.
        const vorher = name.endsWith('umschlagkante') ? .352 : .306;
        const mitteU = bahn ? .0925 : vorher / 2;
        const faktor = umfang / vorher;
        faden[0] += (faden[0] - mitteU) * (faktor - 1) * (1 - stufe(.16, .30, y));
        if (bahn) faden[1] += hub;
      }
    };
  });
}

// Rücken und Passe bleiben unter dem offenen Loden als leichte durchgehende
// Lage erhalten. Nicht quer durch das Armloch auf den Ärmel projizieren.
function rueckenAnlegen(teile) {
  const P = [], I = [];
  for (const t of teile) if (/^hemd-(ruecken|passe|vorderteil)/.test(t.name)) {
    for (const i of t.I) I.push(P.length + i);
    P.push(...t.P);
  }
  const basis = baum(P, I);
  const feld = new Map(), id = p => p.toArray().map(x => Math.round(x * 1e6)).join('/');
  for (const t of teile.filter(t => t.art === 'weste')) {
    const k = t.P.map(p => {
      const key = id(p);
      if (!feld.has(key)) {
        const h = basis.closestPointToPoint(p);
        const delta = h.point.clone().sub(p);
        const d = h.distance;
        const bruch = stufe(1.015, 1.075, p.y);
        delta.y *= bruch;
        // An der Taille seitlich auf Gürtel und Gesäß Rücksicht nehmen.
        const ziel = .013 + .017 * (1 - bruch);
        const f = stufe(-.005, .032, p.z) * (1 - stufe(1.502, 1.53, p.y));
        // Über der Schulter die Außenbahn vom Hemd abheben. Der
        // Nacken folgt der Passe bis zum Ansatz des Stehkragens.
        const reserve = .0125 * stufe(1.24, 1.34, p.y);
        const abstand = T.MathUtils.clamp(d, reserve, ziel);
        delta.multiplyScalar(f * (1 - abstand / Math.max(d, .001)));
        feld.set(key, { delta, nachbarn: new Set() });
      }
      return feld.get(key);
    });
    for (let i = 0; i < t.I.length; i += 3) for (let j = 0; j < 3; j++) {
      const a = k[t.I[i + j]], b = k[t.I[i + (j + 1) % 3]];
      a.nachbarn.add(b); b.nachbarn.add(a);
    }
    t.feld = k;
  }
  for (const a of feld.values()) {
    a.neu = a.delta.clone().multiplyScalar(.5);
    for (const b of a.nachbarn) a.neu.addScaledVector(b.delta, .5 / a.nachbarn.size);
  }
  // Unter dem eingelegten Hemd steht der Gürtel weiter vor. Die
  // Stützfunktion seiner konvexen Hülle liefert einen sicheren Abstand
  // in jeder horizontalen Richtung, auch zwischen zwei Schlaufen.
  const leder = teile.find(t => t.name === 'hose-besatz-lederguertel').P;
  const gesaess = teile.filter(t => t.name.startsWith('hose-hinterteil')).flatMap(t => t.P).filter(p => p.y > .989);
  for (const t of teile) if (t.feld) {
    for (const [i, p] of t.P.entries()) {
      p.add(t.feld[i].neu);
      if (p.y > 1.125 || p.z < 0) continue;
      const n = new T.Vector3(p.x + .012, 0, p.z).normalize();
      const rand = leder.reduce((r, q) => Math.max(r, q.dot(n)), -Infinity);
      // Unter dem Gürtel übernimmt der Wollköper die Auflage.
      // Auf Höhe des Leders wieder auf den Gürtelumfang zurückgehen.
      if (p.y < 1.075) {
        const hose = gesaess.reduce((r, q) => Math.max(r, q.dot(n)), -Infinity);
        p.addScaledVector(n, Math.max(0, hose + .005 - p.dot(n)) * (1 - stufe(1.034, 1.075, p.y)));
      }
      p.addScaledVector(n, Math.max(0, rand + .003 - p.dot(n)) * (1 - stufe(1.084, 1.125, p.y)));
    }
    delete t.feld;
  }
}

// Die Sehne einer 50 mm langen Kante schneidet am engen Umschlag
// mehrere mm in den Stoff. Vor dem Anlegen die langen Besatzkanten
// halbieren, mit gemeinsamem Mittelpunkt auf beiden Dreiecken.
function teileBogen(t) {
  const mitten = new Map(), aus = [];
  function dreieck(a, b, c) {
    for (let j = 0; j < 3; j++) {
      if (t.P[a].distanceTo(t.P[b]) > .024) {
        const id = Math.min(a, b) + '/' + Math.max(a, b);
        if (!mitten.has(id)) {
          mitten.set(id, t.P.length);
          t.P.push(t.P[a].clone().lerp(t.P[b], .5));
          t.N.push(t.N[a].clone().lerp(t.N[b], .5).normalize());
          for (const uv of [t.uv, t.faden]) uv.push(uv[a].map((x, i) => (x + uv[b][i]) / 2));
        }
        const m = mitten.get(id);
        dreieck(a, m, c);
        dreieck(m, b, c);
        return;
      }
      [a, b, c] = [b, c, a];
    }
    aus.push(a, b, c);
  }
  for (let i = 0; i < t.I.length; i += 3) dreieck(t.I[i], t.I[i + 1], t.I[i + 2]);
  t.I = aus;
}

// In R3 endet die Lodennaht bereits auf Gürtelhöhe. Zwischen ihren beiden
// freien Kanten einen Zwickel einsetzen. Rundung der Achsel aus dem
// tiefsten Ansatz der Ärmelkugel (Setzung 50 mm Luft, Maße in m).
function seitenteile(teile, eigen) {
  function rand(t) {
    const frei = new Set();
    for (let i = 0; i < t.I.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = t.I[i + k], b = t.I[i + (k + 1) % 3];
      if (!frei.delete(b + '/' + a)) frei.add(a + '/' + b);
    }
    const p = Array.from(frei, k => t.P[Number(k.split('/')[0])]);
    return p.filter(p => p.y > 1 && p.y < (eigen ? 1.34 : 1.28) && Math.abs(p.x + .014) > .12).sort((a, b) => a.y - b.y);
  }
  // Auf dem eigenen Körper gefallen (D1767): Der Zwickel liegt 4 mm über dem Hemd, das dort nicht eingedrückt wird.
  const leinen = eigen && (() => { const P = [], I = []; for (const t of teile) if (/^hemd-(vorderteil|ruecken)/.test(t.name)) { for (const i of t.I) I.push(P.length + i); P.push(...t.P); } return baum(P, I); })();
  for (const [seite, vorzeichen] of [['m', 1], ['p', -1]]) {
    const bahn = name => teile.find(t => t.name === name + '-' + seite);
    const ruecken = bahn('weste-ruecken'), vorn = rand(bahn('weste-vorderteil')), hinten = rand(ruecken);
    const naht = vorn.findLast(a => hinten.some(b => a.distanceToSquared(b) < 1e-12));
    assert(naht && naht.y < (eigen ? 1.21 : 1.11), 'Erwartete Seitennaht am Loden fehlt');
    const ansatz = bahn('hemd-vorderteil').P;
    const achsel = Math.min(...bahn('hemd-aermel').P.filter(p => ansatz.some(a => a.distanceToSquared(p) < 1e-12)).map(p => p.y));
    assert(achsel > 1.25 && achsel < (eigen ? 1.33 : 1.30), `Ärmelansatz fehlt oder liegt falsch: ${achsel.toFixed(3)} m`); // Wirt 1,303 m (D1767)
    const oben = achsel - .050;
    const kante = a => a.filter(p => p.y > naht.y + 1e-5 && p.y <= oben + .039);
    const links = kante(vorn), rechts = kante(hinten);
    const t = { name: 'weste-seite-' + seite, art: 'weste', P: [naht], I: [], N: [], faden: [], uv: [] };
    const reihen = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4, punkte = [];
      if (k === 0 || k === 4) punkte.push(...(k === 0 ? links : rechts));
      else {
        const ende = oben + .037 * (1 - Math.sqrt(4 * u * (1 - u)));
        const anzahl = Math.ceil((ende - naht.y) / .019);
        for (let j = 1; j <= anzahl; j++) {
          const y = naht.y + (ende - naht.y) * j / anzahl;
          const randpunkt = a => {
            const b = a.findIndex(p => p.y >= y);
            assert(b >= 0, 'Seitenbahn reicht nicht bis zur Rundung des Armlochs');
            const von = a[b - 1] ?? naht;
            return von.clone().lerp(a[b], (y - von.y) / (a[b].y - von.y));
          };
          const p = randpunkt(links).lerp(randpunkt(rechts), u);
          // Engstelle im Stand zwischen Leinen und Ellbogenfalte.
          // Je Seite ca. 165 mm halbe Weite um die Körpermitte x=-14 mm.
          const ziel = (vorzeichen > 0 ? .152 : .179) - .006 * stufe(1.165, 1.22, y);
          if (leinen) {
            const h = leinen.raycast(new T.Ray(new T.Vector3(-.014, p.y, p.z), new T.Vector3(vorzeichen, 0, 0)), T.DoubleSide).map(h => h.point.x * vorzeichen);
            if (h.length) p.x = vorzeichen * T.MathUtils.clamp(Math.max(...h) + .004, Math.abs(p.x) - .02, Math.abs(p.x) + .03);
          } else p.x = vorzeichen * ziel;
          punkte.push(p);
        }
      }
      reihen.push([0, ...punkte.map(p => t.P.push(p) - 1)]);
    }
    for (let k = 0; k < 4; k++) {
      const a = reihen[k], b = reihen[k + 1];
      let i = 1, j = 1;
      t.I.push(0, a[i], b[j]);
      while (i + 1 < a.length || j + 1 < b.length) {
        if (j + 1 === b.length || i + 1 < a.length && t.P[a[i + 1]].y < t.P[b[j + 1]].y) {
          t.I.push(a[i], a[i + 1], b[j]);
          i++;
        } else {
          t.I.push(a[i], b[j + 1], b[j]);
          j++;
        }
      }
    }
    if (vorzeichen < 0) t.I.reverse();
    // Loden aus der glatten Mitte der zugehörigen Rückenbahn. UV0
    // ist dort affin zu den Fadenkoordinaten, UV1 bleibt metrisch.
    const q = ruecken.faden.findIndex(([u]) => Math.abs(u) > .12);
    const mass = [0, 1].map(k => (ruecken.uv[q][k] - ruecken.uv[0][k]) / (ruecken.faden[q][k] - ruecken.faden[0][k]));
    const g = baum(t.P, t.I).geometry;
    g.computeVertexNormals();
    for (const [i, p] of t.P.entries()) {
      t.N.push(new T.Vector3().fromBufferAttribute(g.attributes.normal, i));
      const f = [vorzeichen * (p.z - .110), p.y - .58];
      t.faden.push(f);
      t.uv.push(f.map((x, k) => ruecken.uv[0][k] + mass[k] * (x - ruecken.faden[0][k])));
    }
    teile.push(t);
  }
  // Unter dem Zwickel die verdeckten Falten um bis zu 27 mm vorn und
  // 22 mm hinten einlegen (Setzungen aus der Kontaktprobe). Die Ansatznaht
  // des Ärmels und dessen gesamte Außenform bleiben dabei stehen.
  for (const t of teile) if (!eigen && /^hemd-(vorderteil|ruecken)/.test(t.name)) for (const p of t.P) {
    const f = stufe(1.101, 1.160, p.y) * (1 - stufe(1.23, 1.264, p.y))
      * stufe(-.083, -.028, p.z) * (1 - stufe(.025, .075, p.z)) * stufe(.115, .151, Math.abs(p.x + .014));
    p.x -= Math.sign(p.x) * f * (.027 - .005 * stufe(-.018, .008, p.z));
  }
}

/** `eigen`: Die Kleidung ist auf dem Körper der Figur selbst gefallen (D1767). Die Korrekturen für den Förster entfallen. */
function passform(teile, von, rig, alt, eigen) {
  const beine = eigen ? null : beinlage(von, rig.bein, rig, alt);
  function lege(p, hemd, faden, name) {
    if (name.startsWith('hose-') && p.y < .99) { beine[Number(p.x > 0)](p, faden, name); return p; }
    if (name?.startsWith('weste-') && p.y < 1.15) {
      // Vom vorderen Saum schräg zur unveränderten Seitennaht. Oberhalb
      // der Taschen läuft die Zugabe aus. Auch die Besätze mitführen.
      const spitze = 1 - stufe(.062, .172, Math.abs(p.x + .013));
      const zugabe = .030 * spitze * (1 - stufe(.99, 1.15, p.y)) * (1 - stufe(-.075, 0, p.z));
      p.y -= zugabe;
      if (faden && name.startsWith('weste-vorderteil')) faden[1] -= zugabe;
    }
    // Die Innenfalte am linken Ärmel gibt dem Armloch beim Rückschwung
    // bis zu 12 mm nach. Gleiche Abbildung auf der gemeinsamen Naht.
    if (hemd) p.x -= .012 * (1 - stufe(.018, .12, Math.abs(p.y - 1.231))) *
      (1 - stufe(-.165, -.13, p.x)) * stufe(-.265, -.20, p.x);
    const x = p.x + .014, breite = Math.abs(x), z = p.z;
    // Am Schlüsselbein 22 mm schmaler je Seite. Am Hals den Steg
    // mitsamt Umschlag auf die geneigte Achse der Kopfhaut versetzen.
    const schulter = stufe(1.325, 1.47, p.y) * stufe(.115, .205, breite);
    p.x -= Math.sign(x) * .022 * schulter;
    // Die hintere Armlochkante über dem Ärmelkopf runden.
    if (!hemd) p.z += .004 * stufe(.130, .165, breite) * stufe(.065, .10, z) *
      stufe(1.31, 1.36, p.y) * (1 - stufe(1.40, 1.45, p.y));
    const oben = stufe(1.427, 1.507, p.y) * (1 - stufe(.083, .166, breite));
    p.z += .037 * oben * (1 - stufe(.042, .124, z));
    p.x += x * .066 * oben;
    p.y -= .022 * stufe(1.48, 1.577, p.y) * stufe(-.05, .01, z);
    // Ziel für die innere Bahn sind 9 mm Luft am Hals. Den Überwurf
    // und die anliegenden Bahnen mit derselben Abbildung nachführen.
    const h = halsprofil(p.y), dx = p.x - h.x, dz = p.z - h.z;
    h.rx -= .0055 * stufe(1.505, 1.532, p.y) * (1 - stufe(-.005, .020, dz));
    h.rz += (.011 - .005 * stufe(.043, .055, dz)) * stufe(1.518, 1.55, p.y) * stufe(0, .032, dz);
    const r = Math.hypot(dx / h.rx, dz / h.rz);
    const f = stufe(1.42, 1.456, p.y) * (1 - stufe(1.23, 1.75, r));
    const zug = f * (1.14 / Math.max(r, .1) - 1) * .86;
    p.x += dx * zug;
    p.z += dz * zug;
    // Über den Kopfwendern braucht der Steg beim Drehen des Kopfes
    // seitlich mehr Luft als mittig über den Halswirbeln.
    const nacken = stufe(1.516, 1.543, p.y) * stufe(-.017, .009, dz) * (1 - stufe(.083, .115, breite));
    p.x += (.0013 + .0026 * stufe(.016, .038, dz)) * nacken * Math.sign(dx) * stufe(.024, .053, Math.abs(dx));
    p.z -= .0017 * nacken * stufe(.031, .045, dz) * (1 - stufe(1.539, 1.55, p.y));
    p.z -= .0026 * nacken * (1 - stufe(.008, .029, Math.abs(dx)));
    return p;
  }
  // Am Bruch ist der Umschlag an den Steg genäht. Beim Anlegen
  // darf nur der Steg auf den Halsradius gezogen werden. Die freie
  // Bahn nach außen rollen, die Spitzen auf das Vorderteil legen.
  const steg = teile.find(t => t.name === 'hemd-steg');
  const kragen = teile.find(t => t.name === 'hemd-kragen');
  const bruch = kragen.P.filter(p => steg.P.some(q => q.distanceToSquared(p) < 1e-12));
  assert(bruch.length > 2, 'Bruchkante des Hemdkragens fehlt');
  const weg = kragen.P.map(p => Math.min(...bruch.map(q => q.distanceTo(p))));
  for (const t of teile) {
    if (t.name === 'hose-besatz-umschlagkante') teileBogen(t);
    // Bis R3 zeigt die Außenseite des Umschlags nach innen. Neuere
    // Backläufe bringen bereits den passenden Umlaufsinn mit.
    if (t.name === 'hemd-kragen' && t.P.reduce((s, p, i) =>
      s + (p.x + .014) * t.N[i].x + (p.z + .025) * t.N[i].z, 0) < 0) {
      t.I.reverse();
      for (const n of t.N) n.negate();
    }
    for (const [i, p] of t.P.entries()) {
      if (eigen || t.art === 'hemd' && p.y < 1.11) continue;
      const hemd = t.art === 'hemd';
      const achse = k => {
        const q = p.clone(); q[k] += .00001;
        return lege(q, hemd, null, t.name).sub(lege(p.clone(), hemd, null, t.name)).multiplyScalar(1e5);
      };
      const m = new T.Matrix4().makeBasis(achse('x'), achse('y'), achse('z'));
      t.N[i].applyNormalMatrix(new T.Matrix3().getNormalMatrix(m));
      lege(p, hemd, t.faden[i], t.name);
      if (t === kragen) {
        const auf = stufe(0, .012, weg[i]);
        const spitze = 1 - stufe(1.43, 1.50, p.y);
        const aussen = new T.Vector3(p.x + .014, 0, p.z - .009).normalize();
        p.addScaledVector(aussen, .004 * auf);
        p.z -= (.001 + .004 * stufe(-.02, .012, p.x)) * stufe(0, .032, weg[i]) * spitze;
        // Reserve beim Vorbeugen. Die Schulter schiebt den Umschlag
        // am Nacken weiter hoch als am Schlüsselbein. Die gebügelte
        // Kante bleibt auf dem Steg, beide vorderen Spitzen bleiben frei.
        p.y += (.007 + .010 * stufe(.017, .050, p.z)) *
          stufe(1.465, 1.51, p.y) * stufe(0, .039, weg[i]);
        // Beim Vorgriff hebt das linke Schlüsselbein die Schulter
        // unter dem Umfall an. 2 mm nach oben und 1,6 mm zum Hals.
        const griff = stufe(.068, .086, -p.x) * stufe(1.475, 1.51, p.y) * stufe(0, .030, weg[i]);
        p.y += .002 * griff;
        p.x += .0016 * griff;
      }
    }
    if (!eigen && (t === kragen || t.name.startsWith('hose-') && t.P.some(p => p.y < .43))) {
      // Die nachgeformten Bahnen können im Radius fast konstant sein.
      // Für ihre Beleuchtung die wirklichen Flächennormalen verwenden.
      const g = baum(t.P, t.I).geometry;
      g.computeVertexNormals();
      for (const [i, n] of t.N.entries()) if (t === kragen || t.P[i].y < .43) n.fromBufferAttribute(g.attributes.normal, i);
    }
    if (t.name === 'hemd-ruecken') t.I = [...vereinfache(t.P.flatMap(p => p.toArray()), t.I, 1150, true)];
  }
  if (!eigen) rueckenAnlegen(teile);
  // Den Loden an der Schulterecke über den Ärmelkopf runden.
  // Die vordere Armlochkante liegt im Schnitt stellenweise 39 mm
  // vor dem Hemd. Gleiche Abbildung für Bahn, Tasche und Flicken.
  for (const t of teile) if (!eigen && t.art === 'weste') for (const p of t.P) {
    const x = p.x + .014, rand = stufe(.132, .18, Math.abs(x));
    p.y -= .008 * rand * stufe(1.425, 1.48, p.y);
    const einzug = rand * (1 - stufe(-.065, -.025, p.z)) *
      stufe(1.20, 1.265, p.y) * (1 - stufe(1.365, 1.445, p.y));
    p.x -= .012 * Math.sign(x) * einzug;
    p.z += .004 * einzug;
  }
  for (const t of teile) if (/^weste-(vorderteil|ruecken)/.test(t.name)) {
    const g = baum(t.P, t.I).geometry;
    g.computeVertexNormals();
    for (const [i, n] of t.N.entries()) n.fromBufferAttribute(g.attributes.normal, i);
  }
  seitenteile(teile, eigen);
  // Bei einer tiefen Kellerfalte springt das nächste Lot zwischen den
  // beiden Faltenkanten. Den verdeckten Faltengrund ebenfalls nachführen.
  const R = [], I = [];
  for (const t of teile) if (t.name.startsWith('weste-ruecken')) {
    for (const i of t.I) I.push(R.length + i);
    R.push(...t.P);
  }
  const mantel = baum(R, I);
  for (const t of teile) if (t.name === 'hemd-ruecken') for (const p of t.P) {
    const f = stufe(1.075, 1.12, p.y) * (1 - stufe(1.30, 1.365, p.y)) * stufe(.045, .085, p.z);
    const h = mantel.closestPointToPoint(p);
    if (h.distance > .014) p.lerp(h.point, f * (1 - .014 / h.distance));
  }
}

// Abdeckung in der Richtung der glatten Rumpfhülle bestimmen. Die
// Normalen einzelner Leinenfalten weisen bisweilen zurück zur Haut.
// Die 25 mm ab dem offenen Rand entlang des Stoffnetzes reservieren.
export function hemdrand(teile, reserve = .025) {
  const unter = deckung(teile, 'weste', 0);
  const armloch = teile.some(t => t.name.startsWith('hemd-aermel-'));
  const rumpf = teile.filter(t => /^hemd-(vorderteil|ruecken|passe)/.test(t.name));
  const bahn = new Set(rumpf.flatMap(t => t.punkte));
  const offen = [];
  for (const e of bahn) {
    const p = e.p, n = new T.Vector3(p.x + .013, Math.max(0, p.y - 1.38), p.z - .018).normalize();
    e.richtung = n;
    e.rand = unter(p, n) && e.zonen.size === 1 ? Infinity : 0;
    if (!e.rand) offen.push(e);
  }
  for (const e of offen) for (const a of e.nachbarn) {
    if (!bahn.has(a)) continue;
    const d = e.rand + a.p.distanceTo(e.p);
    if (a.rand > d && d <= reserve) { a.rand = d; offen.push(a); }
  }
  for (const t of rumpf) {
    if (!/^hemd-(ruecken|passe)/.test(t.name)) {
      // Unter dem tiefen Armloch kann man beim Rückschwung seitlich
      // bis zur Vorderbahn sehen. Dort das Leinen durchgehend lassen.
      t.I = filter(t.I, f => f.some(i => t.punkte[i].rand <= reserve ||
        (armloch && t.P[i].y > 1.11 && Math.abs(t.P[i].x + .013) > .112)));
    }
    for (const [i, e] of t.punkte.entries()) {
      t.P[i] = e.p.clone().addScaledVector(e.richtung, -.003 * stufe(0, .012, e.rand));
    }
  }
  for (const e of bahn) e.p = e.p.clone().addScaledVector(e.richtung, -.003 * stufe(0, .012, e.rand));
}

function gewicht16(g) {
  const w = g.map(([, v]) => Math.round(65535 * v));
  w[0] += 65535 - w.reduce((s, a) => s + a, 0);
  return w;
}

function zeichnung() {
  return { P: [], N: [], J: [], W: [], C: [], uv: [], faden: [], I: [] };
}

function anfuegen(z, i, p, c) {
  const a = k => p.getAttribute(k).getElement(i, []);
  z.P.push(...a('POSITION')); z.N.push(...a('NORMAL')); z.J.push(...a('JOINTS_0')); z.W.push(...a('WEIGHTS_0'));
  z.C.push(...(c ?? a('COLOR_0').slice(0, 3)));
}

function kopiere(z, p, I, dazu) {
  const neu = new Map();
  for (const i of I) {
    if (!neu.has(i)) {
      neu.set(i, z.P.length / 3);
      anfuegen(z, i, p, dazu?.(i));
    }
    z.I.push(neu.get(i));
  }
}

export function vereinfache(P, I, ziel, rand = false) {
  if (I.length <= 3 * ziel) return I;
  const pos = Float32Array.from(P);
  let [aus] = MeshoptSimplifier.simplify(Uint32Array.from(I), pos, 3, ziel * 3, .1,
    rand ? ['LockBorder'] : ['Permissive', 'Prune']);
  if (!rand && aus.length > ziel * 3) [aus] = MeshoptSimplifier.simplifySloppy(aus, pos, 3, null, ziel * 3, .3);
  assert(aus.length > 0, 'Vereinfachung hat ein Teil vollständig entfernt');
  return aus;
}

/** Zwei gegenläufige Dreiecke auf denselben Orten haben keine Fläche und keine Normale. Beide entfallen (D1767). */
function faltenpaare(t) {
  const ort = i => t.P[i].toArray().map(x => Math.round(x * 1e6)).join('/'), name = f => f.map(ort).sort().join(' '), zahl = new Map();
  for (let j = 0; j < t.I.length; j += 3) { const n = name(t.I.slice(j, j + 3)); zahl.set(n, (zahl.get(n) ?? 0) + 1); }
  const vorher = t.I.length;
  t.I = filter(t.I, f => zahl.get(name(f)) < 2);
  assert(vorher - t.I.length <= Math.max(6, vorher * .01), `Zu viele gefaltete Dreiecke in ${t.name}`);
  return (vorher - t.I.length) / 3;
}

// Die vollständigen Lagenbilder und UV der Stiefel bleiben am Originalmaterial.
// Ausschließlich der Schuh trägt die Endung für den Sohlenkontakt.
export function trenneStiefel(d, alt, name = 'Magd_Kleid_Feet', lagen = [2, 4]) {
  const stiefel = filter(alt.getIndices().getArray(), f => f.every(i =>
    lagen.includes(Math.round(alt.getAttribute('_LAGE').getScalar(i))) && vektor(alt.getAttribute('POSITION'), i).y < .28));
  assert(stiefel.length > 0, 'Stiefel fehlen');
  alt.setIndices(alt.getIndices().clone().setArray(Uint16Array.from(stiefel)));
  compactPrimitive(alt);
  const original = knoten(d, name).setName('Stiefel_Feet');
  const kleid = d.createPrimitive();
  const neu = d.createNode('SchneiderKleid').setSkin(original.getSkin()).setMatrix(original.getMatrix()).setMesh(d.createMesh('SchneiderKleid').addPrimitive(kleid));
  (original.getParentNode() ?? d.getRoot().listScenes()[0]).addChild(neu);
  return kleid;
}

function begrenze(teile, frei) {
  const naht = teile.filter(t => !t.name.includes('besatz'));
  const gesamt = teile.reduce((s, t) => s + t.I.length / 3, 0);
  // Kopf, Haar und Stiefel bleiben vollständig. Nur bei Platzmangel noch
  // innere Kanten der großen Bahnen auflösen. Naht- und Besatzschutz.
  const abzug = Math.max(0, gesamt - frei);
  if (abzug) {
    // Kleine Bahnen wie Steg und Bund können schon ausschließlich aus
    // Randpunkten bestehen. Was dort fehlt, auf die großen Bahnen umlegen.
    naht.sort((a, b) => a.I.length - b.I.length);
    let offen = abzug, menge = naht.reduce((s, t) => s + t.I.length / 3, 0);
    for (const t of naht) {
      if (offen <= 0) break;
      const vorher = t.I.length / 3, sparen = Math.ceil(offen * vorher / menge);
      t.I = [...vereinfache(t.P.flatMap(p => p.toArray()), t.I, Math.max(1, vorher - sparen), true)];
      offen -= vorher - t.I.length / 3;
      menge -= vorher;
    }
  }
}

function kleidnetz(teile, rig, frei) {
  const z = zeichnung(), bereiche = {}, bahnen = {};
  // Lineare Mittelwerte der Vorlagen aus dem Cycles-Protokoll R3.
  const futter = { hemd: [.50591, .43287, .34157], weste: [.01641, .01967, .01253], hose: [.05525, .03968, .02763] };
  for (const art of TEILE) {
    const start = z.I.length;
    for (const t of teile.filter(t => t.art === art && t.I.length)) {
      bahnen[t.name] = [z.I.length, t.I.length];
      const ids = [...new Set(t.I)], neu = new Map(ids.map((i, k) => [i, z.P.length / 3 + k]));
      const G = ids.map(i => {
        const w = gewicht16(t.G[i]);
        return t.G[i].map(([b], k) => [b, w[k] / 65535]);
      });
      const { bindung, normale } = rueckbindung(rig, ids.map(i => t.P[i]), ids.map(i => t.N[i]), G);
      // Die sehr schmalen Saumstreifen können im Atlas selbst die
      // Nachbarinsel treffen. Auf beiden Seiten den Wollköper im
      // Fadenlauf verwenden. Rot .060 kennzeichnet nur diese Streifen.
      const farbe = /^hose-besatz-(saumbruch|umschlagkante)$/.test(t.name)
        ? [.060, .03968, .02763] : t.name.includes('besatz') ? [1, 1, 1] : futter[art];
      ids.forEach((i, k) => {
        z.P.push(...bindung[k].toArray()); z.N.push(...normale[k].toArray());
        z.uv.push(...t.uv[i]); z.faden.push(...t.faden[i]); z.C.push(...farbe);
        for (let j = 0; j < 4; j++) {
          const g = G[k][j];
          z.J.push(g ? rig.nr.get(g[0]) : 0); z.W.push(g?.[1] ?? 0);
        }
      });
      for (const i of t.I) z.I.push(neu.get(i));
    }
    bereiche[art] = [start, z.I.length - start];
    assert(bereiche[art][1] > 0, art + ' leer');
  }
  assert(z.I.length / 3 <= frei, 'Sichtbare Figur über 90.000 Dreiecken');
  return { z, bereiche, bahnen };
}

function schreibeNetz(d, p, z) {
  const feld = (art, a, norm = false) => d.createAccessor().setBuffer(d.getRoot().listBuffers()[0])
    .setType(art).setArray(a).setNormalized(norm);
  for (const s of p.listSemantics()) p.setAttribute(s, null);
  const w = new Uint16Array(z.W.length);
  for (let i = 0; i < z.W.length; i += 4) {
    const summe = z.W[i] + z.W[i + 1] + z.W[i + 2] + z.W[i + 3];
    assert(summe > 0);
    let rest = 65535;
    for (let k = 0; k < 4; k++) {
      w[i + k] = Math.min(rest, Math.round(65535 * z.W[i + k] / summe));
      rest -= w[i + k];
    }
    w[i] += rest;
  }
  const Index = z.P.length / 3 < 65535 ? Uint16Array : Uint32Array;
  p.setIndices(feld('SCALAR', Index.from(z.I)))
    .setAttribute('POSITION', feld('VEC3', Float32Array.from(z.P, v => Math.round(v * 1048576) / 1048576)))
    .setAttribute('NORMAL', feld('VEC3', Int16Array.from(z.N, v => Math.round(v * 32767)), true))
    .setAttribute('JOINTS_0', feld('VEC4', Uint8Array.from(z.J)))
    .setAttribute('WEIGHTS_0', feld('VEC4', w, true));
  if (z.C.length) p.setAttribute('COLOR_0', feld('VEC3', Uint16Array.from(z.C, v => Math.round(65535 * T.MathUtils.clamp(v, 0, 1))), true));
  if (z.uv.length) {
    p.setAttribute('TEXCOORD_0', feld('VEC2', Uint16Array.from(z.uv, v => {
      assert(v >= -.00001 && v <= 1.00001, 'Atlas außerhalb 0..1');
      return Math.round(65535 * T.MathUtils.clamp(v, 0, 1));
    }), true));
    p.setAttribute('TEXCOORD_1', feld('VEC2', Float32Array.from(z.faden, v => Math.round(v * 65536) / 65536)));
  }
}

export async function karten(ordner) {
  const lies = async (name, grau = false) => {
    const bild = sharp(await readFile(join(ordner, name + '.png'))).removeAlpha();
    const { data, info } = await (grau ? bild.extractChannel(0) : bild.toColourspace('srgb')).raw().toBuffer({ resolveWithObject: true });
    assert(info.width === 2048 && info.height === 2048 && info.channels === (grau ? 1 : 3), 'Kartenformat ' + name);
    return data;
  };
  const farbe = await lies('farbe'), normale = await lies('normale'), maske = await lies('maske', true);
  const ao = await lies('ao', true), rau = await lies('rauheit', true), orm = Buffer.alloc(3 * ao.length);
  for (let i = 0; i < ao.length; i++) {
    orm[3 * i] = ao[i]; orm[3 * i + 1] = rau[i]; orm[3 * i + 2] = maske[i] > 220 ? 255 : 0;
  }
  return { farbe, normale, maske, orm, breite: 2048 };
}

async function material(d, p, bilder) {
  const m = d.createMaterial('Schneider').setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1);
  p.setMaterial(m);
  const textur = name => d.createTexture('Schneider ' + name).setMimeType('image/webp');
  const farbe = textur('Farbe'), normale = textur('Normale'), orm = textur('Verdeckung Rauheit Metall'), maske = textur('Stoffmaske');
  const webp = (daten, optionen, channels = 3) => sharp(daten, { raw: { width: bilder.breite, height: bilder.breite, channels } })
    .webp(optionen).toBuffer();
  maske.setImage(await webp(bilder.maske, { lossless: true }, 1));
  m.setBaseColorTexture(farbe).setNormalTexture(normale).setMetallicRoughnessTexture(orm)
    .setOcclusionTexture(orm).setEmissiveTexture(maske).setEmissiveFactor([0, 0, 0]);
  return async guete => {
    farbe.setImage(await webp(bilder.farbe, { quality: guete, smartSubsample: true }));
    normale.setImage(await webp(bilder.normale, { quality: guete, smartSubsample: true }));
    orm.setImage(await webp(bilder.orm, { quality: guete, smartSubsample: true }));
  };
}

// Kopf samt Haube, Brust und Händen aus der bereits farbabgeglichenen
// Fernfigur. Zusammenhängende Inseln statt eines Schnitts durch die Arme.
function fernhaut(p) {
  const P = p.getAttribute('POSITION'), I = p.getIndices().getArray();
  const eltern = Array.from({ length: P.getCount() }, (_, i) => i);
  function wurzel(i) {
    while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]];
    return i;
  }
  for (let i = 0; i < I.length; i += 3) {
    eltern[wurzel(I[i])] = wurzel(I[i + 1]);
    eltern[wurzel(I[i + 1])] = wurzel(I[i + 2]);
  }
  const inseln = new Map(), aus = [];
  for (const i of I) {
    const k = wurzel(i);
    if (!inseln.has(k)) inseln.set(k, []);
    inseln.get(k).push(i);
  }
  for (const f of inseln.values()) {
    const box = new T.Box3().setFromPoints(f.map(i => vektor(P, i)));
    if (box.min.y > 1.45 && box.max.y > 1.7 ||
        box.min.y > 1.35 && box.max.y < 1.53 && (box.min.x > .65 || box.max.x < -.65 || box.min.y < 1.42 && box.min.x > -.15 && box.max.x < .15)) aus.push(...f);
  }
  assert(aus.length > 2400 * 3 && aus.length < 3500 * 3, 'Unerwartete Inseln der Fernfigur');
  return aus;
}

export function fernfassung(fern, nah, bereiche, bilder, { bau = BAU, ton = () => [1, 1, 1], weit = { hemd: 1720, weste: 1200, hose: 1730 }, fest } = {}) {
  const basis = netz(fern, 'Fernfigur_Feet'), kleid = netz(nah, 'SchneiderKleid');
  const z = zeichnung(), schatten = zeichnung(), I = fernhaut(basis);
  kopiere(z, basis, I);
  kopiere(schatten, basis, vereinfache(basis.getAttribute('POSITION').getArray(), I, 800));
  const breite = bilder.breite;
  const farbe = art => i => {
    const [x, y] = kleid.getAttribute('TEXCOORD_0').getElement(i, []).map(v => Math.min(breite - 1, Math.floor(v * breite)));
    const o = 3 * (y * breite + x);
    const f = bilder.farbe;
    return new T.Color().setRGB(f[o] / 255, f[o + 1] / 255, f[o + 2] / 255, T.SRGBColorSpace).toArray().map((v, k) => v * ton(art)[k]);
  };
  // Außenbahnen im Fernmodell über UV-Nähte hinweg vereinfachen.
  const pos = kleid.getAttribute('POSITION').getArray(), gleich = MeshoptSimplifier.generatePositionRemap(pos, 3);
  for (const [art, klein] of [['hemd', 900], ['weste', 630], ['hose', 950]]) {
    const [start, n] = bereiche[art];
    const idx = Uint32Array.from(kleid.getIndices().getArray().subarray(start, start + n), i => gleich[i]);
    // D1844: `fest` nimmt eine Bahn aus dem Ziel ihrer Art und vereinfacht sie für sich, sonst wird ein Kragen eckig.
    const extra = fest?.art === art ? Uint32Array.from(kleid.getIndices().getArray().subarray(fest.ab, fest.ab + fest.n), i => gleich[i]) : null;
    if (extra) { kopiere(z, kleid, vereinfache(pos, extra, fest.ziel), farbe(art)); kopiere(z, kleid, vereinfache(pos, Uint32Array.from([...idx.subarray(0, fest.ab - start), ...idx.subarray(fest.ab - start + fest.n)]), weit[art]), farbe(art)); } else
    kopiere(z, kleid, vereinfache(pos, idx, weit[art]), farbe(art));
    kopiere(schatten, kleid, vereinfache(pos, idx, klein));
  }
  const schuh = netz(nah, 'Stiefel_Feet');
  const sohle = ziel => vereinfache(schuh.getAttribute('POSITION').getArray(), schuh.getIndices().getArray(), ziel);
  kopiere(z, schuh, sohle(850));
  kopiere(schatten, schuh, sohle(500));
  schatten.C = [];
  assert(z.I.length <= 9000 * 3 && schatten.I.length <= 4000 * 3);
  schreibeNetz(fern, basis, z);
  for (const d of [fern, nah]) {
    schreibeNetz(d, netz(d, 'Schattenhuelle'), schatten);
    for (const n of d.getRoot().listNodes()) if (n.getMesh()) n.setExtras({ ...n.getExtras(), bau });
  }
}

// Die alte Rückbindung mischt am Ellbogen drei weit auseinanderliegende
// Drehzentren. Für die neue Ärmelbindung den tatsächlichen Stand beilegen,
// einschließlich der beiden Drallstufen. Auch Fernnetz und Schatten verwenden
// dieselben Standmatrizen. Die Haut der Hände bleibt an ihren alten Knochen.
export function aermelstand(rig) {
  return Object.fromEntries([...rig.lagen[0]]
    .filter(([name]) => /^(?:(?:clavicle|upperarm|lowerarm|unterarm_mitte|unterarm_ende)_[lr]|spine_0[123]|pelvis|neck_01)$/.test(name))
    .map(([name, matrix]) => [name, matrix.toArray()]));
}

export async function vorbereiten(d) {
  await d.transform(prune({ keepLeaves: true, keepAttributes: true, keepSolidTextures: true }));
  d.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
}

// Mit künstlichen Netzen auch ohne Blender und MPFB vollständig im Speicher prüfbar.
/**
 * `reserve`: so weit bleibt das Hemd unter der Weste stehen (m). `roh`: Nahfigur nach dem Armzug, vor dem Ausputz (D1735).
 * `eigen`: auf dem Körper der Figur gefallen und mit grundlage.py hierher gelegt (D1767).
 */
export async function einkleiden(teile, bilder, quelle = hautquelle, { reserve = .025, roh = false, eigen = false } = {}) {
  await bereit;
  const nah = await io.read(HELD + 'm-foerster-fein.glb'), fern = await io.read(HELD + 'm-foerster-fern.glb');
  const rig = await skelett(nah), kopf = netz(nah, 'Kopf'), alt = netz(nah, 'Magd_Kleid_Feet');
  assert.deepEqual(fern.getRoot().listSkins()[0].listJoints().map(b => b.getName()), rig.gelenke.map(b => b.getName()));
  if (teile.some(t => t.name === 'hemd-passe')) {
    const schnittRig = await skelett(await io.read(HELD + 'm-bauer.glb'));
    passform(teile, schnittRig.bein, rig, alt, eigen);
  }
  verdecktes(teile, kopf, rig);
  const haut = await quelle(rig.gelenke, rig, alt);
  const kleid = trenneStiefel(nah, alt);
  const rest = zahl(kopf) + zahl(netz(nah, 'Haar_Long')) + zahl(alt);
  uebertrage(teile, haut, rig, 90000 - rest, reserve);
  if (eigen) for (const t of teile) if (/^hemd-(aermel|vorderteil|ruecken|passe)/.test(t.name)) { const n = faltenpaare(t); if (n) console.log(t.name, n, 'gefaltete Dreiecke entfernt'); }
  const { z, bereiche, bahnen } = kleidnetz(teile, rig, 90000 - rest);
  schreibeNetz(nah, kleid, z);
  const n = knoten(nah, 'SchneiderKleid');
  n.setExtras({ ...n.getExtras(), schneider: bereiche, bahnen });
  n.getMesh().setExtras({ schneider: bereiche, bahnen });
  fernfassung(fern, nah, bereiche, bilder);
  if (bahnen['hemd-passe']) {
    const stand = aermelstand(rig);
    for (const d of [nah, fern]) for (const o of d.getRoot().listNodes()) {
      if (['SchneiderKleid', 'Fernfigur_Feet', 'Schattenhuelle'].includes(o.getName())) {
        o.setExtras({ ...o.getExtras(), aermelstand: stand });
      }
    }
  }
  const packe = await material(nah, kleid, bilder);
  await vorbereiten(fern);
  const weit = await io.writeBinary(fern);
  for (const guete of [88, 78, 68, 58]) {
    await packe(guete);
    if (guete === 88) await vorbereiten(nah);
    const fein = await io.writeBinary(nah);
    if (fein.length <= 5000000 && weit.length <= 5000000) {
      console.log('D1690 · Dreiecke', Object.fromEntries(Object.entries(bereiche).map(([k, [, n]]) => [k, n / 3])),
        'sichtbar', rest + zahl(kleid), 'Schatten', zahl(netz(nah, 'Schattenhuelle')), 'fern', zahl(netz(fern, 'Fernfigur_Feet')),
        'WebP-Qualität', guete, 'Byte nah/fern', fein.length, weit.length);
      if (!bahnen['hemd-passe']) return { fein, weit };
      const { backeArmzug } = await import('./armzug.mjs');
      if (roh) return { fein: await backeArmzug(fein), weit };
      return { fein: await ausputz(await backeArmzug(fein), { rueckbindung, skelett }), weit };
    }
  }
  throw new Error('5 MB überschritten, keine Ausgabe');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--ausputz') {
    const [, , , quelle, ziel] = process.argv;
    assert(ziel && resolve(quelle) !== resolve(ziel), 'R8 und eigene Ausgabedatei angeben');
    await writeFile(ziel, await ausputz(await readFile(quelle), { rueckbindung, skelett }));
  } else {
    const ordner = process.argv[2] ?? join(ORT, 'tragbar-r6');
    const teile = schnitt(await io.read(join(ordner, 'tragbar.glb')));
    const { fein, weit } = await einkleiden(teile, await karten(ordner));
    await writeFile(join(process.argv[3] ?? ORT, 'm-foerster-schneider-fern.glb'), weit);
    await writeFile(join(process.argv[3] ?? ORT, 'm-foerster-schneider.glb'), fein);
  }
}
