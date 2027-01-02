import * as THREE from 'three';
import { kronenschatten } from '../world/laubkarten.js';
import { SPIEGELBILD, SPIEGELSICHT } from '../world/spiegelbild.js';

/** Der direkte Standard-BRDF multipliziert jeden Beitrag mit max(N·L, 0).
 * Rückwärtige Fragmente brauchen deshalb weder die fünf PCF-Proben noch die BRDF.
 * Klarlack verwendet eine eigene Normale und behält den vollständigen Lichtpfad.
 * `GEGENLICHT` (D1083) setzen Blätter, die Sonne von hinten durchlassen; ohne die Ausnahme blieben sie schwarz.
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
    #if defined( STANDARD ) && defined( SHADOWMAP_TYPE_PCF ) && ! defined( USE_CLEARCOAT ) && ! defined( GEGENLICHT )
    if (dot(geometryNormal, directLight.direction) > 0.0) {
    #endif
    ` + quelle.slice(von, bis) + `
    #if defined( STANDARD ) && defined( SHADOWMAP_TYPE_PCF ) && ! defined( USE_CLEARCOAT ) && ! defined( GEGENLICHT )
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

// Wie Frustum.intersectsObject in three r187. Auch neu befüllte Instanzpuffer
// können dieselbe Kugel und dieselbe Matrix weiterverwenden, daher Werte prüfen.
function merkeWeltkugeln(sicht: THREE.Frustum) {
  const alt = sicht.intersectsObject;
  const bestand = new WeakMap<THREE.Mesh, { lokal: THREE.Sphere; welt: THREE.Sphere; matrix: THREE.Matrix4 }>();
  sicht.intersectsObject = function (objekt) {
    if (!(objekt instanceof THREE.Mesh)) return alt.call(this, objekt);
    const eigene = (objekt as THREE.Mesh & { boundingSphere?: THREE.Sphere | null }).boundingSphere;
    const lokal = eigene === undefined ? objekt.geometry.boundingSphere : eigene;
    // three erzeugt fehlende Kugeln selbst, insbesondere nach einem Pufferwechsel.
    if (!lokal) return alt.call(this, objekt);
    let eintrag = bestand.get(objekt);
    if (!eintrag) {
      eintrag = { lokal: lokal.clone(), matrix: objekt.matrixWorld.clone(), welt: lokal.clone().applyMatrix4(objekt.matrixWorld) };
      bestand.set(objekt, eintrag);
    } else if (!eintrag.lokal.equals(lokal) || !eintrag.matrix.equals(objekt.matrixWorld)) {
      eintrag.lokal.copy(lokal);
      eintrag.matrix.copy(objekt.matrixWorld);
      eintrag.welt.copy(lokal).applyMatrix4(objekt.matrixWorld);
    }
    // Sonnenstand, Spielblick und Spiegelung können sich unabhängig bewegen.
    return this.intersectsSphere(eintrag.welt);
  };
  return () => { sicht.intersectsObject = alt; };
}

/** Liegt ein Werfer ganz jenseits einer Bildebene und läuft sein Sonnenstrahl von
 * dieser Ebene weg, kann sein Schatten keinen sichtbaren Empfänger erreichen.
 * Die sechs Ebenen der Sonnenkarte begrenzen weiterhin alle übrigen Werfer. */
export function begrenzeSonnenwerfer(licht: THREE.DirectionalLight, gl?: THREE.WebGLRenderer,
  suche = typeof location === 'undefined' ? '' : location.search): () => void {
  const schatten = licht.shadow, sicht = schatten.getFrustum();
  const loeseKugeln = new URLSearchParams(suche).get('schattenlauf') === '1' ? merkeWeltkugeln(sicht) : undefined;
  const aktualisiere = schatten.updateMatrices, kugel = sicht.intersectsSphere, box = sicht.intersectsBox;
  const bild = new THREE.Frustum(), matrix = new THREE.Matrix4(), strahl = new THREE.Vector3(), ecke = new THREE.Vector3();
  const fenster = new THREE.Box2(), ausschnitt = new THREE.Vector4();
  const puffer = Array.from({length: 2}, () => Array.from({length: 20}, () => new THREE.Vector2()));
  const ursprung = new THREE.Vector3(), rechts = new THREE.Vector3(), oben = new THREE.Vector3(), hinten = new THREE.Vector3();
  const begrenzen = gl && (typeof location === 'undefined' || new URLSearchParams(location.search).get('schattenfenster') !== '0');
  const nurTiefe = gl && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ziel') === 'stauwehr'
    && new URLSearchParams(location.search).get('sonnentiefe') !== '0';
  const ausgaben = [0]; // WebGL.NONE
  // Gegen den Sonnenstrahl extrudiertes Sichtvolumen. An jeder Silhouettenkante
  // eine Ebene aus zwei benachbarten Ebenen bilden, die parallel zum Strahl ist.
  function volumen() {
    const ebenen = Array.from({length: 16}, () => new THREE.Plane());
    let zahl = 0;
    function setze(f: THREE.Frustum, rand: number) {
      zahl = 0;
      for (const a of f.planes) {
        const da = a.normal.dot(strahl);
        if (da >= 0) continue;
        ebenen[zahl++].copy(a).constant += rand;
        for (const b of f.planes) {
          const db = b.normal.dot(strahl);
          if (db <= 0) continue;
          const p = ebenen[zahl];
          p.normal.copy(a.normal).multiplyScalar(db).addScaledVector(b.normal,-da);
          if (p.normal.lengthSq() < 1e-10) continue;
          p.constant = a.constant * db - b.constant * da;
          p.normalize().constant += rand;
          zahl++;
        }
      }
    }
    function kreuzt(h: THREE.Box3 | THREE.Sphere) {
      for (let i = 0; i < zahl; i++) {
        const p = ebenen[i];
        if (h instanceof THREE.Sphere) {
          if (p.distanceToPoint(h.center) < -h.radius) return false;
        } else {
          ecke.set(p.normal.x > 0 ? h.max.x : h.min.x, p.normal.y > 0 ? h.max.y : h.min.y,
            p.normal.z > 0 ? h.max.z : h.min.z);
          if (p.distanceToPoint(ecke) < 0) return false;
        }
      }
      return true;
    }
    // Projektion des extrudierten Sichtvolumens auf die Sonnenkarte.
    // Entlang der Tiefe zählt der jeweils günstigere Endpunkt. Damit
    // können die Schnitte das belegte Gebiet nur überschätzen.
    function erweitereFenster(reserve = 0) {
      let a = puffer[0], b = puffer[1], n = 4;
      a[0].set(0,0); a[1].set(1,0); a[2].set(1,1); a[3].set(0,1);
      for (let i = 0; i < zahl && n; i++) {
        const ebene = ebenen[i], v = ebene.normal;
        const x = v.dot(rechts), y = v.dot(oben);
        const z = ebene.distanceToPoint(ursprung) + Math.max(0, v.dot(hinten)) + reserve;
        let m = 0, u = a[n-1], du = x*u.x + y*u.y + z;
        for (let j = 0; j < n; j++) {
          const w = a[j], dw = x*w.x + y*w.y + z;
          if ((du < 0) !== (dw < 0)) b[m++].lerpVectors(u,w,du/(du-dw));
          if (dw >= 0) b[m++].copy(w);
          u = w; du = dw;
        }
        n = m;
        const alt = a; a = b; b = alt;
      }
      for (let i = 0; i < n; i++) fenster.expandByPoint(a[i]);
    }
    return {setze, kreuzt, erweitereFenster};
  }
  const haupt = volumen(), spiegel = volumen();
  let aktiv = false, wasser = false;
  schatten.updateMatrices = function (quelle, kamera?: THREE.Camera) {
    aktualisiere.call(this, quelle);
    aktiv = false;
    if (!kamera || kamera instanceof THREE.ArrayCamera) return;
    bild.setFromProjectionMatrix(matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse),
      kamera.coordinateSystem, kamera.reversedDepth);
    this.camera.getWorldDirection(strahl);
    const k = this.camera;
    const texel = Math.max((k.right - k.left) / this.mapSize.x, (k.top - k.bottom) / this.mapSize.y) / k.zoom;
    const rand = 1 + Math.abs(this.normalBias) + 2 * (2 + this.radius) * texel;
    haupt.setze(bild, rand);
    wasser = SPIEGELBILD.an.value === 1;
    if (wasser) spiegel.setze(SPIEGELSICHT, rand);
    if (begrenzen) {
      ursprung.set(-1,-1,-1).unproject(k);
      rechts.set(1,-1,-1).unproject(k).sub(ursprung);
      oben.set(-1,1,-1).unproject(k).sub(ursprung);
      hinten.set(-1,-1,1).unproject(k).sub(ursprung);
      fenster.makeEmpty();
      haupt.erweitereFenster();
      // Die Spiegelaufnahme im Folgebild verwendet noch diese Schattenkarte.
      // Beim Schwenk drei Meter über den derzeitigen Wasserausschnitt hinaus zeichnen.
      if (wasser) spiegel.erweitereFenster(3);
    }
    aktiv = true;
  };
  // r187 ruft getFrustum nach dem Löschen der ganzen Karte und vor den
  // Werfern auf. Der anschließende Zielwechsel stellt den Scissor wieder her.
  const frustum = schatten.getFrustum;
  if (begrenzen) schatten.getFrustum = function () {
    const ziel = this.map;
    if (aktiv && ziel && !fenster.isEmpty() && gl.getRenderTarget() === ziel &&
        !ziel.scissorTest && gl.shadowMap.type === THREE.PCFShadowMap) {
      // Ausschließlich das eigene PCF-Ziel. Die Bindung gilt pro Framebuffer.
      // Spiegelung, Beleuchtung und Nebel greifen nur auf dessen Tiefe zu.
      if (nurTiefe && ziel.depthTexture && ziel.texture.format === THREE.RedFormat) {
        const kontext = gl.getContext() as WebGL2RenderingContext;
        kontext.drawBuffers(ausgaben);
      }
      const {width:w, height:h} = ziel;
      const x = Math.max(0, Math.floor(fenster.min.x*w)-2), y = Math.max(0, Math.floor(fenster.min.y*h)-2);
      const x1 = Math.min(w, Math.ceil(fenster.max.x*w)+2), y1 = Math.min(h, Math.ceil(fenster.max.y*h)+2);
      if (x1-x < w || y1-y < h) {
        gl.state.scissor(ausschnitt.set(x,y,x1-x,y1-y));
        gl.state.setScissorTest(true);
      }
    }
    return frustum.call(this);
  };
  const relevant = (h: THREE.Box3 | THREE.Sphere) => !aktiv || haupt.kreuzt(h) || (wasser && spiegel.kreuzt(h));
  sicht.intersectsSphere = function (h) { return kugel.call(this,h) && relevant(h); };
  sicht.intersectsBox = function (h) { return box.call(this,h) && relevant(h); };
  kronenschatten.add(sicht);
  schatten.camera.userData.werfersicht = sicht;
  return () => {
    loeseKugeln?.();
    kronenschatten.delete(sicht);
    delete schatten.camera.userData.werfersicht;
    schatten.getFrustum = frustum;
    schatten.updateMatrices = aktualisiere;
    sicht.intersectsSphere = kugel;
    sicht.intersectsBox = box;
  };
}

/** Alle fünf Proben der PCF-Scheibe erhalten denselben Winkel. Die fünf
 * Grundvektoren sind konstant, nur die gemeinsame Drehung hängt vom Pixel ab.
 * Bei einer Änderung des three-Bausteins bleibt der Originalpfad erhalten. */
export function dreheSchattenmuster(quelle: string): string {
  const phi = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;';
  const start = quelle.indexOf(phi);
  const ende = quelle.indexOf(') * 0.2;', start);
  if (start < 0 || ende < 0) return quelle;
  const alt = quelle.slice(start, ende);
  if (![0,1,2,3,4].every(i => alt.includes(`vogelDiskSample( ${i}, 5, phi )`))) return quelle;
  const neu = alt.replace(phi, phi + `
        vec2 dreh = vec2(cos(phi), sin(phi));
        mat2 scheibe = mat2(dreh, vec2(-dreh.y, dreh.x));`)
    .replace(/vogelDiskSample\( ([0-4]), 5, phi \)/g, '(scheibe * vogelDiskSample( $1, 5, 0.0 ))');
  return quelle.slice(0, start) + neu + quelle.slice(ende);
}

/** D1847. Unter dichter Regenwolke ist die direkte Bestrahlung exakt
 * null. Die erste Tiefenkarte bleibt gebunden (gleiches Shaderprogramm).
 * Schattenblick hat eine eigene Verwendung, auch ohne direkten Strahl. */
export function wehrSonnenkarte(licht:THREE.DirectionalLight, anteil:number, schattenblick:boolean) {
  licht.shadow.autoUpdate = !(anteil===1 && licht.intensity===0 && licht.shadow.map && !schattenblick);
}
