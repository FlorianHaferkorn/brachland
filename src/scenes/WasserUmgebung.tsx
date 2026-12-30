/** Wasserhimmel und optionaler lokaler Szenenreflex am Stauwehr. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { baueHimmel, setzeHimmel, HIMMEL_PHYSIK_AN, type HimmelWerte } from '../world/himmel.js';
import type { WasserReflexProbe } from '../world/bandmaterial.js';

const WasserHimmel = createContext<THREE.Texture | null>(null);

const FILTER_HALTEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('wasserfilter') !== '0' && !HIMMEL_PHYSIK_AN;

export function neuerWasserfilter(renderer: THREE.WebGLRenderer) {
  const wuerfel = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace,
    generateMipmaps: false, depthBuffer: false,
  });
  const kamera = new THREE.CubeCamera(0.1, 10, wuerfel);
  const filter = new THREE.PMREMGenerator(renderer);
  return {
    kamera, filter, szene: new THREE.Scene(),
    himmel: null as THREE.Mesh | null, ziel: null as THREE.WebGLCubeRenderTarget | null,
    freigeben() {
      if (this.himmel) {
        this.himmel.geometry.dispose();
        (this.himmel.material as THREE.ShaderMaterial).dispose();
      }
      this.ziel?.dispose();
      filter.dispose();
      kamera.renderTarget.dispose();
    },
  };
}
type Wasserfilter = ReturnType<typeof neuerWasserfilter>;

/**
 * Sechs kleine Ansichten enthalten nur die vorhandene Himmelskugel. Kein
 * Welt-Render und keine globale scene.environment. Die Aufnahme bleibt linear:
 * Belichtung und Tone Mapping erfolgen erst beim Zeichnen der Wasseroberflaeche.
 * Ohne Puffer besitzt der Aufrufer das Ergebnis. Mit Puffer bleibt es bis zum Abbau beim Filter.
 */
export function baueWasserUmgebung(renderer: THREE.WebGLRenderer, werte: HimmelWerte, puffer?: Wasserfilter): THREE.WebGLRenderTarget {
  const himmel = puffer?.himmel ?? baueHimmel(werte);
  if (puffer?.himmel) setzeHimmel(himmel, werte);
  if (puffer) puffer.himmel = himmel;
  const material = himmel.material as THREE.ShaderMaterial;
  material.toneMapped = false;
  const szene = puffer?.szene ?? new THREE.Scene();
  if (himmel.parent !== szene) szene.add(himmel);
  const { kamera, filter } = puffer ?? neuerWasserfilter(renderer);
  const vorher = renderer.getRenderTarget();
  const seite = renderer.getActiveCubeFace();
  const stufe = renderer.getActiveMipmapLevel();
  const xr = renderer.xr.enabled;
  const automatischLoeschen = renderer.autoClear;
  try {
    kamera.update(renderer, szene);
    // Alle sechs Seiten und alle Filterstufen werden bei jedem Lichtwechsel neu gezeichnet.
    const ergebnis = filter.fromCubemap(kamera.renderTarget.texture, puffer?.ziel);
    if (puffer) puffer.ziel = ergebnis;
    ergebnis.texture.name = 'BRACHLAND Wasserhimmel';
    return ergebnis;
  } finally {
    renderer.setRenderTarget(vorher, seite, stufe);
    renderer.xr.enabled = xr;
    renderer.autoClear = automatischLoeschen;
    if (!puffer) {
      filter.dispose();
      kamera.renderTarget.dispose();
      himmel.geometry.dispose();
      material.dispose();
    }
  }
}

/** Einmal beim Lichtwechsel erzeugen und mit allen Wasser-Materialien teilen. */
export function WasserUmgebung({ werte, children }: { werte: HimmelWerte; children: ReactNode }) {
  const { gl } = useThree();
  const [textur, setzeTextur] = useState<THREE.Texture | null>(null);
  const aufnahme = useRef<Wasserfilter | undefined>(undefined);
  useEffect(() => {
    if (!FILTER_HALTEN) return;
    const puffer = neuerWasserfilter(gl);
    aufnahme.current = puffer;
    return () => {
      aufnahme.current = undefined;
      puffer.freigeben();
    };
  }, [gl]);
  const { zenit, horizont, dunst, sonne, sonnenstand: [x, y, z], scheibe, hof, wolken, klarverlauf, atmosphaere, kalender, mittagslicht } = werte;
  useEffect(() => {
    const puffer = aufnahme.current;
    const ziel = baueWasserUmgebung(gl, {
      zenit, horizont, dunst, sonne, sonnenstand: [x, y, z], scheibe, hof, wolken, klarverlauf, atmosphaere, kalender, mittagslicht,
    }, puffer);
    setzeTextur(ziel.texture);
    if (!puffer) return () => ziel.dispose();
  }, [gl, zenit, horizont, dunst, sonne, x, y, z, scheibe, hof, wolken, klarverlauf, atmosphaere, kalender, mittagslicht]);
  return <WasserHimmel.Provider value={textur}>{children}</WasserHimmel.Provider>;
}

/** Auch spaeter geladene Wasserflaechen bekommen die aktuelle Aufnahme. */
export function useWasserUmgebung(material: THREE.MeshStandardMaterial, aktiv = true): void {
  const textur = useContext(WasserHimmel);
  useEffect(() => {
    if (!aktiv) return;
    const vorher = material.envMap;
    material.envMap = textur;
    material.needsUpdate = true;
    return () => {
      if (material.envMap === textur) {
        material.envMap = vorher;
        material.needsUpdate = true;
      }
    };
  }, [material, textur, aktiv]);
}

function szenenwuerfel(weite = 500) {
  const target = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace,
    generateMipmaps: false, depthBuffer: true,
  });
  return { target, kamera: new THREE.CubeCamera(0.5, weite, target),
    viewport: new THREE.Vector4(), scissor: new THREE.Vector4(), position: new THREE.Vector3(),
    naechster: 0, gesperrt: false, statistik: { aufnahmen: 0, letzteCpuMs: 0, aufrufe: 0, dreiecke: 0 } };
}

/** Dieselbe lineare Aufnahme für Wehr und Regen. Während der Aufnahme
 * dürfen Empfänger die gerade beschriebene Textur nicht lesen. */
function zeichneUmgebung(gl: THREE.WebGLRenderer, scene: THREE.Scene, daten: ReturnType<typeof szenenwuerfel>,
  auslassen: (m: THREE.Material) => boolean, flaeche?: number) {
  const ausgeblendet = new Map<THREE.Material, boolean>();
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (auslassen(m) && !ausgeblendet.has(m)) ausgeblendet.set(m, m.visible);
    }
  });
  const vorher = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), stufe = gl.getActiveMipmapLevel();
  const xr = gl.xr.enabled, schatten = gl.shadowMap.autoUpdate, schattenUpdate = gl.shadowMap.needsUpdate;
  const autoClear = gl.autoClear, scissorTest = gl.getScissorTest(), infoReset = gl.info.autoReset;
  gl.getViewport(daten.viewport); gl.getScissor(daten.scissor);
  try {
    for (const m of ausgeblendet.keys()) m.visible = false;
    gl.xr.enabled = false; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = false;
    gl.info.autoReset = false; gl.autoClear = true; gl.setScissorTest(false);
    const kamera = daten.kamera;
    if (flaeche === undefined) kamera.update(gl, scene);
    else {
      kamera.updateMatrixWorld();
      if (kamera.coordinateSystem !== gl.coordinateSystem) {
        kamera.coordinateSystem = gl.coordinateSystem;
        kamera.updateCoordinateSystem();
      }
      gl.setRenderTarget(daten.target, flaeche);
      gl.render(scene, kamera.children[flaeche] as THREE.Camera);
    }
  } finally {
    for (const [m, sichtbar] of ausgeblendet) m.visible = sichtbar;
    gl.setRenderTarget(vorher, seite, stufe);
    gl.setViewport(daten.viewport); gl.setScissor(daten.scissor); gl.setScissorTest(scissorTest);
    gl.xr.enabled = xr; gl.shadowMap.autoUpdate = schatten; gl.shadowMap.needsUpdate = schattenUpdate;
    gl.autoClear = autoClear; gl.info.autoReset = infoReset;
  }
}

/** D1666. Eine Würfelseite pro Bild, erst den vollständigen Würfel
 * veröffentlichen. Setzungen für die Nahaufnahme in m und s. */
export function bauePfuetzenprobe(probe: WasserReflexProbe, sichtbar: WeakSet<THREE.Material>) {
  const puffer = [szenenwuerfel(85), szenenwuerfel(85)];
  let index = 0, seite = 0, naechster = 0, gesperrt = false;
  const auslassen = (m: THREE.Material) => !sichtbar.has(m);
  return {
    schritt(gl: THREE.WebGLRenderer, szene: THREE.Scene, jetzt: number, ort: THREE.Vector3,
      boden: (x: number, z: number) => number) {
      if (gesperrt) return;
      const daten = puffer[index], p = daten.kamera.position;
      if (seite === 0) {
        const d = Math.hypot(ort.x-probe.mitte.value.x, ort.z-probe.mitte.value.z);
        if (jetzt < naechster && d < 3) return;
        p.set(ort.x, boden(ort.x,ort.z)+.3, ort.z);
      }
      try {
        zeichneUmgebung(gl, szene, daten, auslassen, seite);
      } catch (fehler) {
        gesperrt = true;
        probe.bereit.value = 0;
        console.error('Pfützenspiegel:', fehler);
        return;
      }
      if (++seite < 6) return;
      probe.mitte.value.copy(p);
      probe.karte.value = daten.target.texture;
      probe.bereit.value = 1;
      index = 1-index;
      seite = 0;
      naechster = jetzt+1.5;
    },
    dispose() {
      probe.bereit.value = 0;
      probe.karte.value = null;
      for (const daten of puffer) daten.target.dispose();
    },
  };
}

/**
 * Opt-in-Probe fuer einen begrenzten Abschnitt: Sechs lineare, gedrosselte
 * Szenenansichten direkt ueber dem Wasserspiegel, ohne scene.environment.
 * Es ist eine punktfoermige Umgebungskarte, kein parallaxenkorrekter Spiegel.
 */
export function WasserSzeneProbe({ probe, mitte, ziel }: {
  probe: WasserReflexProbe; mitte: THREE.Vector3; ziel: RefObject<THREE.Object3D | null>;
}) {
  const { gl, scene } = useThree();
  const [daten] = useState(() => szenenwuerfel());
  useEffect(() => {
    probe.mitte.value.copy(mitte);
    scene.userData.wasserReflexMessung = daten.statistik;
    return () => {
      if (scene.userData.wasserReflexMessung === daten.statistik) delete scene.userData.wasserReflexMessung;
      probe.bereit.value = 0; probe.karte.value = null; daten.target.dispose();
    };
  }, [daten, mitte, probe, scene]);

  useFrame(({ clock }) => {
    if (daten.gesperrt || !ziel.current) return;
    ziel.current.getWorldPosition(daten.position);
    if (daten.position.distanceToSquared(mitte) > 150 * 150) { probe.bereit.value = 0; return; }
    const jetzt = clock.elapsedTime;
    if (jetzt < daten.naechster) return;
    daten.naechster = jetzt + 1.5;
    daten.kamera.position.copy(mitte); daten.kamera.position.y += 0.3;

    const beginn = performance.now(), aufrufe = gl.info.render.calls, dreiecke = gl.info.render.triangles;
    try {
      zeichneUmgebung(gl, scene, daten, m => m.userData.istWasser);
      daten.statistik.aufnahmen++;
      daten.statistik.letzteCpuMs = performance.now() - beginn;
      daten.statistik.aufrufe = gl.info.render.calls - aufrufe;
      daten.statistik.dreiecke = gl.info.render.triangles - dreiecke;
      probe.karte.value = daten.target.texture; probe.bereit.value = 1;
    } catch (fehler) {
      // Ein fehlgeschlagener Capture darf weder Wasser noch Renderer lahmlegen.
      daten.gesperrt = true; probe.bereit.value = 0;
      console.error('Wasserreflex-Probe:', fehler);
    }
  });
  return null;
}
