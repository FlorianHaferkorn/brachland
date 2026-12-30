import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';

/**
 * D727: Laub dicht vor der Kamera ausblenden.
 *
 * Die Kamerakollision kennt Stämme und Hauswände, keine Kronen. Steht die Kamera unter tiefen Ästen in einem
 * Zweig, deckt eine einzige Blattkarte den halben Bildschirm (Hochrunst-Hütte, Befund aus dem Kampfpaket).
 * Zwischen `bis` und `weg` verschwindet Laub nach einem Bildschirmraster, näher als `weg` ganz. Holz bleibt
 * stehen, der Schatten auch: Das Tiefenmaterial bekommt diesen Teil nicht.
 * Abweichung von der Wirklichkeit (D398): Ein echter Zweig vor dem Auge verdeckt die Sicht.
 */
export const NAHLAUB = { weg: 1.6, bis: 2.0 } as const;

/** `?nahlaub=0` zeigt den alten Stand. */
export const NAHLAUB_AN = !KAMERAFREI_AN && (typeof location === 'undefined' || new URLSearchParams(location.search).get('nahlaub') !== '0');

/** Hinter der Laubdeckung einsetzen; `maske` ist über 0,5 bei Laub. Braucht `vViewPosition` (beleuchtete Materialien). */
export const nahlaubGlsl = (maske: string) => /* glsl */ `
  if (${maske} > 0.5) {
    float laubNaehe = length(vViewPosition);
    if (laubNaehe < ${NAHLAUB.bis.toFixed(2)}) {
      float laubRaster = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (laubRaster >= smoothstep(${NAHLAUB.weg.toFixed(2)}, ${NAHLAUB.bis.toFixed(2)}, laubNaehe)) discard;
    }
  }
`;
