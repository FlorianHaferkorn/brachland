/**
 * BRACHLAND — Waffe aus Teilmodellen im Bild (D596, A-72): Kopf, Schaft und Gestalten aus
 * `public/figuren/kampf/waffenteile.glb` an ihren Ankern zusammengesetzt; die Rechnung steht in `teilbau.ts`.
 *
 * **Stoff:** Alle Teile teilen einen Atlas (`public/material/waffenteile-{farbe,normal,orm,maske}.webp`), gebacken im
 * Zustand „Altbestand mit neuem Anschliff“ (`tools/waffenstoffe.py` `stahl_teil`). Material und Härtung legt dieser Shader
 * am Stahl darüber und liest dazu die Maske (R Nähe zur Schneide, G grosse Flecken, B Rost/Zunder; G = 0 heisst „kein
 * Stahl“): überholt (Rost weg, geschwärzt-geölt statt blank — A-71: Stufe 3 nicht als Chrom), Bunthärten (Chitinkohle),
 * Feuerschweissnaht (Federstahl), Härtling an der Schneide (Vorschlag wie Feuerstein, A-73), Anlassfarbe hinter dem
 * Anschliff (Härtung). Die Signalfarbe des Befalls kommt nicht vor (A-72 (2)). Werte und Quellen: `content/waffenteile.json`
 * (`aussehen`, `anlass`), Farbtöne linear hier unten. Brand und Kerben sind dünne Netze über der Fläche mit eigener Farbe.
 */
import * as THREE from 'three';
import type { Waffenbaukasten } from '../data/schema.js';
import WAFFENTEILE_ROH from '../../content/waffenteile.json';
import { baulage, gestaltKnoten, knotenName, liesTeilwahl, stahlbild, type KopfExtras, type SchaftExtras, type Teilwahl } from './teilbau.js';

const TEILE = WAFFENTEILE_ROH as unknown as Waffenbaukasten;   // geprüft von `npm run validate`
export const TEILE_PFAD = '/figuren/kampf/waffenteile.glb';
const KARTEN = {
  farbe: '/material/waffenteile-farbe.webp', normal: '/material/waffenteile-normal.webp',
  orm: '/material/waffenteile-orm.webp', maske: '/material/waffenteile-maske.webp',
};

/** `?axtbau=…` (Probe-Schalter, bis die Schmiede Teile wählt) — `null` ohne Schalter. */
export const AXTBAU: Teilwahl | null = typeof location === 'undefined' ? null : liesTeilwahl(TEILE, location.search, 'axt');
if (AXTBAU?.fehler.length) console.warn('axtbau:', AXTBAU.fehler.join('; '));

let karten: Record<keyof typeof KARTEN, THREE.Texture> | null = null;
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
  };
  m.userData.teilstoff = u;
  m.customProgramCacheKey = () => 'teilstoff-d596';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D teilMaske; uniform float uUeberholt, uBunt, uNaht, uHaertling; uniform vec3 uAnlass;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
${TEILSTOFF_FARBE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.46, tUeb * 0.8);
roughnessFactor = mix(roughnessFactor, 0.30, tH);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.85, tUeb * tRost);
metalnessFactor = mix(metalnessFactor, 0.0, tH);`);
  };
  return m;
}

/**
 * Die Farbschicht (GLSL, nach `map_fragment`) — Werte linear; dieselbe Rechnung baut `tools/teilbild.py` für die
 * Formbilder in Blender nach. Grenzen auf der Nähe zur Schneide R: blank ab 0,55 (gebacken), Anlassband 0,54–0,80,
 * Naht bei 0,80, Härtling ab 0,82 (eingesetzter Streifen ≈ 6 mm).
 */
export const TEILSTOFF_FARBE = `
vec4 tm = texture2D(teilMaske, vMapUv);
float tStahl = step(0.25, tm.g);
float tFleck = clamp((tm.g - 0.5) * 2.0, 0.0, 1.0);
float tNah = tm.r * tStahl, tRost = tm.b * tStahl;
float tKoerper = 1.0 - smoothstep(0.50, 0.62, tNah);
float tUeb = uUeberholt * tStahl * tKoerper;
// überholt: Rost und Zunder abgeschliffen, Körper geölt und dunkel (Eisen F0 0,53 × 0,12 … geschwärzt), kein Chrom
vec3 tGeoelt = vec3(0.060, 0.058, 0.056);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.8, tGeoelt, 0.45), tUeb);
diffuseColor.rgb = mix(diffuseColor.rgb, tGeoelt * 1.15, tUeb * tRost);
// Bunthärten: Flecken strohgelb, purpur, blau (Anlassfarben im Kohlekasten), gedämpft
vec3 tBunt = mix(mix(vec3(0.30, 0.22, 0.09), vec3(0.15, 0.065, 0.13), smoothstep(0.30, 0.50, tFleck)), vec3(0.055, 0.085, 0.19), smoothstep(0.55, 0.80, tFleck));
diffuseColor.rgb = mix(diffuseColor.rgb, tBunt, uBunt * tStahl * tKoerper * (1.0 - tRost) * 0.6);
// Anlassfarbe (Härtung) auf dem blanken Anschliff, als Band zwischen Körper und Schneide — dort, wo man sie am
// Werkstück sieht (auf Zunder und Patina zeigt sie sich nicht); die Schneide selbst bleibt hell
float tBand = smoothstep(0.54, 0.62, tNah) * (1.0 - smoothstep(0.70, 0.80, tNah));
diffuseColor.rgb *= mix(vec3(1.0), uAnlass, tBand * 0.6 * tStahl);
// Feuerschweissnaht der angesetzten Schneide: ein eingesetzter Streifen von ≈ 6 mm (Halbdicke < 1,6 mm bei 14°
// Anschliff), die Naht als feine dunkle Linie davor
float tNaht = (1.0 - smoothstep(0.006, 0.016, abs(tNah - 0.80 - (tFleck - 0.5) * 0.04))) * uNaht * tStahl;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.028, 0.026), tNaht * 0.85);
// Härtling im Streifen vor der Naht: wie Feuerstein dunkel graubraun, wachsig, wolkig (kein Linienmuster — A-71/D596:
// Konturlinien lasen sich als Damast); an der dünnsten Stelle durchscheinend heller
float tH = smoothstep(0.81, 0.84, tNah + (tFleck - 0.5) * 0.03) * uHaertling * tStahl;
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
