/** Niederliegende Bergkiefer am Rand der Hochrunstfilze (LfU, FFH 8138-372, Abb. 11). */
import * as THREE from 'three';
import { ladeRgba, leereKarte, setzeAlphaMips } from './alphamips.js';
import { nurAufDerKarte } from './bildspeicher.js';
import { baueWindMaterial } from './windmaterial.js';
import { mulberry } from './props.js';

const netze = new Map<number, THREE.BufferGeometry>();
let wind: ReturnType<typeof baueWindMaterial> | undefined;

let nadelkarte: THREE.DataTexture | undefined;
export function latschenNadelkarte(): THREE.DataTexture {
  if (!nadelkarte) {
    const karte = leereKarte();
    karte.colorSpace = THREE.SRGBColorSpace;
    const lade = () => ladeRgba('/material/latschenzweige.webp').then(({data,b,h}) =>
      setzeAlphaMips(karte,data,b,h,{ schwelle: .30, atlas: [4,4], spiegelY: true, stufen: 8 }));
    nurAufDerKarte(karte, lade);
    if (typeof document !== 'undefined') void lade();
    nadelkarte = karte;
  }
  return nadelkarte;
}

export function latschenMaterial(): THREE.MeshStandardMaterial {
  if (!wind) {
    const basis = new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: .96, metalness: 0,
    });
    // Die Hüllnormale beschreibt den ganzen Nadeltrieb. Beide Seiten der Triebkarte
    // erhalten dasselbe Himmelslicht, das Holz behält seine eigenen Flächennormalen.
    basis.userData.hofProbe = true;
    basis.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n#ifdef USE_COLOR_ALPHA\nif (vColor.a > .5) normal = normalize(vNormal);\n#endif');
    };
    basis.customProgramCacheKey = () => 'latsche-trieb';
    wind = baueWindMaterial({ amplitude: .038, randFarbe: new THREE.Color(0), randStaerke: 0,
      durchlass: .20, triebkarte: latschenNadelkarte(), ausweichen: 'latsche' }, basis);
    basis.dispose();
  }
  return wind.material;
}

export function setzeLatschenZeit(zeit: number): void { wind?.setzeZeit(zeit); }

/** Die Höhe der Instanz wird in Metern gesetzt. Ein junger Busch hat kürzere, steilere
 * Gerüstäste. Beim alten Stock kriechen sie zunächst und richten sich erst außen auf. */
export function latschenGeometrie(alter: number): THREE.BufferGeometry {
  if (!Number.isInteger(alter) || alter < 0 || alter > 2) throw Error('Unbekannte Altersstufe der Latsche.');
  const bekannt = netze.get(alter);
  if (bekannt) return bekannt;
  const zufall = mulberry(551187 + 3191 * alter);
  const position: number[] = [], normalen: number[] = [], farben: number[] = [], uv: number[] = [], bewegung: number[] = [], index: number[] = [];
  const mittel: number[] = [], fern: number[] = [];
  const holz = new THREE.Color('#71644f'), gruen = new THREE.Color('white');
  const oben = new THREE.Vector3(0, 1, 0);
  function ecke(p: THREE.Vector3, n: THREE.Vector3, nadeln: boolean, u: number, v: number): number {
    const i = position.length / 3;
    position.push(p.x, p.y, p.z); normalen.push(n.x, n.y, n.z);
    const c = nadeln ? gruen : holz;
    farben.push(c.r, c.g, c.b, nadeln ? 1 : 0); uv.push(u, v);
    bewegung.push(Math.min(1, Math.max(0, p.y)) ** 1.6);
    return i;
  }
  function stange(von: THREE.Vector3, bis: THREE.Vector3, fuss: number, spitze: number): void {
    const achse = bis.clone().sub(von).normalize();
    const quer = new THREE.Vector3().crossVectors(achse, oben).normalize();
    const hoch = new THREE.Vector3().crossVectors(achse, quer);
    const start = position.length / 3;
    for (let k = 0; k < 4; k++) {
      const n = quer.clone().multiplyScalar(Math.cos(k * Math.PI / 2)).addScaledVector(hoch, Math.sin(k * Math.PI / 2));
      ecke(von.clone().addScaledVector(n, fuss), n, false, 0, 0);
      ecke(bis.clone().addScaledVector(n, spitze), n, false, 0, 0);
      const a = start + 2*k, b = start + 2*((k+1)%4);
      const wand = [a,b,a+1,b,b+1,a+1];
      index.push(...wand);
      if (k < 2) mittel.push(...wand);
      if (k === 0) fern.push(...wand);
    }
  }
  // Die sechzehn Nadelpaar-Triebe sitzen auf den Gabeln. Im Foto der Hochrunstfilze
  // richten sich die äußeren Spitzen des Krummholzes trotz liegender Basis auf.
  function trieb(fuss: THREE.Vector3, richtung: THREE.Vector3, laenge: number, winkel: number): void {
    const azimut = Math.atan2(richtung.z, richtung.x);
    const quer = new THREE.Vector3(-Math.sin(azimut), 0, Math.cos(azimut)).applyAxisAngle(richtung, winkel);
    const n = new THREE.Vector3().crossVectors(quer, richtung).normalize();
    if (n.y < 0) n.negate();
    n.lerp(oben, .48).normalize();
    const k = Math.floor(zufall()*16), start = position.length / 3;
    for (const [seite, h] of [[-1,0],[1,0],[-1,1],[1,1]]) {
      const p = fuss.clone().addScaledVector(richtung, h * laenge)
        .addScaledVector(quer, seite * laenge * .48);
      ecke(p,n,true, (k%4 + (seite === -1 ? .008 : .992))/4, (Math.floor(k/4) + (h ? .008 : .992))/4);
    }
    const karte = [start,start+1,start+2,start+2,start+1,start+3];
    index.push(...karte); mittel.push(...karte); fern.push(...karte);
  }
  const aeste = [4,7,10][alter]!;
  const lichtseite = zufall() * 2 * Math.PI;
  for (let j = 0; j < aeste; j++) {
    const a = j * 2.4 + (zufall()-.5)*.8;
    const radial = new THREE.Vector3(Math.cos(a),0,Math.sin(a));
    const seite = new THREE.Vector3(-radial.z,0,radial.x);
    const innererTrieb = j % 3 === 1;
    const reichweite = (.48 + .32*alter) * (.65 + zufall()*.5)
      * (innererTrieb ? .49 : 1 + .14 * Math.cos(a - lichtseite));
    const hoehe = .41 + zufall()*.39;
    const fuss = radial.clone().multiplyScalar(.025);
    const knie = radial.clone().multiplyScalar(reichweite*.46).addScaledVector(seite,(zufall()-.5)*.11)
      .addScaledVector(oben,innererTrieb ? .19 : .05+zufall()*.09);
    const krone = radial.clone().multiplyScalar(reichweite).addScaledVector(seite,(zufall()-.5)*.26).addScaledVector(oben,hoehe);
    stange(fuss,knie,.023+.009*alter,.019+.006*alter);
    const bogen = knie.clone().lerp(krone,.52).addScaledVector(radial,reichweite*.12)
      .addScaledVector(oben,-hoehe*.12);
    stange(knie,bogen,.021+.005*alter,.015);
    stange(bogen,krone,.015,.006);
    for (let z = 0; z < 4+alter; z++) {
      const t = .16 + .78*z/(3+alter);
      const ort = t < .52 ? knie.clone().lerp(bogen,t/.52) : bogen.clone().lerp(krone,(t-.52)/.48);
      const richtung = radial.clone().multiplyScalar(.30+zufall()*.42)
        .addScaledVector(seite,(z%2 ? 1 : -1)*(.33+zufall()*.53)).addScaledVector(oben,.33+zufall()*.64).normalize();
      const laenge = (.35+.30*zufall()) / (1 + alter*.17);
      const gabel = ort.clone().addScaledVector(richtung,laenge*.39);
      stange(ort,gabel,.011,.005);
      trieb(ort,richtung,laenge,-.18);
      trieb(gabel,richtung,laenge*.92,1.42);
      const spitz = richtung.clone().multiplyScalar(.60).addScaledVector(oben,.45).normalize();
      trieb(gabel,spitz,laenge*.91,-.80);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index); g.userData.strauchIndex = { mittel, fern };
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normalen,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(farben,4));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('aWind',new THREE.Float32BufferAttribute(bewegung,1));
  g.computeBoundingBox();
  const box = g.boundingBox!, h = box.max.y - box.min.y;
  g.translate(0,-box.min.y,0); g.scale(1/h,1/h,1/h);
  g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere!.radius += .05;
  netze.set(alter,g);
  return g;
}
