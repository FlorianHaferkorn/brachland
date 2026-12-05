/**
 * BRACHLAND — Volumennebel mit Lichtbahnen (D560, `?volnebel=0` schaltet ab)
 *
 * Anlass: Flo 05.12.2026 („ja mach den Nebel“), nach einem Beitrag zu Volumennebel in Blender. Im Zielbild der
 * Felsmulde (`tools/stilframes.py`, Runde 4) steht über der Terrasse ein Volumen „Hofdunst“: Kasten 100 m,
 * Dichte 0,0009/m an seiner Unterkante 8 m unter der Terrasse, nach oben mit exp(−h/12 m) abnehmend, Farbe
 * (1,0; 0,88; 0,70), Vorwärtsstreuung g = 0,5. Die Sonne steht tief hinter der Mauer rechts vom Bogen. Im Render
 * schneiden Mauern und Bogen deshalb helle Bahnen aus dem Dunst. Das Spiel hatte dafür nur Höhennebel im Material
 * und radial verwischte Lichtschächte (D210). Beide wissen nicht, wo Schatten im Raum liegt.
 *
 * Verfahren: Halbe Auflösung, je Pixel ein Strahl von der Kamera bis zur Oberfläche (höchstens `reichweite`),
 * `schritte` Proben mit versetztem Startpunkt (Rauschen je Bild weitergedreht, die TAA mittelt es weg). Je Probe
 * Dichte aus derselben Höhenformel wie im Render, Sichtbarkeit der Sonne aus der Schattenkarte der Spielsonne
 * (dieselbe, die Mauern und Kronen auf den Boden werfen), Henyey-Greenstein-Phase mit g wie im Render.
 *
 * Physik (D398): Gerechnet wird nur der Sonnenanteil der Einfachstreuung, L = E·∫σ·T·p(θ)·V ds. Den diffusen
 * Himmelsanteil und die Abschwächung übernimmt weiter der Höhennebel der Materialien. Beide doppelt zu rechnen,
 * hätte das Bild aufgehellt. Benannte Abweichung: keine Mehrfachstreuung (im Render `volume_bounces = 0`,
 * also gleich).
 */
export { VOLUMENNEBEL_AN } from './echt.js';
import { DUNST_FAKTOR_URL } from './echt.js';

/** Werte des Zielbilds (`stilframes.py`, `sb.dunst('Hofdunst', …)`, Runde 4); Längen in Metern. */
export const HOFDUNST = {
  /** Halbe Kantenlänge des Kastens (100 m). */
  halb: 50,
  /** Unterkante relativ zur Terrasse und Oberkante. */
  unten: -8,
  oben: 26,
  dichte: 0.0009,
  abfall: 12,
  farbe: [1.0, 0.88, 0.70] as const,
  g: 0.5,
} as const;

/**
 * D561, benannte Abweichung vom Zielbild (D398): Flo 05.12.2026 „dunst dichter“. Mit Zielbild-Dichte war der Dunst
 * im Spiel kaum zu sehen (Abnahmekamera +0,8 Helligkeit). Das Spiel rechnet den Dunst ×`faktor` dichter.
 * Physikalisch bleibt das Dunst: 0,0009/m entspricht ~4,3 km Normsicht, ×4 = 0,0036/m ~1,1 km — noch Dunst,
 * kein Nebel (unter 1 km). Was der Dunst über die Materialnebel hinaus schluckt (Anteil (faktor−1)/faktor),
 * dämpft er jetzt selbst, sonst würde die zusätzliche Dichte nur aufhellen. `?dunst=1` zeigt die Zielbild-Dichte.
 */
export const DUNST_SPIEL = { faktor: DUNST_FAKTOR_URL ?? 4 } as const;

/** Rechenaufwand; erarbeitbar wie POM. */
export const VOLUMENNEBEL = {
  schritte: 24,
  reichweite: 90,
} as const;

/** Extinktionskoeffizient in 1/m auf Höhe `y` (Terrasse auf `terrasse`), ausserhalb des Kastens 0. */
export function nebelDichte(y: number, terrasse: number, faktor = 1): number {
  const u = terrasse + HOFDUNST.unten, o = terrasse + HOFDUNST.oben;
  if (y < u || y > o) return 0;
  return faktor * HOFDUNST.dichte * Math.exp(-(y - u) / HOFDUNST.abfall);
}

/** Henyey-Greenstein, über die Kugel auf 1 normiert. `kos` = Kosinus zwischen Blickstrahl und Richtung zur Sonne. */
export function hgPhase(kos: number, g: number = HOFDUNST.g): number {
  return (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * kos, 1.5));
}

export const VOLUMENNEBEL_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  __TIEFE__
  uniform vec2 uTanHalb;
  uniform mat4 uKameraWelt;
  uniform sampler2DShadow tSchatten;
  uniform mat4 uSchattenMatrix;
  uniform float uSchattenAn;
  uniform vec3 uZurSonne;
  uniform vec3 uKasten;    // Mitte x, Mitte z, halbe Kante
  uniform vec2 uHoehe;     // Unterkante, Oberkante (Welt-y)
  uniform float uFrame;
  const float DICHTE = ${HOFDUNST.dichte.toFixed(6)} * ${DUNST_SPIEL.faktor.toFixed(3)};
  const float ZUSATZ = ${((DUNST_SPIEL.faktor - 1) / DUNST_SPIEL.faktor).toFixed(4)};
  const float ABFALL = ${HOFDUNST.abfall.toFixed(3)};
  const float G = ${HOFDUNST.g.toFixed(3)};
  const int SCHRITTE = ${VOLUMENNEBEL.schritte};

  float sonneSichtbar(vec3 p) {
    if (uSchattenAn < 0.5) return 1.0;
    vec4 s = uSchattenMatrix * vec4(p, 1.0);
    s.xyz /= s.w;
    if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
    return texture(tSchatten, vec3(s.xy, s.z - 0.0005));
  }

  void main() {
    float d = meter(vUv);
    vec2 ndc = vUv * 2.0 - 1.0;
    vec3 blick = vec3(ndc * uTanHalb, -1.0);
    vec3 kam = (uKameraWelt * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 ziel = (uKameraWelt * vec4(blick * d, 1.0)).xyz;
    vec3 strahl = ziel - kam;
    float laenge = min(length(strahl), ${VOLUMENNEBEL.reichweite.toFixed(1)});
    vec3 richtung = normalize(strahl);
    // Strahl auf den Kasten begrenzen (Platten in x, y, z)
    vec3 lo = vec3(uKasten.x - uKasten.z, uHoehe.x, uKasten.y - uKasten.z);
    vec3 hi = vec3(uKasten.x + uKasten.z, uHoehe.y, uKasten.y + uKasten.z);
    vec3 inv = 1.0 / (richtung + vec3(1e-6));
    vec3 t0 = (lo - kam) * inv, t1 = (hi - kam) * inv;
    vec3 tmin = min(t0, t1), tmax = max(t0, t1);
    float ein = max(max(max(tmin.x, tmin.y), tmin.z), 0.0);
    float aus = min(min(min(tmax.x, tmax.y), tmax.z), laenge);
    if (aus <= ein) { gl_FragColor = vec4(0.0); return; }
    float ds = (aus - ein) / float(SCHRITTE);
    // Interleaved Gradient Noise, je Bild verschoben
    vec2 px = gl_FragCoord.xy + uFrame * vec2(5.588238, 5.588238);
    float zufall = fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715))));
    float T = 1.0, summe = 0.0;
    for (int i = 0; i < SCHRITTE; i++) {
      vec3 p = kam + richtung * (ein + (float(i) + zufall) * ds);
      float sigma = DICHTE * exp(-(p.y - uHoehe.x) / ABFALL);
      summe += T * sigma * sonneSichtbar(p) * ds;
      T *= exp(-sigma * ds);
    }
    float kos = dot(richtung, uZurSonne);
    float phase = (1.0 - G * G) / (12.566371 * pow(1.0 + G * G - 2.0 * G * kos, 1.5));
    // Alpha: Anteil, den der Dunst über den Materialnebel hinaus schluckt (0 ausserhalb, 0 bei Zielbild-Dichte)
    gl_FragColor = vec4(vec3(summe * phase), 1.0 - pow(T, ZUSATZ));
  }
`;
