/**
 * BRACHLAND — Menüwelt: die Welt lebt hinter dem Menü, die Spielzeit steht (D573, Zusatz Flo 05.12.2026)
 *
 * Liegt **im** Canvas der Szene (`RegionsSzene` Prop `kinder`). Solange `aktiv`, steht die Bildschleife wie seit
 * D571 auf `frameloop: 'never'` — und diese Komponente schiebt sie je Bild von Hand weiter (`advance`), mit
 * `menueTakt`: Jedes Bild bekommt **eine Nanosekunde** Spielzeit (`MENUE_SCHRITT`, `spiel/spielphase.ts`). Figur,
 * Echtzeitkampf samt Regel-Uhr, Kreaturen, Wind und Wasser stehen also weiter; nur die Kamera bewegt sich, und die
 * ganze Nachbearbeitung (Kontur, AO, Nebel, `scenes/Kontur.tsx`) zeichnet mit, weil sie selbst ein `useFrame` ist.
 * Tageslauf und Wegelager hängen an der Spielphase in `main.tsx`, nicht an dieser Uhr — sie stehen ohnehin.
 *
 * **Menükamera:** von der Spielkamera aus in 1,6 s weich (smoothstep) auf 3,4 m an die Figur, Blick auf Brusthöhe,
 * die Figur bei rund 80 % der Bildbreite (das Menü liegt links, höchstens 60 % breit); danach pendelt sie langsam ±20° um die Figur (Periode
 * 52 s) statt ganz herum — so bleibt sie auf der Seite, von der die Spielkamera kam, und läuft nicht in die
 * nächste Wand. Bodenprüfung gibt es nicht (A-Frage, D573). Beim Schliessen kehrt die Spielkamera an ihren alten
 * Platz zurück; die Steuerung der Szene setzt sie im nächsten Bild ohnehin selbst.
 *
 * **Kosten:** Ein Menübild kostet so viel wie ein Spielbild (die ganze Welt wird gezeichnet). Gemessen wird die Zeit
 * je `advance` (CPU-Seite, mit SwiftShader auch die Rasterung) in `window.__menuewelt`. Rückfall: Einstellung
 * `menuewelt` aus oder `?menuewelt=0` — dann bleibt das letzte Bild stehen wie in D571.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { menueTakt } from '../spiel/spielphase.js';

/** Abstand, Höhe der Kamera über dem Fusspunkt, Höhe des Blickpunkts (m), Versatz des Blickpunkts nach links (m). */
const ABSTAND = 3.4, HOEHE = 1.55, BLICK = 1.15, LINKS = 2.1;
const ANFAHRT_S = 1.6, PENDEL = 0.35, PERIODE_S = 52;

export interface MenueweltMessung { bilder: number; mittelMs: number; abstandMs: number }

export function Menuewelt({ aktiv, spieler }: { aktiv: boolean; spieler: React.RefObject<THREE.Object3D | null> }) {
  const get = useThree(s => s.get);
  const camera = useThree(s => s.camera);
  /** Uhr der Szene im letzten laufenden Bild — `setFrameloop('never')` setzt sie auf 0, das gäbe einen Sprung. */
  const uhr = useRef(0);
  const zustand = useRef<{ start: number; pos: THREE.Vector3; quat: THREE.Quaternion; winkel: number } | null>(null);
  const hilf = useRef({ v: new THREE.Vector3(), z: new THREE.Vector3(), k: new THREE.Object3D(), r: new THREE.Vector3() });

  // Läuft im normalen Spiel mit und merkt sich die Uhr; im Menü setzt es die Kamera (nach der Spielkamera, vor
  // Spiegel 0,5 und Kontur 1, die beide mit dieser Kamera zeichnen).
  useFrame(state => {
    if (state.frameloop !== 'never') { uhr.current = state.clock.elapsedTime; return; }
    const z = zustand.current, p = spieler.current;
    if (!z || !p) return;
    const h = hilf.current;
    const t = (performance.now() - z.start) / 1000;
    const s = THREE.MathUtils.smoothstep(t, 0, ANFAHRT_S);
    p.getWorldPosition(h.v);
    const w = z.winkel + PENDEL * Math.sin((2 * Math.PI * t) / PERIODE_S) * s;
    const ziel = h.z.set(h.v.x + Math.sin(w) * ABSTAND, h.v.y + HOEHE, h.v.z + Math.cos(w) * ABSTAND);
    // Blickpunkt links neben der Figur: rechts = Blickrichtung × oben.
    h.r.set(-Math.cos(w), 0, Math.sin(w)).multiplyScalar(LINKS);
    h.k.position.copy(ziel);
    h.k.lookAt(h.v.x + h.r.x, h.v.y + BLICK, h.v.z + h.r.z);
    camera.position.lerpVectors(z.pos, ziel, s);
    camera.quaternion.slerpQuaternions(z.quat, h.k.quaternion, s);
    camera.updateMatrixWorld();
  }, 0.25);

  useEffect(() => {
    if (!aktiv) return;
    const p = spieler.current;
    const v = new THREE.Vector3();
    if (p) p.getWorldPosition(v);
    zustand.current = {
      start: performance.now(), pos: camera.position.clone(), quat: camera.quaternion.clone(),
      winkel: Math.atan2(camera.position.x - v.x, camera.position.z - v.z),
    };
    let laeuft = true, erstes = true, bilder = 0, summe = 0, letzte = 0, abstand = 0;
    const messung: MenueweltMessung = { bilder: 0, mittelMs: 0, abstandMs: 0 };
    (window as unknown as { __menuewelt?: MenueweltMessung }).__menuewelt = messung;
    const bild = (jetzt: number) => {
      if (!laeuft) return;
      const st = get();
      // Erst wenn die Szene wirklich steht — sonst liefe die normale Schleife und diese doppelt.
      if (st.frameloop === 'never') {
        if (erstes) { st.clock.elapsedTime = uhr.current; erstes = false; }
        const t0 = performance.now();
        st.advance(menueTakt(st.clock.elapsedTime));
        summe += performance.now() - t0; bilder++;
        if (letzte) abstand += jetzt - letzte;
        letzte = jetzt;
        messung.bilder = bilder; messung.mittelMs = summe / bilder; messung.abstandMs = bilder > 1 ? abstand / (bilder - 1) : 0;
      }
      requestAnimationFrame(bild);
    };
    const id = requestAnimationFrame(bild);
    return () => {
      laeuft = false; cancelAnimationFrame(id);
      const z = zustand.current;
      if (z) { camera.position.copy(z.pos); camera.quaternion.copy(z.quat); camera.updateMatrixWorld(); }
      zustand.current = null;
    };
  }, [aktiv, camera, get, spieler]);

  return null;
}
