/** D1621 · Hausanschlüsse. Maße in m, alle Detailmaße und Toleranzen sind Modellannahmen.
 * Lage, Auswahl und Freihaltung kommen aus dem Hausgenerator. Keine eigenen Zufallszüge. */
import daten from '../../content/dorfheute.json';
import type { Achse, Dorfteil } from './dorfteil.js';
import { imPolygon, type LoD2Koerper } from './osm.js';
import { mulberry } from './wandschaden.js';

const mass = daten.zubehoer;
type Huelle = (u: number, v: number) => [number, number];
interface Dach {
  minU: number; maxU: number; minV: number; maxV: number; mv: number;
  welt: Huelle;
  /** Oberseite einschließlich Stärke, NaN außerhalb der Dachfläche. */
  haut: (u: number, v: number) => number;
  solar: boolean; schuessel: boolean; mitte?: number;
  ring?: [number, number][];
}

const mal = ([x, y, z]: Achse, l: number): Achse => [x * l, y * l, z * l];
const plus = ([x, y, z]: Achse, [a, b, c]: Achse): Achse => [x + a, y + b, z + c];

/** Auf der südlicheren Dachhälfte. Rechts bleiben Kamin und Ersatzblech ausgespart.
 * Zwei an der Dachhaut befestigte Schienen tragen beide Rahmen. Kein Strecken bei Platzmangel. */
function module(teile: Dorfteil[], d: Dach, u: number, seite: number, spannweite: number): boolean {
  const b = mass.modulBreite, l = mass.modulLaenge, halb = b + .015;
  if (u - halb < d.minU + (d.ring ? .1 : d.mitte !== undefined ? .50 * (d.maxU - d.minU) : .66 * (d.maxU - d.minU)) || spannweite < 1.6) return false;
  const oben = d.haut(u, d.mv + seite * .5), unten = d.haut(u, d.mv + seite * 1.5);
  const gefaelle = (oben - unten) * seite;
  if (!Number.isFinite(gefaelle) || oben < unten) return false;
  const cos = 1 / Math.hypot(1, gefaelle), sin = gefaelle * cos;
  const v = d.mv + seite * (.38 + cos * l / 2), h = d.haut(u, v);
  if (!Number.isFinite(h) || .38 + cos * l > spannweite) return false;
  if (d.ring && !auflageImRing(d.ring, u, v, halb + .10, cos * l / 2 + .12)) return false;
  // Keine Modulbrücke über Knicke, Kehlen oder Löcher im amtlichen Dach.
  for (const a of [-halb, -b / 2, 0, b / 2, halb]) for (const t of [-.5, -.25, 0, .25, .5]) {
    const dv = t * cos * l, y = d.haut(u + a, v + dv);
    if (!Number.isFinite(y) || Math.abs(y - (h - dv * gefaelle)) > .012) return false;
  }
  const [x, z] = d.welt(u, v), [x0, z0] = d.welt(0, 0), [x1, z1] = d.welt(1, 0), [x2, z2] = d.welt(0, 1);
  const ux = x1 - x0, uz = z1 - z0, vx = x2 - x0, vz = z2 - z0;
  const U: Achse = [ux, 0, uz], N: Achse = [vx * sin, cos, vz * sin], V: Achse = [vx * cos, -sin, vz * cos];
  const platte = (a: number, hub: number, t: number, breite: number, dicke: number, laenge: number, farbe: string) => {
    const ort = plus(plus(plus([x, h, z], mal(U, a)), mal(N, hub)), mal(V, t));
    teile.push({ form: 'quader', ort, x: mal(U, breite), y: mal(N, dicke), z: mal(V, laenge), farbe });
  };
  for (const s of [-1, 1]) {
    platte(0, .022, s * l * .29, 2 * halb, .076, .075, '#514d46');
    // Zwei Haken pro Schiene reichen durch die Deckung bis in die Lattung.
    for(const seite of [-1,1]) platte(seite*b*.68,-.06,s*l*.29,.044,.11,.050,'#605e58');
    const a = s * (b / 2 + .015);
    platte(a, .08, 0, b, .04, l, '#978e7c');
    platte(a, .104, 0, b - .066, .008, l - .066, s < 0 ? '#263447' : '#505862');
    for(const u of [-.25,0,.25]) platte(a+u*b,.11,0,.008,.004,l-.066,'#999993');
    for (const t of [-.25, 0, .25]) platte(a, .11, t * l, b - .066, .004, .011, '#868983');
  }
  return true;
}

export function dachzubehoer(teile: Dorfteil[], d: Dach): void {
  bestuecke(teile, d, d.mitte ?? d.maxU - .28 - mass.modulBreite);
}

function bestuecke(teile: Dorfteil[], d: Dach, mitte: number) {
  const seite = d.welt(0, 1)[1] >= d.welt(0, 0)[1] ? 1 : -1;
  const spannweite = seite > 0 ? d.maxV - d.mv : d.mv - d.minV;
  const belegt = d.solar && module(teile, d, mitte, seite, spannweite);
  const modulwert = belegt ? 4 : 0;
  if (!d.schuessel || spannweite < 1) return modulwert;
  const b = mass.spiegel;
  const u = belegt ? mitte - mass.modulBreite - .12 - b : d.ring ? mitte : d.maxU - .2 - b;
  if (u - b / 2 < d.minU + (d.ring ? .1 : (d.maxU - d.minU) * .54)) return modulwert;
  const v = d.mv + seite * .42, h = d.haut(u, v);
  if (!Number.isFinite(h) || (d.ring && !auflageImRing(d.ring, u, v, .25, .25))) return modulwert;
  const [x, z] = d.welt(u, v);
  // Mast durch die Dachhaut, Halterung nach Süden (+Z). Spiegel als abgeflachte Schale,
  // frühere Ausrichtung 35° über dem Horizont als Setzung, ohne Empfangssimulation.
  const a = 35 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const n: Achse = [0, s, c], unten: Achse = [0, -c, s];
  const klemme: Achse = [x, h + .78, z], spiegel = plus(klemme, mal(n, .14));
  teile.push(
    { form: 'rohr', ort: [x, h + .31, z], x: [.054, 0, 0], y: [0, 1, 0], z: [0, 0, .054], farbe: '#534834' },
    { form: 'quader', ort: plus(klemme, mal(n, .07)), x: [.07, 0, 0], y: mal(n, .14), z: mal(unten, .08), farbe: '#70614f' },
    { form: 'kugel', ort: spiegel, x: [b, 0, 0], y: mal(n, .11), z: mal(unten, b), farbe: '#aa9373' },
  );
  // Auch innerhalb der facettierten Kugel (Inkreisradius > 0,39 des Durchmessers).
  const fuss = plus(spiegel, mal(unten, b * .36)), kopf = plus(spiegel, mal(n, b * .51));
  const arm = plus(kopf, mal(fuss, -1)), quer = mal([0, -arm[2], arm[1]], .027 / Math.hypot(...arm));
  teile.push(
    { form: 'quader', ort: mal(plus(fuss, kopf), .5), x: [.027, 0, 0], y: arm, z: quer, farbe: '#6f6152' },
    { form: 'rohr', ort: kopf, x: [.09, 0, 0], y: mal(n, .13), z: mal(unten, .09), farbe: '#3d3936' },
  );
  return modulwert + 2;
}

/** Auch ein schmaler Einschnitt zwischen den Proben darf nicht unters Modul greifen.
 * Dazu jede Dachkante auf das Auflager-Rechteck beschneiden. */
function auflageImRing(ring: [number, number][], u: number, v: number, halbU: number, halbV: number) {
  return imPolygon([u, v], ring) && ring.every(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    let von = 0, bis = 1;
    for (const [lage, schritt, halb] of [[x - u, a - x, halbU], [z - v, b - z, halbV]]) {
      if (schritt === 0) {
        if (Math.abs(lage) > halb) return true;
      } else {
        const lo = (-halb - lage) / schritt, hi = (halb - lage) / schritt;
        von = Math.max(von, Math.min(lo, hi));
        bis = Math.min(bis, Math.max(lo, hi));
      }
    }
    return von > bis;
  });
}

/** D340 legt die Oberseite bei boden + Höhe des LoD2-Punktes an. Aus dem
 * Flächenvektor folgen Firstachse und Gefälle. Nur ebene Süd-, Ost- oder Westflächen.
 * Eine Hausseite genügt, auch bei mehreren passenden Flügeln. */
export function amtlichesZubehoer(teile: Dorfteil[], koerper: LoD2Koerper, zuWelt: Huelle,
  boden: number, solar: boolean, schuessel: boolean) {
  if (!solar && !schuessel) return;
  let beste: Dorfteil[] = [], bestwert = 0;
  for (const roh of koerper.dachflaechen) {
    if (roh.length < 3) continue;
    const [x0, z0] = zuWelt(roh[0][0], roh[0][1]), y0 = roh[0][2];
    const punkte = roh.map(([lat, lon, h]): Achse => {
      const [x, z] = zuWelt(lat, lon);
      return [x - x0, h - y0, z - z0];
    });
    let nx = 0, ny = 0, nz = 0;
    for (let i = 1; i < punkte.length; i++) {
      const [x, y, z] = punkte[i - 1], [a, b, c] = punkte[i];
      nx += y * c - z * b; ny += z * a - x * c; nz += x * b - y * a;
    }
    if (Math.abs(ny) < 2) continue;
    const dx = nx / ny, dz = nz / ny, neigung = Math.hypot(dx, dz);
    if (dz < 0 || punkte.some(([x, y, z]) => Math.abs(y + x * dx + z * dz) > .012)) continue;
    const vx = neigung ? dx / neigung : 0, vz = neigung ? dz / neigung : 1;
    const ring = punkte.map(([x, , z]): [number, number] => [x * vz - z * vx, x * vx + z * vz]);
    const us = ring.map(p => p[0]), vs = ring.map(p => p[1]);
    const minU = Math.min(...us), maxU = Math.max(...us), minV = Math.min(...vs), maxV = Math.max(...vs);
    const dach: Dach = { minU, maxU, minV, maxV, mv: minV, ring, solar, schuessel,
      welt: (u, v) => [x0 + u * vz + v * vx, z0 - u * vx + v * vz],
      haut: (_u, v) => boden + y0 - v * neigung };
    // Bei Walmen und Rücksprüngen zur Mitte und dann traufwärts rücken.
    for (const versatz of [0, .8, 1.6]) for (const t of [.72, .5, .28]) {
      const probe: Dorfteil[] = [];
      // Zuerst Module, dann Schüssel, bei Gleichstand die südlichere Ausrichtung.
      const wert = bestuecke(probe, { ...dach, mv: minV + versatz }, minU + (maxU - minU) * t)
        + dz / Math.hypot(1, neigung);
      if (probe.length && wert > bestwert) { beste = probe; bestwert = wert; }
    }
  }
  teile.push(...beste);
}

interface Standort {
  grund: (x: number, z: number) => number;
  frei?: (x: number, z: number) => boolean;
}

/** Auflage in die tiefste Probe setzen. Bei starkem Gefälle oder belegten Stellen entfällt das ganze Stück. */
function auflage(ort: Standort, punkte: [number, number][], toleranz: number): number | undefined {
  let tief = Infinity, hoch = -Infinity;
  for (const [x, z] of punkte) {
    if (ort.frei && !ort.frei(x, z)) return;
    const h = ort.grund(x, z);
    if (!Number.isFinite(h)) return;
    tief = Math.min(tief, h);
    hoch = Math.max(hoch, h);
  }
  if (hoch - tief <= toleranz) return tief;
}

interface Anschluss extends Standort {
  u: number; vWand: number; vRinne?: number; seite: number; y: number; welt: Huelle;
}

/** Das obere Knie sitzt 19 cm über dem Rand. Nach dem Wandknick
 * endet das Rohr 5 cm im offenen Fass, mit Luft zur inneren Wand. */
export function regenfass(teile: Dorfteil[], a: Anschluss, front?: typeof daten.muster.torwand): number | undefined {
  const d = front?.fassDurchmesserM ?? mass.fassDurchmesser, h = front?.fassHoeheM ?? mass.fassHoehe;
  const [x, z] = a.welt(a.u, a.vWand + a.seite * (d / 2 + .11));
  const boden = auflage(a, [[x, z], ...Array.from({ length: 8 }, (_, i): [number, number] =>
    [x + d / 2 * Math.cos(i * Math.PI / 4), z + d / 2 * Math.sin(i * Math.PI / 4)])], .06);
  if (boden === undefined || boden + h + .19 >= a.y - .63) return;
  teile.push({ form:'fass', ort:[x,boden+h/2,z], x:[d,0,0], y:[0,h,0], z:[0,0,d], farbe:'#344f65' });
  return boden + h + .19;
}

interface Wand extends Standort { x: number; z: number; nx: number; nz: number }

/** Die Torwand gibt Richtung und Ursprung vor. Mindestens 0,65 m neben der
 * Durchfahrt bleiben frei. Fass und Holz teilen sich nie dieselbe Wandlänge. */
export function werkstatthof(teile: Dorfteil[], a: Wand & { laenge: number; eingangU: number; tuerBreite: number }): void {
  const U: Achse = [-a.nz, 0, a.nx], V: Achse = [a.nx, 0, a.nz];
  const ort = (u: number, y: number, v: number) => plus(plus([a.x, y, a.z], mal(U, u)), mal(V, v));
  const rand = a.eingangU - a.tuerBreite / 2 - .65;
  if (rand >= mass.beetBreite + .35) {
    const [x,,z] = ort(rand - mass.beetBreite / 2, 0, 0);
    nutzbeet(teile, { ...a, x, z });
  }
  // Das Pultdach endet 8 cm vor dem Giebel. Auch vor und hinter dem
  // Holzstoß auf freie Wege prüfen. Die Bodenplatte bindet bis 8 cm ein.
  const mitte = a.laenge + 1.12;
  const punkte: [number, number][] = [];
  for (let i = -4; i <= 4; i++) for (const v of [-.57, -.17, .23]) {
    const [x,,z] = ort(mitte + .26 * i, 0, v);
    punkte.push([x,z]);
  }
  const grund = auflage(a, punkte, .08);
  if (grund === undefined) return;
  const lager = (u: number, h: number, v = 0) => ort(mitte + u, grund + h, v - .17);
  teile.push({ form: 'quader', ort: lager(0,.06), x: mal(U,-1.94), y: [0,.12,0], z: mal(V,.58), farbe: '#60503b' });
  // Gespaltene Scheite als regelmäßige Sechsecke. Auflage auf zwei
  // Flanken oder einer Flanke und dem Pfosten. Länge und Stirnholzton streuen.
  const zufall = mulberry(Math.floor(100 * a.x) ^ Math.imul(Math.floor(100 * a.z), 7919));
  const r = .1, raster = r * Math.sqrt(3);
  const toene = ['#796044','#a4865e','#8d744d','#614b37','#927653'];
  for (let j = 0; j < 6; j++) {
    const anzahl = 10 - j % 2;
    for (let i = 0; i < anzahl; i++) {
      const u = (i - (anzahl - 1) / 2) * raster;
      teile.push({ form: 'rohr', ort: lager(u, .12 + r * (1 + 1.5 * j), zufall() * .04),
        x: mal(U, 2*r), y: mal(V, .44 + .05 * zufall()), z: [0,2*r,0], farbe: toene[Math.floor(zufall()*toene.length)] });
    }
  }
  // Vier Pfosten halten den Stapel seitlich und greifen ins Dach.
  const gefaelle = .14, faktor = Math.hypot(1, gefaelle);
  const auflager = (u: number) => 1.29 - gefaelle * u;
  for (const u of [-1,1].map(s => s * (5 * raster + .04))) for (const v of [-.23,.23]) {
    const h = auflager(u) - .12;
    teile.push({ form: 'quader', ort: lager(u,.12 + h/2,v), x: mal(U,-.08), y: [0,h,0], z: mal(V,.08), farbe: '#594730' });
  }
  teile.push({ form: 'quader', ort: lager(0,auflager(0)), x: plus(mal(U,-2.08),[0,2.08*gefaelle,0]),
    y: mal(plus([0,1,0],mal(U,gefaelle)),.07/faktor), z: mal(V,.8), farbe: '#53483c' });
}

/** Niedriges Brettbeet. Die äußere Freihaltung prüft auch die Ecken. */
export function nutzbeet(teile: Dorfteil[], a: Wand): boolean {
  const b = mass.beetBreite, t = mass.beetTiefe;
  const U: Achse = [a.nz, 0, -a.nx], V: Achse = [a.nx, 0, a.nz];
  const ort = (u: number, y: number, v: number) => plus(plus([a.x, y, a.z], mal(U, u)), mal(V, .28 + t / 2 + v));
  const punkte: [number, number][] = [];
  for (let i = -2; i <= 2; i++) for (const j of [-1, 0, 1]) {
    const [x, , z] = ort(i * b / 4, 0, j * t / 2);
    punkte.push([x, z]);
  }
  const boden = auflage(a, punkte, .11);
  if (boden === undefined) return false;
  const kasten = (u: number, v: number, breite: number, hoehe: number, tiefe: number, farbe: string) => {
    teile.push({ form: 'quader', ort: ort(u, boden + hoehe / 2, v), x: mal(U, breite), y: [0, hoehe, 0], z: mal(V, tiefe), farbe });
  };
  kasten(0, 0, b - .08, .23, t - .08, '#423123');
  for (const s of [-1, 1]) {
    kasten(0, s * (t - .04) / 2, b, .27, .04, '#67533b');
    kasten(s * (b - .04) / 2, 0, .04, .27, t - .08, '#79654a');
    // Schnüre an vier Eckpflöcken, außerhalb der Blattreihen.
    for (const v of [-1,1]) kasten(s * (b/2 - .064), v * (t/2 - .064), .048, .66, .048, '#8a6c4a');
    for (const h of [.4,.54]) teile.push({ form: 'quader', ort: ort(s * (b/2 - .064), boden+h, 0),
      x: mal(U,.007), y:[0,.007,0], z:mal(V,t-.128), farbe:'#554834' });
  }
  // Blattenden sitzen in der Erde. Jede Staude trägt aufrechte und ausladende Blätter.
  for (let i = 0; i < 6; i++) {
    const wurzel = ort(((i + .5) / 6 - .5) * (b - .24), boden + .223, i % 2 ? .083 : -.083);
    for (let j = 0; j < 4; j++) {
      const winkel = i * 2.4 + j * 1.57, c = Math.cos(winkel), s = Math.sin(winkel);
      const h = .16 + .045 * j, r = .145 - .025 * j;
      const y: Achse = [c * r, h, s * r], x: Achse = [s * .096, 0, -c * .096];
      teile.push({ form: 'blatt', ort: plus(wurzel, mal(y, .5)), x, y, z: [c * h, -r, s * h],
        farbe: ['#53602c', '#687733', '#5b6d38', '#788644'][j] });
    }
  }
  return true;
}
