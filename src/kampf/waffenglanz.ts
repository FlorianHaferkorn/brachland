/**
 * BRACHLAND — Spiegelung der Umgebung an den festen Waffen (D600).
 *
 * D598 hat der Teil-Axt (`?axtbau=`) eine eigene Umgebungskarte gegeben (`teilwaffe.ts`, `setzeWaffenUmgebung`): ohne
 * `scene.environment` (Vorgabe ohne `?echt=1`/`?umlicht=1`/`?hdri=1`) spiegelt Metall in three.js nichts ausser der Sonne
 * und liest matt, egal welche Rauheit (Flo 06.12.2026: „zu matt“). D600 hängt dieselbe Karte an die Modelle aus
 * `public/figuren/kampf/waffen.glb` — **nur an Metall und Glanzstoffen** (`GLANZSTOFFE`: Klingen, Beschläge, Messing,
 * Blech, Horn, geöltes Hickory), standardmässig an; `?waffenspiegel=0` schaltet sie für den A/B-Vergleich ab.
 *
 * Nur Spiegelung: Der diffuse Anteil der Umgebung (`indirectDiffuse` aus `iblIrradiance`) wird im Shader genullt, die
 * Halbkugel der Szene gibt das Grundlicht wie bisher — die Waffe wird nicht heller als ihre Umgebung, und Licht und
 * Stimmung der Szene (ADR-0018, `RegionsSzene` `STIMMUNG`) bleiben unberührt. Anders als D598 (`iblIrradiance *= 0`)
 * bleibt die Mehrfachstreuung des Glanzes (`multiScattering × irradiance`) erhalten: rauer Stahl verliert sonst bei
 * Rauheit 0,5–0,7 sichtbar Glanzenergie (three.js `lights_physical_pars_fragment`, r187).
 *
 * Kosten: eine PMREM-Karte für alle Waffen (`RegionsSzene` `WaffenUmgebung`), neu gebacken nur, wenn sich der Himmel
 * merklich ändert (`spiegelVeraltet`, Schwelle `SPIEGEL_SCHWELLE`), nie je Bild; je Bild nur die Stärke (Uniform).
 * Keine neuen Netze, also keine zusätzlichen Draw Calls; eine Shader-Variante mehr (`waffenglanz-d600`).
 */
import * as THREE from 'three';

/** `?waffenspiegel=0` schaltet die Spiegelung der festen Waffen und der Teil-Axt ab (A/B am M1). */
export const WAFFENSPIEGEL_AN = typeof location === 'undefined'
  || new URLSearchParams(location.search).get('waffenspiegel') !== '0';

/**
 * Stoffe aus `waffen.glb`, die spiegeln: Metall (DarkSteel, Steel, Geblaeut, Blank, Messing, Blech) und glatte
 * Nichtmetalle mit eigener Glanzschicht (Horn, Hirschhorn poliert, Hickory geölt). Holz roh und Leder bleiben ohne —
 * ihr Glanz ist bei Rauheit 0,6–0,8 unter dem Grundlicht nicht zu sehen und kostete nur die Shader-Variante.
 */
export const GLANZSTOFFE = /^(DarkSteel|Steel|Geblaeut|Blank|Messing|Blech|Horn|Hirschhorn|HickoryGeoelt)(\.\d+)?$/;

/** Ab dieser Abweichung (lineare Farbe bzw. Richtung, grösster Einzelwert) wird die Karte neu gebacken. */
export const SPIEGEL_SCHWELLE = 0.01;
/** Gewicht der Sonnenrichtung im Abdruck: 0,25 → Schwelle 0,01 entspricht 0,04 rad ≈ 2,3°. */
export const SONNE_GEWICHT = 0.25;

const ALT = 'vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;';
/** Der Physik-Block von three.js mit genulltem diffusem Umgebungsanteil (nur wenn die Zeile so dasteht). */
export const PHYSIK_NUR_GLANZ = THREE.ShaderChunk.lights_physical_pars_fragment.includes(ALT)
  ? THREE.ShaderChunk.lights_physical_pars_fragment.replace(ALT, 'vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance * ( 1.0 - uNurGlanz );')
  : null;
if (!PHYSIK_NUR_GLANZ) console.warn('waffenglanz: three.js-Physikblock unbekannt — Rückfall iblIrradiance × 0');

const NUR_GLANZ = { value: 0 };
const umgebung: { karte: THREE.Texture | null; staerke: number } = { karte: null, staerke: 1 };
const stoffe = new Set<THREE.MeshStandardMaterial>();

function kleide(m: THREE.MeshStandardMaterial) {
  const vorher = m.envMap !== null;
  m.envMap = umgebung.karte;
  m.envMapIntensity = umgebung.staerke;
  if (vorher !== (umgebung.karte !== null)) m.needsUpdate = true;
}

function ruesteAus(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = s => {
    s.uniforms.uNurGlanz = NUR_GLANZ;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNurGlanz;');
    s.fragmentShader = PHYSIK_NUR_GLANZ
      ? s.fragmentShader.replace('#include <lights_physical_pars_fragment>', PHYSIK_NUR_GLANZ)
      : s.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance *= 1.0 - uNurGlanz;');
  };
  m.customProgramCacheKey = () => 'waffenglanz-d600';
  stoffe.add(m);
  m.addEventListener('dispose', () => stoffe.delete(m));
  kleide(m);
}

/** Ob ein Material spiegeln soll: gebackener Waffenstoff (D575, `kleideWaffen`) mit einem Namen aus `GLANZSTOFFE`. */
export function istGlanzstoff(m: THREE.Material): m is THREE.MeshStandardMaterial {
  return m instanceof THREE.MeshStandardMaterial && m.userData.waffenstoff === true && !m.userData.teilstoff
    && GLANZSTOFFE.test(m.name);
}

/**
 * Meldet die Glanzstoffe unter `wurzel` an — nach `kleideWaffen` **und nach jedem Klonen** der Materialien
 * (`Material.clone` übernimmt `onBeforeCompile` nicht). Mehrfach aufrufbar; gibt die Zahl neu angemeldeter Stoffe zurück.
 */
export function glaenzeWaffen(wurzel: THREE.Object3D): number {
  let neu = 0;
  wurzel.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!istGlanzstoff(m) || stoffe.has(m)) continue;
      ruesteAus(m); neu++;
    }
  });
  return neu;
}

/** Setzt (oder nimmt mit `null`) die Umgebungskarte aller angemeldeten Glanzstoffe; `staerke` wie `setzeWaffenUmgebung`. */
export function setzeGlanzUmgebung(karte: THREE.Texture | null, staerke = 1): void {
  umgebung.karte = karte; umgebung.staerke = staerke;
  NUR_GLANZ.value = karte ? 1 : 0;
  for (const m of stoffe) kleide(m);
}

/** Stärke je Bild (Tageslicht) — ohne Neuaufbau des Shaders. */
export function setzeGlanzStaerke(staerke: number): void {
  if (umgebung.staerke === staerke) return;
  umgebung.staerke = staerke;
  for (const m of stoffe) m.envMapIntensity = staerke;
}

/** Für Tests und Messung. */
export function glanzUmgebung(): Readonly<{ karte: THREE.Texture | null; staerke: number; stoffe: number; nurGlanz: number }> {
  return { ...umgebung, stoffe: stoffe.size, nurGlanz: NUR_GLANZ.value };
}

/** Werte des Himmels, aus denen die Karte gebacken wird (Farben linear, Sonnenrichtung normiert). */
export interface HimmelFuerSpiegel {
  farben: THREE.ColorRepresentation[];
  sonnenstand: readonly [number, number, number] | readonly number[];
  wolken?: number;
}

/** Abdruck des Himmels als Zahlenreihe — Grundlage für `spiegelVeraltet`. */
export function himmelAbdruck(h: HimmelFuerSpiegel): number[] {
  const aus: number[] = [];
  const c = new THREE.Color();
  for (const f of h.farben) { c.set(f); aus.push(c.r, c.g, c.b); }
  const r = new THREE.Vector3(h.sonnenstand[0], h.sonnenstand[1], h.sonnenstand[2]).normalize();
  // Sonnenrichtung gedämpft: 0,01 im Abdruck ≈ 2,3° (die Sonne zieht im Tageslauf bis 1,4° je 2-s-Schritt, 325° am Tag)
  aus.push(r.x * SONNE_GEWICHT, r.y * SONNE_GEWICHT, r.z * SONNE_GEWICHT, h.wolken ?? 0);
  return aus;
}

/**
 * Muss die Karte neu gebacken werden? Ja ohne alte Karte oder wenn ein Wert um mehr als `schwelle` abweicht. Die
 * Tageszeit rückt alle 2 s ein Stück vor (`main.tsx`); ohne Schwelle würde die Karte alle 2 s neu gebacken.
 */
export function spiegelVeraltet(alt: number[] | null, neu: number[], schwelle = SPIEGEL_SCHWELLE): boolean {
  if (!alt || alt.length !== neu.length) return true;
  for (let i = 0; i < neu.length; i++) if (Math.abs(alt[i] - neu[i]) > schwelle) return true;
  return false;
}
