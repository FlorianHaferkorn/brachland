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

/**
 * Meter und Sekunden. Er geht an, wenn sie weiter als `weit` ist, und kommt bei `halt` zum Stehen. D856: Anlaufen, Bremsen (m/s²)
 * und Drehen (rad/s) haben Grenzen; vorher sprang das Tempo mit jedem Spurpunkt um 3 m/s, und er kehrte in einem Bild um.
 */
export const BEGLEITER = {
  halt: 12, weit: 14, tempo: 11, spur: 1, schleife: 2, antritt: 7, bremse: 8, dreht: 5,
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

/** Dreht um höchstens `dreht` je Sekunde. Liefert den Winkel, der noch fehlt. */
function wende(b: Begleiter, blick: number, dt: number): number {
  const ab = Math.atan2(Math.sin(blick - b.blick), Math.cos(blick - b.blick));
  b.blick += Math.sign(ab) * Math.min(Math.abs(ab), BEGLEITER.dreht * dt);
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

/** Ein Schritt. `sx`/`sz`: die Spielfigur. */
export function folge(b: Begleiter, sx: number, sz: number, dt: number): void {
  merke(b, sx, sz);
  if (dt <= 0) return;
  const abstand = Math.hypot(sx - b.x, sz - b.z), steht = b.tempo === 0;
  if (steht && abstand <= BEGLEITER.weit) return;
  // Kommt die Spur später wieder bei ihm vorbei (er stand vor ihr), beginnt er dort statt zurückzulaufen. Nur bei echtem
  // Umweg: Sonst schnitte er jede scharfe Ecke bis 0,8 m neben der Spur ab, und dort ist das Gelände ungeprüft.
  let weg = 0, ab = 0, vx = b.x, vz = b.z;
  b.spur.forEach(([px, pz], i) => {
    const d = Math.hypot(px - b.x, pz - b.z); weg += Math.hypot(px - vx, pz - vz); vx = px; vz = pz;
    if (d < BEGLEITER.schleife && weg > 1.5 * d) ab = i;
  });
  b.spur.splice(0, ab);
  // Je weiter zurück, desto schneller: Trab, dann Galopp, immer so, dass er vor ihr noch zum Stehen kommt.
  const voraus = spurVoraus(b, sx, sz, 1 + b.tempo * 0.2);
  lenke(b, voraus.x, voraus.z, Math.min(BEGLEITER.tempo, bremstempo(Math.min(voraus.rest, abstand) - BEGLEITER.halt)), dt);
  rueckeVor(b, dt);
}

/**
 * D798: Vom Ende des Kampfs bis zu seinem Platz am Bach. `folgt`: auf der Spur der Spielfigur. `zumPlatz`: Sie ist bei
 * der Magd, er geht das letzte Stück allein. `steht`: angekommen, ab hier gilt der feste Platz des Stücks.
 */
export const ANKUNFT = { naheZiel: 25, verloren: 60, gang: 1.4 } as const;
export type Begleitphase = 'folgt' | 'zumPlatz' | 'steht';
export interface Begleitumstand {
  spieler: readonly [number, number];
  /** Wohin sie unterwegs ist (die Magd). */
  ziel: readonly [number, number];
  /** Sein Platz am Bach. */
  platz: readonly [number, number]; blick: number;
  /** Ist einer der beiden Orte, sein jetziger oder sein Platz, im Bild? Vor ihren Augen springt er nicht. */
  zuSehen: boolean;
  /** Sie kämpft: Er wartet. */
  ruht?: boolean;
}

export function begleitschritt(b: Begleiter, phase: Begleitphase, u: Begleitumstand, dt: number): Begleitphase {
  const [sx, sz] = u.spieler, [px, pz] = u.platz;
  const da = (): Begleitphase => { b.x = px; b.z = pz; b.blick = u.blick; b.tempo = 0; b.spur = []; return 'steht'; };
  if (phase === 'steht') return da();
  if (!u.zuSehen && Math.hypot(sx - b.x, sz - b.z) > ANKUNFT.verloren) return da();
  if (u.ruht) { lenke(b, b.x, b.z, 0, dt); rueckeVor(b, dt); return phase; }
  if (phase === 'folgt') {
    if (Math.hypot(sx - u.ziel[0], sz - u.ziel[1]) >= ANKUNFT.naheZiel) { folge(b, sx, sz, dt); return 'folgt'; }
    b.spur = [];
  }
  const dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
  // Am Platz bleibt er stehen und wendet sich dann erst um.
  if (d < 1e-6) { b.x = px; b.z = pz; lenke(b, px, pz, 0, dt); return Math.abs(wende(b, u.blick, dt * 0.5)) < 0.02 && b.tempo === 0 ? da() : 'zumPlatz'; }
  lenke(b, px, pz, Math.min(ANKUNFT.gang, Math.max(0.1, bremstempo(d))), dt);
  const weg = Math.min(d, b.tempo * dt);
  b.x += dx / d * weg; b.z += dz / d * weg;
  return 'zumPlatz';
}
