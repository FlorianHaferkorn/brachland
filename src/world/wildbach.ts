/** D1636–D1645. Station s und Querabstand q in m, Zeit in s, Abfluss in m³/s.
 * Das Höhenmodell bestimmt den Gesamthub. Einzelstufen und Niedrigwasser sind Setzungen.
 * Die Kartenzüge davor und dahinter behalten ihre Querschnitte (D133, D162). */
import type { Wildbachplan } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import { normalabfluss } from '../engine/wasserphysik.js';
import { BACHWERTE, schaumspur } from '../engine/bachfein.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import type { Weltdaten } from './osm.js';
import type { HoehenFeld } from './lod.js';

export { normalabfluss } from '../engine/wasserphysik.js';

const g = PHYSIK.schwerkraft;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const weich = (u: number) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
type Ort = { x: number; z: number };
type Lot = (feld: HoehenFeld, x: number, z: number) => number;
const abstand = (a: Ort, b: Ort) => Math.hypot(a.x - b.x, a.z - b.z);
const richtung = (a: Ort, b: Ort) => ({ x: (b.x - a.x) / abstand(a, b), z: (b.z - a.z) / abstand(a, b) });

// Beide Hälften der Lippe sind in Laufrichtung versetzt. Ihre Breite
// senkrecht zur Strömung bleibt erhalten, auch für Q = b d v.
type Schnitt = Ort & { nx: number; nz: number; halb: number; schub: number; knick: number };
function vorstand(p: Schnitt, q: number) {
  const u = Math.max(-1, Math.min(1, q / p.halb));
  return p.schub * u + p.knick * Math.abs(u);
}
export function querpunkt(p: Schnitt, q: number) {
  const d = vorstand(p, q);
  return { x: p.x + q * p.nx + d * p.nz, z: p.z + q * p.nz - d * p.nx };
}

// Acht Streifen mit linearer Interpolation. Der Spalt hinter der Felsnase
// nimmt ein Dreieck von einem Achtel der Fläche aus dem Wasserfilm.
// Dieselbe Wassermenge fließt durch die beiden Scharten daneben.
export function strahlanteil(fels: number, u: number) {
  return Math.min(1, Math.abs(4 * u - fels)) * 8 / 7;
}

function kartenachse(welt: Weltdaten, feld: HoehenFeld, plan: Wildbachplan) {
  const [sued, west, nord, ost] = welt.bbox;
  const linien = plan.linien.map(i => welt.linien[i]);
  if (linien.some(l => l?.punkte.length < 2 || l?.art !== 'stream' || l.breite !== 4)) return;
  const [vor, ein, mitte, aus] = linien.map(l => l.punkte.map(([lat, lon]) => ({
    x: ((lon - west) / (ost - west) - .5) * feld.breiteMeter, z: ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter,
  })));
  if (abstand(vor.at(-1)!, ein[0]) || abstand(ein.at(-1)!, mitte[0]) || abstand(mitte.at(-1)!, aus[0])) return;
  // Die ersten zwei Viertel der 15,9 m langen Fortsetzung (WEG_TEILUNG = 4 m).
  const ende = { x: (aus[0].x + aus[1].x) / 2, z: (aus[0].z + aus[1].z) / 2 };
  const punkte = [...ein.slice(0, -1), ...mitte, ende];
  const tangenten = punkte.map((p, i) => richtung(punkte[i - 1] ?? vor.at(-2)!, punkte[i + 1] ?? aus[1]));
  tangenten[0] = richtung(vor.at(-2)!, ein[0]);
  // Die Knicke mit kubischen Bögen ausrunden. Die Station folgt der Bogenlänge.
  const achse: (Ort & { s: number; nx: number; nz: number })[] = [];
  for (let i = 1; i < punkte.length; i++) {
    const a = punkte[i - 1], b = punkte[i], l = abstand(a, b), n = Math.ceil(l / .12);
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const t = j / n;
      const ort = (k: keyof Ort) => mix(a[k], b[k], weich(t)) +
        l * t * (1 - t) * ((1 - t) * tangenten[i - 1][k] - t * tangenten[i][k]);
      const p = { x: ort('x'), z: ort('z') }, alt = achse.at(-1);
      achse.push({ ...p, s: alt ? alt.s + abstand(alt, p) : 0, nx: 0, nz: 0 });
    }
  }
  achse.forEach((p, i) => {
    const r = i === 0 ? tangenten[0] : i === achse.length - 1 ? tangenten.at(-1)! : richtung(achse[i - 1], achse[i + 1]);
    p.nx = -r.z; p.nz = r.x;
  });
  return achse;
}

export function baueWildbach(welt: Weltdaten, feld: HoehenFeld, spiegel: Lot, hub: number) {
  const plan = BACHWERTE, karte = kartenachse(welt, feld, plan);
  if (!karte) return;
  const achse = karte;
  const anfang = achse[0], ende = achse.at(-1)!, laenge = ende.s;
  const anschluss = (p: typeof anfang) => Math.min(spiegel(feld, p.x - 2 * p.nx, p.z - 2 * p.nz),
    spiegel(feld, p.x + 2 * p.nx, p.z + 2 * p.nz)) + hub;
  const oben = anschluss(anfang), unten = anschluss(ende);
  const { abfluss: q, beckengefaelle: I } = plan;
  const becken = normalabfluss(q, plan.beckenbreite, I);
  const kronen = plan.stufen.map(([s, anteil, breite, schub, knick, fels]) => {
    const tempo = Math.cbrt(g * q / breite);
    return { s, anteil, breite, schub, knick, fels, tempo, absenkung: (tempo ** 2 - becken.tempo ** 2) / (2 * g) };
  });
  // Resthöhe nach Reibung im Becken und Umwandlung von Lage- in Bewegungsenergie
  // vor jeder Krone. Die waagerechte Wurfweite ersetzt einen Teil des Beckenwegs.
  const rest = oben - unten - I * laenge - kronen.reduce((a, k) => a + k.absenkung, 0);
  if (rest <= 0 || kronen.at(-1)!.s >= laenge || plan.querstamm - plan.schraege <= 0 || plan.querstamm + plan.schraege >= laenge) return;
  const summe = kronen.reduce((a, k) => a + k.anteil, 0);
  let niveau = oben, start = 0;
  const faelle = kronen.map(k => {
    const v = k.tempo, h = rest * k.anteil / summe;
    // g t²/2 = h + I v t
    const dauer = (I * v + Math.sqrt((I * v) ** 2 + 2 * g * h)) / g;
    const krone = niveau - I * (k.s - start) - k.absenkung;
    const fuss = k.s + v * dauer;
    niveau = krone - g * dauer * dauer / 2;
    start = fuss;
    return { ...k, krone, dauer, fuss, ziel: niveau };
  });
  if (faelle.some((k, i) => k.fuss + .5 >= (faelle[i + 1]?.s ?? laenge))) return;

  // Querschnitte auf Krone und Aufprall exakt einschieben. Während des Fluges
  // bleibt die Strahlbreite gleich, mit dem Tempo nimmt die Schichtdicke ab.
  function kurve(s: number) {
    let a = 0, b = achse.length - 1;
    while (b - a > 1) { const i = (a + b) >> 1; if (achse[i].s < s) a = i; else b = i; }
    const l = achse[a], r = achse[b], t = (s - l.s) / (r.s - l.s);
    const nx = mix(l.nx, r.nx, t), nz = mix(l.nz, r.nz, t);
    const anteil = weich(s / .85) * weich((laenge - s) / 1.2);
    const drift = anteil * (.39 * Math.sin(.57 * s) + .13 * Math.sin(1.29 * s));
    return { x: mix(l.x, r.x, t) + drift * nx, z: mix(l.z, r.z, t) + drift * nz, nx, nz };
  }
  // Ohne seitliche Kraft keine Kurve in der Luft. Erst im Kolk lenken die
  // Ufer wieder um. Der Übergang beginnt am tatsächlich erreichten Fallfuß.
  const spruenge = faelle.map(f => {
    const lippe = kurve(f.s), ziel = kurve(f.fuss);
    const n = kurve((f.s + f.fuss) / 2), l = Math.hypot(n.nx, n.nz);
    const nx = n.nx / l, nz = n.nz / l, weg = f.fuss - f.s;
    return { lippe, nx, nz, dx: lippe.x + weg * nz - ziel.x, dz: lippe.z - weg * nx - ziel.z };
  });
  function punkt(s: number) {
    const k = faelle.findIndex(f => f.fuss > s);
    const vor = faelle[k < 0 ? faelle.length - 1 : k - 1], nach = faelle[k];
    const weg = s - (vor?.fuss ?? 0), flug = nach && s >= nach.s;
    const zug = nach ? weich(1 - (nach.s - s) / .65) : 0;
    const breit = plan.beckenbreite + .31 * Math.sin(1.51 * s) + .17 * Math.sin(2.84 * s);
    const einlauf = mix(vor?.breite ?? 4, breit, weich(weg / .65));
    const breite = mix(mix(einlauf, nach?.breite ?? 4, zug), 4, weich(1 - (laenge - s) / 1.4));
    const zeit = flug ? (s - nach.s) / nach.tempo : 0;
    const pegel = flug ? nach.krone - g * zeit ** 2 / 2 : (vor?.ziel ?? oben) - I * weg - (nach?.absenkung ?? 0) * zug;
    const normal = flug ? 0 : normalabfluss(q, breite, I).tempo;
    const horizontal = flug ? nach.tempo : Math.sqrt(mix(normal ** 2, (nach?.tempo ?? normal) ** 2, zug));
    const tempo = Math.hypot(horizontal, g * zeit);
    const tiefe = q / (breite * tempo);
    const anteil = weich(s / .85) * weich((laenge - s) / 1.2);
    const davor = spruenge[k < 0 ? faelle.length - 1 : k - 1], sprung = spruenge[k];
    const rueck = davor ? 1 - weich(weg / .74) : 0;
    const ort = kurve(s);
    const x = flug ? sprung.lippe.x + sprung.nz * (s - nach.s) : ort.x + (davor?.dx ?? 0) * rueck;
    const z = flug ? sprung.lippe.z - sprung.nx * (s - nach.s) : ort.z + (davor?.dz ?? 0) * rueck;
    const richtung = (n: 'nx' | 'nz') => mix(mix(ort[n], davor?.[n] ?? ort[n], rueck), sprung?.[n] ?? ort[n], zug);
    const norm = Math.hypot(richtung('nx'), richtung('nz'));
    const nx = richtung('nx') / norm, nz = richtung('nz') / norm;
    // Der Versatz bleibt über die ganze Flugbahn konstant. Erst zwischen
    // Einschlag und nächster Lippe dreht sich der Querschnitt im Becken.
    const fort = weich(weg / ((nach?.s ?? laenge) - (vor?.fuss ?? 0)));
    const schub = mix(vor?.schub ?? 0, nach?.schub ?? 0, fort);
    const knick = mix(vor?.knick ?? 0, nach?.knick ?? 0, fort);
    // Die Felsstirn weicht hinter dem freien Strahl zurück. Kein Wasserpolster
    // bis zur Sohle: Die Strahldicke steht senkrecht zur Geschwindigkeit.
    const sohle = flug ? mix(nach.krone - 1.25 * q / (nach.breite * nach.tempo),
      nach.ziel - 1.25 * q / (nach.breite * becken.tempo), weich(zeit / nach.dauer * 1.35)) : pegel - 1.25 * tiefe;
    // Nur das unter dem Freistrahl stehende Becken trägt und bremst die Figur.
    const watpegel = flug ? nach.ziel : pegel;
    return {
      x, z, nx, nz, schub, knick, s, pegel, watpegel, sohle, halb: breite / 2, tempo, horizontal, tiefe, anteil,
      distanz: vor ? weg : 10, zeit, flug: !!flug, alter: 0
    };
  }
  const stationen = [0, ...faelle.flatMap(f => [f.s, f.fuss]), laenge];
  const reihe = [punkt(0)];
  for (let i = 1; i < stationen.length; i++) {
    const a = stationen[i - 1], b = stationen[i], n = Math.ceil((b - a) / (i % 2 ? .14 : .045));
    for (let j = 1; j <= n; j++) {
      const p = punkt(j === n ? b : mix(a, b, j / n)), alt = reihe.at(-1)!;
      p.alter = p.flug ? p.zeit : p.distanz === 0 ? 0 : alt.alter + 2 * (p.s - alt.s) / (alt.horizontal + p.horizontal);
      reihe.push(p);
    }
  }
  const aufprall = faelle.map(f => punkt(f.fuss));
  // Ein Stein je längerem Kolk. Die Bugwelle und das Trittnetz benutzen
  // denselben Ort. Der Durchfluss bleibt wie am Wehr ein Querschnittsmittel.
  const bloecke = faelle.map((f, i) => {
    const stein = plan.rauschsteine.find(([k]) => k === i);
    if (!stein) return;
    const [, ab, u, radius] = stein, s = f.fuss + ab;
    if (ab <= radius || s + radius >= (faelle[i+1]?.s ?? laenge)) throw new RangeError('Rauschstein außerhalb des Kolks');
    const p = punkt(s);
    return { ...querpunkt(p, u*p.halb), pegel: p.pegel, radius, s };
  });
  // Rückprojektion auf denselben Fächer wie das Wasserband. Das Nahrelief
  // umfasst auch die flache Hochwasserbank auf der Hangseite.
  const reichweiteBank = plan.beckenbreite / 2 + .25 + plan.hanggrasAb;
  const umfasst = (x: number, z: number, r: number) => {
    const ab = reichweiteBank + r;
    if (x < anfang.x - ab || x > ende.x + ab || z < anfang.z - ab || z > ende.z + ab) return false;
    if (r > 4) return true;
    for (let i = 0; i < reihe.length; i += 12)
      if ((reihe[i].x - x) ** 2 + (reihe[i].z - z) ** 2 < (ab + .6) ** 2) return true;
    return false;
  };
  const bankanteil = (s: number, quer: number) => quer > 0 ? weich((plan.querstamm - plan.schraege - s) / 1.2) : 0;
  const bankneigung = (bank: number) => .38 - .21*bank;
  function profil(x: number, z: number, reichweite = 3.9) {
    if (!umfasst(x, z, Math.max(0, reichweite - reichweiteBank))) return;
    const vor = (p: Schnitt) => (x - p.x) * p.nz - (z - p.z) * p.nx
      - vorstand(p, (x - p.x) * p.nx + (z - p.z) * p.nz);
    let a = 0, b = reihe.length - 1;
    // Randpunkte derselben Querlinie können durch Rundung um wenige
    // ULP hinter den Kartenanschluss fallen.
    if (vor(reihe[a]) < -1e-9 || vor(reihe[b]) > 1e-9) return;
    while (b - a > 1) { const m = (a + b) >> 1; if (vor(reihe[m]) < 0) b = m; else a = m; }
    const l = reihe[a], r = reihe[b], t = Math.min(1, Math.max(0, vor(l) / (vor(l) - vor(r))));
    const quer = (x - mix(l.x, r.x, t)) * mix(l.nx, r.nx, t) + (z - mix(l.z, r.z, t)) * mix(l.nz, r.nz, t);
    if (Math.abs(quer) > reichweite) return;
    const rand = Math.abs(quer) - mix(l.halb, r.halb, t), pegel = mix(l.pegel, r.pegel, t);
    const s = mix(l.s, r.s, t);
    // Auf der Hangseite eine flache, überspülbare Kiesbank vor dem
    // Anstieg. Das Querprofil im Wasser und die Stammauflager bleiben gleich.
    const bank = bankanteil(s,quer);
    const hang = quer > 0 ? weich((plan.querstamm + plan.schraege + 1 - s) / 2) : 0;
    const hochgrasAb = mix(plan.hochgrasAb, plan.hanggrasAb, hang);
    const neigung = bankneigung(bank), anteil = mix(l.anteil, r.anteil, t);
    const gewicht = anteil * (1 - weich((rand - .35 - .46*bank) / (1.45 - .46*bank)));
    // Integral über 1-u^4 ist 0,8 der Rechteckfläche. Flacher Kiesausstieg,
    // anschliessend ausgewaschene Böschung und weicher Anschluss an die Wiese.
    const boden = rand < 0 ? pegel + (mix(l.sohle, r.sohle, t) - pegel) * (1 - (quer / mix(l.halb, r.halb, t)) ** 4)
      : pegel + neigung * rand + .045 * Math.sin(x * 5 + z * 2) * weich(rand / .34);
    const watpegel = l.flug ? l.watpegel : pegel;
    // Abtrag nur oberhalb der Wasserlinie. Die trockene Schulter steigt
    // flacher als der Prallhang an. Keinen Damm über tiefere Stellen legen.
    const abtrag = hang * anteil * weich(rand/.48)
      * (1 - weich((rand - .85) / (plan.hanggrasAb - .85)));
    return { s, rand, pegel, watpegel, boden, gewicht, abtrag, hochgrasAb, neigung, anteil };
  }
  // Rispen und Seggen aus dem alten Uferbestand bleiben außerhalb
  // der regelmäßig überspülten Bank. Kurze Gräser schließen die Lücken.
  const hochgrasGesperrt = (x: number, z: number) => {
    const p = profil(x, z, reichweiteBank);
    return !!p && p.rand < p.hochgrasAb;
  };
  const ufersteigung = (s: number, quer: number) => bankneigung(bankanteil(s,quer));
  return { grundfeld: feld, ufersteigung, reichweiteBank, hochgrasGesperrt, bloecke, plan, aufprall, anfang, ende, laenge, oben, unten, reihe, faelle, punkt, profil, umfasst };
}
export type Wildbach = NonNullable<ReturnType<typeof baueWildbach>>;

/** Wie D1081 wird allein das 25-cm-Nahrelief geschnitten. Das grobe Feld bleibt
 * für die Fernbänder, die Ausläufe und die Nachbarregion unverändert. */
export function mitWildbach(aktiv: boolean, region: string | undefined, welt: Weltdaten,
  feld: HoehenFeld, lot: Lot, spiegel: Lot, hub: number): HoehenFeld {
  if (!aktiv || region !== BACHWERTE.region) return feld;
  const bach = baueWildbach(welt, feld, spiegel, hub);
  if (!bach) return feld;
  const alt = feld.feinrelief, bett = feld.bachbett;
  const nackt = { ...feld, feinrelief: undefined, feldwegrelief: undefined, bachbett: undefined };
  const umfasst = (x: number, z: number, r: number) => bach.umfasst(x, z, r) || !!alt?.umfasst(x, z, r);
  const neu: HoehenFeld = {
    ...feld, wildbach: bach,
    feinrelief: {
      umfasst, versatz(x, z) {
        if (!bach.umfasst(x, z, .25)) return alt?.versatz(x, z) ?? 0;
        const p = bach.profil(x, z, bach.reichweiteBank);
        const weg = feld.feldwegrelief?.versatz(x, z) ?? 0;
        if (!p || !(p.gewicht || p.abtrag)) return weg;
        const grund = lot(nackt,x,z), sohle = mix(weg, p.boden - grund, p.gewicht);
        const bank = p.pegel + bach.plan.banksteigung*p.rand - grund;
        return sohle - p.abtrag * Math.max(0, sohle - bank);
      }
    },
    bachbett: bett && {
      ...bett,
      umfasst: (x, z, r) => bach.umfasst(x, z, r) || bett.umfasst(x, z, r),
      profil: (x, z) => bach.profil(x, z) ?? bett.profil(x, z),
    },
    wasserTiefe(x, z) {
      const p = bach.profil(x, z);
      if (!p) return feld.wasserTiefe(x, z);
      const plus = BACHFEIN.pegel ? p.anteil * bachstand().hub : 0;
      const bank = plus > 0 && p.watpegel === p.pegel && p.rand * p.neigung <= plus;
      return p.rand <= 0 || bank ? Math.max(0, p.watpegel + plus - lot(neu, x, z)) : 0;
    },
    nass(x, z) {
      const p = bach.profil(x, z);
      return p ? mix(feld.nass(x, z), 1 - weich(p.rand / 1.05), p.gewicht) : feld.nass(x, z);
    },
  };
  return neu;
}

/** Das Wasserlot (D660) bekommt dieselben Dreiecke wie das Material. UV.y in
 * Sekunden seit Abwurf bzw. Aufprall. Die vierte Komponente unterscheidet den
 * Strahl (4…5) und den Abstand in m vom Aufprall (6 + d) vom übrigen Wasser. */
export function wildbachband(bach: Wildbach, position: number[], uv: number[], lauf: number[], wirbel: number[], gang?: number[], flaeche?: number[]) {
  // Auf acht linearen Streifen ist die Trapezsumme des Sohlenprofils
  // kleiner als das Integral der glatten Kurve. Für den Film separat normieren.
  const beckenfilm = (u: number) => 1 - u ** 4;
  const mittel = (beckenfilm(0) + 2 * (beckenfilm(.25) + beckenfilm(.5) + beckenfilm(.75))) / 8;
  // Zeit am Rauschstein aus derselben abschnittsweise integrierten Reisezeit
  // wie im Band. Auf der anderen Seite der Lippe beginnt eine neue Bahn.
  const zeiten = gang && bach.bloecke.map(block => {
    if (!block) return;
    const i = bach.reihe.findIndex(p => p.s >= block.s);
    const l = bach.reihe[i-1], r = bach.reihe[i];
    return l.alter + 2 * (block.s - l.s) / (l.horizontal + r.horizontal);
  });
  // Zusatzfläche A(h) − A(0) = B h + C h² aus Rechteck und zwei
  // Uferdreiecken. Die Integrale von B und C liefern das Zusatzvolumen
  // auf dem Weg ab Aufprall. Volumen / Q ist die Reisezeit.
  const zusatz = (p: typeof bach.reihe[number]) => ({
    b: 2*p.halb*p.anteil,
    c: .5*p.anteil**2 * (1/bach.ufersteigung(p.s,1) + 1/bach.ufersteigung(p.s,-1)),
  });
  let volumenB = 0, volumenC = 0;
  let kolk = -1;
  for (let i = 1; i < bach.reihe.length; i++) {
    const a = bach.reihe[i - 1], b = bach.reihe[i];
    if (a.s === bach.faelle[kolk+1]?.fuss) kolk++;
    const fall = a.flug ? bach.faelle[kolk+1] : undefined;
    const block = fall ? undefined : bach.bloecke[kolk];
    const fallhoehe = fall || kolk < 0 ? 0 : bach.faelle[kolk].krone - bach.faelle[kolk].ziel;
    const links = flaeche && zusatz(a), rechts = flaeche && zusatz(b);
    if (fall) volumenB = volumenC = 0;
    const schritt = (b.s-a.s)/2;
    const bisB = links && rechts && !fall ? volumenB + schritt*(links.b + rechts.b) : 0;
    const bisC = links && rechts && !fall ? volumenC + schritt*(links.c + rechts.c) : 0;
    const steinzeit = zeiten?.[kolk];
    const steinQuer = gang && block ? bach.plan.rauschsteine.find(([k]) => k === kolk)![2] : 0;
    function ecke(p: typeof a, u: number, bank = false) {
      // An der Krone endet die letzte beschleunigte Beckenstrecke.
      // Für ihre Auslaufseite gilt noch die Beckenzeit, danach t = 0.
      const t = fall ? (p.s - fall.s) / fall.tempo
        : p.flug ? a.alter + 2 * (p.s - a.s) / (a.horizontal + p.horizontal) : p.alter;
      const v = fall?.tempo ?? p.horizontal;
      const d = fall ? strahlanteil(fall.fels, u) * bach.plan.abfluss / (2 * p.halb * Math.hypot(v, g * t))
        : p.tiefe * beckenfilm(u) / mittel;
      // Fester Randstreifen bis zum Höchststand. Negative Filmdicke ist
      // die noch fehlende Stauhöhe. Erst bei Deckung zählen Bild und Lot.
      const fehlt = bank ? bach.plan.fein.hubMaxM : 0;
      const ort = querpunkt(p, u * (p.halb + (bank ? fehlt / bach.ufersteigung(p.s,u) : 0)));
      if (gang) {
        // Beide Kanten des festen Uferkeils haben |u| = 1. Dort landet
        // kein Strahlkern, auch wenn der Pegel den Keil vollständig füllt.
        const quelle = fallhoehe > 0 && Math.abs(u) < 1
          ? strahlanteil(bach.faelle[kolk].fels, u) * Math.sqrt(fallhoehe) : 0;
        const fracht = schaumspur(t, 0, 1, quelle);
        gang.push(p.anteil, fracht.rest, steinzeit === undefined ? 0 : fracht.phase - steinzeit, steinQuer);
      }
      if (flaeche && links && rechts) {
        const { b: breite, c } = p === a ? links : rechts;
        flaeche.push(breite, c, p === a ? volumenB : bisB, p === a ? volumenC : bisC);
      }
      position.push(ort.x, p.pegel, ort.z);
      uv.push(u, t);
      wirbel.push(block?.x ?? 0, block?.z ?? 0, block?.radius ?? 0, fallhoehe);
      lauf.push(v * p.nz, -v * p.nx, d - fehlt, fall ? 4 + t / fall.dauer : 6 + p.distanz);
    }
    for (let j = -4; j < 4; j++) {
      const l = j / 4, r = (j + 1) / 4;
      ecke(a, l); ecke(a, r); ecke(b, l);
      ecke(a, r); ecke(b, r); ecke(b, l);
    }
    if (gang && BACHFEIN.pegel && !fall) {
      ecke(a,-1,true); ecke(a,-1); ecke(b,-1,true);
      ecke(a,-1); ecke(b,-1); ecke(b,-1,true);
      ecke(a,1); ecke(a,1,true); ecke(b,1);
      ecke(a,1,true); ecke(b,1,true); ecke(b,1);
    }
    volumenB = bisB;
    volumenC = bisC;
  }
}
