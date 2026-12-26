/**
 * D1406: Walkstoff (`Filz`) und verknittertes Leinen (`Knitter`) als Bildlagen für `stoffbild` in `magdkleid.mjs`. Vorher trugen Weste und Hemd dasselbe Webraster.
 * Filz ist kein Gewebe: Kurze Wollfasern liegen kreuz und quer verklebt, einzelne sind ungefärbt hell, dazwischen stehen Härchen ab. Gewaschenes Leinen hat feine Fäden,
 * dicke Stellen im Garn und bleibende Knicke. Rechnet nur Zahlen, alles kachelt und hängt an der Saat.
 */
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Wiederholbare Zufallszahlen (mulberry32). */
const wuerfel = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Faser für Faser auf eine Kachel von `b` Bildpunkten. `h` = Höhe in Bildpunkten, `ton` = Helligkeit, `grund` = mittlerer Bildwert: tiefer als sonst, damit helle Fasern Platz nach oben haben. */
export function filz(b, wolken) {
  const h = new Float32Array(b * b), ton = new Float32Array(b * b), w = wuerfel(1406);
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) { const u = x / b, v = y / b, i = y * b + x, korn = wolken(u, v, 13, 14), ballen = wolken(u, v, 7, 4); h[i] = .9 * ballen + .5 * korn; ton[i] = .78 + .1 * ballen + .16 * korn; }
  const faser = (n, lang, hoch, hell, breit) => { for (let f = 0; f < n; f++) {
    let x = w() * b, y = w() * b, a = w() * 2 * Math.PI; const bieg = (w() - .5) * .16, l = lang * (.5 + w()), t = hell(w());
    for (let s = 0; s < l; s++) {
      x += Math.cos(a); y += Math.sin(a); a += bieg + (w() - .5) * .12; const rand = Math.min(1, 4 * Math.min(s, l - s) / l), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      for (const [ox, oy, g] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const o = ((j + oy) % b + b) % b * b + ((i + ox) % b + b) % b, d = klemme(g * breit * rand); h[o] += d * hoch; ton[o] += (t - ton[o]) * d; }
    }
  } };
  const f = b * b / 262144; // auf 512 × 512 bezogen
  faser(5600 * f, 20, .5, z => .5 + .62 * z, .6); for (let k = 0; k < 2; k++) faser(1700 * f, 14, .5, z => 1.05 + .5 * z, .5); faser(300 * f, 11, .7, z => 1.45 + .7 * z, .65);
  return { h, ton, grund: 118, steil: .6, rau: 1, flaum: 1 };
}

/**
 * Leinen: feine Bindung, Garnverdickungen und Knitter. Jeder Knitter ist eine eigene, leicht gebogene Linie mit weichem Querschnitt, erhaben oder eingesunken, die an den Enden ausläuft.
 * Wolkiges Rauschen statt Linien las sich als Putz.
 */
export function knitter(b, wolken, gewebe) {
  const h = new Float32Array(b * b), ton = new Float32Array(b * b), knick = new Float32Array(b * b), t = gewebe(b, 170, .8), w = wuerfel(1407), f = b / 512;
  const linie = (n, lang, breit, hoch) => { for (let k = 0; k < n; k++) {
    // Die meisten laufen quer oder steil schräg zum Fadenlauf, wie an getragenem Stoff.
    let x = w() * b, y = w() * b, a = (w() < .6 ? .5 * Math.PI : 0) + (w() - .5) * 1.5; const l = lang * f * (.5 + w()), s = breit * f * (.7 + .8 * w()), H = hoch * f * (w() < .6 ? 1 : -.8) * (.4 + .9 * w()), bieg = (w() - .5) * .03 / f, R = Math.ceil(2.6 * s), schritt = .5 * s;
    for (let g = 0; g < l; g += schritt) {
      x += Math.cos(a) * schritt; y += Math.sin(a) * schritt; a += (bieg + (w() - .5) * .02) * schritt; const stark = H * Math.sin(Math.PI * g / l) * schritt / (s * 2.5066), i = Math.round(x), j = Math.round(y);
      for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const d = ((i + p - x) ** 2 + (j + q - y) ** 2) / (2 * s * s); if (d < 3.4) knick[((j + q) % b + b) % b * b + ((i + p) % b + b) % b] += stark * Math.exp(-d); }
    }
  } };
  linie(12, 170, 9, 2.2); linie(110, 80, 3.6, 1.7); linie(460, 36, 1.9, .75);
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b, i = y * b + x, faden = t.hoehe[i] - .5, quer = Math.max(0, wolken(u, v, 83, 9) - .3);
    h[i] = knick[i] + .42 * faden; ton[i] = (1 + .24 * faden) * (.95 + .1 * t.wolke[i]) * (1 + klemme(.045 * knick[i], -.16, .08)) * (1 + .1 * quer); // Kuppen sind ausgewaschen, Tiefen grauer.
  }
  return { h, ton, grund: 200, steil: .5, rau: 1, flaum: .3 };
}

/** D1407: Tweed der Arbeitshose: dicke Köperfäden aus gemischter Wolle, jeder Faden wechselt alle paar Millimeter die Farbe, dazu Noppen. */
export function tweed(b, wolken) {
  const h = new Float32Array(b * b), ton = new Float32Array(b * b), n = 128, z = b / n, w = wuerfel(1408), garn = Array.from({ length: n }, () => .93 + .14 * w()), quer = Array.from({ length: n }, () => .93 + .14 * w());
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b, i = y * b + x, a = Math.floor(x / z), c = Math.floor(y / z), kette = ((a + c) % 4 + 4) % 4 < 2, fx = (x / z) % 1 - .5, fy = (y / z) % 1 - .5, rund = 1 - 2.6 * (kette ? fx * fx : fy * fy), misch = kette ? wolken(u, v, 91, 34) : wolken(u, v, 93, 34), noppe = Math.max(0, wolken(u, v, 95, 26) - .55);
    h[i] = .7 * rund + 1.2 * noppe; ton[i] = (kette ? garn[a] * 1.04 : quer[c] * .95) * (.84 + .17 * rund) * (1 + .26 * misch) * (1 + .7 * noppe) * (1 + .14 * wolken(u, v, 99, 4));
  }
  return { h, ton, grund: 150, steil: .55, rau: 1, flaum: .6 };
}
