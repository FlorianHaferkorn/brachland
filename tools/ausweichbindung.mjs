import { Vector3 as V, Quaternion as Q, Euler } from 'three';
import { readFileSync } from 'node:fs';

// D1462, nur beim Bau der Clipbank. Alle Längen in m am Spielrig
// w-waldlaeufer-fein nach menschlicheMasse, Winkel intern in rad.
const oberschenkel = .409864, unterschenkel = .4661, halbeHuefte = .092, rad = Math.PI / 180;
const bahn = JSON.parse(readFileSync('content/bewegung.json')).schritt.bahnen;
const schritt = JSON.parse(readFileSync('content/figurlaufzeit.json')).kimodo.ausweichschritt;
const drehbilder = 60 * schritt.bindung.drehzeit;

// Wie schrittgier, vor der Spiegelung des ganzen Clips.
function gier(name, sektor, bild, n) {
  const winkel = name === 'seite' ? schritt.seitGrad : Math.abs(sektor) === 3 ? -Math.sign(sektor) * 45 : 0;
  const t = Math.min(bild, drehbilder, n - 1 - bild);
  return winkel * rad * t * t * (3 * drehbilder - 2 * t) / drehbilder ** 3;
}

// L-BFGS mit Rückwärtssuche nach Armijo. Nur die letzten 18 Änderungen
// speichern, die volle Matrix wäre quadratisch in der Zahl der Bilder.
function skalar(a, b) {
  let r = 0;
  for (let i = 0; i < a.length; i++)r += a[i] * b[i];
  return r;
}
function addiere(a, b, f) {
  for (let i = 0; i < a.length; i++)a[i] += b[i] * f;
  return a;
}
function minimiere(x, bewerte, schritte) {
  const speicher = [];
  let gradient = new Float64Array(x.length), wert = bewerte(x, gradient);
  for (let i = 0; i < schritte; i++) {
    const richtung = gradient.slice();
    for (let j = speicher.length - 1; j >= 0;
      j--) {
      const b = speicher[j];
      b.z = skalar(b.weg, richtung) / b.c;
      addiere(richtung, b.delta, -b.z);
    }
    const t = speicher.at(-1), skala = t ? t.c / skalar(t.delta, t.delta) : .0001;
    for (let j = 0; j < richtung.length; j++)richtung[j] *= skala;
    for (const b of speicher) addiere(richtung, b.weg, b.z - skalar(b.delta, richtung) / b.c);
    let h = -1, y, neu;
    const folge = new Float64Array(x.length);
    for (let j = 0; j < 18; j++) {
      y = addiere(x.slice(), richtung, h);
      neu = bewerte(y, folge);
      if (neu <= wert + .0001 * h * skalar(richtung, gradient)) break;
      h *= .5;
    }
    const weg = addiere(y.slice(), x, -1), delta = addiere(folge.slice(), gradient, -1), c = skalar(weg, delta);
    if (c > 1e-13) {
      speicher.push({ weg, delta, c });
      if (speicher.length > 18) speicher.shift();
    }
    x = y;
    wert = neu;
    gradient = folge;
  }
  return x;
}

const { sin, cos, hypot } = Math;
// Je Bild 19 Unbekannte. Gier und Neigung der Beckenquerachse,
// je Bein Oberschenkel (ZYX), Knie (X), Schuh (YXZ), zuletzt der
// Ort der Hüftmitte. Ausgabe je Bein Knie, Knöchel und Ballen in xyz.
// Direkte Vorwärtskinematik ohne Objekte in der inneren Schleife.
const breite = 19;
function gelenkorte(x, i, r, j) {
  const y = x[i], t = x[i + 1];
  let k = 0;
  for (const s of [-1, 1]) {
    const g = x[i + 2 + k], b1 = x[i + 3 + k], f = x[i + 4 + k], h = x[i + 5 + k], p = x[i + 6 + k], q = x[i + 7 + k], z = x[i + 8 + k];
    const A = cos(g), B = sin(g), C = cos(b1), D = sin(b1);
    let X = s * halbeHuefte * cos(y) * cos(t), Y = s * halbeHuefte * sin(t), Z = -s * halbeHuefte * sin(y) * cos(t);
    function seg(u, d, dx = 0) {
      const m = C * dx + D * cos(u) * d, n = sin(u) * d;
      r[j++] = X -= A * m + B * n;
      r[j++] = Y -= C * cos(u) * d - D * dx;
      r[j++] = Z += B * m - A * n;
    }
    seg(f, oberschenkel);
    seg(f - h, unterschenkel);
    // Ruheneigung und Abstand Knöchel–Ballen aus der Bindepose.
    const w = 1.281652;
    const dx = .14917 * (sin(q) * (-cos(p) * sin(w) + sin(p) * cos(z) * cos(w)) - cos(w) * cos(q) * sin(z)),
      dy = cos(w) * cos(z) * cos(p) + sin(w) * sin(p),
      dz = (cos(w) * sin(z) * sin(q) + cos(q) * (-sin(w) * cos(p) + cos(w) * cos(z) * sin(p)));
    seg(f - h - Math.atan2(dz, dy), .14917 * Math.sqrt(dy * dy + dz * dz), dx);
    k += 7;
  }
}
const ueberstand = (x, a, b) => x < a ? x - a : x > b ? x - b : 0;

// Anschlüsse der laufenden Auf_Stand-, Speer_Stand-, Klinge_Stand-
// und Axt_Stand-Clips auf ebener Fläche nach der Sohlenkorrektur.
// Probe am Spielrig nach 22 Bildern bei 60 Hz. Kniewinkel aus den
// drei Gelenkorten statt aus dem lokalen Drall. Ballen in Weltmetern.
const standdaten = [
  [
    [0.00274, -0.00013, 0.05853, 0.02928, 0.0267, 9.806 * rad, -0.03488, 0.00495, 0.04138,
      -0.0601, -0.01695, 0.07543, 11.182 * rad, -0.01402, 0.07766, -0.0554, 0.00279, 0.97171, 0.05164],
    [-0.12074500542153804, 0.04327279291478381, -0.02774001940733653],
    [0.1276428315206873, 0.04327553598668975, -0.05940176827593614],
  ],
  [
    [0, 0, 0.32913, -0.19555, 0.68799, 50.565 * rad, -0.08509, 0.30606, 0.10222,
      -0.32508, -0.02688, 0.31662, 50.663 * rad, -0.49829, -0.29467, -0.03402, 0, 0.87105, 0.05175],
    [-0.1656702220087507, 0.048671654671034716, -0.271574593251387],
    [0.15691699410341445, 0.039064714915682565, 0.05448732447047813],
  ],
  [
    [0, 0, 0.33461, -0.1828, 0.66549, 52.958 * rad, -0.15189, 0.29963, 0.09898,
      -0.32389, -0.01108, 0.33078, 51.396 * rad, -0.49221, -0.29381, -0.0209, 0, 0.87105, 0.05175],
    [-0.1656312497012659, 0.04852709849668097, -0.23315255242154906],
    [0.1473288698420582, 0.03908006973595115, 0.04491766431990679],
  ],
  [
    [0, 0, 0.35168, -0.17273, 0.55892, 45.387 * rad, -0.12017, 0.30315, 0.09715,
      -0.32412, 0.00916, 0.3243, 44.595 * rad, -0.37337, -0.28872, -0.01665, 0, 0.89979, 0.05175],
    [-0.15605091721029188, 0.048560116570185934, -0.21373100119753047],
    [0.1376957784331726, 0.039299160374362645, -0.0028044764961260293],
  ],
];

function loese(referenz, name, sektor, arm) {
  const n = referenz.length, profil = bahn[name], seitlich = name === 'seite', zurueck = name === 'zurueck';
  const spiegel = sektor === -2 || sektor === 1;
  const [pose, ...pos] = standdaten[arm];
  let stand = pose;
  if (spiegel) {
    stand = [-pose[0], -pose[1], ...pose.slice(9, 16), ...pose.slice(2, 9), -pose[16], pose[17], pose[18]]
      .map((v, i) => [2, 3, 7, 8, 9, 10, 14, 15].includes(i) ? -v : v);
  }
  const anfang = new Float64Array(18);
  for (let k = 0; k < 2; k++) {
    const [px, , pz] = pos[spiegel ? 1 - k : k];
    anfang[k * 9 + 6] = px * (spiegel ? -1 : 1) - stand[16];
    anfang[k * 9 + 8] = pz - stand[18];
  }

  // Weg aus der Trapezsumme des gemessenen Beckentempos.
  const erster = zurueck || seitlich ? 1 : 0;
  const marken = schritt[name];
  let weg = 0;
  const summe = profil.beckentempo.reduce((s, v) => s + v), v = profil.beckentempo;
  const bahnwerte = referenz.map((r, f) => {
    if (f > 0) weg += .5 * (v[f - 1] + v[f]) * profil.strecke / summe;
    const g = gier(name, sektor, f, n);
    const d = rad * Math.abs(sektor) * 45 * (seitlich ? 1 : zurueck ? Math.sign(sektor) : -1);
    // Eine unbekannte feste Aufsatzstelle pro Kontaktphase. Im Flug
    // bleiben die Füße frei. Die erste Stelle liefert der Stand.
    const j = f < marken[0] ? 0 : zurueck ? (f < marken[1] ? 1 : 2) : f <= marken[1] ? 1 : f >= marken[2] ? 2 : -1;
    return { x: -sin(d) * weg, z: -cos(d) * weg, c: cos(g), s: sin(g), j, k: j === 1 ? 1 - erster : erster, r };
  });

  const probe = new Float64Array(18), orte = new Float64Array(n * 18), ableitung = orte.slice();
  let x = new Float64Array(breite * n + 6);
  // Nur der numerische Startpunkt für die Suche, symmetrisch und
  // abseits der Singularität eines durchgestreckten Knies.
  for (let f = 0; f < n; f++) {
    const i = breite * f;
    x.set([0, 0, .16, .1, .7, .95, 0, -.1, 0, -.16, -.1, .7, .95, 0, .1, 0, 0, .8, 0], i);
  }
  let gewicht = 0;
  function bewerte(x, gradient) {
    gradient.fill(0);
    ableitung.fill(0);
    let kosten = 0;
    // Quadratische Kosten samt Ableitungen nach den freien Parametern.
    function term(i, d, t) {
      kosten += t * d * d;
      gradient[i] += 2 * t * d;
    }
    function glaette(i, abstand, v) {
      const a = x[i + abstand] + x[i - abstand] - 2 * x[i]; kosten += a * a * v;
      gradient[i + abstand] += 2 * a * v;
      gradient[i - abstand] += 2 * a * v;
      gradient[i] -= 4 * a * v;
    }
    // Winkel in rad und Wege in m je Bild. Technische Reserven für
    // Glättung und Packung innerhalb der Gelenkgrenzen von kimodo12
    // und der Weggrenzen von kimodo19. Keine weiteren Bewegungsquellen.
    for (let f = 0; f < n; f++) {
      const i = f * breite, j = f * 18, o = bahnwerte[f];
      gelenkorte(x, i, orte, j);
      for (let k = 0; k < 2; k++) {
        const a = i + 2 + 7 * k, b = j + 9 * k;
        // Abstand von Knie und Knöchel zur unveränderten BVH relativ
        // zur Hüftmitte. Bei Null über 3 mm differenzierbar machen.
        for (let l = 0; f > 0 && l < 2; l++) {
          const u = b + 3 * l, h = 3 * k + 6 * l;
          const dx = orte[u] - o.r[h] * .001, dy = orte[u + 1] - o.r[h + 1] * .001, dz = orte[u + 2] - o.r[h + 2] * .001;
          const abstand = hypot(dx, dy, dz, .003);
          kosten += abstand;
          ableitung[u] += dx / abstand;
          ableitung[u + 1] += dy / abstand;
          ableitung[u + 2] += dz / abstand;
        }
        const c = gewicht || 1;
        if (f) {
          term(a, ueberstand(x[a], -.206, .206), c);
          term(a + 1, ueberstand(x[a + 1], -.75, .75), c);
          term(a + 3, ueberstand(x[a + 3], zurueck ? .235 : .1, 1.98), c);
          if (zurueck && k === 1) term(a + 2, ueberstand(x[a + 2], -.305, .58), c);
          term(a + 4, ueberstand(x[a + 4], -.42, zurueck ? .18 : seitlich ? .34 : .24), c);
          term(a + 5, ueberstand(x[a + 5], k ? 0 : -.25, k ? .25 : 0), c);
          term(a + 6, ueberstand(x[a + 6], -.2, .2), c);
        }
        // Sohlenauflage am Modell. 36 mm am Ballen, 89 mm am Knöchel.
        // Für den Stützfuß zusätzlich den horizontalen Weltort binden.
        if (gewicht) {
          if (!f) continue;
          const t = o.j >= 0 && o.k === k;
          const h = orte[b + 7] + x[i + 17] - .036;
          const hf = orte[b + 4] + x[i + 17] - .089;
          if (hf < 0) {
            const e = 2 * hf * c; kosten += e * hf / 2;
            ableitung[b + 4] += e;
            gradient[i + 17] += e;
          }
          if (t || h < 0) {
            const e = 2 * h * c; kosten += e * h / 2;
            ableitung[b + 7] += e;
            gradient[i + 17] += e;
          }
          if (t) {
            const x1 = orte[b + 6] * o.c + orte[b + 8] * o.s + x[i + 16] + o.x, z1 = orte[b + 8] * o.c - orte[b + 6] * o.s + x[i + 18] + o.z;
            const l = n * breite + o.j * 2;
            let vx = x1 - x[l], vz = z1 - x[l + 1];
            if (!o.j) {
              vx = x1 - anfang[erster * 9 + 6] - stand[16];
              vz = z1 - anfang[erster * 9 + 8] - stand[18];
            } else {
              gradient[l] -= 2 * c * vx;
              gradient[l + 1] -= 2 * c * vz;
            }
            kosten += c * (vx * vx + vz * vz);
            gradient[i + 16] += 2 * c * vx;
            gradient[i + 18] += 2 * c * vz;
            ableitung[b + 6] += 2 * c * (vx * o.c - vz * o.s);
            ableitung[b + 8] += 2 * c * (vx * o.s + vz * o.c);
          }
        }
      }
      const c = gewicht || 1;
      term(i, ueberstand(x[i], -.6, .6), c);
      // Die Beckenachse folgt dem Clip. Geschwindigkeiten und zweite
      // Differenzen bei 60 Hz dämpfen, auch an den Stützwechseln.
      const dreh = o.r[12];
      term(i, x[i] - dreh, zurueck ? .15 : .07);
      if (f > 0 && f < n - 1) {
        glaette(i, breite, 70);
        const v = x[i + breite] + x[i - breite] - 2 * x[i], w = ueberstand(v, -.007, .007);
        kosten += c * w * w;
        gradient[i + breite] += 2 * c * w;
        gradient[i - breite] += 2 * c * w;
        gradient[i] -= 4 * c * w;
      }
      if (f && f < n - 1 && zurueck) {
        for (const k of [3, 4, 10, 11]) glaette(i + k, breite, 100);
      }
      if (f) for (let k = 0; k < 2; k++) for (let v = 3; v <= 6; v += 3) {
        const j0 = j + 9 * k + v;
        const dx = orte[j0] - orte[j0 - 18], dy = orte[j0 + 1] - orte[j0 - 17], dz = orte[j0 + 2] - orte[j0 - 16];
        const l = hypot(dx, dy, dz);
        if (l > .123) {
          const h = l - .123; kosten += c * h * h;
          for (let j1 = 0; j1 < 3; j1++) {
            const d = 2 * c * h * (orte[j0 + j1] - orte[j0 + j1 - 18]) / l;
            ableitung[j0 + j1] += d;
            ableitung[j0 + j1 - 18] -= d;
          }
        }
      }

      term(i + 1, ueberstand(x[i + 1], -.24, .24), c);
      const d = hypot(x[i + 16], x[i + 18]);
      if (d > .105) {
        const a = d - .105; kosten += c * a * a;
        gradient[i + 16] += 2 * c * a * x[i + 16] / d;
        gradient[i + 18] += 2 * c * a * x[i + 18] / d;
      }
      if (f > 0 && f < n - 1) {
        for (const p of [16, 18]) {
          const j = i + p, key = p === 16 ? 'x' : 'z';
          const d = x[j + breite] + x[j - breite] - 2 * x[j] + bahnwerte[f + 1][key] + bahnwerte[f - 1][key] - 2 * o[key];
          const q = ueberstand(d, -.007, .007);
          kosten += 3 * c * q * q;
          gradient[j + breite] += 6 * c * q;
          gradient[j - breite] += 6 * c * q;
          gradient[j] -= 12 * c * q;
        }
      }
      if (f > 0 && f < n - 1) for (let k = 0; k < breite; k++) glaette(i + k, breite, k < 16 ? 4 : 20);
      // Anfang an den gemessenen Stand binden. Am Ende des Rückschritts
      // den Übergang in die gleichseitige Stütze beruhigen.
      if (f <= 2 && zurueck) for (const k of [5, 12]) term(i + k, x[i + k] - stand[k], c);
      if (zurueck && f >= n - 4) for (const k of [0, 1, 4, 5, 11, 12]) {
        const d = x[i + k] - x[i + k - breite]; kosten += 100 * d * d;
        gradient[i + k] += 200 * d;
        gradient[i + k - breite] -= 200 * d;
      }
      if (f === 1) for (let k = 16; k < 19; k++) term(i + k, ueberstand(x[i + k] - stand[k], -.006, .006), c);
      if (f === 0) for (let k = 0; k < breite; k++) term(k, x[k] - stand[k], [2, 3, 6, 7, 8, 9, 10, 13, 14, 15].includes(k) ? 1 : c * 4);
      if (f <= 1) {
        for (let k = 0; k < 2; k++) {
          const a = i + 2 + 7 * k, b = j + 9 * k;
          term(a + 3, x[a + 3] - stand[a - i + 3], c);
          term(a + 2, x[a + 2] - stand[a - i + 2], c);
          if (f) for (const d of [6, 8]) {
            const u = orte[b + d] - anfang[k * 9 + d], diff = ueberstand(u, -.055, .055);
            kosten += c * diff * diff;
            ableitung[b + d] += 2 * c * diff;
          }
        }
      }
      if (f > 0) {
        for (let k = 0; k < breite; k++) {
          const v = x[i + k] - x[i + k - breite];
          if (k < 16) {
            const w = k % 7;
            const t = (k < 2 ? .035 : w === 5 ? .12 : .17);
            const u = ueberstand(v, -t, t);
            const v1 = (.3 * v + c * u) * 2; kosten += .3 * v * v + c * u * u;
            gradient[i + k] += v1;
            gradient[i + k - breite] -= v1;
          } else {
            const t = k === 17 ? .017 : .05;
            const u = ueberstand(v, -t, t);
            const v1 = (.5 * v + c * u) * 2; kosten += .5 * v * v + c * u * u;
            gradient[i + k] += v1;
            gradient[i + k - breite] -= v1;
          }
        }
      }
      if (f && f < n - 1) for (let k = 0; k < 2; k++) {
        const b = i + 2 + 7 * k;
        for (const h of [2, 3, 4]) {
          const u = x[b + h + breite] + x[b + h - breite] - 2 * x[b + h], l = h === 3 ? (zurueck ? .013 : .036) : zurueck ? .006 : .026;
          const v = ueberstand(u, -l, l), w = c * .45 * v;
          kosten += w * v;
          gradient[b + h + breite] += 2 * w;
          gradient[b + h - breite] += 2 * w;
          gradient[b + h] -= 4 * w;
        }
      }
    }
    // Kettenregel für die Ortskosten. Nur die 16 Winkel eines Bilds
    // beeinflussen die Gelenkorte relativ zum Becken.
    for (let f = 0; f < n; f++) {
      const i = f * breite, j = f * 18;
      for (let k = 0; k < 16; k++) {
        const a = x[i + k];
        x[i + k] = a + 1e-6;
        gelenkorte(x, i, probe, 0);
        x[i + k] = a;
        let u = 0;
        for (let v = 0; v < 18; v++) u += (probe[v] - orte[j + v]) * ableitung[j + v];
        gradient[i + k] += u * 1e6;
      }
    }

    return kosten;
  }
  // Technische Strafgewichte stufenweise erhöhen. Erst die Körperform
  // an die Messpunkte anpassen, danach die Weltkontakte festziehen.
  for (const s of [0, 5, 50, 500, 3000]) {
    gewicht = s;
    x = minimiere(x, bewerte, s ? 240 : 80);
  }
  return x;
}
const waffen = ['frei', 'speer', 'klinge', 'axt'];
const quer = new V(1, 0, 0), hoch = new V(0, 1, 0);
export function binde(clip, B, schreibe, basis, versatz, ruhe) {
  const name = clip.slice('Kim_Schritt'.length).toLowerCase();
  const sektoren = name === 'seite' ? [2, -2] : name === 'schraeg' ? [-1, 1] : [4, 3, -3];
  // Die Stützspuren ergänzen nur die für den Boden und die Hüftachse
  // nötigen Knochen. Oberkörper und Ballen folgen demselben CMU-Clip.
  const referenz = B.map(r => {
    const ax = new V(-1, 0, 0).applyQuaternion(r.q.pelvis).applyQuaternion(basis);
    return ['calf_l', 'calf_r', 'foot_l', 'foot_r'].flatMap(k => r.quelle[k].toArray().map(x => 1000 * x)).concat(Math.atan2(-ax.z, ax.x));
  });
  for (const sektor of sektoren) for (const [arm, art] of waffen.entries()) {
    const x = loese(referenz, name, sektor, arm);
    const bilder = B.map((r, j) => {
      const i = breite * j;
      const achse = new V(1, 0, 0).applyAxisAngle(new V(0, 0, 1), x[i + 1]).applyAxisAngle(hoch, x[i]);
      const o = basis.clone().multiply(r.q.pelvis);
      const q = { pelvis: basis.clone().invert().multiply(new Q().setFromUnitVectors(new V(-1, 0, 0).applyQuaternion(o), achse)).multiply(o) };
      const mitte = versatz('thigh_l').lerp(versatz('thigh_r'), .5).applyQuaternion(q.pelvis);

      const g = gier(name, sektor, j, B.length);
      const p = new V(x[i + 16], x[i + 17], x[i + 18]).applyAxisAngle(hoch, -g).applyQuaternion(basis.clone().invert()).sub(mitte);
      q.spine_01 = q.pelvis.clone().invert().multiply(r.q.pelvis).multiply(r.q.spine_01);
      for (const k of ['spine_02', 'spine_03', 'neck_01']) q[k] = r.q[k];
      for (const [k, s] of ['l', 'r'].entries()) {
        const a = i + 2 + 7 * k;
        q['thigh_' + s] = q.pelvis.clone().invert().multiply(new Q().setFromEuler(new Euler(-Math.PI / 2 - x[a + 2], -x[a + 1], x[a], 'ZYX')));
        q['calf_' + s] = new Q().setFromAxisAngle(quer, x[a + 3]);
        q['foot_' + s] = new Q().setFromEuler(new Euler(x[a + 4], x[a + 5], x[a + 6], 'YXZ')).multiply(ruhe('foot_' + s));
        q['ball_' + s] = r.q['ball_' + s];
      }
      return { p, q };
    });
    schreibe('Bindung_' + sektor + '_' + art, bilder, 60, true, Object.keys(bilder[0].q));
  }
}
