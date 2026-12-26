/** D1475. Ein konvexer Kartenumriss aus höchstens acht Stützgeraden. UV-Ursprung unten links. */
export type Ecke = [number, number];
export interface Karte {
  rgba: Uint8Array | Uint8ClampedArray;
  breite: number;
}
export interface Ausschnitt {
  x: number; y: number; b: number; h: number; // Bildzeilen von oben
}

/** Je Zeile genügen die äußeren Kanten der ersten und letzten belegten Zelle.
 * Auch Alpha 1 zählt. Den Filterrand über die Kachelgrenze hinaus lesen, weil
 * die GPU dort dieselben Nachbartexel erfasst. */
export function kartenZeilen({ rgba, breite }: Karte, { x, y, b, h }: Ausschnitt, rand = 0): Ecke[] {
  const zeilen: Ecke[] = Array.from({ length: h }, () => [1, 0]);
  const start = Math.max(0, x - rand), ende = Math.min(breite, x + b + rand);
  for (let j = Math.max(0, y - rand); j < Math.min(rgba.length / (4 * breite), y + h + rand); j++) {
    const offset = j * breite;
    let l = start, r = ende;
    while (l < r && !rgba[4 * (offset + l) + 3]) l++;
    if (l === r) continue;
    while (!rgba[4 * (offset + r - 1) + 3]) r--;
    const links = Math.max(0, (l - x - rand) / b), rechts = Math.min(1, (r - x + rand) / b);
    const unten = Math.max(0, y + h - j - 1 - rand), oben = Math.min(h, y + h - j + rand);
    for (let i = unten; i < oben; i++) {
      zeilen[i][0] = Math.min(zeilen[i][0], links);
      zeilen[i][1] = Math.max(zeilen[i][1], rechts);
    }
  }
  return zeilen;
}

export function zeilenEcken(zeilen: Ecke[]): Ecke[] {
  const punkte: Ecke[] = [];
  zeilen.forEach(([l, r], i) => {
    if (l >= r) return;
    const unten = i / zeilen.length, oben = (i + 1) / zeilen.length;
    punkte.push([l, unten], [r, unten], [l, oben], [r, oben]);
  });
  return punkte;
}

export function rechteck(): Ecke[] { return [[0, 0], [1, 0], [1, 1], [0, 1]]; }

/** Pro Rechteckecke die Gerade mit dem größten freien Dreieck wählen.
 * Nur der Winkel ist gerastert, der Abstand folgt immer dem äußersten Punkt.
 * Halbebenen schneiden statt Hüllpunkte zu löschen, damit nichts verloren geht. */
export function kartenUmriss(punkte: Ecke[]): Ecke[] {
  if (!punkte.length) return rechteck();
  let l = 1, r = 0, u = 1, o = 0;
  for (const [x, y] of punkte) {
    l = Math.min(l, x); r = Math.max(r, x);
    u = Math.min(u, y); o = Math.max(o, y);
  }
  // Kleine Reserve für die Umwandlung in Float32 im Vertex-Shader.
  const eps = 1e-5;
  l = Math.max(0, l - eps); r = Math.min(1, r + eps);
  u = Math.max(0, u - eps); o = Math.min(1, o + eps);
  let ecken: Ecke[] = [[l, u], [r, u], [r, o], [l, o]];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx > 0 ? l : r, y = sy > 0 ? u : o;
    let flaeche = 0, steigung = 0, grenze = 0;
    for (let k = -6; k <= 6; k++) {
      const m = 2 ** (k / 2);
      let d = Infinity;
      for (const p of punkte) d = Math.min(d, sx * (p[0] - x) + sy * m * (p[1] - y));
      d -= eps * (1 + m);
      if (d > 0 && d * d / m > flaeche) {
        flaeche = d * d / m; steigung = m; grenze = d;
      }
    }
    if (!grenze) continue;
    const abstand = (p: Ecke) => sx * (p[0] - x) + sy * steigung * (p[1] - y) - grenze;
    const neu: Ecke[] = [];
    let a = ecken.at(-1)!;
    for (const b of ecken) {
      const da = abstand(a), db = abstand(b);
      if (da * db < 0) {
        const t = da / (da - db);
        neu.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
      if (db >= 0) neu.push(b);
      a = b;
    }
    ecken = neu;
  }
  return ecken;
}
