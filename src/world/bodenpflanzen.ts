/**
 * BRACHLAND — Bodenpflanzen als gebackene Karten (D366): Waldboden in Schichten wie im verwilderten Wald.
 *
 * Unten liegt die Streu (`streukarten.ts`, unter der Krone geschlossen), darüber stehen hier die kleinen Pflanzen:
 * Sauerklee, Waldmeister, Kräuter und Keimlinge, Moospolster als flache Felder (1 × 1 m, von oben gebacken), junge
 * Brombeeren, Jungbuchen, Jungfichten und Waldmeister-Büschel als gekreuzte Karten (0,8 × 0,8 m, von der Seite).
 * Gebacken in Blender (`tools/bodenkarten.py`), Grössen aus `content/massstab.json` (`messung: boden`), Kantenlänge
 * und gemessene Höhe je Kachel in `public/material/boden-karten.json`.
 *
 * Verteilung je Meter-Zelle aus dem Seed der Zelle (erzeugt, nicht gespeichert) nach
 * - **Biom**: Wald voll, Gebüsch mit mehr Brombeere, Moor nur Moos; Wiese, Siedlung, Wasser frei.
 * - **Licht**: Schatten aus der Nähe zum nächsten Kronenrand (`naechsteKrone`). Im tiefen Schatten Sauerklee,
 *   Waldmeister (unter Laub) und Moos, im Halbschatten Keimlinge und Jungwuchs, am Kronenrand und in Lücken Brombeere.
 * - **Gelände**: Moos auf Erhebungen (Befund Foto: 50–60 % auf Buckeln und Wurzelanläufen).
 * - **Farn**: wo ein Farnbestand steht (`farnBestand`, D216), tritt der übrige Unterwuchs zurück — kein Doppeln.
 * Gezeichnet wird nur im Nahbereich (`BODEN_NAH`), zum Rand hin schrumpfen die Pflanzen im Shader auf null.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import KARTEN from '../../public/material/boden-karten.json';
import wild from '../../content/wildwuchs.json';
import { wiesengrasTextur } from './grashorst.js';
import { mitKameralaub } from './kameralaub.js';
import { SAUM_MAX, type Saumzelle } from './brachensaum.js';
import type { Biom } from './osm.js';
import { farnBestand, type WegTest } from './props.js';
import { haeufung, kronenDeckung, naechsteKrone, type BaumRaster } from './streukarten.js';
import { PFLANZENLICHT_AN } from './echt.js';
import { kachelGeometrie, kartenMaterial } from './efeukarten.js';
import { mitDurchlicht } from './ortlicht.js';

/** Radius, in dem Bodenpflanzen stehen; ab 75 % davon schrumpfen sie zum Rand hin. */
export const BODEN_NAH = 40;

/** Kacheln der beiden Atlanten (Reihenfolge wie `tools/bodenkarten.py`). */
export const FLACH = { sauerklee: 0, moos: 1, waldmeister: 2, kraeuter: 3 } as const;
export const BUSCH = { waldmeister: 0, brombeere: 1, buche: 2, fichte: 3 } as const;

/** Kantenlänge und gebackene Pflanzenhöhe je Kachel (Meter, bei Instanzskalierung 1). */
export const KACHELN = KARTEN as { bodenflach: KachelInfo[]; bodenbusch: KachelInfo[] };
export interface KachelInfo { kachel: number; name: string; kante: number; hoehe: number }

/** Biomfaktor für den Unterwuchs; fehlende Biome tragen keinen. */
const BIOM: Partial<Record<Biom, { flach: number; busch: number; brombeere: number; nurMoos?: boolean }>> = {
  wald: { flach: 1, busch: 1, brombeere: 1 },
  gebuesch: { flach: 0.6, busch: 0.8, brombeere: 2.2 },
  moor: { flach: 0.5, busch: 0, brombeere: 0, nurMoos: true },
};

/** Ganzzahl-Hash einer Zelle — dieselbe Zelle gibt immer dieselben Pflanzen. */
function zellHash(ix: number, iz: number, salz: number): number {
  let h = (ix * 73856093) ^ (iz * 19349663) ^ (salz * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Instanzmatrizen: `flach[kachel]` (liegende Felder) und `busch[kachel]` (stehende Büschel). */
export interface BodenMatrizen { flach: THREE.Matrix4[][]; busch: THREE.Matrix4[][] }

/** Glatte Stufe zwischen `a` und `b`. */
function glatt(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Gewichte auf höchstens 0,95 Summe kürzen — ein Wurf darf auch leer ausgehen. */
function deckeln(g: number[]): number[] {
  const summe = g.reduce((a, b) => a + b, 0);
  return summe > 0.95 ? g.map(v => v * 0.95 / summe) : g;
}

/** Wählt aus gewichteten Möglichkeiten eine (oder keine, wenn der Wurf über der Summe liegt). */
function waehle(wurf: number, gewichte: readonly number[]): number {
  let summe = 0;
  for (let i = 0; i < gewichte.length; i++) { summe += gewichte[i]; if (wurf < summe) return i; }
  return -1;
}

/** Nur Zellen im aktuellen Suchquadrat behalten. Gespeichert werden die unveränderten
 * Matrizen der ortsfesten Saat. Die Auswahl im Kreis und die Zeichenreihenfolge bleiben gleich. */
type Zellpflanze = { art: keyof BodenMatrizen; kachel: number; matrix: THREE.Matrix4 };
export type BodenpflanzenCache = Map<number, Map<number, Zellpflanze[]>>;

/** D1083: Jungfichten und Brombeeren wuchsen aus Straßen und Radspuren; gemieden war nur der Trittpfad. */
export const pflanzensperre = (aufWeg: Pick<WegTest, 'zurWegkante'> & ((x: number, z: number) => boolean), tritt?: (x: number, z: number) => number) =>
  // `aufWeg` allein schließt den Pflegestreifen am Haus ein; am Wegsaum soll es weiter wachsen.
  (x: number, z: number): number => (aufWeg.zurWegkante ? aufWeg.zurWegkante(x, z) < .15 : aufWeg(x, z)) ? 1 : tritt?.(x, z) ?? 0;

// D573. Die sichtbare Auswahl bleibt synchron. Der Vorlauf berechnet nur
// fehlende Zellen im nächsten Rand und erzeugt keine zusätzlichen Instanzen.
export function bodenMatrizen(
  mx: number, mz: number, radius: number,
  hoeheAn: (x: number, z: number) => number, biomAn: (x: number, z: number) => Biom,
  baeume: BaumRaster, cache?: BodenpflanzenCache, tritt?: (x: number, z: number) => number,
): BodenMatrizen {
  const lauf = pflanzenfeld(mx,mz,radius,hoeheAn,biomAn,baeume,cache,tritt);
  let wert = lauf.next();
  while (!wert.done) wert = lauf.next();
  return wert.value;
}

type BewachseneZelle = { x: number; z: number; pflanzen: Zellpflanze[] };
export type BodenVorrat = { x: number; z: number; radius: number; zellen: BewachseneZelle[] };

/** Exakt derselbe Kreistest wie beim Aufbau, aber nur über bewachsene Zellen.
 * Beim Versetzen oder unfertigem Vorlauf wird der Kreis synchron ergänzt. */
export function ausVorrat(vorrat: BodenVorrat | undefined, mx: number, mz: number, radius: number): BodenMatrizen | undefined {
  if (!vorrat || Math.hypot(mx - vorrat.x, mz - vorrat.z) + radius > vorrat.radius) return;
  const ergebnis: BodenMatrizen = { flach: [[], [], [], []], busch: [[], [], [], []] };
  for (const zelle of vorrat.zellen) {
    if ((zelle.x - mx) ** 2 + (zelle.z - mz) ** 2 > radius * radius) continue;
    for (const pflanze of zelle.pflanzen) ergebnis[pflanze.art][pflanze.kachel].push(pflanze.matrix);
  }
  return ergebnis;
}

export function* bodenVorlauf(mx: number, mz: number, radius: number,
  hoeheAn: (x: number, z: number) => number, biomAn: (x: number, z: number) => Biom,
  baeume: BaumRaster, cache: BodenpflanzenCache, tritt?: (x: number, z: number) => number,
): Generator<void, BodenVorrat> {
  const zellen: BewachseneZelle[] = [];
  yield* pflanzenfeld(mx, mz, radius, hoeheAn, biomAn, baeume, cache, tritt, zellen);
  return {x: mx, z: mz, radius, zellen};
}

export function* pflanzenfeld(
  mx: number, mz: number, radius: number,
  hoeheAn: (x: number, z: number) => number, biomAn: (x: number, z: number) => Biom,
  baeume: BaumRaster, cache?: BodenpflanzenCache, tritt?: (x: number, z: number) => number,
  vorlauf?: BewachseneZelle[],
): Generator<void, BodenMatrizen> {
  const flach: THREE.Matrix4[][] = [[], [], [], []], busch: THREE.Matrix4[][] = [[], [], [], []];
  const z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), q = new THREE.Quaternion(), dreh = new THREE.Quaternion();
  const p = new THREE.Vector3(), s = new THREE.Vector3(), y = new THREE.Vector3(0, 1, 0);
  const x0 = Math.floor(mx - radius), x1 = Math.ceil(mx + radius), z0 = Math.floor(mz - radius), z1 = Math.ceil(mz + radius);
  const ergebnis = { flach, busch };
  let schritt = 0;
  if (cache) for (const [ix, zeile] of cache) {
    if (ix < x0 || ix > x1) cache.delete(ix);
    else for (const iz of zeile.keys()) {
      if (baeume.brache && ++schritt % 16 === 0) yield;
      if (iz < z0 || iz > z1) zeile.delete(iz);
    }
  }
  for (let ix = x0; ix <= x1; ix++) {
    if (vorlauf && (ix - x0) % 2 === 1) yield;
    let zeile = cache?.get(ix);
    if (cache && !zeile) { zeile = new Map(); cache.set(ix, zeile); }
    for (let iz = z0; iz <= z1; iz++) {
      if (baeume.brache && ++schritt % 16 === 0) yield;
      let h = zellHash(ix, iz, 366);
      const wurf = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
      const x = ix + wurf(), zz = iz + wurf();
      if ((x - mx) ** 2 + (zz - mz) ** 2 > radius * radius) continue;
      const vorhanden = zeile?.get(iz);
      if (vorhanden) {
        if (vorlauf) {
          if (vorhanden.length) vorlauf.push({ x, z: zz, pflanzen: vorhanden });
          continue;
        }
        for (const pflanze of vorhanden) ergebnis[pflanze.art][pflanze.kachel].push(pflanze.matrix);
        continue;
      }
      const neu: Zellpflanze[] | undefined = zeile ? [] : undefined;
      if (neu) zeile!.set(iz, neu);
      const regel = BIOM[biomAn(x, zz)];
      if (!regel) continue;
      const krone = naechsteKrone(baeume, x, zz);
      // Schatten: unter der Krone voll, am Rand über 1,5 m auslaufend; in Lücken bis 6 m vom Rand noch Halbschatten.
      const schatten = krone ? Math.max(kronenDeckung(krone.rand), 0.5 * (1 - Math.min(1, Math.max(0, krone.rand) / 6))) : 0;
      const licht = 1 - schatten, nadel = krone?.nadel ?? false;
      const farn = 1 - 0.75 * farnBestand(x, zz);
      const hier = hoeheAn(x, zz);
      // Erhebung: Höhe gegen das Mittel im 1,5-m-Kreuz (Buckel, Wurzelanlauf).
      const buckel = hier - (hoeheAn(x - 1.5, zz) + hoeheAn(x + 1.5, zz) + hoeheAn(x, zz - 1.5) + hoeheAn(x, zz + 1.5)) / 4;

      // D366 (Stilreferenz Flo): Unterwuchs wächst in dichten, zusammenhängenden Polstern, nicht als verstreute
      // Einzelpflanzen. Ein weiches Rauschen (7 m und 2,5 m) legt die Polster; darin bis zu 2 Felder und 3 Büschel je m²,
      // dazwischen fast nichts. Am Kronenrand (Wald- und Wegrand, Lücken) stehen die Polster am dichtesten.
      const polsterRauschen = 0.65 * haeufung(x + 17.3, zz - 9.1, 7) + 0.35 * haeufung(x - 4.2, zz + 3.7, 2.5);
      const polster = 0.15 + 2.2 * glatt(0.38, 0.68, polsterRauschen);
      const rand = krone ? Math.max(0, 1 - Math.abs(krone.rand - 2) / 4) : 0;

      // 1. Flache Felder: zwei Würfe je Zelle (versetzt), damit Polster lückenlos überlappen.
      const moos = Math.min(0.6, Math.max(0, buckel * 12)) + (nadel ? 0.15 : 0.05) * schatten;
      const gewichteFlach = deckeln(regel.nurMoos ? [0, moos, 0, 0] : [
        (nadel ? 0.32 : 0.22) * schatten,                    // Sauerklee: Schatten, Fichten- und Buchenwald
        moos,
        (nadel ? 0.04 : 0.26) * schatten,                    // Waldmeister: Buchenwald, Schatten
        0.18 * Math.min(1, 2 * Math.min(schatten, licht)) + 0.06, // Kräuter und Keimlinge: Halbschatten
      ].map(g => g * regel.flach * farn * polster));
      for (let versuch = 0; versuch < 2; versuch++) {
        const kf = waehle(wurf(), gewichteFlach);
        if (kf < 0) continue;
        const fx = x + versuch * (wurf() - 0.5), fz = zz + versuch * (wurf() - 0.5);
        const e = 0.4;
        n.set(hoeheAn(fx - e, fz) - hoeheAn(fx + e, fz), 2 * e, hoeheAn(fx, fz - e) - hoeheAn(fx, fz + e)).normalize();
        q.setFromUnitVectors(z, n);
        dreh.setFromAxisAngle(z, wurf() * Math.PI * 2);
        const k = KACHELN.bodenflach[kf].kante * (0.85 + 0.3 * wurf());
        p.set(fx, hoeheAn(fx, fz) + 0.03, fz);
        if (baeume.brache) s.setScalar(k); else s.set(k, k, 1);
        if (tritt && tritt(p.x, p.z) > .25) continue;
        const matrix = new THREE.Matrix4().compose(p, q.multiply(dreh), s);
        if (!vorlauf) flach[kf].push(matrix);
        neu?.push({ art: 'flach', kachel: kf, matrix });
      }

      // 2. Stehende Büschel: drei Würfe je Zelle, eigene Gewichte, am Kronenrand bis 2,5-fach.
      const gewichteBusch = deckeln([
        (nadel ? 0.03 : 0.16) * schatten,                    // Waldmeister-Büschel
        0.32 * licht * regel.brombeere * (krone ? 1 : 0.4),  // Brombeere: Kronenrand und Lücken
        (nadel ? 0.03 : 0.12) * Math.min(1, 2 * Math.min(schatten + 0.2, licht + 0.2)), // Jungbuche: Halbschatten
        (nadel ? 0.12 : 0.03) * Math.min(1, 2 * Math.min(schatten + 0.2, licht + 0.2)), // Jungfichte
      ].map(g => g * regel.busch * farn * polster * (1 + 1.5 * rand)));
      for (let versuch = 0; versuch < 3; versuch++) {
        const kb = waehle(wurf(), gewichteBusch);
        if (kb < 0) continue;
        const mass = 0.8 + 0.4 * wurf();
        const k = KACHELN.bodenbusch[kb].kante * (baeume.brache && kb===BUSCH.buche ? wild.saum3.buchenMass : mass);
        p.set(x + (wurf() - 0.5) * 0.9, 0, zz + (wurf() - 0.5) * 0.9);
        p.y = hoeheAn(p.x, p.z) - 0.02;                       // 2 cm eingesenkt: kein Spalt am Hang
        dreh.setFromAxisAngle(y, wurf() * Math.PI);
        s.set(k, k, k);
        if (tritt && tritt(p.x, p.z) > .25) continue;
        const matrix = new THREE.Matrix4().compose(p, dreh, s);
        if (!vorlauf) busch[kb].push(matrix);
        neu?.push({ art: 'busch', kachel: kb, matrix });
      }
      if (vorlauf && neu?.length) vorlauf.push({ x, z: zz, pflanzen: neu });
    }
  }
  return ergebnis;
}

/** Liegende Karte 1 × 1 (Ebene z = 0, wie die Streu). */
export const flachGeometrie = kachelGeometrie;

/** Zwei gekreuzte, stehende Karten 1 × 1 mit dem Fuss bei y = 0 — Höhe und Breite skaliert die Instanz. */
export function buschGeometrie(kachel: number): THREE.BufferGeometry {
  const a = kachelGeometrie(kachel); a.translate(0, 0.5, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  const g = mergeGeometries([a, b], false)!;
  a.dispose(); b.dispose();
  return g;
}

/**
 * Material der Bodenpflanzen: Kartenmaterial (D361) plus Ausblendung zum Rand des Nahbereichs — jede Pflanze schrumpft
 * zwischen 75 % und 100 % von `BODEN_NAH` (Abstand zur Kamera) auf ihren Fuss zusammen, statt hart zu verschwinden.
 */
export function bodenMaterial(atlas: 'bodenflach' | 'bodenbusch'): THREE.MeshStandardMaterial {
  const m = kartenMaterial(atlas, atlas === 'bodenflach' ? 0.5 : 0.6);
  const karten = m.onBeforeCompile;
  // D1083: Die gekreuzten Karten sind senkrecht; mit ihrer Wandnormale stand jeder Trieb fast schwarz auf der besonnten Wiese.
  const laub = PFLANZENLICHT_AN && atlas === 'bodenbusch';
  m.onBeforeCompile = (shader, renderer) => {
    karten.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 bodenOrt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  transformed *= 1.0 - smoothstep(${(BODEN_NAH * 0.75).toFixed(1)}, ${BODEN_NAH.toFixed(1)}, distance(bodenOrt, cameraPosition));
#endif`);
    if (laub) shader.fragmentShader = mitDurchlicht(shader.fragmentShader, true);
  };
  m.customProgramCacheKey = () => `boden-${atlas}${laub ? '-laub' : ''}`;
  m.alphaToCoverage = true;
  return m;
}

/** D1724 · Auf der Kreuzkarte sind die Vierteldrehungen gleichwertig.
 * Der Quadrant wählt die Art ohne weiteren Puffer. Der Maßstab bleibt isotrop. */
export const saumGeometrie = () => buschGeometrie(BUSCH.buche);
export function saumMaterial() {
  const m = bodenMaterial('bodenbusch'), vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-fugengras';
  m.onBeforeCompile = (sh,gl) => {
    vorher.call(m,sh,gl);
    sh.uniforms.uFugenGras = {value:wiesengrasTextur()};
    // Erste Horstkachel der Wiese, ebenso wie im Grasteppich mit Innenrand
    // und vormultiplizierter Farbe. Die UV der Jungbuche beginnen links unten.
    sh.vertexShader = 'varying float vFuge;\n' + sh.vertexShader.replace('#include <uv_vertex>', `
#include <uv_vertex>
vFuge = 0.;
#ifdef USE_INSTANCING
  vFuge = step(0.,instanceMatrix[0].z);
  if (vFuge < .5 && instanceMatrix[0].x < 0.) {
    #ifdef USE_MAP
    vMapUv += vec2(.5);
    #endif
    #ifdef USE_NORMALMAP
    vNormalMapUv += vec2(.5);
    #endif
  }
#endif`).replace('#include <begin_vertex>', `
#include <begin_vertex>
#ifdef USE_INSTANCING
  if (vFuge > .5) transformed *= ${(wild.saum3.halmM / KACHELN.bodenbusch[BUSCH.buche].kante).toFixed(6)};
#endif`);
    sh.fragmentShader = 'uniform sampler2D uFugenGras;\nvarying float vFuge;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
if (vFuge > .5) {
  vec2 uvGras = vec2(vMapUv.x * 2., 1. - vMapUv.y * 2.);
  vec4 halme = texture2D(uFugenGras,(.008 + .984 * uvGras) * vec2(.4,.5));
  diffuseColor *= vec4(halme.rgb / max(.002,halme.a),halme.a);
} else {
  #include <map_fragment>
}`)
      .replace('#include <normal_fragment_maps>', 'if (vFuge < .5) {\n#include <normal_fragment_maps>\n}')
      .replace('diffuseColor.rgb *= mix(', 'if (vFuge < .5) diffuseColor.rgb *= mix(');
  };
  mitKameralaub(m);
  return m;
}

/** D1724 · Auflage auf der tatsächlich gezeichneten Fahrbahn. Beim Nachladen
 * einer Straßenkachel bleibt die Aussaat ortsfest, nur das Lot wird erneuert.
 * Ein Zentimeter Streu über dem Moos, Keimwurzel 2 cm im Substrat (Setzungen). */
export function saumkarten(baum: BaumRaster) {
  const saum = baum.brache!;
  const cache = new Map<number,Saumzelle>();
  const oben = new THREE.Vector3(0,1,0), achse = new THREE.Vector3(0,0,1);
  const p = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3();
  const q = new THREE.Quaternion(), dreh = new THREE.Quaternion();
  const {hoehe} = saum;
  return function* lege(mx:number,mz:number,radius:number) {
    const laub:THREE.Matrix4[]=[], moos:THREE.Matrix4[]=[], keimling:THREE.Matrix4[]=[];
    const ringe = Array.from({length:Math.ceil(radius)+1},():NonNullable<Saumzelle>[]=>[]);
    const behalten = new Set<number>();
    let zahl=0;
    for(let i=Math.floor(mx-radius);i<=mx+radius;i++) {
      for(let j=Math.floor(mz-radius);j<=mz+radius;j++) {
        if(++zahl%16===0) yield;
        const k=i*65536+j;
        behalten.add(k);
        if(!cache.has(k)) cache.set(k,saum.zelle(i,j,baum.dickicht));
        const ort=cache.get(k);
        if(!ort) continue;
        const abstand=Math.hypot(ort.x-mx,ort.z-mz);
        if(abstand<=radius) ringe[Math.floor(abstand)].push(ort);
        if(ort.weiter) {
          const d=Math.hypot(ort.weiter.x-mx,ort.weiter.z-mz);
          if(d<=radius) ringe[Math.floor(d)].push(ort.weiter);
        }
      }
    }
    for(const k of cache.keys()) {
      if(++zahl%16===0) yield;
      if(!behalten.has(k)) cache.delete(k);
    }
    for(const ring of ringe) for(const ort of ring) {
      if(++zahl%16===0) yield;
      const {x,z,mass,winkel}=ort, y=hoehe(x,z);
      if(ort.keimling && keimling.length<SAUM_MAX.keimling) {
        const drehung = winkel/4 + (ort.gras ? Math.PI : ort.brombeere ? Math.PI/2 : 0);
        const massstab = ort.gras || ort.brombeere ? mass : wild.saum3.buchenMass;
        keimling.push(new THREE.Matrix4().compose(p.set(x,y-.02,z),
          q.setFromAxisAngle(oben,drehung),s.setScalar(KACHELN.bodenbusch[BUSCH.buche].kante*massstab)));
      }
      if(keimling.length===SAUM_MAX.keimling && moos.length===SAUM_MAX.moos && laub.length===SAUM_MAX.laub)
        return {laub,moos,keimling};
      if(!ort.laub && !ort.moos) continue;
      const e=.35;
      const l=hoehe(x-e,z), r=hoehe(x+e,z), v=hoehe(x,z-e), h=hoehe(x,z+e);
      // Keine zusammenhängende Matte über einer Bordkante (Restfehler > 3 cm).
      if(Math.max(Math.abs(l+r-2*y),Math.abs(v+h-2*y))>.06) continue;
      n.set(l-r,2*e,v-h).normalize();
      q.setFromUnitVectors(achse,n).multiply(dreh.setFromAxisAngle(achse,winkel));
      s.setScalar(mass);
      const polster = ort.moos && moos.length<SAUM_MAX.moos;
      if(polster)
        moos.push(new THREE.Matrix4().compose(p.set(x,y+.008,z),q,s));
      if(ort.laub && laub.length<SAUM_MAX.laub)
        laub.push(new THREE.Matrix4().compose(p.set(x,y+(polster ? .018 : .008),z),
          q.multiply(dreh.setFromAxisAngle(achse,Math.PI/2)),s));
    }
    return {laub,moos,keimling};
  };
}
