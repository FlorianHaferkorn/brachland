import * as THREE from 'three';

/** Der direkte Standard-BRDF multipliziert jeden Beitrag mit max(N·L, 0).
 * Rückwärtige Fragmente brauchen deshalb weder die fünf PCF-Proben noch die BRDF.
 * Klarlack verwendet eine eigene Normale und behält den vollständigen Lichtpfad.
 */
export function kuerzeSonnenlicht(): void {
  const quelle = THREE.ShaderChunk.lights_fragment_begin;
  const licht = 'getDirectionalLightInfo( directionalLight, directLight );';
  const beitrag = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const lichtBei = quelle.indexOf(licht);
  const beitragBei = quelle.indexOf(beitrag, lichtBei);
  if (lichtBei < 0 || beitragBei < 0) return;
  const von = lichtBei + licht.length, bis = beitragBei + beitrag.length;
  THREE.ShaderChunk.lights_fragment_begin = quelle.slice(0, von) + `
    #if defined( STANDARD ) && defined( SHADOWMAP_TYPE_PCF ) && ! defined( USE_CLEARCOAT )
    if (dot(geometryNormal, directLight.direction) > 0.0) {
    #endif
    ` + quelle.slice(von, bis) + `
    #if defined( STANDARD ) && defined( SHADOWMAP_TYPE_PCF ) && ! defined( USE_CLEARCOAT )
    }
    #endif
    ` + quelle.slice(bis);
}

/** three r187 liest bei PCF ausschließlich die Tiefentextur. Ein R8-Farbziel
 * neben derselben Tiefe spart bei 4096² rechnerisch 48 MiB gegenüber RGBA8.
 * Die Sonnenkamera übernimmt beim ersten Rendern die Karte samt Lebensdauer.
 */
export function legePcfKarteAn(licht: THREE.DirectionalLight, gl: THREE.WebGLRenderer): void {
  const schatten = licht.shadow;
  if (schatten.map || !gl.shadowMap.enabled || gl.shadowMap.type !== THREE.PCFShadowMap) return;
  const breite = Math.min(schatten.mapSize.x, gl.capabilities.maxTextureSize);
  const hoehe = Math.min(schatten.mapSize.y, gl.capabilities.maxTextureSize);
  const tiefe = new THREE.DepthTexture(breite, hoehe, THREE.UnsignedIntType);
  tiefe.name = licht.name + '.shadowMap';
  tiefe.compareFunction = gl.capabilities.reversedDepthBuffer ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
  tiefe.minFilter = tiefe.magFilter = THREE.LinearFilter;
  schatten.map = new THREE.WebGLRenderTarget(breite, hoehe, { format: THREE.RedFormat, depthTexture: tiefe });
  schatten.camera.updateProjectionMatrix();
}

/** Liegt ein Werfer ganz jenseits einer Bildebene und läuft sein Sonnenstrahl von
 * dieser Ebene weg, kann sein Schatten keinen sichtbaren Empfänger erreichen.
 * Die sechs Ebenen der Sonnenkarte begrenzen weiterhin alle übrigen Werfer. */
export function begrenzeSonnenwerfer(licht: THREE.DirectionalLight): () => void {
  const schatten = licht.shadow, sicht = schatten.getFrustum();
  const aktualisiere = schatten.updateMatrices, kugel = sicht.intersectsSphere, box = sicht.intersectsBox;
  const bild = new THREE.Frustum(), matrix = new THREE.Matrix4(), strahl = new THREE.Vector3(), ecke = new THREE.Vector3();
  const grenzen: THREE.Plane[] = [];
  schatten.updateMatrices = function (quelle, kamera?: THREE.Camera) {
    aktualisiere.call(this, quelle);
    grenzen.length = 0;
    if (!kamera || kamera instanceof THREE.ArrayCamera) return;
    bild.setFromProjectionMatrix(matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse),
      kamera.coordinateSystem, kamera.reversedDepth);
    this.camera.getWorldDirection(strahl);
    // PCF tastet auch benachbarte Texel ab. Die Reserve deckt den Filter in beiden
    // Achsen, den Versatz der Empfängernormalen und Rundung an der Bildschirmkante.
    const k = this.camera;
    const texel = Math.max((k.right - k.left) / this.mapSize.x, (k.top - k.bottom) / this.mapSize.y) / k.zoom;
    const rand = 1 + Math.abs(this.normalBias) + 2 * (2 + this.radius) * texel;
    for (const ebene of bild.planes) {
      if (ebene.normal.dot(strahl) >= -1e-6) continue;
      ebene.constant += rand;
      grenzen.push(ebene);
    }
  };
  sicht.intersectsSphere = function (h) {
    if (!kugel.call(this, h)) return false;
    for (const p of grenzen) if (p.distanceToPoint(h.center) < -h.radius) return false;
    return true;
  };
  sicht.intersectsBox = function (h) {
    if (!box.call(this, h)) return false;
    for (const p of grenzen) {
      ecke.set(p.normal.x > 0 ? h.max.x : h.min.x, p.normal.y > 0 ? h.max.y : h.min.y,
        p.normal.z > 0 ? h.max.z : h.min.z);
      if (p.distanceToPoint(ecke) < 0) return false;
    }
    return true;
  };
  return () => {
    schatten.updateMatrices = aktualisiere;
    sicht.intersectsSphere = kugel;
    sicht.intersectsBox = box;
  };
}
