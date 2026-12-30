type Punkt = readonly [number, number];

type Oeffnung = { art: string; x: number; z: number; nx: number; nz: number; halb: number; y: number };
/** D740: in Metern über der Schwelle im Antritt bzw. über der Fensterbank vor der Wand. */
export function antrittshoehen(q: Oeffnung, hoehe: (x: number, z: number) => number) {
  let hoch = -Infinity, tief = Infinity;
  for (const u of [-q.halb, 0, q.halb]) for (const v of q.art === 'tuer' ? [.12, .42, .72] : [.30]) {
    const y = hoehe(q.x - q.nz * u + q.nx * v, q.z + q.nx * u + q.nz * v);
    hoch = Math.max(hoch, y);
    tief = Math.min(tief, y);
  }
  return { ueberdeckung: hoch - q.y, luft: q.y - tief };
}

export function ueberdeckung(q: Oeffnung, hoehe: (x: number, z: number) => number) {
  return antrittshoehen(q, hoehe).ueberdeckung;
}

/** Das ganze Geschoss folgt dem bestehenden Eingang. Die Wandfüße bleiben
 * auf den bisherigen Fundamenthöhen. Ein Gefälle mit unpassender Schwelle
 * lässt sich erst mit einem vor Ort belegten Antritt lösen. */
export function hebungAmHaussitz(
  a: Punkt, b: Punkt, breite: number, schwelle: number, spielraum: number,
  hoeheAn: (x: number, z: number) => number,
  tiefsteFlaeche: (x: number, z: number) => number,
  frei: (x: number, z: number, abstand: number) => boolean,
): number {
  const laenge = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (laenge < breite + .6 || spielraum <= .25) return 0;
  const dx = (b[0] - a[0]) / laenge, dz = (b[1] - a[1]) / laenge;
  const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
  const lot = (u: number, v: number): Punkt => [cx + dx * u + dz * v, cz + dz * u - dx * v];
  const nah = [-breite / 2, 0, breite / 2].flatMap(u => [.12, .42, .72].map(abstand => ({
    punkt: lot(u, abstand), abstand,
  })));
  const vor = [1, 1.5].map(abstand => ({ punkt: lot(0, abstand), abstand }));
  const hoechste = Math.max(...nah.map(({ punkt }) => hoeheAn(...punkt)));
  // Toleranzen wie bei der Wahl der Türwand. Auch grobe Kacheln dürfen
  // talseitig keine neue hohe Kante unter der angehobenen Schwelle erzeugen.
  if (!Number.isFinite(hoechste) || hoechste - schwelle <= .25) return 0;
  const antritt = [...nah, ...vor];
  const tiefste = Math.min(...antritt.map(({ punkt }) => Math.min(hoeheAn(...punkt), tiefsteFlaeche(...punkt))));
  const ziel = Math.min(hoechste, tiefste + .18);
  if (!Number.isFinite(ziel) || hoechste - ziel > .07 || ziel - schwelle > spielraum) return 0;
  if (vor.some(({ punkt }) => hoeheAn(...punkt) - ziel > .18)) return 0;
  if (!antritt.every(({ punkt, abstand }) => frei(...punkt, abstand))) return 0;
  return ziel - schwelle;
}

/** In kartierten Gewässern bleibt der vorhandene Haussitz erhalten. */
export function trockenerHausrand(
  ring: readonly Punkt[], tiefeAn: (x: number, z: number) => number,
): boolean {
  for (let k = 0; k < ring.length - 1; k++) {
    const [x, z] = ring[k], [ex, ez] = ring[k + 1];
    const dx = ex - x, dz = ez - z, laenge = Math.hypot(dx, dz);
    if (!laenge) continue;
    const anzahl = Math.ceil(laenge / .5);
    for (let i = 0; i <= anzahl; i++) {
      const t = i / anzahl;
      const px = x + dx * t, pz = z + dz * t;
      if (tiefeAn(px, pz) > 0 || tiefeAn(px + dz / laenge * .35, pz - dx / laenge * .35) > 0) return false;
    }
  }
  return true;
}
