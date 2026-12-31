/** D1485–D1489 · Anschluss der Gelenkform an die gemeinsame Knochenpalette der Menschen. */
import * as T from 'three';
import type { Standhaltung } from '../data/schema.js';
import { passeSchurzAn, passeStandstoffAn } from './standstoff.js';
import {
  FORM, breite, dicke, halbeDrehung, mischeLast, nahanteil, ordneWechsel, pruefeEcke, schub,
  sichereFlaechen, verteileLast, vierGewichte, type Ecke, type Gelenk, type Lastfeld, type Verbindung,
} from '../figur/gelenke.js';

interface Hilfe extends Verbindung {
  eltern: T.Bone;
  kind: T.Bone;
  knochen: T.Bone;
  ende?: T.Bone;
  ort: T.Vector3;
  achse: T.Vector3;
  ruheInvers: T.Quaternion;
  knierahmen?: { hin: T.Matrix4; zurueck: T.Matrix4 };
}
interface Wechsel {
  netz: T.SkinnedMesh;
  alt: T.BufferGeometry;
  neu: T.BufferGeometry;
  blende?: (anteil: number) => void;
  fern: T.Skeleton;
  nah: T.Skeleton;
}
interface Satz { fest: boolean; hilfen: Hilfe[]; wechsel: Wechsel[]; anteil: number }
const saetze = new WeakMap<T.Object3D, Satz>();

function ergaenze(sk: T.Skeleton, fest: boolean): { nah: T.Skeleton; hilfen: Hilfe[] } {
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
      ruhe.normalize();
      const rahmen = art === 'knie' ? new T.Matrix4().makeRotationFromQuaternion(ruhe) : undefined;
      if (rahmen) k.matrixAutoUpdate = false;
      knochen.push(k);
      invers.push(new T.Matrix4().makeTranslation(-ort.x, -ort.y, -ort.z).multiply(invers[oben]));
      const hand = art === 'hand' && ende >= 0;
      hilfen.push({
        art, oben: hand ? ende : oben, unten, hilfe, drall: art === 'ellbogen' ? [mitte, ende].filter(i => i >= 0) : [],
        eltern, kind, knochen: k, ende: hand ? sk.bones[ende] : undefined,
        knierahmen: rahmen && { hin: rahmen, zurueck: rahmen.clone().transpose() },
        ort, achse: new T.Vector3(0, 1, 0).applyQuaternion(ruhe), ruheInvers: ruhe.invert(),
      });
    };
    setze('ellbogen', 'lowerarm');
    if (fest) continue;
    setze('knie', 'calf');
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

interface Bindung { fern: Lastfeld; nah: Lastfeld; stellen: Uint32Array }

/** Einmal je Netz. Das Original gehört auch dem Fernmodell und anderen Kopien. */
function binde(netz: T.SkinnedMesh, hilfen: Hilfe[]): Bindung | null {
  const g = netz.geometry, { position, skinWeight, skinIndex } = g.attributes;
  if (!position || !skinWeight || !skinIndex) return null;
  const n = position.count, nummern = new Uint16Array(n * 4), werte = new Float32Array(n * 4);
  const last = new Map<number, number>(), punkt = new T.Vector3();
  const plaene = hilfen.map(h => ({
    h, lokal: netz.skeleton.boneInverses[h.unten].clone().multiply(netz.bindMatrix),
  }));
  const stellen: number[] = [];
  for (let i = 0; i < n; i++) {
    last.clear();
    for (let j = 0; j < 4; j++) {
      const b = skinIndex.getComponent(i, j), w = skinWeight.getComponent(i, j);
      if (w > 0) last.set(b, (last.get(b) ?? 0) + w);
    }
    let geaendert = false;
    for (const { h, lokal } of plaene) {
      if (!last.has(h.oben) && !last.has(h.unten) && !h.drall.some(b => last.has(b))) continue;
      const s = 'zone' in FORM[h.art] ? punkt.fromBufferAttribute(position, i).applyMatrix4(lokal).y : 0;
      verteileLast(last, h, s);
      if (last.has(h.hilfe)) geaendert = true;
    }
    if (geaendert) stellen.push(i * 4);
    vierGewichte(last, nummern, werte, i * 4);
  }
  if (!stellen.length) return null;
  for (const { h, lokal } of plaene) {
    const form = FORM[h.art];
    if ('zone' in form && g.index) sichereNetz(g, h, lokal, form.zone, nummern, werte);
  }
  const nah = { nummern, werte };
  const fern = { nummern: new Uint16Array(n * 4), werte: new Float32Array(n * 4) };
  for (const start of stellen) {
    for (let j = 0; j < 4; j++) {
      fern.nummern[start + j] = skinIndex.getComponent(start / 4, j);
      fern.werte[start + j] = skinWeight.getComponent(start / 4, j);
    }
    ordneWechsel(fern, nah, start);
  }
  return { fern, nah, stellen: Uint32Array.from(stellen) };
}

function gibMitVorlageFrei(g: T.BufferGeometry, neu: T.BufferGeometry): void {
  // Das Original kann länger leben als seine Kopien. Beim Freigeben auch
  // die gerade ausgeblendete Geometrie erreichen, ohne sie festzuhalten.
  const kopie = new WeakRef(neu);
  const freigeben = () => {
    g.removeEventListener('dispose', freigeben);
    netze.delete(g);
    kopie.deref()?.dispose();
  };
  g.addEventListener('dispose', freigeben);
}

/** Nur die beiden Gewichtsfelder gehören der einzelnen Figur, da Kopien
 * verschieden weit weg stehen können. Auch die Saumformen bleiben geteilt. */
function uebergang(g: T.BufferGeometry, bindung: Bindung, fest: boolean) {
  const { fern, nah, stellen } = bindung;
  const ziel = fest ? nah : { nummern: nah.nummern.slice(), werte: nah.werte.slice() };
  const neu = new T.BufferGeometry();
  neu.index = g.index;
  if (fest) neu.userData = { ...g.userData };
  neu.attributes = { ...g.attributes };
  neu.groups = g.groups;
  neu.morphAttributes = g.morphAttributes;
  neu.morphTargetsRelative = g.morphTargetsRelative;
  neu.boundingBox = g.boundingBox;
  neu.boundingSphere = g.boundingSphere;
  neu.drawRange = g.drawRange;
  const nutzung = fest ? T.StaticDrawUsage : T.DynamicDrawUsage;
  const index = new T.BufferAttribute(ziel.nummern, 4).setUsage(nutzung);
  const last = new T.BufferAttribute(ziel.werte, 4).setUsage(nutzung);
  neu.setAttribute('skinIndex', index);
  neu.setAttribute('skinWeight', last);
  gibMitVorlageFrei(g, neu);
  if (fest) return { neu };
  const blende = (anteil: number) => {
    if (mischeLast(fern, nah, ziel, stellen, anteil)) index.needsUpdate = true;
    last.needsUpdate = true;
  };
  return { neu, blende };
}

// Kopien derselben Vorlage (D1351/D1400) haben dieselbe Belegung und Bindung.
const netze = new WeakMap<T.BufferGeometry, Bindung | null>();

// D1709 · Für Bewohner nur das Scharnier beider Arme dauerhaft binden.
// Keine Überblendung der Punktgewichte beim Wechsel der Entfernung.
const ellbogen = new WeakMap<T.BufferGeometry, Bindung | null>();

/** Nach dem Zusammenlegen der Paletten. Keine Hilfen im Clipbaum der Posen-Trägheit. */
export function bereiteGelenke(figur: T.Object3D, stand?: Standhaltung): void {
  const fest = !!stand;
  if (saetze.has(figur)) return;
  const paletten = new Map<T.Skeleton, ReturnType<typeof ergaenze>>();
  const s: Satz = { fest, hilfen: [], wechsel: [], anteil: 0 };
  figur.traverse(netz => {
    if (!(netz instanceof T.SkinnedMesh)) return;
    if (fest && netz.name === 'SchneiderKleid') passeStandstoffAn(netz);
    const fern = netz.skeleton;
    let p = paletten.get(fern);
    if (!p) {
      p = ergaenze(fern, fest);
      paletten.set(fern, p);
    }
    if (!p.hilfen.length) return;
    const alt: T.BufferGeometry = netz.geometry;
    const speicher = fest ? ellbogen : netze;
    if (!speicher.has(alt)) speicher.set(alt, binde(netz, p.hilfen));
    const bindung = speicher.get(alt);
    if (fest && !bindung) return;
    if (!s.hilfen.includes(p.hilfen[0])) s.hilfen.push(...p.hilfen);
    const wechsel = bindung ? uebergang(alt, bindung, fest) : { neu: alt };
    if (stand === 'werkbank' && netz.name === 'Magd_Kleid_Feet' && bindung) passeSchurzAn(wechsel.neu);
    s.wechsel.push({ netz, alt, ...wechsel, fern, nah: p.nah });
  });
  saetze.set(figur, s);
}

const eins = new T.Quaternion(), delta = new T.Quaternion(), richtung = new T.Vector3(), ort = new T.Vector3();

/** Nach Mixer, Fussstellung und Griff. Ausser Reichweite gilt wieder die bisherige Palette. */
export function stelleGelenke(figur: T.Object3D, kamera: T.Vector3, traeger = figur): void {
  const s = saetze.get(figur);
  if (!s) return;
  const anteil = s.fest ? 1 : nahanteil(traeger.getWorldPosition(ort).distanceTo(kamera));
  const nah = anteil > 0;
  if ((s.anteil > 0) !== nah) {
    for (const w of s.wechsel) {
      w.netz.geometry = nah ? w.neu : w.alt;
      w.netz.skeleton = nah ? w.nah : w.fern;
    }
    for (const h of s.hilfen) {
      if (nah) h.eltern.add(h.knochen);
      else h.knochen.removeFromParent();
    }
  }
  if (anteil !== s.anteil) {
    if (nah) for (const w of s.wechsel) w.blende?.(anteil);
    s.anteil = anteil;
  }
  if (!nah) return;
  for (const h of s.hilfen) {
    const k = h.knochen, form = FORM[h.art];
    h.ende?.updateMatrix(); // Handdrall der jetzigen Pose, auch vor der ersten Weltmatrix.
    delta.copy(h.kind.quaternion).multiply(h.ruheInvers).normalize();
    const beugung = halbeDrehung(h.ende?.quaternion ?? eins, delta, k.quaternion);
    // D1709 · Volumen der 160-mm-Zone bei starker Beugung erhalten.
    // Quadratische Setzung zur linearen Gewichtsmischung am Scharnier.
    k.scale.setScalar(dicke(h.art, beugung) + (s.fest ? .23 * beugung ** 2 : 0));
    k.position.copy(h.ort);
    if ('spitze' in form) {
      // Differenz der beiden Längsachsen zeigt zur Beugeseite. Der Haken steht gegenüber.
      richtung.copy(h.achse).applyQuaternion(delta).sub(h.achse);
      k.position.addScaledVector(richtung, schub(h.art, beugung));
    }
    if (h.knierahmen) {
      // X liegt im Binderaum des Schienbeins quer, auch bei schrägem
      // Oberschenkel. Erst dort skalieren, dann um den halben Winkel drehen.
      k.scale.x = breite(h.art, beugung);
      k.matrix.makeRotationFromQuaternion(k.quaternion).multiply(h.knierahmen.hin).scale(k.scale)
        .multiply(h.knierahmen.zurueck).setPosition(k.position);
      k.matrixWorldNeedsUpdate = true;
    }
  }
}
