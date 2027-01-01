/** D1709 · Einmal beim Laden in lokale Knochenspuren rechnen. Der vorhandene
 * Mixer übernimmt Wiedergabe und Übergänge, auch beim Wechsel der Detailstufe. */
import * as T from 'three';
import { standbewegung } from '../bewohner/standhaltung.js';
import type { Standhaltung } from '../data/schema.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { leseBindung, ruhehand, STAND, type Bindung, type Koerperart } from './koerpermass.js';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const x = v(1), y = v(0, 1), z = v(0, 0, 1);
const um = (achse: T.Vector3, grad: number) => new T.Quaternion().setFromAxisAngle(achse, grad * GRAD);
const hin = (a: T.Vector3, b: T.Vector3) => new T.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const S = FIGUR.standbewegung;
const seiten = ['l', 'r'] as const;

export function basis(langs: T.Vector3, quer: T.Vector3) {
  const a = langs.clone().normalize(), c = v().crossVectors(a, quer).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a, v().crossVectors(c, a), c));
}

/** Kosinussatz mit Richtung für Knie bzw. Ellbogen. Knochen behalten ihre Länge. */
export function gelenk(a: T.Vector3, ziel: T.Vector3, pol: T.Vector3, oben: number, unten: number) {
  const achse = ziel.clone().sub(a), d = achse.length();
  achse.normalize();
  pol.addScaledVector(achse, -pol.dot(achse)).normalize();
  const lot = (oben * oben + d * d - unten * unten) / (2 * d);
  return a.clone().addScaledVector(achse, lot).addScaledVector(pol, Math.sqrt(Math.max(0, oben * oben - lot * lot)));
}

function folge(b: Bindung, art: Koerperart, h: Standhaltung, ruhe: T.AnimationClip, tresen?: number) {
  const ort = (n: string) => b.get(n)!.ort;
  const weg = (a: string, c: string) => ort(c).clone().sub(ort(a));
  const laenge = (a: string, c: string) => ort(a).distanceTo(ort(c));
  const bank = h === 'werkbank' && tresen !== undefined;
  const gestuetzt = bank || (h === 'tresen' && tresen !== undefined);
  const locker = h === 'locker' || (h === 'werkbank' && !bank);
  const griffe = (s: 'l' | 'r') => S.griffe[h === 'werkbank' && s === 'r' ? 'feile'
    : h === 'locker' || (h === 'tresen' && !gestuetzt) ? 'vorWeste' : h];
  const schritte = Math.ceil(12 * S.wechsel);
  const zeiten = Array.from({ length: 1 + schritte }, (_, i) => S.wechsel * i / schritte);
  const spuren = new Map<string, number[]>(), becken: number[] = [];
  const wurzel = b.get(b.get('pelvis')!.eltern!)!;
  const fest = new Map<string, T.Quaternion>();
  for (const s of seiten) {
    for (const [n, q] of ruhehand(b, s, locker ? S.ruhefinger : griffe(s).finger, true, gestuetzt)) fest.set(n, q);
  }
  for (const t of zeiten) {
    const r = standbewegung(h, t, gestuetzt);
    // Weltänderungen gegenüber der Bindung. Ab Becken gehen Weg und
    // Drehung der Brust in alle körperfesten Kontaktziele identisch ein.
    const delta = new Map<string, T.Quaternion>();
    const kipp = um(z, r.becken);
    const rumpf = um(z, r.schulter).multiply(um(x, gestuetzt ? -S.vorlage : 0));
    const brust = rumpf.clone().multiply(um(x, r.atem));
    delta.set('pelvis', kipp);
    delta.set('spine_01', rumpf);
    delta.set('spine_02', rumpf);
    delta.set('spine_03', brust);
    delta.set('neck_01', um(y, r.blick * .35).multiply(um(x, gestuetzt ? -7 : 0)));
    delta.set('Head', um(y, r.blick).multiply(um(x, r.atem + (gestuetzt ? -4 : 0))));
    // Setzung: 7 mm Federweg gegenüber voller Streckung für die Lastverlagerung.
    const p = ort('pelvis').clone().add(v(r.schub, -.007, 0));
    becken.push(...p.clone().sub(wurzel.ort).applyQuaternion(wurzel.dreh.clone().invert()).toArray());
    const huefte = (punkt: T.Vector3) => punkt.clone().sub(ort('pelvis')).applyQuaternion(kipp).add(p);
    const mitte = huefte(ort('spine_01'));
    const leib = (punkt: T.Vector3) => punkt.clone().sub(ort('spine_01')).applyQuaternion(rumpf).add(mitte);
    const atem = (punkt: T.Vector3) => punkt.clone().sub(ort('spine_03')).applyQuaternion(brust).add(leib(ort('spine_03')));
    for (const s of seiten) {
      const o = 'upperarm_' + s, u = 'lowerarm_' + s, hand = 'hand_' + s, clav = 'clavicle_' + s;
      const a = 'thigh_' + s, k = 'calf_' + s, f = 'foot_' + s;
      const l = s === 'l', seite = l ? -1 : 1;
      const fuss = um(y, -seite * STAND.fuss[l ? 0 : 1]);
      const knoechel = ort(f).clone();
      knoechel.x = seite * (h === 'locker' ? .11 : STAND.knoechel[art] / 2 + .01);
      const start = huefte(ort(a));
      const knie = gelenk(start, knoechel, v(0, 0, -1).applyQuaternion(fuss), laenge(a, k), laenge(k, f));
      delta.set(a, hin(weg(a, k).applyQuaternion(fuss), knie.clone().sub(start)).multiply(fuss));
      delta.set(k, hin(weg(k, f).applyQuaternion(fuss), knoechel.sub(knie)).multiply(fuss));
      delta.set(f, fuss);
      delta.set('ball_' + s, fuss);

      // Locker neben der Hose. Die lokalen Armspuren der Anprobe
      // übernehmen die geringe Beugung und den natürlichen Handdrall.
      if (locker) continue;
      // Schlüsselbein nach vorn führen, dabei leicht senken. Der Ellbogen
      // beugt um eine Achse, der Drall folgt D1351 über Mitte und Ende.
      const vor = bank ? S.stuetze[s].schulterVor : gestuetzt ? 13 : 6;
      const schluessel = brust.clone().multiply(um(y, seite * vor))
        .multiply(um(z, -seite * (bank ? S.stuetze[s].senken : 3)));
      delta.set(clav, schluessel);
      const schulter = atem(ort(clav)).add(weg(clav, o).applyQuaternion(schluessel));
      const spiegel = ([a, b, c]: number[]) => v(seite * a, b, c);
      const griff = griffe(s), richtung = spiegel(griff.richtung), innen = spiegel(griff.innen);
      let ziel = spiegel(griff.ort);
      let pol = v(seite * .26, -1, .2);
      let rahmen = rumpf;
      if (gestuetzt) {
        ziel.y += tresen;
        if (bank && !l) ziel.add(v(S.feile.x, S.feile.hoehe, -S.feile.z));
        if (l) ziel.x += r.wischen;
        rahmen = new T.Quaternion();
        pol = bank ? v(seite * S.stuetze[s].pol, -.5, .8) : v(seite * .42, -.5, .8);
      } else if (h === 'tresen') {
        // Im Freien fehlt die Stütze. Hände locker vor der Weste zusammennehmen.
        if (!l) ziel.z += .059;
      } else if (h === 'strickjacke') {
        ziel.y += l ? .038 : -.038;
      } else if (h === 'schuerze') {
        if (!l) { ziel.z += .040; }
      } else if (h === 'guertel') {
        pol = v(seite * .65, -.2, .75);
        rahmen = kipp;
      }
      if (!gestuetzt) ziel = rahmen === kipp ? huefte(ziel) : leib(ziel);
      const ell = gelenk(schulter, ziel, pol.applyQuaternion(rahmen), laenge(o, u), laenge(u, hand));
      const ober = ell.clone().sub(schulter), unter = ziel.sub(ell);
      const dreh = basis(ober, unter).multiply(basis(weg(o, u), v(0, 0, -1)).invert());
      delta.set(o, dreh);
      delta.set(u, hin(weg(u, hand).applyQuaternion(dreh), unter).multiply(dreh));
      const mitteHand = weg(hand, 'middle_01_' + s);
      const hohl = mitteHand.clone().cross(weg('pinky_01_' + s, 'index_01_' + s)).multiplyScalar(-seite);
      delta.set(hand, rahmen.clone().multiply(basis(richtung, innen)).multiply(basis(mitteHand, hohl).invert()));
    }
    const welt = (n: string) => (delta.get(n)?.clone() ?? new T.Quaternion()).multiply(b.get(n)!.dreh);
    for (const n of delta.keys()) {
      const lokal = welt(b.get(n)!.eltern!).invert().multiply(welt(n)).normalize();
      const werte = spuren.get(n) ?? [];
      if (werte.length && lokal.dot(new T.Quaternion().fromArray(werte, werte.length - 4)) < 0)
        lokal.set(-lokal.x, -lokal.y, -lokal.z, -lokal.w);
      werte.push(...lokal.toArray());
      spuren.set(n, werte);
    }
  }
  if (locker) {
    for (const spur of ruhe.tracks) {
      if (!/^(clavicle|upperarm|lowerarm|hand)_[lr]\.quaternion$/.test(spur.name)) continue;
      const dreh = new T.Quaternion().fromArray(spur.values);
      if (h === 'locker' && spur.name.startsWith('upperarm')) {
        const seite = spur.name.endsWith('l.quaternion') ? 'l' : 'r';
        const lot = z.clone().applyQuaternion(b.get('clavicle_' + seite)!.dreh.clone().invert());
        dreh.premultiply(um(lot, (seite === 'l' ? -1 : 1) * S.armoeffnung));
      }
      fest.set(spur.name.split('.')[0], dreh);
    }
  }
  return [
    new T.VectorKeyframeTrack('pelvis.position', zeiten, becken),
    ...[...spuren].map(([n, werte]) => new T.QuaternionKeyframeTrack(n + '.quaternion', zeiten, werte).optimize()),
    ...[...fest].map(([n, q]) => new T.QuaternionKeyframeTrack(n + '.quaternion', [0], q.toArray())),
  ];
}

/** Nach bewohnerClips aufrufen, damit die Eimer- und Arbeitsclips unverändert bleiben. */
export function standClips(clips: T.AnimationClip[], figur: T.Object3D, art: Koerperart, haltung: Standhaltung, tresen?: number) {
  let sk: T.Skeleton | undefined;
  figur.traverse(o => {
    if (!sk && o instanceof T.SkinnedMesh && o.skeleton.bones.some(k => k.name === 'hand_l')) sk = o.skeleton;
  });
  const ruhe = clips.find(c => c.name === 'Idle');
  if (!sk || !ruhe) return clips;
  const spuren = folge(leseBindung(sk), art, haltung, ruhe, tresen);
  return clips.map(c => c.name === 'Idle' || c.name === 'Idle_Ruhig'
    ? new T.AnimationClip(c.name, S.wechsel, spuren) : c);
}
