/** Setzt die nahe Gesprächskamera (D933) nach der Spielkamera; Rechnung in `spieler/gespraechskamera.ts`. Muss hinter `<Kamera>` stehen. */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LAGE } from '../bewohner/gang.js';
import type { Punkt, Versperrt } from '../kampf/sichtlinie.js';
import { bogen, GESPRAECHSNAH, gespraechsplatz, weich } from '../spieler/gespraechskamera.js';

export const GESPRAECHSNAH_AN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('gespraechsnah') === '1';
/** Kopf des Gegenübers und Anteil der Nahkamera für `Gespraechsbild`: Von Nahem zählt nur noch das Gesicht. */
export const NAHBILD = { anteil: 0, kopf: new THREE.Vector3() };
const _k = new THREE.Vector3(), _v = new THREE.Vector3(), _z = new THREE.Vector3();
/** Vom Kopfgelenk (Halsansatz) zur Gesichtsmitte. */
const GESICHT = 0.075;
/** So weit schaut sie unter das Gesicht: Die Augen liegen dann im oberen Drittel des Bildes. */
const TIEFER = 0.09;

export function Gespraechskamera({ spieler, versperrt }: { spieler: React.RefObject<THREE.Object3D | null>; versperrt: () => Versperrt }) {
  const z = useRef({ id: null as string | null, t: 0, platz: null as { winkel: number; ab: number } | null, gelenk: null as THREE.Object3D | null, x: 0, z: 0, tempo: 0, fov: 0, zeichen: [] as THREE.Object3D[] });
  useFrame(({ camera, scene }, dt) => {
    const s = z.current, kamera = camera as THREE.PerspectiveCamera, sp = spieler.current?.position, id = LAGE.gespraech, f = id === null ? undefined : LAGE.figuren.get(id);
    if (f && sp && id !== s.id) {
      s.gelenk = scene.getObjectByName('bewohner:' + id)?.getObjectByName('Head') ?? null; s.id = id; s.platz = null; s.x = f.x; s.z = f.z; s.tempo = 0;
      if (s.gelenk) { s.gelenk.getWorldPosition(NAHBILD.kopf); NAHBILD.kopf.y += GESICHT; }
      // Von Nahem füllte das Sprechzeichen über dem Kopf ein Sechstel des Bildes.
      for (const q of s.zeichen) q.visible = true;
      s.zeichen = [...LAGE.figuren.keys()].flatMap(wer => scene.getObjectByName('bewohner:' + wer)?.children.filter(q => (q as THREE.Sprite).isSprite) ?? []);
    }
    if (s.gelenk && f) {
      // Atem und Gesten bewegen den Kopf, die Kamera folgt ihm nur träge.
      s.gelenk.getWorldPosition(_k); _k.y += GESICHT; NAHBILD.kopf.lerp(_k, Math.min(1, dt * 2.5));
      s.tempo += ((dt > 0 ? Math.hypot(f.x - s.x, f.z - s.z) / dt : 0) - s.tempo) * Math.min(1, dt * 6); s.x = f.x; s.z = f.z;
    }
    let nah = false;
    if (f && sp && s.gelenk && s.tempo < GESPRAECHSNAH.gehtAb && Math.hypot(f.x - sp.x, f.z - sp.z) < GESPRAECHSNAH.weit) {
      const kopf: Punkt = [NAHBILD.kopf.x, NAHBILD.kopf.y, NAHBILD.kopf.z];
      s.platz ??= gespraechsplatz({ kopf, spieler: sp, versperrt: versperrt(), bisher: Math.atan2(kamera.position.x - kopf[0], kamera.position.z - kopf[2]),
        andere: [...LAGE.figuren, ...LAGE.begleiter].filter(([wer]) => wer !== id).map(([, a]) => a) });
      nah = !!s.platz;
    }
    s.t = Math.max(0, Math.min(1, s.t + (nah ? dt : -dt) / GESPRAECHSNAH.dauer)); NAHBILD.anteil = weich(s.t);
    for (const q of s.zeichen) q.visible = s.t === 0;
    if (s.t === 0) {
      if (s.fov) { kamera.fov = s.fov; kamera.updateProjectionMatrix(); s.fov = 0; }
      if (!nah && !f) { s.id = null; s.gelenk = null; s.zeichen = []; }
      if (!nah) s.platz = null;
      return;
    }
    if (!s.platz) return;
    // Das Ziel wandert vom Blickpunkt der Spielkamera zum Gesicht.
    s.fov ||= kamera.fov; const k = NAHBILD.kopf, a = NAHBILD.anteil, weit = kamera.position.distanceTo(k);
    kamera.getWorldDirection(_v); _z.copy(kamera.position).addScaledVector(_v, weit).lerp(k, a); _z.y -= TIEFER * a;
    kamera.position.set(...bogen([kamera.position.x, kamera.position.y, kamera.position.z], [k.x, k.y, k.z], s.platz, s.t));
    kamera.lookAt(_z); kamera.fov = s.fov + (GESPRAECHSNAH.fov - s.fov) * a; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
  });
  return null;
}
