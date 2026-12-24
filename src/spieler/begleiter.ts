/**
 * D792: Nachgehen — der gereinigte Wolf folgt der Spielfigur von der Felsmulde bis zum Bach.
 *
 * Er läuft die **Spur** der Spielerin ab, keinen eigenen Weg: Wo er geht, ist sie gegangen, also ist es
 * begehbar. Eine Wegsuche braucht er nur bis zu ihrer Spur, falls eine Mauer dazwischen liegt (D1044). Er bleibt hinter ihr, stehen, wenn sie steht, und kürzt ab, wenn sie umkehrt.
 * Renderfrei; die Szene setzt Lage und Blick auf das Tier.
 *
 * Abweichung (D398): Sprünge und Schwimmstrecken der Spielerin geht er als Gang über die Spur nach — für
 * die Strecke zum Bach kommen keine vor; anderswo braucht er eine Prüfung des Geländes.
 */

/**
 * Meter und Sekunden. Er geht an, wenn sie weiter als `weit` ist, und kommt bei `halt` zum Stehen. D856: Anlaufen, Bremsen (m/s²)
 * und Drehen (rad/s) haben Grenzen; vorher sprang das Tempo mit jedem Spurpunkt um 3 m/s, und er kehrte in einem Bild um.
 * D963: Im Lauf dreht er nur so schnell, wie es die Fliehkraft zulässt (`quer`, m/s²). Abweichung (D398): 16 sind 1,6 g, ein
 * Wolf hält wohl eher 1 g. Mit 1 g fiele er hinter einer rennenden Spielerin an jeder scharfen Ecke 5 bis 9 m zurück.
 */
export const BEGLEITER = {
  halt: 12, weit: 14, tempo: 11, spur: 1, schleife: 2, antritt: 7, bremse: 8, dreht: 4, quer: 16,
} as const;

export interface Begleiter {
  x: number; z: number; blick: number;
  /** Gerade gefahrenes Tempo (m/s), für Gangart und Clip. */
  tempo: number;
  /** Die noch nicht abgelaufene Spur der Spielerin, ältester Punkt zuerst. */
  spur: [number, number][];
  /** D1044: Der Spurpunkt, bis zu dem der Weg schon geprüft ist. */
  geprueft?: [number, number];
}

/** D1044: Wie tief ein Punkt in Mauer, Fels oder Stamm steckt (m), 0 = frei. */
export type Enge = (x: number, z: number) => number;
/** Bis `tief` streift er etwas nur; gesucht wird auf einem Gitter aus `zelle` Metern bis `weit` Meter um ihn herum. */
const UMWEG = { tief: 0.15, zelle: 0.5, weit: 14 } as const;

/** Liegt auf der Geraden etwas im Weg? */
function versperrt(ax: number, az: number, bx: number, bz: number, eng: Enge): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
  for (let i = 1; i < n; i++) if (eng(ax + (bx - ax) * i / n, az + (bz - az) * i / n) > UMWEG.tief) return true;
  return false;
}

/** Der kürzeste Weg um das Hindernis, ohne die beiden Enden; `null`, wenn es in der Nähe keinen gibt. */
export function umweg(ax: number, az: number, bx: number, bz: number, eng: Enge): [number, number][] | null {
  const r = UMWEG.zelle, n = Math.ceil(UMWEG.weit / r), breit = 2 * n + 1, von = new Int32Array(breit * breit).fill(-1), start = n * breit + n;
  let rand = [start]; von[start] = start;
  while (rand.length) {
    const neu: number[] = [];
    for (const k of rand) {
      const i = Math.floor(k / breit), j = k % breit, x = ax + (i - n) * r, z = az + (j - n) * r;
      if (Math.hypot(x - bx, z - bz) < r && !versperrt(x, z, bx, bz, eng)) {
        const weg: [number, number][] = [];
        for (let q = k; q !== start; q = von[q]) weg.unshift([ax + (Math.floor(q / breit) - n) * r, az + (q % breit - n) * r]);
        return weg;
      }
      // Erst gerade, dann schräg: Bei gleicher Schrittzahl bleibt der Weg so ohne Zickzack.
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const I = i + di, J = j + dj, q = I * breit + J;
        if (I < 0 || J < 0 || I >= breit || J >= breit || von[q] !== -1) continue;
        if (eng(ax + (I - n) * r, az + (J - n) * r) > 0) von[q] = -2; else { von[q] = k; neu.push(q); }
      }
    }
    rand = neu;
  }
  return null;
}

export function neuerBegleiter(x: number, z: number, blick = 0): Begleiter {
  return { x, z, blick, tempo: 0, spur: [] };
}

/** Die Spur fortschreiben. Kommt sie an einen früheren Punkt zurück (Umkehr, Schleife), fällt der Umweg weg. */
function merke(b: Begleiter, x: number, z: number): void {
  const letzter = b.spur[b.spur.length - 1];
  if (letzter && Math.hypot(x - letzter[0], z - letzter[1]) < BEGLEITER.spur) return;
  for (let i = 0; i < b.spur.length - 3; i++) {
    if (Math.hypot(x - b.spur[i][0], z - b.spur[i][1]) < BEGLEITER.schleife) { b.spur.length = i + 1; break; }
  }
  b.spur.push([x, z]);
}

/** So weit schaut er auf der Spur voraus: Die Wende liegt dann je zur Hälfte vor und hinter der Ecke (D963). */
const vorblick = (b: Begleiter) => 0.6 + b.tempo * 0.1;

/** Weg vom Tier entlang der Spur bis zu ihr, und der Punkt, der darauf `weit` Meter voraus liegt. */
function spurVoraus(b: Begleiter, sx: number, sz: number, weit: number): { rest: number; x: number; z: number } {
  let x = b.x, z = b.z, rest = 0, vx = sx, vz = sz;
  for (const [px, pz] of [...b.spur, [sx, sz]]) {
    const d = Math.hypot(px - x, pz - z);
    if (rest < weit && rest + d >= weit) { const u = (weit - rest) / d; vx = x + (px - x) * u; vz = z + (pz - z) * u; }
    rest += d; x = px; z = pz;
  }
  return { rest, x: vx, z: vz };
}

/** Tempo, aus dem er auf `weg` Metern noch zum Stehen kommt. */
const bremstempo = (weg: number) => Math.sqrt(2 * BEGLEITER.bremse * Math.max(0, weg));

/** Dreht um höchstens `dreht` je Sekunde, im Lauf langsamer (`quer`). Liefert den Winkel, der noch fehlt. */
function wende(b: Begleiter, blick: number, dt: number): number {
  const ab = Math.atan2(Math.sin(blick - b.blick), Math.cos(blick - b.blick));
  b.blick += Math.sign(ab) * Math.min(Math.abs(ab), Math.min(BEGLEITER.dreht, BEGLEITER.quer / Math.max(b.tempo, 0.1)) * dt);
  return ab;
}

/** Wendet zum Punkt und nähert das Tempo an `soll` an. Quer zu sich läuft er nicht: erst drehen, dann los. */
function lenke(b: Begleiter, x: number, z: number, soll: number, dt: number): void {
  // 0 schaut nach -Z, wie `blickAuf`.
  const ab = soll > 0 && Math.hypot(b.x - x, b.z - z) > 0.05 ? wende(b, Math.atan2(b.x - x, b.z - z), dt) : 0;
  const ziel = soll * Math.max(0, Math.cos(ab)) ** 2;
  b.tempo += Math.max(-BEGLEITER.bremse * dt, Math.min(BEGLEITER.antritt * dt, ziel - b.tempo));
}

/** Rückt auf der Spur weiter. */
function rueckeVor(b: Begleiter, dt: number): void {
  let weg = b.tempo * dt;
  while (weg > 1e-9 && b.spur.length) {
    const [px, pz] = b.spur[0], dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
    if (d <= weg) { b.x = px; b.z = pz; weg -= d; b.spur.shift(); }
    else { b.x += dx / d * weg; b.z += dz / d * weg; weg = 0; }
  }
}

/** Ein Schritt. `sx`/`sz`: die Spielfigur. Mit `eng` geht er um Hindernisse herum, die zwischen ihm und ihrer Spur liegen (D1044). */
export function folge(b: Begleiter, sx: number, sz: number, dt: number, eng?: Enge): void {
  merke(b, sx, sz);
  if (dt <= 0) return;
  const abstand = Math.hypot(sx - b.x, sz - b.z), steht = b.tempo === 0;
  if (steht && abstand <= BEGLEITER.weit) return;
  // Kommt die Spur später wieder bei ihm vorbei (er stand vor ihr), beginnt er dort statt zurückzulaufen. Nur bei echtem
  // Umweg: Sonst schnitte er jede scharfe Ecke bis 0,8 m neben der Spur ab, und dort ist das Gelände ungeprüft.
  let weg = 0, ab = 0, vx = b.x, vz = b.z;
  b.spur.forEach(([px, pz], i) => {
    const d = Math.hypot(px - b.x, pz - b.z); weg += Math.hypot(px - vx, pz - vz); vx = px; vz = pz;
    if (d < BEGLEITER.schleife && weg > 1.5 * d && !(eng && versperrt(b.x, b.z, px, pz, eng))) ab = i;
  });
  b.spur.splice(0, ab);
  if (eng && b.spur.length && b.geprueft !== b.spur[0]) {
    const [px, pz] = b.spur[0];
    if (versperrt(b.x, b.z, px, pz, eng)) b.spur.unshift(...umweg(b.x, b.z, px, pz, eng) ?? []);
    b.geprueft = b.spur[0];
  }
  // Je weiter zurück, desto schneller: Trab, dann Galopp, immer so, dass er vor ihr noch zum Stehen kommt.
  const voraus = spurVoraus(b, sx, sz, vorblick(b));
  lenke(b, voraus.x, voraus.z, Math.min(BEGLEITER.tempo, bremstempo(Math.min(voraus.rest, abstand) - BEGLEITER.halt)), dt);
  rueckeVor(b, dt);
}

/**
 * D798: Vom Ende des Kampfs bis zu seinem Platz am Bach. `folgt`: auf der Spur der Spielfigur. `zumPlatz`: Sie ist bei
 * der Magd, er geht das letzte Stück allein. `steht`: angekommen, ab hier gilt der feste Platz des Stücks.
 *
 * D873: Das letzte Stück ist ein fester Weg (`anweg`), um die Leute herum und nicht durch den Bach. Er trabt und geht
 * erst die letzten `gangAb` Meter im Schritt. Wen er verloren hat, den holt er außer Sicht ein: Ist sein Platz gerade im
 * Bild, taucht er am Anfang dieses Wegs auf und kommt gelaufen. So wartet an der Übergabe niemand länger als ein paar Sekunden.
 */
export const ANKUNFT = { naheZiel: 25, verloren: 60, gang: 1.4, trab: 2.8, gangAb: 8, beiseite: 1.6 } as const;
export type Begleitphase = 'folgt' | 'zumPlatz' | 'steht';
type Punkt = readonly [number, number];
export interface Begleitumstand {
  spieler: Punkt;
  /** Wohin sie unterwegs ist (die Magd). */
  ziel: Punkt;
  /** Sein Platz am Bach. */
  platz: Punkt; blick: number;
  /** Die letzten Meter bis dorthin, der fernste Punkt zuerst, ohne den Platz selbst. */
  anweg: readonly Punkt[];
  /** Wo jetzt jemand steht. */
  leute: () => readonly Punkt[];
  /** Ist der Ort im Bild? Vor ihren Augen springt er nicht. */
  sieht: (x: number, z: number) => boolean;
  /** Sie kämpft: Er wartet. */
  ruht?: boolean;
  /** Mauern, Felsen und Stämme (D1044). */
  eng?: Enge;
}

function abstandZurStrecke(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / q));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}

/** Der Rest des Wegs von hier: so spät wie möglich in den `anweg` einbiegen, ohne an jemanden zu geraten. */
export function anmarsch(b: Pick<Begleiter, 'x' | 'z'>, u: Pick<Begleitumstand, 'anweg' | 'platz' | 'leute'>): [number, number][] {
  const ganz = [...u.anweg, u.platz].map(([x, z]): [number, number] => [x, z]), leute = u.leute();
  for (let i = ganz.length - 1; i > 0; i--) {
    if (leute.every(l => abstandZurStrecke(l, [b.x, b.z], ganz[i]) > ANKUNFT.beiseite)) return ganz.slice(i);
  }
  return ganz;
}

export function begleitschritt(b: Begleiter, phase: Begleitphase, u: Begleitumstand, dt: number): Begleitphase {
  const einbiegen = () => { b.spur = anmarsch(b, { ...u, leute: () => [...u.leute(), u.spieler] }); };
  const [sx, sz] = u.spieler, [px, pz] = u.platz;
  const da = (): Begleitphase => { b.x = px; b.z = pz; b.blick = u.blick; b.tempo = 0; b.spur = []; return 'steht'; };
  if (phase === 'steht') return da();
  const amZiel = Math.hypot(sx - u.ziel[0], sz - u.ziel[1]) < ANKUNFT.naheZiel;
  if (Math.hypot(sx - b.x, sz - b.z) > ANKUNFT.verloren && !u.sieht(b.x, b.z)) {
    if (!u.sieht(px, pz)) return da();
    const i = amZiel ? u.anweg.findIndex(([x, z]) => !u.sieht(x, z)) : -1;
    if (i >= 0) { [b.x, b.z] = u.anweg[i]; einbiegen(); phase = 'zumPlatz'; }
  }
  if (u.ruht) { lenke(b, b.x, b.z, 0, dt); rueckeVor(b, dt); return phase; }
  if (phase === 'folgt') {
    if (!amZiel) { folge(b, sx, sz, dt, u.eng); return 'folgt'; }
    einbiegen();
  }
  const voraus = spurVoraus(b, px, pz, vorblick(b)), weit = voraus.rest;
  // Am Platz bleibt er stehen und wendet sich dann erst um.
  if (weit < 1e-6) { b.x = px; b.z = pz; b.spur = []; lenke(b, px, pz, 0, dt); return Math.abs(wende(b, u.blick, dt * 0.5)) < 0.02 && b.tempo === 0 ? da() : 'zumPlatz'; }
  const gang = weit > ANKUNFT.verloren ? BEGLEITER.tempo : weit > ANKUNFT.gangAb ? ANKUNFT.trab : ANKUNFT.gang;
  lenke(b, voraus.x, voraus.z, Math.min(gang, Math.max(0.1, bremstempo(weit))), dt);
  rueckeVor(b, dt);
  return 'zumPlatz';
}
