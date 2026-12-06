/**
 * BRACHLAND — Waffe aus Teilmodellen im Bild (D596, A-72): Kopf, Schaft und Gestalten aus
 * `public/figuren/kampf/waffenteile.glb` an ihren Ankern zusammengesetzt; die Rechnung steht in `teilbau.ts`.
 *
 * **Stoff:** Alle Teile teilen einen Atlas (`public/material/waffenteile-axt-{farbe,normal,orm,maske}.webp`), gebacken im
 * Zustand „Altbestand mit neuem Anschliff“ (`tools/waffenstoffe.py` `stahl_teil`). Material und Härtung legt dieser Shader
 * am Stahl darüber und liest dazu die Maske (R Nähe zur Schneide, G grosse Flecken, B Rost/Zunder; G = 0 heisst „kein
 * Stahl“): überholt (Rost weg, geschwärzt-geölt statt blank — A-71: Stufe 3 nicht als Chrom), Bunthärten (Chitinkohle),
 * Feuerschweissnaht (Federstahl), Härtling an der Schneide (Vorschlag wie Feuerstein, A-73), Anlassfarbe hinter dem
 * Anschliff (Härtung). Die Signalfarbe des Befalls kommt nicht vor (A-72 (2)). Werte und Quellen: `content/waffenteile.json`
 * (`aussehen`, `anlass`), Farbtöne linear hier unten. Brand und Kerben sind dünne Netze über der Fläche mit eigener Farbe.
 *
 * **D598 — Glanz:** Atlas 2048² (Maske 1024²), Oberflächen aus Scans gebacken (`tools/waffenscans.py`), Rauheit nach
 * realen Werten (Schliff 0,15–0,28, Zunder halbmatt, Rost matt). Metall glänzt in three.js nur, wenn es etwas spiegelt:
 * ohne `scene.environment` (Vorgabe ohne `?echt=1`/`?umlicht=1`/`?hdri=1`) bekam der Stahl nur das Sonnenlicht als
 * Glanzpunkt und las matt. `setzeWaffenUmgebung` gibt den Teilwaffen eine eigene Umgebungskarte aus dem Spielhimmel
 * (`RegionsSzene` `WaffenUmgebung`, gleiche PMREM wie D285) — **nur als Spiegelung**: der Anteil diffusen Umgebungslichts
 * wird im Shader weggenommen (`uNurGlanz`), die Halbkugel der Szene liefert das Grundlicht wie bisher; so ändert sich an der
 * Lichtstimmung der Szene (ADR-0018, `RegionsSzene`) nichts, und die Waffe wird nicht heller als ihre Umgebung.
 */
import * as THREE from 'three';
import type { Waffenbaukasten } from '../data/schema.js';
import WAFFENTEILE_ROH from '../../content/waffenteile.json';
import { baulage, gestaltKnoten, knotenName, liesTeilwahl, stahlbild, type KopfExtras, type SchaftExtras, type Teilwahl } from './teilbau.js';

const TEILE = WAFFENTEILE_ROH as unknown as Waffenbaukasten;   // geprüft von `npm run validate`
export const TEILE_PFAD = '/figuren/kampf/waffenteile.glb';
const KARTEN = {
  farbe: '/material/waffenteile-axt-farbe.webp', normal: '/material/waffenteile-axt-normal.webp',
  orm: '/material/waffenteile-axt-orm.webp', maske: '/material/waffenteile-axt-maske.webp',
};

/** `?axtbau=…` (Probe-Schalter, bis die Schmiede Teile wählt) — `null` ohne Schalter. */
export const AXTBAU: Teilwahl | null = typeof location === 'undefined' ? null : liesTeilwahl(TEILE, location.search, 'axt');
if (AXTBAU?.fehler.length) console.warn('axtbau:', AXTBAU.fehler.join('; '));

let karten: Record<keyof typeof KARTEN, THREE.Texture> | null = null;

/** D598: Umgebung für die Spiegelung des Stahls (nur ohne `scene.environment`); alle Teilstoffe hören darauf. */
const umgebung: { karte: THREE.Texture | null; staerke: number } = { karte: null, staerke: 1 };
const teilstoffe = new Set<THREE.MeshStandardMaterial>();

function kleideUmgebung(m: THREE.MeshStandardMaterial) {
  const vorher = m.envMap !== null;
  m.envMap = umgebung.karte;
  m.envMapIntensity = umgebung.staerke;
  (m.userData.teilstoff as { uNurGlanz: { value: number } }).uNurGlanz.value = umgebung.karte ? 1 : 0;
  if (vorher !== (umgebung.karte !== null)) m.needsUpdate = true;
}

/**
 * Setzt (oder nimmt mit `null`) die Umgebungskarte der Teilwaffen. `staerke` = Spiegelung relativ zur Himmelsstrahlung
 * (1 = physikalisch; die Szene nimmt `UMLICHT_STAERKE` × Tageslicht wie `scene.environmentIntensity` unter `?umlicht=1`).
 */
export function setzeWaffenUmgebung(karte: THREE.Texture | null, staerke = 1): void {
  const neu = umgebung.karte !== karte;
  umgebung.karte = karte; umgebung.staerke = staerke;
  for (const m of teilstoffe) {
    if (neu) kleideUmgebung(m);
    else m.envMapIntensity = staerke;
  }
}

/** Stärke der Waffenspiegelung je Bild (Tageslicht) — ohne Neuaufbau des Shaders. */
export function setzeWaffenGlanz(staerke: number): void {
  if (umgebung.staerke === staerke) return;
  umgebung.staerke = staerke;
  for (const m of teilstoffe) m.envMapIntensity = staerke;
}

/** Für Tests und Messung: welche Karte und Stärke die Teilwaffen gerade spiegeln. */
export function waffenUmgebung(): Readonly<{ karte: THREE.Texture | null; staerke: number }> { return umgebung; }
function ladeKarten() {
  if (karten) return karten;
  const lader = new THREE.TextureLoader();
  const lade = (pfad: string, farbe: boolean) => {
    const t = lader.load(pfad);
    t.flipY = false; t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
    return t;
  };
  karten = { farbe: lade(KARTEN.farbe, true), normal: lade(KARTEN.normal, false), orm: lade(KARTEN.orm, false), maske: lade(KARTEN.maske, false) };
  return karten;
}

/** Stahl der Teile: Karte plus Material-/Härtungsschicht aus der Maske. Ein Material je zusammengesetzter Waffe. */
export function teilstoff(wahl: Pick<Teilwahl, 'material' | 'haertung'>): THREE.MeshStandardMaterial {
  const k = ladeKarten();
  const b = stahlbild(TEILE, wahl.material, wahl.haertung);
  const m = new THREE.MeshStandardMaterial({ map: k.farbe, normalMap: k.normal, roughnessMap: k.orm, metalnessMap: k.orm, roughness: 1, metalness: 1 });
  m.name = 'Teilstoff';
  m.normalScale.set(1, -1);   // glTF-UV ohne Tangenten, wie `waffenstoff.ts`
  const u = {
    teilMaske: { value: k.maske },
    uUeberholt: { value: b.ueberholt }, uBunt: { value: b.bunt }, uNaht: { value: b.naht }, uHaertling: { value: b.haertling },
    uAnlass: { value: new THREE.Vector3(...b.anlass) },
    uNurGlanz: { value: 0 },
  };
  m.userData.teilstoff = u;
  m.customProgramCacheKey = () => 'teilstoff-d598';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D teilMaske; uniform float uUeberholt, uBunt, uNaht, uHaertling, uNurGlanz; uniform vec3 uAnlass;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
${TEILSTOFF_FARBE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
${TEILSTOFF_RAUHEIT}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
iblIrradiance *= 1.0 - uNurGlanz;   // D598: eigene Waffenumgebung nur als Spiegelung, das Grundlicht gibt die Halbkugel`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.35, tUeb * 0.9);
metalnessFactor = mix(metalnessFactor, 0.0, tH);`);
  };
  teilstoffe.add(m);
  kleideUmgebung(m);
  m.addEventListener('dispose', () => teilstoffe.delete(m));
  return m;
}

/**
 * Rauheit der Schicht (GLSL, nach `roughnessmap_fragment`; `tools/teilbild.py` rechnet sie nach). D598: überholt
 * (schwarz geschmiedet und geölt) halbmatt **mit der Streuung der Karte** statt flächig 0,52 — Öl auf Oxidhaut glänzt
 * satiniert, 0,32–0,55; Bunthärten glatter (die Stücke werden vor dem Einsetzen blank geschliffen; Farbschicht ist eine
 * dünne Oxidhaut auf poliertem Grund, 0,22–0,40); Härtling wachsig 0,30.
 */
export const TEILSTOFF_RAUHEIT = `
roughnessFactor = mix(roughnessFactor, clamp(0.43 + (roughnessFactor - 0.45) * 0.9, 0.32, 0.55), tUeb * 0.9);
roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.62, 0.22, 0.40), uBunt * tStahl * tKoerper * (1.0 - tRost));
roughnessFactor = mix(roughnessFactor, 0.30, tH);
`;

/**
 * Die Farbschicht (GLSL, nach `map_fragment`) — Werte linear; dieselbe Rechnung baut `tools/teilbild.py` für die
 * Formbilder in Blender nach. Grenzen auf der Nähe zur Schneide R: Schliffsichel ab 0,5 (gebacken, D597 R1), Anlassband 0,50–0,72,
 * Naht bei 0,74, Härtling ab 0,76 (Streifen ≈ 6 mm Mitte, 3 mm Ecken).
 */
export const TEILSTOFF_FARBE = `
vec4 tm = texture2D(teilMaske, vMapUv);
float tStahl = step(0.25, tm.g);
float tFleck = clamp((tm.g - 0.5) * 2.0, 0.0, 1.0);
float tNah = tm.r * tStahl, tRost = tm.b * tStahl;
float tKoerper = 1.0 - smoothstep(0.45, 0.55, tNah);
float tUeb = uUeberholt * tStahl * tKoerper;
// überholt = schwarz geschmiedet (D597 R5, A-74 (1)): geölte Oxidhaut lin 0,03–0,06 auf ≥ 60 % der Wangen, nicht blank;
// die Fleckkuppen (Maske G hoch) bleiben etwas heller — abgegriffene Kuppen der Hammerdellen
vec3 tSchwarz = mix(vec3(0.046, 0.044, 0.041), vec3(0.060, 0.057, 0.053), smoothstep(0.75, 0.95, tFleck));
diffuseColor.rgb = mix(diffuseColor.rgb, tSchwarz, tUeb * 0.92);
// Bunthärten: Flecken strohgelb bis purpur, auslaufend dunkel (A-74 (2): kein Blau, Blau ist die Signalfarbe des Befalls)
vec3 tBunt = mix(mix(vec3(0.30, 0.22, 0.09), vec3(0.15, 0.065, 0.13), smoothstep(0.30, 0.50, tFleck)), vec3(0.060, 0.045, 0.065), smoothstep(0.55, 0.80, tFleck));
diffuseColor.rgb = mix(diffuseColor.rgb, tBunt, uBunt * tStahl * tKoerper * (1.0 - tRost) * 0.6);
// Anlassfarbe (Härtung) im inneren Teil der Schliffsichel (D597 R1: Band 0,5 … 1 auf der Maske), die Kante bleibt hell
float tBand = smoothstep(0.50, 0.56, tNah) * (1.0 - smoothstep(0.64, 0.72, tNah));
diffuseColor.rgb *= mix(vec3(1.0), uAnlass, tBand * 0.6 * tStahl);
// Neue Stahlschneide auf altem Kopf (A-74 (3), Hauptmerkmal Stufe 3): Feuerschweisslinie ≈ 1 mm, unruhig, davor die
// Schneide — Streifen ≈ 6 mm in der Mitte, 3 mm an den Ecken (Maske ≥ 0,76)
float tNaht = (1.0 - smoothstep(0.006, 0.014, abs(tNah - 0.74 - (tFleck - 0.5) * 0.05))) * uNaht * tStahl;   // D598: schärfer (Maske 1024²)
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.020, 0.019), tNaht * 0.9);
// Härtling in der Schneide: wie Feuerstein dunkel graubraun, wachsig, wolkig (kein Linienmuster); an der dünnsten
// Stelle durchscheinend heller (Vorschlag, A-73 (1))
float tH = smoothstep(0.75, 0.78, tNah + (tFleck - 0.5) * 0.03) * uHaertling * tStahl;
vec3 tFeuerstein = mix(vec3(0.045, 0.039, 0.034), vec3(0.075, 0.066, 0.056), smoothstep(0.3, 0.7, tFleck));
tFeuerstein = mix(tFeuerstein, vec3(0.16, 0.14, 0.115), smoothstep(0.95, 1.0, tNah) * 0.6);
diffuseColor.rgb = mix(diffuseColor.rgb, tFeuerstein, tH);
`;

const ABZIEHBILD: Record<string, () => THREE.MeshStandardMaterial> = {
  // Holzkohle 0,02 (physicallybased.info „Charcoal“), matt
  Kohle: () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.02, 0.019, 0.018), roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  // eingeschlagene Kerbe: die Meisselflanken sind frisch geschnittenes Metall (Eisen F0 × 0,62, physicallybased.info),
  // hell gegen Zunder und Patina — so liest man Kerben am Werkstück (D596; dunkel gingen sie im Bild unter)
  Kerbe: () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.33, 0.32, 0.31), roughness: 0.42, metalness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
};

/** Sägt den Stiel bündig ab (alle Punkte über `y` auf `y`); der Kopf sitzt dann tiefer (Hammerkopf). Eigene Geometrie. */
function saege(o: THREE.Object3D, y: number) {
  o.updateMatrix();
  const inv = o.matrix.clone().invert();
  o.traverse(c => {
    if (!(c instanceof THREE.Mesh)) return;
    c.geometry = c.geometry.clone();
    const pos = c.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Punkt (0, y, 0) im Rahmen des Schafts → lokal (die Knoten tragen nur Verschiebung und Massstab der Quantisierung)
    const lokal = new THREE.Vector3(0, y, 0).applyMatrix4(c === o ? inv : c.matrix.clone().invert().multiply(inv));
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < lokal.y) pos.setY(i, lokal.y);
    pos.needsUpdate = true;
    c.geometry.computeBoundingBox(); c.geometry.computeBoundingSphere();
  });
}

/**
 * Setzt die gewählte Waffe aus der Teilebibliothek zusammen. Ursprung = rechte Hand (wie `Axt` in `waffen.glb`), Name
 * `Axt`, `userData.griff_links` aus dem Stiel — die Szene behandelt das Ergebnis wie das feste Modell.
 */
export function baueTeilwaffe(bibliothek: THREE.Object3D, wahl: Teilwahl): THREE.Group {
  const knoten = (n: string) => {
    const o = bibliothek.getObjectByName(n);
    if (!o) throw new Error(`waffenteile.glb: Knoten ${n} fehlt`);
    return o;
  };
  const kopfVorlage = knoten(knotenName(wahl.familie, 'kopf', wahl.kopf));
  const schaftVorlage = knoten(knotenName(wahl.familie, 'schaft', wahl.schaft));
  const lage = baulage(kopfVorlage.userData as KopfExtras, schaftVorlage.userData as SchaftExtras);
  const wurzel = new THREE.Group();
  wurzel.name = wahl.familie === 'axt' ? 'Axt' : wahl.familie;
  const schaft = schaftVorlage.clone();
  if (lage.saege !== null) saege(schaft, lage.saege);
  wurzel.add(schaft);
  const halter = new THREE.Group();
  halter.position.y = lage.kopfY;
  halter.add(kopfVorlage.clone());
  wurzel.add(halter);
  const g = gestaltKnoten(wahl);
  for (const n of g.schaft) { const o = bibliothek.getObjectByName(n); if (o) wurzel.add(o.clone()); }
  for (const n of g.kopf) { const o = bibliothek.getObjectByName(n); if (o) halter.add(o.clone()); }
  const stoff = teilstoff(wahl);
  const bilder = new Map<string, THREE.MeshStandardMaterial>();
  wurzel.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true; o.receiveShadow = true;
    const name = (o.material as THREE.Material).name;
    if (ABZIEHBILD[name]) {
      if (!bilder.has(name)) bilder.set(name, ABZIEHBILD[name]());
      o.material = bilder.get(name)!;
      o.castShadow = false;
    } else o.material = stoff;
  });
  wurzel.userData = { griff_rechts: 0, griff_links: lage.griffLinks, masse_kg: lage.masse, schwerpunkt_m: lage.schwerpunkt, spitze_m: lage.spitze, teilwahl: wahl };
  return wurzel;
}
