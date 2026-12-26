/** Bierbank, Holzstapel mit Plane, Eichenfass, Blecheimer und Hofboden am Wirtshaus (D1410). Maße in Metern, fest je Saat. */
import * as THREE from 'three';
import { imRahmen, mal, Netzbau, ton, type P3, type Rahmen } from './netzbau.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { ausHof, BIERBANK, ECKE, EIMER, FASS, HOFBREITE, hoferde, HOFLAENGE, HOLZSTAPEL, pfuetze } from './wirtshof.js';

type Hoehe = (x: number, z: number) => number;
export interface Hofsachen { holz: THREE.BufferGeometry; blech: THREE.BufferGeometry; tuch: THREE.BufferGeometry }

/** Rahmen an einer Hofstelle: z zeigt von der Traufwand weg, x von außen gesehen nach rechts, also vom Eck weg. */
function stelle(a: number, b: number, hoehe: Hoehe, dreh = 0): Rahmen {
  const [x, z] = ausHof(a, b), w = Math.atan2(ECKE.bx, ECKE.bz) + dreh;
  return { x, y: hoehe(x, z), z, nx: Math.sin(w), nz: Math.cos(w) };
}

function bank(r: Rahmen, holz: Netzbau, blech: Netzbau, tuch: Netzbau) {
  const { lang, breit, hoch } = BIERBANK, l = lang / 2, q = breit / 2, brett = ton('#8d7a5f');
  // Sitz aus einem Brett mit abgestoßenen Kanten, darunter zwei Querleisten.
  holz.kasten(r, -l, l, hoch - .028, hoch, -q, q, brett, 'vhlrou');
  for (const x of [-l + .12, l - .16]) holz.kasten(r, x, x + .04, hoch - .055, hoch - .028, -q + .01, q - .01, mal(brett, .7), 'vhlru');
  const gruen = ton('#4e5a4a'), rohr = (p: readonly P3[], d = .0125) => blech.rohr(p.map(e => imRahmen(r, ...e)), d, 6, gruen);
  for (const s of [-1, 1]) {
    const x = s * (l - .30), innen = s * (l - .72);
    rohr([[x, hoch - .035, -q + .035], [x + s * .015, .015, -q + .015], [x + s * .015, .015, q - .015], [x, hoch - .035, q - .035]]);
    rohr([[x, hoch * .42, -q + .03], [x, hoch * .42, q - .03]], .009);
    rohr([[x, hoch * .42, 0], [innen, hoch - .035, 0]], .009);
  }
  // Handtuch über dem Sitz, vorne länger als hinten.
  const n = 14, breite = .34, leinen = ton('#9b907b'), rot = ton('#7b4034');
  const linie = [[-.20, hoch - .16], [-.145, hoch - .02], [-.125, hoch + .008], [0, hoch + .012], [.125, hoch + .008], [.145, hoch - .02], [.150, hoch - .10], [.152, hoch - .19], [.150, hoch - .28]] as const;
  const P = (i: number, k: number): P3 => { const [z, y] = linie[k], u = i / n, haengt = Math.abs(z) > .14 ? 1 : .15, f = Math.sin(u * 15 + k * .3) * .012 * haengt * (1 + k * .06); return imRahmen(r, .42 + (u - .5) * breite * (1 - .04 * haengt), y + (haengt < 1 ? .002 * Math.sin(u * 9) : 0), z + Math.sign(z) * (f + .010)); };
  for (let k = 0; k + 1 < linie.length; k++) for (let i = 0; i < n; i++) {
    const oben = Math.abs(linie[k][0] + linie[k + 1][0]) < .2, e = [P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)], falte = .8 + .22 * Math.sin((i + .5) / n * 15 + k * .3 + 1.2);
    const streifen = k === 7 || k === 0 ? (i % 2 ? rot : leinen) : i === 1 || i === n - 2 ? mal(rot, .9) : leinen;
    const g = linie[k][0] + linie[k + 1][0] < 0 ? -1 : 1;
    tuch.viereck(e, oben ? [0, 1, 0] : [r.nx * g, 0, r.nz * g], e.map((_, j) => [i * .3 + (j % 3 ? .3 : 0), k * .3 + (j > 1 ? .3 : 0)] as const), mal(streifen, falte));
  }
}

function stapel(hoehe: Hoehe, holz: Netzbau, tuch: Netzbau) {
  const { a0, a1, b0, tief, hoch } = HOLZSTAPEL, wurf = mulberry(77), mitte = (a0 + a1) / 2, r = stelle(mitte, b0, hoehe), halb = (a1 - a0) / 2;
  // Zwei Unterleger, darauf Scheite von 6 bis 15 cm; jede Lage liegt in den Lücken der unteren.
  for (const z of [.10, tief - .12]) holz.kasten(r, -halb - .04, halb + .04, -.02, .06, z, z + .08, ton('#57493a'));
  const oben = (x: number) => hoch * (1 - .30 * Math.abs(x / halb) ** 3) - .05 + .04 * Math.sin(x * 5);
  const scheite: { x: number; y: number; r: number }[] = [];
  for (let versuch = 0; versuch < 3600 && scheite.length < 130; versuch++) {
    const rad = versuch < 700 ? .055 + .022 * wurf() : .034 + .022 * wurf(), x = (wurf() * 2 - 1) * (halb - rad);
    // Fällt von oben, bis es aufliegt.
    let y = .06 + rad;
    for (const s of scheite) { const d = Math.abs(x - s.x), m = rad + s.r; if (d < m) y = Math.max(y, s.y + Math.sqrt(m * m - d * d) * .985); }
    if (y + rad < oben(x)) scheite.push({ x, y, r: rad });
  }
  const rinde = ['#54473a', '#5f5142', '#4b4138', '#6a5a48'].map(t => ton(t)), schnitt = ['#a68a62', '#957a55', '#b09570', '#84705a'].map(t => ton(t));
  for (const s of scheite) {
    const n = 9, vor = tief + (wurf() - .5) * .07, hinten = .02, start = wurf() * 6, form = Array.from({ length: n }, () => .88 + .2 * wurf()), kern = schnitt[Math.floor(wurf() * 4)], aussen = rinde[Math.floor(wurf() * 4)];
    // Ein Drittel ist gespalten: eine flache Seite statt runder Rinde.
    const spalt = wurf() < .35 ? wurf() * 6 : null, x = wurf() * .02, k = (i: number, z: number): P3 => { const w = start + i / n * Math.PI * 2; let q = s.r * form[i % n]; if (spalt !== null) q = Math.min(q, s.r * .35 / Math.max(.05, Math.cos(w - spalt))); return imRahmen(r, s.x + Math.cos(w) * q + x * z, s.y + Math.sin(w) * q, z); };
    const m = imRahmen(r, s.x + x * vor, s.y, vor + .002);
    for (let i = 0; i < n; i++) {
      const w = start + (i + .5) / n * Math.PI * 2, c = Math.cos(w), si = Math.sin(w), e = [k(i, hinten), k(i + 1, hinten), k(i + 1, vor), k(i, vor)], flach = spalt !== null && Math.cos(w - spalt) > .45;
      holz.viereck(e, [r.nz * c, si, -r.nx * c], [[i * .05, 0], [i * .05 + .05, 0], [i * .05 + .05, tief], [i * .05, tief]], flach ? mal(kern, .8) : aussen);
      const rad = (p: number): [number, number] => [.3 + Math.cos(start + p / n * 6.283) * s.r, .3 + Math.sin(start + p / n * 6.283) * s.r];
      holz.viereck([m, k(i, vor), k(i + 1, vor), m], [r.nx, 0, r.nz], [[.3, .3], rad(i), rad(i + 1), [.3, .3]], [mal(kern, 1.05), mal(kern, .72), mal(kern, .72), mal(kern, 1.05)]);
    }
  }
  // Einzelne Scheite davor.
  for (const [a, b, w, rad] of [[a1 + .18, .62, .5, .05], [a1 + .02, .86, 1.2, .042], [a0 + .3, .92, 1.8, .045]] as const) {
    const [x, z] = ausHof(a, b), y = hoehe(x, z) + rad * .8, d = [Math.cos(w) * .19, Math.sin(w) * .19];
    holz.rohr([[x - d[0], y, z - d[1]], [x + d[0], y + .01, z + d[1]]], rad, 8, rinde[1], true);
  }
  // Plane aus grobem Sackleinen: liegt auf den Scheiten auf, hängt vorne und an den Seiten in Falten.
  const nx = 40, ny = 22, sack = ton('#968a72'), lage = (i: number, j: number): P3 => {
    const u = (i / nx - .5) * 2, v = j / ny, x0 = u * (halb + .20), rand = Math.max(0, Math.abs(x0) - halb + .06), z0 = -.02 + v * (tief + .30), vorn = Math.max(0, z0 - tief - .045);
    const stuetze = Math.max(oben(Math.max(-halb, Math.min(halb, x0))) + .035, .1) + .028 * (wertrauschen(x0 * 7 + 40, z0 * 7, 5) - .5) + .012 * Math.sin(x0 * 17);
    const falte = Math.sin(x0 * 19 + 2 * Math.sin(x0 * 5)) * .020 * Math.min(1, vorn * 6) + Math.sin(z0 * 21) * .018 * Math.min(1, rand * 6), tiefer = vorn * (1.05 + .5 * wertrauschen(x0 * 2.2 + 9, 1, 6));
    return imRahmen(r, x0 - Math.sign(x0) * rand * .75 + (rand > 0 ? Math.sign(x0) * falte : 0), stuetze - tiefer - rand * 1.35, Math.min(z0, tief + .05) + falte);
  };
  const p = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => lage(i, j)));
  const V = (q: P3) => new THREE.Vector3(...q), normal = p.map((zeile, j) => zeile.map((_, i): P3 => {
    const a = V(p[j][Math.min(nx, i + 1)]).sub(V(p[j][Math.max(0, i - 1)])), b = V(p[Math.min(ny, j + 1)][i]).sub(V(p[Math.max(0, j - 1)][i])), n = a.cross(b).normalize();
    if (n.y < 0 || n.y < .02 && n.x * r.nx + n.z * r.nz < 0) n.negate();
    return [n.x, n.y, n.z];
  }));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const e = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const, f = .84 + .3 * wertrauschen(i * .3, j * .3, 8) - (j > ny - 2 ? .15 : 0);
    // Ausgefranster Saum: einzelne Felder am Rand fehlen.
    if (j === ny - 1 && wertrauschen(i * .9, 4, 12) > .66) continue;
    tuch.viereck(e.map(([a, b]) => p[b][a]), normal[j][i], e.map(([a, b]) => [a * .11, b * .11] as const), mal(sack, f), e.map(([a, b]) => normal[b][a]));
  }
}

function fass(r: Rahmen, holz: Netzbau, blech: Netzbau) {
  const { hoch, bauch, kopf } = FASS, dauben = 18, eck = dauben * 2, stufen = 9, wurf = mulberry(5);
  const rad = (t: number) => kopf + (bauch - kopf) * Math.sin(Math.PI * t) ** .8, toene = Array.from({ length: dauben }, () => mal(ton('#6d6152'), .78 + .4 * wurf()));
  const P = (w: number, q: number, y: number): P3 => imRahmen(r, Math.cos(w) * q, y, Math.sin(w) * q), N = (w: number, y = 0): P3 => { const l = Math.hypot(1, y), c = Math.cos(w) / l, s = Math.sin(w) / l; return [r.nz * c + r.nx * s, y / l, -r.nx * c + r.nz * s]; };
  for (let j = 0; j < stufen; j++) for (let i = 0; i < eck; i++) {
    const t0 = j / stufen, t1 = (j + 1) / stufen, w = (k: number) => k / eck * Math.PI * 2, d = Math.floor(i / 2), fuge = (k: number) => k % 2 ? 0 : -.0045;
    const e = [P(w(i), rad(t0) + fuge(i), t0 * hoch), P(w(i + 1), rad(t0) + fuge(i + 1), t0 * hoch), P(w(i + 1), rad(t1) + fuge(i + 1), t1 * hoch), P(w(i), rad(t1) + fuge(i), t1 * hoch)];
    const neig = -(rad(t1) - rad(t0)) / (hoch / stufen), breit = 2 * Math.PI * bauch / eck, u = (k: number) => k * breit + d * .31, nass = .55 + .45 * Math.min(1, t0 * 5 + .2), f = (k: number) => mal(toene[d], (k % 2 ? 1 : .55) * nass);
    holz.viereck(e, N(w(i + .5), neig), [[u(i), t0 * hoch], [u(i + 1), t0 * hoch], [u(i + 1), t1 * hoch], [u(i), t1 * hoch]], [f(i), f(i + 1), f(i + 1), f(i)], [N(w(i), neig), N(w(i + 1), neig), N(w(i + 1), neig), N(w(i), neig)]);
  }
  // Deckel 3 cm unter dem Rand der Dauben, aus sechs Brettern; Reifen aus Bandeisen.
  const y = hoch - .032, innen = kopf - .018;
  for (let i = 0; i < eck; i++) holz.viereck([P(0, 0, y - .012), P(i / eck * 6.2832, innen, y - .012), P((i + 1) / eck * 6.2832, innen, y - .012), P(0, 0, y - .012)], [0, 1, 0], [[0, 0], [.1, 0], [.1, .1], [0, 0]], [.006, .005, .004]);
  for (let i = 0; i < 6; i++) {
    const x0 = -innen + i * innen / 3, x1 = x0 + innen / 3 - .004, q = (x: number) => Math.sqrt(Math.max(0, innen * innen - x * x)), e: P3[] = [imRahmen(r, x0, y, -q(x0)), imRahmen(r, x1, y, -q(x1)), imRahmen(r, x1, y, q(x1)), imRahmen(r, x0, y, q(x0))];
    holz.viereck(e, [0, 1, 0], [[x0, -q(x0)], [x1, -q(x1)], [x1, q(x1)], [x0, q(x0)]], mal(ton('#786b59'), .85 + .3 * wurf()));
  }
  for (let i = 0; i < eck; i++) {
    const w0 = i / eck * 6.2832, w1 = (i + 1) / eck * 6.2832, m = (w0 + w1) / 2;
    holz.viereck([P(w0, kopf, hoch), P(w1, kopf, hoch), P(w1, innen, hoch), P(w0, innen, hoch)], [0, 1, 0], [[i * .05, 0], [i * .05 + .05, 0], [i * .05 + .05, .02], [i * .05, .02]], mal(ton('#786b59'), .9));
    holz.viereck([P(w0, innen, y), P(w1, innen, y), P(w1, innen, hoch), P(w0, innen, hoch)], [-N(m)[0], 0, -N(m)[2]], [[i * .05, 0], [i * .05 + .05, 0], [i * .05 + .05, .03], [i * .05, .03]], mal(ton('#5b4a38'), .7));
  }
  const eisen = ton('#565451');
  for (const [t, b] of [[.045, .042], [.27, .036], [.73, .036], [.955, .042]] as const) for (let i = 0; i < 28; i++) {
    const w0 = i / 28 * 6.2832, w1 = (i + 1) / 28 * 6.2832, y0 = t * hoch - b / 2, y1 = y0 + b, r0 = rad(Math.max(0, t - b / 2 / hoch)) + .005, r1 = rad(Math.min(1, t + b / 2 / hoch)) + .005;
    blech.viereck([P(w0, r0, y0), P(w1, r0, y0), P(w1, r1, y1), P(w0, r1, y1)], N((w0 + w1) / 2), [[i * .07, 0], [i * .07 + .07, 0], [i * .07 + .07, b], [i * .07, b]], eisen, [N(w0), N(w1), N(w1), N(w0)]);
    blech.viereck([P(w0, r1, y1), P(w1, r1, y1), P(w1, r1 - .006, y1), P(w0, r1 - .006, y1)], [0, 1, 0], [[0, 0], [.07, 0], [.07, .006], [0, .006]], mal(eisen, 1.2));
  }
}

function eimer(r: Rahmen, blech: Netzbau) {
  const h = .29, u = .105, o = .145, n = 20, zink = ton('#777a73'), P = (w: number, q: number, y: number): P3 => imRahmen(r, Math.cos(w) * q, y, Math.sin(w) * q), N = (w: number, s = 1): P3 => [(r.nz * Math.cos(w) + r.nx * Math.sin(w)) * s, .1, (-r.nx * Math.cos(w) + r.nz * Math.sin(w)) * s];
  for (let i = 0; i < n; i++) for (const s of [1, -1]) for (const [t0, t1, f] of [[0, .22, .75], [.22, .30, 1.15], [.30, 1, 1]] as const) {
    const w0 = i / n * 6.2832, w1 = (i + 1) / n * 6.2832, q = (t: number) => u + (o - u) * t - (s < 0 ? .003 : t === .22 || t === .30 ? -.003 : 0);
    blech.viereck([P(w0, q(t0), t0 * h), P(w1, q(t0), t0 * h), P(w1, q(t1), t1 * h), P(w0, q(t1), t1 * h)], N((w0 + w1) / 2, s), [[i * .045, t0 * h], [i * .045 + .045, t0 * h], [i * .045 + .045, t1 * h], [i * .045, t1 * h]], mal(zink, s < 0 ? .4 * (.5 + t1) : f), [N(w0, s), N(w1, s), N(w1, s), N(w0, s)]);
  }
  const kreis = (q: number, y: number) => Array.from({ length: n + 1 }, (_, i) => P(i / n * 6.2832, q, y));
  blech.rohr(kreis(o, h), .007, 6, mal(zink, 1.15)); blech.rohr(kreis(u, .006), .006, 5, mal(zink, .8));
  for (let i = 0; i < n; i++) blech.viereck([P(0, 0, .03), P(i / n * 6.2832, u, .03), P((i + 1) / n * 6.2832, u, .03), P(0, 0, .03)], [0, 1, 0], [[0, 0], [.1, 0], [.1, .1], [0, 0]], mal(zink, .22));
  // Bügel liegt nach vorn auf dem Rand.
  blech.rohr(Array.from({ length: 13 }, (_, i) => { const w = i / 12 * Math.PI; return imRahmen(r, Math.cos(w) * (o + .006), h - .012 + Math.sin(w) * .035, Math.sin(w) * (o + .020)); }), .0036, 5, mal(zink, .7));
}

export function baueHofsachen(hoehe: Hoehe): Hofsachen {
  const holz = new Netzbau(), blech = new Netzbau(), tuch = new Netzbau();
  bank(stelle(BIERBANK.a, BIERBANK.b, hoehe, BIERBANK.dreh), holz, blech, tuch);
  stapel(hoehe, holz, tuch);
  fass(stelle(FASS.a, FASS.b, hoehe, .4), holz, blech);
  eimer(stelle(EIMER.a, EIMER.b, hoehe, -.5), blech);
  return { holz: holz.geometrie(), blech: blech.geometrie(), tuch: tuch.geometrie() };
}

/** Bodenfläche des Hofs, 1,5 cm über dem Gelände. `erde` trägt Tritt, Pfütze (Meter bis zum Ufer) und die Hoflage. */
export function baueHofboden(hoehe: Hoehe): THREE.BufferGeometry {
  const schritt = .25, na = Math.round((HOFLAENGE + .3) / schritt), nb = Math.round((HOFBREITE + .3) / schritt), ort: number[] = [], uv: number[] = [], werte: number[] = [], index: number[] = [];
  for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
    const a = i * schritt - .25, b = j * schritt - .25, [x, z] = ausHof(a, b), e = hoferde(Math.max(0, a), Math.max(0, b)), p = pfuetze(a, b);
    ort.push(x, hoehe(x, z) + .015, z); uv.push(a / 3, b / 3); werte.push(e, Math.max(-1, p));
  }
  const w = na + 1;
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
    const k = j * w + i, e = [k, k + 1, k + w, k + w + 1];
    if (e.every(q => werte[q * 2] < .12)) continue;
    index.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('erde', new THREE.Float32BufferAttribute(werte, 2));
  g.setIndex(index); g.computeVertexNormals();
  if (g.getAttribute('normal').getY(index[0]) < 0) { for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; g.setIndex(index); g.computeVertexNormals(); }
  return g;
}
