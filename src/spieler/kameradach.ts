/** D1508 · Die Untersicht sitzt je nach Neigung und Verfall unterschiedlich tief.
 * Deshalb kommen die Dreiecke aus dem fertigen Hausnetz, in Weltmetern. */
interface Hausnetz {
  getAttribute(name: string): { array: ArrayLike<number> } | undefined;
  index: { array: ArrayLike<number> } | null;
}

// Technische Aufteilung in 2-m-Zellen. Der Schlüssel folgt spieler/kollision.ts.
const zelle = (m: number) => Math.floor(m / 2);
const nummer = (x: number, z: number) => x * 100003 + z;
interface Gruppe { kachel: number; punkte: Float32Array; anfaenge: number[] }

/** Liegt der Punkt p höchstens r von der Kante vom Ursprung bis b entfernt? */
function anKante(px: number, py: number, pz: number, bx: number, by: number, bz: number, r2: number): boolean {
  const l2 = bx * bx + by * by + bz * bz;
  const t = l2 ? Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / l2)) : 0;
  return (px - t * bx) ** 2 + (py - t * by) ** 2 + (pz - t * bz) ** 2 <= r2;
}

/** Beidseitig. Liegt das Lot außerhalb des Dreiecks, zählt die nächste Kante samt Endpunkten. */
function anFlaeche(p: Float32Array, i: number, x: number, y: number, z: number, r: number): boolean {
  if (y + r < Math.min(p[i+1], p[i+4], p[i+7]) || y - r > Math.max(p[i+1], p[i+4], p[i+7])) return false;
  const px = x - p[i], py = y - p[i+1], pz = z - p[i+2];
  const bx = p[i+3] - p[i], by = p[i+4] - p[i+1], bz = p[i+5] - p[i+2];
  const cx = p[i+6] - p[i], cy = p[i+7] - p[i+1], cz = p[i+8] - p[i+2];
  const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
  const n2 = nx * nx + ny * ny + nz * nz, r2 = r * r;
  if ((px * nx + py * ny + pz * nz) ** 2 > r2 * n2) return false;
  // Baryzentrische Gewichte des Lots, jeweils noch mit |b × c|² multipliziert.
  const u = (py * cz - pz * cy) * nx + (pz * cx - px * cz) * ny + (px * cy - py * cx) * nz;
  const v = (by * pz - bz * py) * nx + (bz * px - bx * pz) * ny + (bx * py - by * px) * nz;
  return (n2 > 0 && u >= 0 && v >= 0 && u + v <= n2)
    || anKante(px, py, pz, bx, by, bz, r2)
    || anKante(px, py, pz, cx, cy, cz, r2)
    || anKante(px - bx, py - by, pz - bz, cx - bx, cy - by, cz - bz, r2);
}

export class Kameradach {
  private readonly raster = new Map<number, Gruppe[]>();
  private readonly kacheln = new Map<number, number[]>();

  /** Eine Kachel erneuern. Ein Überstand kann auch in die Nachbarkachel ragen. */
  erfasse(geometrie: Hausnetz | null, ix: number, iz: number): void {
    const kachel = nummer(ix, iz);
    const alt = this.kacheln.get(kachel);
    if (alt) {
      for (const id of alt) {
        const gruppen = this.raster.get(id)!;
        gruppen.splice(gruppen.findIndex(g => g.kachel === kachel), 1);
        if (!gruppen.length) this.raster.delete(id);
      }
      this.kacheln.delete(kachel);
    }

    const p = geometrie?.getAttribute('position')?.array;
    if (!p) return;
    const index = geometrie?.index?.array, rolle = geometrie?.getAttribute('rolle')?.array;
    const anzahl = index?.length ?? p.length / 3;
    const daten: number[] = [], zellen = new Map<number, number[]>();
    for (let i = 0; i < anzahl; i += 3) {
      const a = 3 * (index ? index[i] : i), b = 3 * (index ? index[i+1] : i+1), c = 3 * (index ? index[i+2] : i+2);
      // terrain.ts: 7 Blattkarte, 2 Dach samt Stirn. Untersichten und Vordächer
      // tragen auch Holz oder Blech. Dort alle Flächen mit Grundfläche erfassen.
      const art = rolle?.[a / 3];
      if (art === 7 || (art !== 2 && (p[b] - p[a]) * (p[c+2] - p[a+2]) === (p[c] - p[a]) * (p[b+2] - p[a+2]))) continue;
      const start = daten.length;
      daten.push(p[a],p[a+1],p[a+2], p[b],p[b+1],p[b+2], p[c],p[c+1],p[c+2]);
      const rechts = zelle(Math.max(p[a], p[b], p[c])), hinten = zelle(Math.max(p[a+2], p[b+2], p[c+2]));
      for (let x = zelle(Math.min(p[a], p[b], p[c])); x <= rechts; x++)
        for (let z = zelle(Math.min(p[a+2], p[b+2], p[c+2])); z <= hinten; z++) {
          const id = nummer(x, z), liste = zellen.get(id);
          if (liste) liste.push(start); else zellen.set(id, [start]);
        }
    }
    const punkte = new Float32Array(daten);
    this.kacheln.set(kachel, [...zellen.keys()]);
    for (const [id, anfaenge] of zellen) {
      const gruppe = { kachel, punkte, anfaenge }, liste = this.raster.get(id);
      if (liste) liste.push(gruppe); else this.raster.set(id, [gruppe]);
    }
  }

  trifft(x: number, y: number, z: number, r: number): boolean {
    // 1 nm Rechentoleranz für Differenzen in Weltkoordinaten (Kontakt zählt).
    r += 1e-9;
    for (let u = zelle(x - r); u <= zelle(x + r); u++)
      for (let v = zelle(z - r); v <= zelle(z + r); v++) {
        const gruppen = this.raster.get(nummer(u, v));
        if (!gruppen) continue;
        for (let i = 0; i < gruppen.length; i++) {
          const g = gruppen[i];
          for (let j = 0; j < g.anfaenge.length; j++)
            if (anFlaeche(g.punkte, g.anfaenge[j], x, y, z, r)) return true;
        }
      }
    return false;
  }
}
