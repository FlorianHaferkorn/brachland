/**
 * Haut, Augen und Haar der Bewohner im Spiel (D590). Die Dateien aus `tools/bewohnerbau.py` tragen gebackene Karten
 * (Farbe mit Hautmaske im Alpha, Rauheit nach Zonen, Normale mit Scan-Poren); was eine Karte nicht kann, macht hier der
 * Shader:
 *
 *  * **Licht unter der Haut** — angenähert als Wrap-Beleuchtung je Farbkanal (Green, „Real-Time Approximations to
 *    Subsurface Scattering", GPU Gems 1, Kap. 16): Rot streut am weitesten, darum fällt die Schattenkante warm und
 *    weich aus statt hart wie bei Knete. Nur wo die Hautmaske (Alpha der Farbkarte) 1 ist; Kleidung bleibt Lambert.
 *    Die Summe ist normiert (`/(1 + w)`), es wird nicht heller, nur weicher.
 *  * **Schimmer** (`sheen`, Velours-Term von three) für den Flaum und den Fettfilm am Streiflicht.
 *  * **Detailnormale** — eine kachelnde Porenkarte aus dem LPS-Scan (`public/material/haut-poren.webp`, CC-BY 3.0),
 *    in der Nähe über die gebackene Normale gelegt (Whiteout-Mischung). Die Kopfkarte (1024²) trägt ~24 Texel/cm, Poren
 *    sind 0,1–0,3 mm — die Kachel liefert sie, die Karte die Falten.
 *  * **Hornhaut und Tränenrand** — eigene Netze in der Datei; hier additiv mit Glanz (nur Spiegelung, kein Grauschleier),
 *    so wirkt das Auge nass, ohne einen teuren Transmissionsdurchgang.
 *  * **Haarkarten** — Alpha-Maske mit Alpha-to-Coverage (glatte Strähnenkanten bei Mehrfachabtastung); werfen keinen
 *    Schatten (die Karten beschatten sich sonst gegenseitig schwarz) — nach dem Setzen der Schatten aufrufen.
 *
 * Gilt nur für Bewohner mit eigener Datei (`?bewohner=neu` oder Register `an`). Kein Einfluss auf Kampf oder Daten.
 */
import * as THREE from 'three';

/** Wrap je Kanal (R, G, B): wie weit das Licht hinter die Schattenkante greift. Rot ≫ Blau (Hämoglobin, Streulänge). */
export const HAUT_STREUUNG: [number, number, number] = [0.42, 0.20, 0.13];
/** Velours-Schimmer der Haut: Stärke als Farbe (warm), Rauheit. */
export const HAUT_SCHIMMER = { farbe: [0.22, 0.13, 0.11] as [number, number, number], rauheit: 0.55 };
/** Porenkachel: Wiederholungen je UV-Einheit (Kopfkarte ~1024 px auf ~42 cm → eine Kachel ≈ 2 cm) und Stärke. */
export const POREN = { pfad: '/material/haut-poren.webp', wiederholung: 22, staerke: 0.35 };

/** Kleinstes Alpha der Hautkarten (8/255): WebP verwirft die Farbe unter Alpha 0, darum hebt `tools/bewohnerpack.ts` die
 *  Maske an (`MASKE_BODEN`); hier wird sie auf 0…1 zurückgerechnet. */
export const HAUTMASKE_BODEN = 8 / 255;

/** Die Stellen im three-Shader, an die sich der Hautshader hängt (diffus in `lights_physical_pars_fragment`, Normale in
 *  `normal_fragment_maps`, Karte im Physical-Shader) — `tests/bewohnerfigur.test.ts` prüft, dass es sie gibt. */
export const HAKEN = {
  diffus: 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
  normale: 'mapN.xy *= normalScale;',
  karte: '#include <map_fragment>',
} as const;

/** Wrap-Beleuchtung eines Kanals (reine Rechnung, auch im Test). */
export function wrapLicht(nl: number, w: number): number {
  return Math.min(1, Math.max(0, (nl + w) / (1 + w)));
}

let porenKarte: THREE.Texture | null = null;
function poren(): THREE.Texture {
  if (!porenKarte) {
    porenKarte = new THREE.TextureLoader().load(POREN.pfad);
    porenKarte.wrapS = porenKarte.wrapT = THREE.RepeatWrapping;
    porenKarte.colorSpace = THREE.NoColorSpace;
    porenKarte.anisotropy = 4;
  }
  return porenKarte;
}

const veredelt = new WeakMap<THREE.Material, THREE.Material>();

function hautMaterial(alt: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    name: alt.name, map: alt.map, normalMap: alt.normalMap, normalScale: alt.normalScale.clone(),
    roughnessMap: alt.roughnessMap, roughness: alt.roughness, metalness: 0, side: alt.side,
    sheen: 1, sheenColor: new THREE.Color(...HAUT_SCHIMMER.farbe), sheenRoughness: HAUT_SCHIMMER.rauheit,
    specularIntensity: 0.5,      // Haut: F0 ≈ 0,028 (IOR 1,4) statt 0,04
  });
  const streu = new THREE.Vector3(...HAUT_STREUUNG);
  m.onBeforeCompile = sh => {
    sh.uniforms.hautStreuung = { value: streu };
    sh.uniforms.porenKarte = { value: poren() };
    sh.uniforms.porenWdh = { value: POREN.wiederholung };
    sh.uniforms.porenStaerke = { value: POREN.staerke };
    // Die Haken liegen in eingebundenen Stücken — erst auflösen, dann ersetzen
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps)
      .replace('#include <common>', `#include <common>
uniform vec3 hautStreuung;
uniform sampler2D porenKarte;
uniform float porenWdh;
uniform float porenStaerke;
float hautMaske = 1.0;`)
      .replace(HAKEN.karte, `${HAKEN.karte}
#ifdef USE_MAP
  hautMaske = clamp( ( texture2D( map, vMapUv ).a - ${HAUTMASKE_BODEN.toFixed(5)} ) / ${(1 - HAUTMASKE_BODEN).toFixed(5)}, 0.0, 1.0 );
#endif`)
      .replace(HAKEN.normale, `${HAKEN.normale}
  {
    vec3 porenN = texture2D( porenKarte, vNormalMapUv * porenWdh ).xyz * 2.0 - 1.0;
    porenN.xy *= porenStaerke * hautMaske;
    mapN = normalize( vec3( mapN.xy + porenN.xy, mapN.z * porenN.z ) );
  }`)
      .replace(HAKEN.diffus, `{
    float hautNL = dot( geometryNormal, directLight.direction );
    vec3 hautWrap = clamp( ( vec3( hautNL ) + hautStreuung ) / ( 1.0 + hautStreuung ), 0.0, 1.0 );
    vec3 hautIrr = mix( irradiance, hautWrap * directLight.color, hautMaske );
    reflectedLight.directDiffuse += hautIrr * diffuseBRDF * ( 1.0 - F );
  }`);
    // Sheen nur auf Haut
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `#ifdef USE_SHEEN
  material.sheenColor *= hautMaske;
#endif
#include <lights_fragment_begin>`);
  };
  m.customProgramCacheKey = () => 'brachland-haut-d590';
  return m;
}

function nassMaterial(alt: THREE.MeshStandardMaterial, rauheit: number, farbe: THREE.Color): THREE.MeshPhysicalMaterial {
  // Additiv: schwarze Grundfarbe, nur die Spiegelung kommt dazu (Hornhaut, Tränenfilm).
  return new THREE.MeshPhysicalMaterial({
    name: alt.name, color: farbe, roughness: rauheit, metalness: 0, ior: 1.376, specularIntensity: 1,
    clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

/**
 * Materialien einer Bewohnerdatei auf die Hautshader umstellen. Geklonte Figuren teilen Materialien — darum je
 * Ausgangsmaterial einmal (WeakMap).
 */
export function veredleBewohner(obj: THREE.Object3D): void {
  obj.traverse(o => {
    const me = o as THREE.Mesh;
    if (!me.isMesh || Array.isArray(me.material)) return;
    const alt = me.material as THREE.MeshStandardMaterial;
    const schon = veredelt.get(alt);
    if (schon) { me.material = schon; return; }
    const name = alt.name.replace(/\.\d+$/, '');
    let neu: THREE.Material | null = null;
    if (name === 'Haut_Kopf' || name === 'Haut_Kleid') neu = hautMaterial(alt);
    else if (name === 'Hornhaut') neu = nassMaterial(alt, 0.02, new THREE.Color(0, 0, 0));
    else if (name === 'Traene') neu = nassMaterial(alt, 0.06, new THREE.Color(0.03, 0.012, 0.012));
    else if (name === 'Auge') { alt.roughness = 0.45; alt.needsUpdate = true; }      // Iris/Lederhaut matt, der Glanz kommt von der Hornhaut
    else if (/^(Haar|Braue|Wimper)/.test(name)) {
      alt.alphaToCoverage = true; alt.needsUpdate = true;
      // Karten über der Kappe beschatten sich in der Schattenkarte gegenseitig ganz (Haar wird schwarz): Haar wirft keinen
      // Schatten, empfängt aber den der Umgebung (Wand, Dach). Den Eigenschatten im Haarvolumen trägt der Atlas (Wurzel
      // dunkel). Abweichung: der Schatten des Haars auf Stirn und Hals fehlt (wenige Millimeter, in der Schattenkarte
      // ohnehin nicht auflösbar).
      me.castShadow = false;
    }
    if (neu) {
      veredelt.set(alt, neu); me.material = neu;
      if (name === 'Hornhaut' || name === 'Traene') { me.castShadow = false; me.renderOrder = 2; }
    }
  });
}
