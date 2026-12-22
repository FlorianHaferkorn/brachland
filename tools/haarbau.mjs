/**
 * D760: Haar der Brachgängerin als Karten entlang geführter Bahnen: vom Scheitel über die Schläfen zum Knoten, dazu lose
 * Locken und Flaum. Form nach dem Zielbild G-150, Kopfhaut und Ansatz aus dem Unterhaar der Studie. Reines Node, fester Saatwert.
 */
export const FELDER = 8, VOLL = 7;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, klemme = v => Math.min(1, Math.max(0, v)), G = Math.PI / 180;
const weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const MITTE = [0, 1.665, .015];
/** Azimut 0 = Gesicht (−z), positiv nach +x. */
const richtung = (az, el) => [Math.sin(az * G) * Math.cos(el * G), Math.sin(el * G), -Math.cos(az * G) * Math.cos(el * G)];

/** Der Knoten der Studie ist klein und tief. Im Zielbild sitzt er auf Ohrhöhe und misst rund 7 cm. Ändert die Ecken am Ort. */
export function hebeKnoten(pos) {
  const m = [0, 0, 0]; for (let i = 0; i < pos.length; i++) m[i % 3] += pos[i] / (pos.length / 3);
  for (let i = 0; i < pos.length; i++) pos[i] = m[i % 3] + (pos[i] - m[i % 3]) * [1.12, 1.12, 1.25][i % 3] + [0, .024, .012][i % 3];
}
/** Haaransatz des Zielbilds G-150 von der Stirnmitte bis vor das Ohr, mm: Abstand zur Mitte, Höhe über den Pupillen (Vorderansicht), Tiefe vor der Hornhaut (Profil). */
export const ANSATZ = [[0, 76, 1], [12, 74, 1], [24, 69, -2], [34, 61, -8], [42, 50, -17], [49, 35, -28], [55, 18, -39], [59, 2, -49], [63, -10, -57]];
/** Ansatz als Höhenwinkel je Seitenwinkel; hinter dem letzten Punkt `null`. */
export function ansatzwinkel() {
  const p = ANSATZ.map(([x, y, z]) => { const d = eins(sub([x / 1000, 1.6524 + y / 1000, -.076 - z / 1000], MITTE)); return [Math.atan2(d[0], -d[2]) / G, Math.asin(d[1]) / G]; });
  return az => { const s = Math.abs(az); if (s > p.at(-1)[0]) return null; const i = Math.max(1, p.findIndex(q => q[0] >= s)), [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * klemme((s - a[0]) / Math.max(1e-6, b[0] - a[0])); };
}
/** Winkelabstand eines Punkts zum Ansatz in Grad: positiv im Haar, `null` ausserhalb der gemessenen Linie. */
export function ansatzmass() { const w = ansatzwinkel(); return p => { const d = eins(sub(p, MITTE)), a = w(Math.atan2(d[0], -d[2]) / G); return a === null ? null : Math.asin(d[1]) / G - a; }; }
export function baueHaar(kopf, grund, knoten, { saat = 7, je = 32, bahnen } = {}) { // `bahnen`: Liste, die Mittellinie, Querrichtung und halbe Breite jeder Karte aufnimmt (Haarprobe mit echten Strähnen).
  let z = saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, um = b => (zufall() * 2 - 1) * b;
  // Kopfhaut als Abstand je Richtung (3°-Raster, danach geglättet), aus Kopf und Unterhaar.
  const NA = 120, NE = 60, R = new Float32Array(NA * NE), ansatz = new Float32Array(NA).fill(90);
  const trage = (pos, istGrund) => { for (let i = 0; i < pos.length; i += 3) {
    const d = sub(pos.slice(i, i + 3), MITTE), r = Math.hypot(...d), el = Math.asin(d[1] / r) / G, az = Math.atan2(d[0], -d[2]) / G, a = Math.floor((az + 180) / 3) % NA, e = Math.min(NE - 1, Math.floor((el + 90) / 3));
    if (r < .2) R[e * NA + a] = Math.max(R[e * NA + a], r); if (istGrund) ansatz[a] = Math.min(ansatz[a], el);
  } };
  trage(kopf, false); trage(grund, true);
  for (let n = 0; n < 40; n++) for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) if (!R[e * NA + a]) { let s = 0, m = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = R[Math.min(NE - 1, Math.max(0, e + j)) * NA + (a + i + NA) % NA]; if (v) { s += v; m++; } } if (m) R[e * NA + a] = s / m; }
  const haut = d => { const el = (Math.asin(Math.max(-1, Math.min(1, d[1]))) / G + 90) / 3 - .5, az = (Math.atan2(d[0], -d[2]) / G + 180) / 3 - .5, e0 = Math.floor(el), a0 = Math.floor(az), fe = el - e0, fa = az - a0;
    const w = (e, a) => R[Math.min(NE - 1, Math.max(0, e)) * NA + (a + 2 * NA) % NA]; return (w(e0, a0) * (1 - fa) + w(e0, a0 + 1) * fa) * (1 - fe) + (w(e0 + 1, a0) * (1 - fa) + w(e0 + 1, a0 + 1) * fa) * fe; };
  const gemessen = ansatzwinkel(), linie = az => { const m = gemessen(az > 180 ? az - 360 : az); if (m !== null) return m; let s = 0; const a = Math.floor((az + 180) / 3); for (let k = -2; k <= 2; k++) s += Math.min(60, ansatz[(a + k + 2 * NA) % NA]) / 5; return s; };
  const kn = [0, 0, 0]; for (let i = 0; i < knoten.length; i++) kn[i % 3] += knoten[i] / (knoten.length / 3);

  const aus = { pos: [], nor: [], uv: [], far: [], idx: [] };
  /** Karte entlang einer Bahn. `halb(s)` halbe Breite, `roll` kippt sie um die Bahn, `quer` ersetzt die Querrichtung. */
  const karte = (bahn, muster, halb, ton, { roll = 0, quer, kopfform = .62, v0 = 0, v1 = 1 } = {}) => {
    const ab = aus.pos.length / 3, n = bahn.length, merk = bahnen && { p: [], q: [], h: [], ton }; if (merk) bahnen.push(merk);
    bahn.forEach((p, i) => {
      const s = i / (n - 1), t = eins(sub(bahn[Math.min(n - 1, i + 1)], bahn[Math.max(0, i - 1)])), a = eins(sub(p, MITTE));
      let q = quer ? quer(i, t) : eins(kreuz(t, a)); if (roll) { const b = kreuz(t, q); q = eins(q.map((v, k) => v * Math.cos(roll) + b[k] * Math.sin(roll))); }
      let m = eins(kreuz(q, t)); if (dot(m, a) < 0) m = m.map(v => -v); const h = halb(s); if (merk) { merk.p.push(p); merk.q.push(q); merk.h.push(h); }
      for (const v of [-1, 1]) {
        aus.pos.push(...plus(p, q, v * h)); aus.nor.push(...eins(m.map((x, k) => (1 - kopfform) * x + kopfform * a[k] + v * .28 * q[k])));
        aus.uv.push((muster + .5 + v * .48) / FELDER, v0 + (v1 - v0) * (.005 + .99 * s)); aus.far.push(...[0, 0, 0].fill(ton * (.72 + .28 * weich(0, .3, s))));
      }
      if (i) { // Vorderseite dorthin, wohin die Normale zeigt: Beidseitiges Material dreht sie sonst um, das Haar wird schwarz oder silbern.
        const e = ab + 2 * i, vorn = dot(kreuz(q, t), m) > 0; aus.idx.push(...(vorn ? [e - 2, e - 1, e, e, e - 1, e + 1] : [e - 2, e, e - 1, e, e + 1, e - 1])); }
    });
  };
  const zahl = {}, SCHEITEL = 6; // Scheitel leicht aus der Mitte.
  /** Haar liegt in Bündeln: Benachbarte Karten teilen Höhe, Welle und Phase. Lagen alle gleich hoch, wirkte der Hinterkopf wie eine Kappe. */
  const buendel = Array.from({ length: 46 }, () => ({ hub: zufall() ** 1.4, ph: 6.28 * zufall(), wl: 1.1 + 1.1 * zufall(), hell: um(.16) }));
  const zu = (az, el) => buendel[(Math.floor((az + 180) / 17) * 2 + (el > 42 ? 1 : 0) + 46) % 46];
  /** Bahn vom Ansatz zum Knoten über einen Führungspunkt an der Seite. */
  const zug = (az, el, seite, lage, stuetzen, { welle = .0032, voll = 1, ende = 1, b = zu(az, el), locker = 1 } = {}) => {
    const vorn = klemme(1 - Math.abs(az) / 110), oben = weich(35, 80, el);
    const d0 = richtung(az, el), hinten = weich(100, 150, Math.abs(az)), tief = hinten * (1 - weich(20, 45, el)),
      mitteAz = seite * ((78 + .32 * Math.abs(az) + 18 * oben) * (1 - hinten) + (.35 * Math.abs(az) + .65 * 176) * hinten + um(7)),
      mitteEl = (4 + 12 * vorn * weich(15, 45, el) + 34 * oben + um(6) * vorn) * (1 - hinten) + (tief ? .6 * el - 12 : 24) * hinten + um(6), d1 = richtung(mitteAz, mitteEl), dk = eins(sub(plus(kn, [um(.014), um(.016), 0]), MITTE));
    const ph = b.ph + um(.7), wl = b.wl + um(.15), bahn = [];
    for (let i = 0; i < stuetzen; i++) {
      const s = i / (stuetzen - 1) * ende, u = 1 - s, w = 1.55 * 2 * u * s, d = eins([0, 1, 2].map(k => u * u * d0[k] + w * d1[k] + s * s * dk[k]));
      const hub = .0012 + (lage + locker * .0075 * b.hub * weich(.12, .4, s) * (1 - .6 * weich(.7, 1, s)) + voll * (.0115 - .004 * vorn) * Math.sin(Math.PI * Math.min(1, .3 * oben + s * (1.05 - .3 * oben))) ** .7) * weich(-.2 * oben, .13 - .07 * oben, s) * (1 - .55 * weich(.75, 1, s));
      const p = plus(MITTE, d, haut(d) + hub), auf = Math.sin(ph + wl * 6.28 * s) * welle * weich(.05, .35, s);
      bahn.push(plus(plus(p, [0, 1, 0], auf), d, .6 * Math.cos(ph + wl * 6.28 * s) * welle * weich(.05, .35, s)));
    }
    return bahn;
  };
  const start = aus.idx.length; let marke = start; const zaehle = n => { for (const b of bahnen ?? []) b.art ??= n; zahl[n] = (aus.idx.length - marke) / 3; marke = aus.idx.length; };
  // Drei Lagen von innen nach aussen: unten dicht und breit, aussen schmaler und welliger.
  for (const [l, [n, hoch, breit, wel, st]] of [[80, .001, .0095, .0018, 12], [120, .0032, .0088, .0045, 15], [118, .0052, .0070, .0072, 18]].entries()) for (let i = 0; i < n; i++) {
    const rand = i % 5 < 3; let az, el, seite;
    if (rand) { az = -150 + 300 * ((i * .618034) % 1); seite = az < SCHEITEL ? -1 : 1; el = linie(az) + (l ? 9 * zufall() * l : 1.2 * zufall()); }
    else { seite = i % 2 ? 1 : -1; const lauf = zufall(); el = linie(0) + 1 + (144 - linie(0)) * lauf; az = SCHEITEL * (1 - lauf) + seite * (1 + (3 + 30 * weich(.35, 1, lauf)) * zufall()); if (el > 90) { el = 180 - el; az = 180 - az; if (az > 180) az -= 360; } }
    karte(zug(az, el, seite, hoch + .0025 * zufall(), st, { welle: wel, locker: l / 2 }), l === 2 ? 3 + i % 2 : i % 3, s => breit * (.75 + .25 * zufall()) * (.7 + .3 * weich(0, .2, s)) * (1 - .35 * weich(.7, 1, s)), (i % 6 === 0 ? .92 : .58 + .1 * l) + um(.08) + zu(az, el).hell * l / 2, { roll: um(l ? .32 : .1) });
  }
  // Hinterkopf: vom Wirbel gerade hinab zum Knoten, sonst liegt dort die Kappe frei. Winkel über 90° beginnen vor dem Wirbel und schliessen den Scheitel.
  for (let i = 0; i < 54; i++) { const az = 180 + um(62), seite = az < 180 ? 1 : -1; karte(zug(az > 180 ? az - 360 : az, 48 + 66 * zufall(), seite, .003 + .006 * zufall(), 12, { welle: .003, voll: .8 }), i % 5, s => .0082 * (.6 + .4 * weich(0, .2, s)), (i % 6 === 0 ? .95 : .66) + um(.1), { roll: um(.2) }); }
  zaehle('Zug');
  // Ansatz: dünne, lockere Karten knapp vor der Haargrenze, damit sie ausläuft statt als Kante zu stehen.
  for (let i = 0; i < 128; i++) { const az = -172 + 344 * ((i * .618034) % 1), seite = az < SCHEITEL ? -1 : 1; karte(zug(az, linie(az) - (i % 3 ? 1.5 : 3.6) + 4 * zufall(), seite, .0008 + .003 * zufall(), 9, { welle: .0015, voll: .75, ende: .45 + .25 * zufall() }), i % 3 ? 3 + i % 2 : 5 + (i >> 2) % 2, s => .0066 * (.55 + .45 * weich(0, .3, s)), .86 + um(.14), { roll: um(.15) }); }
  zaehle('Ansatz');
  // Knoten: Karten, die ihn umwickeln.
  // Halbmesser je Richtung aus der Knotenform, sonst bleibt sie oben als glatte Kappe frei.
  const kp = Array.from({ length: knoten.length / 3 }, (_, i) => sub(knoten.slice(3 * i, 3 * i + 3), kn)), kr = u => { let m = .024; for (const p of kp) { const l = Math.hypot(...p); if (l > m && dot(p, u) > .955 * l) m = l; } return m; };
  for (let i = 0; i < 96; i++) {
    const aussen = i >= 64, bog = (aussen ? 1.3 : 1.9) + 1.1 * zufall(), lage = .001 + (aussen ? .004 : .002) * zufall(), ph = 6.28 * zufall(), hoehe = -.35 + 2 * zufall(), w0 = 6.28 * zufall(), k = eins([um(.4), um(.4), 1]), e1 = eins(kreuz(k, [.1, 1, .3])), e2 = kreuz(k, e1);
    const bahn = []; for (let j = 0; j < 11; j++) { const w = w0 + bog * j / 10, u = eins(plus(plus(k.map(v => v * hoehe), e1, Math.cos(w)), e2, Math.sin(w))); bahn.push(plus(kn, u, kr(u) + lage + .0015 * Math.sin(ph + 1.7 * j) + (aussen ? .006 * (j / 10) ** 3 : 0))); }
    for (let r = 0; r < 2; r++) for (let j = 1; j < 10; j++) bahn[j] = bahn[j].map((v, q) => .5 * v + .25 * (bahn[j - 1][q] + bahn[j + 1][q]));
    karte(bahn, aussen ? 4 + i % 3 : i % 5, s => (aussen ? .0045 : .0072) * (1 - .4 * Math.abs(2 * s - 1)), .82 + um(.18), { quer: (j, t) => eins(kreuz(t, eins(sub(bahn[j], kn)))), kopfform: .15 });
  }
  zaehle('Knoten');
  // Lose Strähnen rund um den Kopf, je Seite gleichmässig von der Schläfe bis in den Nacken verteilt. Sie bestehen aus
  // einzelnen Haaren auf breiter Karte: Dichtes Haar auf schmaler Karte sah wie Schnur aus, gebündelt vor dem Ohr doppelt.
  const JE = je;
  for (let i = 0; i < 2 * JE; i++) {
    const seite = i % 2 ? 1 : -1, t = ((i >> 1) + .15 + .7 * zufall()) / JE, nacken = t > .74, ohr = t > .4 && t <= .74, az = seite * (60 + (ohr || nacken ? 110 : 80) * t), el = nacken ? -13 + 9 * zufall() : ohr ? 12 + 16 * zufall() : 6 + 34 * zufall();
    const d0 = richtung(az, Math.max(el, linie(az) + 1)), w0 = plus(MITTE, d0, haut(d0) + .006 + .008 * zufall()), lang = nacken ? .025 + .04 * zufall() : ohr ? .045 + .065 * zufall() : .075 + .085 * zufall(), aussen = eins([d0[0], 0, d0[2]]), n = nacken ? 12 : 23;
    const ph = 6.28 * zufall(), gang = lang / (.046 + .034 * zufall()), weit = .0045 + .0065 * zufall(), ab = .003 + .017 * zufall(), seitl = [aussen[2], 0, -aussen[0]], vorn = um(.016), bahn = [];
    for (let j = 0; j < n; j++) {
      const s = j / (n - 1), a = weit * weich(0, .3, s) * (1 - .15 * s), w = ph + 6.28 * gang * s; let p = plus(plus(plus(w0, aussen, ab * Math.sin(Math.min(1, s * 1.4) * 1.57)), [0, -1, 0], lang * s ** 1.15), seitl, vorn * s);
      const d = eins(sub(p, MITTE)), f = haut(d) + .005 - Math.hypot(...sub(p, MITTE)); if (f > 0 && p[1] > 1.57) p = plus(p, d, f);
      bahn.push(plus(plus(p, aussen, .6 * a * Math.cos(w)), seitl, a * Math.sin(w)));
    }
    // Wo die Kopfhaut die Bahn hinausschiebt, entstünde ein Knick.
    for (let k = 0; k < 2; k++) for (let j = 1; j < n - 1; j++) bahn[j] = bahn[j].map((v, q) => .5 * v + .25 * (bahn[j - 1][q] + bahn[j + 1][q]));
    // Zwei gekreuzte Karten mit fester Querrichtung, die zweite schmaler. Drehten sie sich mit der Welle, sähen sie wie geflochten aus.
    for (const dreh of i % 3 ? [0, 1] : [0]) karte(bahn, dreh || i % 4 ? 5 + (i >> 1) % 2 : 3, s => (dreh ? .0034 : .0052) * (.6 + .6 * (i % 5) / 4) * (.7 + .3 * weich(0, .2, s)) * (1 - .45 * s), .95 + um(.14), { quer: (j, t) => { const q = eins(sub(seitl, t.map(v => v * dot(seitl, t)))); return dreh ? eins(kreuz(t, q)) : q; }, kopfform: .7 });
  }
  zaehle('Locken');
  // Nacken: kurze Haare laufen über die Haargrenze nach unten aus, sonst endet das Unterhaar dort wie abgeschnitten.
  for (let i = 0; i < 56; i++) {
    const seite = i % 2 ? 1 : -1, az = seite * (98 + 82 * ((i >> 1) + zufall()) / 28), e0 = linie(az) + 4 * zufall(), lang = .012 + .018 * zufall(), dreh = seite * um(9) - seite * 4, ph = 6.28 * zufall(), bahn = [];
    for (let j = 0; j < 6; j++) { const u = j / 5, d0 = richtung(az + dreh * u + 1.6 * Math.sin(ph + 5 * u) * u, e0), quer = eins([d0[0], 0, d0[2]]), frei = plus(plus(MITTE, d0, haut(d0) + .0045), [0, -1, 0], lang * u); let ein = 0;
      // Der Hals weicht unter der Haargrenze zurück: höchstens so weit nach innen, bis die Haut erreicht ist.
      for (let k = 0; k < 14; k++) { const d = sub(plus(frei, quer, -.001 * (k + 1)), MITTE); if (Math.hypot(...d) < haut(eins(d)) + .003 + .004 * u * (i % 4) / 3) break; ein = .001 * (k + 1); } bahn.push(plus(frei, quer, -Math.min(ein, .5 * lang * u))); }
    karte(bahn, i % 3 ? 5 + (i >> 2) % 2 : 3, s => .0062 * (1 - .35 * s), .82 + um(.14), { roll: um(.35) });
  }
  zaehle('Nacken');
  // Flaum: einzelne Haare, die sich über den ganzen Umriss heben, dazu kurze am Ansatz.
  for (let i = 0; i < 84; i++) {
    const seite = i % 2 ? 1 : -1, t = ((i >> 1) + zufall()) / 42, az = i % 4 < 2 ? SCHEITEL * (1 - t) + seite * (3 + 172 * t) : seite * (30 + 145 * t), el = i % 4 < 2 ? 35 + 45 * zufall() : linie(az) + 1 + 8 * zufall();
    karte(zug(az, el, seite, .004 + .008 * zufall() ** 1.5, 12, { welle: .003 + .0025 * zufall(), ende: .3 + .4 * zufall() }), 5 + (i >> 2) % 2, s => .0036 * (1 - .4 * s), 1 + um(.18), { roll: um(1) });
  }
  zaehle('Flaum');
  return { n: aus, zahl };
}

/** Sieben Muster (0–2 dicht, 3–4 locker, 5–6 einzelne Haare), Feld 7 voll gedeckt mit Strähnenzeichnung. Rot/Grün/Blau = Helligkeit, Alpha = Deckung. */
export async function haarbild(kb = 128, h = 1024) {
  const b = kb * FELDER, d = new Uint8Array(b * h * 4), zufall = i => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
  for (let k = 0; k < FELDER; k++) {
    const voll = k === VOLL, zahl = voll ? 60 : k < 3 ? 60 : k < 5 ? 34 : 15, hoehe = new Float32Array(kb * h).fill(-1), licht = new Float32Array(kb * h).fill(.5), deck = new Float32Array(kb * h);
    if (voll) deck.fill(1);
    for (let i = 0; i < zahl; i++) {
      const q = k * 100 + i * 9.3, spitze = voll ? 1.2 : k < 5 ? .7 + .4 * zufall(q) : .8 + .25 * zufall(q), x0 = (i + .5 + .7 * (zufall(q + 1) - .5)) / zahl, zieh = k < 5 ? .12 : .5, breit = (voll ? 2 : k < 3 ? 1.8 : k < 5 ? 1.6 : 2.1) * (.7 + .6 * zufall(q + 2)), hell = .5 + .36 * zufall(q + 3) + .1 * Math.sin(x0 * 14 + k), tief = zufall(q + 4), f1 = 3 + 5 * zufall(q + 5), p1 = 6.28 * zufall(q + 6);
      for (let y = 0; y < h; y++) {
        const t = y / h, rest = klemme((spitze - t) / .22), anf = voll ? 1 : klemme(t / (.02 + .05 * zufall(q + 7)) ); if (rest <= 0) break;
        const x = (.5 + (x0 - .5) * (1 - zieh * t) * .94 + .022 * Math.sin(f1 * t + p1) + .008 * Math.sin(17 * t + p1 * 3)) * kb, w = breit * (.3 + .7 * rest) * anf;
        for (let c = Math.max(0, Math.floor(x - w - 1)); c <= Math.min(kb - 1, Math.ceil(x + w + 1)); c++) {
          const r = Math.abs(c + .5 - x), a = klemme(w - r + .5), o = y * kb + c; if (a <= 0) continue;
          if (a > deck[o]) deck[o] = a; if (a > .3 && tief > hoehe[o]) { hoehe[o] = tief; licht[o] = hell * (1.12 - .5 * (r / (w + .5)) ** 2) * (.7 + .3 * tief) * (.94 + .08 * Math.sin(9 * t + p1)); }
        }
      }
    }
    for (let y = 0; y < h; y++) for (let c = 0; c < kb; c++) { const o = (y * b + k * kb + c) * 4, v = Math.round(255 * klemme(licht[y * kb + c] * 1.12)); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = Math.round(255 * deck[y * kb + c]); }
  }
  return { d, b, h };
}
