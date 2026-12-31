/** D1057 · Nur an Welttieren. Spielsekunden aus zeichne(), keine Bildzeitmessung.
 *  „vergleich“ liest den Bestand, „rig“ die Übertragung aus tiere18.
 *  K7-Nahnetz: „1“ führt die Sohle, „hoehe“ nur Y, „doppelt“ wie tiere19. */
import { Vector3, type AnimationAction, type Object3D } from 'three';
import type { Sohlenbild } from './wolfkontakt.js';

export type Gangprobe = 'vergleich' | '1' | 'rig' | 'hoehe' | 'doppelt';
export function gangprobeAusAdresse(suche: string): Gangprobe | undefined {
  const wert = new URLSearchParams(suche).get('gangprobe');
  return wert === 'vergleich' || wert === '1' || wert === 'rig' || wert === 'hoehe' || wert === 'doppelt' ? wert : undefined;
}
export const GANGPROBE = typeof location === 'undefined' ? undefined : gangprobeAusAdresse(location.search);
export function krallenfreiAusAdresse(suche: string) {
  return gangprobeAusAdresse(suche) === '1' && new URLSearchParams(suche).get('krallenfrei') === '1';
}
export const KRALLENFREI = GANGPROBE === '1' && krallenfreiAusAdresse(location.search);

type Ort = [number, number, number];
const ort = (o: Object3D): Ort => {
  const { x, y, z } = o.getWorldPosition(new Vector3());
  return [x, y, z];
};
interface Bild {
  sekunden: number;
  kurs: number;
  wurzel: Ort;
  gang?: { name: string; phase: number };
  clips: { name: string; zeit: number; dauer: number; gewicht: number }[];
  vorher: Ort[];
  nachher: Ort[];
  stand: boolean[];
  fest: boolean[];
  sohlen?: Sohlenbild[];
  zusammen: boolean;
}

/** Index 0 ist der Rumpf, dann die Zehen in der Reihenfolge von knoten.
 *  Vorher = Mischpose am selben Weltort vor Bodenanpassung und Pfotenhalt.
 *  Nur zwei aufeinanderfolgende Stützproben belegen ein ganzes Standintervall. */
export function gangbilanz(bilder: readonly Bild[]) {
  const standS = bilder[0]?.stand.map(() => 0) ?? [];
  const summen = (art: 'vorher' | 'nachher') => {
    const hoehen = bilder.map(b => b[art][0][1] - b.wurzel[1]);
    return { gleitenM: standS.map(() => 0), rumpfHubM: hoehen.length ? Math.max(...hoehen) - Math.min(...hoehen) : 0 };
  };
  const vorher = summen('vorher'), nachher = summen('nachher');
  const uhren = new Map<string, { zeit: number; umlaeufe: number }>();
  let dauerS = 0;
  for (let i = 1; i < bilder.length; i++) {
    const b = bilder[i], a = bilder[i - 1];
    if (!b.zusammen) continue;
    const dt = b.sekunden - a.sekunden;
    dauerS += dt;
    // Weg je Umlauf kann sich ändern. Mittel über zusammenhängende Intervalle
    // desselben Gangs, auch über die Naht und beim Rückwärtslaufen. Eindeutig
    // bei weniger als einem halben Umlauf pro Bild.
    if (b.gang && a.gang?.name === b.gang.name) {
      const { name, phase } = b.gang, schritt = Math.abs(phase - a.gang.phase);
      const uhr = uhren.get(name) ?? { zeit: 0, umlaeufe: 0 };
      uhr.zeit += dt;
      uhr.umlaeufe += Math.min(schritt, 1 - schritt);
      uhren.set(name, uhr);
    }
    b.stand.forEach((steht, j) => {
      if (!steht || !a.stand[j]) return;
      standS[j] += dt;
      for (const art of ['vorher', 'nachher'] as const) {
        const p = a[art][j + 1], q = b[art][j + 1];
        (art === 'vorher' ? vorher : nachher).gleitenM[j] += Math.hypot(p[0] - q[0], p[2] - q[2]);
      }
    });
  }
  const umlaufS = Object.fromEntries([...uhren].map(([name, u]) => [name, u.umlaeufe ? u.zeit / u.umlaeufe : null]));
  return { dauerS, umlaufS, standS, vorher, nachher };
}

export function baueGangprobe(objekt: Object3D, rumpf: Object3D, pfoten: Object3D[],
  aktionen: ReadonlyMap<string, AnimationAction>, modus: Gangprobe) {
  const punkte = [rumpf, ...pfoten];
  const bilder: Bild[] = [];
  let sekunden = 0, zusammen = false, vorher: Ort[] = [];
  const ausgabe = {
    modus, knoten: punkte.map(p => p.name), bilder,
    bilanz: (von = 0, bis = bilder.length) => gangbilanz(bilder.slice(von, bis)),
    haltbilanz: (von = 0, bis = bilder.length) =>
      gangbilanz(bilder.slice(von, bis).map(b => ({ ...b, stand: b.fest }))),
  };
  objekt.userData.gangprobe = ausgabe;
  return {
    ...ausgabe,
    vorher() { vorher = punkte.map(ort); },
    pause() { zusammen = false; },
    nachher(dt: number, kurs: number, steht: (i: number, punkt: Object3D) => boolean,
      gang?: Bild['gang'], fest?: (i: number) => boolean, sohlen?: Sohlenbild[]) {
      const clips: Bild['clips'] = [];
      for (const [name, a] of aktionen) if (a.getEffectiveWeight() > 0) {
        clips.push({ name, zeit: a.time, dauer: a.getClip().duration, gewicht: a.getEffectiveWeight() });
      }
      sekunden += dt;
      const stand = pfoten.map((p, i) => steht(i, p));
      bilder.push({ sekunden, kurs, gang, wurzel: ort(objekt), clips, vorher, nachher: punkte.map(ort),
        stand, fest: fest ? pfoten.map((_, i) => fest(i)) : stand, zusammen, sohlen });
      zusammen = true;
      // Diagnosepuffer je sichtbarem Tier, 10 s bei 60 Hz.
      if (bilder.length > 600) bilder.shift();
    },
  };
}
