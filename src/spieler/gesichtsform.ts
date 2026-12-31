/** D1601–D1608. Verformung vor den relativen Mimikformen im Binderaum.
 * Die GLBs aus tools/gesicht und tools/menschkopf.mjs enthalten je Körper
 * genau einen gelösten Kopf. Keine zweite Haut, kein Austausch des Skeletts. */
import * as THREE from 'three';
import { formMillimeter as hub } from '../../content/figurenwahl.json';
import type { HeldWahl } from './held.js';
import { rumpffaktor, type Figurenform } from './figurenwahl.js';
import { straehnenBereit, STRAEHNEN_AN } from './straehnen.js';

type Teil = 'Kopf' | 'Wimpern' | 'Eyes' | 'Eyebrows' | 'Haar_Beard' | 'Haar_Long';

// Vom lokalen Puffer zur Gesichtsmitte auf Pupillenhöhe, mm. Feine Köpfe
// nach SPIELORT in menschkopf.mjs und MANNKOPF in heldfein.mjs. Für die
// alten, einzeln quantisierten Netze aus den Bindematrizen in {m,w}-bauer.glb
// (gleiche Köpfe in den alten Waldläufern), vor dem Zusammenlegen der Skelette.
const alt = {
  w: {
    Kopf: [140.3483, 1626.2952, .488], Eyebrows: [62.9988, 1668.0943, -71.4281],
    Eyes: [51.054, 1656.0451, -59.124], Haar_Beard: [80.7531, 1619.4438, -44.363],
  },
  m: {
    Kopf: [137.7349, 1672.3419, 3.9989], Eyebrows: [62.3406, 1710.1635, -75.6997],
    Eyes: [48.7488, 1698.5721, -65.936], Haar_Beard: [80.7531, 1619.4438, -44.363],
  },
};
/** `meter`: Das Körpermaß hat das gepackte Netz schon in Meter gebracht (D1728). */
function binderaum(teil: Teil, art: HeldWahl['koerper'], fein: boolean, meter: boolean) {
  if (fein) return new THREE.Vector3(1000, art === 'w' ? -1652.4 : -1702.6, art === 'w' ? -76 : -69.5);
  const lage = alt[art], [mass, y, z] = lage[teil as keyof typeof lage];
  if (meter) return new THREE.Vector3(1000, -lage.Eyes[1], lage.Eyes[2] - 15);
  return new THREE.Vector3(mass, y - lage.Eyes[1], lage.Eyes[2] - z - 15);
}

const weich = THREE.MathUtils.smoothstep;
const fenster = (x: number, a: number, b: number, c: number, d: number) =>
  weich(x, a, b) * (1 - weich(x, c, d));

/** Handgesetzte Einflussbereiche in mm ab Pupillenmitte. Der vordere
 * Augenbereich wird als Ganzes verschoben. So bleiben Augapfel, Lidränder
 * und Wimpern auch beim Schließen zusammen. Hals und Haaransatz bleiben fest. */
function versatz(x: number, y: number, vorne: number, f: Figurenform, teil: Teil, aus: THREE.Vector3) {
  const seite = Math.sign(x), a = Math.abs(x), abstand = seite * f.augenabstand * hub.augenabstand;
  if (teil === 'Eyes' || teil === 'Wimpern') return aus.set(abstand, 0, 0);
  if (a > 85 || y < -118 || y > 33 || vorne < -70) return aus.set(0, 0, 0);
  const vorn = weich(vorne, -70, -28);
  const augen = fenster(a, 2, 14, 50, 66) * fenster(y, -27, -10, 11, 33) * weich(vorne, -48, -24);
  // Brauenhärchen liegen bei der feinen Figur auf den Haarkarten.
  const brauen = fenster(a, 3, 12, 49, 64) * fenster(y, 6, 12, 18, 33) * vorn;
  const wange = fenster(a, 14, 48, 65, 85) * fenster(y, -86, -41, -21, 14) * (1 - augen) * vorn;
  const kiefer = fenster(a, 3, 34, 52, 75) * fenster(y, -118, -87, -62, -38) * vorn;
  const kinn = (1 - weich(a, 8, 34)) * fenster(y, -118, -95, -81, -62) * vorn;
  const nase = (1 - weich(a, 6, 19)) * fenster(y, -51, -35, -20, 10) * weich(vorne, -5, 14);
  const alter = f.alter * hub.alter * wange;
  return aus.set(
    abstand * augen + seite * (f.breite * hub.breite * wange * (1 - kiefer)
      + f.kiefer * hub.kiefer * kiefer + .22 * f.nase * hub.nase * nase * weich(a, 0, 7)),
    f.brauen * hub.brauen * brauen - alter - .38 * f.kiefer * hub.kiefer * kinn,
    -f.nase * hub.nase * nase - .45 * f.kiefer * hub.kiefer * kinn + .65 * alter,
  );
}

// Nur Position und Normale sind je Figur eigen. UVs, Gewichte, Indizes und
// relative Formen bleiben an der Quelle, einschließlich Kopf und Wimpern.
function arbeitsnetz(m: THREE.SkinnedMesh) {
  const basis = m.geometry, g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(basis.attributes)) g.setAttribute(name, a);
  g.setIndex(basis.index);
  if (m.name === 'Kopf' || m.name === 'Eyes') g.setAttribute('gesichtsOrt', basis.getAttribute('position'));
  for (const gruppe of basis.groups) g.addGroup(gruppe.start, gruppe.count, gruppe.materialIndex);
  g.morphAttributes = basis.morphAttributes;
  g.morphTargetsRelative = basis.morphTargetsRelative;
  const zahl = basis.getAttribute('position').count;
  const p = new THREE.BufferAttribute(new Float32Array(3 * zahl), 3);
  const n = new THREE.BufferAttribute(new Float32Array(3 * zahl), 3);
  g.setAttribute('position', p);
  g.setAttribute('normal', n);
  g.userData.gesichtsform = true;
  g.userData.meter = basis.userData.meter;
  m.geometry = g;
  return { basis, g, p, n, schluessel: '' };
}
const netze = new WeakMap<THREE.SkinnedMesh, ReturnType<typeof arbeitsnetz>>();
function grundform(m: THREE.SkinnedMesh) {
  let netz = netze.get(m);
  // Die Nahstufe der Gelenke teilt die Positionspuffer mit der Fernstufe,
  // hat aber eigene Hautgewichte und eine eigene Geometriehülle (D1485).
  if (!netz || netz.p !== m.geometry.getAttribute('position')) {
    netz = arbeitsnetz(m);
    netze.set(m, netz);
  }
  return netz;
}

/** D1400. Die Lage im Binderaum entscheidet für alle Schichten gleich.
 * Auch die Nahgewichte zeigen auf denselben Puffer. Kopf, Hände, Waffen und
 * Standfläche erhalten keine richtungsabhängige Skalierung. */
export function formeRumpf(obj: THREE.Object3D, statur: number) {
  obj.traverse(m => {
    if (!(m instanceof THREE.SkinnedMesh) || !(/_(Body|Legs|Arms)$|^Schattenhuelle$/.test(m.name)
        || m.geometry.hasAttribute('_lage'))) return;
    const netz = grundform(m);
    if (netz.schluessel === String(statur)) return;
    netz.schluessel = String(statur);
    const { basis, p, n, g } = netz;
    const ort = basis.getAttribute('position'), norm = basis.getAttribute('normal');
    const punkt = new THREE.Vector3(), zurueck = m.bindMatrix.clone().invert();
    for (let i = 0; i < p.count; i++) {
      punkt.fromBufferAttribute(ort, i).applyMatrix4(m.bindMatrix);
      const { x, y, z } = punkt, f = rumpffaktor(statur, x, y);
      if (f === 1) {
        p.setXYZ(i, ort.getX(i), ort.getY(i), ort.getZ(i));
        n.setXYZ(i, norm.getX(i), norm.getY(i), norm.getZ(i));
        continue;
      }
      punkt.set(x * f, y, z * f).applyMatrix4(zurueck);
      p.setXYZ(i, punkt.x, punkt.y, punkt.z);
      // Inverse Transponierte der lokalen Dehnung. Steigung über 0,1 mm.
      const d = .0001, fx = (rumpffaktor(statur, x + d, y) - f) / d, fy = (rumpffaktor(statur, x, y + d) - f) / d;
      const nz = norm.getZ(i) / f, nx = (norm.getX(i) - z * fx * nz) / (f + x * fx);
      punkt.set(nx, norm.getY(i) - (x * nx + z * nz) * fy, nz).normalize();
      n.setXYZ(i, punkt.x, punkt.y, punkt.z);
    }
    p.needsUpdate = n.needsUpdate = true;
    g.boundingSphere = g.boundingBox = null;
  });
}

function forme(m: THREE.SkinnedMesh, f: Figurenform, teil: Teil, raum: THREE.Vector3) {
  const netz = grundform(m);
  const schluessel = [f.breite, f.kiefer, f.nase, f.augenabstand, f.brauen, f.alter].join('/');
  if (netz.schluessel === schluessel) return;
  netz.schluessel = schluessel;
  const { basis, g, p, n } = netz, ort = basis.getAttribute('position'), norm = basis.getAttribute('normal');
  const atlas = teil === 'Kopf' && basis.morphTargetsRelative ? basis.getAttribute('color') : undefined;
  const weg = new THREE.Vector3(), normale = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), probe = new THREE.Vector3();
  const eps = .05; // mm. Ableitung entlang zweier Tangenten, UV-Nähte bleiben glatt.
  function tangente(v: THREE.Vector3, x: number, y: number, z: number) {
    v.multiplyScalar(eps);
    v.add(versatz(x + v.x, y + v.y, z - v.z, f, teil, probe).sub(weg));
  }
  for (let i = 0; i < ort.count; i++) {
    const x = ort.getX(i) * raum.x, y = ort.getY(i) * raum.x + raum.y, z = raum.z - ort.getZ(i) * raum.x;
    // Alpha 0,5 umfasst bei Köpfen mit Sprechformen auch den Mund.
    // Die ganze Augenkugel (Radius 12,2 mm) folgt starr, auch ihre Rückseite.
    const auge = atlas && Math.abs(y) < 20 && atlas.getW(i) > .25 && atlas.getW(i) < .75;
    versatz(x, y, z, f, auge ? 'Eyes' : teil, weg);
    p.setXYZ(i, ort.getX(i) + weg.x / raum.x, ort.getY(i) + weg.y / raum.x, ort.getZ(i) + weg.z / raum.x);
    normale.fromBufferAttribute(norm, i);
    if (!auge && teil === 'Kopf' && weg.lengthSq() > 0) {
      if (Math.abs(normale.y) < .9) t.set(-normale.z, 0, normale.x);
      else t.set(0, normale.z, -normale.y);
      t.normalize();
      b.crossVectors(normale, t).normalize();
      tangente(t, x, y, z);
      tangente(b, x, y, z);
      normale.crossVectors(t, b).normalize();
    }
    n.setXYZ(i, normale.x, normale.y, normale.z);
  }
  n.needsUpdate = p.needsUpdate = true;
  g.boundingBox = g.boundingSphere = null;
}

// Pigment im unverformten Gesichtsraum, vor der Beleuchtung. Die Eckpunkte
// tragen es beim Lidschlag und im Ausdruck mit. Alle Längen in mm (Setzung).
const HAUT = `
  vec3 p = vGesichtsOrt;
  float x = abs(p.x);
  float nah = 1. - smoothstep(.7, 2.8, fwidth(x) + fwidth(p.y));
  float haut = smoothstep(-45., -20., p.z) * (1. - smoothstep(53., 66., x)) * nah;

  // Sommersprossen von unterschiedlicher Größe auf Wangen und Nasenrücken.
  vec2 raster = p.xy * vec2(.31, .34);
  vec2 zelle = floor(raster);
  vec3 los = fract(sin(vec3(dot(zelle, vec2(5.1, 21.3)), dot(zelle, vec2(41.8, 8.2)), dot(zelle, vec2(13.9, 6.7)))) * 3543.);
  vec2 d = fract(raster) - (.22 + .56 * los.xy);
  float punkt = 1. - smoothstep(.04, .11 + .16 * los.z, length(d));
  float band = smoothstep(-35., -19., p.y) * (1. - smoothstep(-13., -7., p.y));
  diffuseColor.rgb *= 1. - vec3(.32,.44,.55) * punkt * band * los.z * haut * zeichen.z;

  // Eine verheilte Schnittspur auf der Wange, helles Zentrum und rötlicher Rand.
  float linie = abs(p.x - 39. + .36 * (p.y + 21.) + .3 * sin(p.y * .38));
  float laenge = smoothstep(-40., -29., p.y) * (1. - smoothstep(-18., -11., p.y));
  float saum = (1. - smoothstep(.55, 1.45, linie)) * laenge * haut * zeichen.y;
  diffuseColor.rgb *= mix(vec3(1.), vec3(.94,.66,.68), saum);
  diffuseColor.rgb += (diffuseColor.rgb + .08) * vec3(.46,.51,.51) * saum * (1. - smoothstep(.1, .77, linie));

  // Altersfalten am äußeren Lidwinkel und neben dem Mund.
  float winkel = p.y + 1. + .36 * (x - 44.);
  float strahl = min(abs(winkel), abs(winkel + .26 * (x - 40.)));
  float falte = (1. - smoothstep(.1, .8, strahl)) * smoothstep(43., 51., x);
  float bogen = x - 27. + .014 * pow(abs(p.y + 59.), 2.);
  float mund = smoothstep(-71., -58., p.y) * (1. - smoothstep(-37., -30., p.y));
  diffuseColor.rgb *= 1. - .32 * haut * zeichen.x * (falte + (1. - smoothstep(.05, 2., abs(bogen))) * mund);
`;

// Dieselbe Abgrenzung wie augenbild in menschhaut.mjs (Pupille, Iris,
// Lederhaut). Die alte Geometrie hat eine eigene Textur je Augapfelpaar.
const IRIS = `
  float ring = smoothstep(1.8, 2.1, radius) * (1. - smoothstep(5.6, 6.4, radius));
  float faser = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, iris.rgb * clamp(faser / .058, .2, 1.65), ring * iris.a);
`;

type Farbe = 'atlas' | 'haut' | 'augen';
const farben = new WeakMap<THREE.MeshStandardMaterial, { iris: THREE.Vector4; zeichen: THREE.Vector3 }>();
function zeichne(mat: THREE.MeshStandardMaterial, f: Figurenform, art: Farbe, raum: THREE.Vector3) {
  let werte = farben.get(mat);
  if (!werte) {
    const iris = new THREE.Vector4(), zeichen = new THREE.Vector3();
    werte = { iris, zeichen };
    farben.set(mat, werte);
    const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => schluessel + '-gesicht-' + art;
    mat.onBeforeCompile = (sh, r) => {
      vorher.call(mat, sh, r);
      Object.assign(sh.uniforms, { iris: { value: iris }, zeichen: { value: zeichen }, raum: { value: raum } });
      sh.vertexShader = 'attribute vec3 gesichtsOrt; varying vec3 vGesichtsOrt; uniform vec3 raum;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vGesichtsOrt = gesichtsOrt * vec3(raum.x, raum.x, -raum.x) + vec3(0., raum.yz);`);
      const zusatz = art === 'atlas' ? `
        if (vColor.a > .75) { ${HAUT} }
        else if (vColor.a > .25 && abs(vGesichtsOrt.y) < 20.) {
          float radius = length(vMapUv * 2048. * vec2(float(textureSize(map, 0).x) / float(textureSize(map, 0).y), 1.) - vec2(1284.,1060.)) * (26. / 440.);
          ${IRIS}
        }` : art === 'haut' ? HAUT : `
        float radius = length(vec2(abs(vGesichtsOrt.x) - (raum.x - 15.), vGesichtsOrt.y));
        ${IRIS}`;
      sh.fragmentShader = 'varying vec3 vGesichtsOrt; uniform vec4 iris; uniform vec3 zeichen; uniform vec3 raum;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n{\n' + zusatz + '\n}');
    };
    mat.needsUpdate = true;
  }
  const ton = new THREE.Color(f.augenfarbe || '#ffffff');
  werte.iris.set(ton.r, ton.g, ton.b, f.augenfarbe ? 1 : 0);
  werte.zeichen.set(f.alter, f.narben, f.sommersprossen);
}

// Während die Karten laden, zählt nur die zuletzt gewählte Form.
const wartend = new WeakMap<THREE.SkinnedMesh, Figurenform>();
export function formeGesicht(obj: THREE.Object3D, w: HeldWahl): void {
  const f = w.form;
  if (!f) return;
  const fein = (obj.getObjectByName('Kopf') as THREE.Mesh | undefined)?.morphTargetDictionary?.Lidschluss !== undefined;
  const teile: Teil[] = fein ? ['Kopf', 'Wimpern', 'Haar_Long'] : ['Kopf', 'Eyebrows', 'Eyes', 'Haar_Beard'];
  for (const teil of teile) {
    const m = obj.getObjectByName(teil);
    if (!(m instanceof THREE.SkinnedMesh)) continue;
    const raum = binderaum(teil, w.koerper, fein, m.geometry.userData.meter === true);
    // Die Strähnen dünnen die Haarkarten asynchron aus. Erst danach die
    // Brauen mitziehen, sonst wandert die erste Änderung in die Grundform.
    if (teil === 'Haar_Long' && STRAEHNEN_AN && !m.getObjectByName('Straehnen')) {
      if (!wartend.has(m)) void straehnenBereit().then(() => {
        const letzte = wartend.get(m);
        if (letzte) forme(m, letzte, teil, raum);
        wartend.delete(m);
      });
      wartend.set(m, f);
    } else {
      wartend.delete(m);
      forme(m, f, teil, raum);
    }
    if (m.material instanceof THREE.MeshStandardMaterial && (teil === 'Kopf' || teil === 'Eyes')) {
      zeichne(m.material, f, fein ? 'atlas' : teil === 'Kopf' ? 'haut' : 'augen', raum);
    }
  }
}
