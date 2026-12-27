/** EZ-Tree-Vergleich: dieselben Baumpositionen und dieselbe LOD-Auswahl wie die Welt. */
import { mitRegenfilm } from '../world/regenmaterial.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from '../world/windfeld.js';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Tree } from '@dgreenheck/ez-tree';
import { blenderBaum } from '../world/props.js';
import { EZ_BLEND_DAUER, EZ_STUFEN, EzPufferlager, ezIntervall, ezWechsel, setzeEzBelegung, teileEzIndizes } from './ezlod.js';
import type { EzIntervall, EzVerlauf } from './ezlod.js';
import { ergaenzeEzLaublicht, ergaenzeEzRinde, bewahreEzBlattschatten, beruhigeEzBlattkante } from '../world/ezlaubmaterial.js';
import { getLeafTexture, warteEzBlattkarten } from '../world/eztexturen.js';
import { HOF_BILDSPITZEN_AN, HOF_GRUEN_AN, HOF_SILHOUETTE_AN, BLATTRUHE_AN, BLATTVERLAUF_AN, MSAA } from '../world/echt.js';

/** Stamm und Krone stehen immer paarweise an denselben Orten und werden zusammen freigegeben. */
function teileBauminstanzen(stamm: THREE.InstancedMesh, laub: THREE.InstancedMesh): void {
  laub.instanceMatrix = stamm.instanceMatrix;
  stamm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(stamm.instanceMatrix.count * 3).fill(1), 3);
  laub.instanceColor = stamm.instanceColor;
}

type Stufe = 'nah' | 'mittel' | 'fern';
type BaumArt = 'nadelbaum' | 'laubbaum';
type GeometriePaar = { stamm: THREE.BufferGeometry; laub: THREE.BufferGeometry };
type BaumSatz = { stammMaterial: THREE.Material; laubMaterial: THREE.MeshPhongMaterial; hoehe: number; milbinger: boolean; tiefe: THREE.MeshDepthMaterial; stammTiefe: THREE.MeshDepthMaterial; stufen: Record<Stufe, GeometriePaar> };
type Baumgruppe = { original: THREE.InstancedMesh; art: BaumArt; variante: number; stufe: Stufe; satz: BaumSatz };
type Baumpuffer = Pick<UebergangsMesh, 'stamm' | 'laub'> & { blende: THREE.InstancedBufferAttribute; intervall: THREE.InstancedBufferAttribute };
type Ersatz = Baumpuffer & {
  quelle: GeometriePaar; puffer: Baumpuffer;
  original: THREE.InstancedMesh;
  version: number; farbversion: number; anzahl: number; welt: THREE.Matrix4;
  eintraege: Eintrag[];
};
type Historie = { id: string; art: BaumArt; variante: number; stufe: Stufe; satz: BaumSatz;
  matrix: THREE.Matrix4; farbe: THREE.Color; blendenbeginn: number; blendIntervall: EzIntervall; schatten: boolean; empfaengt: boolean };
type Eintrag = Historie & { index: number; paar: Ersatz };
type Ausblendung = { verlauf: EzVerlauf; historien: Partial<Record<Stufe, Historie>> };
type BlendInstanz = { eintrag: Historie; beginn: number; intervall: EzIntervall };
type WartenderBaum = { eintrag: Historie; bis: number };
type UebergangsMesh = { stamm: THREE.InstancedMesh; laub: THREE.InstancedMesh; kapazitaet: number; stammBlende: THREE.InstancedBufferAttribute; laubBlende: THREE.InstancedBufferAttribute; stammIntervall: THREE.InstancedBufferAttribute; laubIntervall: THREE.InstancedBufferAttribute };
type DiagnoseEreignis = { art: 'wechsel' | 'entfernt' | 'neu'; id: string; ms: number; bild: number;
  vorher: Stufe | null; nachher: Stufe | null; grund: string; abstand: number; sichtbar: boolean };
type Diagnose = { ereignisse: DiagnoseEreignis[]; naechster: number; gesamt: number };

// Neue React-Gruppen koennen erst nach einem leeren Frame befuellt sein.
const REGISTERPUFFER = 1;
// Nur wechselnde Baeume im Blickfeld ueberblenden; 420 m entspricht dem
// weitesten Nebelende der vorhandenen Stimmungen. Darueber bleibt der Wechsel
// direkt. Die Entfernung ist eine Messhypothese, kein visueller Grenzbeweis.
const BLEND_WEITE = 420;
const BAUM_SICHTRADIUS = 22;

/** Historie haelt keine komplette, bereits entfernte Instanzgruppe am Leben. */
function baumHistorie(e: Historie): Historie {
  return { id: e.id, art: e.art, variante: e.variante, stufe: e.stufe, satz: e.satz,
    matrix: e.matrix, farbe: e.farbe, blendenbeginn: e.blendenbeginn, blendIntervall: e.blendIntervall, schatten: e.schatten, empfaengt: e.empfaengt };
}

// React kann Original-Chunks zwischen zwei Frames montieren. Nach Abschluss der
// EZ-Vorbereitung muessen ihre Refs bereits beim Anhaengen unsichtbar sein, damit
// sie nicht neben einem noch vorhandenen Ersatz beobachtet oder gezeichnet werden.
let ezBereit = false;
let ezNurHof = false;
/** Lokale EZ-Proben dürfen die übrigen Originalgruppen beim Montieren nicht ausblenden. */
export function istEzProbeBereit(hofBaum = false): boolean { return ezBereit && (!ezNurHof || hofBaum); }
const EZ_VARIANTEN = 4;

// Nur PropChunkMesh und PropFernMesh erzeugen die Originalgruppen. Ihre Refs
// melden Montage, Ausbau und Ersatz eines Meshes während des React-Commits.
let gruppenstand = 0;
export function meldeEzGruppenwechsel(): void { gruppenstand++; }

/** Eine zurückgestellte Originalform wird erst beim sichtbaren Rückfall gebaut. */
function zeigeOriginal(o: THREE.InstancedMesh): void {
  if (HOF_BILDSPITZEN_AN && o.userData.ezOriginalGeometrie) {
    if (!o.parent || !o.count) return;
    o.geometry = o.userData.ezOriginalGeometrie() as THREE.BufferGeometry;
    o.computeBoundingSphere();
    delete o.userData.ezOriginalGeometrie;
  }
  o.visible = true;
}

export function uebernimmtEzVariante(variante: number, hofBaum: boolean): boolean {
  return Number.isInteger(variante) && variante >= 0 && variante < EZ_VARIANTEN && istEzProbeBereit(hofBaum);
}

// Die zwei Farb-/Tiefenpasses erhalten exakt dieselbe Verschiebung. Der eigene
// EZ-Shader ersetzt project_vertex und unterstuetzt keine Instanzmatrix.
const WIND = PHYSIK_AKTIV ? /* glsl */ `
  #ifdef USE_INSTANCING
    ${WIND_INSTANZ}
    transformed += windLokal * (.13 * uv.y);
  #endif
` : /* glsl */ `
  float phase = 0.0;
  #ifdef USE_INSTANCING
    phase = dot(instanceMatrix[3].xz, vec2(0.07, 0.11));
  #endif
  transformed.xz += vec2(0.11, 0.07) * uv.y * sin(uEzZeit * 0.8 + phase + position.y * 0.12);
`;

function windEinbauen(material: THREE.Material, zeit: { value: number }): void {
  material.onBeforeCompile = shader => {
    mitWindfeld(shader);
    shader.uniforms.uEzZeit = zeit;
    shader.vertexShader = 'uniform float uEzZeit;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND);
  };
  material.customProgramCacheKey = () => 'brachland-ezprobe-wind-v1';
  material.needsUpdate = true;
}

/** Alle Stufen und Instanzgruppen eines Baumsatzes nutzen dieselben statischen
 * Vertexpuffer. Nur der Index legt fest, welche Dreiecke die Stufe zeichnet. */
function mitGleichenEcken(quelle: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const [name, attribut] of Object.entries(quelle.attributes)) geo.setAttribute(name, attribut);
  geo.boundingSphere = quelle.boundingSphere?.clone() ?? null;
  geo.boundingBox = quelle.boundingBox?.clone() ?? null;
  return geo;
}

/** Eigene Instanzattribute, aber gemeinsame unveraenderliche Vertex- und Indexdaten. */
function mitBlende(quelle: THREE.BufferGeometry, kapazitaet: number): { geo: THREE.BufferGeometry; blende: THREE.InstancedBufferAttribute; intervall: THREE.InstancedBufferAttribute } {
  const geo = mitGleichenEcken(quelle);
  geo.setIndex(quelle.getIndex());
  const blende = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet), 1);
  blende.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aEzBlende', blende);
  const intervall = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet * 4), 4);
  intervall.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aEzIntervall', intervall);
  return { geo, blende, intervall };
}

/** Nur den eigenen Instanzpuffer freigeben; Stamm-/Blattdaten gehoeren dem Baumsatz. */
function entsorgeInstanzGeo(geo: THREE.BufferGeometry): void {
  for (const name of Object.keys(geo.attributes)) if (name !== 'aEzBlende' && name !== 'aEzIntervall') geo.deleteAttribute(name);
  geo.setIndex(null);
  geo.dispose();
}

function erzeugeBaumpuffer(satz: BaumSatz, art: BaumArt, variante: number, stufe: Stufe, kapazitaet: number): Baumpuffer {
  const geo = satz.stufen[stufe];
  const stammGeo = mitBlende(geo.stamm, kapazitaet), laubGeo = mitBlende(geo.laub, kapazitaet);
  // Wind verschiebt Blattvertices lokal um maximal ca. 0,13 Einheiten;
  // diese Reserve wird mit jeder Instanz mitskaliert und verhindert, dass
  // eine bewegte Krone am Frustum- oder Schattenrand abgeschnitten wird.
  if (!laubGeo.geo.boundingSphere) laubGeo.geo.computeBoundingSphere();
  if (laubGeo.geo.boundingSphere) laubGeo.geo.boundingSphere.radius += 0.2;
  // Beide Geometrien teilen denselben Instanzpuffer.
  laubGeo.geo.setAttribute('aEzBlende', stammGeo.blende);
  laubGeo.geo.setAttribute('aEzIntervall', stammGeo.intervall);
  const stamm = new THREE.InstancedMesh(stammGeo.geo, satz.stammMaterial, kapazitaet);
  const laub = new THREE.InstancedMesh(laubGeo.geo, satz.laubMaterial, 0);
  teileBauminstanzen(stamm, laub);
  // Ortslagen stecken in instanceMatrix. Die lokalen Objektmatrizen bleiben Identitäten.
  stamm.matrixAutoUpdate = false; laub.matrixAutoUpdate = false;
  stamm.count = 0; laub.count = 0;
  stamm.name = `ezbaum:${art}:${variante}:${stufe}`;
  laub.name = `ezlaub:${art}:${variante}:${stufe}`;
  if (satz.milbinger) { stamm.userData.ezMilbinger = true; laub.userData.ezMilbinger = true; }
  laub.customDepthMaterial = satz.tiefe; stamm.customDepthMaterial = satz.stammTiefe;
  bewahreEzBlattschatten(laub as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>);
  return { stamm, laub, blende: stammGeo.blende, intervall: stammGeo.intervall };
}

function entsorgeBaumpuffer(p: Baumpuffer): void {
  entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry);
  p.stamm.dispose(); p.laub.dispose();
}

/** Dieselbe zeitliche Ueberblendung fuer Farbe und Schattentiefe. */
function blendeEinbauen(material: THREE.Material, zeit: { value: number }): void {
  const vorher = material.onBeforeCompile;
  const schluessel = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    vorher.call(material, shader, renderer);
    mitWindfeld(shader);
    shader.uniforms.uEzZeit = zeit;
    if (!shader.vertexShader.includes('uniform float uEzZeit;')) shader.vertexShader = 'uniform float uEzZeit;\n' + shader.vertexShader;
    shader.vertexShader = `attribute float aEzBlende; attribute vec4 aEzIntervall; varying vec2 vEzIntervall;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ezFortschritt = clamp((uEzZeit - abs(aEzBlende) + 1.0) / ${EZ_BLEND_DAUER.toFixed(1)}, 0.0, 1.0);
      vEzIntervall = aEzBlende == 0.0 ? vec2(0.0, 1.0) : mix(aEzIntervall.xy, aEzIntervall.zw, ezFortschritt);`);
    shader.fragmentShader = `varying vec2 vEzIntervall;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (vEzIntervall.x > 0.0 || vEzIntervall.y < 1.0) {
        float ezMuster = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (ezMuster < vEzIntervall.x || ezMuster >= vEzIntervall.y) discard;
      }`);
  };
  material.customProgramCacheKey = () => schluessel() + ':ez-blende-v2';
  material.needsUpdate = true;
}

/** Ganze Doppelkreuzkarten aus derselben Krone auswaehlen, nie einzelne Dreiecke. */
function laubStufe(quelle: THREE.BufferGeometry, anteil: number): THREE.BufferGeometry {
  const index = quelle.getIndex();
  if (!index || index.count % 12 !== 0) throw new Error('EZ-Tree: erwartete doppelte Blattkarten fehlen');
  const zahlen: number[] = [];
  for (let k = 0; k < index.count / 12; k++) {
    // Verschachtelte Mengen: jede Fernkarte ist auch in Mittel und Nah enthalten.
    const h = Math.imul(k ^ (k >>> 16), 0x45d9f3b) >>> 0;
    if (h / 0x100000000 >= anteil) continue;
    for (let j = 0; j < 12; j++) zahlen.push(index.getX(k * 12 + j));
  }
  const kopie = mitGleichenEcken(quelle);
  kopie.setIndex(zahlen);
  return kopie;
}

type Vereinfacher = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;

/** Positionen bleiben erhalten; nur Indizes aendern sich, UV und Normalen bleiben zugeordnet. */
function stammStufe(quelle: THREE.BufferGeometry, anteil: number, vereinfacher: Vereinfacher): THREE.BufferGeometry {
  const index = quelle.getIndex(), position = quelle.getAttribute('position');
  if (!index || !(position.array instanceof Float32Array)) throw new Error('EZ-Tree: Stamm ohne indizierte Positionen');
  const eingang = Uint32Array.from(index.array);
  const ziel = Math.max(3, Math.floor(eingang.length * anteil / 3) * 3);
  const [indices] = vereinfacher.simplify(eingang, position.array, 3, ziel, 0.02);
  const kopie = mitGleichenEcken(quelle);
  kopie.setIndex(new THREE.BufferAttribute(indices, 1));
  return kopie;
}

/** Gleiche Helligkeit für beide Karten eines Blattbüschels und über alle LOD-Stufen. */
function setzeKronentiefe(baum: Tree): void {
  const geo = baum.leavesMesh.geometry;
  geo.computeBoundingBox();
  const mitte = geo.boundingBox!.getCenter(new THREE.Vector3());
  const breite = geo.boundingBox!.getSize(new THREE.Vector3());
  const position = geo.getAttribute('position'), werte = new Float32Array(position.count);
  if (position.count % 8 !== 0) throw new Error('EZ-Tree: Kronentiefe erwartet zwei Karten je Büschel.');
  for (let i = 0; i < position.count; i += 8) {
    let x = 0, y = 0, z = 0;
    for (let v = i; v < i + 8; v++) { x += position.getX(v); y += position.getY(v); z += position.getZ(v); }
    const radius = Math.hypot((x / 8 - mitte.x) / breite.x, (z / 8 - mitte.z) / breite.z);
    const kronenrand = THREE.MathUtils.smoothstep(radius, .10, .43);
    const oberlicht = THREE.MathUtils.smoothstep((y / 8 - mitte.y) / breite.y, -.29, .35);
    const saat = (Math.imul(i + baum.options.seed, 0x45d9f3b) >>> 0) / 0x100000000;
    werte.fill(.65 + .19 * kronenrand + .15 * oberlicht + .08 * saat, i, i + 8);
  }
  geo.setAttribute('aEzKronentiefe', new THREE.BufferAttribute(werte, 1));
}

export function EzBaumProbe({ ziel, lokal, milbinger = false }: {
  ziel: React.RefObject<THREE.Object3D | null>; lokal?: boolean; milbinger?: boolean;
}) {
  const { scene, camera } = useThree();
  const saetze = useRef<Map<string, BaumSatz> | null>(null);
  const lager = useMemo(() => new EzPufferlager<GeometriePaar, Baumpuffer>(128, 16384, entsorgeBaumpuffer), []);
  const paare = useRef(new Map<THREE.InstancedMesh, Ersatz>());
  const vorherige = useRef(new Map<string, Eintrag>());
  const wartende = useRef(new Map<string, WartenderBaum>());
  const wartendeMeshes = useRef(new Map<string, UebergangsMesh>());
  const ausblendungen = useRef(new Map<string, Ausblendung>());
  const uebergaenge = useRef(new Map<string, UebergangsMesh>());
  const windZeit = useMemo(() => ({ value: 0 }), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const skalierung = useMemo(() => new THREE.Matrix4(), []);
  const farbe = useMemo(() => new THREE.Color(), []);
  const blickfeld = useMemo(() => new THREE.Frustum(), []);
  const blickmatrix = useMemo(() => new THREE.Matrix4(), []);
  const kameraWelt = useMemo(() => new THREE.Vector3(), []);
  const baumKugel = useMemo(() => new THREE.Sphere(new THREE.Vector3(), BAUM_SICHTRADIUS), []);
  const globalAn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ezbaum') === '1';
  const hofAn = lokal ?? HOF_GRUEN_AN;
  const nurHof = hofAn && !globalAn;
  const ortsKulisse = milbinger && nurHof;
  const aktiv = globalAn || hofAn;
  const diagnose = useMemo<Diagnose | null>(() => typeof location !== 'undefined' && new URLSearchParams(location.search).get('ezdiagnose') === '1'
    ? { ereignisse: [], naechster: 0, gesamt: 0 } : null, []);
  const originalgruppen = useRef<{ szene: THREE.Scene | null; stand: number; saetze: Map<string, BaumSatz> | null; gruppen: Baumgruppe[]; meshes: Set<THREE.InstancedMesh> }>({
    szene: null, stand: -1, saetze: null, gruppen: [], meshes: new Set(),
  });
  const diagnoseBild = useRef(0);
  const diagnoseEntfernt = useRef(new Map<string, DiagnoseEreignis>());

  useEffect(() => {
    if (!aktiv) return;
    // Messsonden bestimmen Abstand und Blickfeld in Weltkoordinaten.
    scene.userData.ezKamera = camera;
    if (diagnose) scene.userData.ezDiagnose = diagnose;
    let beendet = false;
    void Promise.all([import('@dgreenheck/ez-tree'), import('meshoptimizer/simplifier')]).then(async ([ez, meshopt]) => {
      await meshopt.MeshoptSimplifier.ready;
      if (beendet) return;
      if (HOF_GRUEN_AN) {
        getLeafTexture('oak'); getLeafTexture('pine');
        await warteEzBlattkarten();
        if (beendet) return;
      }
      const alle = new Map<string, BaumSatz>();
      for (const ortsVariante of ortsKulisse ? [false, true] : [false])
        for (const art of ['nadelbaum', 'laubbaum'] as const) for (let variante = 0; variante < EZ_VARIANTEN; variante++) {
        const baum = new ez.Tree();
        const laubform = ortsVariante ? ['Oak Medium', 'Ash Medium', 'Oak Medium', 'Aspen Medium'][variante] : 'Oak Medium';
        baum.loadPreset(art === 'nadelbaum' ? 'Pine Medium' : laubform);
        const hofKulisse = HOF_SILHOUETTE_AN && nurHof && !ortsVariante;
        const breiteKrone = hofKulisse && art === 'laubbaum';
        if (breiteKrone) {
          // Gleiche Anzahl von Ästen und Blattkarten. Die unteren Äste reichen weiter aus.
          baum.options.branch.start[1] *= 0.86;
          baum.options.branch.length[1] *= 1.24;
          baum.options.branch.length[2] *= 1.10;
          baum.options.leaves.size *= 1.08;
          baum.options.leaves.sizeVariance *= 0.79;
        }
        if (ortsVariante) {
          const nadeln = art === 'nadelbaum';
          baum.options.leaves.size *= nadeln ? .88 : .74;
          baum.options.leaves.sizeVariance *= .82;
          baum.options.leaves.count = Math.round(baum.options.leaves.count * (nadeln ? 1.12 : variante === 3 ? 1.65 : 1.28));
          if (!nadeln && variante === 1) baum.options.branch.length[1] *= .78;
        }
        if (variante || breiteKrone || ortsVariante) { baum.options.seed += variante * 137; baum.generate(); }
        const material = baum.leavesMesh.material;
        if (Array.isArray(material)) throw new Error('EZ-Baumprobe erwartet ein Laubmaterial.');
        const laub = material as THREE.MeshPhongMaterial;
        // Fein aufgelöste Kartennormalen tragen keine verlässlich gefilterten Glanzspitzen.
        if (BLATTVERLAUF_AN) laub.specular.setRGB(0, 0, 0);
        // MSAA kann die fotografische Blattkante nur mit Sample-Deckung glätten.
        // Die nicht multisampelte Schattenkarte behält ihren harten Alpha-Test.
        laub.alphaToCoverage = BLATTRUHE_AN && MSAA > 0;
        const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking,
          map: laub.map, alphaTest: laub.alphaTest, side: laub.side });
        windEinbauen(laub, windZeit); windEinbauen(tiefe, windZeit);
        blendeEinbauen(laub, windZeit); blendeEinbauen(tiefe, windZeit);
        ergaenzeEzLaublicht(laub, BLATTVERLAUF_AN, hofKulisse ? art : undefined, ortsVariante);
        if (laub.alphaToCoverage) beruhigeEzBlattkante(laub);
        const stammMaterial = baum.branchesMesh.material;
        if (Array.isArray(stammMaterial)) throw new Error('EZ-Baumprobe erwartet ein Stammmaterial.');
        if (ortsVariante && stammMaterial instanceof THREE.MeshPhongMaterial) {
          stammMaterial.color.set(art === 'nadelbaum' ? '#ac9e8e' : '#b8ac97');
          ergaenzeEzRinde(stammMaterial);
        }
        if (ortsVariante) setzeKronentiefe(baum);
        blendeEinbauen(stammMaterial, windZeit);
        mitRegenfilm(stammMaterial, 'rinde');
        mitRegenfilm(laub, 'blatt');
        mitRegenfilm(tiefe, 'blatt');
        const stammTiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        blendeEinbauen(stammTiefe, windZeit);
        const box = new THREE.Box3().setFromObject(baum);
        const nah = { stamm: baum.branchesMesh.geometry, laub: baum.leavesMesh.geometry };
        if (HOF_BILDSPITZEN_AN) {
          // Die Stufen ändern nur die Indizes. Three kopiert beim Klonen dieselbe
          // Sphäre, die sonst jede Ersatzgruppe aus allen Vertices ermittelt.
          nah.stamm.computeBoundingSphere();
          nah.laub.computeBoundingSphere();
        }
        const mittel = { stamm: stammStufe(nah.stamm, 0.30, meshopt.MeshoptSimplifier), laub: laubStufe(nah.laub, 0.50) };
        const fern = { stamm: stammStufe(nah.stamm, 0.025, meshopt.MeshoptSimplifier), laub: laubStufe(nah.laub, 0.05) };
        const schluessel = `${ortsVariante ? 'milbinger:' : ''}${art}:${variante}`;
        // Der Generator hält seine JS-Arbeitslisten zusätzlich zu den fertigen Attributen.
        // Für alle weiteren Stufen reichen die Geometrien und die beiden Materialien.
        alle.set(schluessel, { stammMaterial, laubMaterial: laub, hoehe: box.max.y - box.min.y, milbinger: ortsVariante, tiefe, stammTiefe, stufen: { nah, mittel, fern } });
      }
      teileEzIndizes([...alle.values()].flatMap(satz => Object.values(satz.stufen)
        .flatMap(stufe => [stufe.stamm, stufe.laub])));
      if (!beendet) { saetze.current = alle; ezNurHof = nurHof; ezBereit = true; }
    }).catch(fehler => console.error('EZ-Baumprobe:', fehler));
    return () => {
      beendet = true;
      ezBereit = false;
      ezNurHof = false;
      if (scene.userData.ezKamera === camera) delete scene.userData.ezKamera;
      if (diagnose && scene.userData.ezDiagnose === diagnose) delete scene.userData.ezDiagnose;
      diagnoseEntfernt.current.clear();
      for (const p of paare.current.values()) { zeigeOriginal(p.original); scene.remove(p.stamm, p.laub); entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry); p.stamm.dispose(); p.laub.dispose(); }
      for (const p of uebergaenge.current.values()) { scene.remove(p.stamm, p.laub); entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry); p.stamm.dispose(); p.laub.dispose(); }
      for (const p of wartendeMeshes.current.values()) { scene.remove(p.stamm, p.laub); entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry); p.stamm.dispose(); p.laub.dispose(); }
      wartendeMeshes.current.clear();
      uebergaenge.current.clear(); vorherige.current.clear(); wartende.current.clear(); ausblendungen.current.clear();
      paare.current.clear();
      lager.leere();
      if (saetze.current) for (const { stammMaterial, laubMaterial, tiefe, stammTiefe, stufen } of saetze.current.values()) {
        for (const stufe of Object.values(stufen)) { stufe.stamm.dispose(); stufe.laub.dispose(); }
        tiefe.dispose(); stammTiefe.dispose();
        stammMaterial.dispose(); laubMaterial.dispose();
      }
      saetze.current = null;
      const bestand = originalgruppen.current;
      bestand.saetze = null; bestand.szene = null; bestand.gruppen.length = 0; bestand.meshes.clear();
    };
  }, [aktiv, nurHof, ortsKulisse, camera, diagnose, scene, windZeit, lager]);

  useFrame((_, dt) => {
    if (!aktiv || !saetze.current || !ziel.current) return;
    if (diagnose) diagnoseBild.current++;
    windZeit.value += dt;
    let wartungGeaendert = false;
    for (const [id, w] of wartende.current) if (w.bis <= windZeit.value) {
      wartende.current.delete(id); wartungGeaendert = true;
    }
    const bestand = originalgruppen.current;
    const aktuelleSaetze = saetze.current;
    if (bestand.szene !== scene || bestand.stand !== gruppenstand || bestand.saetze !== aktuelleSaetze) {
      bestand.gruppen.length = 0;
      bestand.meshes.clear();
      scene.traverse(o => {
        if (!(o instanceof THREE.InstancedMesh) || !o.name.startsWith('baum:') || (nurHof && o.userData.hofGruen !== true)) return;
        const [, art, rohVariante, stufe] = o.name.split(':');
        if ((art !== 'nadelbaum' && art !== 'laubbaum') || (stufe !== 'nah' && stufe !== 'mittel' && stufe !== 'fern')) return;
        const variante = Number(rohVariante);
        const satz = aktuelleSaetze.get(`${ortsKulisse && o.userData.milbingerBaum === true ? 'milbinger:' : ''}${art}:${variante}`);
        if (satz) {
          bestand.gruppen.push({ original: o, art, variante, stufe, satz });
          bestand.meshes.add(o);
        }
      });
      bestand.szene = scene;
      bestand.stand = gruppenstand;
      bestand.saetze = aktuelleSaetze;
    }
    let geaendert = false;
    const entfernteIds = new Set<string>();
    const diagnoseGrund = diagnose ? new Map<string, string>() : null;
    const geaendertePaare = new Set<Ersatz>();
    for (const p of paare.current.values()) {
      const o = p.original;
      if (bestand.meshes.has(o) && o.count && o.instanceColor) continue;
      for (const e of p.eintraege) { entfernteIds.add(e.id); diagnoseGrund?.set(e.id, 'gruppe-entfernt'); }
      zeigeOriginal(o); scene.remove(p.stamm, p.laub);
      lager.lagere(p.quelle, p.stamm.instanceMatrix.count, p.puffer);
      paare.current.delete(o); geaendert = true;
    }
    for (const { original: o, art, variante, stufe, satz } of bestand.gruppen) {
      if (!o.count || !o.instanceColor) continue;
      let p = paare.current.get(o);
      const kapazitaet = o.instanceMatrix.count;
      if (!p) {
        const geo = satz.stufen[stufe];
        const puffer = lager.hole(geo, kapazitaet) ?? erzeugeBaumpuffer(satz, art, variante, stufe, kapazitaet);
        const { stamm, laub } = puffer;
        stamm.userData.ezQuelle = o.name;
        stamm.castShadow = o.castShadow; laub.castShadow = o.castShadow;
        stamm.receiveShadow = o.receiveShadow; laub.receiveShadow = o.receiveShadow;
        stamm.frustumCulled = o.frustumCulled; laub.frustumCulled = o.frustumCulled;
        p = { ...puffer, puffer, quelle: geo, original: o, version: -1, farbversion: -1, anzahl: -1, welt: new THREE.Matrix4(), eintraege: [] };
        paare.current.set(o, p);
      }
      o.updateWorldMatrix(true, false);
      if (p.version !== o.instanceMatrix.version || p.farbversion !== o.instanceColor?.version ||
          p.anzahl !== o.count || !p.welt.equals(o.matrixWorld)) {
        // Die registrierte Nahhoehe ist fuer alle drei Stufen gleich, daher springt
        // die Groesse beim Stufenwechsel nicht mit der Bounding-Box der Attrappe.
        const meta = blenderBaum(art === 'nadelbaum' ? 'fichte' : 'buche', variante, 'nah');
        const faktor = meta && satz.hoehe > 0 ? meta.hoehe / satz.hoehe : 1;
        skalierung.makeScale(faktor, faktor, faktor);
        for (const e of p.eintraege) { entfernteIds.add(e.id); diagnoseGrund?.set(e.id, 'gruppe-neubefuellt'); }
        p.eintraege = []; geaendert = true; geaendertePaare.add(p);
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, matrix); matrix.premultiply(o.matrixWorld).multiply(skalierung);
          p.stamm.setMatrixAt(i, matrix);
          if (o.instanceColor) { o.getColorAt(i, farbe); p.stamm.setColorAt(i, farbe); }
          const e = matrix.elements, mm = (v: number) => Math.round(v * 1000);
          const id = `${art}:${variante}:${mm(e[12])},${mm(e[13])},${mm(e[14])}`;
          p.eintraege.push({ id, art, variante, stufe, satz, matrix: matrix.clone(), farbe: farbe.clone(), blendenbeginn: 0, blendIntervall: [0, 1, 0, 1],
            schatten: o.castShadow, empfaengt: o.receiveShadow, index: i, paar: p });
        }
        p.stamm.count = o.count; p.laub.count = o.count;
        p.stamm.instanceMatrix.needsUpdate = true;
        if (p.stamm.instanceColor) p.stamm.instanceColor.needsUpdate = true;
        if (p.stamm.frustumCulled) { p.stamm.computeBoundingSphere(); p.laub.computeBoundingSphere(); }
        p.version = o.instanceMatrix.version; p.farbversion = o.instanceColor?.version ?? -1;
        p.anzahl = o.count; p.welt.copy(o.matrixWorld);
      }
      if (!p.stamm.parent) scene.add(p.stamm, p.laub);
      o.visible = false;
    }
    let uebergaengeGeaendert = false;
    if (geaendert) {
      camera.updateMatrixWorld();
      camera.getWorldPosition(kameraWelt);
      blickfeld.setFromProjectionMatrix(blickmatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const protokolliere = (art: DiagnoseEreignis['art'], e: Historie, vorher: Stufe | null, nachher: Stufe | null, grund: string): DiagnoseEreignis | null => {
        if (!diagnose) return null;
        baumKugel.center.setFromMatrixPosition(e.matrix);
        baumKugel.center.y += BAUM_SICHTRADIUS * 0.5;
        const abstand = kameraWelt.distanceTo(baumKugel.center);
        if (abstand > BLEND_WEITE + BAUM_SICHTRADIUS) return null;
        const zeile: DiagnoseEreignis = { art, id: e.id, ms: performance.now(), bild: diagnoseBild.current,
          vorher, nachher, grund, abstand, sichtbar: blickfeld.intersectsSphere(baumKugel) };
        if (diagnose.ereignisse.length < 5000) diagnose.ereignisse.push(zeile);
        else diagnose.ereignisse[diagnose.naechster] = zeile;
        diagnose.naechster = (diagnose.naechster + 1) % 5000;
        diagnose.gesamt++;
        return zeile;
      };
      // Nur ersetzte Gruppen verarbeiten. Der alte Stand bleibt bis nach der
      // gesamten Sammlung erhalten, damit ein Baum auch dann seinen Wechsel
      // findet, wenn die alte Gruppe vor der neuen entfernt wurde.
      const neu = new Map<string, Eintrag>();
      for (const p of geaendertePaare) for (const e of p.eintraege) neu.set(e.id, e);
      for (const [id, e] of neu) {
        const lebend = vorherige.current.get(id);
        const gepuffert = wartende.current.get(id);
        const alt = lebend ?? gepuffert?.eintrag;
        if (gepuffert) { wartende.current.delete(id); wartungGeaendert = true; }
        if (alt && alt.stufe !== e.stufe) {
          baumKugel.center.setFromMatrixPosition(e.matrix);
          baumKugel.center.y += BAUM_SICHTRADIUS * 0.5;
          const sichtbar = kameraWelt.distanceToSquared(baumKugel.center) <= BLEND_WEITE * BLEND_WEITE && blickfeld.intersectsSphere(baumKugel);
          protokolliere('wechsel', e, alt.stufe, e.stufe, sichtbar ? 'geblendet' : 'ausserhalb');
          if (sichtbar) {
            const bisher = ausblendungen.current.get(id);
            const verlauf = ezWechsel(alt.stufe, e.stufe, windZeit.value, bisher?.verlauf);
            const historien = { ...bisher?.historien, [alt.stufe]: baumHistorie(alt) };
            // Eine Stufe ohne Anteil muss keine alte Gruppe im Speicher halten.
            for (const stufe of EZ_STUFEN) if (verlauf.start[EZ_STUFEN.indexOf(stufe)] === 0) delete historien[stufe];
            ausblendungen.current.set(id, { verlauf, historien });
            e.blendenbeginn = verlauf.beginn + 1;
            e.blendIntervall = ezIntervall(verlauf, e.stufe);
            uebergaengeGeaendert = true;
          } else if (ausblendungen.current.delete(id)) uebergaengeGeaendert = true;
        } else if (alt) { e.blendenbeginn = alt.blendenbeginn; e.blendIntervall = alt.blendIntervall; }
        if (diagnose && !lebend) {
          const entfernt = diagnoseEntfernt.current.get(id);
          if (entfernt && performance.now() - entfernt.ms < 5000) {
            protokolliere('neu', e, entfernt.vorher, e.stufe, gepuffert ? 'gepuffert' : entfernt.grund);
            diagnoseEntfernt.current.delete(id);
          }
        }
        // Das Attribut speichert Float32; ein Vergleich mit ungerundetem JS-
        // Float markiert es sonst bei jeder spaeteren Neubewertung als geaendert.
        const wert = Math.fround(e.blendenbeginn);
        if (e.paar.blende.getX(e.index) !== wert) {
          e.paar.blende.setX(e.index, wert); e.paar.blende.needsUpdate = true;
        }
        const iv = e.blendIntervall.map(Math.fround) as unknown as EzIntervall;
        if (e.paar.intervall.getX(e.index) !== iv[0] || e.paar.intervall.getY(e.index) !== iv[1] ||
            e.paar.intervall.getZ(e.index) !== iv[2] || e.paar.intervall.getW(e.index) !== iv[3]) {
          e.paar.intervall.setXYZW(e.index, ...iv); e.paar.intervall.needsUpdate = true;
        }
      }
      // Erst nach dem Vergleich austragen: ein Baum kann gleichzeitig die alte
      // Gruppe verlassen und in einer neuen Gruppe desselben Frames auftauchen.
      for (const id of entfernteIds) if (!neu.has(id)) {
        const entfernt = vorherige.current.get(id);
        if (entfernt) {
          baumKugel.center.setFromMatrixPosition(entfernt.matrix);
          baumKugel.center.y += BAUM_SICHTRADIUS * 0.5;
          if (kameraWelt.distanceToSquared(baumKugel.center) <= BLEND_WEITE * BLEND_WEITE) {
            wartende.current.set(id, { eintrag: baumHistorie(entfernt), bis: windZeit.value + REGISTERPUFFER });
            wartungGeaendert = true;
          }
        }
        if (diagnose) {
          if (entfernt) {
            const zeile = protokolliere('entfernt', entfernt, entfernt.stufe, null, diagnoseGrund?.get(id) ?? 'unbekannt');
            if (zeile) diagnoseEntfernt.current.set(id, zeile);
          }
        }
        vorherige.current.delete(id);
        // Eine laufende Blende bleibt zusammen mit dem Fallback bestehen. Wird
        // nichts gepuffert, darf ihr alter Teil nicht allein stehen bleiben.
        if (!wartende.current.has(id) && ausblendungen.current.delete(id)) uebergaengeGeaendert = true;
      }
      for (const [id, e] of neu) vorherige.current.set(id, e);
      if (diagnose) while (diagnoseEntfernt.current.size > 5000) {
        const erster = diagnoseEntfernt.current.keys().next().value;
        if (erster === undefined) break;
        diagnoseEntfernt.current.delete(erster);
      }
    }
    // Ueberbrueckt nur die kurze, durch asynchrones Montieren entstehende
    // Gruppenluecke. Die fruehere Stufe bleibt maximal eine Sekunde erhalten;
    // bei Rueckkehr wird sie im selben Frame entfernt bzw. ueberblendet.
    if (wartungGeaendert) {
      const gruppen = new Map<string, Historie[]>();
      for (const w of wartende.current.values()) {
        const e = w.eintrag, id = `${e.art}:${e.variante}:${e.stufe}:${+e.schatten}:${+e.empfaengt}`;
        const gruppe = gruppen.get(id) ?? []; gruppe.push(e); gruppen.set(id, gruppe);
      }
      for (const [id, p] of wartendeMeshes.current) if (!gruppen.has(id)) setzeEzBelegung(p, 0);
      for (const [id, gruppe] of gruppen) {
        const e = gruppe[0];
        let p = wartendeMeshes.current.get(id);
        if (!p || p.kapazitaet < gruppe.length) {
          if (p) { scene.remove(p.stamm, p.laub); entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry); p.stamm.dispose(); p.laub.dispose(); }
          const kapazitaet = Math.max(16, Math.ceil(gruppe.length * 1.5));
          const stammGeo = mitBlende(e.satz.stufen[e.stufe].stamm, kapazitaet), laubGeo = mitBlende(e.satz.stufen[e.stufe].laub, kapazitaet);
          if (!laubGeo.geo.boundingSphere) laubGeo.geo.computeBoundingSphere();
          if (laubGeo.geo.boundingSphere) laubGeo.geo.boundingSphere.radius += 0.2;
          const stamm = new THREE.InstancedMesh(stammGeo.geo, e.satz.stammMaterial, kapazitaet);
          const laub = new THREE.InstancedMesh(laubGeo.geo, e.satz.laubMaterial, 0);
          teileBauminstanzen(stamm, laub);
          // Ortslagen stecken in instanceMatrix. Die lokalen Objektmatrizen bleiben Identitäten.
          stamm.matrixAutoUpdate = false; laub.matrixAutoUpdate = false;
          stamm.name = `ezwarten:${id}`; laub.name = `ezwartenlaub:${id}`;
          stamm.userData.ezWarten = true; laub.userData.ezWarten = true;
          stamm.frustumCulled = true; laub.frustumCulled = true;
          stamm.castShadow = e.schatten; laub.castShadow = e.schatten;
          stamm.receiveShadow = e.empfaengt; laub.receiveShadow = e.empfaengt;
          laub.customDepthMaterial = e.satz.tiefe; stamm.customDepthMaterial = e.satz.stammTiefe;
          bewahreEzBlattschatten(laub as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>);
          p = { stamm, laub, kapazitaet, stammBlende: stammGeo.blende, laubBlende: laubGeo.blende,
            stammIntervall: stammGeo.intervall, laubIntervall: laubGeo.intervall };
          wartendeMeshes.current.set(id, p); scene.add(stamm, laub);
        }
        gruppe.forEach((e, i) => {
          p!.stamm.setMatrixAt(i, e.matrix);
          p!.stamm.setColorAt(i, e.farbe);
          p!.stammBlende.setX(i, e.blendenbeginn); p!.laubBlende.setX(i, e.blendenbeginn);
          p!.stammIntervall.setXYZW(i, ...e.blendIntervall); p!.laubIntervall.setXYZW(i, ...e.blendIntervall);
        });
        setzeEzBelegung(p, gruppe.length);
        p.stamm.instanceMatrix.needsUpdate = true;
        if (p.stamm.instanceColor) p.stamm.instanceColor.needsUpdate = true;
        p.stammBlende.needsUpdate = true; p.laubBlende.needsUpdate = true;
        p.stammIntervall.needsUpdate = true; p.laubIntervall.needsUpdate = true;
        p.stamm.computeBoundingSphere(); p.laub.computeBoundingSphere();
      }
    }
    for (const [id, a] of ausblendungen.current) {
      if (windZeit.value - a.verlauf.beginn >= EZ_BLEND_DAUER) { ausblendungen.current.delete(id); uebergaengeGeaendert = true; }
    }
    // Sichtbare Instanzen bleiben während der Überblendung gleich, nur die Shaderzeit läuft.
    if (!uebergaengeGeaendert) return;
    const gruppen = new Map<string, BlendInstanz[]>();
    for (const a of ausblendungen.current.values()) {
      for (const stufe of EZ_STUFEN) {
        if (stufe === a.verlauf.ziel || a.verlauf.start[EZ_STUFEN.indexOf(stufe)] <= 0) continue;
        const e = a.historien[stufe];
        if (!e) throw new Error(`EZ-LOD: Historie fuer ${stufe} fehlt`);
        const idGruppe = `${e.art}:${e.variante}:${e.stufe}:${+e.schatten}:${+e.empfaengt}`;
        const gruppe = gruppen.get(idGruppe) ?? [];
        gruppe.push({ eintrag: e, beginn: a.verlauf.beginn + 1, intervall: ezIntervall(a.verlauf, stufe) });
        gruppen.set(idGruppe, gruppe);
      }
    }
    for (const [id, p] of uebergaenge.current) if (!gruppen.has(id)) setzeEzBelegung(p, 0);
    for (const [id, gruppe] of gruppen) {
      const e = gruppe[0].eintrag;
      let p = uebergaenge.current.get(id);
      if (!p || p.kapazitaet < gruppe.length) {
        if (p) { scene.remove(p.stamm, p.laub); entsorgeInstanzGeo(p.stamm.geometry); entsorgeInstanzGeo(p.laub.geometry); p.stamm.dispose(); p.laub.dispose(); }
        const kapazitaet = Math.max(16, Math.ceil(gruppe.length * 1.5));
        const stammGeo = mitBlende(e.satz.stufen[e.stufe].stamm, kapazitaet), laubGeo = mitBlende(e.satz.stufen[e.stufe].laub, kapazitaet);
        const stamm = new THREE.InstancedMesh(stammGeo.geo, e.satz.stammMaterial, kapazitaet);
        const laub = new THREE.InstancedMesh(laubGeo.geo, e.satz.laubMaterial, 0);
        teileBauminstanzen(stamm, laub);
        // Ortslagen stecken in instanceMatrix. Die lokalen Objektmatrizen bleiben Identitäten.
        stamm.matrixAutoUpdate = false; laub.matrixAutoUpdate = false;
        stamm.name = `ezblend:${id}`; laub.name = `ezblendlaub:${id}`;
        stamm.userData.ezUebergang = true; laub.userData.ezUebergang = true;
        stamm.frustumCulled = false; laub.frustumCulled = false;
        stamm.castShadow = e.schatten; laub.castShadow = e.schatten;
        stamm.receiveShadow = e.empfaengt; laub.receiveShadow = e.empfaengt;
        laub.customDepthMaterial = e.satz.tiefe; stamm.customDepthMaterial = e.satz.stammTiefe;
        bewahreEzBlattschatten(laub as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>);
        p = { stamm, laub, kapazitaet, stammBlende: stammGeo.blende, laubBlende: laubGeo.blende,
            stammIntervall: stammGeo.intervall, laubIntervall: laubGeo.intervall };
        uebergaenge.current.set(id, p); scene.add(stamm, laub);
      }
      gruppe.forEach((a, i) => {
        p!.stamm.setMatrixAt(i, a.eintrag.matrix);
        p!.stamm.setColorAt(i, a.eintrag.farbe);
        p!.stammBlende.setX(i, -a.beginn); p!.laubBlende.setX(i, -a.beginn);
        p!.stammIntervall.setXYZW(i, ...a.intervall); p!.laubIntervall.setXYZW(i, ...a.intervall);
      });
      setzeEzBelegung(p, gruppe.length);
      p.stamm.instanceMatrix.needsUpdate = true;
      if (p.stamm.instanceColor) p.stamm.instanceColor.needsUpdate = true;
      p.stammBlende.needsUpdate = true; p.laubBlende.needsUpdate = true;
      p.stammIntervall.needsUpdate = true; p.laubIntervall.needsUpdate = true;
    }
  });
  return null;
}
