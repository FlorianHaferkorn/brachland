/**
 * BRACHLAND — Silhouettenlicht und Windbewegung für Prop-Instanzen
 *
 * Zwei Shader-Zutaten, die dieselbe Beobachtung bedienen: Die Art Direction lebt von
 * Silhouetten im Nebel, und eine Silhouette braucht eine Kante und Bewegung, um als
 * Gegenstand gelesen zu werden statt als Fleck.
 *
 * **Silhouettenlicht** ist ein Fresnel-Term: An Flächen, die vom Betrachter
 * wegkippen, kommt Himmelslicht dazu. Physikalisch ist das die Streuung am Rand
 * eines Körpers gegen den hellen Himmel — dieselbe Kante, die auf jedem
 * Gegenlichtfoto den Umriss zeichnet. Sie kostet drei Rechenschritte und ersetzt,
 * wofür sonst eine Lichtquelle je Objekt nötig wäre.
 *
 * **Wind** verschiebt Laub und Zweige, aber nicht Stämme. Welcher Teil sich bewegen
 * darf, steht als Attribut `wind` in der Geometrie: 0 am Stamm, 1 in der Krone. Ohne
 * dieses Attribut würde der ganze Baum wackeln — die Alternative wäre, Stamm und
 * Krone als getrennte Meshes zu führen und die Instanzzahl zu verdoppeln.
 */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from './windfeld.js';
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import { NAHLAUB_AN, nahlaubGlsl } from './nahlaub.js';
import { LAUBHIMMEL_AN, RINDESPAR_AN } from './echt.js';
import { WILDBIRKE_GLSL } from './wildfarbe.js';

import type { baueWurzelsohle } from './halmsohle.js';
import { PALETTE } from './palette.js';

export interface WindMaterialWerte {
  wurzelsohle?: ReturnType<typeof baueWurzelsohle>;
  /** Geglättete Flächennormalen am Tierkörper. */
  fell?: boolean;
  /** Ausschlag der Krone in Metern bei vollem Windattribut. */
  amplitude: number;
  /** Farbe des Silhouettenlichts — sollte zur Himmelsfarbe passen. */
  randFarbe: THREE.Color;
  /** Stärke des Silhouettenlichts. 0 schaltet es ab. */
  randStaerke: number;
  /**
   * Exponent des Fresnel-Terms — **wie breit** der Rand ist, nicht wie hell.
   *
   * Bei 3,0 leuchten nur wenige Grad um die Silhouette. Auf einer Fichtenkrone
   * aus tausenden frontalen Facetten ist das ein verschwindender Flaechenanteil,
   * und mehr `randStaerke` aendert daran nichts: 0,30 bis 1,40 bewegten den
   * Schwarzanteil um weniger als zwei Punkte (G-118).
   *
   * Fuer **Kreaturen** ist das der falsche Kompromiss. Sie sind das, wonach der
   * Spieler sucht, und ein 3.000-Flaechen-Koerper hat dasselbe Problem wie eine
   * Krone: viele kleine Facetten, fast alle frontal. Ein kleinerer Exponent
   * verbreitert den Saum, statt ihn heller zu machen.
   *
   * Standard bleibt 3,0, damit Baeume, Buesche und Gras unveraendert aussehen.
   */
  randSchaerfe?: number;
  /**
   * Atmen und Kopfwenden (D136) — nur für Kreaturen. Rumpf quer ±1,5 % im
   * Atemrhythmus, alles vor dem Hals dreht langsam um die Hochachse. Rechnet in
   * den genormten Modellmetern der Kette (Widerrist 1 m, Nase nach −Z, Füße auf
   * y = 0), Phase aus der Weltlage — kein Rig, keine zweite Geometrie.
   */
  atmen?: boolean;
  /** D1450: gemeinsamer Takt mit den Aufsetzpunkten der Tiere ohne Skelett. */
  trittTakt?: { value: number };
  /**
   * Loecher im Laub (ADR-0006, Stufe 2): Schwelle 0…1, ab der ein Rauschen in Weltkoordinaten
   * das Fragment verwirft. Dasselbe Rezept wie `mat_laub` im Szenenbau (Noise > Schwelle →
   * transparent): Blattmassen aus der Blender-Szene kommen als geschlossene Klumpen, die Loecher
   * macht der Shader — kein Alpha-Bild, keine Sortierung. 0 oder undefined schaltet ab.
   */
  loecher?: number;
  /** D727: Laub dicht vor der Kamera ausblenden. Vorgabe: an, sobald das Material Laub mit `loecher` oder `triebkarte` trägt. */
  nahlaub?: boolean;
  /** Rauschmassstab der Loecher in 1/m; Szenenbau nimmt 9. */
  loecherSkala?: number;
  /**
   * Durchlass 0…1 (Stufe 2): Sonnenlicht, das von hinten durch ein Blatt faellt, als
   * Lambert-Term auf die **abgewandte** Seite — `mat_laub` im Szenenbau mischt dafuer
   * Diffus und Translucent 45/55. Ohne diesen Term liest eine Krone im Gegenlicht als
   * dunkle Scheibe, mit ihm leuchtet sie. Nur die erste Richtungsquelle (die Sonne).
   */
  durchlass?: number;
  /**
   * Himmelsanteil (D170): Die Geometrie trägt ein Attribut `_himmel` (0…1, `tools/himmel.ts`),
   * und das **Fülllicht** — nur das indirekte Diffuslicht, also die Hemisphäre — wird damit
   * gedämpft. Die Sonne bleibt unberührt. Nur setzen, wenn das Attribut da ist: Fehlt es, liefert
   * WebGL 0, und die Fläche verlöre ihr ganzes Fülllicht.
   */
  himmel?: boolean;
  /**
   * Rinde (D224): Holz der Blender-Bäume (`COLOR_0.a` < 0,5) bekommt den Rinden-Scan
   * `public/material/rinde-farbe.webp` — Modulation wie beim Boden (D223) plus Relief aus der Höhe.
   * Nur für Netze mit Laubmaske.
   *
   * `'ganz'` (Vertikalschnitt `?echt=1`, D262): das ganze Netz ist Holz, ohne Laubmaske — die
   * vereinigten Waldstämme der Blender-Szenen (`WaldHolz`) tragen nur drei Farbkanäle. Dann gibt
   * `rindeMeter` an, wie viele Meter eine Modelleinheit ist (quantisierte glTF-Positionen).
   */
  rinde?: boolean | 'ganz' | RindenArt;
  /** D1724 · Schwarze Borke und grauweißer Kork an der Moorbirke. */
  wildbirke?: boolean;
  rindeMeter?: number;
  /**
   * D367: Weiche Übergabe an die Impostor-Fernstufe. `x` = Entfernung (m), ab der die Instanz ganz Impostor ist,
   * `y` = Breite des Bandes davor. Im Band verwirft das Netz Fragmente nach einem Bildschirmraster, der
   * Impostor (`src/world/impostor.ts`) zeichnet genau die übrigen — dasselbe Raster, komplementär.
   */
  ueberblend?: { value: THREE.Vector2 };
  /**
   * Stammfuss (D262): Die Geometrie trägt `_fuss` (0 am Boden, 1 ab ~1,2 m darüber,
   * `stammfuss.ts`). Dort wird das Holz dunkler — die Verdeckung durch Boden, Streu und Gras, die
   * aus einem Stamm erst einen Stamm macht, der im Boden steht.
   */
  fuss?: boolean;
  /**
   * D283 (`?laub=2`): Büschelatlas (`laub-bueschel.webp` / `nadel-bueschel.webp`, 4 × 4 Kacheln à 0,9 m) auf
   * den Kronen der Blender-Bäume. Die Kronen sind glatte Klumpen mit Vertexfarbe — fern lasen sie als blasse
   * Scheiben (Flo 14.11.2026). Gelesen dreiachsig in Weltlage, zwei versetzte Lagen (die Büschel sind rund,
   * eine Lage zeigte das Kachelraster); die Helligkeit des Büschels moduliert die Vertexfarbe, und am
   * Kronenrand franst die Silhouette nach dem Alpha des Büschels aus. Nur im Laub (Laubmaske).
   */
  bueschel?: THREE.Texture;
  /** Blatt- und Nadeltriebe mit echten Zweig-UV aus dem regionalen Baum-GLB. */
  triebkarte?: THREE.Texture;
}

/** D364: Rinden-Scans je Art. */
export type RindenArt = 'buche' | 'fichte';
/**
 * D364: Kachelmass der Rinden-Scans in Metern (Breite, Höhe) — die Scangrösse laut Poly Haven (`dimensions`),
 * Höhe nach den Bildseiten. Buche: `chinese_hackberry_bark` 1,8 × 3,6 m, Fichte: `pine_bark` 2,0 × 2,0 m
 * (`assets/HERKUNFT.md`). Gelesen in Modellmetern × Instanzskala, also im Weltmass.
 */
export const RINDE_KACHEL: Record<RindenArt, [number, number]> = { buche: [1.8, 3.6], fichte: [2.0, 2.0] };
/** Moos/Algen an der Wetterseite (D364): Richtung in Weltlage (West = −X) und Farbe (linear). */
const RINDE_WETTER = new THREE.Vector3(-1, 0, -0.25).normalize();
const RINDE_MOOS = new THREE.Color(0.055, 0.085, 0.018);
const RINDE_ART = new Map<RindenArt, { farbe: { value: THREE.Texture }; normal: { value: THREE.Texture }; ladekarten: THREE.Texture[] }>();
function rindenArt(art: RindenArt) {
  let r = RINDE_ART.get(art);
  if (r) return r;
  const neutral = (n: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array(n ? [128, 128, 255, 230] : [110, 104, 96, 128]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    if (!n) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t as THREE.Texture;
  };
  r = { farbe: { value: neutral(false) }, normal: { value: neutral(true) }, ladekarten: [] };
  RINDE_ART.set(art, r);
  if (typeof document !== 'undefined' && new URLSearchParams(location.search).get('detail') !== '0') {
    const lader = new THREE.TextureLoader();
    for (const karte of ['farbe', 'normal'] as const) {
      const karteImLader = lader.load(`/material/rinde-${art}-${karte}.webp`, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = karte === 'farbe' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 8;
        r![karte].value = t;
      }, undefined, () => { karteImLader.userData.ladenFehlgeschlagen = true; });
      r.ladekarten.push(karteImLader);
    }
  }
  return r;
}

/** Dieselben Texturobjekte wie im Shader, einschließlich noch ladender Karten. */
export function rindenLadekarten(art: RindenArt): readonly THREE.Texture[] {
  return rindenArt(art).ladekarten;
}

/**
 * D364: Rinde je Art. Farbe ist **Albedo** (sRGB, A = Höhe), nicht mehr Modulation; `COLOR_0.rgb` am Holz ist
 * nur noch ein Faktor (Erdkontakt dunkler, `tools/baumbau.py`). Normale (RGB, OpenGL) und Rauheit (A) aus dem
 * zweiten Bild, zweiachsig projiziert und per Whiteout in Modelllage gemischt (keine UV, keine Tangenten).
 * Moos an der Wetterseite und am Fuss: Weltnormale gegen Westen, nach oben ausdünnend, zuerst in den Ritzen.
 */
const RINDE_ART_PARS_GLSL = /* glsl */ `
uniform sampler2D uRindeFarbe;
uniform sampler2D uRindeNormal;
uniform vec2 uRindeKachel;
uniform vec3 uRindeWetter;
uniform vec3 uRindeMoos;
varying vec3 vRindePos;
varying vec3 vRindeNormal;
varying vec3 vRindeWeltN;
varying mat3 vRindeZuSicht;
`;
const RINDE_LESEN_GLSL = /* glsl */ `
    vec4 rindeScan = textureGrad(uRindeFarbe, uvA, rdx.zy, rdy.zy) * rw.x
                   + textureGrad(uRindeFarbe, uvB, rdx.xy, rdy.xy) * rw.y;
    vec4 rnA = textureGrad(uRindeNormal, uvA, rdx.zy, rdy.zy);
    vec4 rnB = textureGrad(uRindeNormal, uvB, rdx.xy, rdy.xy);`;
/**
 * D1732 (`?rindespar=0` schaltet ab): Ab 14 m liest das Holz nur noch die Farbe der Seite, die zur Kamera zeigt. Von 9 bis 14 m
 * wandern Seitenmischung, Relief und Rauheit stetig dorthin, damit am Wechsel nichts springt. Die Rauheit der Scans ist
 * je Art fast gleichmäßig (Buche .925, Kiefernborke .707), darum genügt fern der Mittelwert.
 */
const RINDE_LESEN_SPAR_GLSL = /* glsl */ `
    float rFern = smoothstep(9., 14., length(vViewPosition));
    bool rSeite = rw.x > rw.y;
    rw = mix(rw, rSeite ? vec2(1., 0.) : vec2(0., 1.), rFern);
    vec4 rindeScan, rnA = vec4(.5, .5, 1., uRindeKachel.y < 3. ? .707 : .925), rnB = rnA;
    if (rFern < 1.) {
      rindeScan = textureGrad(uRindeFarbe, uvA, rdx.zy, rdy.zy) * rw.x
                + textureGrad(uRindeFarbe, uvB, rdx.xy, rdy.xy) * rw.y;
      rnA = mix(textureGrad(uRindeNormal, uvA, rdx.zy, rdy.zy), rnA, rFern);
      rnB = mix(textureGrad(uRindeNormal, uvB, rdx.xy, rdy.xy), rnB, rFern);
    } else {
      vec2 rKarte = vec2(textureSize(uRindeFarbe, 0));
      vec2 dx = (rSeite ? rdx.zy : rdx.xy) * rKarte, dy = (rSeite ? rdy.zy : rdy.xy) * rKarte;
      rindeScan = textureLod(uRindeFarbe, rSeite ? uvA : uvB, .5 * log2(max(1e-8, max(dot(dx, dx), dot(dy, dy)))) - .5);
    }`;
export const rindenFarbe = (wildbirke?: boolean, spar = RINDESPAR_AN) => /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  bool istHolz = vColor.a < 0.5;
  float rindeRauheit = 0.0;
  vec3 rindeNormale = vec3(0.);
  vec3 rindenOrt = vRindePos / uRindeKachel.xyx;
  // Die Ableitungen bleiben über das ganze Pixelquadrat gültig, auch an Blattkanten.
  vec3 rdx = dFdx(rindenOrt), rdy = dFdy(rindenOrt);
  if (istHolz) {
    vec3 rN = normalize(vRindeNormal);
    vec2 rw = pow(abs(rN.xz) + 1e-3, vec2(4.0)); rw /= (rw.x + rw.y);
    vec2 uvA = rindenOrt.zy, uvB = rindenOrt.xy + 0.5;${spar ? RINDE_LESEN_SPAR_GLSL : RINDE_LESEN_GLSL}
    float rHoehe = vRindePos.y;
    float west = dot(normalize(vRindeWeltN), uRindeWetter);
    float moosW = (1.0 - smoothstep(0.3, 1.6 + 2.2 * max(west, 0.0), rHoehe)) * smoothstep(-0.2, 0.55, west);
    float moosF = 0.6 * (1.0 - smoothstep(0.04, 0.5, rHoehe));
    float moos = clamp(max(moosW, moosF) * 1.5 - (rindeScan.a - 0.35) * 1.2, 0.0, 1.0);
    // Die Furchen bleiben unter dünnem Moos sichtbar. Am glatten Buchenfuß
    // liegen ungleichmäßige Polster auf der Wetterseite statt einer Farbmanschette.
    float moosPolster = smoothstep(.20,.74,.5 + .22*sin(rindenOrt.y*22. + sin(rindenOrt.x*11.))
      + .16*sin(rindenOrt.z*18. - rindenOrt.y*14.) + .42*(.48-rindeScan.a));
    moos *= .30 + .55*moosPolster;
    vec3 holzFarbe = mix(rindeScan.rgb, uRindeMoos * (.50 + 1.7*rindeScan.a), moos);
    #ifdef TRIEBWALD
    float holzNah = 1. - smoothstep(5., 18., length(vViewPosition));
    if (vTriebUv.x < -.5) {
      // Moorbirke: offene Korkporen verlaufen quer zum Schaft. Der feuchte
      // Stammfuß trägt dunklere Schuppen. Die Mip-Normale kommt aus dem Scan.
      ${wildbirke ? WILDBIRKE_GLSL : `float fuss = (1.-smoothstep(.16,1.1,rHoehe))*(1.-rindeScan.a);
      holzFarbe = mix(holzFarbe, vec3(.54,.51,.44)*(.69+.40*rindeScan.a), .83-.52*fuss);`}
      if (holzNah > 0.) {
        vec2 ort = abs(rN.x) > abs(rN.z) ? vRindePos.zy : vRindePos.xy;
        float lage=floor(ort.y/.041);
        vec2 uv=vec2(ort.x/.142+fract(lage*.61803),ort.y/.041);
        vec2 zelle=floor(uv);
        float zufall=fract(sin(dot(zelle,vec2(17.721,45.387)))*4927.46);
        vec2 d=abs(fract(uv)-vec2(.5,.23+.50*zufall));
        float breit=max(.001,max(length(rdx*uRindeKachel.xyx),length(rdy*uRindeKachel.xyx)));
        float pore=(1.-smoothstep(.10,.19,d.x))*(1.-smoothstep(.018,.075+14.*breit,d.y));
        holzFarbe *= 1.-.52*pore*holzNah*(1.-smoothstep(.004,.016,breit));
      }
    } else {
      // Abschattung beschränkt sich auf Vertiefungen der erfassten Rinde.
      // Fichtenborke hat stärkere Furchen, glatte Buchenrinde schwächere.
      float rinne = 1.-smoothstep(.12,.43,rindeScan.a);
      holzFarbe *= 1.-holzNah*rinne*(uRindeKachel.y < 3. ? .31 : .12)*(1.-moos);
    }
    #endif
    diffuseColor.rgb *= holzFarbe;
    rindeRauheit = mix(rnA.a * rw.x + rnB.a * rw.y, 0.95, moos);
    vec3 tA = rnA.xyz * 2.0 - 1.0, tB = rnB.xyz * 2.0 - 1.0;
    vec3 nA = vec3(tA.xy + rN.zy, abs(tA.z) * rN.x);
    vec3 nB = vec3(tB.xy + rN.xy, abs(tB.z) * rN.z);
    rindeNormale = normalize(nA.zyx * rw.x + nB * rw.y);
  }
  #endif
`;
const RINDE_ART_RELIEF_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  if (istHolz) {
    float st = 1.0 - smoothstep(30.0, 55.0, length(vViewPosition));
    normal = normalize(mix(normal, normalize(vRindeZuSicht * rindeNormale) * faceDirection, st));
  }
  #endif
`;
const RINDE_ART_RAUHEIT_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  if (istHolz) roughnessFactor = rindeRauheit;
  #endif
`;

/**
 * D367: Bildschirmraster der Überblendung (Interleaved Gradient Noise). Netz verwirft `< f`, Impostor `>= f`.
 */
export const UEBERBLEND_GLSL = /* glsl */ `
float ueberblendRaster() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
}
`;

/**
 * D224: Rinden-Scan (Poly Haven `knotted_pine_bark`, CC0, Dimitrios Savva; `assets/HERKUNFT.md`).
 * RGB ist Modulation (Mittel 0,5, linear), A die Höhe. Bis zum Laden neutral; `?detail=0` schaltet
 * ab wie beim Boden. Die Blender-Bäume tragen keine UV: Gelesen wird zweiachsig in **Modelllage**
 * vor dem Wind (Stammachse = y), damit die Rinde am Stamm haftet und nicht durch ihn schwimmt.
 */
const RINDE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return { value: t as THREE.Texture };
})();
let rindeGeladen = false;
function ladeRinde(): void {
  if (rindeGeladen || typeof document === 'undefined') return;
  if (new URLSearchParams(location.search).get('detail') === '0') return;
  rindeGeladen = true;
  new THREE.TextureLoader().load('/material/rinde-farbe.webp', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    RINDE.value = t;
  });
}

/** Stammmass des Scans: 1,7 m je Kachel. Zwei Seitenprojektionen, gewichtet nach der Modellnormale. */
const RINDE_PARS_GLSL = /* glsl */ `
uniform sampler2D uRinde;
uniform float uRindeMeter;
varying vec3 vRindePos;
varying vec3 vRindeNormal;
vec4 rindeLesen() {
  vec2 skala = vec2(uRindeMeter / 1.7);
  vec4 a = texture2D(uRinde, vRindePos.zy * skala);
  vec4 b = texture2D(uRinde, vRindePos.xy * skala + 0.5);
  vec2 w = pow(abs(normalize(vRindeNormal).xz) + 1e-3, vec2(4.0));
  return (a * w.x + b * w.y) / (w.x + w.y);
}
`;

const RINDE_FARBE_GLSL = /* glsl */ `
  #if defined( USE_COLOR_ALPHA ) || defined( RINDE_GANZ )
  vec4 rindeScan = rindeLesen();
  #ifdef RINDE_GANZ
  float istHolz = 1.0;
  #else
  float istHolz = 1.0 - step(0.5, vColor.a);
  #endif
  diffuseColor.rgb *= mix(vec3(1.0), rindeScan.rgb * 2.0, 0.85 * istHolz);
  #endif
`;

/** Relief aus der Höhe (Mikkelsen, wie das Bodenrelief D201): 1,2 cm, ab ~40 m ausgeblendet. */
const RINDE_RELIEF_GLSL = /* glsl */ `
  #if defined( USE_COLOR_ALPHA ) || defined( RINDE_GANZ )
  {
    float hoehe = rindeScan.a * 0.012 * istHolz * (1.0 - smoothstep(25.0, 40.0, length(vViewPosition)));
    vec3 dx = dFdx(-vViewPosition);
    vec3 dy = dFdy(-vViewPosition);
    vec3 querY = cross(dy, normal);
    vec3 querX = cross(normal, dx);
    float det = dot(dx, querY) * faceDirection;
    vec3 grad = sign(det) * (dFdx(hoehe) * querY + dFdy(hoehe) * querX);
    normal = normalize(max(abs(det), 1e-8) * normal - grad);
  }
  #endif
`;

/**
 * Stärke des Himmelsanteils (D170): 0,7. `?himmel=0…1` überschreibt (0 = wie vor D170).
 *
 * Gemessen an der sonnenabgewandten Mauer der Felsmulde (Median, linear; Render 0,0071):
 * 0 → 0,0155 · 0,5 → 0,0091 · **0,7 → 0,0069** · 1 → 0,0042. Voll wäre zu dunkel, weil Cycles
 * das Licht, das der Himmel nicht mehr bringt, zum Teil über Bounces vom Boden zurückholt —
 * die fehlen hier. 0,7 ist diese Lücke, gemessen, nicht geschätzt; sie gilt für eine Kamera.
 */
const HIMMEL_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('himmel');
  const n = roh === null ? NaN : Number(roh);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
})();
/**
 * Ein Uniform für alle Materialien mit Himmelsanteil — die Stärke hängt an der Stimmung (die Nacht
 * lebt vom Fülllicht und bekommt 0, siehe `Stimmung.himmel`), gesetzt von der Szene.
 */
/** Geteilt mit `bodenmaterial.ts` (D171): Boden und Set-Piece dämpfen gleich stark. */
export const HIMMEL_UNIFORM = { value: HIMMEL_MESSLAUF ?? 0.7 };
/** Stärke des Himmelsanteils setzen (Szene, je Stimmung). `?himmel=` hat Vorrang. */
export function setzeHimmelStaerke(s: number): void {
  HIMMEL_UNIFORM.value = HIMMEL_MESSLAUF ?? s;
}

/** Slots der Laufzeitfarben (D146) — dieselbe Reihenfolge wie `SLOT` in `tools/menschbau.py`. */
export const ROLLEN_SLOTS = ['haut', 'haar', 'oberteil', 'hose', 'stiefel', 'kopf', 'riemen', 'hemd'] as const;
export type RollenSlot = typeof ROLLEN_SLOTS[number];

/**
 * Laufzeitfarben (D146): Die Menschenkette schreibt je Materialrolle einen Slot
 * 1…8 in `COLOR_0.a`. Ist `uRollenAn` gesetzt und der Slot in der Maske, ersetzt
 * `uRollen[slot]` die gebackene Farbe — eine Datei je Silhouette, Haar, Jacke,
 * Hose aus dem Inhalt (`Ort.farben`). Alpha wird danach auf 1 gesetzt, damit
 * der Fragmentshader keine Transparenz aus dem Slot liest. Nur mit
 * `USE_COLOR_ALPHA` (COLOR_0 mit vier Komponenten); Kreaturen haben drei.
 */
const ROLLEN_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  {
    float rolle = floor(vColor.a * 255.0 + 0.5);
    if (uRollenAn > 0.5 && rolle >= 1.0 && rolle <= 8.0) {
      int i = int(rolle) - 1;
      if (uRollenMaske[i] > 0.5) vColor.rgb = uRollen[i];
    }
    if (uRollenAn > 0.5) vColor.a = 1.0;
  }
  #endif
`;

/**
 * Der Fresnel-Term wird auf `reflectedLight.indirectSpecular` addiert, **nicht** auf
 * `outgoingLight`.
 *
 * Das ist kein Detail, das war ein harter Fehler: `outgoingLight` existiert an dieser
 * Stelle im three.js-Shader noch gar nicht — es wird erst in `<opaque_fragment>`
 * gebildet. Der Shader ließ sich deshalb **nicht kompilieren**, und jedes Material,
 * das dieses Licht benutzt hat, verschwand: Bäume, Büsche, Kreaturen, Spielerfigur,
 * Klippen. Genau das war „man sieht keine Monster mehr".
 *
 * Aufgefallen ist es erst im Browser. Typen, Gate und Build können einen GLSL-Fehler
 * nicht sehen — Shader werden zur Laufzeit übersetzt.
 *
 * `indirectSpecular` ist auch inhaltlich die richtige Stelle: Der Beitrag soll nicht
 * mit der Grundfarbe eingefärbt werden. Ein Umriss gegen den Himmel hat die Farbe
 * des Himmels, nicht die des Fells.
 */
/**
 * `?saum=0.5` skaliert das Silhouettenlicht **aller** Materialien, `?saumSchaerfe=8` setzt den Exponenten.
 *
 * Messparameter (D160), hier statt in der Szene, weil auch Kreaturen, Figur und Bauwerke dieses Material
 * benutzen. Auf einer Blattmasse aus kleinen Kugeln ist `1 - |N·V|` fast ueberall hoch — „Silhouette" ist
 * dort kein Rand, sondern die halbe Flaeche, und der Saum legt sich als heller Flaum ueber die Krone.
 * Ob Staerke oder Schaerfe der Hebel ist, entscheidet die Messung, nicht die Vermutung.
 */
const zahlAusAdresse = (name: string, max: number, minimum = 0): number | null => {
  if (typeof location === 'undefined') return null;
  const text = new URLSearchParams(location.search).get(name);
  if (text === null) return null;   // `Number(null)` ist 0, und 0 ist gueltig (Saum aus) — D159
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= minimum && roh <= max ? roh : null;
};
const SAUM_FAKTOR: number = zahlAusAdresse('saum', 10) ?? 1;
const SAUM_SCHAERFE: number | null = zahlAusAdresse('saumSchaerfe', 32, 0.01);

const RAND_GLSL = /* glsl */ `
  // Fresnel: 0 dort, wo die Fläche zum Betrachter zeigt, 1 an der Silhouette.
  // Rundung bei parallelen Einheitsvektoren kann |dot| knapp über 1 heben.
  float randKante = max(0.0, 1.0 - abs(dot(geometryNormal, geometryViewDir)));
  reflectedLight.indirectSpecular += uRandFarbe * pow(randKante, uRandSchaerfe) * uRandStaerke;
`;

/**
 * `instanceMatrix` existiert im Shader **nur**, wenn three.js `USE_INSTANCING`
 * gesetzt hat — also bei einem `InstancedMesh`. Dasselbe Material hängt aber auch an
 * der Spielerfigur und an den Kreaturen, und das sind einfache Meshes. Ohne diese
 * Abfrage ließ sich der Shader dort nicht übersetzen, und beide verschwanden.
 *
 * Der `#ifdef` steht deshalb im Shader und nicht als zweites Material in TypeScript:
 * Zwei Materialien hieße zwei Programme, zwei Uniform-Sätze und zwei Stellen, an
 * denen man die Randfarbe nachziehen muss.
 */
/**
 * Wertrauschen in drei Oktaven auf der Weltposition — genug fuer Loecher, die wie Blattwerk
 * lesen. Kein Perlin: Das hier muss nur unregelmaessig sein, nicht schoen.
 */
/** Dreioktaviges Wertrauschen fuer die Lochmaske — als Funktion, weil es seit D209 zweimal laeuft. */
const LOCH_FUNKTION_GLSL = /* glsl */ `
float lochRauschen(vec3 q) {
  float n = 0.0, a = 0.5;
  for (int o = 0; o < 3; o++) {
    vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
    float h000 = fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h100 = fract(sin(dot(i + vec3(1,0,0), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h010 = fract(sin(dot(i + vec3(0,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h110 = fract(sin(dot(i + vec3(1,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h001 = fract(sin(dot(i + vec3(0,0,1), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h101 = fract(sin(dot(i + vec3(1,0,1), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h011 = fract(sin(dot(i + vec3(0,1,1), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float h111 = fract(sin(dot(i + vec3(1,1,1), vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float v = mix(mix(mix(h000, h100, f.x), mix(h010, h110, f.x), f.y), mix(mix(h001, h101, f.x), mix(h011, h111, f.x), f.y), f.z);
    n += v * a; q *= 2.0; a *= 0.5;
  }
  return n;
}
`;

const LOECHER_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  float laubmaske = vColor.a;      // Baumbau: 1 = Blatt, 0 = Holz — Loecher nur im Laub
  #else
  float laubmaske = 1.0;
  #endif
  if (uLoecher > 0.0 && laubmaske > 0.5) {
    // D205: Unter Pixelgroesse flimmerten die Loecher als Raster (Pfeffer auf ferner Krone).
    // D209: Statt sie dort ganz zu schliessen (D205 machte ferne Kronen zu Watte), uebernimmt ein
    // viermal groeberes Lochmuster — die Krone bleibt durchbrochen, die Loecher bleiben ueber einem
    // Pixel. Erst wenn auch die groben unter Pixelgroesse fallen, wird die Krone Masse.
    float lochPixel = length(fwidth(vLoecherPos * uLoecherSkala));
    float grob = smoothstep(0.5, 1.5, lochPixel);
    float schwelle = mix(uLoecher + grob * 0.05, 1.01, smoothstep(0.5, 1.5, lochPixel * 0.25));
    // Jede Probe ist kleiner als 0,5 + 0,25 + 0,125. Auch ihr Mix kann diese Grenze nie überschreiten.
    if (schwelle < 0.875) {
      float n = 0.0;
      if (grob < 1.0) n += lochRauschen(vLoecherPos * uLoecherSkala) * (1.0 - grob);
      if (grob > 0.0) n += lochRauschen(vLoecherPos * uLoecherSkala * 0.25 + 17.0) * grob;
      if (n > schwelle) discard;
    }
  }
`;

/**
 * Durchlass: Licht der Sonne von der Rueckseite. `directionalLights[0].direction` zeigt zur
 * Quelle (Sichtraum); ein Blatt, dessen Normale von der Sonne wegzeigt, bekommt den
 * negativen Kosinus als diffusen Beitrag. Ohne Schattenmaske — die kennt nur die Vorderseite,
 * und ein Rest Leuchten im Kronenschatten ist genau, was Laub tut.
 */
const TRIEB_PARS = '#define TRIEBWALD\nuniform sampler2D uTriebkarte; varying vec2 vTriebUv;';
const TRIEB_DECKUNG = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  float laubmaske = vColor.a;
  #else
  float laubmaske = 0.;
  #endif
  vec4 triebFarbe = vec4(1.);
  if (laubmaske > .5) {
    triebFarbe = texture2D(uTriebkarte, vTriebUv);
    if (triebFarbe.a < .30) discard;
  }
`;

/**
 * D1071: Dasselbe für das Himmelslicht: Was der Durchlass vorn abzieht, kommt von der Gegenseite des Blatts. Ein Blatt, das nach unten
 * zeigt, bekommt so Himmel von oben, eins nach oben Licht vom Boden. Die Kronentiefe (`vHimmel`) dämpft danach beide Anteile gleich.
 */
const LAUBHIMMEL_GLSL = /* glsl */ `
    #if NUM_HEMI_LIGHTS > 0
    reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * getHemisphereLightIrradiance(hemisphereLights[0], -geometryNormal) * uDurchlass;
    #endif
    #if defined(USE_ENVMAP) && defined(STANDARD) && defined(ENVMAP_TYPE_CUBE_UV)
    reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * getIBLIrradiance(-geometryNormal) * uDurchlass;
    #endif
`;
const DURCHLASS_GLSL = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  if (uDurchlass > 0.0 && laubmaske > 0.5) {
    // Blender mischt Diffus und Translucent. Der alte Shader liess den vollen
    // Diffusanteil stehen und addierte Durchlass darauf: Laub bekam mehr als
    // 100 % Licht und wurde blass. Beide Anteile teilen sich nun dieselbe Energie.
    reflectedLight.directDiffuse *= 1.0 - uDurchlass;
    reflectedLight.indirectDiffuse *= 1.0 - uDurchlass;${LAUBHIMMEL_AN ? LAUBHIMMEL_GLSL : ''}
    float rueck = max(0.0, -dot(geometryNormal, directionalLights[0].direction));
    reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * rueck * uDurchlass;
    // D208: Vorwärtsstreuung. Wer durch die Krone zur Sonne blickt, sieht das Blatt leuchten —
    // gesättigter als seine Aufsicht (das Licht ging zweimal durch Blattgrün). Der Lambert-Term
    // oben kennt den Blick nicht; ohne diesen stand Gegenlichtlaub matt wie im Seitenlicht.
    float gegen = max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction));
    float streu = pow(gegen, 6.0) * (0.35 + 0.65 * rueck);
    vec3 durchFarbe = diffuseColor.rgb * (diffuseColor.rgb * 1.6 + 0.25);
    reflectedLight.directDiffuse += durchFarbe * directionalLights[0].color * streu * uDurchlass * 0.4;
  }
  #endif
`;

/**
 * D205: Farbvariation (ADR-0012, Laub). Bisher trug jede Krone und jede Fichte genau ihren
 * Vertexfarbton — ein Wald aus Kopien. Zwei Quellen:
 * - **Laub der Blender-Baeume** (Loecher an, Laubmaske): weiches 3D-Rauschen in Weltkoordinaten,
 *   ~11 m und ~3,5 m — Helligkeit ±12 %, Ton zwischen Blaugruen und Oliv. Ortsfest, also kein
 *   Flackern beim Wind.
 * - **Instanzen** (Engine-Baeume, Buesche, Gras): ein Wert je Instanz aus ihrer Lage, ±8 % —
 *   genug, dass zwei Nachbarn nicht gleich sind, zu wenig fuer bunte Flecken.
 */
const VARIATION_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  if (uLoecher > 0.0 && vColor.a > 0.5) {
    float v1 = laubRauschen(vLoecherPos * 0.09);
    float v2 = laubRauschen(vLoecherPos * 0.29 + 11.0);
    float hell = 0.88 + v1 * 0.24 + (v2 - 0.5) * 0.12;
    diffuseColor.rgb *= hell * mix(vec3(0.93, 1.02, 0.98), vec3(1.07, 1.02, 0.86), v1);
  }
  #endif
  diffuseColor.rgb *= 0.92 + vInstanzVar * 0.16;
`;

const BUESCHEL_PARS_GLSL = /* glsl */ `
uniform sampler2D uBueschel;
vec4 bueschelLage(vec2 p) {
  vec2 z = floor(p);
  float k = floor(fract(sin(dot(z, vec2(12.9898, 78.233))) * 43758.5453) * 16.0);
  vec2 uv = (fract(p) + vec2(mod(k, 4.0), floor(k / 4.0))) * 0.25;
  return textureGrad(uBueschel, uv, dFdx(p) * 0.25, dFdy(p) * 0.25);
}
vec4 bueschelEben(vec2 p) {
  vec4 a = bueschelLage(p), b = bueschelLage(p * mat2(0.8, -0.6, 0.6, 0.8) + 0.5);
  return a.a >= b.a ? a : b;
}
vec4 bueschelProbe(vec3 pos, vec3 nw) {
  vec3 w = pow(abs(nw), vec3(4.0)); w /= (w.x + w.y + w.z);
  vec3 p = pos / 0.9;
  return bueschelEben(p.zy) * w.x + bueschelEben(p.xz) * w.y + bueschelEben(p.xy) * w.z;
}
`;

const BUESCHEL_FARBE_GLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  if (vColor.a > 0.5)
  #endif
  {
    // Mittel der Atlanten (linear) ~0,118 Leuchtdichte; Lücken im Büschel = Tiefe der Krone, dunkler.
    float bl = dot(bueschelWert.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.118;
    diffuseColor.rgb *= mix(0.55, clamp(bl, 0.35, 1.7), smoothstep(0.05, 0.4, bueschelWert.a));
  }
`;

const BUESCHEL_RAND_GLSL = /* glsl */ `
  vec4 bueschelWert = vec4(1.0);
  #ifdef USE_COLOR_ALPHA
  if (vColor.a > 0.5)
  #endif
  {
    // Silhouette: nur wo die Fläche flach zum Blick steht und das Büschel noch über ein paar Pixel reicht.

    // D289: Flach schattierte Materialien haben kein vNormal — dann die Normale aus den Bildschirmableitungen.
    #ifdef FLAT_SHADED
    vec3 bnN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    #else
    vec3 bnN = normalize(vNormal);
    #endif
    float br = 1.0 - abs(dot(bnN, normalize(vViewPosition)));
    float bpx = length(fwidth(vLoecherPos / 0.9)) * 512.0;
    bueschelWert = bueschelProbe(vLoecherPos, inverseTransformDirection(bnN, viewMatrix));
    if (br > 0.55 && bpx < 6.0) {
      if (bueschelWert.a < 0.45 * (1.0 - smoothstep(2.0, 6.0, bpx))) discard;
    }
  }
`;

const LAUB_RAUSCHEN_GLSL = /* glsl */ `
float laubHash(vec3 i) { return fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float laubRauschen(vec3 q) {
  vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(laubHash(i), laubHash(i + vec3(1,0,0)), f.x), mix(laubHash(i + vec3(0,1,0)), laubHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(laubHash(i + vec3(0,0,1)), laubHash(i + vec3(1,0,1)), f.x), mix(laubHash(i + vec3(0,1,1)), laubHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const WIND_GLSL = PHYSIK_AKTIV ? /* glsl */ `
  #ifdef USE_INSTANCING
  {
    ${WIND_INSTANZ}
    transformed += windLokal * (uWindAmp * aWind);
  }
  #endif
` : /* glsl */ `
  #ifdef USE_INSTANCING
  {
    // Instanzposition steckt in der vierten Spalte der Instanzmatrix. Sie ist die
    // Phase: Ohne sie schwingt der ganze Wald im Gleichtakt, und das sieht aus wie
    // ein Fehler, nicht wie Wind.
    vec3 wurzel = instanceMatrix[3].xyz;
    float phase = wurzel.x * 0.09 + wurzel.z * 0.07;
    float b = uWindAmp * aWind;
    // Zwei Frequenzen: eine tragende Böe, eine feine Unruhe darüber.
    float boe = sin(uZeit * 0.55 + phase) * 0.72 + sin(uZeit * 1.6 + phase * 1.9) * 0.28;
    transformed.x += boe * b;
    transformed.z += cos(uZeit * 0.42 + phase * 1.3) * b * 0.5;
  }
  #endif
`;

/**
 * Leben ohne Rig (D136).
 *
 * Ein stehendes Tier liest als Attrappe; was es zum Tier macht, ist die kleine,
 * unregelmäßige Bewegung, die ein Blick sofort als Atmen und Aufmerken erkennt.
 * Beides kommt aus zwei Zeilen im Vertex-Shader, in den genormten Modellmetern:
 * - **Atmen:** der Rumpf (y 0,3…1,0 über den Füßen, also nicht Beine, nicht Kopf)
 *   wird quer um bis zu 1,5 % breiter und schmaler, 1,4 rad/s ≈ 13 Atemzüge je Minute.
 * - **Kopfwenden:** alles vor dem Hals (z < −0,35 m, Nase zeigt nach −Z) dreht um
 *   die Hochachse durch den Hals, bis ±8°, aus zwei langsamen Sinus mit
 *   unterschiedlicher Phase — kein Metronom. Ein Tier, das kürzer als 0,35 m
 *   nach vorn reicht (Alpenmurmel), wendet nichts; das ist richtig so.
 * Die Phase kommt aus der Weltlage, damit keine zwei Tiere im Takt atmen.
 */
const atmenGlsl = (tritte: boolean) => /* glsl */ `
  if (uAtmen > 0.5) {
    vec2 ort = modelMatrix[3].xz;
    float ph = fract(sin(dot(ort, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
    float rumpf = smoothstep(0.30, 0.55, position.y) * (1.0 - smoothstep(0.95, 1.15, position.y));
    transformed.x *= 1.0 + sin(uZeit * 1.4 + ph) * 0.015 * rumpf;
    float kopf = ${tritte ? 'smoothstep(.15, .55, position.y) * ' : ''}smoothstep(-0.35, -0.85, position.z);
    float dreh = kopf * 0.14 * (sin(uZeit * 0.37 + ph) * 0.6 + sin(uZeit * 0.9 + ph * 1.7) * 0.4);
    float c = cos(dreh), s = sin(dreh);
    float hals = -0.35;
    float x = transformed.x, z = transformed.z - hals;
    transformed.x = x * c - z * s;
    transformed.z = hals + x * s + z * c;
    // Gang (D138): Beine schwingen laengs, diagonal gepaart — vorn links mit
    // hinten rechts —, der Fuss hebt sich in der Vorschwingphase, der Rumpf wippt
    // zweimal je Schritt. uGang 0…1 blendet in JS weich ein und aus. Vorderbeine
    // liegen bei z < −0,15 (Nase −Z); ein Vogel hat beide Beine bei z ≈ 0 und
    // wechselt damit nur nach Seite — richtig fuer zwei Beine.
    float bein = smoothstep(0.55, 0.15, position.y);
    float paar = (position.x < 0.0 ? -1.0 : 1.0) * (position.z < -0.15 ? -1.0 : 1.0);
    float takt = ${tritte ? 'uTrittTakt' : 'uZeit * 7.5 + ph'};
    transformed.z += sin(takt) * paar * 0.11 * bein * uGang;
    transformed.y += max(0.0, cos(takt) * paar) * 0.05 * bein * uGang;
    transformed.y += sin(takt * 2.0) * 0.012 * uGang * (1.0 - bein);
  }
`;

/** D1826. Aufrechte Regionsbäume. Die Instanzmatrix enthält neben der Drehung
 * eine eigene Breite. Hanggefälle zurück in beide Modellachsen übertragen und
 * die Normalen mit der inversen transponierten Scherung mitführen. */
function mitWurzelsohle(shader: Parameters<THREE.Material['onBeforeCompile']>[0],
  sohle: NonNullable<WindMaterialWerte['wurzelsohle']>, tiefe: boolean) {
  shader.uniforms.uHalmsohle = { value: sohle.karte };
  shader.uniforms.uSohlenUrsprung = { value: sohle.ursprung };
  shader.uniforms.uSohlenRahmen = { value: sohle.rahmen };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
#ifdef USE_INSTANCING
attribute float aWurzel;
${sohle.glsl}
#endif`)
    .replace('void main() {', `void main() {
#ifdef USE_INSTANCING
  float wurzelHub = 0.;
  vec2 wurzelHang = vec2(0.);
  if (aWurzel > 0.) {
    vec2 ort = (instanceMatrix * vec4(position, 1.)).xz;
    float fuss = instanceMatrix[3].y;
    float faktor = aWurzel / instanceMatrix[1].y;
    vec2 hang;
    wurzelHub = (halmSohle(ort, fuss, hang) - fuss) * faktor;
    wurzelHang = vec2(dot(hang, instanceMatrix[0].xz), dot(hang, instanceMatrix[2].xz)) * faktor;
  }
#endif`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  transformed.y += wurzelHub;
#endif`);
  if (tiefe) return;
  shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef USE_INSTANCING
  objectNormal.xz -= wurzelHang * objectNormal.y;
  objectNormal = normalize(objectNormal);
#endif`);
  // REFERENZ_FOTOS §4, Picea roots. Braun in der Bodensenke,
  // darüber Moos in den Furchen desselben Rindenscans wie am Stamm.
  shader.uniforms.uWurzelerde = { value: new THREE.Color(PALETTE.stube.erde) };
  shader.fragmentShader = shader.fragmentShader
    .replace('uniform vec3 uRindeMoos;', 'uniform vec3 uRindeMoos;\nuniform vec3 uWurzelerde;')
    .replace('diffuseColor.rgb *= holzFarbe;', `
    float erdkontakt = 1. - smoothstep(0., .065, rHoehe);
    float winkel = erdkontakt * (1. - smoothstep(.12, .43, rindeScan.a));
    holzFarbe = mix(holzFarbe, mix(uRindeMoos, uWurzelerde, erdkontakt), winkel);
    diffuseColor.rgb *= holzFarbe;`);
}

/**
 * Standardmaterial mit Silhouettenlicht und optionalem Wind.
 *
 * `aWind` wird als Attribut erwartet. Fehlt es in der Geometrie, liefert WebGL 0 —
 * dann steht das Objekt still, und das ist genau das richtige Verhalten.
 */
export function baueWindMaterial(w: WindMaterialWerte, basis?: THREE.Material): {
  material: THREE.MeshStandardMaterial;
  /** Tiefenmaterial fuer Schatten mit denselben Loechern — nur mit `loecher`; als `customDepthMaterial` setzen. */
  tiefe?: THREE.MeshDepthMaterial;
  setzeZeit(t: number): void;
  setzeRand(farbe: THREE.Color, staerke: number): void;
  /** Gangstaerke 0…1 (D138) — nur mit `atmen`. */
  setzeGang(g: number): void;
  /** Laufzeitfarben je Slot (D146); `null` schaltet ab. Nur fuer Netze mit COLOR_0.a. */
  setzeRollen(farben: Partial<Record<RollenSlot, THREE.Color | string>> | null): void;
} {
  const zeit = { value: 0 };
  const randFarbe = { value: w.randFarbe.clone() };
  const randStaerke = { value: w.randStaerke * SAUM_FAKTOR };
  const randSchaerfe = { value: SAUM_SCHAERFE ?? w.randSchaerfe ?? 3.0 };
  const windAmp = { value: w.amplitude };
  const atmen = { value: w.atmen ? 1 : 0 };
  const gang = { value: 0 };
  const rollenAn = { value: 0 };
  const rollen = { value: Array.from({ length: 8 }, () => new THREE.Color(0, 0, 0)) };
  const rollenMaske = { value: new Float32Array(8) };
  const loecher = { value: w.loecher ?? 0 };
  const loecherSkala = { value: w.loecherSkala ?? 9 };
  const durchlass = { value: w.durchlass ?? 0 };
  const nahlaub = NAHLAUB_AN && (w.nahlaub ?? ((w.loecher ?? 0) > 0 || !!w.triebkarte));

  // Material.clone() kopiert userData, aber keine Shader-Hooks. Vor dem Klonen sichern.
  const hofKompilieren = basis?.userData.hofProbe ? basis.onBeforeCompile : null;
  const hofSchluessel = basis?.userData.hofProbe ? basis.customProgramCacheKey() : '';
  const material = basis instanceof THREE.MeshStandardMaterial
    ? (basis.clone() as THREE.MeshStandardMaterial)
    : new THREE.MeshStandardMaterial({
        vertexColors: true, flatShading: !w.fell, roughness: 0.95, metalness: 0,
      });

  // Eine gemeinsame Textur und UV für Sicht- und Schattenpass. glTF zählt v von oben,
  // der bereits im Spiel benutzte Atlas stellt seine untere Zeile bei v=0 bereit.
  const triebUv = (quelle: string) => quelle
    .replace('#include <common>', '#include <common>\nvarying vec2 vTriebUv;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriebUv = vec2(uv.x, 1. - uv.y);');
  material.onBeforeCompile = (shader, renderer) => {
    hofKompilieren?.call(material, shader, renderer);
    mitWindfeld(shader);
    shader.uniforms.uZeit = zeit;
    shader.uniforms.uRandFarbe = randFarbe;
    shader.uniforms.uRandStaerke = randStaerke;
    shader.uniforms.uRandSchaerfe = randSchaerfe;
    shader.uniforms.uWindAmp = windAmp;
    shader.uniforms.uAtmen = atmen;
    shader.uniforms.uGang = gang;
    if (w.trittTakt) {
      shader.uniforms.uTrittTakt = w.trittTakt;
      shader.vertexShader = 'uniform float uTrittTakt;\n' + shader.vertexShader;
    }
    shader.uniforms.uRollenAn = rollenAn;
    shader.uniforms.uRollen = rollen;
    shader.uniforms.uRollenMaske = rollenMaske;
    shader.uniforms.uLoecher = loecher;
    shader.uniforms.uLoecherSkala = loecherSkala;
    shader.uniforms.uDurchlass = durchlass;
    if (w.triebkarte) {
      shader.uniforms.uTriebkarte = { value: w.triebkarte };
      shader.vertexShader = triebUv(shader.vertexShader);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + TRIEB_PARS)
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (laubmaske > .5) diffuseColor.rgb = triebFarbe.rgb * (.80 + .35 * vInstanzVar);');
    } else if (w.bueschel) {
      shader.uniforms.uBueschel = { value: w.bueschel };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + BUESCHEL_PARS_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>' + BUESCHEL_FARBE_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + BUESCHEL_RAND_GLSL);
    }
    if (w.rinde === 'buche' || w.rinde === 'fichte') {
      const r = rindenArt(w.rinde);
      shader.uniforms.uRindeFarbe = r.farbe;
      shader.uniforms.uRindeNormal = r.normal;
      shader.uniforms.uRindeKachel = { value: new THREE.Vector2(...RINDE_KACHEL[w.rinde]) };
      shader.uniforms.uRindeWetter = { value: RINDE_WETTER };
      shader.uniforms.uRindeMoos = { value: RINDE_MOOS };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRindePos;\nvarying vec3 vRindeNormal;\nvarying vec3 vRindeWeltN;\nvarying mat3 vRindeZuSicht;')
        // Vor dem Wind: Modelllage in Ruhe, × Instanzskala = Weltmass.
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
float rSkala = length(instanceMatrix[0].xyz);
mat3 rInst = mat3(instanceMatrix) / rSkala;
#else
float rSkala = 1.0; mat3 rInst = mat3(1.0);
#endif
vRindePos = position * rSkala;
vRindeNormal = objectNormal;
vRindeZuSicht = normalMatrix * rInst;
vRindeWeltN = normalize(mat3(modelMatrix) * rInst * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + RINDE_ART_PARS_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>' + rindenFarbe(w.wildbirke))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + RINDE_ART_RAUHEIT_GLSL)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + RINDE_ART_RELIEF_GLSL);
    } else if (w.rinde) {
      shader.uniforms.uRinde = RINDE;
      shader.uniforms.uRindeMeter = { value: w.rindeMeter ?? 1 };
      if (w.rinde === 'ganz') shader.fragmentShader = '#define RINDE_GANZ\n' + shader.fragmentShader;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRindePos;\nvarying vec3 vRindeNormal;')
        // Vor dem Wind: Modelllage in Ruhe, sonst schwimmt die Rinde mit dem Ast.
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRindePos = position;\nvRindeNormal = objectNormal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + RINDE_PARS_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>' + RINDE_FARBE_GLSL)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + RINDE_RELIEF_GLSL);
    }
    if (w.ueberblend) {
      shader.uniforms.uUeberblend = w.ueberblend;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vUeberblendD;\nuniform vec2 uUeberblend;')
        // Hinter der vollständig abgegebenen Stufe erreicht kein Fragment das Bild.
        // Früh aussteigen, bevor Wind, Normalen, Schattenkoordinaten und Weltposition entstehen.
        // Der eigene Tiefenpass wirft den ursprünglichen Schatten weiter.
        .replace('void main() {', `void main() {
#ifdef USE_INSTANCING
  vUeberblendD = distance((modelMatrix * instanceMatrix[3]).xyz, cameraPosition);
  if (vUeberblendD >= uUeberblend.x) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
#else
  vUeberblendD = 0.0;
#endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vUeberblendD;\nuniform vec2 uUeberblend;' + UEBERBLEND_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float uf = smoothstep(uUeberblend.x - uUeberblend.y, uUeberblend.x, vUeberblendD); if (uf > 0.0 && ueberblendRaster() < uf) discard; }');
    }
    if (w.fuss) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float _fuss;\nvarying float vFuss;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuss = _fuss;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFuss;')
        // Fülllicht stark, Sonne schwach: Am Fuss fehlt vor allem der Himmel, Streiflicht kommt an.
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float f = smoothstep(0.0, 1.0, vFuss); reflectedLight.indirectDiffuse *= mix(0.25, 1.0, f); reflectedLight.directDiffuse *= mix(0.6, 1.0, f); }');
    }
    if (w.himmel) {
      shader.uniforms.uHimmel = HIMMEL_UNIFORM;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float _himmel;\nvarying float vHimmel;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHimmel = _himmel;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHimmel;\nuniform float uHimmel;')
        // Nach der AO-Karte: `indirectDiffuse` ist hier allein das Fülllicht (Hemisphäre); die Sonne
        // steckt in `directDiffuse` und bleibt, wie sie ist.
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(1.0, vHimmel, uHimmel);');
    }

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',
        // aWind ebenfalls nur bei Instanzen deklarieren: Ein Attribut, das die
        // Geometrie nicht liefert, ist auf manchen Treibern ein harter Fehler.
        '#include <common>\nuniform float uZeit;\nuniform float uWindAmp;\nuniform float uAtmen;\nuniform float uGang;\n'
        + 'uniform float uRollenAn;\nuniform vec3 uRollen[8];\nuniform float uRollenMaske[8];\nvarying vec3 vLoecherPos;\nvarying float vInstanzVar;\n'
        + '#ifdef USE_INSTANCING\nattribute float aWind;\n#endif')
      .replace('#include <color_vertex>', '#include <color_vertex>' + ROLLEN_GLSL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + WIND_GLSL + atmenGlsl(!!w.trittTakt))
      // Weltposition fuer die Loecher: nach allen Verschiebungen, vor der Projektion
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvLoecherPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\nvInstanzVar = fract(sin(dot((modelMatrix * instanceMatrix[3]).xz, vec2(12.9898, 78.233))) * 43758.5453);\n#else\nvLoecherPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvInstanzVar = 0.5;\n#endif');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',
        '#include <common>\nuniform vec3 uRandFarbe;\nuniform float uRandStaerke;\nuniform float uRandSchaerfe;\nuniform float uLoecher;\nuniform float uLoecherSkala;\nuniform float uDurchlass;\nvarying vec3 vLoecherPos;\nvarying float vInstanzVar;\n' + LAUB_RAUSCHEN_GLSL + LOCH_FUNKTION_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>' + (w.triebkarte ? '' : VARIATION_GLSL))
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + (w.triebkarte ? TRIEB_DECKUNG : LOECHER_GLSL) + (nahlaub ? nahlaubGlsl('laubmaske') : ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + RAND_GLSL + DURCHLASS_GLSL);
    if (w.wurzelsohle) mitWurzelsohle(shader, w.wurzelsohle, false);
  };
  const wurzelKey = w.wurzelsohle ? '-wurzel-' + w.wurzelsohle.schritt : '';
  material.customProgramCacheKey = () => wurzelKey + hofSchluessel + 'brachland-wind-rand-v18' + (w.trittTakt ? '-tritte' : '') + (w.himmel ? '-himmel' : '') + (w.rinde ? '-rinde' + (w.rinde === true ? '' : '-' + w.rinde) : '') + (w.ueberblend ? '-ueberblend' : '') + (w.fuss ? '-fuss' : '') + (w.triebkarte ? '-trieb' : w.bueschel ? '-bueschel-' + w.bueschel.uuid : '') + (nahlaub ? '-nahlaub' : '') + (w.wildbirke ? '-wildbirke' : '');
  if ((w.loecher ?? 0) > 0 || w.triebkarte) mitKameralaub(material, 'laubmaske');
  if (w.rinde === true || w.rinde === 'ganz') ladeRinde();

  // Tiefenmaterial mit denselben Loechern: sonst wirft eine Krone den Schatten eines vollen Klumpens
  let tiefe: THREE.MeshDepthMaterial | undefined;
  if ((w.loecher ?? 0) > 0) {
    tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    tiefe.vertexColors = true;
    tiefe.onBeforeCompile = (shader) => {
      if (w.triebkarte) {
        shader.uniforms.uTriebkarte = { value: w.triebkarte };
        shader.vertexShader = triebUv(shader.vertexShader);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + TRIEB_PARS);
      }
      shader.uniforms.uLoecher = loecher; shader.uniforms.uLoecherSkala = loecherSkala;
      mitWindfeld(shader);
      shader.uniforms.uZeit = zeit; shader.uniforms.uWindAmp = windAmp;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n#include <color_pars_vertex>\nvarying vec3 vLoecherPos;\nuniform float uZeit;\nuniform float uWindAmp;\n#ifdef USE_INSTANCING\nattribute float aWind;\n#endif')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#include <color_vertex>' + WIND_GLSL)
        .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvLoecherPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvLoecherPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n#include <color_pars_fragment>\nuniform float uLoecher;\nuniform float uLoecherSkala;\nvarying vec3 vLoecherPos;' + LOCH_FUNKTION_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + (w.triebkarte ? TRIEB_DECKUNG : LOECHER_GLSL));
      if (w.wurzelsohle) mitWurzelsohle(shader, w.wurzelsohle, true);
    };
    tiefe.customProgramCacheKey = () => wurzelKey + (w.triebkarte ? 'brachland-tiefe-trieb' : 'brachland-tiefe-loecher-v4');
  }

  return {
    material,
    tiefe,
    setzeZeit: (t) => { zeit.value = t; },
    setzeRand: (farbe, staerke) => { randFarbe.value.copy(farbe); randStaerke.value = staerke * SAUM_FAKTOR; },
    setzeGang: (g) => { gang.value = g; },
    setzeRollen: (farben) => {
      rollenMaske.value.fill(0);
      if (!farben) { rollenAn.value = 0; return; }
      let eine = false;
      ROLLEN_SLOTS.forEach((slot, i) => {
        const f = farben[slot];
        if (f === undefined) return;
        rollen.value[i].set(f); rollenMaske.value[i] = 1; eine = true;
      });
      rollenAn.value = eine ? 1 : 0;
    },
  };
}

/**
 * Setzt das Windattribut aus der Höhe.
 *
 * Für alles, was keine eigene Zuordnung mitbringt (Büsche, Grasbüschel): unten
 * starr, oben beweglich, quadratisch dazwischen. Ein Busch biegt sich am Trieb, nicht
 * am Wurzelhals.
 */
export function windAusHoehe(g: THREE.BufferGeometry, hoehe: number): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const wind = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / Math.max(0.001, hoehe)));
    wind[i] = t * t;
  }
  g.setAttribute('aWind', new THREE.BufferAttribute(wind, 1));
  return g;
}
