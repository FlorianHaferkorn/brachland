/**
 * BRACHLAND — Leere Hände (D1335). Die Clipbank ist mit Waffe gedacht: Die rechte Hand ist überall zur Faust geschlossen,
 * im Sprint am Gelenk um rund 165° verdreht. Wer nichts trägt, läuft mit lockeren Händen; der rechte Arm des Sprints ist
 * der gespiegelte linke, einen halben Doppelschritt versetzt. Das Skelett ist an x gespiegelt: (x, y, z, w) → (x, −y, −z, w).
 */
import { AnimationClip, InterpolateLinear, Quaternion, QuaternionKeyframeTrack, Vector3, type KeyframeTrack } from 'three';

const FINGER = ['index', 'middle', 'ring', 'pinky'] as const, X = new Vector3(1, 0, 0), GRAD = Math.PI / 180;
/** Zusätzliche Beugung je Finger (Zeige- bis kleiner Finger) und Glied, Grad: Eine lockere Hand rollt sich nach aussen hin ein. */
const LOCKER = [[6, 10, 6], [10, 14, 8], [14, 18, 10], [18, 20, 12]] as const;
/** Im Lauf schliessen sich die Finger locker (sechs Läuferinnen auf Fotos: halb offene Faust, Daumen oben), Grad je Glied zusätzlich. */
const LAUFHAND = [32, 38, 24] as const;
const ARM = ['clavicle', 'upperarm', 'lowerarm', 'hand'] as const;

export const spiegle = (q: Quaternion): Quaternion => q.set(q.x, -q.y, -q.z, q.w);

/** `laufhand`: Finger halb geschlossen. `spiegelarm`: auch den rechten Arm aus dem linken bilden (Sprint). Gibt einen neuen Clip gleichen Namens zurück. */
export function leereHaende(clip: AnimationClip, spiegelarm = false, laufhand = false): AnimationClip {
  const spuren = new Map<string, KeyframeTrack>(clip.tracks.map(t => [t.name, t])), q = new Quaternion();
  FINGER.forEach((f, i) => LOCKER[i].forEach((grad, g) => {
    const links = spuren.get(`${f}_0${g + 1}_l.quaternion`);
    if (!links) return;
    q.fromArray(links.values as unknown as number[], 0).multiply(new Quaternion().setFromAxisAngle(X, (grad + (laufhand ? LAUFHAND[g] : 0)) * GRAD));
    spuren.set(links.name, new QuaternionKeyframeTrack(links.name, [0], q.toArray()));
    const rechts = links.name.replace('_l.', '_r.');
    spuren.set(rechts, new QuaternionKeyframeTrack(rechts, [0], spiegle(q).toArray()));
  }));
  if (spiegelarm) for (const k of ARM) {
    const links = spuren.get(`${k}_l.quaternion`), name = `${k}_r.quaternion`;
    if (!links) continue;
    const n = Math.max(2, Math.round(clip.duration * 120)), zeiten: number[] = [], werte: number[] = [], lese = links.InterpolantFactoryMethodLinear(new Float32Array(4));
    for (let i = 0; i <= n; i++) {
      const z = clip.duration * i / n;
      q.fromArray(lese.evaluate((z + clip.duration / 2) % clip.duration) as unknown as number[]);
      zeiten.push(z); werte.push(...spiegle(q).toArray());
    }
    spuren.set(name, new QuaternionKeyframeTrack(name, zeiten, werte, InterpolateLinear));
  }
  return new AnimationClip(clip.name, clip.duration, [...spuren.values()]);
}

/** Auf_Stand in der Kimodo-Bank enthält schon die lockere Grundhand.
 * Für den freien Stand nur noch die zusätzliche Laufbeugung anwenden. */
export function laufhandAusStand(stand: AnimationClip) {
  return new AnimationClip(stand.name,stand.duration,stand.tracks.map(t=>{
    const f=/^(index|middle|ring|pinky|thumb)_0([123])_[lr]\.quaternion$/.exec(t.name);
    if(!f) return t;
    const i=Number(f[2])-1;
    const grad=f[1]==='thumb' ? (i===0 ? -3 : 0) : LAUFHAND[i];
    const q=new Quaternion().fromArray(t.values).multiply(new Quaternion().setFromAxisAngle(X,grad*GRAD));
    return new QuaternionKeyframeTrack(t.name,[0],q.toArray());
  }));
}

/** D1338: Kimodo hat keine Fingerkanäle. Aus der entspannten linken
 * Standhand zwei symmetrische Haltungen für den Mixer gewinnen. */
export function kimodoHaende(clips: AnimationClip[], stand: string): AnimationClip[] {
  const basis = clips.find(c => c.name === stand)!;
  const finger = /^(index|middle|ring|pinky|thumb)_/;
  function haltung(lauf: boolean) {
    const spuren = leereHaende(basis, false, lauf).tracks.filter(t => finger.test(t.name) && !t.name.startsWith('thumb'));
    for (const t of basis.tracks) {
      if (!/^thumb_0[123]_l\.quaternion$/.test(t.name)) continue;
      const q = new Quaternion().fromArray(t.values, 0);
      // Etwas Platz für die eingerollte Zeigefingerspitze lassen.
      if (lauf && t.name.startsWith('thumb_01')) q.multiply(new Quaternion().setFromAxisAngle(X, -3 * GRAD));
      spuren.push(new QuaternionKeyframeTrack(t.name, [0], q.toArray()),
        new QuaternionKeyframeTrack(t.name.replace('_l.', '_r.'), [0], spiegle(q).toArray()));
    }
    return spuren;
  }
  const locker = haltung(false), geschlossen = haltung(true);
  return clips.map(c => {
    if (c.name !== stand && c.name !== 'Koerper_Sprint' && !c.name.startsWith('Kim_')
        && !/^Koerper_(Sprung|Landung)_/.test(c.name)) return c;
    const neu = new AnimationClip(c.name, c.duration, [...c.tracks.filter(t => !finger.test(t.name)),
      ...(c.name === stand ? locker : geschlossen)]);
    neu.userData = c.userData;
    return neu;
  });
}
