/**
 * BRACHLAND — Verkeilter Treibholzhaufen vor den Schützblechen (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Seeseite der beiden äusseren Felder (`ort-wehr.jpg`). Holz schwimmt: Der Strom drückt es gegen Blech und Pfeiler. Jedes Teil sinkt von oben ein,
 * bis es auf einem anderen liegt oder so tief taucht, wie der Auftrieb es lässt, und muss anliegen. Die Teile kommen in die vorhandenen Netze des
 * Flutholzes. Eigener Würfel, nicht Teil von `treibholz()`: Die Strahlen (`wehrziel.ts`) und die Trefferkörper sehen den Haufen nicht.
 * Bricht das Feld, geht er mit.
 */
import { mulberry } from './props.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Punkt3, Treibstamm } from './treibholz.js';

/** Seeseitige Fläche des gehobenen Blechs als `ab` in Metern (samt Riegel); Haufen von `vorn` bis dorthin, höchstens `oben` über dem Spiegel,
 * abgesenkt bis `tauch` darunter. Je Feld `staemme` Scanstämme, `stangen` dicke Bruchstücke und `zweige` feines Astwerk (15 000 Dreiecke zusammen). */
export const HAUFEN = { blech: -.45, vorn: -2.3, oben: 1.3, tauch: -1, staemme: 9, stangen: 2, zweige: 30 } as const;

/** Kürzester Abstand zweier Strecken. */
export function streckenabstand(a: Punkt3, b: Punkt3, c: Punkt3, d: Punkt3): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], w = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const pro = (p: number[], q: number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!, k = (t: number) => Math.max(0, Math.min(1, t));
  const uu = pro(u, u), vv = pro(v, v), uv = pro(u, v), uw = pro(u, w), vw = pro(v, w), n = uu * vv - uv * uv;
  let s = n > 1e-9 ? k((uv * vw - vv * uw) / n) : 0; const t = k(vv > 1e-9 ? (uv * s + vw) / vv : 0); s = k(uu > 1e-9 ? (uv * t - uw) / uu : 0);
  return Math.hypot(w[0]! + s * u[0]! - t * v[0]!, w[1]! + s * u[1]! - t * v[1]!, w[2]! + s * u[2]! - t * v[2]!);
}

export function wehrhaufen(feld: HoehenFeld, holz: readonly Treibstamm[]): Treibstamm[] {
  const becken = feld.staubecken, W = becken?.plan.wehr, Z = W?.ziel; if (!becken || !W || !Z) return [];
  const S = becken.spiegel, [X] = becken.plan.damm.linie[0]!, halb = W.weite / 2, wurf = mulberry(178_840), aus: Treibstamm[] = [];
  const mitte = [...W.felder].sort((a, b) => a - b)[Math.floor(W.felder.length / 2)]!;
  const fest = (p: Punkt3) => Math.max(0, p[1] - hoeheAufFlaeche(feld, p[0], p[2])) + .01, auf = (a: Punkt3, b: Punkt3, t: number): Punkt3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const dick = (h: Treibstamm) => (h.art === 'wurzel' ? h.r * .6 : h.r);
  for (const m of W.felder) if (m !== mitte) {
    const nahe = holz.filter(h => (h.art === 'bruch' || h.art === 'moder') && Math.min(h.a[2], h.b[2]) < m + halb && Math.max(h.a[2], h.b[2]) > m - halb && Math.max(h.a[0], h.b[0]) > X + HAUFEN.vorn - 1);
    const teile: Treibstamm[] = [], soll = HAUFEN.staemme + HAUFEN.stangen;
    for (let versuch = 0; versuch < 4000 && teile.length < soll; versuch++) {
      const stange = teile.length >= HAUFEN.staemme, r = stange ? .062 + .02 * wurf() : .065 + .108 * wurf() ** 1.2, lang = 1.5 + 2.5 * wurf() ** 1.4;
      const kipp = (21 + 33 * wurf()) * Math.PI / 180, dreh = (wurf() - .5) * 2.2, hin = wurf() < .5 ? 1 : -1;
      const flach = lang * Math.cos(kipp), ds = Math.cos(dreh) * flach * hin, dab = Math.sin(dreh) * flach, hoch = lang * Math.sin(kipp) * (wurf() < .5 ? 1 : -1);
      // Die Führungsschienen stehen 10 cm vor der Wange.
      const quer = halb - .1 - r - .005, vor = HAUFEN.vorn + r, hinten = HAUFEN.blech - r - .005;
      if (Math.abs(ds) > 2 * quer || Math.abs(dab) > hinten - vor) continue;
      const anlage = wurf();
      let sm = (wurf() * 2 - 1) * (quer - Math.abs(ds) / 2), am = vor + Math.abs(dab) / 2 + wurf() * (hinten - vor - Math.abs(dab));
      if (anlage < .34) sm = (wurf() < .5 ? -1 : 1) * (quer - Math.abs(ds) / 2); else if (anlage < .7) am = hinten - Math.abs(dab) / 2;
      const lage = (h: number): [Punkt3, Punkt3] => [[X + am - dab / 2, S + h - hoch / 2, m + sm - ds / 2], [X + am + dab / 2, S + h + hoch / 2, m + sm + ds / 2]];
      const alle = [...nahe, ...teile], abstand = (a: Punkt3, b: Punkt3) => alle.reduce((d, o) => Math.min(d, streckenabstand(a, b, o.a, o.b) - r - dick(o)), Infinity);
      let h = HAUFEN.oben - r - Math.abs(hoch) / 2;
      if (abstand(...lage(h)) < -.02) continue;
      while (h - Math.abs(hoch) / 2 > HAUFEN.tauch && abstand(...lage(h - .01)) >= -.02) h -= .01;
      const [a, b] = lage(h), oben = h + Math.abs(hoch) / 2 + r;
      if (oben < (teile.length < 6 ? .75 : .3)) continue;
      const wange = [a, b].some(p => quer - Math.abs(p[2] - m) < .04), blech = [a, b].some(p => hinten - (p[0] - X) < .04 && p[1] - S > Z.tafel.unten - r);
      if (!wange && !blech && abstand(a, b) > .01) continue;
      const bricht = { feld: W.felder.indexOf(m), mitte: auf(a, b, .5), los: wurf(), quer: wurf() };
      teile.push({ art: stange ? 'stab' : wurf() < .6 ? 'bruch' : 'moder', a, b, r, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht });
    }
    aus.push(...teile);
    // Feines Astwerk hängt stromauf an den Teilen.
    for (let i = 0; i < HAUFEN.zweige && teile.length; i++) {
      const h = teile[Math.floor(wurf() * teile.length)]!, c = auf(h.a, h.b, .05 + .9 * wurf()), l = .35 + .8 * wurf();
      const a: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0]), c[1], c[2]];
      const b: Punkt3 = [Math.min(X + HAUFEN.blech - .03, c[0] - l * (wurf() - .2)), Math.max(S - .3, Math.min(S + HAUFEN.oben, c[1] + l * (wurf() - .4))), Math.max(m - halb + .13, Math.min(m + halb - .13, c[2] + l * (wurf() * 2 - 1)))];
      aus.push({ art: 'stab', a, b, r: .01 + .025 * wurf() ** 2, rolle: wurf() * 6.28, ruht: [fest(a), fest(b)], schwimmt: false, bricht: h.bricht! });
    }
  }
  return aus;
}
