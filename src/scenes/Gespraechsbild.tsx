/** Rückt im Gespräch das Bild so, dass das Fenster weder Gegenüber noch Begleiter verdeckt (D825), ebenso im Ortsfenster (D1748). Rechnung in `ui/gespraechsbild.ts`. */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LAGE } from '../bewohner/gang.js';
import { OBERFLAECHE } from '../ui/oberflaeche.js';
import { NAHBILD } from './Gespraechskamera.js';
import { aufgezogen, bildversatz, bildweite, type Spanne } from '../ui/gespraechsbild.js';

/** Weiter weg als so gehört niemand mehr zum Gespräch. */
const DABEI_M = 9;
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const bewegungsarm = OBERFLAECHE && typeof matchMedia !== 'undefined'
  ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function Gespraechsbild({ spieler, hoeheAn }: { spieler: React.RefObject<THREE.Object3D | null>; hoeheAn: (x: number, z: number) => number }) {
  const ist = useRef(0), weit = useRef(1);
  useFrame(({ camera, size }, dt) => {
    const kamera = camera as THREE.PerspectiveCamera;
    let soll = 0, sollWeite = 1;
    const ort = LAGE.ortsfenster, wer = LAGE.gespraech ?? ort?.id ?? null;
    const partner = LAGE.gespraech !== null ? LAGE.figuren.get(LAGE.gespraech) : ort?.wo;
    const fenster = partner && document.querySelector(LAGE.gespraech !== null ? '[role="dialog"][data-knoten]' : '[role="dialog"][aria-labelledby="ort-dialog-titel"]')?.getBoundingClientRect();
    if (partner && fenster && spieler.current) {
      const s = spieler.current.position;
      const andere = [...LAGE.figuren, ...LAGE.begleiter]
        .filter(([id, f]) => id !== wer && Math.hypot(f.x - s.x, f.z - s.z) < DABEI_M)
        .map(([, f]) => f)
        .sort((a, b) => Math.hypot(a.x - partner.x, a.z - partner.z) - Math.hypot(b.x - partner.x, b.z - partner.z));
      const spannen: Spanne[] = [];
      // D933: Von Nahem zählt nur das Gesicht, die anderen stehen dann hinter der Kamera oder im Hintergrund.
      const nah = NAHBILD.anteil > 0.5;
      for (const f of nah ? [partner] : [partner, ...andere]) {
        (nah ? _p.copy(NAHBILD.kopf) : _p.set(f.x, hoeheAn(f.x, f.z) + 1, f.z)).applyMatrix4(kamera.matrixWorldInverse);
        if (_p.z > -0.5) continue;
        // Halbe Körperbreite, quer zur Kamera. Das Bild ist schon verschoben: zurückrechnen.
        _q.copy(_p).setX(_p.x + (nah ? 0.2 : 0.5)).applyMatrix4(kamera.projectionMatrix);
        _p.applyMatrix4(kamera.projectionMatrix);
        const w = weit.current, gezeigt = (_p.x + 1) / 2 * size.width;
        const mitte = size.width / 2 + (gezeigt + ist.current - size.width / 2) * w, halb = (_q.x - _p.x) / 2 * size.width * w;
        if (mitte + halb > 0 && mitte - halb < size.width) spannen.push({ von: mitte - halb, bis: mitte + halb });
      }
      const rahmen = { links: fenster.left, rechts: fenster.right };
      if (OBERFLAECHE) {
        // Den weichen Schatten vor der Textspalte freihalten (Ortsbild.css).
        if (rahmen.links + rahmen.rechts > size.width) rahmen.links -= size.width * .08;
        else rahmen.rechts += size.width * .08;
      }
      sollWeite = bildweite(size.width, rahmen, spannen);
      soll = bildversatz(size.width, rahmen, spannen.map(f => aufgezogen(size.width, f, sollWeite)));
    }
    if (ist.current === 0 && soll === 0 && weit.current === 1 && sollWeite === 1) return;
    const schritt = bewegungsarm?.matches ? 1 : Math.min(1, dt * 3);
    ist.current += (soll - ist.current) * schritt;
    weit.current += (sollWeite - weit.current) * schritt;
    if (soll === 0 && sollWeite === 1 && Math.abs(ist.current) < 0.5 && weit.current - 1 < 0.002) {
      ist.current = 0; weit.current = 1; kamera.clearViewOffset();
    } else {
      // Ausschnitt grösser als das Bild = aufgezogen; die Verschiebung zählt in Punkten des gezeigten Bildes.
      const w = weit.current, b = size.width * w, h = size.height * w;
      kamera.setViewOffset(size.width, size.height, (size.width - b) / 2 + ist.current * w, (size.height - h) / 2, b, h);
    }
  });
  return null;
}
