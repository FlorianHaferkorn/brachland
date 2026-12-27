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
import { DORFBODEN_AN } from './dorfboden.js';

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
  /** D563: Proben des Schattenstrahls vom Treffpunkt zur Sonne. */
  schattenSchritte: 8,
  /** Kantenschärfe: Tiefenüberstand (Anteil der Relieftiefe), ab dem eine Stelle voll im Schatten liegt. */
  schattenKante: 0.15,
} as const;

/**
 * D564: Relief am Fels (triplanar, `mossy_rock`, Höhe im Alpha). Der Versatz wird in Weltmetern entlang der Fläche
 * gerechnet (Blick ohne Normalanteil, geteilt durch dessen Normalanteil) und auf alle drei Projektionen zugleich
 * gelegt — so bleiben die Achsen an Übergängen deckungsgleich. Tiefe 0,12 m ist eine Schätzung aus dem Scan
 * (Felsplatten mit Moospolstern, Bild 3 m auf 6 m gestreckt), kein Messwert (D398).
 */
export const FELS_POM = {
  tiefe: 0.12,
  schritteMin: 5,
  schritteMax: 12,
  verfeinerung: 3,
  nahVoll: 8,
  nahEnde: 14,
  /** Blick fast streifend zur Felsfläche: aus. */
  flachAus: 0.1,
  flachVoll: 0.25,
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
  // D563: Treffer für den Eigenschatten (lights_fragment_begin) im Hauptblock halten.
  float pomSchattenTiefe = 0.0, pomSchattenWeg = 0.0;
  vec2 pomSW = vec2(0.0), pomSL = vec2(0.0), pomSS = vec2(0.0), pomSDxW = vec2(0.0), pomSDyW = vec2(0.0), pomSDxL = vec2(0.0), pomSDyL = vec2(0.0);
  vec3 pomSAnteil = vec3(0.0); bool pomSZweit = false;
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
${DORFBODEN_AN ? `    // Der Hofscan endet bei 8 m. Am weichen Außenrand auf den
    // unveränderten Talboden überblenden. Die Felsstufe bleibt eigenständig.
    float hof = smoothstep(0.,.08,dorfMaske);
    pomGewicht *= 1.-hof*smoothstep(5.,8.,pomAbstand);
` : ''}    if (pomGewicht > 0.01 && pomSumme > 0.002) {
      // Schwache Schichten fallen aus dem Strahl (je Lage eine Abtastung weniger); ihr Anteil geht an die übrigen.
      vec3 pomAnteil = pomTiefe / pomSumme;
      pomAnteil *= step(0.2, pomAnteil);
      pomAnteil /= max(pomAnteil.x + pomAnteil.y + pomAnteil.z, 1e-3);
      // Ganzer Weg in Weltmetern (x, z), wenn der Strahl die volle Tiefe erreicht.
      vec2 pomWeg = -pomBlick.xz / max(pomBlick.y, 0.06) * pomSumme * pomGewicht;
      float pomLagen = mix(${f(BODEN_POM.schritteMax)}, ${f(BODEN_POM.schritteMin)}, clamp(pomBlick.y, 0.0, 1.0));
${DORFBODEN_AN ? `      // Unter den Halmen genügen vier Schichten über 25 mm.
      // Drei Halbierungen belassen höchstens 0,79 mm Höhenspanne.
      pomLagen = mix(pomLagen,4.,dorfMaske*pomAnteil.x);
` : ''}      float pomLage = 1.0 / pomLagen;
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
        pomSchattenTiefe = (la + lb) * 0.5; pomSchattenWeg = pomSumme * pomGewicht;
${DORFBODEN_AN ? `        pomSchattenWeg *= 1.-hof*smoothstep(3.5,5.,pomAbstand);
` : ''}        pomSW = uvWiese; pomSL = uvWald; pomSS = uvSchutt; pomSAnteil = pomAnteil; pomSZweit = pomZweit;
        pomSDxW = pomDxW; pomSDyW = pomDyW; pomSDxL = pomDxL; pomSDyL = pomDyL;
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
  if (anteil.x > 0.01) hoehe += ${DORFBODEN_AN ? 'dorfHoehe(w, dxW, dyW)' : 'textureGrad(uWieseFarbe, w, dxW, dyW).a'} * anteil.x;
  if (anteil.y > 0.01) hoehe += textureGrad(uWaldbodenFarbe, lw, dxL, dyL).a * anteil.y;
  if (anteil.z > 0.01) hoehe += textureGrad(uSchuttFarbe, s, dxW, dyW).a * anteil.z;
  return hoehe;
}

// D563: Eigenschatten im Relief. Vom Treffpunkt (Tiefe t0 unter der Oberkante) steigt ein Strahl zur Sonne; liegt die
// Scanhöhe irgendwo über ihm, verdeckt das Relief die Sonne. Weg in Weltmetern je voller Tiefe: L.xz / L.y · Tiefe.
float bodenPomSchatten(vec3 L, float t0, float tiefe, vec2 uvW, vec2 uvL, vec2 uvS, bool zweit, vec3 anteil,
                       vec2 dxW, vec2 dyW, vec2 dxL, vec2 dyL) {
  if (t0 < 0.02 || tiefe < 1e-4 || L.y < 0.03) return 1.0;
  vec2 weg = L.xz / max(L.y, 0.06) * tiefe;
  float ueber = 0.0;
  for (int i = 1; i <= ${BODEN_POM.schattenSchritte}; i++) {
    float t = t0 * float(i) / ${BODEN_POM.schattenSchritte}.0;
    float flaeche = 1.0 - bodenPomHoehe(uvW, uvL, uvS, weg * t, zweit, anteil, dxW, dyW, dxL, dyL);
    ueber = max(ueber, (t0 - t) - flaeche);
  }
  return 1.0 - smoothstep(0.0, ${f(BODEN_POM.schattenKante)}, ueber);
}
#endif
`;

/** D563: in `lights_fragment_begin` direkt nach `getDirectionalLightInfo` — nur die erste (Sonnen-)Richtung. */
export const BODEN_POM_LICHT_GLSL = /* glsl */ `
#ifdef BODENPOM
		if (UNROLLED_LOOP_INDEX == 0 && pomSchattenWeg > 0.0)
			directLight.color *= bodenPomSchatten(inverseTransformDirection(directLight.direction, viewMatrix), pomSchattenTiefe, pomSchattenWeg,
				pomSW, pomSL, pomSS, pomSZweit, pomSAnteil, pomSDxW, pomSDyW, pomSDxL, pomSDyL);
#endif
`;

/** D564: Felshöhe aus dem triplanaren Alpha; Achsen unter 5 % Gewicht werden nicht gelesen. */
export const FELS_POM_PARS = /* glsl */ `
#ifdef FELSPOM
float felsPomHoehe(vec3 uv, vec3 achse, vec3 dx, vec3 dy) {
  float h = 0.0, w = 0.0;
  if (achse.x > 0.05) { h += textureGrad(uFelsFarbe, uv.zy, dx.zy, dy.zy).a * achse.x; w += achse.x; }
  if (achse.y > 0.05) { h += textureGrad(uFelsFarbe, uv.xz, dx.xz, dy.xz).a * achse.y; w += achse.y; }
  if (achse.z > 0.05) { h += textureGrad(uFelsFarbe, uv.xy, dx.xy, dy.xy).a * achse.z; w += achse.z; }
  return h / max(w, 1e-3);
}
#endif
`;

/** D564: nach \`felsUv\`, \`felsDx\`, \`felsDy\` und vor dem ersten Felslesen in \`SCAN_GLSL\`. */
export const FELS_POM_GLSL = /* glsl */ `
#ifdef FELSPOM
  if (scanGewicht.w > 0.05) {
    vec3 fpBlick = cameraPosition - vWeltPos;
    float fpAbstand = length(fpBlick);
    fpBlick /= max(fpAbstand, 1e-3);
    float fpKos = dot(fpBlick, scanBasis);
    float fpGewicht = (1.0 - smoothstep(${f(FELS_POM.nahVoll)}, ${f(FELS_POM.nahEnde)}, fpAbstand))
                    * smoothstep(${f(FELS_POM.flachAus)}, ${f(FELS_POM.flachVoll)}, fpKos) * smoothstep(0.05, 0.3, scanGewicht.w);
    if (fpGewicht > 0.01) {
      vec3 fpWeg = -(fpBlick - scanBasis * fpKos) / max(fpKos, 0.1) * ${f(FELS_POM.tiefe)} * fpGewicht * felsSkala;
      float fpLagen = mix(${f(FELS_POM.schritteMax)}, ${f(FELS_POM.schritteMin)}, clamp(fpKos, 0.0, 1.0));
      float fpLage = 1.0 / fpLagen;
      vec3 o = vec3(0.0); float l = 0.0;
      float h = 1.0 - felsPomHoehe(felsUv, felsAchse, felsDx, felsDy);
      for (int i = 0; i < ${FELS_POM.schritteMax}; i++) {
        if (float(i) >= fpLagen || l >= h) break;
        o += fpWeg * fpLage; l += fpLage;
        h = 1.0 - felsPomHoehe(felsUv + o, felsAchse, felsDx, felsDy);
      }
      if (l > 0.0) {
        vec3 oa = o - fpWeg * fpLage, ob = o; float la = l - fpLage, lb = l;
        for (int i = 0; i < ${FELS_POM.verfeinerung}; i++) {
          vec3 om = (oa + ob) * 0.5; float lm = (la + lb) * 0.5;
          if (lm >= 1.0 - felsPomHoehe(felsUv + om, felsAchse, felsDx, felsDy)) { ob = om; lb = lm; } else { oa = om; la = lm; }
        }
        felsUv += (oa + ob) * 0.5;
        diffuseColor.rgb *= 1.0 - ${f(BODEN_POM.fuge)} * smoothstep(0.6, 0.95, (la + lb) * 0.5) * fpGewicht * scanGewicht.w;
      }
    }
  }
#endif
`;
