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
import { LAUB_FEIN, MIPS_ERHALT, MSAA, PINSEL_AN, WALDWUCHS_AN } from './echt.js';
import { ladeRgba, leereKarte, setzeAlphaMips } from './alphamips.js';
import { pinselTextur, PINSEL_BAND_GLSL } from './pinsel.js';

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
  weide: { textur: '/material/weide-bueschel.webp', dichte: 40, groesse: [0.3, 0.9], streuung: 0.35, haengend: true, durchlass: 0.4, kacheln: [1, 1], atlas: [8, 2] },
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

/** Alpha-Schwelle der Blattkarten (Material) — die Mip-Kette erhält die Deckung für genau sie. */
const KARTEN_SCHWELLE = 0.45;
const texturen = new Map<string, THREE.Texture>();
const KRONENVERGLEICH = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kronenvergleich') === '1';
const KRONENFARBE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kronenfarbe') === '1';
const SCHATTENALPHA = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kronenalpha') === '1';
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
      void ladeRgba(pfad).then((b) => {
        setzeAlphaMips(d, b.data, b.b, b.h, {
          schwelle, spiegelY: true, stufen: LAUB_FEIN || atlasDeckung ? 6 : undefined, atlas: atlasDeckung,
        });
        d.colorSpace = THREE.SRGBColorSpace;
        d.flipY = false;
        if (maske) uebertrageKronenAlpha(d, maske);
      });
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

function baueKartenMaterial(art: ArtWerte, vorausrechnen: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: PINSEL_AN ? pinselTextur() : textur(art.textur, art.kacheln, art.atlas), alphaTest: KARTEN_SCHWELLE, side: THREE.DoubleSide,
    ...(PINSEL_AN && art.grundfarbe ? { color: art.grundfarbe } : {}),
    // D282: Blätter matt — mit Hüllnormale glänzte jede Karte am Kronenrand im flachen Winkel weiss (Fresnel).
    roughness: LAUB_FEIN ? 0.95 : 0.75, metalness: 0,
    // Weiche Blattränder statt Treppen — wirkt nur mit MSAA im Zielbild (`echt.ts` MSAA).
    alphaToCoverage: MSAA > 0,
  });
  const uDurchlass = { value: art.durchlass };
  m.onBeforeCompile = (shader) => {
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
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDurchlass;')
      // Beide Kartenseiten schattieren wie die Hülle: three dreht die Normale der Rückseite um.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
      // D282: Ab ~15 m zerfallen die Blätter unter Pixelgrösse und der Alpha-Test krisselt; dort die Deckung
      // anheben (Krone schliesst sich) und weniger Durchlicht (kein heller Himmel durch die Lücken).
      .replace('#include <alphatest_fragment>', LAUB_FEIN
        ? 'float fern = smoothstep(15.0, 45.0, length(vViewPosition));\n  diffuseColor.a = min(1.0, diffuseColor.a * mix(1.0, 1.7, fern));\n#include <alphatest_fragment>'
        : '#include <alphatest_fragment>')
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
  m.customProgramCacheKey = () => 'brachland-laubkarten-v1' + (vorausrechnen ? '-feldnormale' : '') + (PINSEL_AN ? '-pinsel' : '') + (LAUB_FEIN ? '-fein' + (art.atlas ?? []).join('x') : '');
  return m;
}

const KARTE = (() => {
  const g = new THREE.PlaneGeometry(1, 1);
  return g;
})();

export interface Laubkarten {
  /** Gruppe der Kartenfelder (je Feld ein `InstancedMesh`). */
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
  const material = baueKartenMaterial(art, vorausrechnen);
  const gegenmaterial = KRONENVERGLEICH ? baueKartenMaterial(art, !vorausrechnen) : undefined;
  const maske = material.map && schattenmasken.get(material.map);
  const tiefe = maske ? new THREE.MeshDepthMaterial() : undefined;
  if (tiefe) {
    tiefe.onBeforeCompile = shader => {
      shader.uniforms.uKronenAlpha = { value: maske };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_pars_fragment>', 'uniform highp sampler2D uKronenAlpha;')
        .replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(uKronenAlpha, vMapUv).r;');
    };
    tiefe.customProgramCacheKey = () => 'brachland-kronenalpha-r8';
  }
  const gruppe = new THREE.Group();
  gruppe.name = `Laubkarten:${artName}`;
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
  const vp = new THREE.Matrix4(), weltbox = new THREE.Box3();
  let letzteKamera: THREE.Camera | undefined;
  function imBild(kamera: THREE.Camera, box: THREE.Box3, welt: THREE.Matrix4): boolean {
    if (kamera instanceof THREE.ArrayCamera) return true;
    // Nur die Wasserpixel lesen diesen Teil der Spiegelaufnahme. Die normale
    // LOD-Auswahl und das Wiederherstellen der Instanzzahl laufen weiterhin.
    const spiegel = kamera.userData.laubSpiegelsicht;
    if (spiegel instanceof THREE.Frustum) return spiegel.intersectsBox(weltbox.copy(box).applyMatrix4(welt));
    if (letzteKamera !== kamera || !projektion.equals(kamera.projectionMatrix) || !blick.equals(kamera.matrixWorldInverse)) {
      letzteKamera = kamera;
      projektion.copy(kamera.projectionMatrix);
      blick.copy(kamera.matrixWorldInverse);
      sicht.setFromProjectionMatrix(vp.multiplyMatrices(projektion, blick), kamera.coordinateSystem, kamera.reversedDepth);
    }
    return sicht.intersectsBox(weltbox.copy(box).applyMatrix4(welt));
  }
  for (const liste of eimer.values()) {
    const geo = KARTE.clone();
    const box = new THREE.Box3();
    const h = new Float32Array(liste.length * 3);
    const feldnormalen = gegenmaterial ? new Float32Array(h.length) : h;
    const kl = new Float32Array(liste.length);
    const feld = new THREE.InstancedMesh(geo, material, liste.length);
    liste.forEach((i, j) => {
      m.fromArray(matrizen, i * 16); feld.setMatrixAt(j, m);
      // Halbe Ausdehnung der gedrehten Einheitskarte je Achse.
      const e = m.elements;
      s.set((Math.abs(e[0]) + Math.abs(e[4])) * 0.5,
        (Math.abs(e[1]) + Math.abs(e[5])) * 0.5, (Math.abs(e[2]) + Math.abs(e[6])) * 0.5);
      box.expandByPoint(p.setFromMatrixPosition(m).sub(s));
      box.expandByPoint(p.setFromMatrixPosition(m).add(s));
      farbe.fromArray(farben, i * 3); feld.setColorAt(j, farbe);
      h[j * 3] = huelle[i * 3]; h[j * 3 + 1] = huelle[i * 3 + 1]; h[j * 3 + 2] = huelle[i * 3 + 2];
      if (vorausrechnen || gegenmaterial) {
        // Dieselbe inverse Skalierung wie three/defaultnormal_vertex, mit den
        // bereits auf Float32 gerundeten Upload-Matrizen und Kartennormalen.
        const x = h[j * 3] / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
        const y = h[j * 3 + 1] / (e[4] * e[4] + e[5] * e[5] + e[6] * e[6]);
        const z = h[j * 3 + 2] / (e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
        feldnormalen[j * 3] = e[0] * x + e[4] * y + e[8] * z;
        feldnormalen[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z;
        feldnormalen[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z;
      }
      kl[j] = kachel[i];
    });
    if (art.atlas) geo.setAttribute('aKachel', new THREE.InstancedBufferAttribute(kl, 1));
    // Eigene Geometrie je Netz: `aHuelle` ist je Instanz verschieden.
    geo.setAttribute('aHuelle', new THREE.InstancedBufferAttribute(vorausrechnen ? feldnormalen : h, 3));
    if (gewechselt) {
      const gegenprobe = KARTE.clone();
      if (art.atlas) gegenprobe.setAttribute('aKachel', geo.getAttribute('aKachel'));
      gegenprobe.setAttribute('aHuelle', new THREE.InstancedBufferAttribute(vorausrechnen ? h : feldnormalen, 3));
      gewechselt.set(feld, [geo, gegenprobe]);
      geometrien.push(gegenprobe);
    }
    feld.instanceMatrix.needsUpdate = true;
    if (feld.instanceColor) feld.instanceColor.needsUpdate = true;
    feld.customDepthMaterial = tiefe;
    feld.castShadow = true;
    feld.receiveShadow = true;
    feld.computeBoundingSphere();
    const voll = liste.length;
    const mitte = feld.boundingSphere!.center.clone();
    box.expandByScalar(0.01 / skala);   // Rundungsreserve in Weltmetern
    feld.boundingBox = box;
    // Die bestehende LOD-Kugel löst die Aktualisierung auch dann aus, wenn
    // die enge Box gerade außerhalb liegt. So erbt der Schattenpass denselben
    // Kartenbestand aus dem letzten Farb- oder Spiegelpass wie zuvor.
    let passAnzahl = voll;
    const begrenze = (kamera: THREE.Camera) => {
      passAnzahl = feld.count;
      if (!imBild(kamera, box, feld.matrixWorld)) feld.count = 0;
    };
    feld.onBeforeRender = (_r, _s, kamera) => {
      mitteW.copy(mitte).applyMatrix4(feld.matrixWorld);
      feld.count = Math.max(1, Math.round(voll * anteilFuer(mitteW.distanceTo(kamera.position))));
      begrenze(kamera);
    };
    feld.onBeforeShadow = (_gl, _objekt, _kamera, sonne) => begrenze(sonne);
    feld.onAfterRender = feld.onAfterShadow = () => { feld.count = passAnzahl; };
    geometrien.push(geo);
    gruppe.add(feld);
  }
  return {
    mesh: gruppe, anzahl, flaeche,
    dispose: () => { geometrien.forEach(g => g.dispose()); tiefe?.dispose(); gegenmaterial?.dispose(); material.dispose(); },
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
