/** D1338. node tools/kimodoclips.mjs aus dem Stamm, Eingabe siehe kimododaten.mjs.
 * Die GLB enthält nur Bewegung. Weg (m), Fußphase, Kontaktbits und Drehung stehen
 * je Schlüssel in den Extras, damit die Laufzeit auch rückwärts aus dem Bremsweg lesen kann. */
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Bone, Quaternion as Q, Vector3 as V, MathUtils } from 'three';
import { tsImport } from 'tsx/esm/api';
import { readFileSync } from 'node:fs';
import { kimododaten } from './kimododaten.mjs';

const { zweiKnochen } = await tsImport('../src/spieler/fussik.ts', import.meta.url);
const { sohlenpunkte } = await tsImport('../src/figur/fortbewegung.ts', import.meta.url);
const { gang, kimodo } = JSON.parse(readFileSync('content/figurlaufzeit.json'));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder});
const pfad = 'public/figuren/held/held-clips', d = await io.read(pfad + '.glb'), wurzel = d.getRoot();
const knoten = Object.fromEntries(wurzel.listNodes().map(n => [n.getName(), n]));
const { loslaufen_anhalten: trab, wende } = kimododaten(knoten);
const kn = {};
for (const [k, n] of Object.entries(knoten)) {
  const b = kn[k] = new Bone();
  b.position.fromArray(n.getTranslation()); b.quaternion.fromArray(n.getRotation()); b.scale.fromArray(n.getScale());
}
for (const [k, n] of Object.entries(knoten)) for (const kind of n.listChildren()) kn[k].add(kn[kind.getName()]);
const ort = k => kn[k].getWorldPosition(new V()), basis = kn.root.getWorldQuaternion(new Q());
const lokal = basis.clone().invert(), vor = new V(0, 0, -1), hoch = new V(0, 1, 0);
const um = a => new Q().setFromAxisAngle(hoch, a), glatt = MathUtils.smoothstep;
const spiegel = k => k.replace(/_[lr]$/, s => s === '_l' ? '_r' : '_l');
const rechts = q => new Q(q.x, -q.y, -q.z, q.w);
for (const k of trab.namen) {
  if (rechts(kn[k].quaternion).angleTo(kn[spiegel(k)].quaternion.clone().normalize()) > .003 ||
      kn[k].position.clone().multiply(new V(-1, 1, 1)).distanceTo(kn[spiegel(k)].position) > .001)
    throw Error('Ruhelage nicht spiegelbar: ' + k);
}
for (const clip of wurzel.listAnimations()) {
  clip.listSamplers().forEach(s => s.dispose());
  clip.listChannels().forEach(c => c.dispose());
  clip.dispose();
}
const zahlen = (typ, a) => d.createAccessor().setType(typ).setArray(Float32Array.from(a)).setBuffer(wurzel.listBuffers()[0]);
function schreibe(name, reihe, gespiegelt = false) {
  const clip = d.createAnimation('Kim_' + name), zeit = zahlen('SCALAR', reihe.map((_, i) => i / 30));
  const daten = reihe.map(b => [b.weg - reihe[0].weg, b.phase + (gespiegelt ? .5 : 0),
    gespiegelt ? ((b.bits >> 2) | ((b.bits & 3) << 2)) : b.bits, gespiegelt ? -b.gier : b.gier, b.lot]);
  clip.setExtras({ scheitel: reihe.find(b => b.i === 80 && b.gier)?.weg, bahn: daten.map(r => r.map(x => +x.toFixed(7))) });
  function spur(k, pfad, werte) {
    if (!werte.every(Number.isFinite)) throw Error(name + ' ' + k);
    const s = d.createAnimationSampler().setInput(zeit).setOutput(zahlen(pfad === 'rotation' ? 'VEC4' : 'VEC3', werte));
    clip.addSampler(s).addChannel(d.createAnimationChannel().setSampler(s).setTargetNode(knoten[k]).setTargetPath(pfad));
  }
  spur('pelvis', 'translation', reihe.flatMap(({p}) => [gespiegelt ? -p.x : p.x, p.y, p.z]));
  for (const k of trab.namen) {
    let alt;
    spur(k, 'rotation', reihe.flatMap(b => {
      const q = gespiegelt ? rechts(b.q[spiegel(k)]) : b.q[k].clone();
      if (alt && alt.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      alt = q;
      return q.toArray();
    }));
  }
  console.log(name, reihe.length, 'Bilder, m', daten.at(-1)[0].toFixed(3));
}

// Linker Aufsatz ganzzahlig, rechter dazwischen. Am Umkehrpunkt bleibt die
// Drehung in der Aufnahme, ihr glatter Anteil geht an die Figurgruppe.
function schnitt(quelle, von, bis, aufsatz, kehrt = false) {
  const bilder = quelle.bilder, punkt = i => new V(...bilder[i].p).applyQuaternion(basis);
  const a = punkt(von), b = punkt(bis), dreh = kehrt ? 0 : -Math.atan2(a.x - b.x, a.z - b.z);
  const bahn = i => punkt(i).sub(a).applyQuaternion(um(dreh));
  const mitte = kehrt ? 80 : bis, aus = [];
  let weg = 0, laenge = 0;
  for (let i = von; i <= bis; i++) {
    const bild = bilder[i], p = bahn(i), gier = kehrt ? Math.PI * glatt(i, 66, 87) : 0;
    const j = Math.max(1, aufsatz.findIndex(t => t >= i)), links = aufsatz[j - 1];
    const phase = (j - 1 + (i - links) / (aufsatz[j] - links)) / 2;
    const bits = bild.boden.reduce((s, v, k) => s | (Number(v) << k), 0);
    // Seitliches Wiegen nicht als Weg zählen. Auf dem Rückweg steigt die Bogenlänge weiter.
    const ds = i === von ? 0 : Math.max(.0001, (p.z - bahn(i - 1).z) * (i > mitte ? 1 : -1));
    laenge += ds;
    const dehnung = 1 + (kimodo.schrittFaktor - 1) * (kehrt ? 0 : glatt(i, 43, 74) * (1 - glatt(i, 119, 142)));
    weg += ds * dehnung;
    const q = Object.fromEntries(trab.namen.map(k => [k, new Q(...bild.q[k]).normalize()]));
    q.pelvis.premultiply(lokal.clone().multiply(um(dreh - gier)).multiply(basis));
    // Die Wende weicht nach dem Scheitel etwas seitlich ab. Nur die mittlere Bahn abziehen.
    // Die Laufspur driftet in der Vorlage quer um Dezimeter. Der Mittelwert
    // über einen Doppelschritt ist die Bahn, die Abweichung bleibt im Becken.
    if (!kehrt) {
      let summe = 0;
      for (let j = -12; j <= 12; j++) summe += bahn(i+j).x;
      p.x -= summe / 25;
    }
    if (kehrt) p.x -= i <= mitte ? bahn(mitte).x * laenge / -bahn(mitte).z
      : bahn(mitte).x + (bahn(bis).x - bahn(mitte).x) * (p.z - bahn(mitte).z) / (bahn(bis).z - bahn(mitte).z);
    p.set(p.x, a.y + p.y, 0).applyQuaternion(um(-gier)).applyQuaternion(lokal);
    aus.push({p, q, phase, bits, gier, weg, dehnung, lot: 0, i});
  }
  return aus;
}

function stelle(b) {
  for (const k of trab.namen) kn[k].quaternion.copy(b.q[k]);
  kn.pelvis.position.copy(b.p);
  kn.root.updateWorldMatrix(true, true);
}
function sohle(s) {
  const { ferse, ballen } = sohlenpunkte(ort('foot_' + s), ort('ball_' + s), gang.sohle);
  return [ferse, ballen].map(p => new V(p.x, p.y, p.z));
}

// Stützpunkt in Weltkoordinaten festhalten, einschließlich Abrollen. Die
// Schrittlänge ändert den Abstand der Aufsätze, nie die Länge eines Knochens.
function stuetzen(reihe) {
  const seiten = ['l', 'r'], halt = [null, null], orte = [];
  for (const b of reihe) {
    stelle(b);
    const z = b.i > 80 && b.gier ? b.weg - 2 * reihe.find(r => r.i === 80).weg : -b.weg;
    const ziele = seiten.map((s, j) => {
      const f = ort('foot_' + s), ziel = f.clone(), punkte = sohle(s), maske = (b.bits >> (2 * j)) & 3;
      ziel.z *= b.dehnung;
      if (!maske) { halt[j] = null; return ziel; }
      const k = maske === 1 ? 0 : maske === 2 ? 1 : (halt[j]?.k ?? 0);
      const welt = punkte[k].clone().add(ziel.clone().sub(f)).applyQuaternion(um(b.gier));
      welt.z += z;
      if (!halt[j] || halt[j].k !== k) {
        const ort = welt.clone();
        if (halt[j]) ort.add(halt[j].delta);
        halt[j] = {ort, k};
      }
      const delta = halt[j].delta = halt[j].ort.clone().sub(welt);
      ziel.add(delta.clone().applyQuaternion(um(-b.gier)));
      ziel.y = f.y - Math.min(...punkte.map(p => p.y));
      return ziel;
    });
    let tiefer = 0;
    for (const [j, s] of seiten.entries()) {
      const v = ziele[j].clone().sub(ort('thigh_' + s));
      const l = kn['calf_' + s].position.length() + kn['foot_' + s].position.length() - .002;
      if ((b.bits >> (2*j)) & 3) tiefer = Math.max(tiefer, -v.y - Math.sqrt(Math.max(0, l*l - v.x*v.x - v.z*v.z)));
    }
    b.p.add(new V(0, -tiefer, 0).applyQuaternion(lokal));
    stelle(b);
    for (const [j, s] of seiten.entries()) {
      const k = ['thigh_', 'calf_', 'foot_'].map(n => n+s);
      zweiKnochen(...k.map(n => kn[n]), ziele[j], vor);
      for (const n of k) b.q[n].copy(kn[n].quaternion);
    }
    // Segmentmitten als Massenmodell. Vorhandene Neigung in der Mitte
    // jeder Stützphase ermitteln, über den Flug hinweg interpolieren.
    const schwer = new V();
    for (const [a, e, anteil] of kimodo.segmente) {
      for (const s of a.endsWith('_') ? ['l', 'r'] : [''])
        schwer.addScaledVector(ort(a+s).lerp(ort(e+s), .5), anteil);
    }
    orte.push(seiten.map((s, j) => {
      const maske = (b.bits >> (2*j)) & 3, [f, a] = sohle(s);
      const punkt = maske === 1 ? f : maske === 2 ? a : f.lerp(a, .5);
      return maske ? Math.atan2(punkt.z - schwer.z, schwer.y - punkt.y) : null;
    }));
  }
  const marken = [];
  for (const j of [0, 1]) for (let i = 0; i < reihe.length;) {
    if (orte[i][j] === null) { i++; continue; }
    const start = i;
    let summe = 0;
    while (i < reihe.length && orte[i][j] !== null) summe += orte[i++][j];
    marken.push([(start + i - 1) / 2, summe / (i - start)]);
  }
  marken.sort((a,b) => a[0]-b[0]);
  for (const [i, b] of reihe.entries()) {
    const a = marken.findLast(m => m[0] <= i) ?? marken[0], e = marken.find(m => m[0] > i) ?? a;
    b.lot = MathUtils.lerp(a[1], e[1], a === e ? 0 : glatt(i, a[0], e[0]));
  }
}

const trabBilder = schnitt(trab, 23, 167, [21, 34, 48, 61, 75, 87, 99, 112, 124, 136, 149, 167]);
const kurve = schnitt(wende, 31, 120, [16, 27, 37, 49, 62, 78, 85, 97, 112, 124], true);
stuetzen(trabBilder); stuetzen(kurve);
const teil = (von, bis) => trabBilder.filter(b => b.i >= von && b.i <= bis);
const lauf = teil(82, 106).map(b => {
  // Über den zweiten Schritt bis zum Abheben in den ersten Zyklus
  // zurückblenden. Die Sohle wird in der Laufzeit am Aufsatz verankert.
  const alt = trabBilder[b.i - 23 - 24], t = glatt(b.i, 94, 105);
  const q = Object.fromEntries(trab.namen.map(k => [k, b.q[k].clone().slerp(alt.q[k], t)]));
  return {...b, p:b.p.clone().lerp(alt.p, t), q, lot:MathUtils.lerp(b.lot,alt.lot,t)};
});
// Naht in die Flugphase legen. Beide Nachbarn haben dieselbe Tangente
// pro Meter (Spiegelung am Endschlüssel auf der Einheitskugel).
const start = lauf[0], ende = lauf.at(-1), davor = lauf.at(-2), danach = lauf[1];
// Gleicher Abstand auf beiden Seiten, damit die Geschwindigkeit auch bei
// gleichförmigem Abspielen der GLB ohne Wegsteuerung schließt.
davor.weg = ende.weg - (danach.weg - start.weg);
ende.p.copy(start.p); ende.lot = start.lot; ende.phase = start.phase + 1;
davor.p.copy(start.p).lerp(danach.p, -1);
for (const k of trab.namen) {
  ende.q[k] = start.q[k].clone();
  davor.q[k] = start.q[k].clone().slerp(danach.q[k], -1).normalize();
}
schreibe('Anlauf', teil(23, 82));
schreibe('Lauf', lauf);
schreibe('Auslauf', teil(94, 167));
schreibe('AuslaufR', teil(94, 167), true);
schreibe('Links', kurve);
schreibe('Rechts', kurve, true);
await d.transform(prune({propertyTypes: [PropertyType.ACCESSOR, PropertyType.ANIMATION_SAMPLER, PropertyType.BUFFER]}));
await io.write(pfad + '-kimodo.glb', d);
