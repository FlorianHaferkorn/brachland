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
  let weg = Math.min(b.tempo * dt, abstand - BEGLEITER.nah);
  while (weg > 1e-9 && b.spur.length) {
    const [px, pz] = b.spur[0], dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
    if (d > 1e-9) b.blick = Math.atan2(-dx, -dz); // wie `blickAuf`: 0 schaut nach -Z
    if (d <= weg) { b.x = px; b.z = pz; weg -= d; b.spur.shift(); }
    else { b.x += dx / d * weg; b.z += dz / d * weg; weg = 0; }
  }
}
