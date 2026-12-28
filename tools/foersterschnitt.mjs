/**
 * D1407: Formen des Försters nach seinem Ganzkörperbild (`docs/bilder/zielbild/g150-foerster-ganz-01.jpg`). Die gerechnete Weste stand oben weit offen und lief unten zusammen, im
 * Bild ist es umgekehrt. Deshalb entsteht sie hier als eigene Fläche: Steifer Filz überspannt Hemd und Schultern, fällt ab der Achsel gerade herab, und ihre Kanten sind am Bild
 * abgelesen. Umrechnung bei 1400 Punkten Bildhöhe: Höhe = 1,416 − (Punkt − 318) / 745 m, seitlich 725 Punkte je Meter. Meter, Bindepose, vorn −z, +x ist im Bild links.
 */
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Linear durch Stützen [y, Wert], y aufsteigend. */
const zug = (S, y) => { let i = 1; while (i < S.length - 1 && S[i][0] < y) i++; const [a, u] = S[i - 1], [b, v] = S[i]; return u + (v - u) * klemme((y - a) / (b - a)); };
/** Halbe Öffnung vorn je Höhe: Hemdspalt, darüber der Halsausschnitt. */
const SPALT = { 1: [[0.89, 0.102], [0.984, 0.075], [1.011, 0.071], [1.095, 0.059], [1.172, 0.0515], [1.219, 0.045], [1.26, 0.039], [1.302, 0.0355], [1.329, 0.032], [1.357, 0.0265], [1.3775, 0.0215], [1.4, 0.02], [1.414, 0.026], [1.419, 0.036], [1.425, 0.05], [1.4327, 0.063], [1.4465, 0.082], [1.46, 0.093], [1.474, 0.097], [1.488, 0.102], [1.5017, 0.104], [1.55, 0.109]], '-1': [[0.89, 0.128], [0.984, 0.088], [1.011, 0.083], [1.095, 0.063], [1.172, 0.0555], [1.219, 0.049], [1.26, 0.043], [1.302, 0.0395], [1.329, 0.036], [1.357, 0.0305], [1.3775, 0.0255], [1.4, 0.02], [1.414, 0.026], [1.419, 0.036], [1.425, 0.05], [1.4327, 0.063], [1.4465, 0.082], [1.46, 0.093], [1.474, 0.097], [1.488, 0.102], [1.5017, 0.104], [1.55, 0.109]] };
export const WESTENMASS = { knoepfe: [1.399, 1.328, 1.257, 1.183, 1.11, 1.036, .985], halskante: 1.423 };
/** Abstand zur Schnittkante der Weste in m, positiv im Armloch. */
export const westenarmloch = (a, y) => a - .176 - .069 * stufe(1.415, 1.285, y)
  + .009 * stufe(1.398, 1.476, y);
/** Über 0 heisst weggeschnitten: Vorderkante und Hals, Saum, Armloch. */
function schnitt([x, y, z]) {
  // D1571: Hinten sitzt die Naht am Nacken, nicht auf den Schulterblättern.
  // Halbachsen der hinteren Ellipse 99 und 75 mm (Setzung). Der vordere
  // Bogen läuft ab der Kragenstufe enger, ohne die Knopfposition zu ändern.
  const a = Math.abs(x), vorn = zug(SPALT[x < 0 ? -1 : 1], y);
  const vorne = vorn - .015 * stufe(1.417, 1.463, y) - a;
  const nacken = y > 1.4 ? .099 - Math.hypot(a, Math.max(0, z - .03) * .099 / .075) : -1;
  const hals = vorne + stufe(.012, .038, z) * (nacken - vorne);
  // Die Seitennaht reicht höher in die Achsel. Am Saum zieht die
  // Hüfte den Filz an der Seite hoch, die Vorderenden hängen frei.
  const armloch = westenarmloch(a, y);
  const saum = .928 + .011 * stufe(.13, .206, a) - .03 * stufe(.2, .11, a) * stufe(.035, 0, z);
  return Math.max(hals, saum - y, y > 1.24 ? armloch : -1);
}
/** `stuetzen` = Punkte von Hemd und Körper in der Bindepose ohne Arme, `G` = Gewichte zu einem Punkt. */
export function westenform(stuetzen, gewicht) {
  const O = [0, 1.3, .02], AZ = 132, U = 30, E = 36, STEIL = 1.42, HALB = .228, reihen = [];
  const richtung = (r, w) => { if (r <= U) return { o: [0, .88 + (1.3 - .88) * r / U, .02], d: [Math.sin(w), 0, -Math.cos(w)] }; const e = (r - U) / E * STEIL; return { o: O, d: [Math.sin(w) * Math.cos(e), Math.sin(e), -Math.cos(w) * Math.cos(e)] }; };
  const R = []; for (let r = 0; r <= U + E; r++) { const zeile = []; for (let i = 0; i < AZ; i++) {
    const { o, d } = richtung(r, i / AZ * 2 * Math.PI - Math.PI); let weit = .06;
    for (const p of stuetzen) { const x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2]; if (r <= U && Math.abs(y) > .035) continue; const l = x * d[0] + y * d[1] + z * d[2]; if (l < weit) continue; const q = Math.sqrt(Math.max(0, x * x + y * y + z * z - l * l)); weit = Math.max(weit, l - q * q / .11); } // Eine rollende Kugel statt der Hülle selbst: Filz überspannt Mulden.
    zeile.push(weit + .009); } R.push(zeile); }
  // Unter der Achsel fällt der Stoff gerade: nie enger als eine Handbreit darüber, an der Seite so breit wie im Bild.
  for (let r = U + 2; r >= 0; r--) for (let i = 0; i < AZ; i++) { const w = i / AZ * 2 * Math.PI - Math.PI, seite = 1 / Math.sqrt((Math.sin(w) / HALB) ** 2 + (Math.cos(w) / .144) ** 2) * stufe(U + 4, U - 8, r); R[r][i] = Math.max(R[r][i], R[r + 1][i] * .997, r <= U ? seite : 0); }
  const roh = R.map(z => [...z]); let S = R; for (let n = 0; n < 14; n++) S = S.map((z, r) => z.map((v, i) => { const g = (a, b) => S[klemme(a, 0, U + E)][(b + AZ) % AZ]; return Math.max(roh[r][i] - .004, .4 * v + .15 * (g(r - 1, i) + g(r + 1, i) + g(r, i - 1) + g(r, i + 1))); }));
  const radius = (r, i) => { r = klemme(r, 0, U + E - 1e-6); const a = Math.floor(r), b = Math.floor(i), f = r - a, g = i - b, h = (p, q) => S[p][(q % AZ + AZ) % AZ]; return (h(a, b) * (1 - g) + h(a, b + 1) * g) * (1 - f) + (h(a + 1, b) * (1 - g) + h(a + 1, b + 1) * g) * f; };
  const ort = (r, i) => {
    const w = i / AZ * 2 * Math.PI - Math.PI, { o, d } = richtung(r, w);
    const y = o[1], seite = Math.abs(Math.sin(w)), hinten = stufe(0, -.8, Math.cos(w));
    // D1575: Taillierung und Rückenbahnen gehören zum Schnitt. Den
    // Zug an der Achsel und die Brüche über dem Bund liefert der Fall.
    const quer = Math.sin(w);
    const breite = (mitte, mass) => Math.exp(-(((y - mitte) / mass) ** 2));
    const taille = (.012 * seite + .009 * hinten) * breite(1.113, .125);
    const grund = radius(r, i);
    // D1572: Zwei breite Bahnen vom Schulterblatt zum Kreuz. Die Mittelnaht
    // hält den Filz zurück. Auch oberhalb des waagrechten Rumpfrasters die
    // tatsächliche Höhe verwenden, sonst endet der Zug abrupt bei 1,30 m.
    const hoehe = y + d[1] * grund;
    const ab = Math.abs(d[0]) * grund;
    // D1574: Die Mittelnaht hält die beiden Bahnen zusammen. Je ein
    // breiter Rücken über dem Schulterblatt, darunter fällt der Filz frei.
    const bahn = (ab - .066 - .14 * (hoehe - 1.14) - .009 * quer) / .056;
    const blatt = hinten * stufe(1.105, 1.29, hoehe) * stufe(1.475, 1.358, hoehe)
      * .016 * Math.exp(-bahn * bahn);
    const naht = hinten * stufe(.929, .988, hoehe) * stufe(1.48, 1.416, hoehe)
      * (.004 * Math.exp(-((ab / .015) ** 2)) - .003 * Math.exp(-(((ab - .024) / .018) ** 2)));
    const l = grund + blatt - naht - stufe(1.3, 1.24, y) * taille;
    return o.map((v, k) => v + d[k] * l);
  };
  // Netz, danach rücken die Randecken in der Fläche auf den Schnitt.
  const lage = [], F0 = []; for (let r = 0; r <= U + E; r++) for (let i = 0; i <= AZ; i++) lage.push([r, i]); const nr = (r, i) => r * (AZ + 1) + i, P0 = lage.map(([r, i]) => ort(r, i));
  for (let r = 0; r < U + E; r++) for (let i = 0; i < AZ; i++) { const q = [nr(r, i), nr(r, i + 1), nr(r + 1, i + 1), nr(r + 1, i)], m = [0, 1, 2].map(k => q.reduce((s, e) => s + P0[e][k], 0) / 4); if (schnitt(m) <= 0) F0.push(q); }
  const zahl = new Map(); for (const q of F0) q.forEach((a, j) => { const b = q[(j + 1) % 4], s = [a % (AZ + 1) === AZ ? a - AZ : a, b % (AZ + 1) === AZ ? b - AZ : b].sort((x, y) => x - y).join(); zahl.set(s, (zahl.get(s) ?? 0) + 1); }); const rand = new Set([...zahl].filter(e => e[1] === 1).flatMap(e => e[0].split(',').map(Number)));
  for (const e of rand) { let [r, i] = lage[e]; for (let n = 0; n < 8; n++) { const g = schnitt(ort(r, i)), a = (schnitt(ort(r + .05, i)) - schnitt(ort(r - .05, i))) / .1, b = (schnitt(ort(r, i + .05)) - schnitt(ort(r, i - .05))) / .1, l = a * a + b * b; if (l < 1e-9) break; r += klemme(-g * a / l, -.5, .5); i += klemme(-g * b / l, -.5, .5); } if (Math.hypot(r - lage[e][0], i - lage[e][1]) < 1.6) lage[e] = [r, i]; }
  const P = [], F = [], karte = [], tuch = [], neu = new Map(), bogen = [0]; for (let i = 1; i <= AZ; i++) bogen.push(bogen[i - 1] + Math.hypot(...ort(20, i).map((v, k) => v - ort(20, i - 1)[k]))); const mitte = bogen[AZ / 2];
  for (const q of F0) { const ids = q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e; if (!neu.has(s)) { neu.set(s, P.length); P.push(ort(...lage[s])); } return neu.get(s); }); F.push(ids); karte.push(q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e, [r, i] = lage[s], p = ort(r, i), w = (i + (s === e ? 0 : AZ)) / AZ * 2 * Math.PI - Math.PI; return [w * .165, p[1]]; }));
    tuch.push(q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e, [r, i] = lage[s], b = klemme(i + (s === e ? 0 : AZ), 0, AZ - 1e-6), j = Math.floor(b); return [bogen[j] + (b - j) * (bogen[j + 1] - bogen[j]) - mitte, ort(r, i)[1]]; })); }
  // Aussenseite nach aussen.
  let s = 0; F.forEach(q => { const [a, b, , d] = q.map(e => P[e]), u = b.map((v, k) => v - a[k]), v = d.map((x, k) => x - a[k]); s += (u[1] * v[2] - u[2] * v[1]) * a[0] + (u[0] * v[1] - u[1] * v[0]) * (a[2] - .02); }); if (s < 0) for (const L of [F, karte, tuch]) L.forEach((q, i) => { L[i] = [...q].reverse(); });
  return { P, F, karte, tuch, G: P.map(gewicht) };
}
/** Ärmel in der Bindepose (Arme waagrecht): weit bis über den Ellenbogen hinaus, vor der schmalen Manschette in Falten gelegt. */
export const MANSCHETTE = .054; // m, Setzung vor der Armstreckung aus D1407
// D1571: Die Achse verläuft durch die Mitten zweier Körperquerschnitte.
// Das Mittel der ungleich verteilten Hautpunkte sprang am Handgelenk.
// Maße in m, Setzungen vor der Streckung aus D1407.
export const unterarm = v => [[v < 0 ? 'lowerarm_l' : 'lowerarm_r', 1]];
function bundachse(koerper, v, ende) {
  const mitte = ab => querschnitt(koerper, 0, v * (ende - ab), 1, 2, .013)[0];
  const a = mitte(MANSCHETTE), b = mitte(.007);
  const ellbogen = mitte(.236);
  return rest => {
    const t = (MANSCHETTE - rest) / (MANSCHETTE - .007);
    return a.map((x, i) => t >= 0 ? x + (b[i] - x) * t
      : x + (ellbogen[i] - x) * klemme((rest - MANSCHETTE) / (.236 - MANSCHETTE)));
  };
}
export function manschette(koerper, v, ende) {
  const achse = bundachse(koerper, v, ende);
  // Die Naht zieht die beiden Lagen ein. Dazwischen wölbt sich die
  // Manschette an der Handwurzel leicht, der Ansatz bleibt kreisrund.
  const g = ring([[achse(MANSCHETTE), .036, .036], [achse(.007), .034, .034]],
    [0, 1, 0], [0, 0, 1], [[0, -.002], [-.03, .002], [.01, .0035], [.09, .0015], [.16, .003],
      [.56, .0032], [.94, .0027], [1, .0013], [1.09, .0035], [1.17, .002], [1.17, -.0015],
      [.08, -.0018], [0, -.002]], 28);
  for (const p of g.P) {
    const rest = ende - v * p[0], [, y, z] = achse(rest);
    const druck = stufe(.043, .01, rest);
    p[1] += .035 * druck * (p[1] - y);
    p[2] -= .026 * druck * (p[2] - z);
  }
  return { ...g, innen: achse(.03), G: g.P.map(() => unterarm(v)) };
}
export function aermelform(P, koerper, elle, ende = Math.max(...P.map(p => Math.abs(p[0])))) {
  const achsen = new Map([-1, 1].map(v => [v, bundachse(koerper, v, ende)]));
  return P.map(p => {
    const x = Math.abs(p[0]), v = Math.sign(p[0]);
    if (x < .3) return p;
    const rest = ende - x, [, cy, cz] = achsen.get(v)(rest);
    const dy = p[1] - cy, dz = p[2] - cz, r = Math.hypot(dy, dz) || 1e-6;
    // D1575: Nur der Zuschnitt. Die Manschette fasst die Mehrweite,
    // die Raffung entsteht beim Fallen auf dem bewegten Unterarm.
    const bund = stufe(MANSCHETTE + .069, MANSCHETTE + .005, rest);
    const weit = 1 + .047 * stufe(.3, elle, x) - .09 * stufe(elle + .03, elle + .13, x);
    const radius = r * weit * (1 - bund) + bund * (.034 + .002 * stufe(0, MANSCHETTE, rest));
    return [p[0], cy + dy / r * radius, cz + dz / r * radius];
  });
}
/** Hose in Bindepose. Zugaben in m, Setzungen nach der Vorlage. */
export function hosenform(P) {
  const Z = .02, M = new Map(); for (const p of P) if (p[1] < .8) { const s = Math.sign(p[0]) + ',' + Math.round(p[1] / Z), m = M.get(s) ?? [9, -9, 9, -9]; M.set(s, [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[2]), Math.max(m[3], p[2])]); }
  // D1573: Querschnittsmitten über die Nachbarhöhen mitteln. Einzelne
  // Faltenspitzen dürfen die Achse von Knie und Wade nicht versetzen.
  const achsen = new Map();
  const mitte = (v, i) => {
    const id = v + ',' + i;
    if (!achsen.has(id)) {
      let x = 0, z = 0, breit = 0, tief = 0, summe = 0;
      for (let j = -3; j <= 3; j++) {
        const m = M.get(v + ',' + (i + j));
        if (!m) continue;
        const w = 4 - Math.abs(j);
        x += w * (m[0] + m[1]) / 2;
        z += w * (m[2] + m[3]) / 2;
        breit += w * (m[1] - m[0]) / 2;
        tief += w * (m[3] - m[2]) / 2;
        summe += w;
      }
      achsen.set(id, summe ? [x, z, breit, tief].map(w => w / summe) : [v * .1, 0, .08, .08]);
    }
    return achsen.get(id);
  };
  const an = (v, y) => {
    const t = y / Z, i = Math.floor(t), a = mitte(v, i), b = mitte(v, i + 1);
    return a.map((c, k) => c + (b[k] - c) * (t - i));
  };
  return P.map(p => {
    let [x, y, z] = p;
    const v = Math.sign(x) || 1, bein = stufe(.846, .72, y);
    if (bein > 0) {
      const [cx, cz, breit, tief] = an(v, Math.min(y, .79)), w = Math.atan2(v * (x - cx), cz - z);
      const aussen = stufe(-.3, .6, Math.sin(w)), r = Math.hypot(x - cx, z - cz) || 1e-6;
      // Das Knie bleibt unter der fallenden Wollbahn. Nur die
      // Kniekehle staucht stark, die Seitennaht hält den Umriss.
      const weit = .052 + .046 * aussen + .049 * stufe(.58, .34, y);
      // D1574: Die Wolle überspannt die kleinen Dellen der vorgebeugten
      // Ausgangsform. Querschnitt aus derselben 14-cm-Zone wie die Achse.
      // Unter dem Knie bleibt Weite für den Wadenmuskel.
      const oval = 1 / Math.hypot(Math.sin(w) / Math.max(.055, breit), Math.cos(w) / Math.max(.06, tief));
      const ruhe = .72 * stufe(.235, .315, y) * stufe(.704, .566, y);
      const glatt = r + ruhe * (oval - r);
      const f = 1 + bein * (glatt * (1 + weit) / r - 1);
      // An der geteilten Schrittnaht bleibt die Mittellinie erhalten.
      x = v * Math.max(Math.min(.004, Math.abs(x)), v * (cx + (x - cx) * f));
      z = cz + (z - cz) * f;
    }
    // Der Zwickel verteilt die Zuglast auf beide Innenbeine. Die frühere
    // Absenkung um 62 mm nur in der Mitte zog einen Zipfel unter den Schritt.
    // D1573: 54 mm Durchhang auf die Breite beider Innenbeine verteilen.
    // Über dem Zwickel die Vorderhose zur Hüfte hin entlasten.
    const mitte = stufe(.162, .045, Math.abs(p[0]));
    y -= .054 * mitte * stufe(.586, .773, y) * stufe(.955, .845, y);
    return [x, y, z];
  });
}
// D1570: Hals des Stiefels nach LEISTEN in bewohnerkleid.mjs. Setzungen
// in m, mit Spiel für Leder und Polster. Beide Säume sitzen am Schienbein.
const bundmitte = (v, bein, y) => [v * (bein + .008), y, .081];
const BUNDACHSEN = [.06, .077];
export function umschlag(v, bein) {
  const mitten = [.193, .163].map(y => [bundmitte(v, bein, y), ...BUNDACHSEN]);
  const g = ring(mitten, [1, 0, 0], [0, 0, 1], [[0, -.0015], [-.04, .002],
    [0, .0045], [.1, .0035], [.24, .004], [.87, .0043], [1, .0036],
    [1.06, .001], [1.03, -.002], [.1, -.002], [0, -.0015]], 32);
  return { ...g, innen: bundmitte(v, bein, .178) };
}

/** Die letzte Stoffbahn und die Krempe teilen sich Querschnitt und Knochen.
 * Das Schnittmuster enthält ab 0,115 m den Umfang als Bogenlänge (beinkleid).
 * Die Höhen der gebeugten Standpose würden am Spielbein eine Schräge ergeben. */
export function schliesseHose(k, bein, knie) {
  const uv = [];
  k.F.forEach((q, f) => q.forEach((e, j) => { uv[e] = k.karte[f][j]; }));
  // Gleicher Zug auf einer Höhe über die ganze Kniekehle. Die Gewichte
  // der körpernahen Vorlage liessen einzelne Punkte an der Wade hängen.
  // Setzung: Übergang über 18 cm um das Kniegelenk des Skeletts.
  const G = k.P.map(([x, y], i) => {
    const seite = x < 0 ? '_l' : '_r', ab = y - knie;
    if (ab >= .16) return k.G[i];
    const wade = stufe(.09, -.09, ab);
    if (ab <= .09) return [['calf' + seite, wade], ['thigh' + seite, 1 - wade]]
      .filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
    const f = stufe(.09, .16, ab), gewichte = new Map(k.G[i].map(([b, w]) => [b, w * f]));
    const oben = 'thigh' + seite;
    gewichte.set(oben, (gewichte.get(oben) ?? 0) + 1 - f);
    const vier = [...gewichte].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const summe = vier.reduce((s, [, w]) => s + w, 0);
    return vier.map(([b, w]) => [b, w / summe]);
  });
  const P = k.P.map((p, i) => {
    const [u, h] = uv[i];
    if (h >= .35 || u < 2) return p;
    const v = u < 4 ? -1 : 1, w = (u - 4 - v) / .085;
    const m = bundmitte(v, bein, .166 + .79 * (h - .115));
    const frei = stufe(.166, .27, h);
    const y = m[1] + frei * (p[1] - m[1]);
    const sin = Math.sin(w), cos = Math.cos(w);
    const x = m[0] + BUNDACHSEN[0] * sin, z = m[2] - BUNDACHSEN[1] * cos;
    // Bis 0,22 m reicht der gepolsterte Schaft. Die erste Mulde darf
    // dort höchstens bis zur vernähten Ellipse reichen.
    const zug = stufe(.193, .218, y) * stufe(.38, .33, y);
    // Die Zugabe über dem Schaft bleibt im Schnitt. Keine vorgegebenen
    // Faltenkämme. Die Wolle stützt sich auf dem 30-mm-Umschlag ab.
    const stau = zug * (.004 + .006 * cos ** 2) * stufe(.32, .24, y);
    if (h < .285) G[i] = schienbein(v);
    return [x + frei * (p[0] - x) + sin * stau, y, z + frei * (p[2] - z) - cos * stau];
  });
  return { ...k, P, G };
}
export const schienbein = v => [[v < 0 ? 'calf_l' : 'calf_r', 1]];

/** Aufgesetzter Ring um ein Rohr: `mitten` = [Mitte, zwei Halbachsen] am Anfang und am Ende, `profil` = [Anteil des Wegs, Abstand]. `e`, `f` spannen den Querschnitt auf. */
export function ring(mitten, e, f, profil, B = 40) {
  const P = [], F = [], karte = [], [A, C] = mitten; for (const [t, h] of profil) for (let i = 0; i < B; i++) { const w = i / B * 2 * Math.PI, m = [0, 1, 2].map(k => A[0][k] + (C[0][k] - A[0][k]) * t), a = A[1] + (C[1] - A[1]) * t + h, b = A[2] + (C[2] - A[2]) * t + h; P.push(m.map((v, k) => v + e[k] * a * Math.cos(w) + f[k] * b * Math.sin(w))); }
  // Fadenlauf in Metern auch am gerundeten Bruch. Eine Projektion auf die
  // Höhe kehrt an der Innenlage um und zieht die Bindung an der Kante lang.
  const abstand = (a, b) => Math.hypot(...P[a].map((x, k) => P[b][k] - x));
  const umfang = [0], lauf = [0];
  for (let i = 0; i < B; i++) umfang.push(umfang[i] + abstand(i, (i + 1) % B));
  for (let j = 0; j + 1 < profil.length; j++) {
    lauf.push(lauf[j] + abstand(j * B, (j + 1) * B));
    for (let i = 0; i < B; i++) {
      const q = (i + 1) % B;
      F.push([j * B + i, j * B + q, (j + 1) * B + q, (j + 1) * B + i]);
      karte.push([[umfang[i], lauf[j]], [umfang[i + 1], lauf[j]],
        [umfang[i + 1], lauf[j + 1]], [umfang[i], lauf[j + 1]]]);
    }
  }
  return { P, F, karte };
}
/** Mitte und Halbachsen des Querschnitts bei `wert` auf Achse `achse`, über die Achsen `a` und `b`. */
export function querschnitt(P, achse, wert, a, b, weit = .006) { const Q = P.filter(p => Math.abs(p[achse] - wert) < weit), s = k => [Math.min(...Q.map(p => p[k])), Math.max(...Q.map(p => p[k]))], x = s(a), y = s(b), m = [0, 0, 0]; m[achse] = wert; m[a] = (x[0] + x[1]) / 2; m[b] = (y[0] + y[1]) / 2; return [m, (x[1] - x[0]) / 2, (y[1] - y[0]) / 2]; }
