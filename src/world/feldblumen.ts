/**
 * BRACHLAND — Feldblumen (D1085)
 *
 * Die sechs Blumen-Props waren Kegel auf Stäben mit flacher Schattierung, hinter 35 m nur noch ein Kegel. Hier wächst je
 * Variante eine wirkliche Wiesenpflanze, die in Tirol bis in den Oktober blüht, in ihrem natürlichen Maß: Köpfe von
 * 2 bis 4 cm, Stängel unter 3 mm. Auf einem Hektar Wiese stehen 22 davon, im Nahkreis also rund ein Dutzend; deshalb darf die
 * einzelne Pflanze bis 4.200 Dreiecke haben.
 *
 * Ursprung am Fuß, Einheit Meter, Farbe linear je Ecke, `aWind` nach Höhe.
 */
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import { mulberry, VARIANTEN } from './props.js';
import { mitDurchlicht } from './ortlicht.js';
import { baueWindMaterial, windAusHoehe } from './windmaterial.js';

type V = THREE.Vector3;
type Farbe = readonly [number, number, number];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const OBEN = v(0, 1, 0);

class Netz {
  readonly ort: number[] = []; readonly normale: number[] = []; readonly farbe: number[] = [];
  dreieck(a: V, b: V, c: V, n: V, fa: Farbe, fb = fa, fc = fa): void {
    for (const [p, f] of [[a, fa], [b, fb], [c, fc]] as const) {
      this.ort.push(p.x, p.y, p.z); this.normale.push(n.x, n.y, n.z); this.farbe.push(...f);
    }
  }
  viereck(a: V, b: V, c: V, d: V, n: V, unten: Farbe, oben: Farbe): void {
    this.dreieck(a, b, c, n, unten, unten, oben); this.dreieck(a, c, d, n, unten, oben, oben);
  }
}

const mal = (f: Farbe, s: number): Farbe => [f[0] * s, f[1] * s, f[2] * s];
const LAUB: Farbe = [.125, .205, .050], LAUB_DUNKEL: Farbe = [.068, .120, .030], STIEL: Farbe = [.120, .165, .052];

/** Dreikantiger Stängel entlang einer Kurve; am Kopf etwas dünner. */
function stiel(n: Netz, kurve: (t: number) => V, dicke: number, stuecke: number): void {
  for (let i = 0; i < stuecke; i++) {
    const a = kurve(i / stuecke), b = kurve((i + 1) / stuecke), r = dicke * (1 - .4 * i / stuecke);
    for (let k = 0; k < 3; k++) {
      const w0 = k * 2.0944, w1 = w0 + 2.0944, q = v(Math.cos(w0), 0, Math.sin(w0)), p = v(Math.cos(w1), 0, Math.sin(w1));
      const ab = q.clone().add(p).normalize().addScaledVector(OBEN, .7).normalize();
      n.viereck(a.clone().addScaledVector(q, r), a.clone().addScaledVector(p, r), b.clone().addScaledVector(p, r * .9),
        b.clone().addScaledVector(q, r * .9), ab, mal(STIEL, .55 + .45 * i / stuecke), STIEL);
    }
  }
}

/** Gebogenes Blatt mit Mittelrippe: `umriss` gibt die halbe Breite je Länge, die Hälften sind leicht gefaltet. */
function blatt(n: Netz, fuss: V, richtung: number, laenge: number, breite: number, steil: number, umriss: (t: number) => number, stuecke: number, ton = 1): void {
  const vor = v(Math.cos(richtung), 0, Math.sin(richtung)), quer = v(-vor.z, 0, vor.x);
  const mitte = (t: number) => fuss.clone().addScaledVector(vor, laenge * t * (1 - .12 * t)).addScaledVector(OBEN, laenge * (steil * t - (.35 + .5 * steil) * t * t));
  const rand = (t: number, s: number) => mitte(t).addScaledVector(quer, s * breite * umriss(t)).addScaledVector(OBEN, breite * .28 * umriss(t));
  for (let i = 0; i < stuecke; i++) for (const s of [-1, 1]) {
    const a = i / stuecke, b = (i + 1) / stuecke;
    const nn = OBEN.clone().addScaledVector(quer, -s * .32).addScaledVector(vor, -.25 * steil).normalize();
    const f0 = mal(LAUB_DUNKEL, ton * (1 + .5 * a)), f1 = mal(LAUB, ton * (.75 + .35 * b));
    n.dreieck(mitte(a), rand(a, s), rand(b, s), nn, f0, f1, f1); n.dreieck(mitte(a), rand(b, s), mitte(b), nn, f0, f1, f0);
  }
}
const lanzett = (t: number) => Math.sin(Math.PI * Math.min(1, .08 + .92 * t) ** .75) * .5;
/** Buchten im Blattrand, wie beim Löwenzahn und der Witwenblume. */
const gelappt = (t: number) => lanzett(t) * (.55 + .45 * Math.abs(Math.cos(t * 11)));

/** Ein Kopf hat eine Achse und zwei Querachsen; `p` setzt Winkel, Abstand und Höhe in Metern. */
class Kopf {
  readonly u: V; readonly w: V;
  constructor(readonly mitte: V, readonly achse: V) {
    this.u = v(1, 0, .01).cross(achse).normalize(); this.w = achse.clone().cross(this.u);
  }
  p(winkel: number, abstand: number, hoch: number): V {
    return this.mitte.clone().addScaledVector(this.u, Math.cos(winkel) * abstand).addScaledVector(this.w, Math.sin(winkel) * abstand).addScaledVector(this.achse, hoch);
  }
  aussen(winkel: number, neigung: number): V {
    return this.achse.clone().multiplyScalar(1 - neigung).addScaledVector(this.u, Math.cos(winkel) * neigung).addScaledVector(this.w, Math.sin(winkel) * neigung).normalize();
  }
}

/** Hüllkelch oder Fruchtknoten unter der Blüte, bauchig. */
function kelch(n: Netz, k: Kopf, radius: number, hoehe: number, seiten: number, unten: Farbe, oben: Farbe): void {
  for (let i = 0; i < seiten; i++) {
    const a = i * 2 * Math.PI / seiten, b = (i + 1) * 2 * Math.PI / seiten, nn = k.aussen((a + b) / 2, .75);
    const bauch = [k.p(a, radius, -hoehe * .55), k.p(b, radius, -hoehe * .55)], hals = [k.p(a, radius * .78, 0), k.p(b, radius * .78, 0)];
    n.dreieck(k.p(0, 0, -hoehe), bauch[1], bauch[0], nn, unten);
    n.viereck(bauch[0], bauch[1], hals[1], hals[0], nn, unten, oben);
  }
}

/** Zunge oder Kronblatt: schmal am Grund, breit vor der Spitze, mit Kerbe oder Zahn. */
function zunge(n: Netz, k: Kopf, winkel: number, innen: number, aussen: number, breite: number, grund: number, spitze: number, kerbe: number, f0: Farbe, f1: Farbe): void {
  const halb = breite / 2 / aussen, nn = k.aussen(winkel, .22);
  const a = k.p(winkel - .3 * halb, innen, grund), b = k.p(winkel + .3 * halb, innen, grund), h = innen + (aussen - innen) * .72, hh = grund + (spitze - grund) * .75;
  const l = k.p(winkel - halb * 1.1, h, hh), r = k.p(winkel + halb * 1.1, h, hh);
  const lo = k.p(winkel - halb * .6, aussen, spitze), ro = k.p(winkel + halb * .6, aussen, spitze), m = k.p(winkel, aussen - kerbe, spitze);
  n.viereck(a, b, r, l, nn, f0, f1); n.dreieck(l, m, lo, nn, f1); n.dreieck(l, r, m, nn, f1); n.dreieck(m, r, ro, nn, f1);
}

type Bluete = (n: Netz, k: Kopf, w: () => number, fein: boolean) => void;

const GELB: Farbe = [.72, .40, .020], GELB_TIEF: Farbe = [.50, .22, .010];
/** Herbst-Löwenzahn: zwei Kränze gezähnter Zungen, 2,6 cm. */
const loewenzahn: Bluete = (n, k, w, fein) => {
  kelch(n, k, .0042, .011, fein ? 7 : 4, LAUB_DUNKEL, LAUB);
  for (const [zahl, weit, hoch] of fein ? [[17, .0132, .0015], [13, .0098, .0040], [8, .0058, .0055]] as const : [[9, .0132, .002]] as const) for (let i = 0; i < zahl; i++)
    zunge(n, k, (i + .3 * w()) * 2 * Math.PI / zahl, .0008, weit * (.92 + .14 * w()), fein ? .0032 : .008, .001, hoch + .001 * w(), .0006, GELB_TIEF, mal(GELB, .85 + .25 * w()));
};
/** Scharfer Hahnenfuß: fünf glänzende Kronblätter als flache Schale, 2,3 cm, grünlicher Kern. */
const hahnenfuss: Bluete = (n, k, w, fein) => {
  for (let i = 0; i < 5; i++) zunge(n, k, i * 1.2566 + .1 * w(), .0012, .0116, .0125, 0, .0058, -.0008, GELB_TIEF, mal([.78, .50, .015], .9 + .15 * w()));
  if (!fein) return;
  kelch(n, k, .0022, .003, 5, LAUB_DUNKEL, LAUB);
  for (let i = 0; i < 14; i++) { const a = i * 2.39996, q = .0036 * Math.sqrt((i + .5) / 14); zunge(n, k, a, q * .4, q + .0012, .0010, .001, .0050 - q * .3, 0, [.16, .20, .02], [.62, .42, .03]); }
};
/** Rotklee: eiförmiger Kopf aus schmalen Einzelblüten, 2,5 cm, am Grund heller. */
const rotklee: Bluete = (n, k, w, fein) => {
  const zahl = fein ? 70 : 16;
  for (let i = 0; i < zahl; i++) {
    const t = (i + .5) / zahl, a = i * 2.39996, polar = Math.acos(1 - 1.75 * t), q = Math.sin(polar), hoch = Math.cos(polar);
    const kern = k.p(a, .0035 * q, .006 + .004 * hoch), aussen = k.aussen(a, Math.min(1, polar / 1.75)), lang = .0078 + .0016 * w(), quer = aussen.clone().cross(k.achse).normalize().multiplyScalar(fein ? .00085 : .0026);
    if (quer.lengthSq() < 1e-9) quer.copy(k.u).multiplyScalar(.001);
    const spitze = kern.clone().addScaledVector(aussen, lang).addScaledVector(k.achse, .0022), f = mal([.42, .085, .20], .8 + .35 * w());
    const bauch = kern.clone().addScaledVector(aussen, lang * .7);
    n.viereck(kern.clone().sub(quer), kern.clone().add(quer), bauch.clone().addScaledVector(quer, 1.25), bauch.clone().addScaledVector(quer, -1.25), aussen, [.50, .30, .33], f);
    n.dreieck(bauch.clone().addScaledVector(quer, -1.25), bauch.clone().addScaledVector(quer, 1.25), spitze, aussen, f);
  }
  for (let i = 0; i < 3; i++) blatt(n, k.p(0, 0, -.001), i * 2.0944 + .4, .017, .009, .15, lanzett, fein ? 3 : 1, 1.1);
};
/** Rote Lichtnelke: fünf tief gespaltene Kronblätter über bauchigem, rotbraunem Kelch, 2,2 cm. */
const lichtnelke: Bluete = (n, k, w, fein) => {
  kelch(n, k, .0036, .012, fein ? 7 : 4, [.10, .045, .030], [.14, .035, .045]);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) zunge(n, k, i * 1.2566 + s * .27 + .04 * w(), .0010, .0112, .0052, .0004, .0014 + .001 * w(), 0, [.55, .26, .38], mal([.52, .075, .22], .9 + .2 * w()));
  if (fein) for (let i = 0; i < 5; i++) zunge(n, k, i * 1.2566, .0005, .0032, .0012, .0004, .0036, 0, [.62, .50, .52], [.62, .46, .50]);
};
/** Wiesen-Flockenblume: schuppiger brauner Hüllkelch, lange geschlitzte Randblüten, 3,4 cm. */
const flockenblume: Bluete = (n, k, w, fein) => {
  kelch(n, k, .0064, .014, fein ? 9 : 5, [.050, .042, .016], [.085, .050, .022]);
  const kranz = (zahl: number, weit: number, breite: number, hoch: number, f: Farbe) => { for (let i = 0; i < zahl; i++) {
    const a = (i + .5 * w()) * 2 * Math.PI / zahl, l = weit * (.86 + .22 * w());
    for (const s of fein ? [-1, 0, 1] : [0]) zunge(n, k, a + s * .13, .0022, l * (s ? .92 : 1), breite, .0012, hoch + .002 * w(), 0, mal(f, .6), mal(f, .85 + .35 * w()));
  } };
  kranz(fein ? 12 : 8, .0172, fein ? .0019 : .0055, .0065, [.33, .085, .30]);
  if (fein) { kranz(9, .0100, .0014, .0110, [.29, .070, .27]); kranz(6, .0050, .0012, .0125, [.24, .055, .23]); }
};
/** Acker-Witwenblume: flaches Polster aus vierzipfligen Blütchen, am Rand größer, 3,2 cm. */
const witwenblume: Bluete = (n, k, w, fein) => {
  kelch(n, k, .0070, .006, fein ? 8 : 5, LAUB_DUNKEL, LAUB);
  const zahl = fein ? 34 : 9;
  for (let i = 0; i < zahl; i++) {
    const t = Math.sqrt((i + .5) / zahl), a = i * 2.39996, rand = t > .78, q = .0118 * t, gross = (rand ? .0046 : .0027) * (fein ? 1 : 1.9);
    const hoch = .0062 * (1 - t * t) + .0025, mitte = new Kopf(k.p(a, q, hoch), k.aussen(a, .32 * t)), f = mal([.30, .235, .50], .82 + .3 * w());
    for (let z = 0; z < (fein ? 4 : 3); z++) zunge(n, mitte, z * (fein ? 1.5708 : 2.0944) + a, .0002, gross * (.85 + .3 * w()), gross * .75, 0, .0009, 0, mal(f, .62), f);
    if (fein && i % 2) zunge(n, mitte, a, 0, .0009, .0007, .0010, .0042, 0, [.34, .27, .46], [.48, .38, .50]);
  }
};

interface Art { name: string; bluete: Bluete; stiele: number; dicke: number; rosette: number; laenge: number; breite: number; gelappt?: boolean; stengelblatt: 'paar' | 'klee' | 'wechselnd' | null; verzweigt?: number }
/** Reihenfolge wie `VARIANTEN.blume`: gelb, gelb2, rot, rot2, violett, violett2. */
export const FELDBLUMEN: readonly Art[] = [
  { name: 'Herbst-Löwenzahn', bluete: loewenzahn, stiele: 5, dicke: .0011, rosette: 11, laenge: .115, breite: .019, gelappt: true, stengelblatt: null, verzweigt: .4 },
  { name: 'Scharfer Hahnenfuß', bluete: hahnenfuss, stiele: 5, dicke: .0011, rosette: 8, laenge: .085, breite: .024, gelappt: true, stengelblatt: 'wechselnd', verzweigt: .6 },
  { name: 'Rotklee', bluete: rotklee, stiele: 6, dicke: .0013, rosette: 0, laenge: .024, breite: .014, stengelblatt: 'klee' },
  { name: 'Rote Lichtnelke', bluete: lichtnelke, stiele: 4, dicke: .0013, rosette: 7, laenge: .080, breite: .024, stengelblatt: 'paar', verzweigt: .7 },
  { name: 'Wiesen-Flockenblume', bluete: flockenblume, stiele: 4, dicke: .0014, rosette: 8, laenge: .110, breite: .019, stengelblatt: 'wechselnd', verzweigt: .4 },
  { name: 'Acker-Witwenblume', bluete: witwenblume, stiele: 4, dicke: .0012, rosette: 9, laenge: .105, breite: .024, gelappt: true, stengelblatt: 'paar' },
];

/** Glatt schattiert, beidseitig, mit Wind. Blatt und Blüte lassen Licht durch, sonst steht die Pflanze gegen die Sonne schwarz im Gras. */
export function baueFeldblumenmaterial(): ReturnType<typeof baueWindMaterial> {
  const wind = baueWindMaterial({ amplitude: .16, randFarbe: new THREE.Color(0, 0, 0), randStaerke: 0 },
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, side: THREE.DoubleSide }));
  const m = wind.material, vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    vorher.call(m, shader, renderer);
    shader.fragmentShader = mitDurchlicht(shader.fragmentShader, true);
  };
  m.customProgramCacheKey = () => schluessel + '-feldblume';
  mitKameralaub(m);
  return wind;
}

const fertig = new Map<string, THREE.BufferGeometry>();
/** Eine Pflanze der Variante; `fein` = Nahstufe, sonst rund ein Fünftel der Dreiecke mit gleichem Umriss. Geteilt, nicht entsorgen. */
export function feldblumeGeometrie(variante: number, fein: boolean): THREE.BufferGeometry {
  const nr = ((variante % FELDBLUMEN.length) + FELDBLUMEN.length) % FELDBLUMEN.length, schluessel = `${nr}:${fein}`;
  const da = fertig.get(schluessel);
  if (da) return da;
  const art = FELDBLUMEN[nr], hoehe = VARIANTEN.blume[nr].hoehe, n = new Netz();
  // Getrennte Folgen: Stängel stehen in beiden Stufen an derselben Stelle.
  const wuchs = mulberry(10850 + nr), detail = mulberry(20850 + nr), kraut = mulberry(30850 + nr);
  const umriss = art.gelappt ? gelappt : lanzett;
  for (let i = 0; i < art.rosette; i++) {
    const a = i * 2.39996 + .4 * kraut(), gross = .7 + .45 * kraut();
    if (!fein && i % 2) continue;
    blatt(n, v(Math.cos(a) * .006, 0, Math.sin(a) * .006), a, art.laenge * gross, art.breite * gross * (fein ? 1 : 1.5), .35 + .75 * kraut(), umriss, fein ? (art.gelappt ? 9 : 5) : 2, .8 + .4 * kraut());
  }
  for (let i = 0; i < art.stiele; i++) {
    const a = i * 2.39996 + .8 * wuchs(), hoch = hoehe * (i ? .62 + .34 * wuchs() : .97), weit = hoch * (.10 + .26 * wuchs()), fuss = v(Math.cos(a) * .008, 0, Math.sin(a) * .008);
    const kurve = (t: number) => fuss.clone().addScaledVector(v(Math.cos(a), 0, Math.sin(a)), weit * t ** 1.7).addScaledVector(OBEN, hoch * t);
    stiel(n, kurve, art.dicke, fein ? 6 : 2);
    const kopf = (ort: V, winkel: number, neigung: number) => art.bluete(n, new Kopf(ort, v(Math.cos(winkel) * neigung, 1, Math.sin(winkel) * neigung).normalize()), detail, fein);
    kopf(kurve(1), a, .25 + .45 * wuchs());
    const zweig = wuchs(), dreh = a + 1.2 + 2 * wuchs();
    if (art.verzweigt && zweig < art.verzweigt) {
      const ab = kurve(.55), lang = hoch * .33, z = (t: number) => ab.clone().addScaledVector(v(Math.cos(dreh), 0, Math.sin(dreh)), lang * .42 * t).addScaledVector(OBEN, lang * t);
      stiel(n, z, art.dicke * .75, fein ? 3 : 1); kopf(z(1), dreh, .35);
    }
    if (!art.stengelblatt) continue;
    for (const t of art.stengelblatt === 'klee' ? [.18, .38, .58, .76] : [.24, .50, .74]) {
      const g = 1 - .55 * t, w = a + t * 9;
      if (!fein && t > .6) continue;
      if (art.stengelblatt === 'klee') {
        const ast = v(Math.cos(w), .8, Math.sin(w)).multiplyScalar(.020), ende = kurve(t).add(ast);
        stiel(n, s => kurve(t).addScaledVector(ast, s), .0006, 1);
        for (let b = 0; b < 3; b++) blatt(n, ende, w + (b - 1) * 1.9, art.laenge * g * 1.15, art.breite, .12, lanzett, fein ? 4 : 1, .9 + .3 * kraut());
      } else for (const s of art.stengelblatt === 'paar' ? [0, Math.PI] : [0]) blatt(n, kurve(t), w + s, art.laenge * g * .62, art.breite * g * .8, .75, lanzett, fein ? 4 : 1, .95 + .2 * kraut());
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(n.ort, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n.normale, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(n.farbe, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  windAusHoehe(g, hoehe);
  fertig.set(schluessel, g);
  return g;
}
