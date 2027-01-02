/**
 * BRACHLAND — Stammfuss: Verdeckung am Boden für das Holz der Blender-Szenen (D262)
 *
 * Ein Stamm, der überall gleich hell ist, steht nicht im Boden, er steckt darin. Im Render macht
 * das der Bounce: Unten fehlt Himmel, Streu und Gras schlucken Licht. Das Spiel hat dafür nur den
 * AO-Pass im Zwischenbild, und der reicht 8 m weit, nicht 30 cm.
 *
 * Hier bekommt jede Ecke eines Holznetzes `_fuss`: ihre Höhe über dem **sichtbaren Gelände**
 * (`hoeheAn`, dasselbe Feld, das den Boden zeichnet), 0 am Boden, 1 ab `FUSS_HOEHE`. Der Shader
 * dunkelt damit Fülllicht stark und Sonne schwach ab (`windmaterial.ts`, Option `fuss`).
 *
 * Erster Versuch war der tiefste Punkt je Stammkreis (`staemme.json`). Die Kreise sind auf
 * Brusthöhe geschnitten; an schrägen Stämmen fing der Kreis nur die Mitte, und der Stamm wurde ab
 * dort dunkel, mit einem hellen Streifen darunter (Stauwehr, 12.11.2026). Der Geländebezug kennt
 * dieses Problem nicht und gilt nebenbei für liegendes Holz und Wurzeln.
 *
 * Einmal beim Laden, CPU, linear in den Ecken.
 */
import * as THREE from 'three';
import { vorgabeAn } from '../spiel/schalter.js';

/** D1826, Vorgabe seit 01.01.2027 (Flo). `?wurzelfein=0` zeigt den Stand davor. */
export const WURZELFEIN_AN = vorgabeAn('wurzelfein');

/** Bis zu dieser Höhe über dem Gelände wirkt die Verdeckung, in Metern. */
export const FUSS_HOEHE = 1.2;

/**
 * `geo` liegt im Raum `matrix` (Netz → Gruppe der Szene), die Gruppe steht bei `ursprung` (Weltmeter).
 * Gibt die Zahl der Ecken zurück, die näher als `FUSS_HOEHE` am Gelände liegen.
 */
export function setzeStammfuss(
  geo: THREE.BufferGeometry, matrix: THREE.Matrix4,
  ursprung: { x: number; y: number; z: number },
  hoeheAn: (x: number, z: number) => number,
): number {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const fuss = new Float32Array(pos.count);
  const p = new THREE.Vector3();
  let nah = 0;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(matrix).add(ursprung as THREE.Vector3Like);
    const f = Math.min(1, Math.max(0, (p.y - hoeheAn(p.x, p.z)) / FUSS_HOEHE));
    fuss[i] = f;
    if (f < 1) nah++;
  }
  geo.setAttribute('_fuss', new THREE.Float32BufferAttribute(fuss, 1));
  return nah;
}

/** D1826. D364 liefert Richtung, Länge, Breite, Wulst und Drehwuchs schon aus dem
 * Seed. In der Nahstufe sind es zehn Ringe mit je acht Ecken (baumbau.py:wurzel).
 * single_root, Poly Haven, Querschnitte bei z = 1,65 / 1,50 / 1,35 / 1,21 /
 * 1,08 / 0,89 / 0,79 / 0,65 / 0,45 / 0,25 m. Höhen in m über der Scan-Null.
 * Der Scan enthält keinen lebenden Stamm. Dort hat der höhere Anlauf Vorrang. */
const RUECKEN = [.025, .036, .070, .090, .097, .048, .023, -.007, .017, -.059];
// Schnitt z = 1,08 m. Breite Schulter links, flacher Rücken, Steilkante rechts.
// Die untere Hälfte schließt im Erdreich an, sie ist im Scan verdeckt.
const SCHNITT = [[-18,0],[-4,.9],[0,1],[4,.8],[6,0],[4,-1],[0,-1],[-12,-1]];

function formeAnlauf(p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, start: number) {
  const spannweite = (i: number) => Math.hypot(p.getX(i+4)-p.getX(i), p.getZ(i+4)-p.getZ(i));
  const mass = Math.min(1, spannweite(start) / .24);
  for (let j = 0; j < RUECKEN.length; j++) {
    const i = start + j*8;
    const dx = p.getX(i+4)-p.getX(i), dz = p.getZ(i+4)-p.getZ(i);
    const x = p.getX(i+2), z = p.getZ(i+2);
    const oben = j < 5 ? Math.max(p.getY(i+2), mass * RUECKEN[j]) : mass * RUECKEN[j];
    // Breite am Hals bis zur Schulter des Wulstes. Weiter außen liegt die
    // steile Flanke auf der Schmalseite des ursprünglichen Ringes.
    const versatz = THREE.MathUtils.smoothstep(j, 0, 4);
    const sohle = Math.min(p.getY(i+6), -.065*mass, oben-.065*mass);
    for (let k = 0; k < 8; k++) {
      const [quer, h] = SCHNITT[k];
      const u = quer / (quer < 0 ? 36 : 12) * (1-versatz) + quer/24 * versatz;
      const y = h < 0 ? sohle : h === 0 ? Math.min(-.03*mass, (oben+sohle)/2) : oben - (1-h)*Math.abs(oben);
      p.setXYZ(i+k, x+dx*u, y, z+dz*u);
    }
  }
  // Die D364-Ringe drehen einzeln. Einen Knick am Hals über beide Nachbarn
  // ausrunden, ohne den Verlauf ab dem ersten freien Scanabschnitt zu verändern.
  const mitte = RUECKEN.slice(0,6).map((_,j) => new THREE.Vector3().fromBufferAttribute(p,start+8*j+2));
  for (let j=1; j<5; j++) {
    const versatz = mitte[j-1].clone().lerp(mitte[j+1],.5).sub(mitte[j]).multiplyScalar(.5);
    for (let i=start+8*j; i<start+8*(j+1); i++) {
      p.setXYZ(i,p.getX(i)+versatz.x,p.getY(i),p.getZ(i)+versatz.z);
    }
  }
}

/** D364, baumbau.py:baue_stamm. Die offene erste Ringkante gehört ganz in
 * den Wulst. Seine tatsächliche Haut ist durch Drehwuchs und Flare kein Kreis.
 * Vom Stammzentrum waagerecht bis zur Rinde gehen und deren Normale übernehmen. */
function stammhaut(g: THREE.BufferGeometry, stamm: Set<number>) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), ind = g.index!.array;
  const ecke = (i:number) => new THREE.Vector3().fromBufferAttribute(p,i);
  const flaechen: {a:number; b:number; c:number; dreieck:THREE.Triangle}[] = [];
  for (let j=0; j<ind.length; j+=3) {
    const a=ind[j], b=ind[j+1], c=ind[j+2];
    if (!stamm.has(a) || Math.min(p.getY(a),p.getY(b),p.getY(c)) > FUSS_HOEHE) continue;
    flaechen.push({a,b,c,dreieck:new THREE.Triangle(ecke(a),ecke(b),ecke(c))});
  }
  const strahl = new THREE.Ray(), ort = new THREE.Vector3(), anteil = new THREE.Vector3();
  return (i:number) => {
    strahl.origin.set(0,p.getY(i),0);
    strahl.direction.set(p.getX(i),0,p.getZ(i)).normalize();
    for (const {a,b,c,dreieck} of flaechen) {
      if (!strahl.intersectTriangle(dreieck.a,dreieck.b,dreieck.c,false,ort)) continue;
      dreieck.getBarycoord(ort,anteil);
      const normal = new THREE.Vector3().fromBufferAttribute(n,a).multiplyScalar(anteil.x)
        .addScaledVector(new THREE.Vector3().fromBufferAttribute(n,b),anteil.y)
        .addScaledVector(new THREE.Vector3().fromBufferAttribute(n,c),anteil.z).normalize();
      return { radius: ort.distanceTo(strahl.origin), normal };
    }
  };
}

/** Nur am bereits in Modellmeter transformierten Baum aufrufen. Zusammenhängende
 * Netzteile unterscheiden Stamm, Wurzeln und Kronenkarten auch nach der Reduktion.
 * Die Mittelstufe behält ihre vereinfachten Querschnitte und folgt derselben Sohle. */
export function passeBaumfussAn(g: THREE.BufferGeometry, an: boolean) {
  if (!an || !g.index) return 0;
  const p = g.getAttribute('position'), wind = g.getAttribute('aWind');
  const gewicht = new Float32Array(p.count);
  const eltern = Int32Array.from(gewicht, (_,i) => i);
  function teil(i: number) {
    while (eltern[i] !== i) {
      eltern[i] = eltern[eltern[i]];
      i = eltern[i];
    }
    return i;
  }
  const ind = g.index.array;
  for (let j = 0; j < ind.length; j += 3) {
    eltern[teil(ind[j+1])] = teil(ind[j]);
    eltern[teil(ind[j+2])] = teil(ind[j]);
  }
  const fuesse = new Map<number, number[]>();
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) fuesse.set(teil(i), []);
  for (let i = 0; i < p.count; i++) fuesse.get(teil(i))?.push(i);
  const neu: number[] = [];
  const stammEcken = new Set<number>();
  for (const ecken of fuesse.values()) {
    // Der Stamm reicht bis -0,45 m und weit über den Wurzelhals hinaus.
    const stamm = ecken.some(i => p.getY(i) > FUSS_HOEHE);
    if (ecken.length < 8 || stamm && !ecken.some(i => p.getY(i) < -.3)) continue;
    if (stamm) for (const i of ecken) stammEcken.add(i);
    const start = ecken[0];
    if (!stamm && ecken.length === 80 && ecken[79] === start+79
        && RUECKEN.every((_,j) => Math.abs(p.getY(start+8*j) - p.getY(start+8*j+4)) < 1e-5)) {
      formeAnlauf(p, start);
      neu.push(...ecken);
    }
    for (const i of ecken) {
      gewicht[i] = stamm ? 1 - THREE.MathUtils.smoothstep(p.getY(i), .22, FUSS_HOEHE) : 1;
      if (gewicht[i] === 1) wind?.setX(i, 0);
    }
  }
  if (neu.length) {
    const alt = g.getAttribute('normal');
    const haut = stammhaut(g,stammEcken);
    const radius = (i:number) => Math.hypot(p.getX(i),p.getZ(i));
    const anschluss = new Map<number, {normal:THREE.Vector3; frei:number}>();
    for (let j=0; j<neu.length; j+=80) {
      const start = neu[j];
      const breite = Math.hypot(p.getX(start+4)-p.getX(start),p.getZ(start+4)-p.getZ(start));
      for (let i=start; i<start+40; i++) {
        const wulst = haut(i);
        if (!wulst) continue;
        // D364 setzt die Achse bei 85 % an. Auch beide Schultern einbetten.
        if (i<start+8 && radius(i)>.85*wulst.radius) {
          const innen = .85*wulst.radius/radius(i);
          p.setXYZ(i,p.getX(i)*innen,p.getY(i),p.getZ(i)*innen);
        }
        // Am Durchtritt die gebackene Stammnormale, über die halbe
        // Halsbreite weich zur freien Flanke des Scans übergehen.
        const frei = THREE.MathUtils.smoothstep(radius(i)-wulst.radius,0,breite/2);
        if (frei<1) anschluss.set(i,{normal:wulst.normal,frei});
      }
    }
    // Die gebackenen Normalen von Stamm und Laub unverändert lassen.
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    const normal = g.getAttribute('normal');
    for (const i of neu) {
      const n = new THREE.Vector3().fromBufferAttribute(normal,i);
      const anlauf = anschluss.get(i);
      if (anlauf) n.lerp(anlauf.normal,1-anlauf.frei).normalize();
      alt.setXYZ(i,n.x,n.y,n.z);
    }
    g.setAttribute('normal', alt);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  g.setAttribute('aWurzel', new THREE.BufferAttribute(gewicht, 1));
  return neu.length / 80;
}
