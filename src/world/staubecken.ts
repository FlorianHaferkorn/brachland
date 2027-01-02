/**
 * BRACHLAND — Staubecken des Flussvaters (D1028, Vorgabe seit D1365, `?staubecken=0` zeigt den alten Bach)
 *
 * Flo, 23.12.2026: „Aber das gewässer für den flussvater ist zu klein.“ Der Südarm ist am Lager vier Meter breit und
 * 0,85 m tief, der Wels knapp neun Meter lang. Zwischen den beiden Armen liegt eine Senke. Der Flussvater ist selbst der
 * Pfropf: Was angeschwommen kommt, hat sich hinter ihm verkeilt (`content/fragmente/stauwehr.json`). Stämme, Wurzelteller,
 * Schlick und Geröll stauen beide Arme bis zur Flutlinie der Region. In der Mitte hat er eine Rinne ausgewühlt und einen
 * Kolk, in dem er sich drehen kann; der Aushub liegt als Kiesbank an seiner Flanke. Auf ihr kommt die Figur an ihn heran.
 *
 * Alle Masse stehen in `content/staubecken.json` (Spielmeter, x nach Osten, z nach Süden), der Pegel kommt aus der
 * `flutlinie` in `content/regions/oental.json`. Kein three.js.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import type { baueWehrbett } from './wehrbett.js';
import { FLUTPEGEL, type Auslauf } from './flutpegel.js';
import type { Wehrplan } from './wehrbau.js';

type Ort = readonly [x: number, z: number];
export interface Beckenplan {
  /** Rand des Beckens auf dem trockenen Ufer. Am Riegel und an den Zuläufen begrenzen diese das Becken selbst. */
  umriss: readonly Ort[];
  /** Bis zu diesem x fliesst der Arm mit seinem eigenen Pegel zu. */
  zulauf: { sued: number; nord: number };
  /** D1366: Verhau über dem Riegel und Treibgut auf der Flut. `hoch` über dem Spiegel, `tief` gegen den Strom, beides Meter; `lagen` Stämme je 2,2 m, `treiber` schwimmende Stämme, `saum` Anteil der Uferzellen mit Schwemmgut. */
  /** D1367, D1813: So läuft der See nach dem Sieg durch die Felder des Wehrs aus. */
  auslauf?: Auslauf;
  verhau?: { hoch: number; tief: number; lagen: number; treiber: number; saum: number; /** D1780: So weit bleibt das Holz vor der Achse des Riegels, wo die Mauer steht. */ vor?: number };
  /** D1780: Betonwehr am Riegel; `damm` und `verhau` darin ersetzen die Werte ohne Wehr. */
  wehr?: Wehrplan & { damm?: Partial<Beckenplan['damm']>; verhau?: Partial<NonNullable<Beckenplan['verhau']>> };
  /** D1366: Woher das Wasser kommt, wenn kein Arm mehr sichtbar einläuft; dorthin zeigt der Kopf. */
  einlass?: Ort;
  /** Riegel: Kronenlinie von Süden nach Norden, Höhe über dem Spiegel, Scharten je Arm. */
  damm: { linie: readonly Ort[]; krone: number; halb: number; vorn: number; hinten: number; /** So viele Meter unter die Krone reicht der Riegel, sonst 3. */ fuss?: number; /** Ohne `nord` gehört die Scharte zu keinem Arm (D1813: der Durchlass, in dem der Flussvater steckt). */ scharten: readonly { ort: Ort; nord?: boolean; halb: number; tiefe: number }[]; /** D1788: Betonsohlen der Wehrfelder statt der Scharten. */ schwellen?: readonly { z: number; halb: number; tiefe: number }[] };
  /** Achse der Rinne; `bank` nennt die Seite der Kiesbank (+1: rechts, von `von` nach `bis` gesehen, −1: links). */
  rinne: { von: Ort; bis: Ort; tiefe: number; sohle: number; hang: number; kante: number; /** Ausschlag in Metern, um den Rinne und Bank quer mäandern. */ welle?: number };
  bank: { seite: 1 | -1; breit: number; tief: number; flach: number; vor: number; hinter: number; /** D1368: Die Bank ist eine Anlandung: rundum fällt sie um 1 m auf so viele Meter, statt mit einer Wand zu enden. */ boesch?: number };
  /** D1368: Die Flut füllt Senken neben dem Bach mit Schlick, bis so viele Meter über den gefallenen Pegel. */
  schlick?: number;
  /** Kolk neben der Rinne, in dem er sich ganz umdrehen kann; hinter `radius` läuft er über `saum` Meter aus. */
  wende: { ort: Ort; radius: number; tiefe: number; saum: number };
  /** D1315: Hier am trockenen Ufer steht das Fundstück, das sonst mitten auf der Kiesbank stünde. */
  fund: Ort;
  /** D1787: Bretterweg am Ufer, `world/stegbruch.ts`. */
  steg?: import('./stegbruch.js').Stegplan;
}

/** Mit Wehr liegt der Erdriegel schmal in der Mauer und der Verhau davor; ohne fällt der Eintrag weg. */
export function mitWehr(plan: Beckenplan, an: boolean, ziel = false): Beckenplan {
  const { wehr, ...rest } = plan; if (!wehr || !an) return rest;
  const schwellen = ziel ? wehr.ziel?.schwellen?.map(s => ({ ...s, halb: wehr.weite / 2 })) : undefined;
  return { ...rest, wehr, damm: { ...plan.damm, ...wehr.damm, ...(schwellen && { schwellen }) }, ...(plan.verhau && { verhau: { ...plan.verhau, ...wehr.verhau } }) };
}

const weich = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Weiches Minimum: `k` Meter Ausrundung am Schnitt zweier Flächen. */
const wmin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; };
const wmax = (a: number, b: number, k: number) => -wmin(-a, -b, k);
/** Von der Wasserlinie aus gemessen steigt das Ufer hier im Mittel 1 : 2,5. */
const UFERNEIGUNG = 2.5;
/** So weit läuft der Pegel des Arms vor dem Becken auf den Stauspiegel ein. */
const EINLAUF = 3;

export type Wehrprofil = NonNullable<ReturnType<NonNullable<ReturnType<typeof baueWehrbett>>['profil']>> & { becken?: boolean; sturz?: number };

/** `spiegel`: Höhe des gestauten Wassers in Spielmetern; `grund` und `arm`: das Feld und die Bacharme ohne Becken. */
export function baueStaubecken(plan: Beckenplan, spiegel: number, grund: (x: number, z: number) => number, arm: (x: number, z: number) => Wehrprofil | undefined, /** D1367: Wassertiefe ohne Becken. */ altTiefe?: (x: number, z: number) => number) {
  const S = spiegel, U = plan.umriss, D = plan.damm, R = plan.rinne, B = plan.bank, W = plan.wende;
  const alle = [...U, ...D.linie], rahmen = [0, 1].map(i => [Math.floor(Math.min(...alle.map(p => p[i]))) - 5, Math.ceil(Math.max(...alle.map(p => p[i]))) + 5]);

  /** Abstand zum Rand auf dem Ufer, innen positiv. */
  function ufer(x: number, z: number): number {
    let d = Infinity, drin = false;
    for (let i = 0, j = U.length - 1; i < U.length; j = i++) {
      const [ax, az] = U[j], [bx, bz] = U[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) drin = !drin;
    }
    return drin ? d : -d;
  }

  // Der Riegel. `ab` ist der Abstand zur Kronenlinie, stromab positiv; die Linie läuft von Süden nach Norden.
  function riegel(x: number, z: number): { ab: number; hoch: number; scharte: number } | undefined {
    let best = Infinity, ab = 0, laengs = 0, summe = 0;
    for (let i = 1; i < D.linie.length; i++) {
      const [ax, az] = D.linie[i - 1], [bx, bz] = D.linie[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l)));
      const w = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (w < best) { best = w; laengs = summe + t * l; ab = ((x - ax) * -dz + (z - az) * dx) / l; }
      summe += l;
    }
    const weit = Math.max(0, best - D.halb), fall = weit / (ab < 0 ? D.vorn : D.hinten);
    if (fall > (D.fuss ?? 3)) return;
    // Die Scharte folgt dem Bett ihres Arms den Hang hinab, sonst liefe das Wasser am Fuss gegen Holz.
    let scharte = 0, sohle = 0; const p = D.scharten.length ? arm(x, z) : undefined;
    for (const s of D.scharten) { const g = 1 - weich(s.halb, s.halb + .9, p && s.nord !== undefined && p.nord === s.nord ? Math.abs(p.u - p.mitte) : Math.hypot(z - s.ort[1], Math.min(0, x - s.ort[0]))); if (g > scharte) { scharte = g; sohle = s.tiefe; } }
    const feld = D.schwellen?.find(s => Math.abs(z - s.z) < s.halb); if (feld) return { ab: Math.sign(ab) * best, hoch: S - feld.tiefe - fall, scharte: 1 };
    // Gestapeltes Holz liegt nie gleich hoch.
    const krone = D.krone + .10 * Math.sin(laengs * 1.7 + .6) + .06 * Math.sin(laengs * 4.1), rau = .05 * Math.sin(3.3 * x + 1.2 * z) * Math.sin(2.1 * z - .8 * x);
    return { ab: Math.sign(ab) * best, hoch: S + mix(krone, -sohle, scharte) - fall + rau * (1 - scharte * .7), scharte };
  }

  const zulauf = (p: Wehrprofil) => (p.nord ? plan.zulauf.nord : plan.zulauf.sued);
  /** Wie weit ein Ort im gestauten Becken liegt; draussen, hinter der Krone und in den Zuläufen negativ. */
  function innen(x: number, z: number): number {
    const p = arm(x, z), r = riegel(x, z), d = Math.min(ufer(x, z), r ? -r.ab : plan.wehr ? /* Die Mauer ist schmaler als der Umriss: Hinter ihr steht kein Wasser. */ -riegelnah(x, z)! : 9);
    return p && x < zulauf(p) + 3 ? Math.min(d, x - zulauf(p)) : d;
  }

  const [ax, az] = R.von, [bx, bz] = R.bis, lang = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / lang, tz = (bz - az) / lang;
  const welle = R.welle ?? 0, mx = (ax + bx) / 2, mz = (az + bz) / 2, halb = lang / 2;
  /** Längs und quer zur Rinne; quer positiv zur Kiesbank. */
  const lokal = (x: number, z: number): Ort => [(x - mx) * tx + (z - mz) * tz, ((x - mx) * -tz + (z - mz) * tx) * B.seite];

  /** D1368: Kein Kolk ist ein Kreis. */
  function unrund(x: number, z: number): number { if (!B.boesch) return 0; const w = Math.atan2(z - W.ort[1], x - W.ort[0]); return .55 * Math.sin(2 * w + .7) + .4 * Math.sin(3 * w - 1) + .22 * Math.sin(7 * w); }
  /** Tiefe von Rinne und Kolk unter dem Spiegel; 0 heisst: hier hat er nicht gewühlt. */
  function rinne(l: number, q: number, x: number, z: number): number {
    const ende = weich(halb - 3.2, halb + .4, Math.abs(l));
    // Zur Bank hin hält ein Saum aus Stämmen und Schlamm die Kante steil, gegenüber läuft der Grund flach aus.
    const quer = q > 0 ? 1 - Math.max(0, Math.min(1, (q - R.sohle) / (R.kante - R.sohle))) : 1 - weich(R.sohle, R.hang, -q);
    const kolk = Math.min(W.tiefe * (1 - weich(W.radius, W.radius + W.saum, Math.hypot(x - W.ort[0], z - W.ort[1]) + unrund(x, z))), q > 0 ? R.tiefe * quer : R.tiefe);
    return Math.max(kolk, R.tiefe * (1 - ende) * quer * (1 - .05 * Math.sin(l * 1.9) * Math.sin(q * 2.3 + 1)));
  }
  /** Anteil der Kiesbank und ihre Wassertiefe. */
  function bank(l: number, q: number): { anteil: number; tiefe: number } | undefined {
    if (B.boesch) {
      const lw = l + .9 * Math.sin(q * .7 + .5) + .4 * Math.sin(q * 1.9), a = -halb - B.hinter, e = halb + B.vor, t = Math.max(0, Math.min(1, (q - R.kante) / B.breit));
      const fall = Math.hypot(Math.max(0, a - lw, lw - e), Math.max(0, q - R.kante - B.breit)) / B.boesch + Math.max(0, R.kante - q) * R.tiefe / (R.kante - R.sohle);
      return fall > R.tiefe ? undefined : { anteil: 1, tiefe: mix(B.tief, B.flach, t) + fall + .05 * Math.sin(l * 1.3 + q * .6) * Math.sin(q * 1.1 - l * .5) };
    }
    const laengs = weich(-halb - B.hinter - 1.6, -halb - B.hinter, l) * (1 - weich(halb + B.vor, halb + B.vor + 1.6, l)), quer = weich(R.kante - .75, R.kante + .05, q) * (1 - weich(R.kante + B.breit, R.kante + B.breit + 1.8, q));
    if (laengs * quer <= 0) return;
    const t = Math.max(0, Math.min(1, (q - R.kante) / B.breit)), kies = .025 * Math.sin(l * 2.7 + q) * Math.sin(q * 3.1 - l * .6);
    return { anteil: laengs * quer, tiefe: mix(B.tief, B.flach, t) + kies };
  }

  function forme(x: number, z: number, alt: number): number {
    if (x < rahmen[0][0] || x > rahmen[0][1] || z < rahmen[1][0] || z > rahmen[1][1]) return alt;
    let b = alt; const d = innen(x, z);
    if (d > 0) {
      const [l, q0] = lokal(x, z), q = q0 + welle * (Math.sin(l * .85 + .4) + .5 * Math.sin(l * 2.3 + 1.1)), t = rinne(l, q, x, z), k = bank(l, q), sanft = weich(0, 1.5, d);
      if (plan.schlick !== undefined && plan.auslauf && !((altTiefe?.(x, z) ?? 0) > .02)) b = mix(b, wmax(b, S - plan.auslauf.tiefe + plan.schlick + .05 * Math.sin(x * .8 + z * .5) * Math.sin(z * .9 - x * .3), .3), sanft);
      if (k) b = B.boesch ? mix(b, wmax(b, S - k.tiefe, .5), sanft) : mix(b, S - k.tiefe, k.anteil * sanft);
      if (t > .02) b = mix(b, wmin(b, S - t, B.boesch ? .5 : .16), sanft);
    }
    const r = riegel(x, z);
    return r && r.hoch > b ? r.hoch : b;
  }
  const inRahmen = (x: number, z: number, r = 0) => x + r >= rahmen[0][0] && x - r <= rahmen[0][1] && z + r >= rahmen[1][0] && z - r <= rahmen[1][1];

  /** Pegel eines Arms ausserhalb des Beckens: läuft davor auf den Stauspiegel ein und stürzt hinter der Scharte ab. */
  function armspiegel(x: number, z: number, p: Wehrprofil): { pegel: number; sturz: number } {
    const xe = zulauf(p);
    if (x <= xe) return { pegel: mix(p.pegel, S, weich(xe - EINLAUF, xe, x)), sturz: 0 };
    const r = riegel(x, z), ab = r?.ab ?? 9;
    if (ab <= 0) return { pegel: S, sturz: 0 };
    const frei = S - Math.max(0, ab - D.halb) / D.hinten;
    return frei > p.pegel ? { pegel: frei, sturz: weich(.1, .8, ab) } : { pegel: p.pegel, sturz: 1 - weich(0, 1.2, p.pegel - frei) };
  }

  function hoehe(x: number, z: number): number {
    const alt = grund(x, z);
    if (!inRahmen(x, z)) return alt;
    const p = arm(x, z);
    // Vor dem Becken hebt oder senkt sich das Bett mit dem Pegel, die Wassertiefe bleibt.
    const mit = p && x <= zulauf(p) ? (armspiegel(x, z, p).pegel - p.pegel) * p.gewicht : 0;
    return forme(x, z, alt + mit);
  }

  function profil(x: number, z: number): Wehrprofil | undefined {
    const p = arm(x, z);
    if (!inRahmen(x, z)) return p;
    const d = innen(x, z), r = riegel(x, z), auf = r ? weich(-.05, .1, r.hoch - grund(x, z)) : 0, damm = auf > .3;
    if (d <= 0) {
      if (p) {
        const a = armspiegel(x, z, p);
        if (a.pegel === p.pegel && !damm) return p;
        const boden = damm ? hoehe(x, z) : p.boden + (x <= zulauf(p) ? a.pegel - p.pegel : 0);
        return { ...p, pegel: a.pegel, sturz: a.sturz, boden, gewicht: Math.max(auf, p.gewicht), rand: damm ? (boden - a.pegel) * UFERNEIGUNG : p.rand };
      }
      if (!damm) return;
    }
    // Zum trockenen Ufer hin klingt alles aus, an den Zuläufen und an der Krone geht es ohne Absatz in Arm und Riegel über.
    const boden = hoehe(x, z), g = Math.max(auf, p?.gewicht ?? 0, weich(0, 1.2, Math.min(ufer(x, z), r ? -r.ab : 9)));
    return { pegel: S, boden, gewicht: g, einfluss: Math.max(p?.einfluss ?? 0, g), mitte: 0, halb: 2, rand: Math.max(-4, Math.min(4, (boden - S) * UFERNEIGUNG)), nord: p?.nord ?? false, u: z < mz ? -9 : 9, becken: d > 0 };
  }

  const muendung = (nord: boolean): Ort => { let ort: Ort = nord ? R.bis : R.von; const x = nord ? plan.zulauf.nord : plan.zulauf.sued; for (let z = rahmen[1][0], nah = 9; z < rahmen[1][1]; z += .25) { const p = arm(x, z); if (p && p.nord === nord && Math.abs(p.u) < nah) { nah = Math.abs(p.u); ort = [x, z]; } } return ort; };
  const einlass = plan.einlass ?? muendung(false), einlassNord = plan.einlass ?? muendung(true);
  // Ein Meterraster sagt schnell, wo das Becken überhaupt wirkt; nur dort wird der Boden fein geteilt.
  const nx = Math.ceil(rahmen[0][1] - rahmen[0][0]), nz = Math.ceil(rahmen[1][1] - rahmen[1][0]), naehe = new Float32Array(nx * nz);
  // Mitte und Ecken jeder Zelle: Ein schmaler Bachrand oder ein Ausläufer des Riegels trifft die Mitte allein nicht.
  const STELLEN = [[0, 0], [-.5, -.5], [-.5, .5], [.5, -.5], [.5, .5]], wirkt = (x: number, z: number) => { const p = arm(x, z), r = riegel(x, z); return !!r && r.hoch > grund(x, z) || !!p && Math.abs(x - zulauf(p) + EINLAUF / 2) < EINLAUF / 2 + 1; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = rahmen[0][0] + i + .5, z = rahmen[1][0] + j + .5; naehe[j * nx + i] = Math.max(innen(x, z), STELLEN.some(([a, b]) => wirkt(x + a, z + b)) ? 0 : -9); }
  function umfasst(x: number, z: number, r: number): boolean {
    if (!inRahmen(x, z, r)) return false;
    if (r > 4) return true;
    const i = Math.max(0, Math.min(nx - 1, Math.floor(x - rahmen[0][0]))), j = Math.max(0, Math.min(nz - 1, Math.floor(z - rahmen[1][0])));
    return naehe[j * nx + i] > -r - 1.2;
  }

  /** D1367: So viele Meter kann das Wasser hier fallen, bis der alte Bach es wieder trägt; hinter dem Riegel, bis der Überlauf versiegt. */
  function senkbar(x: number, z: number): number {
    if (!inRahmen(x, z)) return 0;
    if (innen(x, z) > 0) { const t = altTiefe?.(x, z) ?? 0; return t > .02 ? Math.max(0, S - grund(x, z) - t) : 99; }
    // D1821: Auf der Schwelle im Durchlass steht dasselbe Wasser wie davor; es blieb sonst als Säule stehen, wenn der See leer war.
    const p = arm(x, z); return p ? Math.max(0, armspiegel(x, z, p).pegel - p.pegel) : riegel(x, z) ? 99 : 0;
  }

  return {
    senkbar,
    /** D1367: Um so viel liegt das Wasser hier unter seinem Stand vor dem Sieg. */
    gefallen: (x: number, z: number) => (plan.auslauf && FLUTPEGEL[1] > 0 ? Math.min(FLUTPEGEL[1], senkbar(x, z)) : 0),
    spiegel: S, plan, hoehe, profil, innen, lokal, riegel, umfasst,
    /** Mündung des Südarms: von dort kommt das Wasser, dorthin zeigt der Kopf. */
    einlass,
    /** Unter Wasser oder unter dem Riegel: Hier steht nichts mehr, was trockenen Fuss braucht. */
    nimmt: (x: number, z: number) => { if (!umfasst(x, z, 0)) return false; const r = riegel(x, z), h = hoehe(x, z); return innen(x, z) > 0 && h < S - .02 || !!r && r.hoch > grund(x, z) + .05; },
    /** D1366: Unter dem Riegel. Bei der Flut stehen Bäume im Wasser, aber keiner im verkeilten Holz. */
    unterRiegel: (x: number, z: number) => { const r = riegel(x, z); return !!r && r.hoch > grund(x, z) + .05; },
    /** Wassertiefe im Becken; `undefined` ausserhalb. */
    tiefe: (x: number, z: number) => (inRahmen(x, z) && innen(x, z) > 0 ? Math.max(0, S - hoehe(x, z)) : undefined),
    /**
     * Die Wasserfläche als Zellen: je Ecke x, z, Tiefe, Drift und Weg längs der Rinne (für die Wellen). Der Zug geht von den Zuläufen zu den Scharten,
     * in der Mitte steht das Wasser fast.
     */
    zellen(x0: number, z0: number, x1: number, z1: number, schritt: number, boden: (x: number, z: number) => number, schreibe: (x: number, z: number, tiefe: number, vx: number, vz: number, laengs: number, trueb: number, stau: number) => void) {
      const a0 = rahmen[0][0], b0 = rahmen[1][0], iA = Math.max(0, Math.floor((x0 - a0) / schritt)), iB = Math.ceil((Math.min(x1, rahmen[0][1]) - a0) / schritt), jA = Math.max(0, Math.floor((z0 - b0) / schritt)), jB = Math.ceil((Math.min(z1, rahmen[1][1]) - b0) / schritt);
      const merke = new Map<number, number>(), t = (i: number, j: number) => { const k = j * 4096 + i; let w = merke.get(k); if (w === undefined) merke.set(k, w = S - boden(a0 + i * schritt, b0 + j * schritt)); return w; };
      for (let j = jA; j < jB; j++) for (let i = iA; i < iB; i++) {
        const cx = a0 + (i + .5) * schritt, cz = b0 + (j + .5) * schritt;
        if (cx < x0 || cx >= x1 || cz < z0 || cz >= z1 || innen(cx, cz) <= 0) continue;
        if (Math.max(t(i, j), t(i + 1, j), t(i, j + 1), t(i + 1, j + 1)) <= 0) continue;
        for (const [u, v] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) { const x = a0 + (i + u) * schritt, z = b0 + (j + v) * schritt, [vx, vz] = drift(x, z); schreibe(x, z, Math.max(.005, t(i + u, j + v)), vx, vz, x * tx + z * tz, trueb(x, z), stau(x, z)); }
      }
    },
  };

  /** D1314: Er wühlt den Grund auf. Klar ist nur, was gerade aus den Armen einläuft; über sechs Meter mischt es sich ein. */
  function trueb(x: number, z: number): number { return plan.einlass ? 1 : Math.min(...[einlass, einlassNord].map(e => weich(.5, 6.5, Math.hypot(x - e[0], z - e[1])))); }

  /** D1367: Vor dem Verhau staut sich, was das Wasser trägt: Schaum, Laub, Rinde. */
  function stau(x: number, z: number): number { const r = plan.verhau && riegelnah(x, z); return r === undefined ? 0 : weich(-(plan.verhau!.tief + 5), -(plan.verhau!.tief - 1.5), r); }
  function riegelnah(x: number, z: number): number | undefined { const [a, b] = D.linie, dx = b[0] - a[0], dz = b[1] - a[1]; return ((x - a[0]) * -dz + (z - a[1]) * dx) / Math.hypot(dx, dz); }

  function drift(x: number, z: number): Ort {
    if (PHYSIK_AKTIV && plan.verhau) return [PHYSIK.flutOst, -PHYSIK.flutNord];
    let vx = .045, vz = -.02;
    for (const s of D.scharten) { if (s.nord === undefined) continue; const dx = s.ort[0] - x, dz = s.ort[1] - z, w = Math.hypot(dx, dz) + .4, k = .42 * Math.exp(-w / 2.2) / w; vx += dx * k; vz += dz * k; }
    const [e] = R.von; if (x < e) vx += .16 * Math.exp((PHYSIK_AKTIV ? Math.min(0,plan.zulauf.sued - x) : plan.zulauf.sued - x) / 2.5);
    return [vx, vz];
  }
}
export type Staubecken = ReturnType<typeof baueStaubecken>;
