/**
 * BRACHLAND — Blattkarten auf Kronenhüllen (Vertikalschnitt Stauwehr, 11.11.2026)
 *
 * Die Kronen der Blender-Szenen sind Klumpen: verformte Ikosphären, deren Look in Cycles erst
 * durch Shader entsteht (Rauschlöcher, Durchlass). Im glTF kommt davon nur Vertexfarbe an; im
 * Spiel stehen deshalb einfarbige Blattklumpen ohne Blatt. Kein Vertexshader-Trick holt das
 * zurück, es fehlt schlicht das Blatt.
 *
 * Hier wird der Klumpen zur **Hülle**: Auf seiner Oberfläche stehen tausende kleine Karten mit
 * einem Foto-Zweig (CC0, `public/material/ez-*-cc0-v5.webp`, Herkunft in `assets/HERKUNFT.md`).
 * Drei Dinge machen daraus Volumen statt Konfetti:
 * - **Hüllnormale statt Kartennormale.** Jede Karte schattiert mit der Normale der Hülle an
 *   ihrem Fusspunkt. Die Krone hellt zur Sonne hin weich auf und wird zur Schattenseite dunkel,
 *   wie ein Busch aus der Ferne — eine einzelne Karte zeigt kein eigenes Licht-Schatten-Muster.
 * - **Durchlass.** Steht die Sonne hinter der Krone, leuchtet das Blatt (direktes Licht durch
 *   das Blatt, Anteil `durchlass`).
 * - **Dunkler Kern.** Der alte Klumpen bleibt, verkleinert und abgedunkelt, als Inneres. Ohne ihn
 *   sieht man durch die Kartenlücken in den Himmel, und die Krone wirkt licht wie im Winter.
 *
 * Positionen aus einem Seed (CLAUDE.md, Performance-Invarianten), alles in einem `InstancedMesh`
 * je Hülle. Renderfrei gilt hier nicht: Das ist Welt-Code und kennt three.js.
 */
import * as THREE from 'three';
import { hangVerdeckt, setzeHangsicht } from './hangsicht.js';
import { FesteNetzgruppe } from './kachelgruppen.js';
import { LAUB_FEIN, MIPS_ERHALT, MSAA, PINSEL_AN, WALDWUCHS_AN, WEHRUFER_AN, WEIDENTON_AN } from './echt.js';
import { ladeRgba, leereKarte, setzeAlphaMips } from './alphamips.js';
import { nurAufDerKarte } from './bildspeicher.js';
import { pinselTextur, PINSEL_BAND_GLSL } from './pinsel.js';
import { NAHLAUB_AN, nahlaubGlsl } from './nahlaub.js';

export type KartenArt = 'laub' | 'nadel' | 'weide';

interface ArtWerte {
  textur: string;
  /** Karten je m² Hüllfläche. */
  dichte: number;
  /** Kantenlänge (Breite, Höhe) der Karte in Metern, Mittel. */
  groesse: [number, number];
  /** Wie stark die Karte von der Hüllnormale weg zufällig kippt (0 = flach auf der Hülle). */
  streuung: number;
  /** Hängend: Längsachse nach unten (Weide), sonst frei gedreht. */
  haengend: boolean;
  durchlass: number;
  /**
   * Wiederholungen des Fotos je Kartenkante (D262). Der Zweig im Foto trägt 6–7 Blätter über die
   * ganze Kachel; auf einer 75-cm-Karte war ein Blatt so 30–35 cm lang statt 8–12 cm — aus der
   * Nähe las die Krone wie Riesenlaub. 2 × 2 Zweige auf 60 cm bringen das Blatt auf ~13 cm.
   * Weide: schmale Hängekarte 0,2 × 0,6 m mit dem Zweig zweimal untereinander — Blatt ~10 cm.
   * Die erste Fassung (2 × 4 auf 0,35 × 1,1 m) setzte den Zweig nebeneinander, und die Stiele
   * standen als Streifen in der Krone.
   */
  kacheln: [number, number];
  /** Nur `PINSEL_AN`: Grundfarbe der Striche (die Textur trägt nur Grau und Alpha). */
  grundfarbe?: string;
  /** D748: Faktor auf die Blattfarbe, linear. */
  ton?: readonly [number, number, number];
  /** D282: Atlas mit Spalten × Zeilen Büschelkacheln; je Karte eine zufällige Kachel. */
  atlas?: [number, number];
}

const ARTEN: Record<KartenArt, ArtWerte> = {
  laub: { textur: '/material/ez-laub-cc0-v5.webp', dichte: 7.5, groesse: [0.6, 0.6], streuung: 0.9, haengend: false, durchlass: 0.6, kacheln: [2, 2] },
  nadel: { textur: '/material/ez-nadel-cc0-v5.webp', dichte: 6.5, groesse: [0.8, 0.55], streuung: 0.5, haengend: false, durchlass: 0.3, kacheln: [1, 1] },
  // D274: Durchlass 0,65 → 0,4: Die schmalen Weidenstreifen leuchteten im Gegenlicht vor hellem Himmel weiss-grau.
  // D276: Dichte 22 → 34 (+55 %, ~+35.000 Karten): Zwischen den Streifen schien der helle Hintergrund (Teich, Himmel)
  // als weiss-graue Flecken durch — die Weide hat keinen deckenden Kern.
  weide: { textur: '/material/ez-laub-cc0-v5.webp', dichte: 34, groesse: [0.2, 0.6], streuung: 0.35, haengend: true, durchlass: 0.4, kacheln: [1, 2] },
};

/**
 * D282 (`?laub=2`): Laub aus gebackenen Büscheln (`tools/laubbueschel/`): je Kachel ein 1-m-Ausschnitt der
 * Aussenkrone eines Poly-Haven-Baums (12 × `tree_small_02`, 4 × `island_tree_02`, CC0) mit echten Blättern in 3D,
 * hintere Blätter im Büschel dunkler. Eine Kachel deckt ~20 %; 8 Karten à 0,9 m je m² geben ~1,3 Blattlagen (das
 * Zweigfoto: 7,5 × 0,6² × 0,42 ≈ 1,1) — etwa gleich viele Karten, keine Wiederholung im Bild.
 * Nadel ebenso (Kiefer/Tanne), Weide aus prozeduralen Hängeruten (D283).
 */
const ARTEN_FEIN: Record<KartenArt, ArtWerte> = {
  ...ARTEN,
  laub: { textur: '/material/laub-bueschel.webp', dichte: 8, groesse: [0.9, 0.9], streuung: 0.9, haengend: false, durchlass: 0.45, kacheln: [1, 1], atlas: [4, 4] },
  // Nadel: Das alte Zweigfoto war ein auf das Quadrat gestreckter Ausschnitt (150 × 380 px → 512²) — Nadeln ~3× zu
  // dick, aus der Ferne dunkle eckige Blöcke (Flo 14.11.2026: „komische Rechtecke“). Büschel aus `pine_sapling_small`
  // (12) und `fir_sapling` (4) decken ~13 %: 12 Karten à 0,8 m je m² ≈ 1,0 Lagen wie zuvor (6,5 × 0,8 × 0,55 × 0,35).
  // D283: Weide aus prozedural gebackenen Hängeruten (`tools/laubbueschel/weide.html`; Poly Haven hat keine Weide):
  // lanzettliche Blätter mit silbriger Unterseite statt des Buchenzweigs. Kachel 0,3 × 0,9 m deckt ~15 %; 40 Karten
  // je m² ≈ 1,6 Lagen wie zuvor (34 × 0,2 × 0,6 × 0,42 ≈ 1,7).
  weide: { textur: '/material/weide-bueschel.webp', dichte: 40, groesse: [0.3, 0.9], streuung: 0.35, haengend: true, durchlass: 0.4, kacheln: [1, 1], atlas: [8, 2],
    // D748: Silberweide ist graugrün; die gebackenen Ruten waren so satt wie Junilaub der Buche.
    ton: [1.02, .80, 1.25] },
  nadel: { textur: '/material/nadel-bueschel.webp', dichte: 12, groesse: [0.8, 0.8], streuung: 0.5, haengend: false, durchlass: 0.3, kacheln: [1, 1], atlas: [4, 4] },
};

/**
 * Pinsel-Fassung (D269, `?malerei=1`): grosse, wenige Striche statt vieler kleiner Blätter — der Strich
 * ist die Einheit, nicht das Blatt. ~3× so gross wie ein Blatt, ~40 % der Dichte, Grundfarben als
 * Ölfarbe (gelblicher als das Foto-Laub, die Bänder in `pinsel.ts` machen Licht und Schatten).
 */
const ARTEN_PINSEL: Record<KartenArt, ArtWerte> = {
  laub: { textur: '', dichte: 3.0, groesse: [1.1, 1.1], streuung: 0.9, haengend: false, durchlass: 0.35, kacheln: [1, 1], grundfarbe: '#6f9a3c' },
  nadel: { textur: '', dichte: 3.4, groesse: [1.2, 0.9], streuung: 0.5, haengend: false, durchlass: 0.2, kacheln: [1, 1], grundfarbe: '#3f6b48' },
  weide: { textur: '', dichte: 9, groesse: [0.45, 0.9], streuung: 0.35, haengend: true, durchlass: 0.45, kacheln: [1, 1], grundfarbe: '#8fae4a' },
};

/**
 * Obergrenze je Hülle. D263: 60.000 → 200.000. D266: → 600.000, weil die Karten jetzt in Feldern mit
 * Entfernungsstufe liegen (`FELD_METER`, `anteilFuer`): Gezeichnet wird nah alles, fern ein Bruchteil.
 * Die vereinigte Waldkrone (`WaldLaub`, 64.000 m²) braucht bei voller Dichte ~480.000.
 */
export const KARTEN_MAX = 600_000;
/** Kantenlänge eines Kartenfelds in Metern (D266). Je Feld ein Aufruf. */
export const FELD_METER = 48;
/**
 * Anteil der Karten, die ein Feld in `meter` Abstand zur Kamera zeichnet (D266). Die Karten sind in
 * Zufallsfolge erzeugt — die ersten n sind gleichmässig über das Feld verteilt, also dünnt `count`
 * aus, ohne Löcher zu reissen. Bis 35 m alles, ab 180 m ein Fünftel; dort deckt der Nebel.
 */
export function anteilFuer(meter: number): number {
  if (meter <= 35) return 1;
  if (meter >= 180) return 0.2;
  const t = (meter - 35) / 145;
  return 1 - 0.8 * t * (2 - t);
}

/** Deterministischer Zufall (Mulberry32) — gleiche Hülle, gleiche Karten. */
function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Name → Kartenart, oder null für alles, was keine Krone ist. */
export function kartenArtFuer(name: string): KartenArt | null {
  if (/Weide.*Krone/.test(name)) return 'weide';
  if (/Nadeln/.test(name)) return 'nadel';
  if (/Krone|Laub/.test(name)) return 'laub';
  return null;
}

// D574. Drei Durchgänge nutzen dieselben Blattfelder. Three stellt zuerst
// die Farbliste zusammen und zeichnet vor ihr die Schatten. Ein verworfenes
// erstes Feld muss daher seine Entfernungsstufe erst NACH dem Schatten melden.
type Stufenwechsel = (kamera: THREE.Camera) => void;
const nachlauf: Stufenwechsel[] = [];
const farbsicht = new THREE.Frustum(), farbmatrix = new THREE.Matrix4();
let farbkamera: THREE.Camera | null = null;
export const kronenschatten = new WeakSet<THREE.Frustum>();

export function zeichneKronensicht(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera) {
  if (farbkamera || !(kamera instanceof THREE.PerspectiveCamera) || kamera instanceof THREE.ArrayCamera) {
    gl.render(szene,kamera);
    return;
  }
  farbsicht.setFromProjectionMatrix(farbmatrix.multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse),
    kamera.coordinateSystem,kamera.reversedDepth);
  farbkamera = kamera;
  setzeHangsicht(szene,kamera,farbsicht);
  try {
    gl.render(szene,kamera);
    for (const wechsel of nachlauf) wechsel(kamera);
  } finally {
    nachlauf.length = 0;
    setzeHangsicht();
    farbkamera = null;
  }
}

function istFarbpass(sicht: THREE.Frustum): boolean {
  for (let i=0; i<6; i++) if (!sicht.planes[i].equals(farbsicht.planes[i])) return false;
  return true;
}

/** Alpha-Schwelle der Blattkarten (Material) — die Mip-Kette erhält die Deckung für genau sie. */
const KARTEN_SCHWELLE = 0.45;
const texturen = new Map<string, THREE.Texture>();
const KRONENVERGLEICH = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kronenvergleich') === '1';
const farbWahl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('kronenfarbe') : null;
function buendeln(): boolean {
  const wahl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('laubbuendel') : null;
  return wahl === '1' || (WEHRUFER_AN && wahl !== '0');
}
const KRONENFARBE = farbWahl === '1' || (farbWahl === null && buendeln());
const alphaWahl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('kronenalpha');
const SCHATTENALPHA = alphaWahl === '1' || (WEHRUFER_AN && alphaWahl !== '0');
const VORNE_ZUERST = WEHRUFER_AN && new URLSearchParams(location.search).get('laubfolge') !== '0';
const schattenmasken = new WeakMap<THREE.Texture, THREE.DataTexture>();

/** PCF benötigt von der Farbkarte nur Alpha. Die handgebauten Mips dürfen dabei
 * weder neu gefiltert noch in einen anderen Farbraum umgerechnet werden. */
export function uebertrageKronenAlpha(quelle: THREE.DataTexture, ziel: THREE.DataTexture): void {
  const stufen = quelle.mipmaps as {data: Uint8Array; width: number; height: number}[];
  const kette = stufen.map(({data, width, height}) => {
    const alpha = new Uint8Array(width * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    return { data: alpha, width, height };
  });
  ziel.dispose();
  ziel.image = kette[0];
  ziel.mipmaps = kette;
  ziel.flipY = quelle.flipY;
  ziel.generateMipmaps = false;
  ziel.minFilter = quelle.minFilter; ziel.magFilter = quelle.magFilter;
  ziel.wrapS = quelle.wrapS; ziel.wrapT = quelle.wrapT;
  ziel.anisotropy = quelle.anisotropy;
  ziel.needsUpdate = true;
}

function textur(pfad: string, kacheln: [number, number], atlas?: [number, number], schwelle = KARTEN_SCHWELLE): THREE.Texture {
  const atlasDeckung = WALDWUCHS_AN ? atlas : undefined;
  const schluessel = pfad + '×' + kacheln.join('×') + '×' + schwelle;
  let t = texturen.get(schluessel);
  if (!t) {
    if (MIPS_ERHALT || LAUB_FEIN || atlasDeckung) {
      // D273: Mip-Kette mit Deckungserhalt (`alphamips.ts`); bis das Bild da ist, durchsichtig.
      const d = leereKarte();
      t = d;
      const maske = SCHATTENALPHA ? new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat) : undefined;
      if (maske) {
        maske.needsUpdate = true;
        schattenmasken.set(d, maske);
      }
      const lade = () => ladeRgba(pfad).then((b) => {
        setzeAlphaMips(d, b.data, b.b, b.h, {
          schwelle, spiegelY: true, stufen: LAUB_FEIN || atlasDeckung ? (b.b > 1024 && atlas ? 7 : 6) : undefined, atlas: atlasDeckung,
        });
        d.colorSpace = THREE.SRGBColorSpace;
        d.flipY = false;
        if (maske) uebertrageKronenAlpha(d, maske);
      });
      nurAufDerKarte(d, lade);
      if (maske) nurAufDerKarte(maske, lade);
      void lade();
    } else {
      t = new THREE.TextureLoader().load(pfad);
    }
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (kacheln[0] * kacheln[1] > 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(kacheln[0], kacheln[1]); }
    texturen.set(schluessel, t);
  }
  return t;
}

/** D283: Büschelatlas für die Kronen der Blender-Bäume (`windmaterial.ts` `bueschel`), geteilt mit den Karten. */
export function bueschelTextur(art: 'laub' | 'nadel'): THREE.Texture {
  return textur(ARTEN_FEIN[art].textur, [1, 1], ARTEN_FEIN[art].atlas);
}

/** Zweig-UV der Wald-GLBs. Die Fichte nutzt den geschlossenen Nadeltrieb mit 16 Ausprägungen. */
export function waldtriebTextur(art: 'buche' | 'fichte' | 'weisstanne'): THREE.Texture {
  const pfad = art === 'fichte' ? '/material/wald-fichtentrieb.webp' : ARTEN_FEIN[art === 'weisstanne' ? 'nadel' : 'laub'].textur;
  // Farb- und Schattenpass verwerfen Alpha < .30, die gezeichnete Fläche bleibt auch in den Mips erhalten.
  return textur(pfad, [1, 1], [4, 4], .30);
}

// D572. Die Karte liegt in XY. Zwei Achsen und der Ort reichen für alle
// vier Ecken. Projektions- und Schattenpass verwenden denselben Zwischenwert.
function kartenProjektion(quelle: string): string {
  return quelle.replace('#include <common>', '#include <common>\nattribute mat3 aKarte;')
    .replace('#include <project_vertex>', `
      vec4 kartenOrt = vec4(aKarte * vec3(transformed.xy, 1.0), 1.0);
      vec4 mvPosition = modelViewMatrix * kartenOrt;
      gl_Position = projectionMatrix * mvPosition;`)
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * kartenOrt;');
}

// D573. Für das Standardmaterial ist die direkte Bestrahlungsstärke
// max(dot(N,L),0) * Lichtfarbe. Auf sonnenabgewandten Karten entfallen
// Schattenfilter und BRDF. Durchlicht und indirektes Licht folgen separat.
const kartenSonne = THREE.ShaderChunk.lights_fragment_begin.replace(
  /getDirectionalLightInfo\( directionalLight, directLight \);[\s\S]*?RE_Direct\( directLight, [^;]+;/,
  'if (dot(geometryNormal, directionalLight.direction) > 0.0) {\n$&\n}');

function baueKartenMaterial(art: ArtWerte, vorausrechnen: boolean, paket = false, vergleich = false): THREE.MeshStandardMaterial {
  const wahl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('kronenlicht') : null;
  const kartenlicht = paket && !vergleich && (wahl === '1' || (WEHRUFER_AN && wahl !== '0'));
  const m = new THREE.MeshStandardMaterial({
    vertexColors: paket,
    map: PINSEL_AN ? pinselTextur() : textur(art.textur, art.kacheln, art.atlas), alphaTest: KARTEN_SCHWELLE, side: THREE.DoubleSide,
    ...(PINSEL_AN && art.grundfarbe ? { color: art.grundfarbe } : art.ton && WEIDENTON_AN ? { color: new THREE.Color(...art.ton) } : {}),
    // D282: Blätter matt — mit Hüllnormale glänzte jede Karte am Kronenrand im flachen Winkel weiss (Fresnel).
    roughness: LAUB_FEIN ? 0.95 : 0.75, metalness: 0,
    // Weiche Blattränder statt Treppen — wirkt nur mit MSAA im Zielbild (`echt.ts` MSAA).
    alphaToCoverage: MSAA > 0,
  });
  const uDurchlass = { value: art.durchlass };
  m.onBeforeCompile = (shader) => {
    if (paket) shader.vertexShader = kartenProjektion(shader.vertexShader);
    shader.uniforms.uDurchlass = uDurchlass;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aHuelle;' + (art.atlas ? '\nattribute float aKachel;' : ''))
      // D282: Kachel des Büschelatlas je Instanz.
      .replace('#include <uv_vertex>', art.atlas
        ? `#include <uv_vertex>\n  vMapUv = (vMapUv + vec2(mod(aKachel, ${art.atlas[0]}.0), floor(aKachel / ${art.atlas[0]}.0))) / vec2(${art.atlas[0]}.0, ${art.atlas[1]}.0);`
        : '#include <uv_vertex>')
      // Hüllnormale, schon in den Kartenraum zurückgedreht (CPU), damit `instanceMatrix` sie wieder
      // auf die Hülle bringt.
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = aHuelle;\n#ifdef USE_TANGENT\n  vec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif');

    if (vorausrechnen) {
      // Nur die Beleuchtungsnormale vorberechnen. Die GPU-Projektion bleibt
      // identisch, einschließlich der Rundung an subpixelgroßen Blattkanten.
      shader.vertexShader = shader.vertexShader.replace('#include <defaultnormal_vertex>',
        'vec3 transformedNormal = normalMatrix * objectNormal;');
    }
    if (kartenlicht) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', kartenSonne);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDurchlass;')
      // Beide Kartenseiten schattieren wie die Hülle: three dreht die Normale der Rückseite um.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
      // D282: Ab ~15 m zerfallen die Blätter unter Pixelgrösse und der Alpha-Test krisselt; dort die Deckung
      // anheben (Krone schliesst sich) und weniger Durchlicht (kein heller Himmel durch die Lücken).
      .replace('#include <alphatest_fragment>', LAUB_FEIN
        ? 'float fern = smoothstep(15.0, 45.0, length(vViewPosition));\n  diffuseColor.a = min(1.0, diffuseColor.a * mix(1.0, 1.7, fern));\n#include <alphatest_fragment>'
        : '#include <alphatest_fragment>')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>' + (NAHLAUB_AN ? nahlaubGlsl('1.0') : ''))
      // D269: Farbbänder statt weichem Verlauf (nach allen Lichtern, vor der Ausgabe).
      .replace('#include <opaque_fragment>', PINSEL_AN ? PINSEL_BAND_GLSL + '\n#include <opaque_fragment>' : '#include <opaque_fragment>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  {
    vec3 sonne = directionalLights[ 0 ].direction;
    float rueck = saturate(-dot(normal, sonne));
    float gegen = saturate(dot(-normalize(vViewPosition), sonne));
    reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * uDurchlass * rueck * (0.35 + 0.65 * gegen)${LAUB_FEIN ? ' * mix(1.0, 0.45, fern)' : ''};
  }
#endif${LAUB_FEIN ? '\n  reflectedLight.directSpecular *= 0.15;\n  reflectedLight.indirectSpecular *= 0.15;' : ''}`);
  };
  m.customProgramCacheKey = () => 'brachland-laubkarten-v1' + (kartenlicht ? '-kartenlicht' : '') + (paket ? '-paket' : '') + (vorausrechnen ? '-feldnormale' : '') + (PINSEL_AN ? '-pinsel' : '') + (LAUB_FEIN ? '-fein' + (art.atlas ?? []).join('x') : '');
  return m;
}

const KARTE = (() => {
  const g = new THREE.PlaneGeometry(1, 1);
  return g;
})();

export interface Laubkarten {
  /** Gruppe der Kartenfelder (je Feld ein instanziertes Netz). */
  mesh: THREE.Group;
  anzahl: number;
  flaeche: number;
  dispose(): void;
}

/**
 * Karten auf die Hülle `geo` streuen. Ergebnis liegt im **lokalen Raum** von `geo` — als Kind des
 * Hüll-Meshes einhängen, dann sitzt es ohne weitere Umrechnung.
 */
export function baueLaubkarten(
  geo: THREE.BufferGeometry, artName: KartenArt, saat = 1, faktor = 1,
  /**
   * Meter je lokaler Einheit. glTF mit KHR_mesh_quantization speichert Positionen normiert, erst
   * die Knotenskala macht Meter daraus — ohne diesen Faktor bekam die Stauwehr-Szene 776 statt
   * zehntausender Karten. Dichte, Kartengrösse und Versatz rechnen in Metern.
   */
  skala = 1,
  vorausrechnen = KRONENFARBE,
): Laubkarten {
  const art = (PINSEL_AN ? ARTEN_PINSEL : LAUB_FEIN ? ARTEN_FEIN : ARTEN)[artName];
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  let nor = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!nor) { geo.computeVertexNormals(); nor = geo.getAttribute('normal') as THREE.BufferAttribute; }
  const idx = geo.index;
  const dreiecke = idx ? idx.count / 3 : pos.count / 3;
  const ecke = (t: number, k: number) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);

  // Flächen kumulieren, dann flächengewichtet ziehen.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const kum = new Float64Array(dreiecke);
  let flaeche = 0;
  for (let t = 0; t < dreiecke; t++) {
    a.fromBufferAttribute(pos, ecke(t, 0)); b.fromBufferAttribute(pos, ecke(t, 1)); c.fromBufferAttribute(pos, ecke(t, 2));
    flaeche += b.sub(a).cross(c.sub(a)).length() / 2;
    kum[t] = flaeche;
  }
  flaeche *= skala * skala;
  const anzahl = Math.min(KARTEN_MAX, Math.round(flaeche * art.dichte * faktor));
  const kumSkala = skala * skala;
  const zuf = zufall(saat * 7919 + 17);

  const matrizen = new Float32Array(anzahl * 16);
  const farben = new Float32Array(anzahl * 3);
  const huelle = new Float32Array(anzahl * 3);
  const kachel = new Float32Array(anzahl);
  const farbe = new THREE.Color();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qInv = new THREE.Quaternion();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3();
  const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
  const vorne = new THREE.Vector3(0, 0, 1), hoch = new THREE.Vector3(0, 1, 0), achse = new THREE.Vector3();
  const qRoll = new THREE.Quaternion(), qKipp = new THREE.Quaternion();

  for (let i = 0; i < anzahl; i++) {
    // Dreieck per Bisektion, Punkt gleichverteilt darin.
    const ziel = zuf() * flaeche / kumSkala;
    let lo = 0, hi = dreiecke - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (kum[mid] < ziel) lo = mid + 1; else hi = mid; }
    let u = zuf(), v = zuf();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w0 = 1 - u - v;
    a.fromBufferAttribute(pos, ecke(lo, 0)); b.fromBufferAttribute(pos, ecke(lo, 1)); c.fromBufferAttribute(pos, ecke(lo, 2));
    p.set(0, 0, 0).addScaledVector(a, w0).addScaledVector(b, u).addScaledVector(c, v);
    na.fromBufferAttribute(nor, ecke(lo, 0)); nb.fromBufferAttribute(nor, ecke(lo, 1)); nc.fromBufferAttribute(nor, ecke(lo, 2));
    n.set(0, 0, 0).addScaledVector(na, w0).addScaledVector(nb, u).addScaledVector(nc, v).normalize();
    // ±20 cm um die Hülle streuen: Tiefe statt einer Schicht. Der Kern liegt 40 cm innen
    // (`schrumpfeHuelle`), also verschwindet keine Karte im undurchsichtigen Klumpen.
    const versatz = zuf() - 0.5;
    p.addScaledVector(n, versatz * 0.4 / skala);

    if (art.haengend) {
      // Weide: Karte senkrecht, Längsachse nach unten, um die Hochachse zufällig gedreht und
      // leicht zur Hülle hin geneigt.
      qRoll.setFromAxisAngle(hoch, zuf() * Math.PI * 2);
      qKipp.setFromAxisAngle(achse.set(1, 0, 0), (zuf() - 0.5) * art.streuung);
      q.copy(qRoll).multiply(qKipp);
      p.y -= art.groesse[1] * 0.35 / skala;
    } else {
      // Karte zur Hülle hin ausrichten, dann zufällig kippen und um sich selbst drehen.
      q.setFromUnitVectors(vorne, n);
      achse.set(zuf() - 0.5, zuf() - 0.5, zuf() - 0.5).normalize();
      qKipp.setFromAxisAngle(achse, (zuf() - 0.5) * 2 * art.streuung);
      qRoll.setFromAxisAngle(vorne, zuf() * Math.PI * 2);
      q.premultiply(qKipp).multiply(qRoll);
    }
    const g = 0.7 + zuf() * 0.6;
    s.set(art.groesse[0] * g / skala, art.groesse[1] * g / skala, 1);
    m.compose(p, q, s);
    m.toArray(matrizen, i * 16);
    // Hüllnormale in den Kartenraum: `instanceMatrix` dreht sie im Shader zurück.
    qInv.copy(q).invert();
    achse.copy(n).applyQuaternion(qInv);
    huelle[i * 3] = achse.x; huelle[i * 3 + 1] = achse.y; huelle[i * 3 + 2] = achse.z;
    // Farbe: leichte Streuung in Helligkeit und Gelbanteil, wie Sonnen- und Schattenblätter.
    // Kronen-Verdeckung: Karten innen (Versatz < 0) und an der Unterseite (Normale nach unten)
    // bekommen weniger Himmel ab. Das ist der Teil, der eine Krone schwer und rund macht.
    const unten = 0.5 + 0.5 * n.y;              // 0 = Unterseite, 1 = Oberseite
    const innen = 0.5 + versatz;                // 0 = innen, 1 = aussen
    const ao = 0.38 + 0.62 * (0.55 * unten + 0.45 * innen);
    const h = (0.85 + zuf() * 0.25) * ao;
    farbe.setRGB(h * (0.95 + zuf() * 0.1), h, h * (0.85 + zuf() * 0.1));
    farbe.toArray(farben, i * 3);
    if (art.atlas) kachel[i] = Math.floor(zuf() * art.atlas[0] * art.atlas[1]);
  }

  /**
   * D266: In Felder von `FELD_METER` teilen (lokaler Raum, also durch `skala`). Je Feld ein Netz mit
   * eigener Grenzkugel — die Kamera verwirft Felder ausser Sicht, und `onBeforeRender` setzt
   * `count` nach Abstand. Reihenfolge innerhalb eines Felds bleibt die Zufallsfolge.
   */
  const feldLokal = FELD_METER / skala;
  const eimer = new Map<string, number[]>();
  for (let i = 0; i < anzahl; i++) {
    const k = Math.floor(matrizen[i * 16 + 12] / feldLokal) + ',' + Math.floor(matrizen[i * 16 + 14] / feldLokal);
    const l = eimer.get(k);
    if (l) l.push(i); else eimer.set(k, [i]);
  }
  const wahl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('kronenpaket') : null;
  const paket = vorausrechnen && !KRONENVERGLEICH && (wahl === '1' || (WEHRUFER_AN && wahl !== '0'));
  const pufferWahl = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('laubpuffer') : null;
  const verbund = paket && (pufferWahl === '1' || (WEHRUFER_AN && pufferWahl !== '0'));
  const material = baueKartenMaterial(art, vorausrechnen, paket);
  // Nur im Messmodus beide Programme mit denselben Puffern und Karten testen.
  const lichtprobe = paket && typeof location !== 'undefined'
    && new URLSearchParams(location.search).get('kronenlichtprobe') === '1'
    ? baueKartenMaterial(art, vorausrechnen, paket, true) : undefined;
  const gegenmaterial = KRONENVERGLEICH ? baueKartenMaterial(art, !vorausrechnen) : undefined;
  const maske = material.map && schattenmasken.get(material.map);
  const tiefe = maske || paket ? new THREE.MeshDepthMaterial() : undefined;
  if (tiefe) {
    tiefe.onBeforeCompile = shader => {
      if (paket) shader.vertexShader = kartenProjektion(shader.vertexShader);
      if (!maske) return;
      shader.uniforms.uKronenAlpha = { value: maske };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_pars_fragment>', 'uniform highp sampler2D uKronenAlpha;')
        .replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(uKronenAlpha, vMapUv).r;');
    };
    tiefe.customProgramCacheKey = () => 'brachland-kronenalpha' + (maske ? '-r8' : '') + (paket ? '-paket' : '');
  }
  const gruppe = WEHRUFER_AN ? new FesteNetzgruppe() : new THREE.Group();
  gruppe.userData.ohneSpiegelEmpfang = true;
  gruppe.name = `Laubkarten:${artName}`;
  if (lichtprobe) gruppe.userData.setzeKronenlicht = (an: boolean) => {
    for (const o of gruppe.children) if (o instanceof THREE.Mesh) o.material = an ? material : lichtprobe;
  };
  const geometrien: THREE.BufferGeometry[] = [];
  const gewechselt = gegenmaterial ? new Map<THREE.InstancedMesh, [THREE.BufferGeometry, THREE.BufferGeometry]>() : undefined;
  if (gewechselt && gegenmaterial) {
    gruppe.userData.setzeKronenfarbe = (an: boolean) => {
      for (const [feld, [basis, gegenprobe]] of gewechselt) {
        feld.geometry = an === vorausrechnen ? basis : gegenprobe;
        feld.material = an === vorausrechnen ? material : gegenmaterial;
      }
    };
  }
  const mitteW = new THREE.Vector3();
  // Die vier Kartenecken liegen auf z = 0. Die Einheitsachse der Instanzmatrix
  // senkrecht zur Karte bläht Threes Standard-Hüllkugel bei quantisierten
  // Kronennetzen um bis zu Hunderte Weltmeter auf.
  const sicht = new THREE.Frustum(), projektion = new THREE.Matrix4(), blick = new THREE.Matrix4();
  const vp = new THREE.Matrix4();
  let letzteKamera: THREE.Camera | undefined;
  function imBild(kamera: THREE.Camera, weltbox: THREE.Box3): boolean {
    if (kamera instanceof THREE.ArrayCamera) return true;
    // Nur die Wasserpixel lesen diesen Teil der Spiegelaufnahme. Die normale
    // LOD-Auswahl und das Wiederherstellen der Instanzzahl laufen weiterhin.
    const spiegel = kamera.userData.laubSpiegelsicht ?? kamera.userData.werfersicht;
    if (spiegel instanceof THREE.Frustum) return spiegel.intersectsBox(weltbox);
    if (letzteKamera !== kamera || !projektion.equals(kamera.projectionMatrix) || !blick.equals(kamera.matrixWorldInverse)) {
      letzteKamera = kamera;
      projektion.copy(kamera.projectionMatrix);
      blick.copy(kamera.matrixWorldInverse);
      sicht.setFromProjectionMatrix(vp.multiplyMatrices(projektion, blick), kamera.coordinateSystem, kamera.reversedDepth);
    }
    return sicht.intersectsBox(weltbox);
  }
  // D567: Die 48-m-Gruppe entscheidet weiterhin über die genaue Kartenfolge.
  // Nur die Sichtprüfung arbeitet mit kleineren Teilgruppen. Die Kugel muss
  // wie in InstancedMesh in ursprünglicher Reihenfolge vereinigt werden.
  const teilen = typeof location !== 'undefined' && new URLSearchParams(location.search).get('laubteile') !== '0';
  const frueh = teilen && new URLSearchParams(location.search).get('laubfrueh') !== '0';
  const kompakt = frueh && buendeln();
  const karte = new THREE.Sphere();
  if (!KARTE.boundingSphere) KARTE.computeBoundingSphere();
  for (const alle of eimer.values()) {
    if (!teilen || alle.length < 2400) { baueFeld(alle); continue; }
    const kugel = new THREE.Sphere();
    // D571. In lichten Kronen verursachten bis zu vier 12-m-Felder je
    // Quadrant denselben Materialwechsel und dieselben Prüfungen je Pass.
    // Dichte Quadranten behalten die engere Sichtprüfung. Die Ursprungs-
    // reihenfolge muss auch in den gebündelten Feldern erhalten bleiben.
    const belegung = new Uint32Array(4);
    const quadranten = kompakt ? new Uint8Array(alle.length) : undefined;
    if (quadranten) alle.forEach((i,j) => {
      const x = Math.floor(matrizen[16*i+12]*2/feldLokal) & 1;
      const z = Math.floor(matrizen[16*i+14]*2/feldLokal) & 1;
      const q = x+2*z;
      quadranten[j] = q;
      belegung[q]++;
    });
    const teile = new Map<string | number, {liste: number[]; rang: number[]}>();
    alle.forEach((i,j) => {
      m.fromArray(matrizen, i*16);
      kugel.union(karte.copy(KARTE.boundingSphere!).applyMatrix4(m));
      const key = quadranten && belegung[quadranten[j]] <= 2800 ? quadranten[j]
        : Math.floor(m.elements[12]*4/feldLokal)+','+Math.floor(m.elements[14]*4/feldLokal);
      let teil = teile.get(key);
      if (!teil) { teil = { liste: [], rang: [] }; teile.set(key, teil); }
      teil.liste.push(i);
      teil.rang.push(j);
    });
    // D568. Ein Teilfeld aktualisiert die gemeinsame Entfernung auch dann,
    // wenn nur die alte Hüllkugel sichtbar ist. Die übrigen Teilfelder dürfen
    // dann bereits vor Sortierung, Materialwahl und Pufferbindung entfallen.
    const stufe = lodStufe(alle.length);
    let erstes = true;
    for (const t of teile.values()) {
      baueFeld(t.liste, kugel, Uint32Array.from(t.rang), alle.length, stufe, frueh && !erstes);
      erstes = false;
    }
  }
  function lodStufe(grenze: number) {
    return { grenze, cache: kompakt ? {
      auge: new THREE.Vector3(Infinity, Infinity, Infinity), welt: new THREE.Matrix4(),
    } : undefined };
  }
  function baueFeld(liste: number[], kugel?: THREE.Sphere, rang?: Uint32Array, gesamt = liste.length,
    stufe = lodStufe(gesamt), eng = false) {
    const klein = paket ? new THREE.InstancedBufferGeometry() : undefined;
    if (klein) {
      klein.instanceCount = liste.length;
      klein.setIndex(KARTE.index!.clone());
      // Ohne normal wählt three automatisch FLAT_SHADED und entfernt vNormal
      // auch dann, wenn der Shader die Hüllnormale aus aHuelle liest.
      for (const name of ['position', 'normal', 'uv']) klein.setAttribute(name, KARTE.getAttribute(name).clone());
    }
    const geo = klein ?? KARTE.clone();
    const box = new THREE.Box3();
    // D575. Eine unveränderliche 64-Byte-Zeile je Blattkarte für Sonne,
    // Spiegel und Hauptbild. Alle Passgrenzen bleiben reine Instanzzahlen.
    const daten = verbund ? new Float32Array(liste.length * 16) : undefined;
    const h = daten ?? new Float32Array(liste.length * 3);
    const feldnormalen = gegenmaterial ? new Float32Array(h.length) : h;
    const kl = daten ?? new Float32Array(liste.length);
    const netz = klein ? undefined : new THREE.InstancedMesh(geo, material, liste.length);
    const feld = netz ?? new THREE.Mesh(geo, material);
    const spalten = daten ?? (klein ? new Float32Array(liste.length * 9) : undefined);
    const rgb = daten ?? (klein ? new Float32Array(liste.length * 3) : undefined);
    const grenze = kugel ?? new THREE.Sphere();
    liste.forEach((i, j) => {
      m.fromArray(matrizen, i * 16);
      if (!kugel) grenze.union(karte.copy(KARTE.boundingSphere!).applyMatrix4(m));
      // Halbe Ausdehnung der gedrehten Einheitskarte je Achse.
      const e = m.elements;
      const zeile = j * 16;
      const n = daten ? zeile + 9 : j * 3;
      if (spalten && rgb) {
        const a = daten ? zeile : j * 9, c = daten ? zeile + 12 : j * 3;
        for (let k = 0; k < 3; k++) {
          spalten[a+k] = e[k];
          spalten[a+k+3] = e[k+4];
          spalten[a+k+6] = e[k+12];
          rgb[c+k] = farben[i*3+k];
        }
      } else if (netz) {
        netz.setMatrixAt(j, m);
        netz.setColorAt(j, farbe.fromArray(farben, i * 3));
      }
      s.set((Math.abs(e[0]) + Math.abs(e[4])) * 0.5,
        (Math.abs(e[1]) + Math.abs(e[5])) * 0.5, (Math.abs(e[2]) + Math.abs(e[6])) * 0.5);
      box.expandByPoint(p.setFromMatrixPosition(m).sub(s));
      box.expandByPoint(p.setFromMatrixPosition(m).add(s));
      h[n] = huelle[i * 3]; h[n + 1] = huelle[i * 3 + 1]; h[n + 2] = huelle[i * 3 + 2];
      if (vorausrechnen || gegenmaterial) {
        // Dieselbe inverse Skalierung wie three/defaultnormal_vertex, mit den
        // bereits auf Float32 gerundeten Upload-Matrizen und Kartennormalen.
        const x = h[n] / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
        const y = h[n + 1] / (e[4] * e[4] + e[5] * e[5] + e[6] * e[6]);
        const z = h[n + 2] / (e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
        feldnormalen[n] = e[0] * x + e[4] * y + e[8] * z;
        feldnormalen[n + 1] = e[1] * x + e[5] * y + e[9] * z;
        feldnormalen[n + 2] = e[2] * x + e[6] * y + e[10] * z;
      }
      kl[daten ? zeile + 15 : j] = kachel[i];
    });
    if (daten) {
      const puffer = new THREE.InstancedInterleavedBuffer(daten, 16);
      geo.setAttribute('aKarte', new THREE.InterleavedBufferAttribute(puffer, 9, 0));
      geo.setAttribute('aHuelle', new THREE.InterleavedBufferAttribute(puffer, 3, 9));
      geo.setAttribute('color', new THREE.InterleavedBufferAttribute(puffer, 3, 12));
      if (art.atlas) geo.setAttribute('aKachel', new THREE.InterleavedBufferAttribute(puffer, 1, 15));
    } else {
      if (art.atlas) geo.setAttribute('aKachel', new THREE.InstancedBufferAttribute(kl, 1));
      // Eigene Geometrie je Netz: `aHuelle` ist je Instanz verschieden.
      geo.setAttribute('aHuelle', new THREE.InstancedBufferAttribute(vorausrechnen ? feldnormalen : h, 3));
      if (spalten && rgb) {
        geo.setAttribute('aKarte', new THREE.InstancedBufferAttribute(spalten, 9));
        geo.setAttribute('color', new THREE.InstancedBufferAttribute(rgb, 3));
      }
    }
    if (gewechselt && netz) {
      const gegenprobe = KARTE.clone();
      if (art.atlas) gegenprobe.setAttribute('aKachel', geo.getAttribute('aKachel'));
      gegenprobe.setAttribute('aHuelle', new THREE.InstancedBufferAttribute(vorausrechnen ? h : feldnormalen, 3));
      gewechselt.set(netz, [geo, gegenprobe]);
      geometrien.push(gegenprobe);
    }
    if (netz) netz.instanceMatrix.needsUpdate = true;
    if (netz?.instanceColor) netz.instanceColor.needsUpdate = true;
    feld.customDepthMaterial = tiefe;
    feld.renderOrder = 2;
    feld.castShadow = true;
    feld.receiveShadow = true;
    const voll = liste.length;
    const mitte = grenze.center.clone();
    box.expandByScalar(0.01 / skala);   // Rundungsreserve in Weltmetern
    // Three sortiert nach dem Kugelzentrum. Für die Z-Reihenfolge ist die
    // Teilkrone maßgebend, für den Detailwechsel weiterhin der ganze Baum.
    const grenzenZiel = netz ?? geo;
    grenzenZiel.boundingSphere = eng && VORNE_ZUERST ? box.getBoundingSphere(new THREE.Sphere()) : grenze;
    grenzenZiel.boundingBox = box;
    const weltbox = new THREE.Box3(), stand = new THREE.Matrix4();
    function grenzen() {
      if (weltbox.isEmpty() || !stand.equals(feld.matrixWorld)) {
        stand.copy(feld.matrixWorld);
        weltbox.copy(box).applyMatrix4(stand);
      }
      return weltbox;
    }
    if (eng && !verbund) feld.intersectsFrustum = f => f.intersectsObject(feld) &&
      (!(f instanceof THREE.Frustum) || f.intersectsBox(grenzen()));
    let passAnzahl = voll;
    const begrenze = (kamera: THREE.Camera) => {
      passAnzahl = klein ? klein.instanceCount : feld.count;
      if (!imBild(kamera, grenzen())) setzeAnzahl(0);
    };
    function setzeAnzahl(n: number) {
      if (klein) klein.instanceCount = n;
      else feld.count = n;
    }
    let letzteGrenze = gesamt;
    function uebernehmeStufe() {
      const grenze = stufe.grenze;
      if (letzteGrenze === grenze) return;
      letzteGrenze = grenze;
      if (rang) {
        let links = 0, rechts = voll;
        while (links < rechts) {
          const i = (links + rechts) >>> 1;
          if (rang[i] < grenze) links = i+1;
          else rechts = i;
        }
        setzeAnzahl(links);
      } else setzeAnzahl(grenze);
    }
    function aktualisiereStufe(kamera: THREE.Camera) {
      // Alle Geschwister teilen den Mittelpunkt des 48-m-Feldes. Nur eine
      // Änderung des Augpunkts oder der Weltmatrix verändert die LOD-Grenze.
      const cache = stufe.cache;
      const welt = feld.matrixWorld;
      if (!cache || !cache.auge.equals(kamera.position) || !cache.welt.equals(welt)) {
        cache?.auge.copy(kamera.position);
        cache?.welt.copy(welt);
        mitteW.copy(mitte).applyMatrix4(welt);
        stufe.grenze = Math.max(1, Math.round(gesamt * anteilFuer(mitteW.distanceTo(kamera.position))));
      }
      uebernehmeStufe();
    }
    // Die Farbliste entsteht vor der Schattenliste. Deshalb die beiden
    // Nachweise separat bis zum jeweiligen Zeichenaufruf aufbewahren.
    let geprueft: THREE.Camera | undefined, werfer: THREE.Frustum | undefined;
    if (paket && (!eng || verbund)) feld.intersectsFrustum = f => {
      if (!f.intersectsObject(feld)) return false;
      if (!(f instanceof THREE.Frustum)) return true;
      if (kronenschatten.has(f)) {
        werfer = f;
        return f.intersectsBox(grenzen());
      }
      geprueft = undefined;
      if (eng && !f.intersectsBox(grenzen())) return false;
      if (!farbkamera || !istFarbpass(f)) return true;
      const fenster: THREE.Frustum = farbkamera.userData.laubSpiegelsicht ?? f;
      if (((eng && fenster === f) || fenster.intersectsBox(grenzen())) && !hangVerdeckt(grenzen())) {
        geprueft = farbkamera;
        return true;
      }
      nachlauf.push(aktualisiereStufe);
      return false;
    };
    feld.onBeforeRender = (_r, _s, kamera) => {
      aktualisiereStufe(kamera);
      if (verbund && klein && kamera === geprueft && kamera === farbkamera) passAnzahl = klein.instanceCount;
      else begrenze(kamera);
      // D1472: Nur die Karten des Spiegelpasses ausdünnen. Die zufällige Reihenfolge
      // bleibt erhalten. Setzung: bis 8 m volle Dichte, ab einer Feldbreite ein Viertel.
      if (kamera.userData.flutlaub && passAnzahl > 0) {
        const d = grenzen().distanceToPoint(kamera.position);
        const t = THREE.MathUtils.smoothstep(d, 8, FELD_METER);
        const anzahl = klein ? klein.instanceCount : feld.count;
        if (anzahl > 0) setzeAnzahl(Math.max(1, Math.round(anzahl * (1 - .75 * t))));
      }
      geprueft = undefined;
    };
    feld.onBeforeShadow = (_gl, _objekt, _kamera, sonne) => {
      // Ein im letzten Bild verdecktes Teilfeld kann jetzt Schatten werfen.
      if (eng) uebernehmeStufe();
      if (verbund && klein && werfer && werfer === sonne.userData.werfersicht) passAnzahl = klein.instanceCount;
      else begrenze(sonne);
      werfer = undefined;
    };
    feld.onAfterRender = feld.onAfterShadow = () => { setzeAnzahl(passAnzahl); };
    geometrien.push(geo);
    gruppe.add(feld);
  }
  return {
    mesh: gruppe, anzahl, flaeche,
    dispose: () => {
      geometrien.forEach(g => g.dispose()); tiefe?.dispose(); gegenmaterial?.dispose(); lichtprobe?.dispose(); material.dispose();
    },
  };
}

/**
 * Dunkler Kern: dieselbe Hülle, jede Ecke `meter` entlang ihrer Normale nach innen. Neue Geometrie;
 * die alte bleibt für `baueLaubkarten` unverändert.
 */
export function schrumpfeHuelle(geo: THREE.BufferGeometry, meter = 0.4, skala = 1): THREE.BufferGeometry {
  const weg = meter / skala;
  const kern = geo.clone();
  if (!kern.getAttribute('normal')) kern.computeVertexNormals();
  const pos = kern.getAttribute('position') as THREE.BufferAttribute;
  const nor = kern.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++)
    pos.setXYZ(i, pos.getX(i) - nor.getX(i) * weg, pos.getY(i) - nor.getY(i) * weg, pos.getZ(i) - nor.getZ(i) * weg);
  pos.needsUpdate = true;
  // Die GLB-Hüllbox gehört zur unverschobenen Oberfläche. Bei Bedarf neu bestimmen.
  kern.boundingBox = null;
  kern.computeBoundingSphere();
  return kern;
}

/** Schalter: `echt.ts` (`?laubkarten=1` oder `?echt=1`). */
export { LAUBKARTEN_AN } from './echt.js';
