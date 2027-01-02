/**
 * D1022: Wasser am Körper des Flussvaters. Sechs Netze, je ein Zeichenaufruf, alle im Raum des Tiers:
 *   Saum   Schaum entlang der Linie, an der die Haut den Wasserspiegel schneidet. Die Linie wird je Bild aus den Spanten des
 *          Rumpfs und der Haltung gerechnet: Hebt er den Kopf, wandert sie mit, ohne Berührung verschwindet sie.
 *   Fäden  Wasser, das aus den Filterbögen läuft. Tropfen fallen beschleunigt (Weg = ½·g·t²), der Faden reisst dabei auf.
 *   Schwall Wasser und Schlamm, die ein Schlag aufwirft (D1024): Tropfen auf Wurfbahnen, nur für zwei Sekunden sichtbar.
 *   Spritzer kleine Tropfen, wo ein Faden auf Wasser oder Rücken schlägt (D1023).
 *   Feld   aufgewühlter Schaum ringsum, bis zwei Meter vor der Haut (D1312). Er hängt an der Unruhe: geheilt liegt das Wasser fast still.
 *   Gischt Wasser, das seine Kiemenstösse an der Wasserlinie hochwerfen; Kronen bis einen halben Meter, bald hier, bald dort (D1312).
 * Im Staubecken (`mass` > 1, D1319) kommen breite Abläufe aus den Bögen dazu (`stroeme`), und das Feld trägt eine echte Bugwelle: Es hebt sich vor der Haut, und
 * jeder Schlag schickt eine Welle hindurch. Hebt, senkt oder dreht er den Vorderleib, schäumt es von selbst stärker (`regung`).
 * Spanten und Ansatzpunkte stehen in der Modelldatei (`userData.wasser`), geschrieben von `tools/tiere/welsfein.mjs`.
 */
import { REGENDECKE, SPIEGELHIMMEL } from './regenlicht.js';
import { PHYSIK } from '../engine/physik.js';
import { WEHRZIEL_AN } from './echt.js';
import { vorgabeAn } from '../spiel/schalter.js';
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Raycaster, Sphere, Vector3, type Object3D, type Texture, type SkinnedMesh } from 'three';

/** [z, Mitte, halbe Breite oben, Höhe oben, Tiefe unten, Exponent, halbe Breite unten] in Metern der Bindelage; `gelenke` [Name, Gewicht] je Spant; `faeden` [Gelenk, x, y, z, Länge höchstens]. */
export interface Wasserdaten { /** Kleinste halbe Breite des Schaumfelds als Anteil des Leibs; ein flacher Kopf, der fast ganz über dem Spiegel liegt, braucht 1, sonst schlägt die Gischt durch ihn (D1781). */ umriss?: number; spanten: number[][]; gelenke: [string, number][][]; faeden: [string, number, number, number, number][]; /** Abläufe des grossen Tiers: wie `faeden`, dazu die halbe Breite in Metern (0 = Tropffaden an einer Rippenspitze). */ stroeme?: [string, number, number, number, number, number][] }
/** Hülle für die Sichtprüfung im Raum des Tiers: fasst Arme, Barteln, Schwanz und Wasser in jedem Clip. */
export const WELSKUGEL = new Sphere(new Vector3(0, .6, -.5), 6);
/** Wasserspiegel über dem Ursprung des Tiers, solange die Szene keinen gemessenen liefert (Ursprung 1,1 m über dem Bett). */
export const SPIEGEL = -.1;
/** Aufschlag: Ort im Raum des Tiers, Richtung (Radiant, 0 = nach vorn, positiv links), Fächer ±, Wurftempo von … bis (m/s), Anteil der Tropfen, Schlamm 0…1. */
export interface Wurf { ort: [number, number, number]; richtung: number; faecher: number; tempo: [number, number]; anteil: number; schlamm: number }
const TROPFEN = 260, TROPFEN_GROSS = 460;
/** D1312: Ringe des Schaumfelds [Abstand von der Haut in Metern, Kraft]; der erste liegt auf der Achse unter dem Leib. Gischt: Anzahl, Wurftempo von … bis in m/s (Höhe = v²/2g). */
export const FELD = [[0, 1], [.10, 1], [.50, .74], [1.10, .40], [2.0, 0]] as const, GISCHT = { anzahl: 112, tempo: [1.3, 3.0] } as const;
/** D1319: Ringe des Felds im Staubecken, dicht genug für die Bugwelle, und die Gischt dazu; die ersten `fuss` Ballen stehen, wo ein Ablauf aufschlägt. */
export const WELLENFELD = [[0, 1], [.08, 1], [.20, .96], [.33, .88], [.48, .76], [.68, .62], [.95, .46], [1.30, .28], [1.75, .10], [2.3, 0]] as const, GISCHT_GROSS = { anzahl: 200, tempo: [1.6, 3.9], fuss: 66 } as const;
/** D1812: Ein Aufschlag wirft drei Sorten Wasser: Tropfen, Fetzen und feinen Schleier, der sich in der Luft weitet und verweht. */
export const GISCHT_FEIN = { anzahl: 340, tempo: [1.1, 4.9], fuss: 66 } as const, TROPFEN_FEIN = 1150, SCHLEIER = .3;
const RINGE = [[-.05, .0], [.04, 1], [.16, .8], [.46, 0]] as const, G = PHYSIK.schwerkraft;
// Leere Bildpunkte enden mit `discard; return;`: `discard` allein rechnet auf dem M1 die ganze Beleuchtung noch zu Ende.
const RAUSCHEN = /* glsl */ `
float wwHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wwRauschen(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wwHash(i), wwHash(i + vec2(1, 0)), f.x), mix(wwHash(i + vec2(0, 1)), wwHash(i + vec2(1, 1)), f.x), f.y); }
`;

/** Halbe Breite des Spants auf Höhe `y` über seiner Mitte; 0, wenn der Spiegel ihn nicht schneidet. */
export function spantbreite([, , breit, oben, unten, e, breitUnten]: number[], dy: number): number {
  const q = Math.abs(dy) / (dy > 0 ? oben : unten); if (q >= 1) return 0;
  const t = Math.min(1, Math.max(0, (Math.sign(dy) * q + .3) / .6)); return (breitUnten + (breit - breitUnten) * t * t * (3 - 2 * t)) * (1 - q ** e) ** (1 / e);
}

/** Zwei Lote auf die Wasserflächen der Szene, vorn und hinten am Tier: Der Bach hat Gefälle. Höhen im Raum des Tiers bei z = −4 und z = 3, `null` ohne Wasser. */
export function wasserstand(szene: Object3D, traeger: Object3D): number[] | null {
  const flaechen: Object3D[] = []; szene.traverse(o => { const m = (o as Mesh).material; if ((o as Mesh).isMesh && !Array.isArray(m) && m?.userData.istWasser) flaechen.push(o); });
  const strahl = new Raycaster(), ab = new Vector3(), runter = new Vector3(0, -1, 0); traeger.updateWorldMatrix(true, false);
  const mass = new Vector3().setFromMatrixScale(traeger.matrixWorld).y;
  const hoehen = [-4, 3].map(z => { ab.set(0, 6, z).applyMatrix4(traeger.matrixWorld); strahl.set(ab, runter); strahl.far = 9 * mass; const t = strahl.intersectObjects(flaechen, false)[0]; return t ? traeger.worldToLocal(t.point.clone()).y : null; });
  const da = hoehen.find(h => h !== null); return da === undefined ? null : hoehen.map(h => h ?? da!);
}

/**
 * Glanz der nassen Haut: Der gespiegelte Himmel wirkt nur als Glanzlicht, das Fülllicht kommt weiter aus der Hemisphäre der Szene. Zum Boden hin
 * spiegelt sie Wasser und Ufer statt Himmel, in Falten (Eckenfarbe) nichts. `VERDECKT` steht für die Kronen über dem Bach.
 */
const VERDECKT = .8, LEUCHTEN = .30, FILMUHR = { value: 0 };
/** Höhe des Wasserfilms gegenüber der Rechnung in Metern: 1 = 7 mm in den Lachen. */
const FILMTIEFE = 1;
/**
 * D1370: `wasserfilm` rechnet die nasse Haut nach Wasser: Brechzahl 1,33 gibt senkrecht 2 % Spiegelung statt 4 %, und unter rund 25° steht am Wehr Wald und Hang,
 * kein Himmel. Vorher war der Himmel im Film bis 2,9-fach verstärkt, der Kopf glänzte im Regen wie Blech.
 * `grau` 0…1 (D1781): So weit verliert der gespiegelte Himmel seine Farbe. Die Umgebungskarte zeigt immer klaren Himmel, unter der Regendecke wurde der lange Rücken davon blau.
 */
export const WELSFILM_AN = vorgabeAn('welsfilm');
/** Welthöhe des Spiegels, an dem der Vorderleib liegt; die Szene führt sie nach. */
export const HAUTPEGEL = { value: -999 };
/** D1850. Die Grundfarbe und die Sprenkel liegen im Atlas. Die gekachelte
 * Feinhaut trägt zwei Steigungen und ein schwaches Helligkeitssignal.
 * Eine zweite, gedrehte Abtastung verhindert deckungsgleiche Wiederholungen.
 * Je Ebene genau zwei Zugriffe, mit derselben Länge in beiden Achsen. */
const FEINHAUT = /* glsl */ `
uniform sampler2D feinhaut;
uniform vec3 filmZenit, filmHorizont;
uniform float filmDecke;
vec3 poren(vec2 p) {
  mat2 dreh = mat2(.8, .6, -.6, .8);
  vec3 a = texture2D(feinhaut, p).rgb - vec3(128./255.);
  vec3 b = texture2D(feinhaut, dreh * p).rgb - vec3(128./255.);
  return .72 * a + .46 * vec3(b.rg * dreh, b.b);
}
`;
const HAUTFARBE = /* glsl */ `#include <color_fragment>
  // Bindelage in Metern. Die Übergänge folgen den Messfenstern von
  // r6w. Der gemeinsame Flossenstreifen trägt hinten den rosa-grauen Saum.
  float hautS = vFilm.z + 19.49;
  float hinten = smoothstep(25.8,28.6,hautS);
  float tal = smoothstep(23.4,24.3,hautS);
  float hautLeib = 1.0;
  #ifdef USE_MAP
    hautLeib = 1.0 - step(2304.0/2464.0,vMapUv.y);
  #endif
  float hautSaum = smoothstep(19.0,21.0,hautS) * (1.0 - hautLeib);
  // Auch im Schatten der Kämme soll die Grundhaut lesbar bleiben.
  float grundhaut = smoothstep(0.42,0.70,vFilm.y) * (1.0 - smoothstep(12.0,18.5,hautS));
  vec3 hautTon = mix(vec3(1.0 + 0.24 * grundhaut),vec3(1.05,1.11,1.32),tal);
  hautTon = mix(hautTon, vec3(1.82,1.78,1.88), hinten);
  // Heck im Tal. Zwischen den 24 Rippen je Umlauf liegen feinere
  // Strahlen. Ihre Abstände folgen der ungleichen Teilung im Fächer.
  float hautStrahl = 0.0;
  #ifdef USE_MAP
    float rand = clamp((vMapUv.y*2464.0-2305.5)/125.0,0.0,1.0);
    float teil = fract(24.0*vMapUv.x);
    float ast = min(abs(teil-0.18),min(abs(teil-0.47),abs(teil-0.82)));
    float breite = 0.036 + min(0.08,fwidth(24.0*vMapUv.x));
    hautStrahl = 1.0 - smoothstep(0.0,breite,ast);
    // Flächendeckung per Alpha-Hash, ohne zweiten Durchgang.
    diffuseColor.a *= 1.0 - hautSaum*smoothstep(0.38,1.0,rand)*(0.42-0.24*hautStrahl);
  #endif
  vec3 saumTon = vec3(1.60,1.48,1.93) * (0.95 + 0.19*hautStrahl);
  diffuseColor.rgb *= mix(mix(vec3(1.0),hautTon,hautLeib),saumTon,hautSaum);
  vec3 hautP = vFilm / 2.5;
  vec3 hautX = poren(hautP.yz), hautY = poren(hautP.zx), hautZ = poren(hautP.xy);
  vec3 hautGewicht = abs(vHautNormale);
  hautGewicht *= hautGewicht;
  hautGewicht *= hautGewicht;
  hautGewicht /= max(.0001, dot(hautGewicht, vec3(1.)));
  float hautHell = dot(hautGewicht, vec3(hautX.b, hautY.b, hautZ.b));
  // D1824 mischte hier auf steilen, vom Rauschen ausgewählten Abschnitten
  // Weiss zu. Nur der durchgehend dunkle, nasse Rand bleibt.
  float randNass = (1. - smoothstep(-.05, .26, vHautHoch - hautpegel)) * (1. - smoothstep(-.45, .05, vFilm.z));
  float hautNah = 1. - smoothstep(.008,.028,length(fwidth(vFilm)));
  diffuseColor.rgb *= (1.0 + 3.2 * hautNah * hautHell) * (1. - .32 * randNass);
`;
const HAUTKORN = /* glsl */ `
  // Oberflächengradient aus Messwerten, mit den Modellableitungen in
  // den Blickraum übertragen. Kein Ableiten von Farbsprüngen oder UV-Nähten.
  vec3 hang = hautGewicht.x * vec3(0., hautX.rg) + hautGewicht.y * vec3(hautY.g, 0., hautY.r) + hautGewicht.z * vec3(hautZ.rg, 0.);
  vec3 filmX = dFdx(-vViewPosition), filmY = dFdy(-vViewPosition);
  vec3 filmA = cross(filmY, normal), filmB = cross(normal, filmX);
  float filmDet = dot(filmX, filmA);
  vec3 steigung = dot(hang,dFdx(vFilm)) * filmA + dot(hang,dFdy(vFilm)) * filmB;
  normal = normalize(normal + .52 * hautNah * sign(filmDet) * steigung / max(1e-10,abs(filmDet)));
  float mundschatten = smoothstep(0.32, 0.54, roughnessFactor) * (1.0 - smoothstep(-18.0, -17.0, vFilm.z));
  roughnessFactor = clamp(roughnessFactor + .042 * (1. - hautNah) - .035 * randNass, .15, .34);
`;
// D1850. In tal treffen die Strahlen bei (680,440) und (800,440)
// auf 54° und 59°, in der Mitte bei (740,440) auf 76°. Das alte Band
// endete bei 70°. Abstand zur Lücke auf der Kugel statt zur Höhenlinie.
// Breiter Auslauf (cos^7, nach 25° noch 50 %), heller Kern, zwei
// dünne Wolkenzüge. Die östliche Schulter folgt der Richtung aus maul.
// Die Gewichte erhalten das Integral über die Halbkugel je Kanal.
export const WELSHIMMEL = {
  wald: [.08, .11, .07], wolke: .21, hang: [25, 32],
  horizont: [11.607202, 10.959689, 11.823017], zenit: 25.709196,
  mitte: [-.21, .975, .07], ost: [.52, .64, -.56],
} as const;
const { wald, wolke, hang, horizont, zenit, mitte, ost } = WELSHIMMEL;
const sinus = (grad: number) => Math.sin(grad * Math.PI / 180).toFixed(7);
const SPIEGELFILM = /* glsl */ `
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    iblIrradiance = vec3(0.0);
    vec3 spiegelung = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    float hoehenSinus = spiegelung.y;
    float ueberWald = smoothstep(${sinus(hang[0])}, ${sinus(hang[1])}, hoehenSinus);
    vec3 mitte = vec3(${mitte.join(', ')});
    float kern = max(0.0, dot(spiegelung, normalize(mitte)));
    float osten = max(0.0, dot(spiegelung, normalize(vec3(${ost.join(', ')}))));
    vec2 ort = spiegelung.xz - mitte.xz;
    float zug = (ort.x + 0.55*ort.y + 1.6*ort.y*ort.y - 0.135) / 0.044;
    float saum = (ort.x - 0.68*ort.y + 0.16) / 0.061;
    float durchlass = max(0.09, 1.0 - 0.76*exp(-zug*zug) - 0.62*exp(-saum*saum));
    float fenster = (0.095*pow(kern,7.0) + 0.905*pow(kern,88.0))*durchlass + 0.108*pow(osten,23.0);
    vec3 wolkenlicht = ${wolke} * mix(filmHorizont, filmZenit, sqrt(max(0.0, hoehenSinus)));
    wolkenlicht += fenster * (vec3(${horizont.join(', ')}) * filmHorizont + ${zenit} * filmZenit);
    wolkenlicht = mix(vec3(${wald.join(', ')}) * filmHorizont, wolkenlicht, ueberWald);
    // Das Dach der Furche schattet die raue Innenhaut beider Lippen ab.
    radiance = mix(radiance * mix(0.10, 1.0, smoothstep(-0.15,0.16,hoehenSinus)), wolkenlicht, filmDecke);
    // Bei streifendem Blick verdecken die Kämme Teile des Films.
    // Neigung aus der schon gelesenen Normalenkarte, Kamm aus Rauheit.
    float hautHang = 0.0;
    #ifdef USE_NORMALMAP_TANGENTSPACE
      hautHang = length(mapN.xy);
    #endif
    float neigung = smoothstep(0.055,0.18,hautHang);
    float kamm = 1.0 - smoothstep(0.15,0.23,roughnessFactor);
    float blick = max(0.0,dot(geometryNormal,geometryViewDir));
    float frei = max(kamm,neigung);
    float stirn = 1.0 - smoothstep(1.5,3.0,hautS);
    float bogen = smoothstep(18.5,21.0,hautS);
    float zwischen = mix(0.08,0.29,smoothstep(0.2,0.8,blick));
    float spiegel = mix(zwischen,1.13,frei);
    spiegel = mix(spiegel,0.12+1.12*smoothstep(0.03,0.15,hautHang),stirn);
    spiegel = mix(spiegel,0.21+0.60*neigung+0.52*fenster,bogen);
    spiegel = mix(spiegel,1.0,tal);
    // r7w: schmale Glanzspitzen auf dunklerem Schwanz.
    spiegel = mix(spiegel,0.74+6.6*neigung*neigung,hinten);
    radiance *= mix(mix(1.0,spiegel,hautLeib),0.31+0.63*hautStrahl,hautSaum);
    radiance *= 1.0 - 0.94 * mundschatten;
    #ifdef USE_COLOR
      radiance *= smoothstep(.12, .64, vColor.r);
    #endif
  #endif
`;
export function nasserGlanz(m: MeshStandardMaterial, wasserfilm = false, grau = 0, /** Der Leib liegt frei unter dem Regenhimmel, nicht unter Kronen: Die nasse Haut spiegelt ihn voll. */ offen = false, kachel: Texture | null = null): MeshStandardMaterial {
  if (m.userData.nass) return m; m.userData.nass = true; const fein = offen && WELSFILM_AN; const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  if (fein) m.alphaHash = true;
  m.onBeforeCompile = (sh, r) => { vorher.call(m, sh, r); sh.uniforms.filmuhr = FILMUHR; if (fein) {
      sh.uniforms.hautpegel = HAUTPEGEL;
      sh.uniforms.feinhaut = { value: kachel };
      sh.uniforms.filmDecke = REGENDECKE;
      sh.uniforms.filmZenit = { value: SPIEGELHIMMEL.zenit };
      sh.uniforms.filmHorizont = { value: SPIEGELHIMMEL.horizont };
    }
    sh.vertexShader = 'varying vec3 vFilm;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFilm = position;'); if (fein) sh.vertexShader = 'varying vec3 vHautNormale; varying float vHautHoch;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vHautNormale = normal; vHautHoch = (modelMatrix * vec4(transformed, 1.)).y;');
    sh.fragmentShader = `uniform float filmuhr; varying vec3 vFilm;${fein ? ' uniform float hautpegel; varying vec3 vHautNormale; varying float vHautHoch;' + FEINHAUT : ''}\n` + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', fein ? HAUTFARBE : '#include <color_fragment>').replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
${fein ? HAUTKORN : `  // D1316: Wasser steht nie glatt auf der Haut. Oben liegt es als bewegter Film in Lachen, an den Flanken läuft es in Rinnsalen ab; beides bricht das Glanzlicht.
  float filmOben = smoothstep(.25, .80, inverseTransformDirection(normal, viewMatrix).y), lache = wwRauschen(vFilm.xz * vec2(5.5, 3.2) + vec2(filmuhr * .10, filmuhr * .06)), kraeusel = wwRauschen(vFilm.xz * vec2(21., 15.) + vec2(filmuhr * .9, -filmuhr * .5));
  float rinnsal = wwRauschen(vec2((vFilm.z + .35 * vFilm.x) * 13. + 1.6 * lache, vFilm.y * 2.2 + filmuhr * .55)), film = mix(smoothstep(.52, .80, rinnsal), smoothstep(${offen ? '.05, .75' : '.30, .62'}, lache), filmOben);
  float filmhoehe = (film * .007 + film * kraeusel * ${offen ? '.011' : '.006'}) * ${FILMTIEFE.toFixed(2)}; vec3 filmX = dFdx(-vViewPosition), filmY = dFdy(-vViewPosition), filmA = cross(filmY, normal), filmB = cross(normal, filmX); float filmDet = dot(filmX, filmA);
  normal = normalize(abs(filmDet) * normal - sign(filmDet) * (dFdx(filmhoehe) * filmA + dFdy(filmhoehe) * filmB)); roughnessFactor = mix(roughnessFactor, .075, film * .85);
`}`).replace('#include <lights_fragment_maps>', fein ? '#include <lights_fragment_maps>\n' + SPIEGELFILM : /* glsl */ `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    iblIrradiance = vec3(0.); vec3 spiegelung = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    radiance *= mix(${offen ? '.10' : wasserfilm ? '.05' : '.10'}, ${offen ? '.45' : VERDECKT.toFixed(2)} * (1. + ${offen ? '.45' : wasserfilm ? '.25' : '2.6'} * film), smoothstep(${offen ? '-.10, .30' : wasserfilm ? '.10, .62' : '-.12, .40'}, spiegelung.y))
    #ifdef USE_COLOR
      * smoothstep(.25, .85, vColor.r)
    #endif
    ;${grau ? ` radiance = mix(radiance, vec3(dot(radiance, vec3(.2126, .7152, .0722))), ${grau.toFixed(2)});` : ''}
  #endif`).replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  #ifdef USE_COLOR
    // Köpfe der Fruchtkörper: Nur sie tragen eine bläuliche Eckenfarbe (Signalfarbe), sie leuchten matt aus sich.
    totalEmissiveRadiance += vColor.rgb * smoothstep(.12, .22, vColor.b - vColor.r) * ${LEUCHTEN.toFixed(2)};
  #endif`); };
  if (wasserfilm) { const ohne = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { ohne.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(.02); material.specularColorBlended = vec3(.02);'); }; }
  m.customProgramCacheKey = () => schluessel + (wasserfilm ? 'wasserfilm' : 'nass') + (grau || '') + (fein ? 'korn' : ''); m.needsUpdate = true; return m;
}

/**
 * `mass` ist der Massstab des Tiers in der Welt (D1313). Gerechnet wird im Raum des Tiers mit seiner Fallbeschleunigung. Bei `mass`-facher Länge laufen Wellen und
 * Würfe um √mass langsamer ab (Froude), deshalb geht nur die Uhr anders. Tropfen werden nicht grösser, ihre Dicke wird durch `mass` geteilt.
 */
export function welswasser(haut: SkinnedMesh, daten: Wasserdaten, mass = 1, /** D1812: zerrissener Schaum, Gischt in allen Grössen, Schleier beim Aufschlag. Nur der lange Flussvater; die übrigen Fassungen rechnen wie zuvor. */ zerrissen = false) {
  const traege = 1 / Math.sqrt(mass), tropf = (1 / mass).toFixed(3);
  const gross = mass > 1, F: readonly (readonly [number, number])[] = gross ? WELLENFELD : FELD, giss = zerrissen ? GISCHT_FEIN : gross ? GISCHT_GROSS : GISCHT, fluten = zerrissen ? TROPFEN_FEIN : gross ? TROPFEN_GROSS : TROPFEN, stellen = zerrissen ? 43 : gross ? 15 : 8;
  const { spanten, gelenke } = daten, faeden = [...daten.faeden.map(f => [...f, 0] as [string, number, number, number, number, number]), ...(gross ? daten.stroeme ?? [] : [])], N = spanten.length, R = RINGE.length, namen = haut.skeleton.bones.map(b => b.name), nr = (n: string) => namen.indexOf(n);
  const gewicht = gelenke.map(l => l.map(([n, w]) => [nr(n), w] as const)), uhr = { value: 0 }, nass = { value: 1 }, unruhe = { value: 1 }, spiegelhoehe = { value: SPIEGEL };
  // ---- Saum: je Seite ein Band aus vier Reihen
  const ort = new BufferAttribute(new Float32Array(N * 2 * R * 3), 3), kraft = new BufferAttribute(new Float32Array(N * 2 * R), 1), lauf = new BufferAttribute(new Float32Array(N * 2 * R * 2), 2), oben = new BufferAttribute(new Float32Array(N * 2 * R * 3), 3), index: number[] = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let r = 0; r < R; r++) { const e = (s * N + i) * R + r; lauf.setXY(e, spanten[i][0], RINGE[r][0] + s * 7); oben.setXYZ(e, 0, 1, 0); if (i < N - 1 && r < R - 1) { const [a, b] = s ? [e + 1, e] : [e, e + 1]; index.push(a, b, a + R, b, b + R, a + R); } }
  const sg = new BufferGeometry(); sg.setAttribute('position', ort); sg.setAttribute('normal', oben); sg.setAttribute('kraft', kraft); sg.setAttribute('lauf', lauf); sg.setIndex(index);
  const sm = new MeshStandardMaterial({ color: '#cdd3cf', roughness: .72, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  sm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.unruhe = unruhe;
    sh.vertexShader = 'attribute float kraft; attribute vec2 lauf; varying float vKraft; varying vec2 vLauf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKraft = kraft; vLauf = lauf;');
    sh.fragmentShader = 'uniform float uhr; uniform float unruhe; varying float vKraft; varying vec2 vLauf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec2 q = vec2(vLauf.x - uhr * .42, vLauf.y); float gross = wwRauschen(q * vec2(2.3, 3.1)), fein = wwRauschen(q * vec2(9., 13.) + vec2(-uhr * .5, 0.)), blase = wwRauschen(q * vec2(34., 38.));
      float s = gross * .52 + fein * .33 + blase * .15, schwelle = mix(.86, .40, clamp(vKraft * unruhe, 0., 1.));
      diffuseColor.a = smoothstep(schwelle, schwelle + .16, s) * smoothstep(0., .22, vKraft) * .86; diffuseColor.rgb *= .80 + .30 * blase;
      if (diffuseColor.a < .01) { discard; return; }`);
  };
  const saum = new Mesh(sg, sm); saum.name = 'Wassersaum'; sg.boundingSphere = WELSKUGEL; saum.receiveShadow = true; saum.renderOrder = 3;
  // ---- Fäden: ein Streifen je Ansatz, dem Blick zugewandt
  const S = 6, fg = new InstancedBufferGeometry(), p0: number[] = [], fi: number[] = []; for (let i = 0; i <= S; i++) { for (const x of [-1, 1]) p0.push(x, (i / S) ** 1.3, 0); if (i < S) { const e = i * 2; fi.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } }
  const ab = new InstancedBufferAttribute(new Float32Array(faeden.length * 4), 4), art = new InstancedBufferAttribute(new Float32Array(faeden.length * 3), 3); faeden.forEach((f, i) => art.setXYZ(i, (i * .618034) % 1, .55 + .45 * ((i * .7548777) % 1), f[5]));
  fg.setAttribute('position', new BufferAttribute(Float32Array.from(p0), 3)); fg.setAttribute('normal', new BufferAttribute(Float32Array.from(p0, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); fg.setAttribute('ab', ab); fg.setAttribute('art', art); fg.setIndex(fi); fg.instanceCount = faeden.length;
  /** Zerrissenes Wasser streut nach allen Seiten. Im Becken steht davon mehr im Bild, dort reicht das billigere Lichtmodell ohne Glanz. */
  const streuend = (color: string, roughness: number) => { const o = { color, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true } as const; return gross ? new MeshLambertMaterial(o) : new MeshStandardMaterial({ ...o, roughness, metalness: 0 }); };
  const fm = streuend(gross ? '#bcbab0' : '#76827f', .42);
  fm.customProgramCacheKey = () => 'welsfaden' + gross; fm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.nass = nass;
    sh.vertexShader = 'attribute vec4 ab; attribute vec3 art; varying vec4 vFaden; varying float vFall; varying float vUnten;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 zumAuge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz; vec2 seit = normalize(vec2(-zumAuge.z, zumAuge.x) + 1e-5); float weg = position.y * ab.w;
      vFall = sqrt(2. * weg / ${G.toFixed(2)}); vFaden = vec4(position.x, art); vUnten = position.y; float halb = (.008 + .026 * art.x * art.x) * mix(1., 1.6, position.y) * ${tropf} + art.z * mix(.8, 1.25, position.y);
      vec3 transformed = ab.xyz + vec3(seit.x * position.x * halb, -weg, seit.y * position.x * halb);`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - ab.xyz + vec3(0., 2., 0.));');
    sh.fragmentShader = 'uniform float uhr; uniform float nass; varying vec4 vFaden; varying float vFall; varying float vUnten;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // vFall ist die Fallzeit an dieser Stelle: Was hier ist, liess vor vFall Sekunden los. Gleiches Muster heisst gleicher Tropfen, er wird mit dem Fall schneller und länger.
      float los = uhr - vFall, reiss = smoothstep(.02, .42, vFall); if (vFaden.w <= .015) {
      float puls = wwRauschen(vec2(los * 1.1, vFaden.y * 71.)), tropf = wwRauschen(vec2(los * 26., vFaden.y * 97. + vFaden.x * 1.4)), quer = 1. - abs(vFaden.x + .5 * (wwRauschen(vec2(los * 7., vFaden.y * 41.)) - .5));
      // Breite Fäden sind ein Bündel dünner Strähnen, kein Band: In der Sonne standen sie sonst als weisse Stäbe da.
      float straehne = mix(1., smoothstep(.34, .62, wwRauschen(vec2(vFaden.x * 2.6 + vFaden.y * 53. + .8 * sin(los * 3.1), los * 2.3))), smoothstep(.2, .6, vFaden.y));
      float dichte = nass * (.45 + .9 * puls) * vFaden.z * straehne, schmal = smoothstep(.15, .75, quer * (.6 + .7 * dichte)); diffuseColor.a = clamp(schmal * smoothstep(reiss * .70, reiss * .70 + .2, tropf + .30 * dichte - .12) * dichte, 0., ${gross ? '.52' : '.36'});
${gross ? '\n      diffuseColor.rgb *= .62; diffuseColor.a *= 1. - smoothstep(.70, 1., vUnten);' : ''}
      } else {
        // Ein breiter Ablauf ist ein Vorhang aus vielen Strähnen: oben fast geschlossen, im Fall zieht er sich in die Länge und zerreisst.
        float saum = 1. - abs(vFaden.x); if (saum < .03) { discard; return; } float ort = vFaden.x * vFaden.w, buendel = wwRauschen(vec2(ort * 30. + vFaden.y * 71., los * 1.4)), faser = wwRauschen(vec2(ort * 105. + vFaden.y * 31. + .6 * sin(los * 5.), los * 9.));
        float loch = wwRauschen(vec2(ort * 62. + vFaden.y * 17., los * 21.)), dicht = buendel * .50 + faser * .50 + .10 * saum;
        // Fallendes Wasser ist durchsichtig: Nur wo es zerreisst, streut es hell. Unten geht es in Gischt über.
        // Beide Enden fransen aus, je Strähne an anderer Stelle: Oben löst es sich aus der Matte, unten geht es in der Gischt auf.
        float franse = wwRauschen(vec2(ort * 48. + vFaden.y * 23., 3.7)), enden = smoothstep(.10 * franse, .12 + .22 * franse, vFall) * (1. - smoothstep(.62 + .22 * franse, .80 + .20 * franse, vUnten));
        diffuseColor.a = smoothstep(.40 + .20 * reiss, .86 + .12 * reiss, dicht) * mix(1., smoothstep(.30, .72, loch), .35 + .65 * reiss) * smoothstep(0., .30, saum) * enden * min(1., nass * 1.5) * .72; diffuseColor.rgb *= .40 + .34 * faser * reiss; }
      if (diffuseColor.a < .02) { discard; return; }`);
  };
  const strom = new Mesh(fg, fm); strom.name = 'Wasserfaeden'; fg.boundingSphere = WELSKUGEL; strom.renderOrder = 4;
  // ---- Spritzer: Wo ein Faden aufkommt, springen Tropfen hoch und fallen zurück; je Faden `SP` Stück mit eigenem Takt
  const SP = 5, hg = new InstancedBufferGeometry(), fuss = new InstancedBufferAttribute(new Float32Array(faeden.length * SP * 4), 4), saat = new InstancedBufferAttribute(new Float32Array(faeden.length * SP * 3), 3); for (let i = 0; i < saat.count; i++) saat.setXYZ(i, (i * .618034 + .13) % 1, (i * .7548777 + .41) % 1, (i * .5698403 + .77) % 1);
  hg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); hg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); hg.setIndex([0, 1, 2, 1, 3, 2]); hg.setAttribute('fuss', fuss); hg.setAttribute('saat', saat); hg.instanceCount = saat.count;
  const hm = new MeshStandardMaterial({ color: '#c9d0cd', roughness: .35, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  hm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.nass = nass;
    sh.vertexShader = 'uniform float uhr; uniform float nass; attribute vec4 fuss; attribute vec3 saat; varying vec4 vTropf;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      // Rücksprung mit einem Fünftel bis Drittel des Aufpralltempos; die Flugdauer folgt daraus.
      float auf = sqrt(${(2 * G).toFixed(2)} * max(fuss.w, .01)) * mix(.18, .34, saat.y), dauer = 2. * auf / ${G.toFixed(2)}, zug = uhr / (dauer + .12) + saat.x, t = fract(zug) * (dauer + .12), w = 6.2832 * fract(saat.z + floor(zug) * .381966);
      vec3 tempo = vec3(cos(w) * auf * .55, auf - ${G.toFixed(2)} * t, sin(w) * auf * .55), mitte = fuss.xyz + vec3(tempo.x * t, auf * t - ${(G / 2).toFixed(3)} * t * t, tempo.z * t), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      float da = step(t, dauer) * step(.25, fuss.w) * smoothstep(.02, .35, nass), dick = mix(.007, .020, saat.z * saat.z) * da * ${tropf}; vTropf = vec4(position.xy, saat.x, t / dauer);
      vec3 transformed = mitte + normalize(cross(tempo, auge) + 1e-5) * position.x * dick + normalize(tempo + 1e-5) * position.y * dick * (1.1 + .5 * length(tempo));`);
    sh.fragmentShader = 'varying vec4 vTropf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      diffuseColor.a = smoothstep(.0, .4, 1. - dot(vTropf.xy, vTropf.xy) - .5 * wwRauschen(vTropf.xy * 3. + vTropf.z * 41.)) * (.75 - .35 * vTropf.w); if (diffuseColor.a < .02) { discard; return; }`);
  };
  const spritzer = new Mesh(hg, hm); spritzer.name = 'Spritzer'; hg.boundingSphere = WELSKUGEL; spritzer.receiveShadow = true; spritzer.renderOrder = 4;
  // ---- Schwall: Tropfen auf Wurfbahnen, längs zur Flugrichtung gestreckt
  const wg = new InstancedBufferGeometry(), start = new InstancedBufferAttribute(new Float32Array(fluten * 4), 4), wurf = new InstancedBufferAttribute(new Float32Array(fluten * 4), 4), flug = { value: 9 };
  wg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); wg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); wg.setIndex([0, 1, 2, 1, 3, 2]); wg.setAttribute('start', start); wg.setAttribute('wurf', wurf); wg.instanceCount = fluten;
  const wm = new MeshStandardMaterial({ color: '#c3cbc8', roughness: .3, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  wm.onBeforeCompile = sh => {
    sh.uniforms.flug = flug; sh.uniforms.spiegelhoehe = spiegelhoehe;
    sh.vertexShader = 'uniform float flug; uniform float spiegelhoehe; attribute vec4 start; attribute vec4 wurf; varying vec4 vTropf;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      vec3 mitte = start.xyz + wurf.xyz * flug - vec3(0., ${(G / 2).toFixed(3)} * flug * flug, 0.), tempo = wurf.xyz - vec3(0., ${G.toFixed(2)} * flug, 0.), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      float da = step(spiegelhoehe - .04, mitte.y) * smoothstep(2., 1.3, flug), dick = start.w * (1. + .5 * flug) * da * (start.w > .04 ? 1. : ${tropf}); vTropf = vec4(position.xy, wurf.w, step(.04, start.w)${zerrissen ? ` + step(${SCHLEIER}, start.w)` : ''});${zerrissen ? ' float luft = step(1.5, vTropf.w); dick *= 1. + luft * 1.5 * flug;' : ''}
      vec3 transformed = mitte + normalize(cross(tempo, auge) + 1e-5) * position.x * dick + normalize(tempo + 1e-5) * position.y * dick * ${zerrissen ? 'mix(1.1 + .42 * length(tempo), 1.25, luft)' : '(1.1 + .42 * length(tempo))'};`);
    sh.fragmentShader = 'uniform float flug; varying vec4 vTropf;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float rund = 1. - dot(vTropf.xy, vTropf.xy), zerfall = wwRauschen(vTropf.xy * 4.5 + vTropf.z * 53. + flug * 2.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .066, .040), step(1., vTropf.z) * .85);
      diffuseColor.a = smoothstep(.0, .35, rund - zerfall * (.35 + .5 * flug)) * .62;
      // Grosse Fetzen (D1319) sind kein Tropfen: Sie zerreissen im Flug in Fasern und Körner.
      if (vTropf.w > .5) { float fetzen = wwRauschen(vTropf.xy * vec2(5., 2.6) + vTropf.z * 91.), korn = wwRauschen(vTropf.xy * vec2(19., 9.) + vTropf.z * 37. + flug); diffuseColor.a = smoothstep(.0, .55, rund) * smoothstep(.50 + .16 * flug, .74 + .14 * flug, fetzen * .48 + korn * .56 + .12 * rund) * .72 * smoothstep(1.7, .7, flug); }
${zerrissen ? `      // Der Schleier ist fein zerstäubtes Wasser: weich, durchsichtig, in Schwaden, nach gut einer Sekunde verweht.
      if (vTropf.w > 1.5) { float schwade = wwRauschen(vTropf.xy * 1.9 + vTropf.z * 61. - flug * .7), fein = wwRauschen(vTropf.xy * 5.5 + vTropf.z * 23. + flug); diffuseColor.rgb = ${zerrissen ? 'vec3(.47, .475, .445)' : 'vec3(.56, .60, .60)'}; diffuseColor.a = rund * rund * smoothstep(.18, .80, schwade * .65 + fein * .35) * .34 * smoothstep(0., .12, flug) * smoothstep(1.7, .45, flug); }\n` : ''}      if (diffuseColor.a < .02) { discard; return; }`);
  };
  wm.customProgramCacheKey = () => 'welsschwall' + gross + zerrissen;
  const schwall = new Mesh(wg, wm); schwall.name = 'Schwall'; wg.boundingSphere = new Sphere(new Vector3(0, .6, -.5), 14); schwall.visible = false; schwall.receiveShadow = true; schwall.renderOrder = 5;
  // ---- Feld: ein geschlossener Ring um den Leib, links vom Schwanz zum Kopf, rechts zurück
  const K = N * 2, FR = F.length, feldwelle = new BufferAttribute(new Float32Array(K * FR * 3), 3), feldort = new BufferAttribute(new Float32Array(K * FR * 3), 3), feldkraft = new BufferAttribute(new Float32Array(K * FR), 1), feldoben = new BufferAttribute(new Float32Array(K * FR * 3), 3), fx: number[] = [];
  /** Höhe der Bugwelle längs des Leibs: vorn am höchsten. */
  const bugform = (j: number) => Math.exp(-((j < N ? N - 1 - j : j - N) / (N * .22)) * 1.1) + .16;
  for (let j = 0; j < K; j++) for (let q = 0; q < FR; q++) { const e = j * FR + q, w = ((j + 1) % K) * FR + q; feldoben.setXYZ(e, 0, 1, 0); feldwelle.setXYZ(e, F[q][0], bugform(j), 0); if (q < FR - 1) fx.push(e, w, e + 1, w, w + 1, e + 1); }
  const lg = new BufferGeometry(); lg.setAttribute('position', feldort); lg.setAttribute('normal', feldoben); lg.setAttribute('kraft', feldkraft); if (gross) lg.setAttribute('welle', feldwelle); lg.setIndex(fx); lg.boundingSphere = WELSKUGEL;
  const lm = new MeshStandardMaterial({ color: zerrissen ? '#bfcac8' : gross ? '#cbc8bc' : '#c4cbc4', roughness: .8, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  lm.customProgramCacheKey = () => 'welsfeld' + gross + zerrissen; lm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr; sh.uniforms.unruhe = unruhe;
    sh.vertexShader = 'attribute float kraft; varying float vKraft; varying vec2 vOrt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKraft = kraft; vOrt = position.xz;');
    // D1319: `welle` = Abstand von der Haut, Anteil des Bugs, Anteil des letzten Schlags. Die Normale im Netz zeigt vom Leib weg, daraus folgt die Neigung.
    // Vor dem Kopf staut sich die Strömung zu einem Kamm mit Mulde dahinter; ein Schlag schickt zwei Kämme hinaus, mit 2 m/s wie Wellen von gut zwei Metern Länge.
    if (gross) { sh.uniforms.flug = flug; sh.vertexShader = `uniform float uhr; uniform float unruhe; uniform float flug; attribute vec3 welle; varying float vHoch;
float feldhoehe(float d) { float r = d - 1.55 * flug, wieg = .82 + .18 * sin(uhr * 2.3 + position.x * 2.1);
  float bug = welle.y * wieg * (.125 * exp(-pow((d - .28) / .18, 2.)) - .040 * exp(-pow((d - .66) / .22, 2.)) + .020 * sin(d * 8.5 - uhr * 4.4) * smoothstep(.3, .7, d) * exp(-d * .9));
  float stoss = welle.z * exp(-flug * .8) * (.17 * exp(-pow(r / .22, 2.)) - .07 * exp(-pow((r + .42) / .26, 2.)) + .06 * exp(-pow((r + .85) / .24, 2.)));
  return (bug * min(unruhe, 1.7) + stoss) * smoothstep(2.3, 1.6, d); }
` + sh.vertexShader.replace('#include <beginnormal_vertex>', `float steigung = (feldhoehe(welle.x + .03) - feldhoehe(welle.x - .03)) / .06; vec3 objectNormal = normalize(vec3(-normal.x * steigung, 1., -normal.z * steigung));`).replace('vKraft = kraft;', 'vHoch = feldhoehe(welle.x); transformed.y += vHoch; vKraft = kraft;'); }
    sh.fragmentShader = `uniform float uhr; uniform float unruhe; varying float vKraft; varying vec2 vOrt; ${gross ? 'varying float vHoch;' : ''}\n` + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      ${gross ? 'float wand = smoothstep(.010, .050, abs(vHoch));' : ''} if (vKraft * unruhe < ${gross ? '.035 && wand < .02' : '.012'}) { discard; return; }
      // Schaum steht auf Wasser als Netz aus Blasenstegen: gefaltetes Rauschen, vom Strudel verzogen, nach hinten abgetrieben.
      vec2 f = vOrt * 1.5 + vec2(0., -uhr * .10); f += .75 * (vec2(wwRauschen(f * 1.2 + uhr * .13), wwRauschen(f * 1.2 + 17. - uhr * .11)) - .5);
      float steg = 1. - abs(2. * wwRauschen(f * 2.1) - 1.), netz = 1. - abs(2. * wwRauschen(f * 5.3 + 5.) - 1.), blase = wwRauschen(vOrt * 26. + vec2(uhr * .3, 0.));
${zerrissen ? `      // D1812: Schaum liegt in Fladen und Streifen, dazwischen steht Wasser; auch bei vollem Aufruhr schliesst er sich nicht zur Platte.
      float fladen = wwRauschen(vOrt * .85 + vec2(uhr * .06, -uhr * .09)) * .62 + wwRauschen(vOrt * vec2(2.4, 1.7) + 9.) * .38, perlen = wwRauschen(vOrt * 61. + uhr * .4);
      float k = clamp(vKraft * min(unruhe, 1.3) * mix(.22, 1., smoothstep(.30, .66, fladen)) + .7 * smoothstep(.055, .16, vHoch), 0., .95), s = steg * steg * .44 + netz * .28 + blase * .16 + perlen * .12;
      float dicht = smoothstep(.98 - .64 * k, 1.26 - .62 * k, s); diffuseColor.a = smoothstep(0., .45, dicht) * smoothstep(0., .15, k) * mix(.42, .88, dicht); diffuseColor.rgb *= mix(.42, 1.06, dicht) * (.72 + .40 * blase * perlen + .12 * netz);
` : `      float k = clamp(vKraft * unruhe${gross ? ' + 1.1 * smoothstep(.055, .16, vHoch)' : ''}, 0., 1.2), s = steg * steg * .50 + netz * .32 + blase * .18; diffuseColor.a = smoothstep(.98 - .80 * k, 1.20 - .74 * k, s) * smoothstep(0., .15, k) * .80;
      diffuseColor.rgb *= .74 + .36 * blase;
`}      ${gross ? '// Der gehobene Wasserkörper zwischen den Schaumstegen: trüb wie das Becken (`bandmaterial.ts`), glatt und spiegelnd.\n      float schaum = diffuseColor.a; diffuseColor.a = max(schaum, wand * .84); diffuseColor.rgb = mix(vec3(.150, .160, .122), diffuseColor.rgb, schaum / max(diffuseColor.a, .001));' : ''} if (diffuseColor.a < .01) { discard; return; }`);
    // D1847: Bei ruhendem Leib zeichnet allein der See das Spiegelbild.
    // Die hochgezogene, ebene zweite Fläche zwischen den Spanten blendet
    // erst beim Schlag ein. Sonst stehen ihre Dreieckskanten auf dem See.
    if (WEHRZIEL_AN && gross && zerrissen) sh.fragmentShader = sh.fragmentShader.replace(
      'float wand = smoothstep(.010, .050, abs(vHoch));',
      'float wand = smoothstep(.010,.050,abs(vHoch))*smoothstep(.35,.85,unruhe);');
    // Die Blasen stehen wenige Zentimeter hoch: Ihr Relief fängt das Licht, sonst liegt der Schaum wie Papier auf dem Wasser.
    if (zerrissen) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float berg = schaum * .030 + s * schaum * .035; vec3 bergX = dFdx(-vViewPosition), bergY = dFdy(-vViewPosition), bergA = cross(bergY, normal), bergB = cross(normal, bergX); float bergDet = dot(bergX, bergA);
  normal = normalize(abs(bergDet) * normal - sign(bergDet) * (dFdx(berg) * bergA + dFdy(berg) * bergB));`);
    if (gross) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.14, roughnessFactor, smoothstep(.1, .5, schaum));').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    iblIrradiance = vec3(0.); radiance *= ${VERDECKT.toFixed(2)};
  #endif`);
  };
  const feld = new Mesh(lg, lm); feld.name = 'Schaumfeld'; feld.receiveShadow = true; feld.renderOrder = 2;
  // ---- Gischt: Ballen aus Tropfen, dem Blick zugewandt
  const A = giss.anzahl, gg = new InstancedBufferGeometry(), gfuss = new InstancedBufferAttribute(new Float32Array(A * 4), 4), raus = new InstancedBufferAttribute(new Float32Array(A * 2), 2), gsaat = new InstancedBufferAttribute(new Float32Array(A * 3), 3);
  for (let i = 0; i < A; i++) gsaat.setXYZ(i, (i * .618034 + .21) % 1, (i * .7548777 + .37) % 1, (i * .5698403 + .11) % 1);
  gg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); gg.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); gg.setIndex([0, 1, 2, 1, 3, 2]);
  gg.setAttribute('fuss', gfuss); gg.setAttribute('raus', raus); gg.setAttribute('saat', gsaat); gg.instanceCount = A; gg.boundingSphere = WELSKUGEL;
  const gm = streuend(zerrissen ? '#c9d2d1' : gross ? '#d5d1c6' : '#cfd6d3', .6);
  gm.customProgramCacheKey = () => 'welsgischt' + gross + zerrissen; gm.onBeforeCompile = sh => {
    sh.uniforms.uhr = uhr;
    sh.vertexShader = 'uniform float uhr; attribute vec4 fuss; attribute vec2 raus; attribute vec3 saat; varying vec4 vBall; varying float vUeber;\n' + RAUSCHEN + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      // Acht Stellen wallen unabhängig auf; ein Ballen fliegt nur, wenn seine Stelle beim Start gerade wallt.
      float v0 = mix(${giss.tempo[0].toFixed(2)}, ${giss.tempo[1].toFixed(2)}, fract(saat.y * 7.)${zerrissen ? ' * fract(saat.y * 7.)' : ''}) * sqrt(clamp(fuss.w, 0., 1.8)), dauer = 2. * v0 / ${G.toFixed(2)} + .10, takt = .72 + .3 * saat.z, zug = uhr / takt + saat.x, t = fract(zug) * takt;
      float wallt = smoothstep(.42, .62, wwRauschen(vec2(floor(zug) * takt * .55, floor(saat.x * ${stellen}.) * 7.3))), lebt = clamp(t / dauer, 0., 1.), da = step(t, dauer) * wallt * step(.05, fuss.w);
      ${zerrissen ? 'vec2 quer2 = vec2(-raus.y, raus.x) * (fract(saat.x * 91.7) - .5) * v0 * .7;' : 'const vec2 quer2 = vec2(0.);'} vec3 wurf = vec3(raus.x * v0 * .5 + quer2.x, v0, raus.y * v0 * .5 + quer2.y), mitte = fuss.xyz + wurf * t - vec3(0., ${(G / 2).toFixed(3)} * t * t, 0.), auge = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - mitte;
      // Der Ballen liegt längs zu seiner Wurfrichtung: unten geschlossen, oben reisst er auf.
      vec3 laengs = normalize(wurf * vec3(.7, 1., .7)), seit = normalize(cross(laengs, auge) + 1e-5);
      float dick = mix(.07, .24, sqrt(lebt)) * ${zerrissen ? '(.40 + 1.75 * saat.z * saat.z * saat.z)' : '(.65 + .7 * saat.z)'} * da * ${gross ? '1.25' : '1.'}; vBall = vec4(position.xy, lebt, saat.x * 37. + floor(zug));
      vec3 transformed = mitte + seit * position.x * dick + laengs * position.y * dick * ${zerrissen ? 'mix(1.8, 1.15, lebt)' : 'mix(2.3, 1.2, lebt)'}; vUeber = transformed.y - fuss.y;`);
    sh.fragmentShader = 'varying vec4 vBall; varying float vUeber;\n' + RAUSCHEN + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      // Kein Dunst: Das Wasser zerfällt im Flug in Fetzen und Tropfen, aussen zuerst.
      float kern = 1. - dot(vBall.xy, vBall.xy)${gross ? ', weich = smoothstep(.02, .20, vUeber)' : ''}; if (kern < .04 ${gross ? '|| weich < .05' : ''}) { discard; return; }
      float fetzen = wwRauschen(vBall.xy * vec2(4.2, 2.4) + vBall.w * 5.), korn = wwRauschen(vBall.xy * vec2(15., 11.) + vBall.w * 11.);
      ${zerrissen ? 'korn = .55 * korn + .45 * wwRauschen(vBall.xy * vec2(33., 27.) + vBall.w * 19.);' : ''} diffuseColor.a = smoothstep(.0, .5, kern) * (${zerrissen ? '.05' : '.16'} * fetzen + smoothstep(.46 + .30 * vBall.z, .74 + .26 * vBall.z, fetzen * .50 + korn * .55 + .22 * kern) * .66) * (1. - .45 * vBall.z)${gross ? ' * weich' : ''}; if (diffuseColor.a < .02) { discard; return; }`);
  };
  const gischt = new Mesh(gg, gm); gischt.name = 'Gischt'; gischt.receiveShadow = true; gischt.renderOrder = 4;
  const rand = new Float32Array(K * 5), vorher = new Vector3(), querVor = new Vector3(), breite2 = faeden.flatMap((f, i) => (f[5] > .015 ? [i] : [])); let regung = 0, kennt = false, dtVor = 0;
  const zurueck = new Matrix4(), M = new Matrix4(), v = new Vector3(), m = new Vector3(), quer = new Vector3(), hoch = new Vector3(), mitte = new Float32Array(N * 2), breite = new Float32Array(N), kopf = new Float32Array(N), ueber = new Float32Array(N);
  /** Haltung am Spant: gewichtete Gelenke der letzten Zeichnung, zurück in den Raum des Tiers. */
  const haltung = (l: readonly (readonly [number, number])[]) => { M.elements.fill(0); const B = haut.skeleton.boneMatrices!; for (const [j, w] of l) for (let x = 0; x < 16; x++) M.elements[x] += B[j * 16 + x] * w; return M.premultiply(zurueck); };
  return {
    saum, strom, spritzer, schwall, feld, gischt,
    /** Ein Schlag trifft Wasser oder Ufer. */
    wirf(quellen: Wurf[]) {
      let i = 0; const zufall = (k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      quellen.forEach((q, nr) => { const bis = nr === quellen.length - 1 ? fluten : Math.min(fluten, i + Math.round(q.anteil * fluten)); for (; i < bis; i++) { const w = q.richtung + (zufall(1) * 2 - 1) * q.faecher, hoch = .35 + .75 * zufall(2) ** 1.4, v = q.tempo[0] + (q.tempo[1] - q.tempo[0]) * zufall(3), z = .35 * zufall(4), q2 = (zufall(8) - .5) * (zerrissen ? 3.4 : 1.1), art = zufall(9), bremse = zerrissen && art > .90 ? .5 : 1;
        start.setXYZW(i, q.ort[0] - Math.sin(w) * z + Math.cos(q.richtung) * q2, q.ort[1], q.ort[2] - Math.cos(w) * z - Math.sin(q.richtung) * q2, bremse < 1 ? .34 + .42 * zufall(5) : gross && art < .24 ? .05 + .08 * zufall(5) : .006 + .026 * zufall(5) ** 3); wurf.setXYZW(i, -Math.sin(w) * Math.cos(hoch) * v * bremse, Math.sin(hoch) * v * (bremse < 1 ? .72 : 1), -Math.cos(w) * Math.cos(hoch) * v * bremse, zufall(6) + (zufall(7) < q.schlamm ? 1 : 0)); } });
      start.needsUpdate = wurf.needsUpdate = true; flug.value = 0;
      // D1319: Die Welle geht dort durch das Feld, wo der Schlag eintaucht.
      if (gross) { for (let j = 0; j < K; j++) { let w = 0; for (const q of quellen) w += Math.exp(-((rand[j * 5] - q.ort[0]) ** 2 + (rand[j * 5 + 1] - q.ort[2]) ** 2) / 4.5) * (q.anteil < 1 ? .8 : 1); for (let r = 0; r < FR; r++) feldwelle.setZ(j * FR + r, Math.min(1.2, w)); } feldwelle.needsUpdate = true; }
    },
    /** `traeger` ist die Gruppe, in der beide Netze hängen; `stand` der Wasserstand darin bei z = −4 und z = 3; `lauf` 0…1 das Wasser in den Bögen. */
    schritt(dt: number, traeger: Object3D, stand: number[], triefen: number, unruh: number) {
      if (!haut.skeleton.boneMatrices) return; if (gross) unruh += regung; const pegel = (z: number) => stand[0] + (stand[1] - stand[0]) * (z + 4) / 7; dt *= traege; uhr.value = FILMUHR.value = (uhr.value + dt) % 3600; nass.value = triefen; unruhe.value = unruh; flug.value += dt; schwall.visible = flug.value < 2; spiegelhoehe.value = stand[0]; zurueck.copy(traeger.matrixWorld).invert();
      for (let i = 0; i < N; i++) {
        const s = spanten[i], H = haltung(gewicht[i]); m.set(0, s[1], s[0]).applyMatrix4(H); quer.set(1, 0, 0).transformDirection(H); hoch.set(0, 1, 0).transformDirection(H); mitte[i * 2] = m.x; mitte[i * 2 + 1] = m.z;
        if (gross && i === 3 && Number.isFinite(m.x)) { /* Die Knochen stehen noch wie im vorigen Bild, also zählt auch dessen Zeit; sonst macht ein einzelner Ruckler Gischt um den ruhigen Leib. */ if (kennt && dt > 1e-4) { const v = (Math.hypot(m.x - vorher.x, m.y - vorher.y, m.z - vorher.z) + .5 * querVor.distanceTo(quer)) / Math.max(dt, dtVor); regung = Math.max(regung * Math.exp(-dt * 1.1), Math.min(1, Math.max(0, v - .06) * 1.3)); } vorher.copy(m); querVor.copy(quer); kennt = true; dtVor = dt; }
        const spiegel = pegel(m.z), dy = (spiegel - m.y) / Math.max(.3, hoch.y), b = breite[i] = spantbreite(s, dy); kopf[i] = m.y + hoch.y * s[3]; ueber[i] = Math.max(0, m.y - hoch.y * s[4] - spiegel - .5, (spiegel - kopf[i] - .15) * 2);
        const stark = Math.min(1, b / .12) * (1 - .55 * Math.min(1, Math.max(0, (i / (N - 1) - .12) * 1.6)));
        // Die Strömung staut sich am Kopf: Dort liegt der Schaum breiter als an der Flanke.
        const bug = 1 + 1.1 * Math.exp(-i / (N * .16));
        for (let d = 0; d < 2; d++) { const f = d ? 1 : -1; RINGE.forEach(([w, k], r) => { const e = (d * N + i) * R + r, aus = f * (b + w * (r > 1 ? bug : 1) * (b > 0 ? 1 : 0)); ort.setXYZ(e, m.x + quer.x * aus + hoch.x * dy, spiegel + .012 + (r === 1 ? .02 * unruh * stark : 0), m.z + quer.z * aus + hoch.z * dy); kraft.setX(e, k * stark); }); }
      }
      ort.needsUpdate = kraft.needsUpdate = true;
      // Umriss des Felds: Achse und halbe Breite je Spant. Wo er sich aus dem Wasser hebt, schäumt es unter ihm weiter; über einem abgetauchten Rücken legt es sich.
      for (let j = 0; j < K; j++) {
        const links = j < N, i = links ? N - 1 - j : j - N, s = spanten[i], x = mitte[i * 2], z = mitte[i * 2 + 1], w = Math.max(breite[i], s[2] * (daten.umriss ?? .4)), unter = Math.max(0, pegel(z) - kopf[i]);
        rand[j * 5] = x + (links ? -w : w); rand[j * 5 + 1] = z; rand[j * 5 + 2] = x; rand[j * 5 + 3] = z; // D1789: Hebt sich der Leib mehr als einen halben Meter frei, fällt der Schaum unter ihm zusammen.
        rand[j * 5 + 4] = Math.exp(-unter * 5 - ueber[i] * 1.3) * (1 - .55 * Math.min(1, Math.max(0, (i / (N - 1) - .45) * 2.5)));
      }
      const nach = (i: number, vor: number, quer: number) => { const a = ((i + vor + K) % K) * 5; return rand[a + quer]; };
      for (let j = 0; j < K; j++) {
        // Tangente über fünf Stellen: Sonst überschlagen sich die äusseren Ringe an jeder kleinen Einbuchtung.
        const t0 = nach(j, 2, 0) + nach(j, 1, 0) - nach(j, -1, 0) - nach(j, -2, 0), t1 = nach(j, 2, 1) + nach(j, 1, 1) - nach(j, -1, 1) - nach(j, -2, 1), l = Math.hypot(t0, t1) || 1, nx = t1 / l, nz = -t0 / l, x = rand[j * 5], z = rand[j * 5 + 1], stark = rand[j * 5 + 4], y = pegel(z) + .008;
        for (let q = 0; q < FR; q++) { const e = j * FR + q, [aus, k] = F[q]; if (q) feldort.setXYZ(e, x + nx * aus, y, z + nz * aus); else feldort.setXYZ(e, rand[j * 5 + 2], y, rand[j * 5 + 3]); feldkraft.setX(e, k * stark); if (gross) { feldoben.setXYZ(e, nx, 0, nz); feldwelle.setY(e, bugform(j) * Math.exp(-ueber[j < N ? N - 1 - j : j - N] * 2.2)); } }
      }
      feldort.needsUpdate = feldkraft.needsUpdate = true; if (gross) feldoben.needsUpdate = feldwelle.needsUpdate = true;
      for (let i = 0; i < A; i++) {
        // Wo ein breiter Ablauf aufschlägt, steht immer Gischt.
        if (gross && i < GISCHT_GROSS.fuss && breite2.length) { const f = breite2[i % breite2.length], e = f * SP, w = gsaat.getX(i) * 6.283, r = faeden[f][5] * gsaat.getZ(i); gfuss.setXYZW(i, fuss.getX(e) + Math.cos(w) * r, fuss.getY(e) - .03, fuss.getZ(e) + Math.sin(w) * r, fuss.getW(e) > .3 ? Math.min(.8, nass.value * 1.1) : 0); raus.setXY(i, Math.cos(w) * .5, Math.sin(w) * .5); continue; }
        // Vorn und unter den Armen dichter als am Schwanz.
        const stelle = Math.floor(gsaat.getX(i) * stellen), u = gross && i % 3 ? .5 + (((stelle * .618034 + .3) % 1) - .5) * .42 + (gsaat.getY(i) - .5) * .06 : .13 + .74 * ((stelle * .618034 + .3) % 1) + (gsaat.getY(i) - .5) * .07, j = Math.min(K - 1, Math.floor(u * K)), e = j * FR + 1, a = j * FR + 2, dx = feldort.getX(a) - feldort.getX(e), dz = feldort.getZ(a) - feldort.getZ(e), l = Math.hypot(dx, dz) || 1, ab2 = gsaat.getZ(i) * (zerrissen ? .62 : .22);
        gfuss.setXYZW(i, feldort.getX(e) + dx / l * ab2, feldort.getY(e) - .04, feldort.getZ(e) + dz / l * ab2, Math.min(gross ? 1.8 : 1, Math.max(0, unruh - .5) * 1.7) * rand[j * 5 + 4]); raus.setXY(i, dx / l, dz / l);
      }
      gfuss.needsUpdate = raus.needsUpdate = true; gischt.visible = unruh > .52;
      const B = haut.skeleton.boneMatrices; faeden.forEach(([n, x, y, z, lang, breit], i) => { M.fromArray(B, nr(n) * 16).premultiply(zurueck); v.set(x, y, z).applyMatrix4(M);
        // Landet auf dem Rücken, sonst auf dem Wasser.
        let grund = pegel(v.z); for (let j = 0; j < N - 1; j++) if ((v.z - mitte[j * 2 + 1]) * (v.z - mitte[j * 2 + 3]) <= 0) { const q = Math.abs(v.x - mitte[j * 2]) / spanten[j][2]; if (q < 1) grund = Math.max(grund, kopf[j] - spanten[j][3] * (1 - Math.sqrt(1 - q * q))); break; }
        const fall = Math.max(0, Math.min(lang, v.y - grund)), trifft = v.y - fall < grund + .02 ? fall : 0; ab.setXYZW(i, v.x, v.y, v.z, fall); for (let k = 0; k < SP; k++) fuss.setXYZW(i * SP + k, v.x + breit * Math.cos(k * 2.4) * k / SP, v.y - fall + .01, v.z + breit * Math.sin(k * 2.4) * k / SP, trifft); }); ab.needsUpdate = fuss.needsUpdate = true;
      strom.visible = spritzer.visible = triefen > .02;
    },
    loese() { sg.dispose(); sm.dispose(); fg.dispose(); fm.dispose(); wg.dispose(); wm.dispose(); hg.dispose(); hm.dispose(); lg.dispose(); lm.dispose(); gg.dispose(); gm.dispose(); },
  };
}
