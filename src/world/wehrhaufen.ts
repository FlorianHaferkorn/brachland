/**
 * BRACHLAND — Verkeilter Treibholzhaufen vor den Schützblechen (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Seeseite der beiden äusseren Felder (`ort-wehr.jpg`). Holz schwimmt: Der Strom drückt es gegen das Wehr. Kräftige Stämme lehnen schräg an Pfeiler oder
 * Blech, liegen über und vor den alten Stämmen und kreuzen sich; das untere Ende liegt im Wasser. Die Teile kommen in die vorhandenen Netze des
 * Flutholzes. Eigener Würfel, nicht Teil von `treibholz()`: Die Strahlen (`wehrziel.ts`) und die Trefferkörper sehen den Haufen nicht.
 * Bricht das Feld, geht er mit.
 */
import { mulberry } from './props.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Punkt3, Treibstamm } from './treibholz.js';

/** `blech`: seeseitige Fläche des gehobenen Blechs (samt Riegel) als `ab` in Metern; Haufen von `vorn` bis dorthin, die Stammmitten nicht näher als
 * `mitte`. `oben`: höchste Oberkante über dem Spiegel, `tauch`: tiefstes Ende darunter. Je Feld `staemme` Scanstämme und `zweige` Astwerk
 * (zusammen unter 15 000 Dreiecke). `nass`: Helligkeit der alten Stämme in diesen Feldern. */
export const HAUFEN = { blech: -.45, vorn: -2.9, mitte: -1.1, oben: 1.7, tauch: -1.9, staemme: 9, zweige: 30, nass: .55 } as const;

/** Kürzester Abstand zweier Strecken. */
export function streckenabstand(a: Punkt3, b: Punkt3, c: Punkt3, d: Punkt3): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], w = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const pro = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!, k = (t: number) => Math.max(0, Math.min(1, t));
  const uu = pro(u, u), vv = pro(v, v), uv = pro(u, v), uw = pro(u, w), vw = pro(v, w), n = uu * vv - uv * uv;
  let s = n > 1e-9 ? k((uv * vw - vv * uw) / n) : 0; const t = k(vv > 1e-9 ? (uv * s + vw) / vv : 0); s = k(uu > 1e-9 ? (uv * t - uw) / uu : 0);
  return Math.hypot(w[0]! + s * u[0]! - t * v[0]!, w[1]! + s * u[1]! - t * v[1]!, w[2]! + s * u[2]! - t * v[2]!);
}

function aussenfelder(feld: HoehenFeld) {
  const becken = feld.staubecken, W = becken?.plan.wehr, Z = W?.ziel; if (!becken || !W || !Z) return;
  const mitte = [...W.felder].sort((a, b) => a - b)[Math.floor(W.felder.length / 2)]!;
  return { S: becken.spiegel, X: becken.plan.damm.linie[0]![0], halb: W.weite / 2, W, Z, felder: W.felder.filter(m => m !== mitte) };
}

/** Die alten Stämme vor den äusseren Blechen sind nass und dunkel: Wasser läuft über sie. Äste und Wurzelteller gehen mit ihrem Stamm. */
export function wehrnass(feld: HoehenFeld, holz: readonly Treibstamm[]): Treibstamm[] {
  const A = aussenfelder(feld); if (!A) return [...holz];
  let nass = false;
  return holz.map(h => {
    if (h.art === 'bruch' || h.art === 'moder') nass = !h.weg && [0, .25, .5, .75, 1].some(t => { const x = h.a[0] + (h.b[0] - h.a[0]) * t - A.X, z = h.a[2] + (h.b[2] - h.a[2]) * t; return x > -5 && x < 0 && A.felder.some(m => Math.abs(z - m) < A.halb); });
    return nass && !h.bricht ? { ...h, ton: HAUFEN.nass } : h;
  });
}

export function wehrhaufen(feld: HoehenFeld, holz: readonly Treibstamm[]): Treibstamm[] {
  const A = aussenfelder(feld); if (!A) return [];
  const { S, X, halb, W, Z } = A, wurf = mulberry(179_144), aus: Treibstamm[] = [];
  const fest = (p: Punkt3) => Math.max(0, p[1] - hoeheAufFlaeche(feld, p[0], p[2])) + .01, auf = (a: Punkt3, b: Punkt3, t: number): Punkt3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const dick = (h: Treibstamm) => (h.art === 'wurzel' ? h.r * .6 : h.r);
  for (const m of A.felder) {
    const nahe = holz.filter(h => (h.art === 'bruch' || h.art === 'moder') && Math.min(h.a[2], h.b[2]) < m + halb && Math.max(h.a[2], h.b[2]) > m - halb && Math.max(h.a[0], h.b[0]) > X + HAUFEN.vorn - 1);
    const teile: Treibstamm[] = [];
    for (let versuch = 0; versuch < 60_000 && teile.length < HAUFEN.staemme; versuch++) {
      const r = .1 + .1 * wurf() ** 1.3, lang = 2.5 + 2 * wurf(), kipp = (25.2 + (wurf() < .8 ? 10 : 24) * wurf()) * Math.PI / 180;
      // Die oberen Enden verteilen sich über die Feldbreite: neun Plätze, reihum, meist am Blech.
      const quer = halb - .1 - r - .005, vor = HAUFEN.vorn + r, hinten = HAUFEN.blech - r - .005;
      const oben = teile.length < 5 ? 1.35 + .33 * wurf() : 1 + .65 * wurf(), hb = oben - r, anBlech = wurf() < .75 && hb > Z.tafel.unten;
      const platz = (teile.length * 4 % 9 + wurf()) / 9, sb = anBlech ? (2 * platz - 1) * quer : (platz < .5 ? -1 : 1) * quer;
      // Abwechselnd nach links und rechts ansteigend, dazu bis 40° auf das Blech zu: Von vorn liegen sie über Kreuz.
      const seite = sb >= 0 ? 1 : -1, dreh = .7 * wurf(), flach = lang * Math.cos(kipp), ds = seite * Math.cos(dreh) * flach, dab = Math.sin(dreh) * flach, hoch = lang * Math.sin(kipp);
      const ha = hb - hoch, xb = anBlech ? hinten : vor + dab + wurf() * (hinten - vor - dab), xa = xb - dab, sa = sb - ds;
      if (xa < vor || xb > hinten + 1e-6 || Math.abs(sa) > quer + 1e-6 || (xa + xb) / 2 > HAUFEN.mitte || ha < HAUFEN.tauch) continue;
      const a: Punkt3 = [X + xa, S + ha, m + sa], b: Punkt3 = [X + xb, S + hb, m + sb];
      if ([...nahe, ...teile].some(o => streckenabstand(a, b, o.a, o.b) - r - dick(o) < -.02)) continue;
      // Das untere Ende liegt im Wasser oder auf einem anderen Stamm.
      if (ha - r > .05 && ![...nahe, ...teile].some(o => streckenabstand(a, auf(a, b, .15), o.a, o.b) - r - dick(o) <= .02)) continue;
      const bricht = { feld: W.felder.indexOf(m), mitte: auf(a, b, .5), los: wurf(), quer: wurf() };
      teile.push({ art: wurf() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht });
    }
    aus.push(...teile);
    // Feines Astwerk hängt stromauf an den Teilen.
    for (let i = 0; i < HAUFEN.zweige && teile.length; i++) {
      const h = teile[Math.floor(wurf() * teile.length)]!, c = auf(h.a, h.b, .25 + .7 * wurf()), l = .35 + .8 * wurf();
      const a: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0]), c[1], c[2]];
      const b: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0] - l * (wurf() - .2)), Math.max(S - .3, Math.min(S + HAUFEN.oben, c[1] + l * (wurf() - .4))), Math.max(m - halb + .13, Math.min(m + halb - .13, c[2] + l * (wurf() * 2 - 1)))];
      aus.push({ art: 'stab', a, b, r: .01 + .025 * wurf() ** 2, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht: h.bricht! });
    }
  }
  return aus;
}
