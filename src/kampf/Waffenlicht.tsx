/**
 * D1320 — was sich im Stahl spiegelt. Die Welt setzt in der Vorgabe keine Umgebungskarte; blankes Metall ist dann im
 * Schatten schwarz und in der Sonne weiss. Die feinen Waffen bekommen deshalb eine eigene kleine Karte: Himmel, heller
 * Horizont, dunkle Baumlinie, Wiese. Einmal gerechnet; ihre Stärke folgt dem Himmelslicht der Szene, nachts bleibt der
 * Stahl dunkel. **Näherung:** Die Farbe der Karte ist fest, im Abendrot spiegelt sich also kein roter Himmel.
 */
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useSpielbild } from '../scenes/spielbild.js';
import { setzeSpiegel, SPIEGELSTAERKE } from './waffenfein.js';

/** Höhe (Sinus) → Leuchtdichte, 1 = Mittel des Himmels. */
const VERLAUF: [number, [number, number, number]][] = [
  [-1, [0.13, 0.12, 0.07]], [-0.12, [0.24, 0.22, 0.12]], [-0.01, [0.10, 0.10, 0.07]], [0.13, [0.13, 0.14, 0.11]],
  [0.17, [1.75, 1.6, 1.4]], [0.45, [1.15, 1.18, 1.22]], [1, [0.62, 0.74, 0.95]],
];

function baueKarte(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const kugel = new THREE.SphereGeometry(10, 24, 96), ort = kugel.attributes.position, farben = new Float32Array(ort.count * 3);
  for (let i = 0; i < ort.count; i++) {
    // Baumlinie in Kronen: ohne sie wäre die Spiegelung ein glattes Band
    const w = Math.atan2(ort.getZ(i), ort.getX(i)), h = ort.getY(i) / 10 - 0.03 * (Math.sin(w * 5) + Math.sin(w * 11 + 1));
    const j = Math.max(1, VERLAUF.findIndex(v => h <= v[0])), [h0, a] = VERLAUF[j - 1], [h1, b] = VERLAUF[j];
    const t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
    for (let k = 0; k < 3; k++) farben[i * 3 + k] = a[k] + (b[k] - a[k]) * t;
  }
  kugel.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  const stoff = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false });
  const buehne = new THREE.Scene(); buehne.add(new THREE.Mesh(kugel, stoff));
  const pmrem = new THREE.PMREMGenerator(gl), ziel = pmrem.fromScene(buehne, 0.01, 0.1, 50);
  pmrem.dispose(); kugel.dispose(); stoff.dispose();
  return ziel;
}

export function Waffenlicht() {
  const { gl, scene } = useThree(), himmel = useRef<THREE.HemisphereLight | null>(null), warte = useRef(0);
  useEffect(() => {
    const karte = baueKarte(gl);
    setzeSpiegel(karte.texture, 0.5);
    return () => { setzeSpiegel(null, 0); karte.dispose(); };
  }, [gl]);
  useSpielbild((_, dt) => {
    if ((warte.current -= dt) > 0) return;
    warte.current = 0.25;
    if (!himmel.current?.parent) { himmel.current = null; scene.traverse(o => { if (o instanceof THREE.HemisphereLight) himmel.current ??= o; }); }
    const h = himmel.current;
    // Halbkugellicht I bestrahlt mit I · Farbe; dieselbe Leuchtdichte als Himmel ist I / π.
    if (h) setzeSpiegel(undefined, h.intensity * (0.2126 * h.color.r + 0.7152 * h.color.g + 0.0722 * h.color.b) / Math.PI * SPIEGELSTAERKE);
  });
  return null;
}
