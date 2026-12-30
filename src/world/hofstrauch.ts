/** D299: Mehrstämmige Sträucher mit Blattbüscheln statt bemalter Knollenkörper. */
import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { baueWindMaterial } from './windmaterial.js';
import { STRAUCH_BEGINN, baueRegionalstrauch, latsche } from './straucharten.js';
import { latschenGeometrie, latschenMaterial, setzeLatschenZeit } from './latsche.js';
import { ladeRgba, leereKarte, setzeAlphaMips } from './alphamips.js';
import { nurAufDerKarte } from './bildspeicher.js';
import { bueschelTextur } from './laubkarten.js';
import { MSAA, WALDWUCHS_AN, WEHRUFER_AN } from './echt.js';

function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Einmal je Variante. Alle Karten sitzen an derselben verzweigten Quellform, auch in der Mittelstufe. */
export function baueHofStrauch(variante: number, hoehe: number, leicht = false): THREE.BufferGeometry {
  if (!Number.isFinite(hoehe) || hoehe <= 0) throw Error('Strauchhöhe muss positiv sein.');
  const rnd = zufall(3071 + variante * 137), teile: THREE.BufferGeometry[] = [];
  const natur = leicht && (WALDWUCHS_AN || WEHRUFER_AN);
  const farbe = new THREE.Color('#4a4033');
  const ast = (von: THREE.Vector3, bis: THREE.Vector3, dicke: number, zweig = false) => {
    const d = bis.clone().sub(von), g = new THREE.CylinderGeometry(dicke * 0.38, dicke, d.length(), leicht ? 3 : 5, 1, leicht);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.translate(...von.clone().add(bis).multiplyScalar(0.5).toArray());
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => farbe.toArray()).flat(), 3));
    g.setAttribute('blatt', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    if (KAMERAFREI_AN) g.setAttribute('aKamerazweig', new THREE.Uint8BufferAttribute(new Uint8Array(n).fill(+zweig), 1));
    const wind = new Float32Array(n), p = g.getAttribute('position');
    for (let i = 0; i < n; i++) wind[i] = Math.max(0, p.getY(i)) ** 1.5;
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(wind, 1));
    teile.push(g.toNonIndexed()); g.dispose();
  };
  const karte = (mitte: THREE.Vector3, ursprung: THREE.Vector3, zweigWinkel?: number) => {
    const g = new THREE.PlaneGeometry(0.24 + rnd() * 0.09, 0.22 + rnd() * 0.1);
    if (leicht) g.scale(natur ? 1.86 : 2, natur ? 2.1 : 2, 1);
    const q = new THREE.Quaternion().setFromEuler(zweigWinkel === undefined
      ? new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI * 2, rnd() * Math.PI)
      : new THREE.Euler(0.34 + rnd() * 1.1, zweigWinkel + (rnd() - 0.5) * 1.25, (rnd() - 0.5) * 1.6, 'YXZ'));
    g.applyQuaternion(q); g.translate(...mitte.toArray());
    // Glatte Hüllnormale des Zweigbüschels statt Lichtwechsel auf jeder einzelnen Karte.
    const normal = mitte.clone().sub(ursprung).normalize();
    normal.y = normal.y * 0.65 + 0.3; normal.normalize();
    const p = g.getAttribute('position'), n = p.count, normen: number[] = [], farben: number[] = [];
    const ton = (0.88 + rnd() * 0.18) * (natur ? 0.78 + 0.32 * THREE.MathUtils.smoothstep(mitte.y, 0.24, 0.76) : 1);
    for (let i = 0; i < n; i++) { normen.push(normal.x, normal.y, normal.z); farben.push(ton, ton, ton); }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normen, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
    g.setAttribute('blatt', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    if (KAMERAFREI_AN) g.setAttribute('aKamerazweig', new THREE.Uint8BufferAttribute(new Uint8Array(n).fill(1), 1));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => Math.max(0, p.getY(i)) ** 1.5), 1));
    const uv = g.getAttribute('uv'), kachel = Math.floor(rnd() * 16);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (0.005 + uv.getX(i) * 0.99 + kachel % 4) / 4,
      (0.005 + uv.getY(i) * 0.99 + Math.floor(kachel / 4)) / 4);
    teile.push(g.toNonIndexed()); g.dispose();
  };
  // Ungleich hohe Stämme und seitliche Endzweige lassen Zwischenräume statt einer Kugelhülle.
  const bestandWinkel = natur ? rnd() * Math.PI * 2 : 0;
  for (let stamm = 0; stamm < (leicht ? 3 : 5); stamm++) {
    const winkel = natur ? bestandWinkel + stamm * 2.4 + (rnd() - 0.5) * 0.65 : rnd() * Math.PI * 2;
    const laenge = natur ? 0.24 + stamm * 0.105 + rnd() * 0.13 : 0.3 + rnd() * 0.2;
    const fuss = new THREE.Vector3(Math.cos(winkel) * 0.08, 0, Math.sin(winkel) * 0.08);
    const gabelHoehe = natur ? 0.47 - stamm * 0.065 + rnd() * 0.13 : 0.3 + rnd() * 0.26;
    const gabel = new THREE.Vector3(Math.cos(winkel) * laenge * 0.6, gabelHoehe, Math.sin(winkel) * laenge * 0.6);
    ast(fuss, gabel, 0.018 + rnd() * 0.007);
    for (let zweig = 0; zweig < (leicht ? 2 : 3); zweig++) {
      const a = winkel + (rnd() - 0.5) * 2.6;
      const ende = new THREE.Vector3(Math.cos(a) * laenge, gabel.y + 0.08 + rnd() * 0.24, Math.sin(a) * laenge);
      ast(gabel, ende, 0.008, true);
      for (let blatt = 0; blatt < (leicht ? 3 : 12); blatt++) {
        if (natur) {
          // Laub sitzt gestaffelt am Endtrieb. Der mittlere Trieb trägt
          // je eine Karte beidseits, die obere wächst nach außen.
          const seitlich = blatt === 1 ? 0.105 : blatt === 0 ? -0.085 : 0.04;
          const mitte = ende.clone().lerp(gabel, blatt === 2 ? 0 : 0.33);
          mitte.x += Math.cos(a) * 0.055 - Math.sin(a) * seitlich;
          mitte.z += Math.sin(a) * 0.055 + Math.cos(a) * seitlich;
          mitte.y += blatt === 2 ? 0.075 : 0.015;
          karte(mitte, gabel, -a);
          continue;
        }
        const az = rnd() * Math.PI * 2, z = rnd() * 2 - 1, r = Math.sqrt(Math.max(0, 1 - z * z));
        const mitte = ende.clone().add(new THREE.Vector3(Math.cos(az) * r * 0.19, z * 0.18, Math.sin(az) * r * 0.19));
        karte(mitte, ende);
      }
    }
  }
  const g = mergeGeometries(teile, false)!;
  teile.forEach(t => t.dispose());
  g.computeBoundingBox();
  const faktor = hoehe / (g.boundingBox!.max.y - g.boundingBox!.min.y);
  g.translate(0, -g.boundingBox!.min.y, 0); g.scale(faktor, faktor, faktor);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.25; // Reserve für Wind; kein Abschneiden am Bildrand.
  return g;
}

/** Ein genormtes Netz für alle Landschaftssträucher, auch im gebündelten Fernring. */
let landschaft: THREE.BufferGeometry | undefined;
const regionaleNetze = new Map<number, THREE.BufferGeometry>();
const leichteNetze = new Map<string, THREE.BufferGeometry>();
export function landschaftsStrauchGeometrie(variante = 0, stufe: 'nah' | 'mittel' | 'fern' = 'nah'): THREE.BufferGeometry {
  if (variante >= STRAUCH_BEGINN && stufe !== 'nah') {
    const id = variante + '/' + stufe, vorhanden = leichteNetze.get(id);
    if (vorhanden) return vorhanden;
    const quelle = landschaftsStrauchGeometrie(variante), g = new THREE.BufferGeometry();
    for (const [name,attribut] of Object.entries(quelle.attributes)) g.setAttribute(name,attribut);
    g.setIndex(quelle.userData.strauchIndex[stufe]);
    g.boundingBox = quelle.boundingBox; g.boundingSphere = quelle.boundingSphere;
    leichteNetze.set(id,g);
    return g;
  }
  if (latsche(variante)) return latschenGeometrie(variante % 3);
  if (variante >= STRAUCH_BEGINN) {
    let g = regionaleNetze.get(variante);
    if (!g) { g = baueRegionalstrauch(variante); regionaleNetze.set(variante, g); }
    return g;
  }
  return landschaft ??= baueHofStrauch(0, 1, true);
}

const geometrien = new Map<string, THREE.BufferGeometry>();
export function hofStrauchGeometrie(variante: number, hoehe: number): THREE.BufferGeometry {
  const k = `${variante}:${hoehe}`;
  let g = geometrien.get(k);
  if (!g) { g = baueHofStrauch(variante, hoehe); geometrien.set(k, g); }
  return g;
}

const materialien = new Map<boolean, ReturnType<typeof baueWindMaterial>>();
export function hofStrauchMaterial(variante = 0): THREE.MeshStandardMaterial {
  if (latsche(variante)) return latschenMaterial();
  const regional = variante >= STRAUCH_BEGINN;
  let material = materialien.get(regional);
  if (!material) {
    const karte = regional ? leereKarte() : bueschelTextur('laub');
    if (regional && typeof document !== 'undefined') {
      karte.colorSpace = THREE.SRGBColorSpace;
      const lade = () => ladeRgba('/material/strauchzweige.webp').then(({ data, b, h }) =>
        setzeAlphaMips(karte as THREE.DataTexture, data, b, h, { schwelle: .45, spiegelY: true, atlas: [4, 4], stufen: 8 }));
      nurAufDerKarte(karte as THREE.DataTexture, lade);
      void lade();
    }
    const m = new THREE.MeshStandardMaterial({ map: karte, vertexColors: true,
      side: THREE.DoubleSide, roughness: 0.95, metalness: 0, alphaTest: 0.45, alphaToCoverage: MSAA > 0 });
    // Der Windbau muss den Karten-/Zweighook vor Material.clone() sichern (D298).
    m.userData.hofProbe = true;
    m.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float blatt; varying float vStrauchBlatt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrauchBlatt = blatt;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStrauchBlatt;')
        .replace('#include <map_fragment>', 'diffuseColor *= mix(vec4(1.0), texture2D(map, vMapUv), vStrauchBlatt);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mix(normal, normalize(vNormal), vStrauchBlatt));');
      if (regional) {
        // Wie an echten Kronen liegt die Hüllnormale über mehreren Blattwinkeln.
        // Der Glanz der ganzen Karte würde sonst im Gegenlicht zu einer hellen Fläche.
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
          '#include <lights_fragment_end>\nfloat blattglanz = mix(1.,.15,vStrauchBlatt); reflectedLight.directSpecular *= blattglanz; reflectedLight.indirectSpecular *= blattglanz;');
      }
    };
    m.customProgramCacheKey = () => regional ? 'regionalstrauch-karten-v2' : 'hofstrauch-karten-v1';
    material = baueWindMaterial({ amplitude: 0.12, randFarbe: new THREE.Color(0, 0, 0), randStaerke: 0, durchlass: 0.22, nahlaub: true }, m);
    mitKameralaub(material.material, 'strauch');
    materialien.set(regional, material);
    m.dispose();
  }
  return material.material;
}
export function setzeHofStrauchZeit(zeit: number): void { for (const m of materialien.values()) m.setzeZeit(zeit); setzeLatschenZeit(zeit); }
