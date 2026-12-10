/**
 * BRACHLAND — Parallax Occlusion Mapping am Boden (D559, `?bodenpom=0` schaltet ab)
 *
 * Anlass: Flo 05.12.2026 schickt ein Reel zu „fake displacement“ als Grundlage fotorealer Spielwelten (POM-Variante
 * für Unreal). Die Hauswände haben das seit D365 (`hauspom.ts`), der Boden nicht: Schutt, Waldlaub und offene Erde
 * lagen als flach aufgedruckte Scans unter der Figur, nur die Normale gab Relief.
 *
 * Die drei planaren Bodenscans (Wiese/Grasnarbe, Waldboden, Schutt) tragen ihre Poly-Haven-Höhe schon im
 * Alphakanal (die Höhenmischung „wer höher steht, deckt“ liest sie). Der Strahl läuft deshalb ohne neue Textur
 * durch dieselben Farbkarten: je Lage eine Abtastung je Schicht mit Gewicht, Höhe = nach Tiefe gewichtetes Mittel.
 * Der gefundene Versatz in Weltmetern (x, z) verschiebt danach `uvWiese`, `uvWald`, `uvSchutt` — Farbe, Höhenmischung
 * und Detailnormale folgen demselben Punkt. Fels (triplanar, steile Hänge) bleibt aussen vor: auf Hängen über
 * ~35° stimmt die Draufsicht als Tangentenraum nicht mehr, dort blendet der Effekt aus.
 *
 * Tiefen sind Schätzungen aus den Scans, keine Messwerte (benannt nach D398): Erde mit Halmresten und
 * Laubstreu tragen 2–3 cm, Hangschutt mit faustgrossen Steinen 6 cm.
 */
export { BODEN_POM_AN } from './echt.js';

/** Erarbeitbare Werte, eine Quelle für Shader und Test. Längen in Metern. */
export const BODEN_POM = {
  schritteMin: 4,
  schritteMax: 12,
  verfeinerung: 3,
  /** Voll bis `nahVoll`, aus ab `nahEnde` (Abstand zur Kamera). Der Boden füllt viel mehr Bild als eine Wand. */
  nahVoll: 6,
  nahEnde: 10,
  /** Blickhöhe über dem Boden (y des Einheitsblicks): aus unter ~5°, voll ab ~12°. */
  flachAus: 0.08,
  flachVoll: 0.2,
  /** Gelände: voll bis ~23° Neigung, aus ab ~37° (Weltnormale y). */
  hangVoll: 0.92,
  hangAus: 0.8,
  /** Relieftiefe je Schicht: Wiese/Grasnarbe, Waldboden, Schutt. */
  tiefe: [0.025, 0.02, 0.06] as const,
  /** Abdunkeln tiefer Stellen (Fugen zwischen Steinen, Laubtaschen), Anteil bei voller Tiefe. */
  fuge: 0.15,
} as const;

const glatt = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Gewicht nach Abstand, Blickhöhe (y des Einheitsblicks) und Geländeneigung (y der Weltnormale). */
export function bodenPomGewicht(abstand: number, blickY: number, normaleY: number): number {
  return (1 - glatt(BODEN_POM.nahVoll, BODEN_POM.nahEnde, abstand))
    * glatt(BODEN_POM.flachAus, BODEN_POM.flachVoll, blickY)
    * glatt(BODEN_POM.hangAus, BODEN_POM.hangVoll, normaleY);
}

export function bodenPomSchritte(blickY: number): number {
  const k = Math.min(1, Math.max(0, blickY));
  return Math.round(BODEN_POM.schritteMax + (BODEN_POM.schritteMin - BODEN_POM.schritteMax) * k);
}

const f = (x: number) => x.toFixed(4);

/**
 * Shaderblock, eingesetzt in `SCAN_GLSL` direkt nach den Grundgewichten und vor dem ersten Scan-Lesen.
 * Erwartet `uvWiese`, `uvWald`, `uvSchutt`, `scanWechsel`, `scanGewicht`, `vWeltPos`, `vWeltNormal`, `diffuseColor`.
 */
export const BODEN_POM_GLSL = /* glsl */ `
#ifdef BODENPOM
  {
    // Ableitungen vor jeder Verzweigung (gleichförmiger Kontrollfluss), gedreht wie die zweite Lage.
    bool pomZweit = scanWechsel > 0.5;
    vec2 pomDxW = dFdx(uvWiese), pomDyW = dFdy(uvWiese), pomDxL = dFdx(uvWald), pomDyL = dFdy(uvWald);
    if (pomZweit) { pomDxW = SCAN_DREH * pomDxW; pomDyW = SCAN_DREH * pomDyW; pomDxL = SCAN_DREH * pomDxL; pomDyL = SCAN_DREH * pomDyL; }
    vec3 pomBlick = cameraPosition - vWeltPos;
    float pomAbstand = length(pomBlick);
    pomBlick /= max(pomAbstand, 1e-3);
    vec3 pomTiefe = vec3(${f(BODEN_POM.tiefe[0])}, ${f(BODEN_POM.tiefe[1])}, ${f(BODEN_POM.tiefe[2])}) * scanGewicht.xyz;
    float pomSumme = pomTiefe.x + pomTiefe.y + pomTiefe.z;
    float pomGewicht = (1.0 - smoothstep(${f(BODEN_POM.nahVoll)}, ${f(BODEN_POM.nahEnde)}, pomAbstand))
                     * smoothstep(${f(BODEN_POM.flachAus)}, ${f(BODEN_POM.flachVoll)}, pomBlick.y)
                     * smoothstep(${f(BODEN_POM.hangAus)}, ${f(BODEN_POM.hangVoll)}, vWeltNormal.y);
    if (pomGewicht > 0.01 && pomSumme > 0.002) {
      // Schwache Schichten fallen aus dem Strahl (je Lage eine Abtastung weniger); ihr Anteil geht an die übrigen.
      vec3 pomAnteil = pomTiefe / pomSumme;
      pomAnteil *= step(0.2, pomAnteil);
      pomAnteil /= max(pomAnteil.x + pomAnteil.y + pomAnteil.z, 1e-3);
      // Ganzer Weg in Weltmetern (x, z), wenn der Strahl die volle Tiefe erreicht.
      vec2 pomWeg = -pomBlick.xz / max(pomBlick.y, 0.06) * pomSumme * pomGewicht;
      float pomLagen = mix(${f(BODEN_POM.schritteMax)}, ${f(BODEN_POM.schritteMin)}, clamp(pomBlick.y, 0.0, 1.0));
      float pomLage = 1.0 / pomLagen;
      vec2 o = vec2(0.0); float l = 0.0;
      float h = 1.0 - bodenPomHoehe(uvWiese, uvWald, uvSchutt, vec2(0.0), pomZweit, pomAnteil, pomDxW, pomDyW, pomDxL, pomDyL);
      for (int i = 0; i < ${BODEN_POM.schritteMax}; i++) {
        if (float(i) >= pomLagen || l >= h) break;
        o += pomWeg * pomLage; l += pomLage;
        h = 1.0 - bodenPomHoehe(uvWiese, uvWald, uvSchutt, o, pomZweit, pomAnteil, pomDxW, pomDyW, pomDxL, pomDyL);
      }
      if (l > 0.0) {
        vec2 oa = o - pomWeg * pomLage, ob = o; float la = l - pomLage, lb = l;
        for (int i = 0; i < ${BODEN_POM.verfeinerung}; i++) {
          vec2 om = (oa + ob) * 0.5; float lm = (la + lb) * 0.5;
          if (lm >= 1.0 - bodenPomHoehe(uvWiese, uvWald, uvSchutt, om, pomZweit, pomAnteil, pomDxW, pomDyW, pomDxL, pomDyL)) { ob = om; lb = lm; }
          else { oa = om; la = lm; }
        }
        o = (oa + ob) * 0.5;
        uvWiese += o * 0.5; uvWald += o / 3.0; uvSchutt += o * 0.5;
        // Nur was deutlich unter der mittleren Scanhöhe liegt, dunkelt ab — die Fläche als Ganzes behält ihre Helligkeit.
        diffuseColor.rgb *= 1.0 - ${f(BODEN_POM.fuge)} * smoothstep(0.6, 0.95, (la + lb) * 0.5) * pomGewicht;
      }
    }
  }
#endif
`;

/** Höhenfunktion für den Strahl; gehört in die Deklarationen nach `scanZweit` (BODENSCAN_LAGE_GLSL). */
export const BODEN_POM_PARS = /* glsl */ `
#ifdef BODENPOM
float bodenPomHoehe(vec2 uvW, vec2 uvL, vec2 uvS, vec2 o, bool zweit, vec3 anteil,
                    vec2 dxW, vec2 dyW, vec2 dxL, vec2 dyL) {
  vec2 w = uvW + o * 0.5, lw = uvL + o / 3.0, s = uvS + o * 0.5;
  if (zweit) { w = scanZweit(w); lw = scanZweit(lw); s = scanZweit(s); }
  float hoehe = 0.0;
  if (anteil.x > 0.01) hoehe += textureGrad(uWieseFarbe, w, dxW, dyW).a * anteil.x;
  if (anteil.y > 0.01) hoehe += textureGrad(uWaldbodenFarbe, lw, dxL, dyL).a * anteil.y;
  if (anteil.z > 0.01) hoehe += textureGrad(uSchuttFarbe, s, dxW, dyW).a * anteil.z;
  return hoehe;
}
#endif
`;
