/**
 * BRACHLAND — Laub zuerst nur in die Tiefe (D1851)
 *
 * Baumkronen sind viele Karten mit Ausschnitt hintereinander. Jede Lage wurde voll beleuchtet, bevor die nächste sie verdeckte. Hier zeichnet
 * jedes Baumnetz zweimal: erst ohne Farbe und Licht nur die Tiefe, danach beleuchtet es allein die Bildpunkte, die vorn geblieben sind.
 * Der Tiefendurchgang entsteht aus demselben Shader, hinter dem letzten Ausschnitt abgeschnitten. Wind, Löcher, Überblendung und Kampfsicht
 * sind deshalb in beiden Durchgängen dieselben. `invariant` verbietet der Grafikkarte, die Lage in beiden Programmen verschieden zu runden.
 * Beides folgt auf die festen Körper: An der Messkamera der Felsmulde liegen bis zu 173 Karten ferner Bäume hintereinander, sichtbar sind sie auf
 * 0,2 % der Bildpunkte, den Rest verdecken Mauer und Fels.
 * Fehlt zu einem Netz der erste Durchgang, zeichnet es wie bisher. Schatten bleiben unberührt. Farben und Stoffe ändern sich nicht.
 */
import { EqualDepth, InstancedMesh, Mesh, Sphere, type Camera, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

/** `rang`: nur nach den festen Körpern zeichnen, `tiefe`: dort außerdem mit Tiefendurchgang. */
export type Laubfolge = 'aus' | 'rang' | 'tiefe';
const wahl = (name: string): Laubfolge => { const w = ORTSPARAMETER.get(name); return w === '1' ? 'tiefe' : w === 'rang' ? 'rang' : 'aus'; };
/** Getrennt messbar, Vorgabe aus: `?welttiefe=1` für die Weltbäume, `?kronentiefe=1` für die Kronen der Felsmulde, mit `=rang` nur die Reihenfolge. */
export const WELTTIEFE = wahl('welttiefe');
export const KRONENTIEFE = wahl('kronentiefe');
export const LAUBTIEFE_AN = WELTTIEFE !== 'aus' || KRONENTIEFE !== 'aus';

/** Hinter den festen Körpern mit Rang 0. Kraut (ab 1) und Boden (500) bleiben danach. */
const RANG = { tiefe: .3, farbe: .4 } as const;
const SCHNITT = '#include <roughnessmap_fragment>';

/** Alles hinter dem letzten Ausschnitt weglassen. Steht dort noch ein `discard`, bleibt der Shader ganz. */
export function nurTiefe(fragment: string): string {
  const i = fragment.indexOf(SCHNITT);
  if (i < 0 || /\bdiscard\b/.test(fragment.slice(i))) return fragment;
  return fragment.slice(0, i) + 'gl_FragColor = vec4(0.0);\n}\n';
}

const fest = new WeakSet<Material>(), tiefen = new WeakMap<Material, { stoff: MeshStandardMaterial; stand: number }>();

function legeFest(m: Material): void {
  if (fest.has(m)) return;
  fest.add(m);
  const baue = m.onBeforeCompile, schluessel = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, gl) { baue.call(this, shader, gl); shader.vertexShader = 'invariant gl_Position;\n' + shader.vertexShader; };
  m.customProgramCacheKey = function () { return schluessel.call(this) + '-festlage'; };
  m.needsUpdate = true;
}

function tiefenstoff(m: MeshStandardMaterial): MeshStandardMaterial {
  legeFest(m);
  let e = tiefen.get(m);
  if (!e) {
    const stoff = m.clone();
    stoff.defines = { ...m.defines };   // three setzt sie beim Klonen zurück, die Kronenform hängt daran
    stoff.userData = {};
    stoff.colorWrite = false;
    stoff.onBeforeRender = (...a) => m.onBeforeRender(...a);
    stoff.onBeforeCompile = (shader, gl) => { m.onBeforeCompile(shader, gl); shader.fragmentShader = nurTiefe(shader.fragmentShader); };
    stoff.customProgramCacheKey = () => m.customProgramCacheKey() + '-laubtiefe';
    m.addEventListener('dispose', () => stoff.dispose());
    tiefen.set(m, e = { stoff, stand: m.version });
  }
  if (e.stand !== m.version) { e.stand = m.version; e.stoff.needsUpdate = true; }
  return e.stoff;
}

const vorn = new WeakSet<Object3D>();

/** Gibt einem Netz seinen Tiefendurchgang. Anzahl, Lagen, Stoff und Sichtbarkeit folgen dem Netz je Bild. */
export function mitLaubtiefe(netz: Mesh): Mesh | null {
  if (vorn.has(netz) || Array.isArray(netz.material) || !(netz.material as MeshStandardMaterial).isMeshStandardMaterial) return null;
  vorn.add(netz);
  const viele = netz instanceof InstancedMesh ? netz : null, kind: Mesh = viele ? new InstancedMesh(netz.geometry, undefined, 0) : new Mesh(netz.geometry);
  const ersatz = new Sphere();
  let gezeichnet: Camera | null = null;
  const folge = () => {
    kind.geometry = netz.geometry; kind.material = tiefenstoff(netz.material as MeshStandardMaterial);
    if (viele) { const k = kind as InstancedMesh; k.count = viele.count; k.instanceMatrix = viele.instanceMatrix; k.instanceColor = viele.instanceColor; k.boundingSphere = viele.boundingSphere ?? ersatz; }
  };
  kind.name = 'Laubtiefe'; kind.castShadow = kind.receiveShadow = false; kind.raycast = () => {};
  // Ebenen und Lage sind dieselben Objekte wie am Netz, auch wenn es ausgeblendet oder verschoben wird.
  kind.layers = netz.layers; kind.matrixAutoUpdate = kind.matrixWorldAutoUpdate = false; kind.matrixWorld = netz.matrixWorld;
  kind.renderOrder = netz.renderOrder + RANG.tiefe; netz.renderOrder += RANG.farbe;
  // three besucht das Kind nach dem Netz: Gekürzte Bündel stehen dann schon.
  kind.frustumCulled = true;
  kind.intersectsFrustum = f => {
    if (viele && !viele.count || netz.frustumCulled && !netz.intersectsFrustum(f)) return false;
    folge(); return true;
  };
  kind.onBeforeRender = (_gl, _szene, kamera) => { gezeichnet = kamera; };
  const davor = netz.onBeforeRender, danach = netz.onAfterRender;
  let alt: { stoff: Material; funktion: Material['depthFunc']; schreibt: boolean } | null = null;
  netz.onBeforeRender = function (gl, szene, kamera, geo, stoff, gruppe) {
    davor.call(this, gl, szene, kamera, geo, stoff, gruppe);
    if (gezeichnet !== kamera || stoff !== netz.material) return;
    alt = { stoff, funktion: stoff.depthFunc, schreibt: stoff.depthWrite };
    stoff.depthFunc = EqualDepth; stoff.depthWrite = false;
  };
  netz.onAfterRender = function (gl, szene, kamera, geo, stoff, gruppe) {
    if (alt) { alt.stoff.depthFunc = alt.funktion; alt.stoff.depthWrite = alt.schreibt; alt = null; }
    gezeichnet = null;
    danach.call(this, gl, szene, kamera, geo, stoff, gruppe);
  };
  folge(); netz.add(kind);
  return kind;
}

/** Neue Baumnetze der Szene einrichten; mehrfach aufrufbar, bereits eingerichtete bleiben. */
export function richteLaubtiefeEin(szene: Object3D, welt = WELTTIEFE, kronen = KRONENTIEFE): number {
  const neu: [Mesh, Laubfolge][] = [];
  szene.traverse(o => {
    if (!(o instanceof Mesh) || vorn.has(o)) return;
    const m = o.material as MeshStandardMaterial;
    const art = o.name.startsWith('baum:') ? welt : /^island_tree_\d/.test(o.name) && m.alphaTest > 0 ? kronen : 'aus';
    if (art !== 'aus') neu.push([o, art]);
  });
  let n = 0;
  for (const [o, art] of neu) {
    if (art === 'rang') { vorn.add(o); o.renderOrder += RANG.farbe; n++; } else if (mitLaubtiefe(o)) n++;
  }
  return n;
}
