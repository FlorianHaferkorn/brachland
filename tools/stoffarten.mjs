/**
 * D1406: Walkstoff (`Filz`) und Leinen (`Knitter`) als Bildlagen für `stoffbild` in `magdkleid.mjs`. Vorher trugen Weste und Hemd dasselbe Webraster.
 * Filz ist kein Gewebe: Kurze Wollfasern liegen kreuz und quer verklebt, einzelne sind ungefärbt hell, dazwischen stehen Härchen ab. Gewaschenes Leinen hat feine Fäden,
 * dicke Stellen im Garn und dünne Abschnitte. Rechnet nur Zahlen, alles kachelt und hängt an der Saat.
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
  // D1575: Der Grossteil der Wolle ist durchgefärbt. Nur einzelne
  // ungefärbte Fasern ragen hell aus dem Flor. Längen bei 126 mm je
  // 512 Bildpunkten rund 4, 3 und 2 mm (Setzungen, sichtbarer Anteil).
  faser(7100 * f, 16, .43, z => .55 + .5 * z, .6);
  faser(1800 * f, 13, .48, z => .92 + .4 * z, .5);
  faser(155 * f, 9, .58, z => 1.65 + .55 * z, .86);
  return { h, ton, grund: 118, steil: .6, rau: 1, flaum: 1 };
}

/**
 * D1575: Leinwandbindung. Der einzelne Faden läuft abwechselnd oben und unten.
 * Ganze Fäden durchgehend heller oder dunkler zu färben ergab aus der Ferne
 * ein Karo. Der Flachs wechselt nun innerhalb des Fadens Stärke und Farbton.
 * Knicke entstehen im Stofffall und wiederholen sich nicht in der Garnkachel.
 */
export function knitter(b, unregelmaessig = false) {
  // 132 mm je Kachel. Feinrunde nach G150: halber Fadenabstand
  // (0,344 statt 0,688 mm), gleicher Garnwechsel alle 5,5 mm (Setzungen).
  const folge = unregelmaessig === 5;
  const n = folge ? 384 : 192, abschnitte = 24, w = wuerfel(1575);
  const h = new Float32Array(b * b), ton = new Float32Array(b * b);
  const verlauf = (anzahl = abschnitte) => {
    const versatz = w(), staerke = Array.from({ length: anzahl }, () => w() - .5);
    return ort => {
      const t = ort * anzahl / n + versatz, i = Math.floor(t), a = t - i;
      const d = staerke[i % anzahl];
      return d + a * a * (3 - 2 * a) * (staerke[(i + 1) % anzahl] - d);
    };
  };
  const faeden = () => Array.from({ length: n }, () => verlauf());
  const kette = faeden(), schuss = faeden();
  // Mehrere Proben je Bildpunkt gegen Schwebungen zwischen Garn und Raster.
  const proben = Math.max(2, Math.ceil(4 * n / b)), gewicht = 1 / proben ** 2;
  // Leichte, stetige Abweichung vom geraden Fadenlauf. Setzung ±0,20 mm (fein ±0,10 mm)
  // über 5,5 mm. An den Kachelgrenzen treffen dieselben Fäden aufeinander.
  const spur = lauf => Array.from({ length: b * proben }, (_, i) => .58 * lauf((i + .5) * n / (b * proben)));
  const dx = spur(verlauf()), dy = spur(verlauf());
  // Einzelne Verdickungen im Kettgarn über etwa 22 mm (Setzung).
  // Keine korrespondierenden hellen Querstreifen im Schuss.
  const flachs = Array.from({ length: n }, () => verlauf(6));
  // D1575/4: Separate Verdickungen in Kette und Schuss. Die Abstände
  // schwanken um ±0,12 mm (fein ±0,06 mm). An der Kachelnaht wiederholt sich
  // die Grenzlinie. Die Mitte einer Noppe füllt fast die ganze Lücke.
  const querflachs = unregelmaessig && Array.from({ length: n }, () => verlauf(9));
  const grenzen = () => Array.from({ length: n }, () => .34 * (w() - .5));
  const kettrand = unregelmaessig && grenzen(), schussrand = unregelmaessig && grenzen();
  // Folgeprobe. Benachbarte Fäden aus derselben Partie schwanken auch
  // gemeinsam. Breite 3–4 Fäden, Länge 11–16,5 mm (Setzungen). Die beiden
  // Richtungen sind unabhängig. Keine hellen Linien über die ganze Kachel.
  const partie = (breite, abschnitte) => {
    const bahnen = Array.from({ length: n/breite }, () => verlauf(abschnitte));
    return (quer, laengs) => {
      const t = quer/breite, i = Math.floor(t), anteil = t-i;
      return (1-anteil)*bahnen[i](laengs) + anteil*bahnen[(i+1)%bahnen.length](laengs);
    };
  };
  const laengsband = folge && partie(3,8), querband = folge && partie(4,12);
  function faden(t, rand) {
    let i = Math.floor(t);
    const ab = j => j + rand[(j+n)%n];
    if (t < ab(i)) i--;
    else if (t >= ab(i+1)) i++;
    return (i+n)%n + (t-ab(i))/(ab(i+1)-ab(i));
  }
  for (let y = 0; y < b * proben; y++) for (let x = 0; x < b * proben; x++) {
    let u = ((x + .5) * n / (b * proben) + dx[y] + n) % n;
    let v = ((y + .5) * n / (b * proben) + dy[x] + n) % n;
    if (unregelmaessig) { u = faden(u, kettrand); v = faden(v, schussrand); }
    const i = Math.floor(u), j = Math.floor(v), wechsel = (i + j) % 2 === 0 ? 1 : -1;
    const k = kette[i](v), s = schuss[j](u), dick = Math.max(0, flachs[i](v) - .21);
    const a = Math.sin(Math.PI * (u - i)), c = Math.sin(Math.PI * (v - j));
    if (unregelmaessig) {
      // Der Querschnitt wird breiter und höher. Der jeweils obenliegende
      // Faden bestimmt die Farbe, kurze hellere Fasern brechen die Bindung.
      const dk = dick * 3.4, ds = Math.max(0, querflachs[j](u) - .22) * 3.5;
      const kamm = (r, garn, d, kreuz) => r ** (1 - .57*d) * (1 + .38*garn + .52*d) * (.68 + .32*kreuz);
      const fk = kamm(a,k,dk,wechsel*c), fs = kamm(c,s,ds,-wechsel*a);
      const hoch = Math.max(fk,fs), o = Math.floor(y/proben)*b + Math.floor(x/proben);
      const band = folge ? (fk>fs ? laengsband(u,v) : querband(v,u)) : 0;
      const faser = fk > fs ? .16*k + .22*dk : .16*s + .2*ds;
      // Gleicher Grundton. Für ein Drittel des Kontrasts auch die
      // Neigung dritteln: halbe Breite verlangt ein Sechstel der Höhe.
      if (folge) {
        h[o] += gewicht * .62/6 * hoch * (1 + .32*band);
        ton[o] += gewicht * (1 + (.13*(hoch-.5) + 1.15*faser + .31*band)/3);
      } else {
        h[o] += gewicht * .62 * hoch;
        ton[o] += gewicht * (1 + .13*(hoch-.5) + faser);
      }
      continue;
    }
    // Am Bindungspunkt überdeckt die obere Kuppe den quer laufenden Faden.
    const laengs = a * (1 + .26 * k + dick) * (.66 + .34 * wechsel * c);
    const quer = c * (1 + .26 * s) * (.66 - .34 * wechsel * a);
    const kuppe = Math.max(laengs, quer);
    const o = Math.floor(y / proben) * b + Math.floor(x / proben);
    h[o] += gewicht * .36 * kuppe;
    ton[o] += gewicht * (1 + .089 * (kuppe - .5) + .09 * kuppe * (laengs > quer ? k + 4*dick : s));
  }
  return { h, ton, grund: 200, steil: .5, rau: 1, flaum: .3 };
}

/** D1407: Tweed der Arbeitshose: dicke Köperfäden aus gemischter Wolle, jeder Faden wechselt alle paar Millimeter die Farbe, dazu Noppen. */
export function tweed(b, wolken) {
  const h = new Float32Array(b * b), ton = new Float32Array(b * b), n = 128, z = b / n, w = wuerfel(1408), garn = Array.from({ length: n }, () => .93 + .14 * w()), quer = Array.from({ length: n }, () => .93 + .14 * w());
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b, i = y * b + x, a = Math.floor(x / z), c = Math.floor(y / z), kette = ((a + c) % 4 + 4) % 4 < 2, fx = (x / z) % 1 - .5, fy = (y / z) % 1 - .5, rund = 1 - 2.6 * (kette ? fx * fx : fy * fy), misch = kette ? wolken(u, v, 91, 34) : wolken(u, v, 93, 34), noppe = Math.max(0, wolken(u, v, 95, 26) - .55);
    h[i] = .61 * rund + 1.2 * noppe; ton[i] = (kette ? garn[a] * 1.032 : quer[c] * .968) * (.84 + .17 * rund) * (1 + .32 * misch) * (1 + .7 * noppe) * (1 + .14 * wolken(u, v, 99, 4));
  }
  return { h, ton, grund: 150, steil: .55, rau: 1, flaum: .6 };
}
