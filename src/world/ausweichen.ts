/**
 * BRACHLAND — Pflanzen weichen der Spielfigur aus (D1206, D1207), Schalter `?ausweichen=1`, Vorgabe aus.
 *
 * Zwei Wege, beide nur Bild (Kollision und Spielregeln kennen sie nicht):
 * - Gras: eine Trittkarte um die Figur (128 x 128 Zellen zu 12,5 cm, wandert rasterfest mit). Wo die Füsse waren,
 *   stehen Richtung, Stärke, Zeitpunkt und Fusshöhe; die Halme legen sich in Laufrichtung und stehen über
 *   `trittzeit_s` wieder auf. Die CPU stempelt nur um die Füsse, gekippt wird im Vertex-Shader.
 * - Farn, Büsche, Blumen: eine kurze Spur aus Punkten; die Triebe geben nach und federn kurz nach.
 *
 * Abweichung von der Wirklichkeit (D398): Niedergetretenes Gras bliebe oft Stunden liegen, hier steht es in unter
 * einer Minute wieder; die Karte reicht rund 8 m um die Figur und wird nicht gespeichert. Halme werden gekippt,
 * nicht geknickt, ihre Länge bleibt erhalten. Tiere und Gegner können später eigene Stempel beisteuern.
 */
import * as THREE from 'three';
import WERTE_ROH from '../../content/ausweichen.json';
import type { Ausweichen } from '../data/schema.js';

/** Geprüft von `npm run validate`. */
export const AUSWEICH_WERTE = WERTE_ROH as Ausweichen;
export type AusweichArt = keyof Ausweichen['pflanzen'];

/** `an` ist für die Tests veränderlich; im Spiel steht es beim Laden fest. */
export const AUSWEICHEN = {
  an: typeof location !== 'undefined' && new URLSearchParams(location.search).get('ausweichen') === '1',
};

export const SPUR_PUNKTE = 5;
/** Unter diesem Weg gilt die Figur als stehend. */
const MINDESTWEG = .06;
/** Ein weiterer Satz in einem Bild ist eine Versetzung, keine Bewegung. */
const SPRUNGWEITE = 4;

const weich = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Wie stark ein Ort noch gedrückt ist, `alter` Sekunden nachdem die Figur ihn verlassen hat. */
export function abklingen(alter: number, rueckstellzeit: number): number {
  return 1 - weich(0, rueckstellzeit, alter);
}

export interface Spurpunkt { x: number; y: number; z: number; gewicht: number }
interface Ort { x: number; y: number; z: number; alter: number }

/** Die letzten Orte der Füsse. Punkt 0 ist immer die Figur selbst, danach vom jüngsten zum ältesten. */
export function baueSpur(rueckstellzeit = AUSWEICH_WERTE.rueckstellzeit_s) {
  // Sechs volle Takte zwischen Eintrag und Verdrängung: Der verdrängte Punkt hat dann sicher kein Gewicht mehr.
  const takt = rueckstellzeit / (SPUR_PUNKTE - 2);
  const alt: Ort[] = [];
  let seit = 0;
  const jetzt: Ort = { x: 0, y: 0, z: 0, alter: 0 };
  return {
    schritt(dt: number, x: number, y: number, z: number): void {
      if (Math.hypot(x - jetzt.x, z - jetzt.z) > SPRUNGWEITE) alt.length = 0;
      jetzt.x = x; jetzt.y = y; jetzt.z = z;
      seit += dt;
      for (const p of alt) p.alter += dt;
      const letzter = alt[0];
      if (!letzter) { alt.unshift({ x, y, z, alter: 0 }); seit = 0; return; }
      const weg = Math.hypot(x - letzter.x, y - letzter.y, z - letzter.z);
      // Im Stand altert der jüngste Punkt nicht, sonst richtete sich die Stelle beim Losgehen auf einen Schlag auf.
      if (weg < MINDESTWEG) letzter.alter = 0;
      else if (seit >= takt) {
        alt.unshift({ x, y, z, alter: 0 });
        alt.length = Math.min(alt.length, SPUR_PUNKTE - 1);
        seit = 0;
      }
    },
    /** Immer genau `SPUR_PUNKTE` Einträge; fehlende liegen gewichtslos auf dem ältesten. */
    punkte(): Spurpunkt[] {
      const liste: Spurpunkt[] = [{ x: jetzt.x, y: jetzt.y, z: jetzt.z, gewicht: 1 }];
      for (const p of alt) liste.push({ x: p.x, y: p.y, z: p.z, gewicht: abklingen(p.alter, rueckstellzeit) });
      while (liste.length < SPUR_PUNKTE) liste.push({ ...liste[liste.length - 1]!, gewicht: 0 });
      return liste;
    },
  };
}

/**
 * Halm oder Trieb um die Wurzel kippen: `rel` ist der Punkt relativ zum Fuss, `schubX/Z` der seitliche Anteil der Länge.
 * Der Abstand zum Fuss bleibt gleich, und die Spitze taucht nicht in den Boden. Dieselbe Rechnung steht im GLSL.
 */
export function neige(rel: readonly [number, number, number], schubX: number, schubZ: number): [number, number, number] {
  const laenge = Math.hypot(...rel);
  let x = rel[0] + schubX * laenge, z = rel[2] + schubZ * laenge;
  const quer = Math.hypot(x, z), grenze = laenge * .97;
  if (quer > grenze) { x *= grenze / quer; z *= grenze / quer; }
  return [x, Math.sqrt(Math.max(0, laenge * laenge - x * x - z * z)), z];
}

export const KARTE_ZELLEN = 128;
export const KARTE_ZELLE_M = .125;
/** Höher über dem Boden gilt die Figur als in der Luft. */
const LUFT_M = .35;
/** Erst nach diesem Weg neu stempeln: Jeder Stempel lädt die Karte neu, und bis dahin drücken die Füsse selbst. */
const STEMPELWEG_M = .4;
/** Das Fenster wandert in Blöcken (8 Zellen = 1 m): Jede Verschiebung lädt die Karte neu auf die Grafikkarte. */
const BLOCK = 8;

/** Wie fest ein Stempel noch liegt, `alter` Sekunden nach dem Tritt. */
export function liegtNoch(alter: number, trittzeit = AUSWEICH_WERTE.trittzeit_s): number {
  return 1 - weich(.1 * trittzeit, trittzeit, alter);
}

const korn = (x: number, z: number): number => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };

/**
 * Trittkarte: je Zelle (Richtung x, Richtung z, Zeitpunkt, Fusshöhe), die Länge der Richtung ist die Stärke.
 * Die Zellen liegen ringförmig (Weltzelle modulo Kantenlänge); was aus dem Fenster fällt, wird gelöscht.
 */
export function baueTrittkarte() {
  const n = KARTE_ZELLEN, halb = n / 2;
  const daten = new Float32Array(n * n * 4);
  const textur = new THREE.DataTexture(daten, n, n, THREE.RGBAFormat, THREE.FloatType);
  textur.magFilter = textur.minFilter = THREE.NearestFilter;
  textur.needsUpdate = true;
  const ring = (i: number): number => ((i % n) + n) % n;
  let mitteX = NaN, mitteZ = NaN, zuletzt: { x: number; z: number } | undefined, luft = false;

  function fenster(x: number, z: number): void {
    const cx = (Math.floor(x / (KARTE_ZELLE_M * BLOCK)) + .5) * BLOCK, cz = (Math.floor(z / (KARTE_ZELLE_M * BLOCK)) + .5) * BLOCK;
    if (cx === mitteX && cz === mitteZ) return;
    if (!(Math.abs(cx - mitteX) < n && Math.abs(cz - mitteZ) < n)) daten.fill(0);
    else {
      for (let i = Math.min(cx, mitteX); i < Math.max(cx, mitteX); i++) {
        const spalte = ring(i + (cx > mitteX ? halb : -halb));
        for (let r = 0; r < n; r++) daten.fill(0, (r * n + spalte) * 4, (r * n + spalte + 1) * 4);
      }
      for (let i = Math.min(cz, mitteZ); i < Math.max(cz, mitteZ); i++) {
        const reihe = ring(i + (cz > mitteZ ? halb : -halb));
        daten.fill(0, reihe * n * 4, (reihe + 1) * n * 4);
      }
    }
    mitteX = cx; mitteZ = cz; textur.needsUpdate = true;
  }

  /** Von a nach b niederdrücken; ohne Weg (Aufsprung) strahlt die Richtung vom Punkt aus. */
  function druecke(t: number, ax: number, az: number, bx: number, bz: number, y: number, radius: number): void {
    const dx = bx - ax, dz = bz - az, weg = Math.hypot(dx, dz), rand = radius * 1.25;
    for (let iz = Math.floor((Math.min(az, bz) - rand) / KARTE_ZELLE_M); iz <= Math.floor((Math.max(az, bz) + rand) / KARTE_ZELLE_M); iz++)
      for (let ix = Math.floor((Math.min(ax, bx) - rand) / KARTE_ZELLE_M); ix <= Math.floor((Math.max(ax, bx) + rand) / KARTE_ZELLE_M); ix++) {
        const px = (ix + .5) * KARTE_ZELLE_M, pz = (iz + .5) * KARTE_ZELLE_M;
        const u = weg > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (weg * weg))) : 0;
        const qx = px - ax - dx * u, qz = pz - az - dz * u, d = Math.hypot(qx, qz);
        const k = korn(ix, iz), r = radius * (.75 + .5 * k), s = 1 - weich(.55 * r, r, d);
        if (s <= .05) continue;
        // In Gehrichtung, etwas nach aussen und je Zelle leicht verdreht: kein Lineal und kein Zirkel.
        const aussen = weg > 0 ? .45 : 1, dreh = (korn(iz, ix) - .5) * .9;
        let rx = (weg > 0 ? dx / weg : 0) + aussen * qx / Math.max(d, .06), rz = (weg > 0 ? dz / weg : 0) + aussen * qz / Math.max(d, .06);
        [rx, rz] = [rx * Math.cos(dreh) - rz * Math.sin(dreh), rx * Math.sin(dreh) + rz * Math.cos(dreh)];
        const l = Math.hypot(rx, rz) || 1, o = (ring(iz) * n + ring(ix)) * 4;
        const alt = Math.hypot(daten[o]!, daten[o + 1]!) * liegtNoch(t - daten[o + 2]!);
        if (s < .8 * alt) continue;
        const staerke = Math.max(s, alt);
        daten[o] = rx / l * staerke; daten[o + 1] = rz / l * staerke; daten[o + 2] = t; daten[o + 3] = y;
        textur.needsUpdate = true;
      }
  }

  return {
    daten, textur,
    /** Druck an einem Ort wie im Shader (ohne Höhe): für Tests. */
    staerke(t: number, x: number, z: number): number {
      const o = (ring(Math.floor(z / KARTE_ZELLE_M)) * n + ring(Math.floor(x / KARTE_ZELLE_M))) * 4;
      return Math.hypot(daten[o]!, daten[o + 1]!) * liegtNoch(t - daten[o + 2]!);
    },
    schritt(t: number, x: number, y: number, z: number, boden?: number): void {
      fenster(x, z);
      if (boden !== undefined && y - boden > LUFT_M) { luft = true; zuletzt = undefined; return; }
      const r = AUSWEICH_WERTE.trittradius_m;
      if (luft) { luft = false; druecke(t, x, z, x, z, y, r * 1.7); zuletzt = { x, z }; return; }
      if (!zuletzt || Math.hypot(x - zuletzt.x, z - zuletzt.z) > SPRUNGWEITE) { zuletzt = { x, z }; return; }
      if (Math.hypot(x - zuletzt.x, z - zuletzt.z) < STEMPELWEG_M) return;
      druecke(t, zuletzt.x, zuletzt.z, x, z, y, r);
      zuletzt = { x, z };
    },
  };
}

const karte = baueTrittkarte();

/** Uniforms aller Pflanzenmaterialien. `uAusweichKreis` (Mitte, Radius) erspart allen übrigen Pflanzen die Schleife. */
export const AUSWEICH_UNIFORM = {
  uAusweichSpur: { value: Array.from({ length: SPUR_PUNKTE }, () => new THREE.Vector4()) },
  uAusweichKreis: { value: new THREE.Vector3(0, 0, -1) },
  uTrittKarte: { value: karte.textur },
  /** Füsse der Figur; w = 0, solange noch kein Ort bekannt ist. */
  uTrittFigur: { value: new THREE.Vector4() },
  uTrittZeit: { value: 0 },
  /** Radius an den Füssen, Neigung kurzer und langer Halme, Lichtanteil. */
  uTrittWerte: { value: new THREE.Vector4(AUSWEICH_WERTE.radius_m, AUSWEICH_WERTE.neigung_kurz, AUSWEICH_WERTE.neigung_lang, AUSWEICH_WERTE.licht) },
  /** Farbfaktor liegender Halme, die vom Betrachter weg bzw. zu ihm hin liegen. */
  uTrittTon: { value: new THREE.Vector3(...AUSWEICH_WERTE.liegeton_weg) },
  uTrittTonHin: { value: new THREE.Vector3(...AUSWEICH_WERTE.liegeton_hin) },
};

const spur = baueSpur();

/** Je Bild mit dem Ort der Füsse. */
export function ausweichSchritt(
  dt: number, ort: { x: number; y: number; z: number } | undefined, ziel = spur, uniforms = AUSWEICH_UNIFORM,
  boden?: number, tritte = karte,
): void {
  if (!ort) return;
  const t = uniforms.uTrittZeit.value += dt;
  tritte.schritt(t, ort.x, ort.y, ort.z, boden);
  uniforms.uTrittFigur.value.set(ort.x, ort.y, ort.z, 1);
  ziel.schritt(dt, ort.x, ort.y, ort.z);
  const punkte = ziel.punkte();
  punkte.forEach((p, i) => uniforms.uAusweichSpur.value[i]!.set(p.x, p.y, p.z, p.gewicht));
  // Mitte der Spur statt Figur: beim Rennen liegt alles hinter ihr, ein Kreis um die Füsse wäre doppelt so gross.
  const wirksam = punkte.filter(p => p.gewicht > 0);
  let links = ort.x, rechts = ort.x, hinten = ort.z, vorn = ort.z;
  for (const p of wirksam) { links = Math.min(links, p.x); rechts = Math.max(rechts, p.x); hinten = Math.min(hinten, p.z); vorn = Math.max(vorn, p.z); }
  const x = (links + rechts) / 2, z = (hinten + vorn) / 2;
  let weit = 0;
  for (const p of wirksam) weit = Math.max(weit, Math.hypot(p.x - x, p.z - z));
  uniforms.uAusweichKreis.value.set(x, z, weit + Math.max(AUSWEICH_WERTE.radius_m, AUSWEICH_WERTE.strauchradius_m));
}

const zahl = (n: number): string => n.toFixed(3);

/** Schub aus der Spur an einer Stelle. `unten`/`oben` begrenzen die Höhe, `radius` den Abstand. */
const SCHUB_GLSL = /* glsl */ `
uniform vec4 uAusweichSpur[${SPUR_PUNKTE}];
uniform vec3 uAusweichKreis;
uniform float uTrittZeit;
/** Zeitgewicht des stärksten Punkts: 1, solange die Figur da ist. */
float ausweichFrisch = 0.0;
vec2 ausweichSchub(vec3 ort, float radius, float spitze, float tiefe) {
  vec2 summe = vec2(0.0);
  float gewicht = 0.0, hoechst = 0.0;
  for (int i = 0; i < ${SPUR_PUNKTE - 1}; i++) {
    vec4 a = uAusweichSpur[i], b = uAusweichSpur[i + 1];
    vec2 ab = b.xz - a.xz;
    vec4 p = mix(a, b, clamp(dot(ort.xz - a.xz, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0));
    vec2 weg = ort.xz - p.xz;
    float d = length(weg);
    float w = p.w * (1.0 - smoothstep(0.45 * radius, radius, d));
    // Füsse über der Spitze: nichts. Pflanze über dem Kopf (anderes Stockwerk): nichts.
    w *= smoothstep(0.0, tiefe, spitze - p.y) * (1.0 - smoothstep(${zahl(AUSWEICH_WERTE.figurhoehe_m - .3)}, ${zahl(AUSWEICH_WERTE.figurhoehe_m)}, ort.y - p.y));
    summe += weg / max(d, 0.08) * w;
    gewicht += w;
    if (w > hoechst) { hoechst = w; ausweichFrisch = p.w; }
  }
  return summe / max(gewicht, 1e-4) * hoechst;
}
`;

/**
 * Vertexshader-Teile des Grasteppichs. Gelesen werden die Trittkarte (bleibende Spur) und die Füsse (Druck, solange
 * die Figur da ist). Die kleine Streuung der Wurzel verwischt das Kartenraster.
 */
export const AUSWEICH_GRAS_KOPF = /* glsl */ `
uniform highp sampler2D uTrittKarte;
uniform vec4 uTrittFigur;
uniform float uTrittZeit;
uniform vec4 uTrittWerte;
uniform vec3 uTrittTon;
uniform vec3 uTrittTonHin;
float ausweichSicht = 0.0;
float ausweichLage = 0.0;
vec2 ausweichRichtung = vec2(0.0);
vec3 ausweichHalm(vec3 halm, vec3 fuss, vec3 wurzel, float hoehe) {
  vec2 weg = wurzel.xz - uTrittFigur.xz;
  float fern = max(abs(weg.x), abs(weg.y));
  if (uTrittFigur.w == 0.0 || fern > 7.2) return halm;
  vec2 streu = fract(sin(vec2(dot(wurzel.xz, vec2(12.9898, 78.233)), dot(wurzel.xz, vec2(39.346, 11.135)))) * 43758.5453) - 0.5;
  vec2 stelle = wurzel.xz + 0.14 * streu;
  float spitze = wurzel.y + hoehe, tiefe = max(0.5 * hoehe, 0.05);
  vec4 tritt = texelFetch(uTrittKarte, ivec2(mod(floor(stelle / ${zahl(KARTE_ZELLE_M)}), ${KARTE_ZELLEN.toFixed(1)})), 0);
  float liegt = length(tritt.xy);
  vec2 spur = vec2(0.0);
  if (liegt > 0.0) {
    float w = (1.0 - smoothstep(${zahl(.1 * AUSWEICH_WERTE.trittzeit_s)}, ${zahl(AUSWEICH_WERTE.trittzeit_s)}, uTrittZeit - tritt.z))
      * smoothstep(0.0, tiefe, spitze - tritt.w) * (1.0 - smoothstep(6.0, 7.2, fern));
    spur = tritt.xy * w;
  }
  vec2 zu = stelle - uTrittFigur.xz;
  float d = length(zu);
  float nah = (1.0 - smoothstep(0.35 * uTrittWerte.x, uTrittWerte.x, d))
    * smoothstep(0.0, tiefe, spitze - uTrittFigur.y) * (1.0 - smoothstep(${zahl(AUSWEICH_WERTE.figurhoehe_m - .3)}, ${zahl(AUSWEICH_WERTE.figurhoehe_m)}, wurzel.y - uTrittFigur.y));
  vec2 druck = spur * (1.0 - nah) + zu / max(d, 0.08) * nah;
  float k = min(1.0, length(druck));
  if (k <= 0.001) return halm;
  ausweichRichtung = druck / length(druck);
  ausweichSicht = dot(ausweichRichtung, normalize(wurzel.xz - cameraPosition.xz + vec2(1e-4)));
  // Kurzer Rasen gibt nur flach nach, hohe Halme legen sich um.
  ausweichLage = k * mix(uTrittWerte.y, uTrittWerte.z, smoothstep(0.1, 0.5, hoehe));
  vec3 rel = halm - fuss;
  float laenge = length(rel);
  vec2 quer = mix(rel.xz, ausweichRichtung * 0.96 * laenge, ausweichLage);
  float q = length(quer);
  if (q > 0.96 * laenge) quer *= 0.96 * laenge / q;
  return fuss + vec3(quer.x, sqrt(max(0.0, laenge * laenge - dot(quer, quer))), quer.y);
}
`;

/**
 * Licht folgt der Biegung: Ein liegender Halm kippt seine Normale in Liegerichtung. Vom Betrachter weg gelegtes Gras
 * zeigt die glänzende Breitseite und wirkt hell, zu ihm hin gelegtes zeigt Spitzen und Schatten und wirkt dunkler —
 * wie Fahrspuren in einer Wiese. Steht nach Normale und Farbe.
 */
export const AUSWEICH_GRAS_LICHT = /* glsl */ `
  {
    float um = ausweichLage * uTrittWerte.w;
    objectNormal = normalize(mix(objectNormal, vec3(ausweichRichtung.x * 0.25, 0.97, ausweichRichtung.y * 0.25), min(um, 1.0)));
    vHalmFarbe *= mix(vec3(1.0), mix(uTrittTonHin, uTrittTon, smoothstep(-1.0, 0.6, ausweichSicht)), um);
  }
`;

/** Aufruf im Grasteppich, nach `halmPos`; `ach`, `ort`, `boden`, `breite` und `hoehe` sind die Namen dort. */
export const AUSWEICH_GRAS_AUFRUF = /* glsl */ `
  halmPos = ausweichHalm(halmPos, vec3(ort.x + ach.x * position.x * breite, boden.r, ort.y + ach.y * position.x * breite),
                         vec3(ort.x, boden.r, ort.y), hoehe);`;

/** Instanzierte Pflanzen (Windmaterial): Kopf je Vertexshader, der Körper folgt nach dem Wind. */
export const AUSWEICH_PFLANZE_KOPF = SCHUB_GLSL;
export function ausweichPflanzeGlsl(art: AusweichArt): string {
  const p = AUSWEICH_WERTE.pflanzen[art];
  return /* glsl */ `
  #ifdef USE_INSTANCING
  {
    mat4 lage = modelMatrix * instanceMatrix;
    vec2 weit = lage[3].xz - uAusweichKreis.xy;
    float reich = uAusweichKreis.z + 2.0;
    if (dot(weit, weit) < reich * reich) {
      mat3 m = mat3(lage);
      vec3 rel = m * transformed;
      float weichheit = smoothstep(${zahl(p.starr_m)}, ${zahl(p.weich_m)}, length(vec3(rel.x, rel.y * ${zahl(p.hochanteil)}, rel.z)));
      // Den Druck auf halbem Weg zur Wurzel ablesen: Ein Wedel oder Zweig dreht sich so als Ganzes, statt zu verschmieren.
      vec3 stelle = lage[3].xyz + rel * vec3(0.5, 1.0, 0.5);
      vec2 schub = ausweichSchub(stelle, ${zahl(AUSWEICH_WERTE.strauchradius_m)}, stelle.y + 0.1, 0.25) * weichheit * ${zahl(p.weg_m)};
      // Nachfedern: nur während des Aufrichtens, im Stand und in Ruhe null.
      schub *= 1.0 + 0.45 * sin(uTrittZeit * 11.0 + lage[3].x * 3.1) * 4.0 * ausweichFrisch * (1.0 - ausweichFrisch);
      // Höchstens rund 45 Grad um den Wurzelhals.
      schub *= min(1.0, 0.85 * length(rel) / max(length(schub), 1e-4));
      if (schub != vec2(0.0)) {
        // Gleiche Länge vom Wurzelhals: Der Trieb dreht sich weg und sinkt, er dehnt sich nicht.
        vec3 neu = vec3(rel.x + schub.x, rel.y, rel.z + schub.y);
        neu *= length(rel) / max(length(neu), 1e-4);
        transformed = (neu * m) / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
      }
    }
  }
  #endif
`;
}
