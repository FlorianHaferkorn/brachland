/**
 * D792: Nachgehen — der gereinigte Wolf folgt der Spielfigur von der Felsmulde bis zum Bach.
 *
 * Er läuft die **Spur** der Spielerin ab, keinen eigenen Weg: Wo er geht, ist sie gegangen, also ist es
 * begehbar, ohne Wegsuche. Er bleibt hinter ihr, stehen, wenn sie steht, und kürzt ab, wenn sie umkehrt.
 * Renderfrei; die Szene setzt Lage und Blick auf das Tier.
 *
 * Abweichung (D398): Sprünge und Schwimmstrecken der Spielerin geht er als Gang über die Spur nach — für
 * die Strecke zum Bach kommen keine vor; anderswo braucht er eine Prüfung des Geländes.
 */

/** Meter und Sekunden. `nah`/`weit`: Er geht an, wenn sie weiter als `weit` ist, und steht ab `halt`. */
export const BEGLEITER = {
  nah: 12, halt: 14, weit: 17, tempo: 11, gang: 1.4, je: 3, spur: 1, schleife: 2,
} as const;

export interface Begleiter {
  x: number; z: number; blick: number;
  /** Gerade gefahrenes Tempo (m/s), für Gangart und Clip. */
  tempo: number;
  /** Die noch nicht abgelaufene Spur der Spielerin, ältester Punkt zuerst. */
  spur: [number, number][];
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

/** Weglänge vom Tier entlang der Spur. */
function rest(b: Begleiter): number {
  let x = b.x, z = b.z, weg = 0;
  for (const [px, pz] of b.spur) { weg += Math.hypot(px - x, pz - z); x = px; z = pz; }
  return weg;
}

/** `weg` Meter auf der Spur vorwärts. */
function laufe(b: Begleiter, weg: number): void {
  while (weg > 1e-9 && b.spur.length) {
    const [px, pz] = b.spur[0], dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
    if (d > 1e-9) b.blick = Math.atan2(-dx, -dz); // wie `blickAuf`: 0 schaut nach -Z
    if (d <= weg) { b.x = px; b.z = pz; weg -= d; b.spur.shift(); }
    else { b.x += dx / d * weg; b.z += dz / d * weg; weg = 0; }
  }
}

/** Ein Schritt. `sx`/`sz`: die Spielfigur. */
export function folge(b: Begleiter, sx: number, sz: number, dt: number): void {
  merke(b, sx, sz);
  const abstand = Math.hypot(sx - b.x, sz - b.z);
  const geht = abstand > (b.tempo > 0 ? BEGLEITER.halt : BEGLEITER.weit);
  if (!geht || dt <= 0) { b.tempo = 0; return; }
  // Je weiter zurück, desto schneller: Trab, dann Galopp — höchstens so schnell, wie sie rennt.
  b.tempo = Math.min(BEGLEITER.tempo, BEGLEITER.gang + Math.max(0, rest(b) - BEGLEITER.halt - 1) * BEGLEITER.je);
  // Kommt die Spur später wieder bei ihm vorbei (er stand vor ihr), beginnt er dort statt zurückzulaufen.
  for (let i = b.spur.length - 1; i > 0; i--) {
    if (Math.hypot(b.spur[i][0] - b.x, b.spur[i][1] - b.z) < BEGLEITER.schleife) { b.spur.splice(0, i); break; }
  }
  laufe(b, Math.min(b.tempo * dt, abstand - BEGLEITER.nah));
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
  if (u.ruht) { b.tempo = 0; return phase; }
  if (phase === 'folgt') {
    if (!amZiel) { folge(b, sx, sz, dt); return 'folgt'; }
    einbiegen();
  }
  const weit = rest(b);
  b.tempo = weit > ANKUNFT.verloren ? BEGLEITER.tempo : weit > ANKUNFT.gangAb ? ANKUNFT.trab : ANKUNFT.gang;
  const weg = b.tempo * dt;
  if (weit <= Math.max(weg, 0.05)) return da();
  laufe(b, weg);
  return 'zumPlatz';
}
