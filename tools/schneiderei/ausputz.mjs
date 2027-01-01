/** D1690 · Fertige Nahfassung nach dem Armzug ausarbeiten. Maße in m.
 * Nur beim Bau. Derselbe Durchgang lässt sich auf die gesicherte R8 anwenden. */
import { kragen, halsweite } from './kragen.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { menschlicheMasse, haltungFuer } from '../../src/spieler/koerpermass.ts';
import { drehtMit } from '../../src/spieler/unterarm.ts';
import { MeshBVH } from 'three-mesh-bvh';

const v = () => new T.Vector3();
const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const ort = p => p.toArray().map(x => Math.round(x * 1e4)).join('/');
const loden = /^weste-(vorderteil|ruecken|stehkragen|seite)/;

// Gegensinnig durchlaufene Kanten verschwinden auch an UV-Nähten.
// Die verbliebenen drei Säume werden jeweils in einem Zug umgelegt.
function raender(P, I) {
  const frei = new Map(), id = P.map(ort);
  for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) {
    const a = I[k + j], b = I[k + (j + 1) % 3];
    if (!frei.delete(id[b] + ':' + id[a])) frei.set(id[a] + ':' + id[b], [a, b]);
  }
  const weiter = new Map([...frei.values()].map(([a, b]) => [id[a], [a, id[b]]]));
  assert.equal(weiter.size, frei.size);
  const aus = [];
  while (weiter.size) {
    const start = weiter.keys().next().value, kreis = [];
    let k = start;
    do {
      const [a, b] = weiter.get(k);
      kreis.push(a);
      weiter.delete(k);
      k = b;
    } while (k !== start);
    aus.push(kreis);
  }
  assert.equal(aus.length, 3, 'Zwei Armlöcher und eine umlaufende Außenkante erwartet');
  return aus;
}

// Tangentialer Kreisbogen im lokalen Stoffquerschnitt. Den tiefsten
// Punkt beibehalten, den Versatz in die benachbarten Reihen auslaufen lassen.
function ecken(P, bahnen) {
  for (const seite of ['p', 'm']) {
    const ids = [...new Set(bahnen['weste-vorderteil-' + seite])];
    const spitze = P[ids.reduce((a, b) => P[a].y < P[b].y ? a : b)].clone();
    const quer = v().set(Math.sign(spitze.x) * .8, 0, .6);
    const r = .027, neigung = .32;
    const winkel = Math.PI / 2 + neigung;
    // Das Vorderteil ist am Saum leicht durchgebogen. Auf beiden
    // Schenkeln den räumlichen Abstand ab der alten Ecke verwenden.
    for (const i of ids) {
      const p = P[i], delta = p.clone().sub(spitze);
      const x = delta.dot(quer), y = delta.y;
      if (x > .080 || y > .080) continue;
      const innen = Math.min(x, y - x * Math.tan(neigung));
      const lauf = (x > y ? 1 : -1) * delta.length();
      const f = (1 - stufe(.001, .024, innen)) * (1 - stufe(.036, .077, Math.abs(lauf)));
      const t = T.MathUtils.clamp((lauf / .036 + 1) / 2, 0, 1);
      const bogen = Math.PI + winkel * t;
      const auslauf = Math.max(0, lauf - .036);
      const u = r * (1 + Math.cos(bogen)) + auslauf * Math.cos(neigung);
      const h = r * (1 + Math.sin(bogen)) + auslauf * Math.sin(neigung) + Math.max(0, -lauf - .036);
      const rand = Math.max(0, innen);
      p.addScaledVector(quer, f * (u + rand - x));
      p.y += f * (h + rand - y);
    }
  }
}

function normalfeld(P, I) {
  const feld = new Map();
  for (let k = 0; k < I.length; k += 3) {
    const p = I.slice(k, k + 3).map(i => P[i]);
    const n = new T.Triangle(...p).getNormal(v());
    for (const a of p) {
      const id = ort(a);
      if (!feld.has(id)) feld.set(id, v());
      feld.get(id).add(n);
    }
  }
  for (const a of feld.values()) a.normalize();
  return i => feld.get(ort(P[i]));
}

function umschlag(P, bahnen, punkt) {
  const I = Object.keys(bahnen).filter(n => loden.test(n)).flatMap(n => bahnen[n]);
  const normal = normalfeld(P, I);
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(I));
  const aus = [];
  for (const kreis of raender(P, I)) {
    const n = kreis.length, bei = k => kreis[(k + n) % n];
    let weg = 0, davor;
    for (let k = 0; k <= n; k++) {
      const i = bei(k), p = P[i], a = P[bei(k - 1)], b = P[bei(k + 1)];
      if (k) weg += p.distanceTo(a);
      const tangente = p.clone().sub(a).normalize().add(b.clone().sub(p).normalize()).normalize();
      const oben = normal(i).clone().multiplyScalar(2).add(normal(bei(k - 1))).add(normal(bei(k + 1))).normalize();
      const richtung = P[bei(k + 4)].clone().sub(P[bei(k - 4)]).normalize();
      const innen = v().crossVectors(oben, richtung.lerp(tangente, .04)).normalize();
      const auf = baum.closestPointToPoint(p.clone().addScaledVector(innen, .0105)).point;
      // Am Bruch ist der Loden doppelt, am Einstich wieder eng auf
      // der Bahn. Die drei Reihen teilen die Bindung der Ansatzkante.
      const bruch = p.clone().addScaledVector(oben, .0045);
      const ende = auf.addScaledVector(oben, .0006).sub(bruch).clampLength(.0092, .0118).add(bruch);
      const reihe = [
        punkt(i, p, innen.clone().negate(), [.12, .01, .01], [weg, 1.0045]),
        punkt(i, bruch, oben.clone().addScaledVector(innen, -.76).normalize(),
          [.12, .01, .01], [weg, 1]),
        punkt(i, ende, oben.clone().addScaledVector(innen, .55).normalize(),
          [.12, .01, .01], [weg, .9895]),
      ];
      if (k) for (let j = 0; j < 2; j++) {
        aus.push(davor[j], reihe[j], reihe[j + 1], davor[j], reihe[j + 1], davor[j + 1]);
      }
      davor = reihe;
    }
  }
  bahnen['weste-umschlag'] = aus;
}

// Die Schnittkoordinaten der drei Flicken beginnen in einer Ecke.
// Stiche quer zum Rand mit festem, unregelmäßigem Abstand. Jedes
// Garnstück sitzt im selben lokalen Bezugssystem wie sein Einstich.
function stopfen(P, bahnen, faden, punkt, farbe) {
  let folge = 1690;
  const zufall = () => (folge = (Math.imul(folge, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const name of Object.keys(bahnen).filter(n => n.includes('flicken'))) {
    const art = name.split('-')[0];
    const basis = bahnen[art + '-vorderteil-' + (name.endsWith('rechts') ? 'm' : 'p')];
    const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(basis));
    const ids = [...new Set(bahnen[name])];
    const uv = i => new T.Vector2(Math.abs(faden(i)[0]), 1 - faden(i)[1]);
    const mass = new T.Box2().setFromPoints(ids.map(uv)).max;
    const ab = (i, x, y) => uv(i).distanceToSquared(new T.Vector2(x, y));
    const naechster = (x, y) => ids.reduce((a, b) => ab(a, x, y) < ab(b, x, y) ? a : b);
    const ecke = (x, y) => P[naechster(x, y)].clone();
    const a = ecke(0, 0), u = ecke(mass.x, 0).sub(a).normalize(), w = ecke(0, mass.y).sub(a).normalize();
    const normal = v().crossVectors(u, w).normalize();
    if (normal.z > 0) normal.negate();
    for (const i of ids) {
      // Die unteren Punkte der Seitenwand bleiben am Tuch.
      // Nur die Decklage um 0,36 mm aufstellen.
      if (baum.closestPointToPoint(P[i]).distance > .0007) P[i].addScaledVector(normal, .00036);
      farbe(i, [.14, mass.x, mass.y]);
    }
    const aus = [];
    for (const seite of [-1, 1]) for (const quer of [false, true]) {
      const lang = quer ? mass.x : mass.y, zahl = Math.max(3, Math.round(lang / .0085));
      for (let j = 0; j < zahl; j++) {
        const s = (j + .35 + .3 * zufall()) * lang / zahl;
        const x = quer ? s : seite < 0 ? 0 : mass.x, y = !quer ? s : seite < 0 ? 0 : mass.y;
        const i = naechster(x, y);
        const an = P[i].clone().addScaledVector(u, x - uv(i).x).addScaledVector(w, y - uv(i).y);
        const h = baum.closestPointToPoint(an);
        const face = baum.geometry.index.array;
        const n = new T.Triangle(...Array.from(face.slice(h.faceIndex * 3, h.faceIndex * 3 + 3), k => P[k])).getNormal(v());
        if (n.dot(normal) < 0) n.negate();
        const langachse = (quer ? w : u).clone().multiplyScalar(seite)
          .addScaledVector(quer ? u : w, zufall() * .5 - .25).projectOnPlane(n).normalize();
        const querachse = v().crossVectors(n, langachse);
        const f = (x, y, z) => punkt(i, h.point.clone().addScaledVector(langachse, x)
          .addScaledVector(querachse, y).addScaledVector(n, z), n, [.16, .01, .01], [x, y]);
        const l = .0081 + .0013 * zufall(), r = .00086 + .00028 * zufall();
        const links = f(-.56 * l, 0, .0011), rechts = f(.44 * l, 0, -.00012);
        const vor = f(0, -r, .00235), hinten = f(0, r, .00235);
        aus.push(links, vor, hinten, vor, rechts, hinten);
      }
    }
    bahnen[name + '-zwirn'] = aus;
  }
}

// Neue schmale Dreiecke vervielfachen schon die kleine Scherung
// zwischen den Hautgewichten. Schlechte Kollapskandidaten sperren.
function ausduennen(P, idx, ziel, oben) {
  const pos = Float32Array.from(P.flatMap(p => p.toArray()));
  const fest = Uint8Array.from(P, p => Number(p.y > oben || p.y < 1.035));
  const nachbar = new Map(idx.map(i => [i, new Set()]));
  for (let j = 0; j < idx.length; j += 3) {
    const ids = idx.slice(j, j + 3);
    for (const i of ids) for (const k of ids) nachbar.get(i).add(k);
  }
  const bahn = Uint32Array.from(idx), merkmal = new Float32Array(P.length);
  for (let r = 0; r < 16; r++) {
    const [leicht] = MeshoptSimplifier.simplifyWithAttributes(bahn, pos, 3, merkmal, 1, [0],
      fest, ziel * 3, .05, ['LockBorder', 'Regularize']);
    let mehr = false; const behalten = new Set(leicht);
    for (let j = 0; j < leicht.length; j += 3) {
      const ids = leicht.subarray(j, j + 3), [a, b, c] = Array.from(ids, i => P[i]);
      const flaeche = new T.Triangle(a, b, c).getArea();
      if (flaeche > .036 * Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))) continue;
      for (const i of ids) for (const k of nachbar.get(i)) if (!fest[k] && !behalten.has(k)) { fest[k] = 1; mehr = true; }
    }
    if (!mehr) return Array.from(leicht);
  }
  throw new Error('Rückenvereinfachung ohne stabile Teilung');
}

// _KREUZ verschiebt bisher nur Punkte. Für die stark gedrehte
// Ellbogenbeuge auch die glatte Normale der korrigierten Fläche
// zurückbinden. Oktaederprojektion in die zwei freien Farbkanäle.
async function beugenormale(fein, bahnen, farbe) {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(parser => {
    parser.loadTextureImage = async () => new T.Texture();
    return { name: 'Stoffprobe' };
  });
  const lade = daten => lader.parseAsync(Uint8Array.from(daten).buffer, '');
  const { scene } = await lade(fein);
  const { animations } = await lade(await readFile('public/figuren/held/held-clips.glb'));
  menschlicheMasse(scene, 'm');
  drehtMit(scene);
  const m = scene.getObjectByName('SchneiderKleid');
  const clip = haltungFuer(animations, scene, 'm', true).find(c => c.name === 'Idle_Ruhig');
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  scene.updateMatrixWorld(true);
  assert.equal(m.morphTargetInfluences.at(-1), 1);
  const { skinIndex, skinWeight } = m.geometry.attributes;
  const { bones, boneInverses } = m.skeleton;
  const matrizen = bones.map((b, i) => m.bindMatrixInverse.clone().multiply(b.matrixWorld)
    .multiply(boneInverses[i]).multiply(m.bindMatrix));
  for (const seite of ['p', 'm']) {
    const idx = bahnen['hemd-aermel-' + seite], P = [];
    for (const i of new Set(idx)) P[i] = m.getVertexPosition(i, v());
    const feld = normalfeld(P, idx);
    for (const i of new Set(idx)) {
      const matrix = new T.Matrix4();
      matrix.elements.fill(0);
      for (let k = 0; k < 4; k++) {
        const mat = matrizen[skinIndex.getComponent(i, k)], w = skinWeight.getComponent(i, k);
        for (let j = 0; j < 16; j++) matrix.elements[j] += mat.elements[j] * w;
      }
      const n = feld(i).clone().transformDirection(matrix.invert());
      assert(n.lengthSq() > .99, 'Ungültige Normale in der Armbeuge');
      n.divideScalar(n.manhattanLength());
      const x = n.z >= 0 ? n.x : (1 - Math.abs(n.y)) * Math.sign(n.x || 1);
      const y = n.z >= 0 ? n.y : (1 - Math.abs(n.x)) * Math.sign(n.y || 1);
      farbe(i, [.52, .5 + .499 * x, .5 + .499 * y]);
    }
  }
}

export async function ausputz(fein, { rueckbindung, skelett, kragenLiegt = false, eigen = false }) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const d = await io.readBinary(fein), rig = await skelett(d);
  const knoten = d.getRoot().listNodes().find(n => n.getName() === 'SchneiderKleid');
  const netz = knoten.getMesh(), m = netz.listPrimitives()[0], I = m.getIndices().getArray();
  const a = k => m.getAttribute(k), wert = (k, i) => a(k).getElement(i, []);
  const bahnen = {};
  for (const [name, [start, l]] of Object.entries(knoten.getExtras().bahnen)) {
    bahnen[name] = Array.from(I.slice(start, start + l));
  }
  assert(a('_KREUZ') && !bahnen['weste-umschlag'], 'Nahfigur nach Armzug vor Ausputz erwartet');
  const alt = Array.from({ length: a('POSITION').getCount() }, (_, i) => new T.Vector3(...wert('POSITION', i)));
  const G = alt.map((_, i) => wert('JOINTS_0', i).map((b, j) =>
    [rig.gelenke[b].getName(), wert('WEIGHTS_0', i)[j]]).filter(([, w]) => w));
  const stand = rig.ziehe(alt, G), P = alt.map((_, i) => stand.getVertexPosition(i, v()));
  const vorher = P.map(p => p.clone());
  const neu = [], farbe = (i, c) => a('COLOR_0').setElement(i, c);
  function punkt(i, p, n, c, f, g) {
    neu.push({ i, p, n, c, f, g });
    return P.length + neu.length - 1;
  }
  await beugenormale(fein, bahnen, farbe);
  // Rundung der Westenspitzen, Rückenknick und Armauflage gelten nur für den Fall am Förster (D1767).
  if (!eigen) ecken(P, bahnen);
  for (const [name, idx] of Object.entries(bahnen)) {
    if (name.startsWith('weste-ruecken')) {
      // Den Knick zwischen Kreuz und Schulterblatt breit ausstreichen.
      // Unter dem Gürtel und an den Seitennähten nichts einziehen.
      if (!eigen) for (const i of new Set(idx)) {
        const p = P[i], f = 1 - stufe(.040, .14, Math.abs(p.x + .014));
        p.z += f * (.005 * Math.exp(-(((p.y - 1.10) / .034) ** 2)) - .003 * Math.exp(-(((p.y - 1.183) / .043) ** 2)));
      }
      bahnen[name] = ausduennen(P, idx, 1350, 1.290);
    } else if (name.startsWith('weste-vorderteil')) {
      bahnen[name] = ausduennen(P, idx, 1320, 1.29);
    }
    if (name === 'hemd-besatz-uebertritt-und-manschettenkanten' || name === 'hemd-steg' || name === 'hemd-kragen') {
      for (const i of new Set(idx)) farbe(i, [.51, .43287, .34157]);
    }
  }
  // Die verschränkten Arme drücken den doppelten Bruch an der
  // Auflage nach innen. Nur die vorhandene Kreuzform korrigieren.
  // Lage und Auslauf aus den Schnittpaaren im Brustraum von R8
  // mit aufgesetztem Besatz, +Z weist hier zum Bauch.
  const kreuz = a('_KREUZ');
  for (const [name, idx] of Object.entries(bahnen)) if (!eigen && name.startsWith('weste-')) {
    for (const i of new Set(idx)) {
      const p = P[i], d = Math.hypot(p.x - .058, p.y - 1.220, p.z + .153);
      if (d >= .093) continue;
      const [x, y, z, w] = kreuz.getElement(i, []);
      const hub = .0055 * (1 - stufe(.043, .093, d));
      const delta = [x * Math.abs(w), y * Math.abs(w), z * Math.abs(w) + hub * 1e7];
      const schritt = Math.max(1, Math.ceil(Math.max(...delta.map(Math.abs)) / 32767));
      kreuz.setElement(i, [...delta.map(a => Math.round(a / schritt)), schritt]);
    }
  }
  if (!eigen) halsweite(P, bahnen);
  umschlag(P, bahnen, punkt);
  stopfen(P, bahnen, i => wert('TEXCOORD_1', i), punkt, farbe);
  const knopf = kragen(P, bahnen, wert, punkt, G, kragenLiegt);
  const oberstoff = Object.keys(bahnen).filter(n => loden.test(n) || /flicken(-links|-rechts)?$/.test(n));
  const N = normalfeld(P, [...oberstoff, 'hemd-besatz-knoepfe'].flatMap(n => bahnen[n]));
  const altzahl = P.length;
  const aenderungen = P.flatMap((p, i) => p.equals(vorher[i]) || !N(i) ? [] : [{ i, p, n: N(i), ziel: i, g: knopf.get(i) }]);
  for (const feld of m.listAttributes()) {
    const daten = feld.getArray();
    const plus = new daten.constructor((altzahl + neu.length) * feld.getElementSize());
    plus.set(daten);
    feld.setArray(plus);
  }
  for (const [j, e] of neu.entries()) {
    const ziel = altzahl + j;
    for (const feld of m.listAttributes()) feld.setElement(ziel, feld.getElement(e.i, []));
    farbe(ziel, e.c);
    a('TEXCOORD_1').setElement(ziel, e.f);
    aenderungen.push({ ...e, ziel });
  }
  for (const { g, ziel } of aenderungen) {
    if (g) {
      const j = [0, 0, 0, 0], w = [0, 0, 0, 0];
      g.forEach(([b, f], k) => { j[k] = rig.nr.get(b); w[k] = f; });
      a('JOINTS_0').setElement(ziel, j);
      a('WEIGHTS_0').setElement(ziel, w);
      for (const name of m.listSemantics()) if (name.startsWith('_')) a(name).setElement(ziel, [0, 0, 0, 0]);
    }
  }
  const { bindung, normale } = rueckbindung(rig, aenderungen.map(e => e.p), aenderungen.map(e => e.n), aenderungen.map(e => e.g ?? G[e.i]));
  for (const [j, { ziel }] of aenderungen.entries()) {
    a('POSITION').setElement(ziel, bindung[j].toArray());
    a('NORMAL').setElement(ziel, normale[j].toArray());
  }
  const idx = [], bereiche = {}, namen = {};
  for (const art of ['hemd', 'weste', 'hose']) {
    const start = idx.length;
    for (const [name, feld] of Object.entries(bahnen)) if (name.startsWith(art + '-')) {
      namen[name] = [idx.length, feld.length];
      idx.push(...feld);
    }
    bereiche[art] = [start, idx.length - start];
  }
  console.log('Stoffdreiecke', idx.length / 3, 'Umschlag', bahnen['weste-umschlag'].length / 3);
  const rest = d.getRoot().listNodes().filter(o => o.getMesh() && o !== knoten && o.getName() !== 'Schattenhuelle')
    .flatMap(o => o.getMesh().listPrimitives()).reduce((summe, p) => summe + p.getIndices().getCount() / 3, 0);
  assert(idx.length / 3 <= 42000 && rest + idx.length / 3 <= 90000, 'Dreiecksgrenze überschritten');
  assert(altzahl + neu.length < 65536, 'Zu viele Punkte für 16-Bit-Indizes');
  m.getIndices().setArray(Uint16Array.from(idx));
  for (const o of [knoten, netz]) o.setExtras({ ...o.getExtras(), schneider: bereiche, bahnen: namen });
  compactPrimitive(m);
  for (const feld of d.getRoot().listAccessors()) if (!feld.getArray().some(x => x !== 0)) feld.setSparse(true);
  d.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const daten = await io.writeBinary(d);
  console.log('Nahfigur', daten.length, 'Byte');
  assert(daten.length <= 4640000);
  return daten;
}
