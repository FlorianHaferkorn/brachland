/**
 * D1327 — Hände greifen die Waffe wirklich: Je Figur und Waffe liegt der Stiel im Handteller, und jedes Fingerglied berührt ihn
 * (`griffe.json`, gerechnet an der Haut mit `tools/griffe.ts`). Bis dahin hielt jede Hand dieselbe Faust aus zwei fremden Clips: Der Stiel ging
 * durch die Finger, der Daumen stand daneben, und an der Axt schloss sich die linke Hand 7 cm neben dem Stiel.
 * Die linke Hand folgt dem Clip: Liegt ihr Handgelenk dort am Stiel, wird sie über Ellbogen und Schulter ganz herangeführt; löst der Clip
 * sie (Rolle, Gang), bleibt sie frei. Richtung und Reichweite der Waffe ändern sich nicht. `?griff=0` zeigt den alten Stand.
 */
import * as THREE from 'three';
import DATEN from './griffe.json';
import { zweiKnochen } from '../spieler/fussik.js';
import { WAFFENFEIN } from './waffenfein.js';

interface Hand { ort: number[]; vorn: number[]; finger: number[][] }
const GRIFFE = DATEN.griffe as Record<string, Record<string, { r?: Hand; l?: Hand }>>;
const GELENKE = DATEN.gelenke as Record<string, { r: number[][]; l: number[][] }>;
export const GRIFF_AN = WAFFENFEIN && !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('griff') === '0');

/**
 * Wann die linke Hand am Stiel liegt: Abstand des Handgelenks von der Geraden durch das rechte, quer zum Stiel, Meter. Bis `fest` ganz, ab `los` gar nicht.
 * Gemessen über alle Clips an beiden Körpern: in Axt- und Speerclips höchstens 23 cm (Mann im Lauf), in Gang, Rolle und Treffer fast immer über 30 cm.
 */
export const GREIFT = { fest: 0.24, los: 0.34 };
/** Wo die linke Faust am Stiel sitzt, vom Griffpunkt der rechten aus (+ = zum Stielende). Hinten die Axt, vorn der Speer; nie näher als eine Faustbreite an der rechten. */
const LINKS: Record<string, { hinten: boolean; ende: number }> = { axt: { hinten: true, ende: 0.58 }, einsatzaxt: { hinten: true, ende: 0.58 }, speer: { hinten: false, ende: -0.9 }, jagdspiess: { hinten: false, ende: -0.9 } };
/** Breite einer Faust am Stiel; so weit bringt die rechte Hand den Stiel höchstens entgegen; so stark hält die Seite der linken Hand (alles Meter). */
const FAUSTBREITE = 0.105, ENTGEGEN = 0.2, SEITE_HAELT = 0.12;
/** Der Stiel liegt im Handteller, nicht in der Achse des Unterarms: Um so viel (rad) steht die Hand gegen die Ellbogenseite verdreht, damit das Gelenk gerade bleibt. */
const BALLEN = -0.44;

const gerichtet = new WeakSet<THREE.Skeleton>();
/**
 * Die Männerkleidung wurde für ein anderes Skelett gebaut (`heldbau.py` `binde`): Ihre Fingergelenke liegen 2–4 cm vor den Knöcheln der Haut. Hier rücken
 * sie an die Stelle, an der die Haut knickt; die Ruhelage der Haut bleibt gleich, weil die Bindung mitgeht.
 */
export function richteGelenke(figur: THREE.Object3D, gestalt: string): void {
  const g = GELENKE[gestalt];
  if (!g) return;
  const netze: THREE.SkinnedMesh[] = [];
  figur.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) netze.push(o as THREE.SkinnedMesh); });
  const orte = new Map<string, number[]>((['r', 'l'] as const).flatMap(s => DATEN.reihe.map((n, i) => [`${n}_${s}`, g[s][i]] as const)));
  figur.traverse(o => { const v = orte.get(o.name); if (v) o.position.fromArray(v); });
  for (const { skeleton: sk } of netze) {
    if (gerichtet.has(sk)) continue;
    gerichtet.add(sk);
    const neu = sk.boneInverses.map(m => m.clone());
    for (const s of ['r', 'l'] as const) {
      const h = sk.bones.findIndex(b => b.name === `hand_${s}`);
      if (h < 0) continue;
      const hand = sk.boneInverses[h].clone().invert();
      sk.bones.forEach((b, i) => {
        if (!b.name.endsWith(`_${s}`) || !/^(index|middle|ring|pinky|thumb)_/.test(b.name)) return;
        // Ruhelage: Drehung aus der alten Bindung, Ort aus der neuen Kette.
        const kette = new THREE.Matrix4(); let k: THREE.Object3D | null = b;
        for (; k && k !== sk.bones[h]; k = k.parent) {
          const j = sk.bones.indexOf(k as THREE.Bone), e = sk.bones.indexOf(k.parent as THREE.Bone), rel = sk.boneInverses[e].clone().multiply(sk.boneInverses[j].clone().invert());
          rel.setPosition(k.position); kette.premultiply(rel);
        }
        neu[i] = hand.clone().multiply(kette).invert();
      });
    }
    sk.boneInverses = neu;
  }
}

const _r = new THREE.Vector3(), _l = new THREE.Vector3(), _h = new THREE.Vector3(), _z = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _w = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qz = new THREE.Quaternion(), _m = new THREE.Matrix4(), HINTEN = new THREE.Vector3(0, 0, -1), UNTEN = new THREE.Vector3(0, -1, 0);

export interface Griff { /** Vor dem Mixer: gibt die Bewegung des Clips zurück. */ loese(): void; /** Nach Mixer und Gleiten. Rückgabe: wie fest die linke Hand liegt, 0..1. */ schritt(): number; /** Stellt die Waffe zurück. */ weg(): void }

/** D1348: Schlüssel in `griffe.json` ist der Dateiname der Figur. Die feine Fassung hat andere Hände als die alte gleicher Gestalt. */
export const griffgestalt = (pfad: string): string => pfad.replace(/^.*\/|\.glb$/g, '');

/** `waffe` hängt an `hand_r`; ihre Achse ist +Y zum Ende hin. `null`, wenn es für Figur oder Waffe keinen gerechneten Griff gibt. */
export function baueGriff(figur: THREE.Object3D, waffe: THREE.Object3D, art: string, gestalt: string): Griff | null {
  const g = GRIFFE[gestalt]?.[art], handR = figur.getObjectByName('hand_r'), handL = figur.getObjectByName('hand_l');
  const ober = figur.getObjectByName('upperarm_l'), unter = figur.getObjectByName('lowerarm_l'), oberR = figur.getObjectByName('upperarm_r'), unterR = figur.getObjectByName('lowerarm_r');
  if (!g?.r || !handR || !handL || !ober || !unter || waffe.parent !== handR) return null;
  richteGelenke(figur, gestalt);
  // Der Stiel rückt quer zu seiner Achse in den Handteller; Richtung und Griffstelle bleiben.
  const achse = new THREE.Vector3(0, 1, 0).applyQuaternion(waffe.quaternion), quer = new THREE.Vector3().fromArray(g.r.ort).sub((waffe.userData.gleitBasis as THREE.Vector3 | undefined) ?? waffe.position);
  quer.addScaledVector(achse, -quer.dot(achse));
  const rueck = (f: number) => { waffe.position.addScaledVector(quer, f); (waffe.userData.gleitBasis as THREE.Vector3 | undefined)?.addScaledVector(quer, f); };
  rueck(1); waffe.userData.griff = true;

  const teil = (k: THREE.Object3D, soll?: number[]) => ({ q: k.quaternion, soll: new THREE.Quaternion().fromArray(soll ?? [0, 0, 0, 1]).normalize(), frei: k.quaternion.clone(), gesetzt: new THREE.Quaternion(NaN, NaN, NaN, NaN) });
  const finger = (s: 'r' | 'l', h?: Hand) => (h ? DATEN.reihe.flatMap((n, i) => { const k = figur.getObjectByName(`${n}_${s}`); return k ? [teil(k, h.finger[i])] : []; }) : []);
  const rechts = finger('r', g.r), links = finger('l', g.l), arm = [teil(ober), teil(unter), teil(handL)], armR = oberR && unterR ? [teil(oberR), teil(unterR), teil(handR)] : [], alle = [...rechts, ...links, ...arm, ...armR], sitz = LINKS[art];
  const ortL = new THREE.Vector3().fromArray(g.l?.ort ?? [0, 0, 0]), vornL = new THREE.Vector3().fromArray(g.l?.vorn ?? [0, 0, 1]);
  // Rahmen der Hand: vom Stiel zum Handgelenk, Stiel zur Spitze, quer dazu.
  const handrahmen = (() => { const x = ortL.clone().negate(); x.addScaledVector(vornL, -x.dot(vornL)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, vornL, new THREE.Vector3().crossVectors(x, vornL))).invert(); })();
  const seite = new THREE.Vector3();
  const lege = (t: (typeof alle)[number], w: number) => { if (w >= 1) t.q.copy(t.soll); else t.q.slerpQuaternions(t.frei, t.soll, w); t.gesetzt.copy(t.q); };

  return {
    loese() { for (const t of alle) if (t.q.equals(t.gesetzt)) t.q.copy(t.frei); },
    schritt() {
      if (!waffe.visible || waffe.parent !== handR) return 0;
      for (const t of alle) t.frei.copy(t.q);
      for (const t of rechts) lege(t, 1);
      if (!g.l || !sitz) return 0;
      handL.updateWorldMatrix(true, false); waffe.updateWorldMatrix(true, false);
      waffe.worldToLocal(handR.getWorldPosition(_r)); waffe.worldToLocal(handL.getWorldPosition(_l));
      const w0 = Math.min(1, Math.max(0, (GREIFT.los - Math.hypot(_l.x - _r.x, _l.z - _r.z)) / (GREIFT.los - GREIFT.fest))), w = w0 * w0 * (3 - 2 * w0);
      if (w <= 0) return 0;
      for (const t of links) lege(t, w);
      // Hand so drehen, dass der Stiel durch die Faust läuft, Zeigefinger zur Spitze, Handgelenk auf der Seite des Ellbogens: So bleibt es fast gerade.
      // Zeigt der Ellbogen beinahe längs zum Stiel, hält die vorige Seite, sonst schlüge die Hand in einem Bild herum.
      waffe.worldToLocal(unter.getWorldPosition(_s)); _s.y = 0; _s.addScaledVector(seite, SEITE_HAELT);
      const n = _s.length(); if (n > 1e-4) seite.copy(_s).multiplyScalar(1 / n); else return 0;
      _s.copy(seite).applyAxisAngle(UNTEN, BALLEN);
      _m.makeBasis(_s, UNTEN, _v.crossVectors(_s, UNTEN)); _qz.setFromRotationMatrix(_m).multiply(handrahmen).premultiply(waffe.getWorldQuaternion(_q)); handL.getWorldQuaternion(_qe);
      // Ziel des Handgelenks. Reicht der Arm nicht, rutscht die Hand am Stiel bis zu 12 cm zur rechten hin.
      const m = handL.getWorldScale(_s).x, schulter = ober.getWorldPosition(_w), reicht = 0.985 * m * (unter.position.length() + handL.position.length());
      const nah = _r.y + (sitz.hinten ? FAUSTBREITE : -FAUSTBREITE), y0 = sitz.hinten ? Math.max(nah, Math.min(_l.y, sitz.ende)) : Math.min(nah, Math.max(_l.y, sitz.ende));
      const weit = (y: number) => _z.copy(ortL).multiplyScalar(-m).applyQuaternion(_qz).add(waffe.localToWorld(_h.set(0, y, 0))).distanceTo(schulter);
      const rutsch = (i: number) => (sitz.hinten ? Math.max(nah, y0 - i * 0.02) : Math.min(nah, y0 + i * 0.02));
      let d = weit(y0);
      for (let i = 1; i <= 6 && d > reicht; i++) { const e = weit(rutsch(i)); if (e <= reicht) { weit(rutsch(i - 1 + (d - reicht) / (d - e))); d = reicht; } else d = e; }
      // Fehlt dann noch etwas, bringt die rechte Hand den Stiel entgegen: Der Mann hat breitere Schultern als die Frau, für die die Clips gemacht sind.
      if (d > reicht + 1e-4 && oberR && unterR) {
        const alt = handR.getWorldPosition(_v).clone();
        _s.subVectors(schulter, _z).setLength(Math.min(d - reicht, ENTGEGEN) * w).add(alt);
        zweiKnochen(oberR, unterR, handR, _s, HINTEN);
        for (const t of armR) t.gesetzt.copy(t.q);
        _z.add(handR.getWorldPosition(_v)).sub(alt);
      }
      _z.lerp(handL.getWorldPosition(_v), 1 - w); _qz.slerp(_qe, 1 - w);
      zweiKnochen(ober, unter, handL, _z, HINTEN);
      unter.updateWorldMatrix(true, false); unter.getWorldQuaternion(_q);
      handL.quaternion.copy(_q.invert()).multiply(_qz);
      for (const t of arm) t.gesetzt.copy(t.q);
      return w;
    },
    weg() { this.loese(); rueck(-1); delete waffe.userData.griff; },
  };
}
