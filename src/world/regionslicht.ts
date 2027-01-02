/** D567. Eine 3D-Textur pro Karte. Die Ortsfelder liegen in getrennten Z-Schichten. */
import * as THREE from 'three';
import register from '../../public/ortlicht/register.json';
import { AKTIVE_REGION } from '../spiel/region.js';

export function dekodiereOrtlicht(daten: ArrayBuffer) {
  const kopf = new Float32Array(daten, 0, 11);
  const [version, nx, ny, nz, x, y, z, schritt, sx, sy, sz] = kopf;
  const laenge = nx * ny * nz * 4;
  if (version !== 565 || !kopf.every(Number.isFinite) || !(schritt > 0)
    || ![nx, ny, nz].every(n => Number.isInteger(n) && n > 0) || daten.byteLength !== kopf.byteLength + 2 * laenge) {
    throw Error('Ungültiges Ortslicht');
  }
  function feld(versatz: number) {
    const tex = new THREE.Data3DTexture(new Uint8Array(daten, kopf.byteLength + versatz, laenge), nx, ny, nz);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  return { himmel: feld(0), reflex: feld(laenge), start: new THREE.Vector3(x, y, z),
    sonne: new THREE.Vector3(sx, sy, sz), schritt, masse: new THREE.Vector3(nx, ny, nz) };
}

export type Lichtfeld = ReturnType<typeof dekodiereOrtlicht>;
type Lage = typeof register.felder[number];
export function packeLichtfelder(daten: { lage: Lage; feld: Lichtfeld }[]) {
  const breite = Math.max(...daten.map(d => d.feld.masse.x));
  const hoehe = 2 * Math.max(...daten.map(d => d.feld.masse.y));
  const tiefe = daten.reduce((t, d) => t + d.feld.masse.z, 0);
  const bild = new Uint8Array(breite * hoehe * tiefe * 4);
  let schicht = 0;
  const felder = daten.map(({lage, feld}) => {
    const {x, y, z} = feld.masse;
    for (let k = 0; k < z; k++) for (let j = 0; j < y; j++) {
      const von = 4 * x * (j + k*y);
      const nach = 4 * breite * (j + (k+schicht)*hoehe);
      bild.set(feld.himmel.image.data!.subarray(von, von+4*x), nach);
      bild.set(feld.reflex.image.data!.subarray(von, von+4*x), nach + 4*breite*y);
    }
    const start = feld.start.clone().add(new THREE.Vector3(lage.x, lage.y, lage.z));
    const ort = { start, raster: new THREE.Vector4(x,y,z,schicht), sonne: feld.sonne, dichte: 1/feld.schritt };
    schicht += z;
    return ort;
  });
  const karte = new THREE.Data3DTexture(bild, breite, hoehe, tiefe);
  karte.minFilter = karte.magFilter = THREE.LinearFilter;
  karte.needsUpdate = true;
  return { karte, felder };
}

const suche = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const lagen = register.felder.filter(f => f.region === AKTIVE_REGION);
const karte = { value: null as THREE.Data3DTexture | null };
const felder = { value: lagen.map(() => ({
  start: new THREE.Vector3(), raster: new THREE.Vector4(), sonne: new THREE.Vector3(), dichte: 0,
})) };
const bereit = { value: false };
let gestartet = false;

async function ladeRegion() {
  const daten = await Promise.all(lagen.map(async lage => {
    const antwort = await fetch('/ortlicht/'+lage.id+'.bin?v='+lage.version);
    if (!antwort.ok) throw Error(lage.id+' '+antwort.status);
    return { lage, feld: dekodiereOrtlicht(await antwort.arrayBuffer()) };
  }));
  const atlas = packeLichtfelder(daten);
  karte.value = atlas.karte;
  felder.value = atlas.felder;
  bereit.value = true;
}

/** Nach dem vorhandenen Material-Hook aufrufen. Die alte Himmelsmaske am
 * Wehr bleibt für Kronen zuständig, dort nur anteilig nachdunkeln. */
export function mitRegionslicht(m: THREE.MeshStandardMaterial, anteil = 1) {
  if (!lagen.length || typeof document === 'undefined' || suche.get('ortlicht') === '0' || suche.get('regionslicht') === '0') return m;
  if (!gestartet) {
    gestartet = true;
    ladeRegion().catch(e => console.warn('Ortslicht konnte nicht geladen werden', e));
  }
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-ortlicht-region-' + lagen.length + '-' + anteil;
  m.onBeforeCompile = (sh, renderer) => {
    vorher.call(m, sh, renderer);
    // D1847. Im alten Volumen liegen die freigespülten Kiesbänke
    // teils im Massiv (RGBA 0). Dort gilt die Boden-Himmelskarte.
    const kies = sh.fragmentShader.includes('float wehrlache =');
    sh.uniforms.uRegionKarte = karte;
    sh.uniforms.uRegionFelder = felder;
    sh.uniforms.uRegionBereit = bereit;
    sh.fragmentShader = `
      struct Ortsfeld { vec3 start; vec4 raster; vec3 sonne; float dichte; };
      uniform Ortsfeld uRegionFelder[${lagen.length}];
      uniform highp sampler3D uRegionKarte;
      uniform bool uRegionBereit;
    ` + sh.fragmentShader.replace('#include <aomap_fragment>', `
      if (uRegionBereit) {
        vec3 punkt = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 aussen = nonPerturbedNormal * mat3(viewMatrix);
        for (int i=0; i<${lagen.length}; i++) {
          Ortsfeld ort = uRegionFelder[i];
          vec3 p = (punkt - ort.start) * ort.dichte + .74 * aussen;
          vec3 rand = min(p, ort.raster.xyz - p);
          float abstand = min(min(rand.x, rand.y), rand.z);
          // Erst ab der ersten Probenmitte filtern. Keine Nachbarfelder einmischen.
          if (abstand <= .5) continue;
          float gewicht = smoothstep(.5, 3., abstand) * ${anteil.toFixed(3)};
          vec3 texel = 1. / vec3(textureSize(uRegionKarte, 0));
          p.z += ort.raster.w;
          vec4 himmel = textureLod(uRegionKarte, p * texel, 0.);
          ${kies ? 'gewicht *= 1.-wehrbett*(1.-smoothstep(.0,.5,himmel.a));\n          ' : ''}vec3 licht = reflectedLight.indirectDiffuse * (himmel.a + .5 * himmel.rgb);
          #if NUM_DIR_LIGHTS > 0
            vec3 richtung = directionalLights[0].direction * mat3(viewMatrix);
            float passt = smoothstep(.85, .998, dot(richtung, ort.sonne));
            p.y += ort.raster.y;
            vec3 reflex = textureLod(uRegionKarte, p * texel, 0.).rgb;
            licht += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * reflex * (.5 * passt);
          #endif
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, licht, gewicht);
          reflectedLight.indirectSpecular *= mix(1., himmel.a, .75 * gewicht);
        }
      }
      #include <aomap_fragment>
    `);
  };
  return m;
}
