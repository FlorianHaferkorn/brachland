/**
 * BRACHLAND — Himmel als Verlauf statt als Farbfläche
 *
 * Bisher war `scene.background` eine einzige Farbe. Das kostet nichts und sieht auch
 * nach nichts aus: Der Horizont endet in derselben Fläche, in der er beginnt, und
 * die Sonne — die stärkste Lichtquelle der Szene — ist im Bild nirgends zu sehen.
 *
 * Ein Verlaufshimmel ist die billigste Atmosphäre, die es gibt. Er kostet **eine**
 * Kugel, ein Material ohne Textur und keinen einzigen Byte Download. Vier Dinge
 * macht er, die eine Volltonfarbe nicht kann:
 *
 * 1. **Zenit zu Horizont.** Oben dunkler, unten heller — das ist der Grund, warum
 *    ein Himmel als Raum gelesen wird und nicht als Wand.
 * 2. **Dunst am Horizont** in der Nebelfarbe. Damit verschwindet die Kante zwischen
 *    fernem Gelände und Himmel; das Tal wird tief, statt vor einer Tapete zu stehen.
 * 3. **Die Sonne steht im Bild.** Eine Scheibe plus weiter Hof. Bei Dämmerung ist
 *    genau dieser Hof die Lichtstimmung.
 * 4. **Gegenlicht am Gegenhorizont** — der schwache Aufheller gegenüber der Sonne,
 *    den jeder Sonnenuntergang hat.
 *
 * Gezeichnet wird von innen (`BackSide`) und ohne Tiefenschreiben, damit die Kugel
 * alles andere durchlässt. Sie hängt an der Kamera, hat also keine Ausdehnung im
 * Spielraum und keine Wechselwirkung mit Nebel oder Schatten.
 */
import { WINDZEIT, WOLKENZUG } from './windfeld.js';
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { HAUFENWOLKEN_AN, HOF_ZIELTREUE_AN, MITTAGSHIMMEL_AN, WEHRZIEL_AN } from './echt.js';
import { WEHRSONNE, WEHRSTIMMUNG } from './wehrstimmung.js';
import { WEHRLICHT } from './wehrlicht.js';
import { HOEHENINTERVALLE } from './mittagshimmel.js';
import { phaseRayleigh, phaseMie } from './atmosphaere.js';
import { MILBINGER_TAGESLICHT, MILBINGER_WOLKENLICHT } from './milbingerlicht.js';
import { bauePhysikHimmel } from './physikhimmel.js';
import { KLARLUFT, STIMMUNG, type Atmosphaere, type Stimmung } from './stimmung.js';
import { WOLKEN_VORGABE } from './tageslicht.js';

/**
 * D368: `?himmel=physik` ersetzt den Verlaufshimmel durch den physikalischen (`physikhimmel.ts`) und
 * koppelt Nebel, Fernland, Sonne und Fülllicht an ihn (`atmosphaere.ts` `koppleStimmung`).
 * Vorgabe aus.
 */
export const HIMMEL_PHYSIK_AN = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('himmel') === 'physik';

export interface HimmelWerte {
  mittagslicht?: Stimmung['mittagslicht'];
  kalender?: Stimmung['kalender'];
  zenit: string;
  horizont: string;
  /** Dunstfarbe direkt über dem Horizont — sollte der Nebelfarbe entsprechen. */
  dunst: string;
  sonne: string;
  /** Richtung zur Sonne (wird normiert). */
  sonnenstand: readonly [number, number, number];
  /** Verlaufskuppel: 1 − cos Außenradius, beim Kalenderlicht die Helligkeit bei festem Winkel. */
  scheibe: number;
  /** Reichweite des Hofs. Kleiner Wert = weiter Hof. */
  hof: number;
  /** D203: Wolkenbedeckung 0…1; ohne Angabe `WOLKEN_VORGABE`. */
  wolken?: number;
  /** D1070: 0 = gemalter Verlauf, 1 = Verlauf klarer Luft (`KLARVERLAUF`). */
  klarverlauf?: number;
  /** D368: Luft der Stimmung; nur mit `?himmel=physik` gelesen. */
  atmosphaere?: Atmosphaere;
}

export { WOLKEN_VORGABE };

/**
 * D1070: Abfall vom Horizont zum Zenit je Farbkanal, `exp(-k · sin Höhe)`. Klare Luft streut Blau stärker, deshalb verliert der Himmel
 * nach oben zuerst Rot. Angepasst an `rechneHimmel` mit `KLARLUFT` abseits der Sonne; `tests/klarluft.test.ts` prüft das nach.
 */
export const KLARVERLAUF = [6, 4, 2.25] as const;

const VERTEX = /* glsl */ `
varying vec3 vRichtung;
void main() {
  vRichtung = normalize(position);
  // w = z erzwingen: Die Kugel liegt damit immer auf der fernen Ebene und
  // ueberzeichnet nichts, egal wie gross sie ist.
  // Nur die Blickdrehung verwenden: Eine Kamera kann sich nach dem letzten
  // Positionsupdate des Himmels noch bewegen. Ohne Translation bleibt sie
  // unabhaengig von der Reihenfolge der Frame-Callbacks im Kugelmittelpunkt.
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

// D1562: Wie streulicht() in mittagshimmel.ts. Der Kosinus bleibt vorzeichenbehaftet.
// Anders als der gemalte Hof enthält die Mie-Phase auch Rückstreuung.
const VEKTORZAHL = 3 * (HOEHENINTERVALLE + 1);
const mittagsverlauf = () => /* glsl */ `
uniform float uMittag;
uniform vec3 uStreuung[${VEKTORZAHL}];
vec3 mittagshimmel(float h, float c) {
  float x = sqrt(h) * ${HOEHENINTERVALLE}.0;
  int i = min(int(x), ${HOEHENINTERVALLE - 1});
  float f = x - float(i);
  int j = i * 3;
  vec3 luft = mix(uStreuung[j], uStreuung[j+3], f);
  vec3 dunstlicht = mix(uStreuung[j+1], uStreuung[j+4], f);
  vec3 mehrfach = mix(uStreuung[j+2], uStreuung[j+5], f);
  float g = ${KLARLUFT.g.toFixed(8)};
  float mie = ${(phaseMie(0, KLARLUFT.g) * (1 + KLARLUFT.g ** 2) ** 1.5).toFixed(10)} / pow(1.0 + g*g - 2.0*g*c, 1.5);
  return mehrfach + (1.0 + c*c) * (${phaseRayleigh(0).toFixed(10)} * luft + mie * dunstlicht);
}
`;

/**
 * D1788: Regenwolken über dem Wehr. Eine geschlossene Decke ist nicht glatt: dunkle Bäuche, hellere dünne Stellen. Der ganze Himmel ist dabei abgedunkelt
 * (`WEHRLICHT`), und bei niedriger Sonne steht unter dem Wolkenrand ein warmer Spalt in ihrer wahren Richtung (`WEHRSONNE`).
 */
const WEHRHIMMEL = /* glsl */ `
  if (wehrStimmung[0] > 0.0 && h > -.01) {
    vec2 w = r.xz / (max(h, 0.0) + .17) * vec2(.62, .92) + vec2(uZeit * .004, uZeit * .0016);
    float n = himmelFbm(w) * .68 + himmelFbm(w * 2.9 + 4.0) * .32;
    farbe = mix(farbe, farbe * mix(vec3(.46, .49, .54), vec3(1.42, 1.40, 1.36), smoothstep(.28, .66, n)), wehrStimmung[0] * smoothstep(0.0, .10, h));
  }
  if (wehrStimmung[0] > 0.0) {
    farbe *= mix(1.0, ${WEHRLICHT.himmel.toFixed(3)}, wehrStimmung[0]);
    // Der Spalt: rund 30 Grad breit zur Sonne hin, 2 bis 7 Grad über dem Horizont, ausgefranst. Er bleibt beim Abdunkeln aussen vor.
    float riss = himmelFbm(vec2(atan(r.x, -r.z) * 7.0, h * 34.0) + 2.0);
    float zur = smoothstep(.9397, .9848, dot(normalize(r.xz + 1e-5), wehrSonne.xy) + .03 * (riss - .5));
    float streif = smoothstep(.022, .048, h + .02 * (riss - .5)) * (1.0 - smoothstep(.095, .135, h + .06 * (riss - .5)));
    farbe = mix(farbe, vec3(.62, .40, .27), wehrStimmung[0] * wehrSonne.z * zur * streif * (.45 + .55 * smoothstep(.30, .60, riss)));
  }`;
const verlauf = (kalender: boolean) => /* glsl */ `
uniform vec3 zenit;
uniform vec3 horizont;
uniform vec3 dunst;
uniform vec3 sonnenfarbe;
uniform vec3 sonnenrichtung;
${kalender ? 'uniform vec3 uSaum, uAbendrot;' : ''}
uniform float scheibe;
uniform float hof;
uniform float wolken;
uniform float klarverlauf;
uniform float uZeit;${WEHRZIEL_AN ? '\nuniform float wehrStimmung[1];\nuniform vec3 wehrSonne;' : ''}${MITTAGSHIMMEL_AN ? mittagsverlauf() : ''}
${HOF_ZIELTREUE_AN ? 'uniform sampler2D uHofWolken;\nuniform float uHofWolkenAnteil;' : ''}
varying vec3 vRichtung;

// D203: Wertrauschen und FBM für die Wolken — dieselbe Machart wie das Bodenrauschen, null Bytes.
float himmelHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float himmelRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(himmelHash(i), himmelHash(i + vec2(1.0, 0.0)), f.x),
             mix(himmelHash(i + vec2(0.0, 1.0)), himmelHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float himmelFbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { s += a * himmelRauschen(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}

void main() {
  vec3 r = normalize(vRichtung);
  float h = r.y;

  // Grundverlauf. Die Wurzel drueckt den Uebergang nach unten, sonst sitzt die
  // Mitte des Verlaufs auf 45 Grad und der Himmel wirkt oben flach.
  float t = clamp(h, 0.0, 1.0);
  vec3 farbe = mix(horizont, zenit, sqrt(t));

  // Dunstband: nur die untersten Grad ueber dem Horizont, dafuer kraeftig.
  float band = exp(-max(h, 0.0) * 14.0);
  farbe = mix(farbe, dunst, band * 0.85);
  // D1070: In klarer Luft wird der Himmel schon wenige Grad über dem Horizont blau.
  farbe = mix(farbe, mix(zenit, horizont, exp(-vec3(${KLARVERLAUF.map(k => k.toFixed(2)).join(', ')}) * t)), klarverlauf);

  // Unterhalb des Horizonts bleibt alles Dunst — dort steht ohnehin Gelaende.
  farbe = mix(farbe, dunst, clamp(-h * 6.0, 0.0, 1.0));

  vec3 s = normalize(sonnenrichtung);
  float d = max(dot(r, s), 0.0);${MITTAGSHIMMEL_AN ? /* glsl */ `
  if (uMittag > 0.0) {
    vec3 klar = mix(mittagshimmel(t, dot(r, s)), dunst, clamp(-h * 6.0, 0.0, 1.0));
    farbe = mix(farbe, klar, uMittag);
  }` : ''}

  // D203: Wolken. Kuppelprojektion — zum Horizont hin dichter gepackt, wie eine Wolkendecke in der
  // Perspektive. Unten laufen sie in den Dunst aus, sonst stünde eine Kante über dem Gelände.
  // Beleuchtet von der Sonne: Grundton aus dem Horizont, zur Sonne hin wärmer und heller, am Rand
  // ein heller Saum im Gegenlicht.
  float bedeckt = 0.0;
  if (h > 0.0 && wolken > 0.0) {
    vec2 uv = r.xz / (h + 0.12) * 0.75 ${WOLKENZUG};
    float n = himmelFbm(uv) + 0.25 * himmelFbm(uv * 3.1 + 7.0) - 0.125;
    float dichte = smoothstep(1.0 - wolken, 1.0 - wolken + 0.32, n);
    bedeckt = dichte * smoothstep(0.015, 0.16, h);
    float licht = 0.5 + 0.5 * pow(d, 2.0);
    ${kalender ? 'vec3 wolkenlicht = mix(horizont, sonnenfarbe, scheibe);' : ''}
    vec3 wolkenFarbe = mix(horizont * 0.82, mix(horizont, ${kalender ? 'wolkenlicht' : 'sonnenfarbe'}, 0.4) * 1.2, licht);
    wolkenFarbe += ${kalender ? 'wolkenlicht' : 'sonnenfarbe'} * dichte * (1.0 - dichte) * 4.0 * pow(d, 5.0) * 0.45;
    ${HOF_ZIELTREUE_AN ? /* glsl */ `
    // Dünne, warm erhellte Wolkenlücken zwischen dunkleren Schichtwolken.
    float aufbruch = pow(max(0.0,dot(r,vec3(.13,.40,.904))),9.0);
    float durchlass = 1.0 - smoothstep(.31,.72,n);
    vec3 wolkenSchatten = mix(zenit * .83,horizont * .74,smoothstep(.14,.53,h));
    vec3 warmesLicht = mix(horizont,${kalender ? 'wolkenlicht' : 'sonnenfarbe'},.44) * (.60 + .48 * aufbruch);
    vec3 schicht = mix(wolkenSchatten,warmesLicht,durchlass * (.34 + .66 * aufbruch));
    farbe = mix(farbe,schicht,smoothstep(.025,.24,h)*.92);
    // Blickrichtungsfeste Wolkenkarte. Am Horizont bleibt der Nebel farbgleich.
    vec2 wolkenUv = vec2(fract(atan(r.x,r.z)*.15915494 + .24), asin(clamp(h,-1.0,1.0))*.31830989 + .50);
    vec3 wolkenKarte = texture2D(uHofWolken,wolkenUv).rgb;
    float naht = smoothstep(0.0,.045,min(wolkenUv.x,1.0-wolkenUv.x));
    farbe = mix(farbe,wolkenKarte * vec3(.84,.70,.56),uHofWolkenAnteil * smoothstep(.025,.17,h) * naht);
    ` : HAUFENWOLKEN_AN ? /* glsl */ `
    // D755: Zur Sonne hin dünner heißt beschienen, zur Sonne hin dicker heißt Eigenschatten.
    float nSonne = himmelFbm(uv + normalize(s.xz + 1e-4) * .17) + 0.25 * himmelFbm(uv * 3.1 + 7.0) - 0.125;
    float dick = smoothstep(1.0 - wolken, 1.0 - wolken + 0.42, n);
    float beschienen = clamp(.42 + (n - nSonne) * 3.4, 0.0, 1.0) * (1.0 - .45 * dick);
    vec3 bauch = mix(horizont, zenit, .45) * .78, kuppe = mix(horizont, ${kalender ? 'wolkenlicht' : 'sonnenfarbe'}, .45) * 1.25;
    bedeckt = smoothstep(1.0 - wolken, 1.0 - wolken + 0.17, n) * smoothstep(0.03, 0.2, h);
    farbe = mix(farbe, mix(bauch, kuppe, beschienen), bedeckt * .94);` : 'farbe = mix(farbe, wolkenFarbe, bedeckt * 0.9);'}
  }

  ${kalender ? /* glsl */ `
  // Richtung zur Sonne am Horizont, auch wenn die Scheibe schon der Mond ist.
  float blick = max(0.0, dot(r.xz, uSaum.xy));
  float hoehe = clamp(h / ${Math.sin(PHYSIK.licht.saum * Math.PI / 180).toFixed(8)}, 0.0, 1.0);
  float streifen = 4.0 * hoehe * (1.0 - hoehe);
  farbe = mix(farbe, uAbendrot, uSaum.z * blick * blick * streifen * (1.0 - bedeckt));
  ` : ''}
  // Hof: weiter, weicher Abfall. Das ist der Teil, der die Stimmung macht. Durch Wolken gedämpft,
  // nicht ausgelöscht — der Hof ist Streulicht und leuchtet die Wolken mit aus.
  farbe += sonnenfarbe * pow(d, hof)${kalender ? ' * scheibe' : ''} * 0.55 * (1.0 - bedeckt * 0.5)${MITTAGSHIMMEL_AN ? ' * (1.0 - uMittag)' : ''};
  // Scheibe: harte Kante mit schmalem Saum, hinter Wolken verdeckt.
  farbe += sonnenfarbe * ${kalender ? 'scheibe * smoothstep(0.999986, 0.999990, dot(r, s))' : 'smoothstep(1.0 - scheibe, 1.0 - scheibe * 0.35, d)'} * 1.4 * (1.0 - bedeckt * 0.9);
  // Gegenlicht: schwacher Aufheller gegenueber der Sonne, knapp ueber dem Horizont.
  float gegen = max(dot(r, -s), 0.0);
  farbe += sonnenfarbe * pow(gegen, 8.0)${kalender ? ' * scheibe' : ''} * exp(-max(h, 0.0) * 6.0) * 0.10${MITTAGSHIMMEL_AN ? ' * (1.0 - uMittag)' : ''};

${WEHRZIEL_AN ? WEHRHIMMEL : ''}
  gl_FragColor = vec4(farbe, 1.0);

  // Diese beiden Zeilen sind der Grund, warum der obige Kommentar überhaupt
  // stimmt. Ein roher ShaderMaterial schreibt direkt in den Bildspeicher: kein
  // Tone Mapping, keine Farbraumwandlung. Das Gelände geht beide Schritte, und
  // der Nebel des Geländes trägt dieselbe Farbe wie dunst hier — bis zum
  // 26.08.2026 kamen sie deshalb nie zusammen. Gemessen an #1b2a2b: roh
  // (3, 6, 6), nur Farbraum (27, 42, 43), beide Schritte **(25, 49, 51)** —
  // und (25, 49, 51) ist genau das, was der Nebel auf dem Gelände ergibt (G-105).
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const VERLAUF = verlauf(false);
let kalenderverlauf: string | undefined;

let hofWolken: THREE.Texture | undefined;
let hofWolkenSeit = Infinity;
let alpenhimmel: THREE.Texture | undefined;
let alpenhimmelSeit = Infinity;
let wolkendecke: THREE.Texture | undefined;
let wolkendeckeSeit = Infinity;

type Ortsfoto = 'klar' | 'bedeckt';

export function baueHimmel(w: HimmelWerte, ortsfoto?: Ortsfoto): THREE.Mesh {
  if (HIMMEL_PHYSIK_AN && !w.kalender && w.atmosphaere && !ortsfoto) return bauePhysikHimmel({ ...w, atmosphaere: w.atmosphaere });
  if (HOF_ZIELTREUE_AN && !hofWolken) {
    hofWolken = new THREE.TextureLoader().load('/material/hof-himmel-farbe.webp', () => {
      hofWolkenSeit = performance.now();
    });
    hofWolken.colorSpace = THREE.SRGBColorSpace;
    hofWolken.wrapS = THREE.RepeatWrapping;
  }
  if (ortsfoto === 'klar' && !alpenhimmel) {
    alpenhimmel = new HDRLoader().load('/himmel/alps_field_1k.hdr', () => { alpenhimmelSeit = performance.now(); });
    alpenhimmel.wrapS = THREE.RepeatWrapping;
  }
  if (ortsfoto === 'bedeckt' && !wolkendecke) {
    wolkendecke = new THREE.TextureLoader().load('/material/milbinger-wolkendecke.webp', () => {
      wolkendeckeSeit = performance.now();
    });
    wolkendecke.colorSpace = THREE.SRGBColorSpace;
    wolkendecke.wrapS = THREE.RepeatWrapping;
  }
  const grundlage = w.kalender ? (kalenderverlauf ??= verlauf(true)) : VERLAUF;
  const fragment = ortsfoto === 'klar' ? grundlage
    .replace('uniform float uZeit;', `uniform float uZeit;
uniform sampler2D uAlpenhimmel;
uniform float uAlpenanteil, uAlpendrehung;
// Oberkante des Geländes im 1024 × 512 großen Ausgangspanorama, alle 64 Pixel.
// Nur Himmel übernehmen, der Gebirgsumriss stammt aus dem Spielgelände.
const float fotokamm[17] = float[17](193.,199.,221.,221.,234.,226.,194.,183.,185.,178.,185.,214.,233.,222.,208.,199.,193.);`)
    .replace('  gl_FragColor =', `
  if (uAlpenanteil > 0.0 && h > .04) {
    vec2 uv = vec2(fract(atan(r.z,r.x)*.15915494 + .5 + uAlpendrehung), asin(clamp(h,-1.0,1.0))*.31830989 + .5);
    float x = uv.x * 1024.0, y = (1.0 - uv.y) * 512.0;
    float spalte = x / 64.0;
    int links = int(spalte);
    float kamm = mix(fotokamm[links], fotokamm[links+1], fract(spalte));
    float fotoGewicht = 1.0 - smoothstep(kamm - 30.0, kamm - 8.0, y);
    // Dunst aus derselben Palette wie Fernland und Spielnebel unterhalb des Fotohimmels.
    vec3 hellesBlau = zenit * (.68 + .22 * bedeckt);
    vec3 ortshimmel = mix(dunst, hellesBlau, smoothstep(.035,.40,h));
    if (fotoGewicht > 0.0) {
      vec3 foto = texture2D(uAlpenhimmel,uv).rgb;
      // Kondensstreifen im Foto entlang der gemessenen Kurve aus Nachbarzeilen ersetzen.
      float p = (x - 430.0) / 200.0;
      float streifen = ((-15.27*p + 90.89)*p - 26.33)*p + 93.01;
      float abstand = abs(y - streifen);
      if (x > 235.0 && x < 600.0 && abstand < 10.0) {
        vec2 versatz = vec2(0.0, 15.0 / 512.0);
        vec3 klar = .5 * (texture2D(uAlpenhimmel,uv+versatz).rgb + texture2D(uAlpenhimmel,uv-versatz).rgb);
        float entfernen = smoothstep(235.0,265.0,x) * (1.0-smoothstep(572.0,600.0,x));
        foto = mix(foto, klar, entfernen * (1.0 - smoothstep(4.0,10.0,abstand)));
      }
      foto = mix(foto, vec3(dot(foto,vec3(.2126,.7152,.0722))), .14);
      ortshimmel = mix(ortshimmel, foto * .64, fotoGewicht);
    }
    farbe = mix(farbe, ortshimmel, uAlpenanteil * smoothstep(.04,.08,h));
  }
  gl_FragColor =`) : ortsfoto === 'bedeckt' ? grundlage
    .replace('uniform float uZeit;', `uniform float uZeit;
uniform sampler2D uWolkendecke;
uniform float uWolkenanteil, uWolkendrehung;`)
    .replace('  gl_FragColor =', `
  if (uWolkenanteil > 0.0) {
    // Das Foto enthält nur die obere Hemisphäre. Bodendunst deckt ihren unteren Rand.
    vec2 uv = vec2(fract(atan(r.z,r.x)*.15915494 + .5 + uWolkendrehung), asin(clamp(h,0.0,1.0))*.63661977);
    vec3 foto = texture2D(uWolkendecke, uv).rgb;
    vec3 decke = mix(dunst, foto * .72, smoothstep(.005,.29,h));
    farbe = mix(farbe, decke, uWolkenanteil);
  }
  gl_FragColor =`) : grundlage;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: fragment,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      ...(MITTAGSHIMMEL_AN ? {
        uMittag: { value: w.mittagslicht?.anteil ?? 0 },
        uStreuung: { value: w.mittagslicht?.profil ?? new Float32Array(3 * VEKTORZAHL) },
      } : {}),
      ...(w.kalender ? {
        uSaum: { value: new THREE.Vector3(w.kalender.ost, w.kalender.sued, w.kalender.saum) },
        uAbendrot: { value: new THREE.Color(STIMMUNG.abendrot.horizont) },
      } : {}),
      zenit: { value: new THREE.Color(w.zenit) },
      horizont: { value: new THREE.Color(w.horizont) },
      dunst: { value: new THREE.Color(w.dunst) },
      sonnenfarbe: { value: new THREE.Color(w.sonne) },
      sonnenrichtung: { value: new THREE.Vector3(...w.sonnenstand).normalize() },
      scheibe: { value: w.scheibe },
      hof: { value: w.hof },
      wolken: { value: w.wolken ?? WOLKEN_VORGABE },
      klarverlauf: { value: w.klarverlauf ?? 0 },
      uZeit: { value: 0 }, ...(WEHRZIEL_AN && { wehrStimmung: { value: WEHRSTIMMUNG }, wehrSonne: { value: WEHRSONNE } }),
      ...(ortsfoto === 'klar' ? {
        uAlpenhimmel: { value: alpenhimmel }, uAlpenanteil: { value: 0 },
        uAlpendrehung: { value: MILBINGER_TAGESLICHT.wolkenDrehung },
      } : {}),
      ...(ortsfoto === 'bedeckt' ? {
        uWolkendecke: { value: wolkendecke }, uWolkenanteil: { value: 0 },
        uWolkendrehung: { value: MILBINGER_WOLKENLICHT.wolkenDrehung },
      } : {}),
      ...(hofWolken && HOF_ZIELTREUE_AN ? { uHofWolken: { value: hofWolken }, uHofWolkenAnteil: { value: 0 } } : {}),
    },
  });

  // Wenige Segmente reichen: Die Farbe kommt aus der Richtung je Pixel, nicht aus
  // den Eckpunkten. 16x10 sind 320 Dreiecke fuer den ganzen Himmel.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  // Wolken ziehen: Zeit je Bild, ohne dass die Szene davon wissen muss.
  mesh.onBeforeRender = () => {
    const jetzt = performance.now();
    material.uniforms.uZeit.value = PHYSIK_AKTIV ? WINDZEIT.value : jetzt / 1000;
    if (HOF_ZIELTREUE_AN) material.uniforms.uHofWolkenAnteil.value = THREE.MathUtils.smoothstep(jetzt - hofWolkenSeit, 0, 550);
    if (ortsfoto === 'klar') material.uniforms.uAlpenanteil.value = (mesh.userData.ortsfotoAnteil ?? 0)
      * THREE.MathUtils.smoothstep(jetzt - alpenhimmelSeit, 0, 650);
    if (ortsfoto === 'bedeckt') material.uniforms.uWolkenanteil.value = (mesh.userData.ortsfotoAnteil ?? 0)
      * THREE.MathUtils.smoothstep(jetzt - wolkendeckeSeit, 0, 650);
  };
  return mesh;
}

export function setzeHimmel(mesh: THREE.Mesh, w: HimmelWerte): void {
  // Der physikalische Himmel wird je Stimmung neu gebaut, seine Uniforms heissen anders.
  if (mesh.userData.physik) return;
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  if (MITTAGSHIMMEL_AN) {
    u.uMittag.value = w.mittagslicht?.anteil ?? 0;
    if (w.mittagslicht) u.uStreuung.value = w.mittagslicht.profil;
  }
  if (w.kalender) u.uSaum.value.set(w.kalender.ost, w.kalender.sued, w.kalender.saum);
  (u.zenit.value as THREE.Color).set(w.zenit);
  (u.horizont.value as THREE.Color).set(w.horizont);
  (u.dunst.value as THREE.Color).set(w.dunst);
  (u.sonnenfarbe.value as THREE.Color).set(w.sonne);
  (u.sonnenrichtung.value as THREE.Vector3).set(...w.sonnenstand).normalize();
  u.scheibe.value = w.scheibe;
  u.hof.value = w.hof;
  u.wolken.value = w.wolken ?? WOLKEN_VORGABE;
  u.klarverlauf.value = w.klarverlauf ?? 0;
}
