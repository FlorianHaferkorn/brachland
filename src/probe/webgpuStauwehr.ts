/**
 * BRACHLAND — WebGPU-Probe Stauwehr (Weg C der Gegenüberstellung, D265, ADR-0015)
 *
 * Frage von Flo (12.11.2026): Wie sähe das Stauwehr aus, wenn wir die fertigen Bausteine von
 * three.js nehmen, wie es die Ein-Prompt-Demos tun? Antwort als Bild, nicht als Tabelle.
 *
 * Eigene Seite (`/probe-webgpu.html`), das Spiel bleibt unberührt. Dieselben Daten wie das Spiel:
 * Höhenfeld und Bäche aus `oental.json`, die Blender-Set-Pieces des Stauwehrs, Laubkarten (D261),
 * dieselbe Kamera wie das Bildtor. Neu und **nur aus three.js**, nicht selbst gebaut:
 * - `WebGPURenderer` mit Node-Materialien,
 * - Himmelsfoto (HDRI, CC0) als Umgebungslicht und Hintergrund,
 * - GTAO (Umgebungsverdeckung), SSR (Spiegelung im Wasser), TRAA (zeitliche Kantenglättung).
 *
 * Der Spiel-Grasteppich, Nebelshader, Kontur und die gerechnete Dämmerung fehlen hier.
 * D532: `?fahrt=wehrwald&uferhalme=1` zeigt instanzierte Uferhalme mit TSL-Wind
 * auf der Vergleichskamera. Schalter: `?ssr=0`, `?ssr=alle`, `?ao=0`, `?traa=0`, `?hdri=0`, `?schatten=0`, `?karten=0`,
 * `?halme=0`, `?bauten=0` (Fehlersuche), `?echt=1` (Querbett,
 * grünes Ufer, Laubkarten wie im Spiel).
 * D726: `?last=1` ergänzt Häuser aus den OSM-Grundrissen (`&radius=` Meter) und Baumstämme (`&staemme=` Anzahl) als
 * dreieckreiche Last mit einheitlichen Node-Materialien; `?meshlets=1` zeichnet sie über `MeshletDrawingPipeline`.
 */
import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, packNormalToRGB, unpackRGBToNormal, metalness, roughness,
  velocity, vec2, vec4, sample, blendColor, texture, positionWorld, vertexColor, uv, mix, color, smoothstep,
} from 'three/tsl';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { ssr } from 'three/examples/jsm/tsl/display/SSRNode.js';
import { traa } from 'three/examples/jsm/tsl/display/TRAANode.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { entpackeWelt } from '../world/osm.js';
import { aufsatzboden, baueHoehenfeld, baueKachelraster } from '../world/lod.js';
import { zerlegeBaender, baueWasserKachel } from '../world/baender.js';
import { BAUWERKE, bauwerkPfad, gesperrt } from '../world/bauwerke.js';
import { baueLaubkarten, schrumpfeHuelle, kartenArtFuer } from '../world/laubkarten.js';
import { STIMMUNG } from '../world/stimmung.js';
import blicke from '../../tools/mess/wasser-blicke.json';
import { baueGebaeude } from '../world/terrain.js';
import { indexiereHausGeometrie } from '../world/hausindex.js';
import { baueUferhalme } from './uferhalme.js';

const suche = new URLSearchParams(location.search);
const aus = (n: string) => suche.get(n) === '0';
const hud = document.getElementById('hud')!;
const start = performance.now();
if (aus('hud')) hud.hidden = true;

interface Ufermessung {
  intervalle: number[];
  gpuZeiten: number[];
  /** Zeit im Bildaufruf auf der CPU. */
  cpuZeiten: number[];
  /** Von der GPU ausgewählte Meshlets und Dreiecke; 0 ohne `?meshlets=1`. */
  meshlets: number;
  meshletDreiecke: number;
  /** Nicht über Meshlets gezeichnete Netze der Last. */
  lastNetze: number;
  lastDreiecke: number;
  speicherMb: number;
  dreiecke: number;
  aufrufe: number;
  halme: number;
  backend: 'WebGPU' | 'WebGL2';
}

declare global {
  interface Window {
    __uferblick?: {
      setzePhase(phase: number): void;
      messe(dauerMs: number): Promise<Ufermessung>;
      /** D726: Stand, nach jedem Bild auf die GPU warten. Absetzen und Gesamtzeit je Bild in ms. */
      messeStand(bilder: number): Promise<{ absetzen: number[]; gesamt: number[] }>;
    };
  }
}

/** Kamera des Bildtors am Stauwehr (D255): Augpunkt, Ziel, Brennweite. */
const KAMERA = { auge: new THREE.Vector3(1068, 48.25, 867), ziel: new THREE.Vector3(1105, 44.19, 842), fov: 42.6 };
/** Halbe Kante des Geländeausschnitts und Raster in Metern. */
const GELAENDE_HALB = 220, GELAENDE_RASTER = 1;
/** Halmersatz: Radius um den Blickpunkt am Boden, Zahl der Halme. */
const HALM_RADIUS = 32, HALM_ZAHL = 220_000;
/** Bilder bis „fertig“ (TRAA braucht Verlauf); `?bilder=` für langsame Software-Renderer. */
const BILDER_BIS_FERTIG = Number(suche.get('bilder') ?? 40);

async function main() {
  // `?webgl=1`: dasselbe Node-System auf dem WebGL2-Backend. Für Bilder ohne GPU (SwiftShader): Dort
  // verliert das WebGPU-Gerät schon bei der einfachsten Nachbearbeitung den Kontakt (12.11.2026,
  // ein Würfel ohne Nachbearbeitung läuft). Auf dem M1 ohne Schalter mit echtem WebGPU.
  const renderer = new THREE.WebGPURenderer({
    antialias: false, forceWebGL: suche.get('webgl') === '1', trackTimestamp: suche.get('gpuzeit') === '1',
  });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Erster Lauf mit 1,0 war zu dunkel (Halme fast schwarz); 1,5 nach Augenmass, nicht gemessen.
  renderer.toneMappingExposure = 1.5;
  renderer.shadowMap.enabled = !aus('schatten');
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  // Nur mit echtem WebGPU: Die Auswahl der Meshlets läuft in Compute-Shadern.
  let meshletInfo: { clusters: number; triangles: number } | undefined;
  if (suche.get('meshlets') === '1') {
    const { MeshletDrawingPipeline } = await import('three/examples/jsm/pipelines/MeshletDrawingPipeline.js');
    const zeichner = new MeshletDrawingPipeline({ occlusionCulling: !aus('verdeckung'), debug: suche.get('meshlets-farbe') === '1' });
    renderer.drawingPipeline = zeichner;
    meshletInfo = zeichner.info;
  }

  if (suche.get('leer') === '1') {
    // Fehlersuche: nur ein Würfel — läuft WebGPU auf diesem Gerät überhaupt?
    const sz = new THREE.Scene(), k = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
    k.position.set(2, 2, 3); k.lookAt(0, 0, 0);
    sz.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()));
    let z = 0;
    renderer.setAnimationLoop(() => { renderer.render(sz, k); if (++z > 40) hud.textContent = `leer ${renderer.info.render.triangles} Dreiecke\nLadezeit 0 s`; });
    return;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(KAMERA.fov, innerWidth / innerHeight, 0.2, 3000);
  camera.position.copy(KAMERA.auge);
  camera.lookAt(KAMERA.ziel);
  const fahrt = suche.get('fahrt') === 'wehrwald' ? blicke.wehrwald : undefined;
  const setzePhase = (phase: number) => {
    if (!fahrt) return;
    const t = THREE.MathUtils.clamp(phase, 0, 1) * (fahrt.punkte.length - 1);
    const i = Math.min(fahrt.punkte.length - 2, Math.floor(t));
    const von = fahrt.punkte[i], nach = fahrt.punkte[i + 1], anteil = t - i;
    const wert = (j: number) => THREE.MathUtils.lerp(von[j], nach[j], anteil);
    camera.position.set(wert(0), wert(1), wert(2));
    camera.lookAt(wert(3), wert(4), wert(5));
  };
  if (fahrt) {
    camera.fov = fahrt.fov;
    camera.updateProjectionMatrix();
    setzePhase(0);
  }

  // Himmelsfoto: Licht und Hintergrund. SSR braucht die äquirektanguläre Karte mit CPU-Daten.
  let himmel: THREE.DataTexture | null = null;
  if (!aus('hdri')) {
    himmel = await new HDRLoader().loadAsync('/himmel/alps_field_1k.hdr');
    himmel.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = himmel;
    scene.background = himmel;
    scene.environmentIntensity = 0.9;
    scene.backgroundIntensity = 0.9;
  } else {
    scene.background = new THREE.Color('#9aa6ab');
  }
  scene.fog = new THREE.Fog('#b9c3c4', 90, 900);

  // Sonne aus `zielbild` (Azimut 42°, Höhe 13°), Farbe neutraler als die Goldnebel-Stimmung.
  const st = STIMMUNG.zielbild;
  const sonne = new THREE.DirectionalLight('#ffe7c4', 3.2);
  const [sx, sy, sz] = st.sonnenstand;
  sonne.position.set(KAMERA.ziel.x + sx * 3, KAMERA.ziel.y + sy * 3, KAMERA.ziel.z + sz * 3);
  sonne.target.position.copy(KAMERA.ziel);
  sonne.castShadow = !aus('schatten');
  sonne.shadow.mapSize.set(4096, 4096);
  const sc = sonne.shadow.camera as THREE.OrthographicCamera;
  sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 800;
  sonne.shadow.bias = -0.0004;
  sonne.shadow.normalBias = 0.04;
  scene.add(sonne, sonne.target);

  // Welt wie im Spiel.
  hud.textContent = 'Welt …';
  const roh = await (await fetch('/world/oental.json')).json();
  const welt = entpackeWelt(roh.welt);
  const feld = baueHoehenfeld(welt);

  // Gelände: Raster um den Blickpunkt, Farbe aus `bodenfarbe`, Wiesen-Scan als Detail.
  hud.textContent = 'Gelände …';
  const mitte = new THREE.Vector2((KAMERA.auge.x + KAMERA.ziel.x) / 2, (KAMERA.auge.z + KAMERA.ziel.z) / 2);
  const n = Math.round(2 * GELAENDE_HALB / GELAENDE_RASTER) + 1;
  const x0 = mitte.x - GELAENDE_HALB, z0 = mitte.y - GELAENDE_HALB;
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = x0 + j * GELAENDE_RASTER, z = z0 + i * GELAENDE_RASTER;
    const k = (i * n + j) * 3;
    pos[k] = x; pos[k + 1] = feld.hoehe(x, z); pos[k + 2] = z;
    feld.bodenfarbe(x, z, c);
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, d = a + n, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const boden = new THREE.BufferGeometry();
  boden.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  boden.setAttribute('color', new THREE.BufferAttribute(col, 3));
  boden.setIndex(idx);
  boden.computeVertexNormals();
  const lader = new THREE.TextureLoader();
  const wiese = await lader.loadAsync('/material/wiese-farbe.webp');
  wiese.wrapS = wiese.wrapT = THREE.RepeatWrapping;
  wiese.colorSpace = THREE.NoColorSpace;
  const bodenMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  // Scan als Modulation (Mittel 0,5, linear — wie D223): ×2 hält die Grundhelligkeit.
  bodenMat.colorNode = vertexColor().rgb.mul(texture(wiese, positionWorld.xz.div(2.5)).rgb.mul(2.0));
  const bodenMesh = new THREE.Mesh(boden, bodenMat);
  bodenMesh.receiveShadow = true;
  scene.add(bodenMesh);

  // Bäche: dieselben Wasserkacheln wie im Spiel, Material für SSR glatt.
  hud.textContent = 'Wasser …';
  const satz = zerlegeBaender(welt, feld);
  const wasserMat = new THREE.MeshStandardNodeMaterial({ color: '#0d120f', roughness: 0.08, metalness: 0 });
  for (const k of baueKachelraster(feld)) {
    if (Math.hypot(k.mitte[0] - mitte.x, k.mitte[1] - mitte.y) - k.radius > GELAENDE_HALB) continue;
    const g = baueWasserKachel(feld, satz, k, 0);
    if (g) scene.add(new THREE.Mesh(g, wasserMat));
  }

  // Set-Pieces des Stauwehrs.
  hud.textContent = 'Stauwehr …';
  const b = BAUWERKE.find(w => w.name === 'stauwehr')!;
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gruppe = new THREE.Group();
  gruppe.position.set(b.ursprung.x, b.h0, b.ursprung.z);
  scene.add(gruppe);
  let kartenZahl = 0;
  for (const teil of aus('bauten') ? [] : b.dateien) {
    if (teil === 'wasser') continue;
    const { scene: s } = await gltf.loadAsync(bauwerkPfad(b, teil));
    s.updateMatrixWorld(true);
    const huellen: THREE.Mesh[] = [];
    s.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      if (Array.isArray(o.material)) o.material = o.material[0];
      // Farne und Schilf sind dünne Flächen: beidseitig, sonst stehen sie von hinten schwarz.
      if (teil === 'gruen') (o.material as THREE.Material).side = THREE.DoubleSide;
      if (teil === 'gruen' && kartenArtFuer(o.name)) huellen.push(o);
    });
    for (const [i, o] of (aus('karten') ? [] : huellen).entries()) {
      const art = kartenArtFuer(o.name)!;
      const sk = new THREE.Vector3(); o.getWorldScale(sk);
      const skala = Math.cbrt(Math.abs(sk.x * sk.y * sk.z)) || 1;
      const k = baueLaubkarten(o.geometry as THREE.BufferGeometry, art, i + 1, 1, skala);
      o.geometry = schrumpfeHuelle(o.geometry as THREE.BufferGeometry, 0.4, skala);
      (o.material as THREE.MeshStandardMaterial).color.multiplyScalar(0.4);
      o.add(k.mesh);
      kartenZahl += k.anzahl;
    }
    gruppe.add(s);
  }

  // Dreieckreiche Last: ein Netz je Haus, Stämme als Instanzen. Vertexfarbe über `colorNode`, weil die Meshlet-Pipeline
  // Materialien mit `vertexColors`, beidseitige und flach schattierte Netze ablehnt. In allen Vergleichsfällen gleich.
  let lastNetze = 0, lastDreiecke = 0;
  if (suche.get('last') === '1') {
    hud.textContent = 'Häuser …';
    const radius = Number(suche.get('radius') ?? 700), hausboden = aufsatzboden(feld);
    const hausMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
    hausMat.colorNode = vertexColor().rgb;
    const merke = (o: THREE.Mesh, anzahl = 1) => {
      o.castShadow = o.receiveShadow = true;
      lastNetze++;
      lastDreiecke += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * anzahl;
      scene.add(o);
    };
    const nah = baueKachelraster(feld).filter(k => Math.hypot(k.mitte[0] - mitte.x, k.mitte[1] - mitte.y) - k.radius < radius);
    for (const nr of new Set(nah.flatMap(k => satz.gebaeude.get(`${k.ix}:${k.iz}`) ?? []))) {
      const roh = baueGebaeude(welt, hausboden, [welt.gebaeude[nr]]);
      if (!roh) continue;
      const klein = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) klein.setAttribute(name, roh.getAttribute(name));
      if (roh.index) klein.setIndex(roh.index);
      merke(new THREE.Mesh(indexiereHausGeometrie(klein), hausMat));
    }
    hud.textContent = 'Stämme …';
    // Die Baumdateien führen Stamm und durchscheinendes Laub in einem Netz; das lehnt die Meshlet-Pipeline ab.
    const stamm = new THREE.CylinderGeometry(0.14, 0.34, 18, 24, 48, true).translate(0, 8.8, 0);
    const stammMat = new THREE.MeshStandardNodeMaterial({ color: '#5a4a38', roughness: 0.95, metalness: 0 });
    const zahl = Number(suche.get('staemme') ?? 1500), staemme = new THREE.InstancedMesh(stamm, stammMat, zahl);
    let z = 4711;
    const wuerfel = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };
    const ort = new THREE.Matrix4(), dreh = new THREE.Quaternion(), hoch = new THREE.Vector3(0, 1, 0), wo = new THREE.Vector3(), mass = new THREE.Vector3();
    for (let i = 0; i < zahl; i++) {
      const r = 25 + (GELAENDE_HALB - 30) * Math.sqrt(wuerfel()), w = wuerfel() * Math.PI * 2;
      const x = mitte.x + Math.cos(w) * r, y = mitte.y + Math.sin(w) * r;
      if (feld.wasserTiefe(x, y) > 0.02) { ort.makeScale(0.001, 0.001, 0.001).setPosition(x, -50, y); staemme.setMatrixAt(i, ort); continue; }
      ort.compose(wo.set(x, feld.hoehe(x, y), y), dreh.setFromAxisAngle(hoch, wuerfel() * Math.PI * 2), mass.setScalar(0.8 + wuerfel() * 0.5));
      staemme.setMatrixAt(i, ort);
    }
    staemme.frustumCulled = false;
    merke(staemme, zahl);
  }

  // Halmersatz: ein Halm, instanziert, Positionen aus einem Seed. Normale nach oben wie im
  // Spiel (D121), damit die Wiese als Fläche schattiert und nicht als Stoppeln.
  hud.textContent = 'Halme …';
  const ufer = suche.get('uferhalme') === '1' && !aus('halme') ? baueUferhalme(welt, feld, (x, z) => {
    // Auf dem tatsächlich gezeichneten Dreieck wurzeln, auch an steilen Uferkanten.
    const gx = (x - x0) / GELAENDE_RASTER, gz = (z - z0) / GELAENDE_RASTER;
    const ix = Math.floor(gx), iz = Math.floor(gz), u = gx - ix, v = gz - iz;
    const k = (iz * n + ix) * 3 + 1;
    const a = pos[k], b = pos[k + 3], d = pos[k + n * 3], e = pos[k + n * 3 + 3];
    return u + v <= 1 ? a + u * (b - a) + v * (d - a) : e + (1 - u) * (d - e) + (1 - v) * (b - e);
  }) : null;
  const gesetzt = ufer?.anzahl ?? (aus('halme') ? 0 : setzeHalmersatz());
  if (ufer) scene.add(ufer.mesh);

  function setzeHalmersatz() {
    const halm = new THREE.BufferGeometry();
    const hp = [-0.5, 0, 0, 0.5, 0, 0, -0.35, 0.45, 0, 0.35, 0.45, 0, -0.15, 0.8, 0, 0.15, 0.8, 0, 0, 1, 0];
    halm.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    halm.setAttribute('normal', new THREE.Float32BufferAttribute(hp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    halm.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.45, 1, 0.45, 0, 0.8, 1, 0.8, 0.5, 1], 2));
    halm.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
    const halmMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
    halmMat.colorNode = mix(color('#3d4d1e'), color('#a8b85e'), uv().y);
    const halme = new THREE.InstancedMesh(halm, halmMat, HALM_ZAHL);
    const blick = new THREE.Vector2(KAMERA.auge.x + (KAMERA.ziel.x - KAMERA.auge.x) * 0.4, KAMERA.auge.z + (KAMERA.ziel.z - KAMERA.auge.z) * 0.4);
    let a = 12345;
    const zuf = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sk = new THREE.Vector3(), p = new THREE.Vector3(), achse = new THREE.Vector3();
    let gesetzt = 0;
    for (let i = 0; i < HALM_ZAHL * 3 && gesetzt < HALM_ZAHL; i++) {
      const r = HALM_RADIUS * Math.sqrt(zuf()), w = zuf() * Math.PI * 2;
      const x = blick.x + Math.cos(w) * r, z = blick.y + Math.sin(w) * r;
      const biom = feld.biom(x, z);
      if ((biom !== 'wiese' && biom !== 'gebuesch' && !(biom === 'wald' && zuf() < 0.25)) || feld.wasserTiefe(x, z) > 0.02 || gesperrt(x, z, 'streu') && zuf() < 0.5) continue;
      p.set(x, feld.hoehe(x, z), z);
      q.setFromAxisAngle(achse.set(0, 1, 0), zuf() * Math.PI * 2)
        .multiply(new THREE.Quaternion().setFromAxisAngle(achse.set(1, 0, 0), (zuf() - 0.5) * 0.6));
      const h = 0.25 + zuf() * 0.45;
      sk.set(0.035 + zuf() * 0.03, h, 1);
      m.compose(p, q, sk);
      halme.setMatrixAt(gesetzt, m);
      c.setHSL(0.2 + zuf() * 0.06, 0.45, 0.35 + zuf() * 0.2);
      halme.setColorAt(gesetzt, c);
      gesetzt++;
    }
    halme.count = gesetzt;
    halme.receiveShadow = true;
    halme.castShadow = false;
    halme.frustumCulled = false;
    scene.add(halme);
    return gesetzt;
  }

  // Nachbearbeitung, nur fertige Bausteine.
  const pipeline = new THREE.RenderPipeline(renderer);
  const szene = pass(scene, camera);
  // Fehlersuche: `?mrt=` wählt die Zusatzziele (Vorgabe alle); `?mrt=0` keine.
  const ziele = (suche.get('mrt') ?? 'normal,metalrough,velocity').split(',');
  if (suche.get('mrt') !== '0') szene.setMRT(mrt({
    output,
    ...(ziele.includes('normal') ? { normal: packNormalToRGB(normalView) } : {}),
    ...(ziele.includes('metalrough') ? { metalrough: vec2(metalness, roughness) } : {}),
    ...(ziele.includes('velocity') ? { velocity } : {}),
  }));
  const farbe = szene.getTextureNode('output');
  const tiefe = szene.getTextureNode('depth');
  const normalTex = szene.getTextureNode('normal');
  const mr = szene.getTextureNode('metalrough');
  const geschw = szene.getTextureNode('velocity');
  const normale = sample((u) => unpackRGBToNormal(normalTex.sample(u)));
  // SSR liest das Rohbild als Textur (`sample`), deshalb zuerst; die Verdeckung danach.
  let bild = vec4(farbe) as unknown as THREE.Node<'vec4'>;
  if (!aus('ssr')) {
    const r = ssr(farbe, tiefe, normale, {
      metalnessNode: mr.r, roughnessNode: mr.g, camera, reflectNonMetals: true,
      ...(himmel ? { environmentNode: himmel } : {}),
    });
    // Glattes Wasser behält SSR. Auf mattem Gras und Gelände erzeugten die
    // verschwommenen Treffer dunkle Flecken jenseits der Wasserlinie.
    const gewicht = suche.get('ssr') === 'alle' ? r.a : r.a.mul(smoothstep(0.10, 0.24, mr.g).oneMinus());
    bild = blendColor(farbe, vec4(r.rgb, gewicht)) as unknown as THREE.Node<'vec4'>;
  }
  if (!aus('ao')) {
    const v = ao(tiefe, normale, camera);
    v.resolutionScale = 0.5;
    // Verdeckung zu 60 %: voll gab es schwarze Wiesen (erster Lauf).
    bild = vec4(bild.rgb.mul(mix(1.0, v.getTextureNode().r, 0.6)), bild.a) as unknown as THREE.Node<'vec4'>;
  }
  pipeline.outputNode = suche.get('mrt') !== null ? farbe : aus('traa') ? bild : traa(bild, tiefe, geschw, camera);

  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  const gpuZeit = backend === 'WebGPU' && suche.get('gpuzeit') === '1' && renderer.hasFeature('timestamp-query');
  let lauf: {
    start: number;
    dauer: number;
    ergebnis: Ufermessung;
    einloesen: (ergebnis: Ufermessung) => void;
  } | undefined;
  let gpuProbe: Promise<void> | undefined;
  if (fahrt) window.__uferblick = {
    setzePhase,
    async messeStand(anzahl) {
      renderer.setAnimationLoop(null);
      const absetzen: number[] = [], gesamt: number[] = [];
      const seite = renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<undefined> } }; gl?: WebGL2RenderingContext };
      const fertig = () => seite.device ? seite.device.queue.onSubmittedWorkDone() : Promise.resolve(seite.gl!.finish());
      for (let i = 0; i < anzahl; i++) {
        await new Promise(requestAnimationFrame);
        await fertig();
        const t0 = performance.now();
        pipeline.render();
        const t1 = performance.now();
        await fertig();
        absetzen.push(t1 - t0); gesamt.push(performance.now() - t0);
      }
      renderer.setAnimationLoop(zeichne);
      return { absetzen, gesamt };
    },
    messe(dauer) {
      if (lauf || !Number.isFinite(dauer) || dauer <= 0) throw new Error('Messdauer oder laufende Ufermessung prüfen.');
      return new Promise(einloesen => {
        lauf = { start: 0, dauer, einloesen, ergebnis: {
          intervalle: [], gpuZeiten: [], cpuZeiten: [], meshlets: 0, meshletDreiecke: 0, lastNetze, lastDreiecke, speicherMb: 0, dreiecke: 0, aufrufe: 0, halme: gesetzt, backend,
        } };
      });
    },
  };

  let bilder = 0, letzte = performance.now();
  const zeiten: number[] = [];
  const zeichne = () => {
    const t = performance.now();
    const dt = t - letzte;
    zeiten.push(dt); letzte = t;
    if (zeiten.length > 30) zeiten.shift();
    const messung = lauf;
    if (messung) {
      if (messung.start === 0) messung.start = t;
      else messung.ergebnis.intervalle.push(dt);
      setzePhase((t - messung.start) / messung.dauer);
    }
    if (ufer) ufer.setzeZeit((t - start) / 1000);
    const vorBild = performance.now();
    if (aus('pipeline')) renderer.render(scene, camera); else pipeline.render();
    messung?.ergebnis.cpuZeiten.push(performance.now() - vorBild);
    bilder++;
    const info = renderer.info.render;
    if (gpuZeit && !gpuProbe && bilder % 12 === 0) {
      gpuProbe = renderer.resolveTimestampsAsync().then(ms => {
        if (ms !== undefined && Number.isFinite(ms) && ms > 0) messung?.ergebnis.gpuZeiten.push(ms);
      }).finally(() => { gpuProbe = undefined; });
    }
    if (messung && t - messung.start >= messung.dauer) {
      lauf = undefined;
      messung.ergebnis.dreiecke = info.triangles;
      messung.ergebnis.aufrufe = info.drawCalls;
      messung.ergebnis.meshlets = meshletInfo?.clusters ?? 0;
      messung.ergebnis.meshletDreiecke = meshletInfo?.triangles ?? 0;
      messung.ergebnis.speicherMb = (renderer.info.memory as { total?: number }).total! / 1048576;
      if (gpuProbe) void gpuProbe.then(() => messung.einloesen(messung.ergebnis));
      else messung.einloesen(messung.ergebnis);
    }
    // Die Anzeige muss nicht je Animationstakt neu gesetzt werden.
    if (bilder % 10 !== 0 && bilder !== BILDER_BIS_FERTIG + 1) return;
    const ms = zeiten.reduce((s, x) => s + x, 0) / zeiten.length;
    // „Ladezeit … s" erst nach 40 Bildern: TRAA braucht Verlauf, sonst misst man das erste, rohe Bild.
    hud.textContent = `WebGPU-Probe Stauwehr (${backend})\n${info.triangles.toLocaleString('de-DE')} Dreiecke\n${info.drawCalls} Aufrufe\n${kartenZahl.toLocaleString('de-DE')} Karten, ${gesetzt.toLocaleString('de-DE')} Halme\n${ms.toFixed(1)} ms je Bild`
      + (bilder > BILDER_BIS_FERTIG ? `\nLadezeit ${((t - start) / 1000).toFixed(1)} s` : '');
  };
  renderer.setAnimationLoop(zeichne);
}

main().catch(e => { hud.textContent = 'Fehler: ' + (e as Error).message; console.error(e); });
