/**
 * BRACHLAND — Trage-Haltung für eine oder beide Hände (D924)
 *
 * Die Clipbank trägt `Haltung_Eimer`: Arme hängen etwas vom Körper weg, die Hand ist um den Griff geschlossen. Für die
 * Spielfigur legt `baueTragehaltung` nur die gewählte Seite nach dem Mixer über die laufende Bewegung; der andere Arm
 * schwingt weiter. Bewohner mit zwei Eimern bekommen daraus eigene Clips (`bewohnerclips.ts`). Ein voller Eimer schwingt
 * kaum mit dem Schritt, deshalb steht der Arm gegenüber der Schulter still.
 */
import * as THREE from 'three';

export const HALTUNG_EIMER = 'Haltung_Eimer';
export type Trageseite = 'l' | 'r' | 'lr';
/** Sekunden bis die Haltung ganz liegt oder gelöst ist. */
const BLENDE = .25;

export function baueTragehaltung(figur: THREE.Object3D, bank: readonly THREE.AnimationClip[], seite: Trageseite = 'l') {
  const teile = (bank.find(c => c.name === HALTUNG_EIMER)?.tracks ?? []).flatMap(t => {
    const name = t.name.replace(/\.quaternion$/, ''), knochen = seite.includes(name.at(-1)!) ? figur.getObjectByName(name) : undefined;
    return knochen ? [{ q: knochen.quaternion, soll: new THREE.Quaternion().fromArray(t.values), frei: knochen.quaternion.clone(), gesetzt: new THREE.Quaternion(NaN) }] : [];
  });
  if (!teile.length) return null;
  let w = 0;
  return {
    /** Vor dem Mixer: gibt die laufende Bewegung frei, damit Mixer und Trägheitsblende nie die Haltung als Ausgang nehmen. */
    loese(): void { for (const t of teile) if (t.q.equals(t.gesetzt)) t.q.copy(t.frei); },
    /** Je Bild nach dem Mixer und vor allem, was die Hand liest. Gibt das Gewicht zurück (1 = die Haltung liegt ganz). */
    schritt(dt: number, traegt: boolean): number {
      const alt = w;
      w = Math.min(1, Math.max(0, w + (traegt ? dt : -dt) / BLENDE));
      if (!w && !alt) return 0;
      const s = w * w * (3 - 2 * w);
      for (const t of teile) {
        // Der Mixer schreibt einen Knochen nur, wenn sich sein Wert ändert. Steht noch unser Ergebnis da, gilt die gemerkte Bewegung.
        if (!t.q.equals(t.gesetzt)) t.frei.copy(t.q);
        t.gesetzt.copy(t.q.slerpQuaternions(t.frei, t.soll, s));
      }
      return s;
    },
  };
}
export type Tragehaltung = NonNullable<ReturnType<typeof baueTragehaltung>>;
