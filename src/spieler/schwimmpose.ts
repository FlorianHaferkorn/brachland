/** Die Wasserhaltung benutzt den vorhandenen D460-Clip. Bewegung und Auftrieb bleiben bei Spieler. */
import { PropertyBinding, Quaternion, Vector3, type AnimationClip, type Object3D } from 'three';
import { falte, klemme } from '../figur/feder.js';

export const SCHWIMMCLIP = 'Koerper_Schwimmen';

export interface Wasserbewegung {
  tiefe: number;
  linie: number;
  schwimmt: boolean;
  untergetaucht: boolean;
  richtung: number;
  /** Eigenantrieb in m/s vor Drift und Uferkontakt. Ohne Angabe zählt die Fahrt über Grund. */
  eigeneFahrt?: number;
  versetzung: number;
}

export const trockeneWasserbewegung = (): Wasserbewegung =>
  ({ tiefe: 0, linie: 0, schwimmt: false, untergetaucht: false, richtung: 0, versetzung: 0 });

export const neueSchwimmhaltung = () =>
  ({ gewicht: 0, zug: 0, phase: 0, treiben: 0, kurs: null as number | null, kopfblick: 0, heben: 0, versetzung: -1 });

export type Schwimmhaltung = ReturnType<typeof neueSchwimmhaltung>;

const glatter = (t: number) => t * t * (3 - 2 * t);

function naeher(wert: number, ziel: number, dt: number, dauer: number): number {
  const neu = ziel + (wert - ziel) * Math.exp(-dt / dauer);
  return Math.abs(neu - ziel) < 0.001 ? ziel : neu;
}

/** Blendzone um die bestehende Schwimmtiefe. Der Armzug folgt der Eigenfahrt, soweit bekannt. */
export function schwimmhaltung(h: Schwimmhaltung, wasser: Wasserbewegung, dt: number, tempo: number,
  schwimmenAb: number, schwimmtempo: number, tiefgang: number, frei: boolean): void {
  if (!frei || h.versetzung !== wasser.versetzung) {
    h.gewicht = h.zug = h.phase = h.treiben = h.kopfblick = h.heben = 0;
    h.kurs = null;
    h.versetzung = wasser.versetzung;
  }
  if (!frei || !(dt > 0)) return;
  // In der Wehrfurt fehlen nur Millimeter bis zum Auftrieb. Die Tiefe allein
  // mischte dort dauerhaft den Schwimmclip über die Sohlen. Beim Ausstieg
  // klingt die Pose weiter über dieselbe Zeitkonstante aus.
  const nass = wasser.schwimmt ? glatter(klemme((wasser.tiefe - schwimmenAb + 0.20) / 0.36, 0, 1)) : 0;
  h.gewicht = naeher(h.gewicht, nass, dt, 0.13);
  tempo = wasser.eigeneFahrt ?? tempo;
  const bewegung = klemme(tempo / schwimmtempo, 0, 1);
  h.zug = naeher(h.zug, nass > 0 && tempo > 0.06 ? glatter(Math.min(1, bewegung / 0.70)) : 0, dt, 0.17);
  if (!h.gewicht) { h.heben = 0; return; }
  // Beim Abtauchen ist der Abstand zum Spiegel gewollt. Eine Korrektur
  // nach oben würde die sichtbare Figur bis zu 16 cm vom Anker wegziehen.
  h.heben = naeher(h.heben, nass > 0 && !wasser.untergetaucht ? klemme(wasser.linie - tiefgang, -0.16, 0.16) : 0, dt, 0.13);
  h.phase = (h.phase + dt * (0.32 + bewegung * 0.43)) % 1;
  h.treiben = (h.treiben + dt * 0.38) % 1;
}

/** Erst nach der Landpose ausrichten. Beide Korrekturen beziehen sich auf den letzten sichtbaren Weltkurs. */
export function richteSchwimmhaltung(h: Schwimmhaltung, wasser: Wasserbewegung, dt: number,
  tempo: number, blick: number, landrichtung: number): number {
  if (!h.gewicht) {
    h.kurs = null;
    h.kopfblick = 0;
    return landrichtung;
  }
  const kurs = h.kurs ?? landrichtung;
  const bewegt = (wasser.eigeneFahrt ?? tempo) > 0.06;
  const ziel = bewegt ? wasser.richtung : blick;
  const zumLand = falte(landrichtung - kurs), zumWasser = falte(ziel - kurs);
  // Bei geringer Fahrt bleibt die Lage entlang des Kurses. Nur der Armzug schwächt sich ab.
  const drehung = zumLand * (1 - h.gewicht) + zumWasser * h.gewicht;
  h.kurs = falte(kurs + drehung * (1 - Math.exp(-dt / (bewegt ? 0.17 : 0.32))));
  // Der Kopf kann zur Seite sehen. Liegt der Blick genau hinter der Figur, bleibt der Hals neutral.
  h.kopfblick = naeher(h.kopfblick, 0.55 * Math.sin(blick - h.kurs), dt, 0.14);
  return h.kurs;
}

export function schwimmHub(h: Schwimmhaltung): number {
  const treiben = 0.018 * (1 - h.zug) * Math.sin(h.treiben * 2 * Math.PI);
  return h.gewicht * (h.heben + treiben);
}

/**
 * Die Clipspuren werden einmal gebunden. Die Wasserpose liegt als letzte Bildebene über dem
 * normal animierten und gesetzten Körper. Vor dem nächsten Mixer-Schritt steht wieder exakt dessen Landpose.
 */
export function bindeSchwimmclip(wurzel: Object3D, clip: AnimationClip | undefined) {
  if (!clip || !(clip.duration > 0) || !wurzel.getObjectByName('pelvis')) return null;
  const spuren = clip.tracks.flatMap(spur => {
    const { nodeName, propertyName } = PropertyBinding.parseTrackName(spur.name);
    const knochen = PropertyBinding.findNode(wurzel, nodeName) as Object3D | null;
    if (!knochen) return [];
    const kurve = spur.InterpolantFactoryMethodLinear();
    if (propertyName === 'quaternion') {
      const land = new Quaternion(), still = new Quaternion(), zug = new Quaternion();
      return [{
        anwenden(gewicht: number, sek: number, zugsek: number, anteil: number) {
          land.copy(knochen.quaternion);
          still.fromArray(kurve.evaluate(sek));
          if (anteil) still.slerp(zug.fromArray(kurve.evaluate(zugsek)), anteil);
          knochen.quaternion.slerp(still, gewicht);
        },
        loesen() { knochen.quaternion.copy(land); },
      }];
    }
    if (propertyName === 'position') {
      const land = new Vector3(), still = new Vector3(), zug = new Vector3();
      return [{
        anwenden(gewicht: number, sek: number, zugsek: number, anteil: number) {
          land.copy(knochen.position);
          still.fromArray(kurve.evaluate(sek));
          if (anteil) still.lerp(zug.fromArray(kurve.evaluate(zugsek)), anteil);
          knochen.position.lerp(still, gewicht);
        },
        loesen() { knochen.position.copy(land); },
      }];
    }
    return [];
  });
  if (!spuren.length) return null;
  const kopf = clip.tracks.some(s => s.name === 'Head.quaternion') ? wurzel.getObjectByName('Head') : undefined;
  const kopfachse = new Vector3(), elternlage = new Quaternion(), kopfdrehung = new Quaternion();
  let angewandt = false;
  const loesen = () => {
    if (!angewandt) return;
    for (const spur of spuren) spur.loesen();
    angewandt = false;
  };
  return {
    anwenden(h: Schwimmhaltung) {
      loesen();
      if (!h.gewicht) return;
      const ruhe = (0.82 + 0.045 * Math.sin(h.treiben * 2 * Math.PI)) * clip.duration;
      const zug = h.phase * clip.duration;
      const sek = h.zug === 1 ? zug : ruhe;
      const anteil = h.zug === 1 ? 0 : h.zug;
      for (const spur of spuren) spur.anwenden(h.gewicht, sek, zug, anteil);
      if (kopf?.parent && h.kopfblick) {
        kopf.parent.getWorldQuaternion(elternlage);
        // Weltlot als Drehachse: Die vorhandene Neigung des Kopfes über dem Wasser bleibt erhalten.
        kopfachse.set(0, 1, 0).applyQuaternion(elternlage.invert());
        kopf.quaternion.premultiply(kopfdrehung.setFromAxisAngle(kopfachse, h.kopfblick * h.gewicht));
      }
      angewandt = true;
    },
    loesen,
  };
}
