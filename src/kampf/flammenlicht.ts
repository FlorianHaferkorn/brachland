/**
 * D1381 — das Licht der Gasflamme. Kein `PointLight`: Eine Lampe mehr übersetzt jeden Werkstoff der Szene neu und kostet auch dann,
 * wenn sie aus ist. Stattdessen hellt das Schlussbild (`scenes/Kontur.tsx`) auf, was laut Tiefenbild nah an der Flamme liegt. Ohne Flamme
 * ist `staerke` 0 und der Zweig wird übersprungen; ohne `?geraete=1` steht er gar nicht im Programm.
 */
import * as THREE from 'three';

/** D1380: Geräte im Kampf (Abflammgerät, Breitbrenner), abgeschaltet, bis Flo sie in Bewegung gesehen hat. */
export const GERAETE_AN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('geraete') === '1';

/** Mitte der Flamme (Welt), Farbe linear, Stärke im Verhältnis zum Licht der Szene: 1 = in 1 m Abstand so hell wie das Tageslicht dort. */
export const FLAMMENLICHT = { ort: new THREE.Vector3(), farbe: new THREE.Color(1, 0.52, 0.2), staerke: 0 };

/** Im Schlussbild: Ort aus der Tiefe, Fläche aus den Nachbartiefen, Abfall mit dem Quadrat des Abstands. */
export const FLAMMENLICHT_GLSL = {
  kopf: /* glsl */`uniform vec4 uFlamme; uniform vec3 uFlammeFarbe; uniform vec2 uTanHalb;`,
  rumpf: /* glsl */`
    if (uFlamme.w > 0.0) {
      vec2 s = (vUv * 2.0 - 1.0) * uTanHalb;
      vec3 P = vec3(s * z, -z), zu0 = uFlamme.xyz - P;
      float q = dot(zu0, zu0);
      if (q < 49.0) {
        // Fläche aus dem jeweils näheren Nachbarn; an Halmen und Laub ist sie unbrauchbar, dort zählt nur der Abstand.
        float dx = abs(zr - z) < abs(zl - z) ? zr - z : z - zl, dy = abs(zo - z) < abs(zu - z) ? zo - z : z - zu;
        vec3 tx = vec3((s.x + 2.0 * uTexel.x * uTanHalb.x) * (z + dx), s.y * (z + dx), -(z + dx)) - P;
        vec3 ty = vec3(s.x * (z + dy), (s.y + 2.0 * uTexel.y * uTanHalb.y) * (z + dy), -(z + dy)) - P;
        vec3 N = normalize(cross(tx, ty));
        float glatt = 1.0 - smoothstep(0.004, 0.03, (abs(dx) + abs(dy)) / z);
        float nl = mix(0.45, max(0.0, (dot(N, zu0) / sqrt(q) + 0.25) / 1.25), glatt);
        float hell = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
        rgb += rgb / (1.0 + 2.5 * hell) * uFlammeFarbe * (uFlamme.w * nl / (q + 0.35) * (1.0 - q / 49.0));
      }
    }`,
};
