/**
 * BRACHLAND — Nahfeld-Streuschicht
 *
 * Das Problem, das die erste Live-Sicht freigelegt hat: Im 10-m-Umkreis um den
 * Spieler stand **kein einziges Objekt**. Ohne etwas Bekanntes am Boden fehlt dem
 * Auge der Maßstab, und das Gelände wirkt als Fläche, egal wie fein es tesselliert ist.
 *
 * Diese Schicht ist bewusst **kein** Prop-System: Sie wird nicht gespeichert, nicht
 * gechunkt und nicht auf Entfernung sortiert. Sie existiert nur im Nahbereich, wird
 * beim Gehen nachgezogen und ist über die Weltposition deterministisch — derselbe
 * Fleck trägt bei jedem Besuch dieselben Steine und Äste.
 *
 * D366: Die Grasbüschel dieser Schicht (sechs breite, gebogene Halme, 18–48 cm hoch, bis 17 cm breit, auch auf
 * Wegen und am Hof-Vorfeld) sind entfernt — sie lasen als grosse, flache, hellgrüne Blattkarten (Flo, 21.11.2026:
 * „mach mal die grashalme bitte weg“). Gras tragen jetzt nur der Grasteppich (`grasteppich.ts`, feine Einzelhalme).
 */
import * as THREE from 'three';
import { gesperrt } from './bauwerke.js';
import { PALETTE } from './palette.js';
import { BOESCHUNG_AN, GELAENDEBILD_AN } from './echt.js';
import { boeschungsmaske } from './boeschung.js';
import type { Biom } from './osm.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';

/** Radius, in dem gestreut wird. Darüber übernehmen die echten Props. */
export const STREU_RADIUS = 22;
/** Steine und Äste je Quadratmeter auf voller Dichte — sie liegen nicht flächendeckend. */
export const KLEIN_JE_QM = 0.22;
export const KLEIN_MAX = 900;
/** Ab dieser Bewegung wird nachgezogen. Bei 7 m/s knapp einmal je Sekunde. */
export const STREU_NACHZIEHEN = 6;

/** Kleinzeug je Biom: viel auf Fels und in Ruinen, wenig auf der Wiese. */
const KLEIN_DICHTE: Record<Biom, number> = {
  fels: 1.0, ruine: 0.9, wald: 0.7, gebuesch: 0.5, industrie: 0.5,
  acker: 0.25, wiese: 0.22, siedlung: 0.3, unbekannt: 0.3, wasser: 0, moor: 0.35,
};

/** Deterministisches Rauschen — gleicher Punkt, gleiches Ergebnis. */
function hash(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Kleinzeug: Steine, Äste, Wurzelstücke — 5 Formen in einer Geometrie ist zu teuer,
 * also eine gemischte Form, die je nach Drehung und Stauchung mal Stein, mal Ast wirkt.
 *
 * Ein flacher, kantiger Körper. Stark gestaucht liest er sich als Stein, lang gezogen
 * als Ast. Die Instanz entscheidet über die Skalierung, nicht die Geometrie.
 */
export function baueKleinzeugGeometrie(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const stein = new THREE.Color(PALETTE.streu.stein);
  const punkt = g.getAttribute('position');
  const n = punkt.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let ton = 1;
    if (GELAENDEBILD_AN) {
      // Eine schräge Bruchfläche und eine angeschlagene Flanke aus demselben
      // Grundkörper. Alle Instanzen behalten dieselben 20 Dreiecke.
      const x = punkt.getX(i), y = punkt.getY(i), z = punkt.getZ(i);
      const flanke = 1.0 + .23 * y + .17 * z;
      const bruch = Math.min(y, .27 + .23 * x - .16 * z);
      punkt.setXYZ(i, x * flanke + .17 * y, bruch, z * (1 - .27 * x));
      ton = .76 + .31 * (bruch + .5);
    }
    col[i * 3] = stein.r * ton;
    col[i * 3 + 1] = stein.g * ton;
    col[i * 3 + 2] = stein.b * ton;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  if (GELAENDEBILD_AN) {
    // Abgeriebene Flanken behalten ihre Bruchrichtung, empfangen aber Licht
    // an den Kanten. Die ungeteilten großen Dreiecke lasen als schwarze Platten.
    const normale = g.getAttribute('normal');
    const flanke = new THREE.Vector3(), rundung = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      flanke.fromBufferAttribute(normale, i);
      rundung.fromBufferAttribute(punkt, i).normalize();
      flanke.lerp(rundung, .65).normalize();
      normale.setXYZ(i, flanke.x, flanke.y, flanke.z);
    }
  }
  return g;
}

const hilfe = new THREE.Object3D();
/** D292: Ton je Instanz als Faktor auf die Steinfarbe der Geometrie (three multipliziert Instanz- und Eckfarbe). */
/** Eine gegabelte, geknickte Holzachse und vier gewölbte Buchenblätter auf
 * 50 × 20 cm Waldboden. Dreidimensionale Nahstreu über der gebackenen Laubdecke. */
export function baueWaldzweig(): THREE.BufferGeometry {
  const pos: number[] = [], farbe: number[] = [];
  const dreieck = (a: THREE.Vector3,b: THREE.Vector3,c: THREE.Vector3,ton: THREE.Color) => {
    for (const p of [a,b,c]) { pos.push(p.x,p.y,p.z); farbe.push(ton.r,ton.g,ton.b); }
  };
  const punkte = [[-.25,.020,-.07],[-.10,.026,-.025],[.04,.034,.01],[.22,.013,.043],
    [.09,.047,.095],[.15,.023,.14],[-.065,.044,-.08]].map(p=>new THREE.Vector3(...p));
  const holz = new THREE.Color('#655745');
  for (const [von,bis,dick,duenn] of [[0,1,.015,.013],[1,2,.013,.010],[2,3,.010,.004],
    [2,4,.008,.006],[4,5,.006,.003],[1,6,.007,.003]]) {
    const a=punkte[von], b=punkte[bis], n=b.clone().sub(a).normalize();
    const u=n.clone().cross(new THREE.Vector3(0,1,0)).normalize(), v=n.clone().cross(u);
    const rand = (p: THREE.Vector3,r: number,i: number) => p.clone()
      .addScaledVector(u,r*Math.cos(i*Math.PI/2)).addScaledVector(v,r*Math.sin(i*Math.PI/2));
    for (let i=0;i<4;i++) {
      const l=rand(a,dick,i), r=rand(a,dick,i+1), o=rand(b,duenn,i), t=rand(b,duenn,i+1);
      dreieck(l,r,o,holz); dreieck(r,t,o,holz);
    }
  }
  for (const [x,z,laenge,az,ton] of [[-.20,.045,.089,.46,0x966d42],[-.08,.12,.071,-.8,0x72583d],
    [.12,-.07,.099,.93,0xa27e49],[.01,-.038,.077,-.47,0x77633d]]) {
    const c=new THREE.Color(ton);
    const ort=(u: number,v: number,y: number) => new THREE.Vector3(
      x+laenge*(u*Math.cos(az)-v*Math.sin(az)),y,z+laenge*(u*Math.sin(az)+v*Math.cos(az)));
    const a=ort(-.5,0,.006), b=ort(.47,0,.014), r=ort(.01,.27,.021), l=ort(-.03,-.21,.016), m=ort(.04,0,.005);
    dreieck(a,r,m,c);dreieck(m,r,b,c);c.multiplyScalar(.84);dreieck(a,m,l,c);dreieck(m,b,l,c);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(farbe,3));
  geo.computeVertexNormals();
  return geo;
}

const AST_FAKTOR = (() => {
  const a = new THREE.Color(PALETTE.streu.ast), s = new THREE.Color(PALETTE.streu.stein);
  return new THREE.Color(a.r / s.r, a.g / s.g, a.b / s.b);
})();
const kleinTon = new THREE.Color();

/** Steine, Äste, Wurzelstücke — flach und klein, ohne Wind. */
export function streueKleinzeug(
  feld: HoehenFeld, mx: number, mz: number, mesh: THREE.InstancedMesh, faktor = 1, waldholz?: THREE.InstancedMesh,
): number {
  let zweige = 0;
  const steine = streue(feld, mx, mz, mesh, KLEIN_DICHTE, KLEIN_JE_QM * faktor, KLEIN_MAX, 991, (h1, h2, h3) => {
    // Unter 0,45 wird der Körper zum Ast gestreckt, darüber zum flachen Stein gestaucht.
    const schutt = BOESCHUNG_AN
      ? boeschungsmaske(feld, hilfe.position.x, hilfe.position.z, hilfe.position.y)[1] : 0;
    const ast = h1 < 0.45 * (1 - .78 * schutt);
    const r = (h2 * 7.31) % 1;
    const gr = GELAENDEBILD_AN && !ast ? .085 + h3 * h3 * .28 : .10 + h3 * .22;
    hilfe.rotation.set(ast ? Math.PI * .5 : GELAENDEBILD_AN ? (h1 - .72) * .75 : h1 * .3,
      h2 * Math.PI * 2, GELAENDEBILD_AN && !ast ? (h3 - .5) * .65 : h3 * .4);
    if (ast && waldholz && zweige < waldholz.instanceMatrix.count && feld.biom(hilfe.position.x,hilfe.position.z)==='wald') {
      const {x,z} = hilfe.position, ax = Math.cos(h2*2*Math.PI), az = -Math.sin(h2*2*Math.PI);
      const neigung=(feld.hoehe(x+.25*ax,z+.25*az)-feld.hoehe(x-.25*ax,z-.25*az))/.5;
      const quer=(feld.hoehe(x-.25*az,z+.25*ax)-feld.hoehe(x+.25*az,z-.25*ax))/.5;
      hilfe.rotation.set(-Math.atan(quer),h2*2*Math.PI,Math.atan(neigung),'YXZ');
      hilfe.scale.set(.74+h3*.49,.88+r*.24,.80+r*.37);
      hilfe.updateMatrix();
      waldholz.setMatrixAt(zweige++,hilfe.matrix);
      return false;
    }
    if (ast) hilfe.scale.set(gr * 0.28, gr * 2.6, gr * 0.28);
    else if (GELAENDEBILD_AN)
      hilfe.scale.set(gr * (1.14 + .48 * r), gr * (.57 + .57 * h1), gr * (.83 + .54 * (1 - r)));
    else hilfe.scale.set(gr * 1.4, gr * 0.55, gr * 1.2);
    /**
     * D292: Äste in Holzfarbe, Steine mit Helligkeitsstreuung, beide zu gut einem Drittel im Boden. Vorher lagen
     * graue, scharfkantige Körper obenauf und lasen im Bild als weisse Glasscherben (Ledger A-19).
     */
    if (ast) kleinTon.copy(AST_FAKTOR).multiplyScalar(0.72 + r * 0.3);
    else if (GELAENDEBILD_AN) {
      // Die Eckfarben enthalten bereits die gedämpfte Gesteinsalbedo.
      // Der zweite Faktor bildet Streuung zwischen Kieseln und ihren Erdresten ab.
      const hell = .56 + r * .37;
      const warm = (h1 - .72) * .32;
      kleinTon.setRGB(hell * (1.06 + warm), hell, hell * (.95 - warm));
    }
    else { const hell = 0.16 + r * 0.1; kleinTon.setRGB(hell * 1.04, hell, hell * 0.9); }
    if (!ast && feld.feldwegrelief?.umfasst(hilfe.position.x, hilfe.position.z, 1)) {
      const {x,z} = hilfe.position;
      const halb = gr * .44, yaw = h2 * Math.PI * 2;
      const dx = Math.cos(yaw) * halb, dz = -Math.sin(yaw) * halb;
      const laengs = (hoeheAufFlaeche(feld,x+dx,z+dz) - hoeheAufFlaeche(feld,x-dx,z-dz)) / (2*halb);
      const quer = (hoeheAufFlaeche(feld,x-dz,z+dx) - hoeheAufFlaeche(feld,x+dz,z-dx)) / (2*halb);
      hilfe.rotation.set(-Math.atan(quer),yaw,Math.atan(laengs),'YXZ');
      hilfe.position.y = hoeheAufFlaeche(feld,x,z) + hilfe.scale.y * (.015 + .075 * r);
    } else if (GELAENDEBILD_AN && !ast) hilfe.position.y -= hilfe.scale.y * (.20 + .19 * r);
    else hilfe.position.y -= (ast ? gr * 0.28 : gr * 0.55) * 0.5 * 0.4;
    return kleinTon;
  });
  if (waldholz) {
    waldholz.count = zweige;
    waldholz.instanceMatrix.needsUpdate = true;
    waldholz.computeBoundingSphere();
  }
  return steine;
}

function streue(
  feld: HoehenFeld, mx: number, mz: number, mesh: THREE.InstancedMesh,
  dichte: Record<Biom, number>, jeQm: number, max: number, salz: number,
  form: (h1: number, h2: number, h3: number) => THREE.Color | false | void,
): number {
  const ZELLE = 2;
  const jeZelle = jeQm * ZELLE * ZELLE;
  const r = STREU_RADIUS;
  let n = 0;

  const x0 = Math.floor((mx - r) / ZELLE), x1 = Math.ceil((mx + r) / ZELLE);
  const z0 = Math.floor((mz - r) / ZELLE), z1 = Math.ceil((mz + r) / ZELLE);

  for (let iz = z0; iz <= z1 && n < max; iz++) {
    for (let ix = x0; ix <= x1 && n < max; ix++) {
      const zx = ix * ZELLE, zz = iz * ZELLE;
      const faktor = dichte[feld.biom(zx, zz)] ?? 0;
      if (faktor === 0) continue;

      // Nachkommaanteil als Wahrscheinlichkeit, sonst verschwinden dünne Biome ganz.
      const erwartet = jeZelle * faktor;
      const anzahl = Math.floor(erwartet) + (hash(ix, iz, salz + 7) < erwartet % 1 ? 1 : 0);

      for (let k = 0; k < anzahl && n < max; k++) {
        const b = salz + k * 8;
        const x = zx + hash(ix, iz, b + 1) * ZELLE;
        const z = zz + hash(ix, iz, b + 2) * ZELLE;
        const d = Math.hypot(x - mx, z - mz);
        if (d > r) continue;
        if (gesperrt(x, z, 'streu')) continue;   // Hof eines Bauwerks (ADR-0006)
        // Am Rand ausdünnen, damit die Schicht nicht als Kreis endet.
        if (d > r * 0.75 && hash(ix, iz, b + 3) < (d - r * 0.75) / (r * 0.25)) continue;

        hilfe.position.set(x, feld.hoehe(x, z), z);
        const ton = form(hash(ix, iz, b + 4), hash(ix, iz, b + 5), hash(ix, iz, b + 6));
        if (ton === false) continue;
        hilfe.updateMatrix();
        if (ton) mesh.setColorAt(n, ton);
        mesh.setMatrixAt(n++, hilfe.matrix);
      }
    }
  }
  return n;
}
