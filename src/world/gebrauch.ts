/**
 * D1762: Gebrauchsspuren der eingerichteten Räume. Drei Teile, alle aus dem Seed:
 *
 *  - Verzug: Ein weiches Feld verschiebt den ganzen Raum (Wände lehnen, Decke hängt, Boden wellt sich). Alles folgt demselben Feld,
 *    deshalb bleiben Berührungen erhalten. Dazu ist jedes lange Holzteil für sich krumm und an den Kanten ungleich.
 *  - Alterung: Schmutz im Material nach dem Ort im Raum. Er sitzt, wo er entsteht: am Wandfuß, in Kehlen, unter dem Fenster, über
 *    Flamme und Ofen, als Staub auf allem Waagerechten; Abrieb an Kanten und auf dem Weg von der Tür. Große weiche Flecken, kein Mikrorauschen (ADR-0018).
 *  - Papier: Karte, Foto, Kalender, Zettel und Zeichnung mit Knicken und Flecken.
 *
 * Alle Maße in m als Setzung. Zustand nach ADR-0017 Stufe 0: benutzt und geflickt, nicht verfallen.
 */
import * as THREE from 'three';
import { mulberry, wertrauschen } from './wandschaden.js';
import { amStueck, type Stubenbau } from './stubenbau.js';

const glatt = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- Verzug

export type Feld = (x: number, y: number, z: number) => [number, number, number];
/** Verschiebung an einem Ort: Wände stehen oben 4 bis 6 cm aus dem Lot, die Decke hängt 4 bis 6 cm durch. Um `ruhe` (Standort der Person) bleibt der Boden auf 0. */
export function verzugsfeld(saat: number, [b, t, h]: [number, number, number], ruhe?: [number, number]): Feld {
  const w = mulberry(saat ^ 0x5a17), s = () => (w() < .5 ? -1 : 1), p = Array.from({ length: 6 }, () => w() * 6.283);
  const schief = s() * (.036 + .01 * w()) / h, kipp = -(.02 + .026 * w()) / h, haengt = .035 + .02 * w(), schraeg = s() * (.008 + .008 * w()) / b * 2;
  return (x, y, z) => {
    const k = Math.min(1.1, Math.max(0, y / h)), still = ruhe ? 1 - Math.exp(-((x - ruhe[0]) ** 2 + (z - ruhe[1]) ** 2) / .5) : 1;
    return [schief * y + .01 * k * Math.sin(1.3 * z + p[0]!), 
      -haengt * Math.cos(Math.PI * x / b * .9) * Math.cos(Math.PI * z / t * .8) * k ** 3 + schraeg * x * k + .006 * (1 - k) * still * (Math.sin(1.5 * x + p[1]!) * Math.sin(1.3 * z + p[2]!) - .6),
      kipp * y + .01 * k * Math.sin(1.2 * x + p[3]!)];
  };
}

/** Dasselbe Feld für ein starres Modell: Versatz und Neigung aus den Unterschieden über 1 m Höhe und 40 cm Breite. Ein Regal lehnt so mit seiner Wand, und was darin steht, bleibt stehen. */
export function neigung(feld: Feld, x: number, y: number, z: number): THREE.Matrix4 {
  const o = feld(x, y, z), dx = feld(x + .2, y, z).map((v, i) => (v - feld(x - .2, y, z)[i]!) / .4), dy = feld(x, y + 1, z).map((v, i) => v - o[i]!), dz = feld(x, y, z + .2).map((v, i) => (v - feld(x, y, z - .2)[i]!) / .4);
  const m = new THREE.Matrix4().set(1 + dx[0]!, dy[0]!, dz[0]!, o[0], dx[1]!, 1 + dy[1]!, dz[1]!, o[1], dx[2]!, dy[2]!, 1 + dz[2]!, o[2], 0, 0, 0, 1);
  return m.multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)).premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
}

/** Schneidet Dreiecke an Ebenen quer zu `achse`, damit sich ein langes Teil biegen kann. */
function* schneide(g: THREE.BufferGeometry, achse: 0 | 1 | 2, von: number, schritt: number, n: number): Generator<void, THREE.BufferGeometry> {
  const quelle = g.index ? g.toNonIndexed() : g, namen = Object.keys(quelle.attributes), breiten = namen.map(k => quelle.attributes[k]!.itemSize), weit = breiten.reduce((a, c) => a + c, 0);
  const po = namen.slice(0, namen.indexOf('position')).reduce((a, _, i) => a + breiten[i]!, 0) + achse, aus: number[][] = [], q = quelle.attributes;
  const ecke = (i: number) => namen.flatMap(k => Array.from({ length: q[k]!.itemSize }, (_, c) => q[k]!.getComponent(i, c)));
  const halb = (poly: number[][], wert: number, s: number) => {
    const r: number[][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, c = poly[(i + 1) % poly.length]!, da = s * (a[po]! - wert), dc = s * (c[po]! - wert);
      if (da >= -1e-7) r.push(a);
      if (da > 1e-7 && dc < -1e-7 || da < -1e-7 && dc > 1e-7) { const u = da / (da - dc); r.push(a.map((v, k) => v + (c[k]! - v) * u)); }
    }
    return r;
  };
  for (let i = 0; i < q.position!.count; i += 3) {
    if (i % 300 === 0) yield;
    let rest = [ecke(i), ecke(i + 1), ecke(i + 2)];
    for (let k = 1; k < n && rest.length > 2; k++) {
      const wert = von + k * schritt, links = halb(rest, wert, -1);
      for (let j = 1; j + 1 < links.length; j++) aus.push(links[0]!, links[j]!, links[j + 1]!);
      rest = halb(rest, wert, 1);
    }
    for (let j = 1; j + 1 < rest.length; j++) aus.push(rest[0]!, rest[j]!, rest[j + 1]!);
  }
  const neu = new THREE.BufferGeometry(); let ab = 0;
  for (const [i, k] of namen.entries()) { const f = new Float32Array(aus.length * breiten[i]!); aus.forEach((e, j) => { for (let c = 0; c < breiten[i]!; c++) f[j * breiten[i]! + c] = e[ab + c]!; }); neu.setAttribute(k, new THREE.BufferAttribute(f, breiten[i]!)); ab += breiten[i]!; }
  if (weit && quelle !== g) quelle.dispose();
  return neu;
}

/** Macht den fertig gebauten Raum krumm. Aufgehängtes (`userData.lot`) bleibt im Lot und wandert als Ganzes mit seinem Haken. */
export const verziehe = (...a: Parameters<typeof verzugsschritte>) => amStueck(verzugsschritte(...a));
export function* verzugsschritte(b: Stubenbau, feld: Feld, saat: number): Generator<void, void> {
  const w = mulberry(saat ^ 0x77a1), v = new THREE.Vector3(), m = new THREE.Matrix4();
  for (const o of b.gruppe.children) {
    yield;
    const lot = o.userData.lot as [number, number, number] | undefined;
    if (o.userData.draussen || o.userData.fest) continue;
    if (o instanceof THREE.InstancedMesh) {
      for (let i = 0; i < o.count; i++) { if (i % 400 === 399) yield; o.getMatrixAt(i, m); v.setFromMatrixPosition(m).add(o.position); const d = feld(v.x, v.y, v.z); m.elements[12]! += d[0]; m.elements[13]! += d[1]; m.elements[14]! += d[2]; o.setMatrixAt(i, m); }
      continue;
    }
    if (!(o instanceof THREE.Mesh) || lot) { const p = lot ?? o.position.toArray() as [number, number, number], d = feld(...p); o.position.x += d[0]; o.position.y += d[1]; o.position.z += d[2]; continue; }
    let g = o.geometry as THREE.BufferGeometry; g.computeBoundingBox();
    const mass = g.boundingBox!.getSize(new THREE.Vector3()).toArray(), lang = Math.max(...mass), achse = mass.indexOf(lang) as 0 | 1 | 2, quader = (g.type === 'BoxGeometry' || g.type === 'RoundedBoxGeometry') && o.material !== b.putz;
    if (quader && lang > .7) {
      const n = Math.min(9, Math.ceil(lang / (o.material === b.holz && g.type === 'BoxGeometry' ? .9 : 1.9))), neu = yield* schneide(g, achse, g.boundingBox!.min.getComponent(achse), lang / n, n); g.dispose(); o.geometry = g = neu;
    }
    if (quader && o.material === b.holz && lang > .35) {
      // Gewachsenes, gesägtes und lange trocknendes Holz: ungleiche Kanten nach innen, leichter Bogen. Nur schmaler, nie breiter, sonst steckten Bretter ineinander. Balken bleiben oben und unten gerade, daran hängen die Laternen.
      const p = g.attributes.position!, [i, j] = [0, 1, 2].filter(a => a !== achse).sort((a, c) => (mass[c]! - mass[a]!) * (o.userData.balken ? -1 : 1)) as [number, number], ph = [w(), w(), w()].map(x => x * 50), kerbe = (o.userData.schale === 'wand' && !o.userData.balken ? b.gruppe.userData.ruhig ?? 1 : 1) * Math.min(.009, mass[i]! * .05), bogen = o.userData.balken ? 0 : Math.min(.004, .002 * lang * lang) * (w() - .5) * 2;
      for (let k = 0; k < p.count; k++) {
        if (k % 400 === 399) yield;
        const s = p.getComponent(k, achse), a = p.getComponent(k, i), rand = a > 0 ? ph[0]! : ph[1]!;
        const ein = kerbe * (.65 * wertrauschen(s * 1.7 + rand, 0, 3) + .35 * wertrauschen(s * 5 + rand, 1, 4)) * glatt(.2, 1, Math.abs(a) / (mass[i]! / 2));
        p.setComponent(k, i, a - Math.sign(a) * ein); p.setComponent(k, j, p.getComponent(k, j) + bogen * (1 - (2 * s / lang) ** 2));
      }
    }
    o.updateMatrix(); g.applyMatrix4(o.matrix); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    const p = g.attributes.position!; for (let k = 0; k < p.count; k++) { if (k % 400 === 399) yield; const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = feld(x, y, z); p.setXYZ(k, x + d[0], y + d[1], z + d[2]); }
    g.computeBoundingBox(); g.computeBoundingSphere();
  }
}

/** Rostige Nagelköpfe mit Fahne nach unten, dicht vor der Wand. `orte`: x/y/z, Drehung der Wand um y und Platz für die Fahne bis zur Brettkante. */
export function naegel(b: Stubenbau, orte: readonly (readonly [number, number, number, number, number])[], saat: number) {
  if (!orte.length) return;
  const w = mulberry(saat ^ 0x9e1), pos: number[] = [], farbe: number[] = [], ecke = (x: number, y: number, z: number, d: number, hell: number) => { pos.push(x, y, z); farbe.push(.2 * hell, .085 * hell, .035 * hell, d); };
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = (i + 1) / 6 * Math.PI * 2; ecke(0, 0, .002, 1, .55); ecke(.0055 * Math.cos(a), .0055 * Math.sin(a), .001, 1, .3); ecke(.0055 * Math.cos(c), .0055 * Math.sin(c), .001, 1, .3); }
  for (const s of [-1, 1]) { ecke(0, .012, 0, .75, 1); ecke(s * .014, -.004, 0, 0, 1); ecke(0, -.16, 0, 0, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 4)); g.computeVertexNormals();
  const n = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .95 }), orte.length), o = new THREE.Object3D(); n.name = 'Naegel'; n.receiveShadow = true;
  for (const [i, [x, y, z, dreh, frei]] of orte.entries()) { o.position.set(x, y, z); o.rotation.y = dreh; o.scale.set(.8 + .5 * w(), Math.min(.4 + 1.1 * w() ** 2, Math.max(.12, Math.min(y, frei) / .18)), 1); o.updateMatrix(); n.setMatrixAt(i, o.matrix); }
  b.gruppe.add(n);
}

/** Nach dem Verziehen: legt jeden Nagel samt Fahne 1,5 mm vor sein Brett und kürzt die Fahne, bis sie auf demselben Brett endet. Ein Nagel ohne Brett entfällt. */
export function legeNaegel(b: Stubenbau) { amStueck(nagelschritte(b)); }
export function* nagelschritte(b: Stubenbau): Generator<void> {
  const n = b.gruppe.children.find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && o.name === 'Naegel'); if (!n) return;
  b.gruppe.updateMatrixWorld(true);
  const bretter = b.gruppe.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.userData.schale === 'wand' && !(o instanceof THREE.InstancedMesh));
  const kaesten = bretter.map(o => new THREE.Box3().setFromObject(o).expandByScalar(.02)), strahl = new THREE.Raycaster(), m = new THREE.Matrix4(), aus = new THREE.Vector3(), start = new THREE.Vector3();
  const treffer = (p: THREE.Vector3, wahl: readonly THREE.Mesh[]) => { strahl.set(start.copy(p).addScaledVector(aus, .04), aus.clone().negate()); strahl.far = .08; return strahl.intersectObjects([...wahl], false).sort((a, c) => Math.abs(a.distance - .04) - Math.abs(c.distance - .04))[0]; };
  let zahl = 0;
  for (let i = 0; i < n.count; i++) {
    if (i % 12 === 0) yield;
    n.getMatrixAt(i, m); aus.setFromMatrixColumn(m, 2).normalize();
    const kopf = new THREE.Vector3().setFromMatrixPosition(m), quer = new THREE.Vector3().setFromMatrixColumn(m, 0), ab = new THREE.Vector3().setFromMatrixColumn(m, 1);
    const oben = treffer(kopf, bretter.filter((_, k) => kaesten[k]!.containsPoint(kopf))); if (!oben) continue;
    const brett = [oben.object as THREE.Mesh];
    for (let lang = 1; lang > .1; lang *= .8) {
      const unten = treffer(kopf.clone().addScaledVector(ab, -.165 * lang), brett); if (!unten) continue;
      const y = oben.point.clone().sub(unten.point).divideScalar(.165), z = quer.clone().cross(y).normalize();
      if (z.dot(aus) < .994) continue; // Kante statt Fläche getroffen
      m.makeBasis(quer, y, z).setPosition(oben.point.clone().addScaledVector(z, .0015)); n.setMatrixAt(zahl++, m); break;
    }
  }
  n.count = zahl; n.instanceMatrix.needsUpdate = true; n.computeBoundingSphere(); n.computeBoundingBox();
}

/** Verputzte Wandfläche als Körper: Die Seite zum Raum ist bis zu 12 mm eingesenkt, mit Beulen der Kelle und Ausbrüchen. `s`: Raumseite auf der Tiefenachse. */
export function putzflaeche(breit: number, hoch: number, tief: number, saat: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(breit, hoch, tief, Math.max(1, Math.ceil(breit / .14)), Math.max(1, Math.ceil(hoch / .14)), 1), p = g.attributes.position!, n = g.attributes.normal!, uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i); uv.setXY(i, x + p.getZ(i) + saat * .37, y);
    if (n.getZ(i) < .5) continue;
    const beule = .55 * wertrauschen(x * 1.4 + saat, y * 1.7, 11) + .45 * wertrauschen(x * 3.6, y * 3.9 + saat, 12), rand = Math.min(1, 12 * Math.min(breit / 2 - Math.abs(x), hoch / 2 - Math.abs(y)));
    p.setZ(i, p.getZ(i) - .012 * (1 - beule) * rand);
  }
  g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- Alterung

/** Kachel 256 × 256: RG Neigung und B Höhe eines Wolkenfelds, A ein zweites, unabhängiges Feld. */
let rausch: THREE.DataTexture | undefined;
export function rauschkarte(): THREE.DataTexture { if (!rausch) amStueck(rauschschritte()); return rausch!; }
/** Rechnet die Kachel in Schritten vor, danach gibt `rauschkarte` sie sofort zurück. */
export function* rauschschritte(): Generator<void> {
  if (rausch) return;
  const n = 256, feld = function* (saat: number): Generator<void, Float32Array> {
    const w = mulberry(saat), h = new Float32Array(n * n);
    for (const [zellen, anteil] of [[5, .46], [11, .28], [23, .17], [47, .09]] as const) {
      const gitter = Float32Array.from({ length: zellen * zellen }, () => w());
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        if (!i && j % 16 === 0) yield;
        const x = i / n * zellen, y = j / n * zellen, a = Math.floor(x), c = Math.floor(y), u = glatt(0, 1, x - a), v = glatt(0, 1, y - c), g = (p: number, q: number) => gitter[((q % zellen) * zellen + p % zellen)]!;
        h[j * n + i]! += anteil * ((g(a, c) * (1 - u) + g(a + 1, c) * u) * (1 - v) + (g(a, c + 1) * (1 - u) + g(a + 1, c + 1) * u) * v);
      }
    }
    yield; const s = Float32Array.from(h).sort(), unten = s[Math.floor(n * n * .02)]!, oben = s[Math.floor(n * n * .98)]!;
    return h.map(x => Math.min(1, Math.max(0, (x - unten) / (oben - unten))));
  };
  const h = yield* feld(1762), z = yield* feld(1763), aus = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!i && j % 16 === 0) yield;
    const k = j * n + i, dx = h[j * n + (i + 1) % n]! - h[j * n + (i + n - 1) % n]!, dy = h[((j + 1) % n) * n + i]! - h[((j + n - 1) % n) * n + i]!;
    aus.set([Math.min(255, Math.max(0, 128 + dx * 900)), Math.min(255, Math.max(0, 128 + dy * 900)), h[k]! * 255, z[k]! * 255], k * 4);
  }
  const t = new THREE.DataTexture(aus, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  rausch ??= t;
}

export type Alterart = 'holz' | 'putz' | 'erde' | 'stoff' | 'lack' | 'metall' | 'papier' | 'matt' | 'ziegel' | 'heu' | 'oel' | 'glasur' | 'fliese' | 'zink' | 'patina' | 'keramik' | 'email';
export interface Raumlage { mass: [number, number, number]; /** Mitte und halbe Größe des Fensters in der Rückwand. */ fenster: [number, number, number, number]; /** Flammen und Öfen: Ort und Stärke. */ russ: THREE.Vector4[]; /** 1 = üblich; kleiner in gepflegten Räumen. */ stark: number; /** Standort der Tür (x), von dort ist der Boden ausgetreten. */ tuer: number; /** Raummitte (x, z), wenn sie nicht im Ursprung liegt (D1782). `russ` und `tuer` zählen dann von hier. */ mitte?: [number, number]; /** Keine Laufspuren von Wasser an Wänden und Möbeln. */ trocken?: boolean; /** Was fest am Boden steht (x0, z0, x1, z1): Dort sammelt sich Schmutz und es wird dunkel. */ stand?: [number, number, number, number][] }

const KOPF = /* glsl */`
uniform sampler2D uRausch; uniform vec4 uRuss[3], uFensterort, uRaummass; uniform float uTuer;
#ifdef TROCKEN
uniform vec4 uStand[4];
#endif
varying vec3 vOrt, vRicht;
// Haarlinie auf der halben Höhe eines Felds, in der Ferne breiter und blasser statt flimmernd.
float aLinie(float v, float breit) { float w = max(breit, 1.5 * fwidth(v)); return (1. - smoothstep(.3 * w, w, abs(v - .5))) * min(1., breit / w); }
float aSchmutz = 0., aStaub = 0., aRost = 0., aRiss = 0.; vec2 aNeig = vec2(0.); vec3 aBetrag;
vec3 aHang(vec2 s) { return aBetrag.y > .6 ? vec3(s.x, 0., s.y) : aBetrag.x > aBetrag.z ? vec3(0., s.y, s.x) : vec3(s.x, s.y, 0.); }`;
/** Gemeinsame Größen am Ort: Fuß, Kehle, Ruß, Läufer, Staub. Höhen und Breiten in m. */
const LAGE = /* glsl */`
  vec3 aN = normalize(vRicht); aBetrag = abs(aN);
  bool aEben = aBetrag.y > .6; float aLaengs = aBetrag.x > aBetrag.z ? vOrt.z : vOrt.x;
  vec2 aq = aEben ? vOrt.xz : vec2(aLaengs, vOrt.y);
  vec4 aG = texture2D(uRausch, aq * .21 + .13), aM = texture2D(uRausch, aq * .83 + .41), aF = texture2D(uRausch, aq * 3.1);
  float aWolke = .5 * aG.b + .33 * aM.b + .17 * aF.b, aStark = uRaummass.w;
  vec3 aD = vec3(uRaummass.x - abs(vOrt.x), vOrt.z + uRaummass.y, uRaummass.z - vOrt.y);
  if (aEben) aD.z = 9.; else if (aBetrag.x > aBetrag.z) aD.x = 9.; else aD.y = 9.;
  #ifdef TROCKEN
  if (aD.y < -.15 || (aEben && abs(vOrt.x - uTuer) < .56)) aD.y = 9.; // Nebenraum hinter der Rückwand, und die Schwelle dorthin.
  #ifdef ANSTRICH
  // Bruchkanten stehen quer in der Wand, sind aber keine Raumecke; ebenso Unterseiten von Bögen und Simsen.
  if (aEben && vOrt.y > .06 && uRaummass.z - vOrt.y > .1) aD = vec3(9.);
  if (!aEben && aBetrag.x > aBetrag.z && uRaummass.x - abs(vOrt.x) > .1) aD.y = 9.;
  if (!aEben && aBetrag.x <= aBetrag.z && vOrt.z + uRaummass.y > .1) aD.x = 9.;
  #endif
  #endif
  float aKehle = exp(-max(0., min(aD.x, min(aD.y, aD.z))) / .15) * (.35 + aWolke);
  float aFuss = aEben ? 0. : (1. - smoothstep(.02, .16 + .75 * aG.b * aG.b + .2 * aM.b, vOrt.y)) * (.5 + .7 * aM.a);
  float aRuss = .55 * smoothstep(uRaummass.z - 1., uRaummass.z + .1, vOrt.y) * (.5 + .8 * aG.a);
  for (int i = 0; i < 3; i++) { vec3 r = vOrt - uRuss[i].xyz; float w = .15 + .42 * max(0., r.y); aRuss += uRuss[i].w * exp(-dot(r.xz, r.xz) / (w * w)) * smoothstep(-.05, .3, r.y) * (.6 + .7 * aM.b); }
  vec4 aL = texture2D(uRausch, vec2(aLaengs * 1.9, vOrt.y * .09 + .3));
  float aUnter = aBetrag.z > .6 && vOrt.z < .3 - uRaummass.y ? smoothstep(uFensterort.z + .14, uFensterort.z - .06, abs(vOrt.x - uFensterort.x)) * smoothstep(-1.1, -.1, vOrt.y - uFensterort.y + uFensterort.w) * step(vOrt.y, uFensterort.y - uFensterort.w + .02) : 0.;
  float aLauf = aEben ? 0. : smoothstep(.62 - .34 * aUnter, .9 - .3 * aUnter, aL.a) * (.35 + .65 * aG.b + .5 * aUnter);
  #if defined(GLATTPUTZ) || defined(TROCKEN)
  aLauf = 0.; // Trockener Raum, kein Wasser läuft die Wand herab.
  #endif
  aSchmutz = clamp(aStark * (.85 * aFuss + .75 * aKehle + .6 * aLauf), 0., 1.);
  aStaub = aN.y > .7 && vOrt.y > .06 ? aStark * smoothstep(.3, .8, .55 * aM.b + .45 * aG.a + .12) : 0.;
  float aDunkel = 1.;
  #ifdef TROCKEN
  aStaub *= .2; // Hier wird gewischt.
  // Anschlüsse: Wo zwei Flächen sich treffen, bleibt Schmutz liegen und kommt kein Licht hin.
  float aNah = max(0., min(aD.x, min(aD.y, aD.z)));
  if (aEben && vOrt.y < .06) for (int i = 0; i < 4; i++) { vec2 d = max(uStand[i].xy - vOrt.xz, vOrt.xz - uStand[i].zw); aNah = min(aNah, length(max(d, 0.))); }
  if (!aEben) aNah = min(aNah, max(0., vOrt.y));
  aDunkel = (1. - .5 * exp(-aNah / (.02 + .05 * aF.b))) * (1. - .3 * exp(-aNah / .22));
  #endif
  // Gerundete Kanten verraten sich an der schnell drehenden Normale; dort wird gegriffen und gestoßen.
  float aKante = smoothstep(25., 120., length(fwidth(vRicht)) / max(1e-4, length(fwidth(vOrt)))) * smoothstep(.25, .6, aM.a * .6 + aF.b * .4);`;
const ARTEN: Record<Alterart, string> = {
  holz: /* glsl */`
  // Vergraut und nachgedunkelt in großen Lagen; Maserung, Risse und Nagellöcher bringt der Scan mit.
  #if defined(TROCKEN) && defined(USE_COLOR) && !defined(FOTO)
  // Geöltes, täglich angefasstes Holz: Die Farbe gibt der Ton des Bretts, die Aufnahme nur Maserung und Risse (Mittel der braunen Streifen).
  vec2 fa = vFaser * vec2(1.3, 1.6); vec4 zug = texture2D(uRausch, vec2(fa.x * 5., fa.y * .3)), fein = texture2D(uRausch, vec2(fa.x * 21., fa.y * 1.1));
  vec3 oel = vColor.rgb * vec3(.12, .076, .046); float korn = clamp(dot(diffuseColor.rgb, vec3(.4, .4, .2)) / max(1e-4, dot(oel, vec3(.4, .4, .2))), .2, 2.4);
  diffuseColor.rgb = oel * mix(1., korn, .6) * (.55 + .4 * zug.b + .5 * fein.b);
  // Abgegriffen: Fasern und Kanten, an denen das Öl herunter ist.
  float ab = smoothstep(.68, .86, .48 * fein.a + .32 * aF.b + .2 * aM.a + .3 * aKante); diffuseColor.rgb = mix(diffuseColor.rgb, oel * vec3(1.9, 1.85, 1.75), .5 * ab);
  aNeig = .04 * (zug.rg - .5) + .07 * (fein.rg - .5);
  #else
  vec2 fa = vFaser * vec2(1.3, 1.6); vec4 zug = texture2D(uRausch, vec2(fa.x * 2.7, fa.y * .16));
  #ifndef GEPFLEGT
  float grau = dot(diffuseColor.rgb, vec3(.3, .55, .15));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grau) * vec3(1.02, 1., .92), .38 + .34 * smoothstep(.3, .8, aG.a));
  #endif
  diffuseColor.rgb *= .62 + .5 * aWolke + .2 * zug.b;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + .02, .6 * aKante);
  // Oben geschützt und warm, darunter ausgegraut; die Grenze läuft je Brett in einer eigenen Zunge aus. Innen schwächer als draußen.
  if (!aEben) { float zunge = smoothstep(-.12, .22, vOrt.y / uRaummass.z - .3 - .75 * aL.b); diffuseColor.rgb *= mix(vec3(.8, .85, .88), vec3(1.16, 1., .8), zunge); }
  if (aEben && vOrt.y < .06) { float gang = exp(-pow((vOrt.x - uTuer - .12 * sin(vOrt.z * 1.7)) / .5, 2.)); diffuseColor.rgb *= mix(.55 + .3 * aM.b, 1.25, gang * (.6 + .4 * aM.a)); }
  aNeig = .05 * (aG.rg - .5) + .07 * (aM.rg - .5);
  #endif`,
  putz: /* glsl */`
  #ifdef ANSTRICH
  // Gestrichene Wand: Vom Putzbild bleiben Körnung und Flecken, die Farbe gibt der Anstrich (Bildmittel herausgeteilt).
  diffuseColor.rgb = vColor.rgb * mix(vec3(1.), diffuseColor.rgb / max(vColor.rgb, vec3(1e-3)) * vec3(3.7, 4.55, 6.7), .6) * (.72 + .45 * aWolke); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.1, 1., .78), .2 * aM.a);
  vec4 grob = texture2D(uRausch, aq * 3.7 + .1); diffuseColor.rgb *= (.86 + .28 * grob.b) * (1. - .4 * aLinie(aM.b, .011) * smoothstep(.45, .7, aG.a));
  #else
  #ifdef GLATTPUTZ
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .225, .172) * min(1., vColor.r / .686), .62);
  #endif
  // Alter Kalk: Lagen in verschiedenen Tönen, Flecken, Haarrisse, abgeplatzte Schollen mit dunklem Unterputz.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.12, 1., .82), .35);
  #ifdef GLATTPUTZ
  diffuseColor.rgb *= (.70 + .3 * aWolke);
  #else
  diffuseColor.rgb *= .6 + .75 * aWolke;
  #endif
  #endif
  diffuseColor.rgb *= mix(vec3(1.), vec3(.86, .78, .6), smoothstep(.55, .85, aG.a));
  #ifndef BRUCHPUTZ
  float bruch = .5 * aG.b + .3 * aM.a + .2 * aF.b, loch = smoothstep(.705, .72, bruch), saum = smoothstep(.67, .705, bruch) * (1. - loch);
  #ifdef DUNKELGRUND
  // Getönter Putz: Der Grund in den Ausbrüchen bleibt dunkler als die Fläche, der Rand leuchtet nicht (D1801).
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .15, .1) * (.5 + aF.a) * .6 * min(1., vColor.r / .686), loch); diffuseColor.rgb *= 1. + .12 * saum;
  #else
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .15, .1) * (.5 + aF.a), loch); diffuseColor.rgb *= 1. + .5 * saum;
  #endif
  float riss = aLinie(aM.b, .022) * smoothstep(.5, .75, aG.a); aRiss = max(riss, loch * .4); diffuseColor.rgb *= 1. - .55 * riss;
  aNeig = .30 * (aG.rg - .5) + .42 * (aM.rg - .5) + .2 * (aF.rg - .5) * (1. + 2. * loch) + 1.4 * saum * (aM.rg - .5);
  #ifdef GLATTPUTZ
  aNeig *= .4; diffuseColor.rgb *= mix(1., .42, smoothstep(.7, 2.6, vOrt.x)); // Die rechte Ecke ist seit Jahren nicht geweißt, die Schadstellen dort sind ebenso verrußt.
  #endif
  #else
  aNeig = .16 * (aG.rg - .5) + .2 * (aM.rg - .5);
  #endif`,
  erde: /* glsl */`
  float gang = exp(-pow((vOrt.x - uTuer - .15 * sin(vOrt.z * 1.9)) / .55, 2.));
  // Festgetreten und heller auf dem Weg, sonst dunkel und bucklig.
  diffuseColor.rgb *= (.26 + .5 * aWolke) * mix(.8, 1.35, gang * (.4 + .6 * aM.a)); aNeig = .26 * (aM.rg - .5) * (1. - .6 * gang) + .14 * (aF.rg - .5) * (1. - .7 * gang);`,
  stoff: /* glsl */`
  // Echte Gewebeproben: Helligkeit und Neigung der Fäden, dazu Verschossenes, Flecken und Knitter.
  vec4 web = texture2D(uGewebe, vFaser * uJeMeter); diffuseColor.rgb *= pow(clamp(1. + 2.6 * (web.r - .5), .15, 2.2), 1.5);
  // Eingewebt: 1 Kopfstreifen der alten Wolldecken, 2 Karo.
  vec2 k = abs(fract(vFaser / vec2(.17, .15)) - .5), s2 = smoothstep(vec2(.17), vec2(.13), k), s1 = smoothstep(vec2(.45), vec2(.47), k);
  float band = smoothstep(.10, .08, abs(abs(fract(vFaser.y / .62) - .5) - .16));
  if (uMuster > 3.5) { float l = abs(fract(vFaser.y / .46) - .5) * .46, w = fwidth(l), f = smoothstep(.011 + w, .009 - w, l) + smoothstep(.008 + w, .006 - w, abs(l - .036)); diffuseColor.rgb = mix(diffuseColor.rgb, uStreif, .6 * min(1., f)); } // 4: Geschirrtuch, drei schmale Streifen nebeneinander.
  else if (uMuster > 2.5) { float l = min(abs(abs(vFaser.x - .24) - .165), .4), f = smoothstep(.0085 + fwidth(l), .0075 - fwidth(l), l) + .8 * smoothstep(.0022 + fwidth(l), .0008, abs(l - .014)); diffuseColor.rgb = mix(diffuseColor.rgb, uStreif, .75 * min(1., f)); } // 3: schmaler Webstreifen mit Begleitfäden, längs an beiden Kanten.
  else if (uMuster > 1.5) diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .42 * s2.x) * (1. - .42 * s2.y), uStreif2, .55 * max(s1.x, s1.y));
  else if (uMuster > .5) diffuseColor.rgb = mix(diffuseColor.rgb, uStreif, .7 * band);
  float alt = smoothstep(.35, .8, .6 * aM.b + .4 * aG.a); vec3 fahl = vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * vec3(1.25, 1.12, .92);
  diffuseColor.rgb = mix(diffuseColor.rgb, fahl, .35 * alt); diffuseColor.rgb *= .86 + .26 * aG.b;
  vec4 kn = texture2D(uRausch, vFaser * vec2(1.5, 1.1) + .2), kf = texture2D(uRausch, vFaser * 4.1);
  float fleck = smoothstep(.8, .9, aG.a) * smoothstep(.3, .7, kn.a) * .4; diffuseColor.rgb *= 1. - fleck * vec3(.7, .85, 1.);
  aNeig = .13 * (kn.rg - .5) + .05 * (kf.rg - .5) + .3 * (web.gb - .5);`,
  lack: /* glsl */`
  // Alter Anstrich: verblichen, an Kanten und in Flecken bis auf den Grund ab, Kratzer in Griffhöhe.
  float ton = dot(diffuseColor.rgb, vec3(.3, .55, .15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(ton) * vec3(1.1, 1., .85), .3 * aStark) * (.62 + .7 * aWolke);
  vec4 pl = texture2D(uRausch, aq * 5.3 + .7); float ab = smoothstep(.77, .81, .62 * pl.b + .38 * aM.a + .22 * aKante) * step(.2, aStark);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05, .035, .025), vec3(.16, .07, .03), aF.a), ab * .85); aRost = ab;
  aNeig = .07 * (aM.rg - .5) + .05 * (pl.rg - .5);`,
  metall: /* glsl */`
  vec4 pl = texture2D(uRausch, aq * 4.3 + .3); aRost = aStark * smoothstep(.45, .85, .35 * pl.b + .45 * aM.a + .2 * aG.b + .15 * aFuss + .12 * aKante);
  diffuseColor.rgb = mix(diffuseColor.rgb * (.6 + .5 * aWolke), mix(vec3(.045, .026, .018), vec3(.13, .062, .032), aF.b), .75 * aRost);
  aNeig = .1 * (pl.rg - .5) * (1. + 2. * aRost);`,
  heu: /* glsl */`
  // Lagen von Halmen in drei Richtungen, je dünner Streifen aus dem gestreckten Rauschen.
  float lauf = vOrt.y * .8, halm = 0.; vec2 hn = vec2(0.);
  for (int i = 0; i < 3; i++) { float w = .5 + 1.15 * float(i); vec2 d = vec2(cos(w), sin(w)); vec2 q = vOrt.xz + lauf; vec4 t = texture2D(uRausch, vec2(dot(q, d) * .9, dot(q, vec2(-d.y, d.x)) * 9.)); float s = smoothstep(.5, .85, t.a + .2 * (aM.b - .5)); halm = max(halm, s * (.6 + .5 * t.b)); hn += (t.g - .5) * vec2(-d.y, d.x) * s; }
  diffuseColor.rgb *= mix(.34, 1.45, halm) * (.75 + .5 * aG.b); aNeig = .5 * hn + .12 * (aM.rg - .5);`,
  ziegel: /* glsl */`
  // Offene Poren, Schlieren vom Brand, Mörtelreste und Ruß von innen her.
  vec4 pl = texture2D(uRausch, aq * 6.1 + .2), kn = texture2D(uRausch, aq * 14. + .6);
  diffuseColor.rgb *= (.8 + .8 * pl.b + .5 * kn.a) * (.7 + .5 * aWolke); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .26, .21), .6 * smoothstep(.56, .72, .6 * pl.a + .4 * aM.b));
  diffuseColor.rgb *= 1. - .6 * smoothstep(.5, .75, .5 * aM.a + .5 * aF.b); aNeig = .3 * (pl.rg - .5) + .35 * (kn.rg - .5);`,
  oel: /* glsl */`
  // Alte Ölfarbe: nachgedunkelt, stumpf gerieben in Hüft- und Schuhhöhe, an Kanten ausgekreidet.
  vec4 strich = texture2D(uRausch, vec2(aLaengs * 3.1, vOrt.y * .5)); diffuseColor.rgb *= .62 + .5 * aWolke + .16 * strich.b;
  float kreide = smoothstep(.55, .8, .5 * aM.a + .5 * aG.b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.25, 1.3, 1.05), .3 * kreide);
  // Nadelstiche und Schrammen bis auf den hellen Putz.
  vec4 grob = texture2D(uRausch, aq.yx * 3.1 + .4); diffuseColor.rgb *= .84 + .32 * grob.b; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .108, .075), .7 * smoothstep(.80, .84, .55 * grob.a + .25 * aF.a + .2 * aM.b));
  aNeig = .05 * (aM.rg - .5) + .06 * (strich.rg - .5);`,
  glasur: /* glsl */`
  // Glasur mit feinen Haarrissen, in den Rissen sitzt der Tee- und Küchendunst.
  float haar = aLinie(texture2D(uRausch, aq * 2.3 + .17).b, .012) * smoothstep(.45, .7, aM.a); aRiss = .5 * haar;
  diffuseColor.rgb *= (.9 + .16 * aWolke) * (1. - .28 * haar); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.93, .8, .56), .55 * smoothstep(.4, .8, aG.a)); aNeig = .025 * (aM.rg - .5);
  // Zum Rand der Kachel hin sitzt Dreck in der Fase (vFaser: -1 bis 1 über die Kachel).
  float saum = max(abs(vFaser.x), abs(vFaser.y)) + .12 * (aF.b - .5) + .1 * (aM.a - .5); vec4 grob = texture2D(uRausch, aq * 2.9 + .6);
  diffuseColor.rgb *= (.93 + .14 * grob.b) * mix(vec3(1.), vec3(.72, .62, .5), .5 * smoothstep(.9, 1.05, saum));`,
  patina: /* glsl */`
  // Altes Metall: in Kehlen dunkel angelaufen, an Kanten und Griffstellen blank (vFaser.y: 0 Kehle, 1 Kante).
  vec4 pl = texture2D(uRausch, aq * 4.7 + .3), kr = texture2D(uRausch, vec2(aq.x * 23., aq.y * 8.)), pk = texture2D(uRausch, aq * 13. + .2);
  float blank = smoothstep(-.1, 1.25, clamp(vFaser.y, 0., 1.) + .8 * (pl.b - .5) + .6 * (kr.b - .5) + .5 * (pk.b - .5));
  diffuseColor.rgb *= mix(.38, 1.5, blank); float rost = smoothstep(.5, .85, .55 * pl.a + .45 * pk.a) * (1. - .8 * blank); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08, .045, .026), .55 * rost);
  aRost = .35 * rost + .2 * (1. - blank); aNeig = .06 * (pl.rg - .5) + .04 * (pk.rg - .5);`,
  keramik: /* glsl */`
  // Steinzeug: Glasur wolkig, Poren, am Rand und Fuß bis auf den Scherben abgestoßen.
  vec4 pl = texture2D(uRausch, aq * 6.3 + .1), pk = texture2D(uRausch, aq * 21. + .4); float rau = clamp(vFaser.y, 0., 1.);
  diffuseColor.rgb *= (.74 + .52 * pl.b) * (1. - .3 * smoothstep(.62, .75, pk.a)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.74, .6, .44), .45 * smoothstep(.35, .85, pl.a));
  float ab = smoothstep(.98, 1.08, .75 * rau + .55 * pk.b + .25 * pl.a); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .075, .042), .75 * ab); aRost = .5 * ab; aNeig = .02 * (pl.rg - .5);`,
  email: /* glsl */`
  // Email auf Blech: Am Rand und Boden springt es ab, darunter Rost mit braunem Hof.
  vec4 pl = texture2D(uRausch, aq * 5.1 + .6), pk = texture2D(uRausch, aq * 17. + .3), kr = texture2D(uRausch, aq * 41.); float rau = clamp(vFaser.y, 0., 1.);
  float ab = .62 * rau + .4 * pl.b + .3 * pk.b + .14 * kr.b; diffuseColor.rgb *= .8 + .4 * pl.a; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.7, .46, .24), .8 * smoothstep(.55, .84, ab + .1 * (aM.b - .5)));
  float loch = smoothstep(.86, .89, ab); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.035, .02, .014), vec3(.12, .052, .022), pk.a), loch); aRost = .85 * loch; aNeig = .02 * (pl.rg - .5) + .05 * loch * (kr.rg - .5);`,
  fliese: /* glsl */`
  // Matt getretener Zementboden: Auf dem Laufweg liegt der meiste Dreck, die Farben gehen dort zusammen.
  float gang = exp(-pow((vOrt.x - uTuer - .12 * sin(vOrt.z * 1.7)) / .48, 2.)); vec4 grob = texture2D(uRausch, aq.yx * 3.3 + .2); diffuseColor.rgb *= (.72 + .3 * aWolke) * (.72 + .56 * grob.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .058, .044) * (.6 + .8 * grob.a), clamp((.14 + .3 * gang) * (.3 + 1.1 * aF.a), 0., .6)); aNeig = .06 * (aM.rg - .5) + .05 * (aF.rg - .5);`,
  zink: /* glsl */`
  // Blech ohne Rost: matte Höfe, dunkle Ränder von nassen Tassen, blank gewischte Bahnen.
  vec4 wisch = texture2D(uRausch, vec2(vOrt.x * .9, vOrt.z * 13.)), pl = texture2D(uRausch, aq * 5.1), kr = texture2D(uRausch, vec2(vOrt.x * 1.7 + vOrt.z * 6., vOrt.z * 31.));
  diffuseColor.rgb *= .5 + .3 * aF.b + .3 * wisch.b + .25 * pl.b; diffuseColor.rgb *= 1. + .8 * smoothstep(.84, .9, kr.a);
  float fleck = smoothstep(.62, .74, .6 * pl.a + .4 * aM.b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .055, .033), .42 * fleck); aRost = .3 * fleck; aNeig = .03 * (pl.rg - .5) + .025 * (wisch.rg - .5);
  // Der Blechschirm wirft das Lampenlicht nach unten: warmer Fleck auf der Platte, fällt mit der vierten Potenz des Abstands. Die Flamme steht .3 unter der Rußstelle.
  if (uRuss[0].w > 0.) { vec3 zurLampe = uRuss[0].xyz - vec3(0., .3, 0.) - vOrt; float hoch = max(zurLampe.y, .01), fern = dot(zurLampe, zurLampe); totalEmissiveRadiance += (diffuseColor.rgb + .012) * vec3(1., .6, .27) * LAMPENHOF * smoothstep(.5, 1., normalize(vRicht).y) * pow(hoch * hoch / fern, 2.) * (.75 + .5 * wisch.b); }`,
  matt: /* glsl */`
  diffuseColor.rgb *= .6 + .75 * aWolke; aNeig = .06 * (aM.rg - .5);`,
  papier: /* glsl */`
  #ifdef FOTO
    float hell = dot(diffuseColor.rgb, vec3(.3, .55, .15)); diffuseColor.rgb = mix(vec3(.05, .032, .02), vec3(.72, .58, .4), smoothstep(.0, .62, hell)) * (.75 + .4 * aF.b);
  #endif
  diffuseColor.rgb *= .7 + .45 * aM.b; aNeig = .22 * (aM.rg - .5) + .12 * (aF.rg - .5);`,
};

/** Gibt einem Werkstoff sein Alter. Setzt auf vorhandene Umbauten auf; einmal je Material. */
export function altere(m: THREE.Material, art: Alterart, l: Raumlage, rausch: THREE.Texture, gewebe?: { karte: { value: THREE.Texture | null }; jeMeter: number; muster: number; /** Farbe von Streifen und Karo. */ streif?: number }) {
  if (m.userData.gealtert || !(m instanceof THREE.MeshStandardMaterial)) return;
  m.userData.gealtert = true;
  const vorher = m.onBeforeCompile, instanz = m.userData.instanz ? ' * instanceMatrix' : '', foto = !!m.userData.foto, bruch = !!(m.userData.bruch || m.userData.heil), streif = gewebe?.streif === undefined ? undefined : new THREE.Color(gewebe.streif), faser = ['holz', 'stoff', 'glasur', 'patina', 'keramik', 'email'].includes(art), russ = Array.from({ length: 3 }, (_, i) => l.russ[i] ?? new THREE.Vector4());
  const mitte = l.mitte ? ` vOrt -= vec3(${l.mitte[0].toFixed(3)}, 0., ${l.mitte[1].toFixed(3)});` : '';
  m.onBeforeCompile = function (s, r) {
    vorher.call(this, s, r);
    Object.assign(s.uniforms, { uRausch: { value: rausch }, uRuss: { value: russ }, uFensterort: { value: new THREE.Vector4(...l.fenster) }, uRaummass: { value: new THREE.Vector4(l.mass[0] / 2 - .06, l.mass[1] / 2 - .06, l.mass[2], l.stark) }, uTuer: { value: l.tuer }, ...(l.trocken ? { uStand: { value: Array.from({ length: 4 }, (_, i) => { const s = l.stand?.[i], [mx, mz] = l.mitte ?? [0, 0]; return s ? new THREE.Vector4(s[0] - mx, s[1] - mz, s[2] - mx, s[3] - mz) : new THREE.Vector4(99, 99, 99, 99); }) } } : {}) },
      art === 'stoff' && gewebe ? { uGewebe: gewebe.karte, uJeMeter: { value: gewebe.jeMeter }, uMuster: { value: gewebe.muster }, uStreif: { value: streif ?? new THREE.Color().setRGB(.36, .31, .22) }, uStreif2: { value: streif ?? new THREE.Color().setRGB(.42, .36, .25) } } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOrt, vRicht;${faser ? ' varying vec2 vFaser;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vOrt = (modelMatrix${instanz} * vec4(position, 1.)).xyz;${mitte} vRicht = mat3(modelMatrix${instanz}) * normal;${faser ? ' vFaser = uv;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${foto ? '\n#define FOTO' : ''}${bruch ? '\n#define BRUCHPUTZ' : ''}${m.userData.glatt ? '\n#define GLATTPUTZ' : ''}${m.userData.dunkelgrund ? '\n#define DUNKELGRUND' : ''}${m.userData.anstrich ? '\n#define ANSTRICH' : ''}${l.trocken ? '\n#define TROCKEN' : ''}\n#define LAMPENHOF ${(m.userData.lampenhof ?? 5).toFixed(1)}\n${KOPF}${faser ? '\nvarying vec2 vFaser;' : ''}${art === 'stoff' ? '\nuniform sampler2D uGewebe; uniform float uJeMeter, uMuster; uniform vec3 uStreif, uStreif2;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${LAGE}\n  {${ARTEN[art]}\n  }
  diffuseColor.rgb *= mix(vec3(1.), vec3(.34, .27, .2), aSchmutz * ${art === 'stoff' || art === 'papier' ? '.45' : '.85'}); diffuseColor.rgb *= (1. - .82 * clamp(aRuss, 0., 1.)) * aDunkel;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .225, .165) * (.7 + .5 * aF.b), aStaub * ${art === 'stoff' ? '.18' : art === 'erde' ? '0.' : '.42'});`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(mix(roughnessFactor * (.8 + .45 * aWolke), .97, max(max(aStaub * .9, aSchmutz * .7), aRost)), .12, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= (1. - .9 * aRost) * (1. - .5 * aSchmutz);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(normal - 2.4 * (viewMatrix * vec4(aHang(aNeig), 0.)).xyz);`);
  };
  // Als Eigenschaft am Werkstoff, damit `entsorgeRaum` die Kachel mit freigibt; beim nächsten Raum lädt sie neu.
  Object.assign(m, { rauschkachel: rausch });
  const schluessel = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${schluessel}-alter-${art}${foto ? '-foto' : ''}${bruch ? '-bruch' : ''}${m.userData.glatt ? '-glatt' : ''}${m.userData.dunkelgrund ? '-dunkelgrund' : ''}${m.userData.anstrich ? '-anstrich' : ''}${l.trocken ? '-trocken' : ''}${instanz ? '-instanz' : ''}${m.userData.lampenhof ? `-hof${m.userData.lampenhof}` : ''}`; m.needsUpdate = true;
}

/** Bretter der sechs Streifen aus `haus6/holz` (D1720): 0/1 grau verwittert, 2/3 braun mit offener Maserung, 4/5 abgeblätterter grüner Anstrich.
 * `gleich`: hebt die dunklen Aufnahmen auf die Helligkeit der bisherigen Dorfkarte und nimmt dem Braun den Rotstich, damit die Töne der Möbel stimmen. */
const STREIFEN = [{ m: 1.5, gleich: [4, 3.95, 4] }, { m: 1.5, gleich: [3.9, 3.85, 4] }, { m: 1.8, gleich: [2.5, 3.6, 5.2] }, { m: 1.8, gleich: [2.6, 3.7, 5.3] }, { m: 1.5, gleich: [1.55, 1.25, 1.35] }, { m: 1.5, gleich: [1.7, 1.35, 1.45] }] as const;
/** Legt ein Holzteil auf ein echtes Brett: quer genau ein Streifen, längs in Metern. Kommt nach `kasten`, dessen u quer und v längs in Metern läuft. */
export function brettlage(netz: THREE.Mesh, streifen: number, saat: number) {
  const uv = netz.geometry.attributes.uv; if (!uv || netz.userData.brett !== undefined) return;
  netz.userData.brett = streifen;
  let von = Infinity, bis = -Infinity; for (let i = 0; i < uv.count; i++) { von = Math.min(von, uv.getX(i)); bis = Math.max(bis, uv.getX(i)); }
  const { m, gleich } = STREIFEN[streifen]!, b = 1 / 6, innen = b * .92, weit = Math.max(1e-6, bis - von), mass = Math.min(innen / weit, 1 / (6 * .22)), frei = innen - mass * weit, ab = streifen * b + b * .04 + frei * ((saat * .618) % 1);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ab + (uv.getX(i) - von) * mass, uv.getY(i) / m + saat * .377);
  netz.userData.gleich = gleich;
}

/** Legt jedes Holzteil auf ein echtes Brett aus `haus6/holz`: Boden, Wände (`userData.schale`) und Möbel je Sorte. */
export function verlegeBretter(bau: { gruppe: THREE.Group; holz: THREE.Material }, saat: number, [bau1, bau2, moebel]: readonly [number, number, number]) {
  const wahl = mulberry(saat ^ 0x3b3b);
  for (const o of bau.gruppe.children) if (o instanceof THREE.Mesh && o.material === bau.holz) {
    const wand = o.userData.schale as 'boden' | 'wand' | undefined, sorte = wand === 'boden' ? bau1 : wand === 'wand' ? bau2 : moebel;
    brettlage(o, sorte + (wahl() < .5 ? 0 : 1), 1 + Math.floor(wahl() * 97));
    o.userData.ton = new THREE.Color(o.userData.ton ?? 0xffffff).multiply(new THREE.Color(...o.userData.gleich as [number, number, number]));
  }
}

/** Fadenlauf in Metern für Stoffteile: Die Kartenlage von Bahnen und Kästen läuft 0 bis 1, hier wird sie über die wahre Länge gestreckt. */
export function fadenlauf(g: THREE.BufferGeometry) {
  const p = g.attributes.position!, uv = g.attributes.uv; if (!uv || g.userData.faden) return;
  g.userData.faden = true;
  if (g.type === 'BoxGeometry' || g.type === 'RoundedBoxGeometry') { const n = g.attributes.normal!; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), c = Math.abs(n.getY(i)), d = Math.abs(n.getZ(i)); uv.setXY(i, c >= a && c >= d ? p.getX(i) : a > d ? p.getY(i) : p.getX(i), c >= a && c >= d ? p.getZ(i) : a > d ? p.getZ(i) : p.getY(i)); } return; }
  const n = g.index?.count ?? p.count, ix = (i: number) => g.index ? g.index.getX(i) : i, a = new THREE.Vector3(), c = a.clone(); let lu = 0, wu = 0, lv = 0, wv = 0;
  for (let i = 0; i + 2 < n; i += 3) for (const [j, k] of [[0, 1], [1, 2], [2, 0]] as const) {
    const q = ix(i + j), r = ix(i + k), du = Math.abs(uv.getX(q) - uv.getX(r)), dv = Math.abs(uv.getY(q) - uv.getY(r)), l = a.fromBufferAttribute(p, q).distanceTo(c.fromBufferAttribute(p, r));
    if (dv < 1e-5 && du > 1e-5) { lu += l; wu += du; } else if (du < 1e-5 && dv > 1e-5) { lv += l; wv += dv; }
  }
  const u = wu ? lu / wu : 1, v = wv ? lv / wv : 1; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

// ---------------------------------------------------------------- Scheibe und Papier

const SCHEIBEN = new Map<string, THREE.DataTexture>();
/** Blinde Scheibe: Ränder und Ecken zugesetzt, Läufer, eine freigewischte Stelle. Schwarz mit Deckung, liegt vor dem Blick ins Tal. */
export function schmutzscheibe(saat: number, stark: number): THREE.DataTexture { amStueck(scheibenschritte(saat, stark)); return SCHEIBEN.get(`${saat} ${stark}`)!.clone(); }
/** Rechnet die Deckung in Schritten vor, danach gibt `schmutzscheibe` sie sofort zurück. */
export function* scheibenschritte(saat: number, stark: number): Generator<void> {
  if (SCHEIBEN.has(`${saat} ${stark}`)) return;
  const n = 128, aus = new Uint8Array(n * n * 4), w = mulberry(saat), wx = .3 + .4 * w(), wy = .35 + .25 * w(), ph = w() * 90;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!i && j % 8 === 7) yield;
    const x = i / n, y = j / n, sx = Math.min(x % .5, .5 - x % .5) * 2, sy = Math.min(y % .5, .5 - y % .5) * 2, rand = Math.exp(-sx / .16) + Math.exp(-sy / .14) * (y % .5 < .25 ? 1.3 : .7);
    const wolke = .6 * wertrauschen(x * 4 + ph, y * 4, 5) + .4 * wertrauschen(x * 13 + ph, y * 13, 6), lauf = glatt(.6, .85, wertrauschen(x * 26 + ph, y * 1.6, 7));
    const wisch = glatt(.24, .1, Math.hypot((x - wx) * 1.2, (y - wy) * 1.5) + .06 * wertrauschen(x * 9, y * 9 + ph, 8));
    const d = Math.min(.94, stark * (.02 + .42 * rand + .3 * wolke * wolke + .16 * lauf) * (1 - .75 * wisch)), k = (j * n + i) * 4;
    aus.set([34, 27, 19, d * 255], k);
  }
  const t = new THREE.DataTexture(aus, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; SCHEIBEN.set(`${saat} ${stark}`, t);
}

/** Druckziffern aus geraden Strichen: oben, rechts oben, rechts unten, unten, links unten, links oben, Mitte. */
const ZIFFERN = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
/** `fetzen`: leeres, vergilbtes Blatt mit ausgerissenem Rand. `liste`: linierte Zeilen in Schreibschrift, unlesbar, kaum Flecken. */
export type Papierart = 'karte' | 'gelaende' | 'kalender' | 'zettel' | 'liste' | 'zeichnung' | 'fetzen';
/** Bedrucktes, gealtertes Papier als Bild. Geländekarte 720, Karte 352, sonst 224 Bildpunkte breit. Mit `spaeter` bleibt es leer, bis die übergebene Arbeit in Schritten durchgelaufen ist. */
export function papierbild(art: Papierart, saat: number, breit: number, hoch: number, spaeter?: (arbeit: Generator<void>) => void, n = art === 'gelaende' ? 720 : art === 'karte' ? 352 : 224): THREE.DataTexture {
  const m = Math.round(n * hoch / breit), w = mulberry(saat), ph = w() * 60, bild = new Float32Array(n * m * 3);
  const papier = art === 'gelaende' ? [224, 176, 108] : art === 'fetzen' ? [172, 134, 88] : art === 'karte' ? [198, 184, 146] : [205, 192, 160];
  const setze = (i: number, j: number, f: readonly number[], d: number) => { if (i < 0 || j < 0 || i >= n || j >= m) return; const k = (j * n + i) * 3; for (let c = 0; c < 3; c++) bild[k + c]! += (f[c]! - bild[k + c]!) * d; };
  const strich = (p: readonly (readonly [number, number])[], f: readonly number[], dick: number, d = .8) => { for (let s = 1; s < p.length; s++) { const [ax, ay] = p[s - 1]!, [bx, by] = p[s]!, l = Math.max(1, Math.ceil(Math.hypot((bx - ax) * n, (by - ay) * m))); for (let q = 0; q <= l; q++) { const x = (ax + (bx - ax) * q / l) * n, y = (ay + (by - ay) * q / l) * m; for (let a = -Math.ceil(dick); a <= Math.ceil(dick); a++) for (let c = -Math.ceil(dick); c <= Math.ceil(dick); c++) { const e = Math.hypot(a, c); if (e <= dick) setze(Math.round(x + a), Math.round(y + c), f, d * (1 - .5 * e / (dick + .01)) * (.75 + .25 * w())); } } } };
  const aus = new Uint8Array(n * m * 4), t = new THREE.DataTexture(aus, n, m); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  const arbeit = (function* () {
  for (let i = 0; i < n * m; i++) { if (i % (16 * n) === 0) yield; bild.set(papier, i * 3); }
  const tinte = [58, 48, 38], blei = [92, 84, 74];
  if (art === 'karte') {
    const h = (x: number, y: number) => .6 * wertrauschen(x * 3.1 + ph, y * 3.1, 21) + .28 * wertrauschen(x * 7 + ph, y * 7, 22) + .12 * wertrauschen(x * 15 + ph, y * 15, 23) - .35 * Math.exp(-(((x - .55 - .16 * Math.sin(y * 5 + ph)) / .2) ** 2));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      if (!i && j % 4 === 0) yield;
      const x = i / n, y = j / n, a = h(x, y), dx = h(x + 1 / n, y) - a, dy = h(x, y + 1 / n) - a, g = Math.max(1e-4, Math.hypot(dx, dy)), stufe = a * 26, r = Math.abs(stufe - Math.round(stufe)) / (26 * g), dick = Math.round(stufe) % 5 === 0;
      if (wertrauschen(x * 5 + ph, y * 5 + 9, 24) > .5 && a > .14) setze(i, j, [128, 142, 92], .45);
      setze(i, j, [70, 56, 38], Math.max(0, Math.min(.35, (dx - dy) * 14)));
      if (r < (dick ? .95 : .6)) setze(i, j, [122, 78, 46], dick ? .75 : .45);
      const fluss = Math.abs(x - .55 - .16 * Math.sin(y * 5 + ph)) - .008 - .006 * Math.sin(y * 13); if (fluss < 0) setze(i, j, [92, 128, 142], .85); else if (fluss < .003) setze(i, j, tinte, .5);
      if (i % 96 < 1 || j % 96 < 1) setze(i, j, tinte, .25);
      if (Math.min(i, n - 1 - i, j, m - 1 - j) < 14) setze(i, j, papier, 1); else if (Math.min(i, n - 1 - i, j, m - 1 - j) < 16) setze(i, j, tinte, .85);
    }
    for (let s = 0; s < 3; s++) { let x = w(), y = .06; const p: [number, number][] = [[x, y]]; while (y < .94) { x = Math.min(.95, Math.max(.05, x + (w() - .5) * .12)); y += .06; p.push([x, y]); } strich(p, tinte, .8, .7); }
    for (let s = 0; s < 46; s++) { const x = .5 + (w() - .5) * .5, y = .15 + w() * .7; strich([[x, y], [x + .008, y]], tinte, 1.3, .9); }
    for (let s = 0; s < 14; s++) { const x = .08 + w() * .75, y = .08 + w() * .84; for (let q = 0; q < 6; q++) strich([[x + q * .013, y], [x + q * .013 + .005, y + .012 * (w() - .5)]], tinte, .7, .8); }
  }
  if (art === 'gelaende') {
    // Gezeichnete Bergkarte: ein Grat von unten links zum Gipfel oben rechts, Nebenkämme, Hänge in Falllinie gestrichelt, Täler blankes Papier.
    // Von, bis, Höhe an beiden Enden, halbe Breite.
    const KAEMME = [[.12, .74, .63, .17, .3, 1, .2], [.63, .17, .8, .42, 1, .3, .15], [.36, .5, .13, .4, .5, .16, .1], [.48, .36, .6, .7, .62, .22, .13], [.24, .62, .4, .82, .42, .14, .09], [.72, .32, .95, .28, .45, .3, .1], [.08, .16, .2, .13, .3, .36, .08], [.7, .78, .88, .56, .22, .5, .1]] as const;
    const hoehe = (x: number, y: number) => {
      const p = x + .05 * (wertrauschen(x * 7 + ph, y * 7, 67) - .5) + .02 * (wertrauschen(x * 23, y * 23 + ph, 67) - .5), q = y + .05 * (wertrauschen(x * 7, y * 7 + ph, 68) - .5) + .02 * (wertrauschen(x * 23 + ph, y * 23, 68) - .5); let h = 0;
      for (const [ax, ay, bx, by, von, bis, breite] of KAEMME) {
        const t = Math.max(0, Math.min(1, ((p - ax) * (bx - ax) + (q - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))), u = p - ax - t * (bx - ax), v = q - ay - t * (by - ay), d2 = u * u + v * v;
        if (d2 < breite * breite) h = Math.max(h, (von + (bis - von) * t) * (1 - Math.sqrt(d2) / breite) ** 1.25);
      }
      return h && h * (.8 + .4 * Math.abs(2 * wertrauschen(x * 15 + ph, y * 15, 69) - 1));
    };
    const e = 1 / n, H = m / n, neigung = (x: number, y: number) => { const a = hoehe(x, y); return [a, (hoehe(x + 2 * e, y) - a) / 2, (hoehe(x, y + 2 * e / H) - a) / 2] as const; };
    // Die Neigung nimmt den übernächsten Bildpunkt, darum genügt eine Höhe je Punkt statt drei.
    const N = n + 2, raster = new Float64Array(N * (m + 2)); for (let j = 0; j < m + 2; j++) { if (j % 4 === 3) yield; for (let i = 0; i < N; i++) raster[j * N + i] = hoehe(i * e, j / m); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      if (!i && j % 4 === 0) yield;
      const x = i * e, y = j / m, k = j * N + i, a = raster[k]!, dx = (raster[k + 2]! - a) / 2, dy = (raster[k + 2 * N]! - a) / 2, schatten = Math.max(-1, Math.min(1, (dx * .5 - dy) * -130)), rau = .5 + wertrauschen(x * 40, y * 40, 65);
      if (a > .03) setze(i, j, schatten > 0 ? [96, 112, 74] : [158, 144, 84], Math.min(1, a * 5) * (schatten > 0 ? .3 + .4 * schatten : .42) * rau);
      setze(i, j, [126, 84, 44], .2 * wertrauschen(x * 90, y * 90, 66) ** 2);
    }
    // Schraffur in Falllinie, auf der Schattenseite dichter und dunkler.
    for (let s = 0; s < 5200; s++) {
      if (s % 40 === 0) yield;
      let x = .05 + .9 * w(), y = .05 + .9 * w(); const p: [number, number][] = [[x, y]], [a, gx, gy] = neigung(x, y); if (a < .05) continue;
      const dunkel = gx * .5 - gy < 0; if (!dunkel && w() < .35) continue;
      for (let k = 0; k < 5; k++) { const [, dx, dy] = neigung(x, y), l = Math.hypot(dx, dy); if (l < 5e-4) break; x -= dx / l * .0062; y -= dy / l * .0062 / H; p.push([x, y]); }
      strich(p, dunkel ? [52, 56, 36] : [104, 72, 38], .55, dunkel ? .5 : .46);
    }
    // Kammlinien und Knitter im Papier.
    for (const [ax, ay, bx, by] of KAEMME) strich(Array.from({ length: 26 }, (_, k): [number, number] => { const t = k / 25; return [ax + (bx - ax) * t + .018 * (wertrauschen(t * 9, ax * 40, 70) - .5), ay + (by - ay) * t + .018 * (wertrauschen(t * 9, by * 40, 71) - .5)]; }), [74, 52, 30], .7, .55);
    for (let s = 0; s < 26; s++) { let x = w(), y = w(), r = w() * 6.283; const p: [number, number][] = [[x, y]]; for (let k = 0; k < 14; k++) { r += (w() - .5) * .9; x += .012 * Math.cos(r); y += .012 * Math.sin(r); p.push([x, y]); } strich(p, [104, 66, 34], .5, .4); }
    for (const r of [.05, .058]) strich([[r, r / H], [1 - r, r / H], [1 - r, 1 - r / H], [r, 1 - r / H], [r, r / H]], [88, 60, 34], .6, .5);
    for (let s = 0; s < 26; s++) { const x = .1 + w() * .76, y = .1 + w() * .8; for (let q = 0; q < 5; q++) strich([[x + q * .009, y], [x + q * .009 + .004, y + .006 * (w() - .5)]], tinte, .6, .55); }
  }
  if (art === 'kalender') {
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { if (!c) yield; const x = .1 + c * .118, y = .5 + r * .078, rot = c === 6; if (r * 7 + c > 2 && r * 7 + c < 34) { const z = r * 7 + c - 2, f = rot ? [140, 48, 36] : tinte; for (const [k, zi] of [...String(z)].entries()) { const o = x + k * .032, e: [number, number][] = [[0, 0], [.02, 0], [.02, .017], [.02, .034], [0, .034], [0, .017], [0, 0]]; [...ZIFFERN[Number(zi)]!].forEach((an, q) => { const [a, c] = q < 6 ? [e[q]!, e[q + 1]!] : [e[5]!, e[2]!]; if (an === '1') strich([[o + a[0], y + a[1]], [o + c[0], y + c[1]]], f, 1.2, .95); }); } if (z < 12) strich([[x - .02, y + .035], [x + .055, y - .008]], [150, 44, 34], 1, .8); } }
    strich([[.08, .465], [.92, .465]], tinte, 1); for (let q = 0; q < 9; q++) strich([[.3 + q * .045, .415], [.32 + q * .045, .44 - .02 * w()]], [140, 48, 36], 1.8, .9);
    for (let j = 0; j < m * .38; j++) for (let i = 0; i < n; i++) { if (!i && j % 4 === 0) yield; const x = i / n, y = j / m / .38; if (x < .07 || x > .93 || y < .12) continue; const berg = .75 - .42 * wertrauschen(x * 3 + ph, 1, 31) - .12 * wertrauschen(x * 11, 1, 32), vorn = .92 - .2 * wertrauschen(x * 4 + ph, 5, 33); setze(i, j, y > vorn ? [92, 98, 66] : y > berg ? [120, 130, 132] : [176, 184, 178], .8); }
  }
  if (art === 'zettel') { let y = .09; while (y < .9) { yield; let x = .1; const ende = .55 + .35 * w(); while (x < ende) { const l = .03 + .07 * w(), p: [number, number][] = []; for (let q = 0; q <= 8; q++) p.push([x + l * q / 8, y + (w() - .5) * .022]); strich(p, blei, .9, .85); x += l + .022; } if (w() < .3) strich([[.09, y], [ende, y + .008]], tinte, 1, .8); y += .058 + (w() < .2 ? .04 : 0); } }
  // Je Zeile zwei bis drei Wörter aus verbundenen Bögen: Kleinbuchstaben als Wellen, dazwischen Ober- und Unterlängen, am Wortanfang höher. Maße in Blattbreiten.
  if (art === 'liste') for (let z = 0; z < 13; z++) {
    yield; const H = hoch / breit, y = (.15 + z * (H - .22) / 13) / H, schief = (w() - .5) * .01; let x = .09 + .02 * w();
    strich([[.07, y + .004], [.93, y + .004 + schief]], tinte, .8, .4);
    for (let wort = 0; wort < (w() < .55 ? 2 : 3) && x < .7; wort++) {
      const p: [number, number][] = [], zahl = 3 + Math.floor(w() * 4);
      for (let b = 0; b < zahl; b++) { const g = (b ? w() < .25 ? .085 : .042 : .092) * (.85 + .3 * w()), tief = b && w() < .14 ? .03 : 0; for (let q = 0; q < 6; q++) { const t = q / 6 * 2 * Math.PI, h = .5 - .5 * Math.cos(t); p.push([x + .036 * (b + q / 6) + .013 * Math.sin(t) + .3 * g * h, y + (schief * x) - (g * h - tief * Math.max(0, -Math.sin(t))) / H]); } }
      strich(p, [38, 27, 18], 1.5, 1); x += .036 * zahl + .055;
    }
  }
  if (art === 'zeichnung') {
    const z = (p: [number, number][], f: number[], d = 2) => { for (let k = 0; k < 2; k++) strich(p.map(([a, c]): [number, number] => [a + (w() - .5) * .012, c + (w() - .5) * .012]), f, d, .6); };
    z([[.3, .78], [.3, .5], [.62, .5], [.62, .78], [.3, .78]], [120, 60, 44]); z([[.26, .52], [.46, .3], [.66, .52]], [120, 60, 44]); z([[.42, .78], [.42, .62], [.5, .62], [.5, .78]], tinte);
    for (let k = 0; k < 11; k++) z([[.05 + k * .085, .86], [.09 + k * .085, .79 + .03 * w()]], [86, 112, 62], 1.8);
    for (let k = 0; k < 9; k++) z([[.82 + .05 * Math.cos(k * .7), .17 + .05 * Math.sin(k * .7)], [.82 + .11 * Math.cos(k * .7), .17 + .11 * Math.sin(k * .7)]], [196, 146, 52]); z(Array.from({ length: 9 }, (_, k): [number, number] => [.82 + .05 * Math.cos(k * .8), .17 + .05 * Math.sin(k * .8)]), [196, 146, 52]);
    for (const [x, g] of [[.76, .16], [.84, .12]]) { z([[x!, .8], [x!, .8 - g! * .6]], tinte); z([[x! - .03, .8 - g! * .45], [x! + .03, .8 - g! * .45]], tinte); z(Array.from({ length: 7 }, (_, k): [number, number] => [x! + .02 * Math.cos(k), .8 - g! * .78 + .022 * Math.sin(k)]), tinte); }
  }
  // Alter: Ränder braun, Wasserflecken mit dunklem Saum, Knicke hell und dunkel.
  const flecken = Array.from({ length: art === 'liste' ? 0 : art === 'gelaende' ? 1 : 3 }, () => [w(), w() * hoch / breit, .06 + .14 * w()] as const), kx = [1 / 3, 2 / 3], ky = [.5];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    if (!i && j % 4 === 3) yield;
    const x = i / n, y = j / n, k = (j * n + i) * 3, r = Math.min(x, 1 - x, y, m / n - y), v = wertrauschen(x * 6 + ph, y * 6, 41); let f = 1 - .4 * Math.exp(-r / (.02 + .05 * v)) - .16 * v;
    for (const [fx, fy, fr] of flecken) { const e = Math.hypot(x - fx, y - fy) / fr + .5 * (wertrauschen(x * 8, y * 8 + ph, 42) - .5); f *= 1 - .12 * glatt(1, .9, e) - .22 * Math.exp(-(((e - .97) / .05) ** 2)); }
    const knick = art === 'zeichnung' ? [.5] : kx; for (const a of knick) f *= 1 - .3 * Math.exp(-(((x - a) * n / 1.3) ** 2)) + .12 * Math.exp(-((((x - a) * n - 3) / 1.6) ** 2)); for (const a of ky) f *= 1 - .3 * Math.exp(-(((j / m - a) * m / 1.3) ** 2));
    let da = 255;
    if (art === 'gelaende' || art === 'fetzen') {
      // Ausgerissener Rand und ein Riss von unten rechts, als Loch im Bild; die Kante ist nachgedunkelt.
      const zackig = .012 + .022 * wertrauschen((x + y) * 9 + ph, (x - y) * 9, 43) + .012 * wertrauschen(x * 46, y * 46 + ph, 44), v1 = m / n - y, riss = art === 'gelaende' && v1 < .2 ? Math.abs(x - .93 + .05 * v1 / .2 + .012 * (wertrauschen(v1 * 50, 3, 45) - .5)) - .013 * (1 - v1 / .2) : 1, d = Math.min(r - zackig, riss);
      if (d < 0) da = 0; f *= 1 - .5 * Math.exp(-Math.max(0, d) / .006);
    }
    aus.set([bild[k]! * f, bild[k + 1]! * f * (.97 + .03 * f), bild[k + 2]! * f * (.88 + .12 * f), da], ((m - 1 - j) * n + i) * 4);
  }
  t.needsUpdate = true;
  })();
  if (spaeter) spaeter(arbeit); else amStueck(arbeit);
  return t;
}
