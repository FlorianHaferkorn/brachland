/** D1485–D1489 · Anschluss der Gelenkform an die gemeinsame Knochenpalette der Menschen. */
import * as T from 'three';
import { FORM, dicke, halbeDrehung, pruefeEcke, schub, sichereFlaechen, type Ecke, verteileLast, vierGewichte, type Gelenk, type Verbindung } from '../figur/gelenke.js';

interface Hilfe extends Verbindung {
  eltern: T.Bone;
  kind: T.Bone;
  knochen: T.Bone;
  ende?: T.Bone;
  ort: T.Vector3;
  achse: T.Vector3;
  ruheInvers: T.Quaternion;
}
interface Wechsel {
  netz: T.SkinnedMesh;
  alt: T.BufferGeometry;
  neu: T.BufferGeometry;
  fern: T.Skeleton;
  nah: T.Skeleton;
}
interface Satz { hilfen: Hilfe[]; wechsel: Wechsel[]; aktiv: boolean }
const saetze = new WeakMap<T.Object3D, Satz>();

function ergaenze(sk: T.Skeleton): { nah: T.Skeleton; hilfen: Hilfe[] } {
  const knochen = [...sk.bones], invers = [...sk.boneInverses], hilfen: Hilfe[] = [];
  const nr = (name: string) => sk.bones.findIndex(b => b.name === name);
  for (const seite of ['_l', '_r']) {
    const mitte = nr('unterarm_mitte' + seite), ende = nr('unterarm_ende' + seite);
    const setze = (art: Gelenk, name: string) => {
      const unten = nr(name + seite), kind = sk.bones[unten], eltern = kind?.parent;
      if (!(eltern instanceof T.Bone)) return;
      const oben = sk.bones.indexOf(eltern);
      if (oben < 0) return;
      // Relativ aus den inversen Bindematrizen, auch wenn am Fernmodell schon ein Clip läuft.
      const ort = new T.Vector3(), ruhe = new T.Quaternion();
      invers[oben].clone().multiply(invers[unten].clone().invert()).decompose(ort, ruhe, new T.Vector3());
      const k = new T.Bone(), hilfe = knochen.length;
      k.name = 'beuge_' + art + seite;
      k.position.copy(ort);
      knochen.push(k);
      invers.push(new T.Matrix4().makeTranslation(-ort.x, -ort.y, -ort.z).multiply(invers[oben]));
      const hand = art === 'hand' && ende >= 0;
      hilfen.push({
        art, oben: hand ? ende : oben, unten, hilfe, drall: art === 'ellbogen' ? [mitte, ende].filter(i => i >= 0) : [],
        eltern, kind, knochen: k, ende: hand ? sk.bones[ende] : undefined,
        ort, achse: new T.Vector3(0, 1, 0).applyQuaternion(ruhe), ruheInvers: ruhe.normalize().invert(),
      });
    };
    setze('ellbogen', 'lowerarm'); setze('knie', 'calf');
    setze('schulter', 'upperarm'); setze('huefte', 'thigh'); setze('hand', 'hand');
  }
  return { nah: new T.Skeleton(knochen, invers), hilfen };
}

/** Pro Scharnier nur die beteiligten Dreiecke. Restgewichte im selben Verhältnis mitführen. */
function sichereNetz(g: T.BufferGeometry, h: Hilfe, lokal: T.Matrix4, zone: number, nummern: Uint16Array, werte: Float32Array): void {
  const ecken = new Map<number, Ecke>(), naht = new Map<string, Ecke>(), platz = new Map<number, number>();
  const punkt = new T.Vector3(), index = g.index!, position = g.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const o = 4 * i;
    let hilfe = -1;
    for (let k = o; k < o + 4 && werte[k]; k++) {
      const b = nummern[k];
      if (b === h.hilfe) hilfe = k;
    }
    if (hilfe < 0) continue;
    punkt.fromBufferAttribute(position, i).applyMatrix4(lokal);
    const schluessel = punkt.toArray().join(',');
    let e = naht.get(schluessel);
    if (!e) {
      const anteil = (b: number) => {
        for (let k = o; k < o + 4; k++) if (nummern[k] === b && werte[hilfe] < 1) return werte[k] / (1 - werte[hilfe]);
        return 0;
      };
      e = pruefeEcke(h.art, punkt.clone(), werte[hilfe], anteil(h.drall[0]), anteil(h.drall[1]));
      naht.set(schluessel, e);
    }
    ecken.set(i, e);
    platz.set(i, hilfe);
  }
  if (!ecken.size) return;
  const felder: [Ecke, Ecke, Ecke][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = ecken.get(index.getX(i)), b = ecken.get(index.getX(i + 1)), c = ecken.get(index.getX(i + 2));
    if (a && b && c) felder.push([a, b, c]);
  }
  sichereFlaechen(felder, zone);
  for (const [i, e] of ecken) {
    const k = platz.get(i)!;
    if (e.last === werte[k]) continue;
    let rest = 0;
    for (let j = 4 * i; j < 4 * i + 4; j++) if (j !== k) rest += werte[j];
    if (rest > 0) for (let j = 4 * i; j < 4 * i + 4; j++) werte[j] = j === k ? e.last : werte[j] * (1 - e.last) / rest;
  }
}

/** Einmal je Netz. Das Original gehört auch dem Fernmodell und anderen Kopien. */
function binde(netz: T.SkinnedMesh, hilfen: Hilfe[]): T.BufferGeometry | null {
  const g = netz.geometry, { position, skinWeight, skinIndex } = g.attributes;
  if (!position || !skinWeight || !skinIndex) return null;
  const n = position.count, nummern = new Uint16Array(n * 4), werte = new Float32Array(n * 4);
  const last = new Map<number, number>(), punkt = new T.Vector3();
  const plaene = hilfen.map(h => ({
    h, lokal: netz.skeleton.boneInverses[h.unten].clone().multiply(netz.bindMatrix),
  }));
  let geaendert = false;
  for (let i = 0; i < n; i++) {
    last.clear();
    for (let j = 0; j < 4; j++) {
      const b = skinIndex.getComponent(i, j), w = skinWeight.getComponent(i, j);
      if (w > 0) last.set(b, (last.get(b) ?? 0) + w);
    }
    for (const { h, lokal } of plaene) {
      if (!last.has(h.oben) && !last.has(h.unten) && !h.drall.some(b => last.has(b))) continue;
      const s = 'zone' in FORM[h.art] ? punkt.fromBufferAttribute(position, i).applyMatrix4(lokal).y : 0;
      verteileLast(last, h, s);
      if (last.has(h.hilfe)) geaendert = true;
    }
    vierGewichte(last, nummern, werte, i * 4);
  }
  if (!geaendert) return null;
  for (const { h, lokal } of plaene) {
    const form = FORM[h.art];
    if ('zone' in form && g.index) sichereNetz(g, h, lokal, form.zone, nummern, werte);
  }
  // Nur die beiden Gewichtsfelder sind neu. Auch die Saumformen bleiben geteilt.
  const neu = new T.BufferGeometry();
  neu.index = g.index;
  neu.attributes = { ...g.attributes };
  neu.groups = g.groups;
  neu.morphAttributes = g.morphAttributes;
  neu.morphTargetsRelative = g.morphTargetsRelative;
  neu.boundingBox = g.boundingBox;
  neu.boundingSphere = g.boundingSphere;
  neu.drawRange = g.drawRange;
  neu.setAttribute('skinIndex', new T.BufferAttribute(nummern, 4));
  neu.setAttribute('skinWeight', new T.BufferAttribute(werte, 4));
  return neu;
}

// Kopien derselben Vorlage (D1351/D1400) haben dieselbe Belegung und Bindung.
const netze = new WeakMap<T.BufferGeometry, T.BufferGeometry>();

/** Nach dem Zusammenlegen der Paletten. Keine Hilfen im Clipbaum der Posen-Trägheit. */
export function bereiteGelenke(figur: T.Object3D): void {
  if (saetze.has(figur)) return;
  const paletten = new Map<T.Skeleton, ReturnType<typeof ergaenze>>();
  const s: Satz = { hilfen: [], wechsel: [], aktiv: false };
  figur.traverse(netz => {
    if (!(netz instanceof T.SkinnedMesh)) return;
    const fern = netz.skeleton;
    let p = paletten.get(fern);
    if (!p) {
      p = ergaenze(fern);
      paletten.set(fern, p);
      s.hilfen.push(...p.hilfen);
    }
    if (!p.hilfen.length) return;
    const alt: T.BufferGeometry = netz.geometry;
    const bekannt = netze.get(alt);
    const neu = bekannt ?? binde(netz, p.hilfen) ?? alt;
    if (!bekannt) {
      netze.set(alt, neu);
      if (neu !== alt) alt.addEventListener('dispose', () => { neu.dispose(); netze.delete(alt); });
    }
    s.wechsel.push({ netz, alt, neu, fern, nah: p.nah });
  });
  saetze.set(figur, s);
}

const eins = new T.Quaternion(), delta = new T.Quaternion(), richtung = new T.Vector3(), ort = new T.Vector3();

/** Nach Mixer, Fussstellung und Griff. Ausser Reichweite gilt wieder die bisherige Palette. */
export function stelleGelenke(figur: T.Object3D, kamera: T.Vector3, traeger = figur): void {
  const s = saetze.get(figur);
  if (!s) return;
  const nah = traeger.getWorldPosition(ort).distanceToSquared(kamera) < FORM.nah ** 2;
  if (s.aktiv !== nah) {
    for (const w of s.wechsel) {
      w.netz.geometry = nah ? w.neu : w.alt;
      w.netz.skeleton = nah ? w.nah : w.fern;
    }
    for (const h of s.hilfen) {
      if (nah) h.eltern.add(h.knochen);
      else h.knochen.removeFromParent();
    }
    s.aktiv = nah;
  }
  if (!nah) return;
  for (const h of s.hilfen) {
    const k = h.knochen, form = FORM[h.art];
    h.ende?.updateMatrix(); // Handdrall der jetzigen Pose, auch vor der ersten Weltmatrix.
    delta.copy(h.kind.quaternion).multiply(h.ruheInvers).normalize();
    const beugung = halbeDrehung(h.ende?.quaternion ?? eins, delta, k.quaternion);
    k.scale.setScalar(dicke(h.art, beugung));
    k.position.copy(h.ort);
    if ('spitze' in form) {
      // Differenz der beiden Längsachsen zeigt zur Beugeseite. Der Haken steht gegenüber.
      richtung.copy(h.achse).applyQuaternion(delta).sub(h.achse);
      k.position.addScaledVector(richtung, schub(h.art, beugung));
    }
  }
}
