/** D1509: Nur im Farbbild der Spielkamera weichen Blätter, Halme und dünne Zweige.
 * Abweichung vom Lichtweg zugunsten der Sicht. Lage, Wind, Schatten und Spiegelung bleiben erhalten. */
import { Vector3, type Camera, type Material } from 'three';
import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';
import { insBild, KAMPFSICHT } from './kampfsicht.js';
import { NAHLAUB } from './nahlaub.js';
import { WEIDENSICHT as w } from './weidensicht.js';

const mitte = new Vector3(), oben = new Vector3(), unten = new Vector3(), aus = new Vector3();
const ziel = new Vector3();
let haupt: Camera | undefined, neu = false, kampf = false;

/** Mitte der Figur in Weltmetern. Erst beim Zeichnen liegt die endgültige Kameramatrix vor. */
export function setzeKameralaub(x: number, y: number, z: number, kamera?: Camera,
  fokus?: { x: number; y: number; z: number } | null): void {
  mitte.set(x, y, z);
  haupt = kamera;
  kampf = !!fokus;
  if (fokus) ziel.set(fokus.x, fokus.y, fokus.z);
  neu = true;
}

function projiziere(kamera: Camera): void {
  neu = false;
  if (!kampf || !insBild(ziel, kamera, ziel)) ziel.copy(aus);
  oben.copy(mitte).y += w.oben - KAMPFSICHT.figur;
  unten.copy(mitte).y += w.unten - KAMPFSICHT.figur;
  const kopf = insBild(oben, kamera, oben), bein = insBild(unten, kamera, unten);
  // Bei ganz eingezogenem Arm kann ein Ende hinter der Nahgrenze liegen.
  if (!kopf) oben.copy(bein ? unten : aus);
  if (!bein) unten.copy(oben);
}

// D677: Sichtkapsel um die projizierte Körperachse, mit perspektivisch korrekter Tiefe.
// D727: Unmittelbar am Auge auch seitlich lichten. Beide Beiträge enden vor der Figur.
// Raster wie D727, für alle Lagen deckungsgleich, damit sich auch mehrere Karten auflösen.
const schnitt = /* glsl */ `
  float koerpertiefe = max(uLaubOben.z, uLaubUnten.z);
  if (vViewPosition.z < max(koerpertiefe, uLaubZiel.z) && KAMERA_PFLANZE) {
    vec2 strahl = -vViewPosition.xy / vViewPosition.z;
    float offen = 0.0;
    if (vViewPosition.z < koerpertiefe) {
      vec2 vonOben = strahl - uLaubOben.xy, achse = uLaubUnten.xy - uLaubOben.xy;
      float t = clamp(dot(vonOben, achse) / max(dot(achse, achse), 1e-8), 0.0, 1.0);
      float tiefe = 1.0 / mix(1.0 / uLaubOben.z, 1.0 / uLaubUnten.z, t);
      float seitlich = length(vonOben - t * achse) * tiefe;
      float rumpf = 1.0 - smoothstep(${w.innen}, ${w.aussen}, seitlich);
      float auge = 1.0 - smoothstep(${NAHLAUB.weg.toFixed(2)}, ${NAHLAUB.bis.toFixed(2)}, length(vViewPosition));
      offen = max(rumpf, auge) * smoothstep(0.0, ${w.auge}, tiefe - vViewPosition.z);
    }
    if (vViewPosition.z < uLaubZiel.z) {
      float rand = length(strahl - uLaubZiel.xy) * uLaubZiel.z;
      float frei = 1.0 - smoothstep(${KAMPFSICHT.innen}, ${KAMPFSICHT.aussen}, rand);
      offen = max(offen, frei * smoothstep(0.0, ${w.auge}, uLaubZiel.z - vViewPosition.z));
    }
    if (offen > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  }
`;

const eingerichtet = KAMERAFREI_AN ? new WeakSet<Material>() : null;
type Anteil = 'pflanze' | 'laubmaske' | 'wind' | 'strauch';

/** Nur für ausdrücklich ausgewählte Pflanzenmaterialien. Mischgeometrie braucht eine Maske. */
export function mitKameralaub(material: Material, anteil: Anteil = 'pflanze'): void {
  if (!eingerichtet || eingerichtet.has(material)) return;
  eingerichtet.add(material);
  const a = { value: aus }, b = { value: aus }, c = { value: aus };
  const vorher = material.onBeforeRender;
  material.onBeforeRender = function (gl, szene, kamera, geo, objekt, gruppe) {
    vorher.call(this, gl, szene, kamera, geo, objekt, gruppe);
    if (kamera === haupt && neu) projiziere(kamera);
    a.value = kamera === haupt ? oben : aus;
    b.value = kamera === haupt ? unten : aus;
    c.value = kamera === haupt ? ziel : aus;
  };
  const baue = material.onBeforeCompile, schluessel = material.customProgramCacheKey();
  material.customProgramCacheKey = () => schluessel + '-kameralaub-' + anteil;
  material.onBeforeCompile = function (shader, gl) {
    baue.call(this, shader, gl);
    shader.uniforms.uLaubOben = a;
    shader.uniforms.uLaubUnten = b;
    shader.uniforms.uLaubZiel = c;
    let maske = anteil === 'laubmaske' ? 'laubmaske > 0.5' : 'true';
    if (anteil === 'wind' || anteil === 'strauch') {
      // Nur baum.ts: Stamm bis 0,12, Gabel 0,30, dünne Äste ab 0,45, Laub ab 0,85.
      // Bei Blender-Bäumen ist aWind höhenabhängig und deshalb als Kennzeichen ungeeignet.
      const quelle = anteil === 'wind'
        ? '#ifdef USE_INSTANCING\nvKamerazweig = step(0.45, aWind);\n#else\nvKamerazweig = 0.0;\n#endif'
        : 'vKamerazweig = aKamerazweig;';
      shader.vertexShader = (anteil === 'strauch' ? 'attribute float aKamerazweig;\n' : '')
        + 'varying float vKamerazweig;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + quelle + '\n');
      shader.fragmentShader = 'varying float vKamerazweig;\n' + shader.fragmentShader;
      maske = 'vKamerazweig > 0.5';
    }
    shader.fragmentShader = 'uniform vec3 uLaubOben, uLaubUnten, uLaubZiel;\n' + shader.fragmentShader
      .replace('#include <alphahash_fragment>', '#include <alphahash_fragment>' + schnitt.replace('KAMERA_PFLANZE', maske));
  };
}
