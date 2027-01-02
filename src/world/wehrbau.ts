/**
 * BRACHLAND — Betonwehr am Stauwehr (D1780, mit `?flut=1`; `?wehr=0` zeigt den Stand davor, nur den Verhau)
 *
 * Das Wehr ist erfunden, seine Bauteile nicht. Vorlage: Foto des Mühlbachwehrs in Berchtesgaden (Renardo la vulpo, CC BY-SA 4.0,
 * nur angesehen): Betonpfeiler, dazwischen Schütze zum Heben, darüber ein Bedienungssteg mit Rohrgeländer. Abweichungen: Tafeln aus Stahl
 * statt Holz und eine Winde mit Handrad (Zielbild vom 31.12.2026); das Dach fehlt, nach fünfzig Jahren ist es verfallen.
 * Alle Schütze stehen offen (`content/fragmente/stauwehr.json`). Über dem mittleren Feld ist der Steg gebrochen und die Tafel hängt schief.
 *
 * Masse in `content/staubecken.json` (`flut.wehr`, Spielmeter). Längs `s` läuft von Süden nach Norden, `ab` stromab.
 */
import * as THREE from 'three';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import type { Huettenplan } from './wehrhuette.js';
import type { Umgebungsplan } from './wehrumgebung.js';

export interface Wehrplan {
  /** Enden der Mauer (z); dort steckt sie im Hang. */
  sued: number; nord: number;
  /** Mitten der drei Felder (z), lichte Weite, Dicke der Pfeiler. */
  felder: readonly number[]; weite: number; pfeiler: number;
  /** Mauerkrone und Unterkante des Stegs über dem Spiegel; Breite der Krone; Anlauf der Talseite (Meter je Meter Höhe). */
  krone: number; steg: number; dick: number; anlauf: number;
  /** D1786: Zusatzmasse der Fassung nach den Zielbildern. */ ziel?: Zielplan;
}
/** Unterkante über dem Spiegel, Höhe des Blechs, Schieflage über die Feldweite; alles Meter. */
export interface Tafelmass { unten: number; hoch: number; kipp: number }
export interface Zielplan { /** D1788: Sohle der äusseren Felder unter dem Spiegel. Vor dem Bruch dichtet ein Pfropf aus Holz und Schlamm sie ab. */ schwellen?: readonly { z: number; tiefe: number }[]; umgebung: Umgebungsplan; /** D1788: Unterkante des Stegs über dem Spiegel, statt `Wehrplan.steg`. */ steg: number; /** Mauer am Südende: bis zum Steg hoch, dann Treppe zum Hang. `fuss`: unterste Stufe über dem Spiegel. */ seitenmauer: { fuss: number; stufen: number; auftritt: number }; tafel: Tafelmass; tafelmitte: Tafelmass; /** So tief hängt der gebrochene Steg, so weit ist die Winde darauf gesackt und gekippt (Grad). */ bruch: { tief: number; winde: number; kipp: number }; /** Ausspülung am Pfeilerfuss: Tiefe und Höhe über dem Bett. */ fuss: { tief: number; hoch: number }; /** Kleines Schieberhaus am Nordende, ersetzt das amtliche Haus. */ huette?: Huettenplan }
export interface Wehrbau { beton: THREE.BufferGeometry; stahl: THREE.BufferGeometry; sperren: [x: number, z: number, r: number][] }

export type P = readonly [ab: number, y: number, z: number];
/** Sammelt Vierecke mit Kachelmass in Metern; die Normale zeigt aus `a, b, c` nach der Rechte-Hand-Regel. */
export class Netz {
  readonly ort: number[] = []; readonly normal: number[] = []; readonly uv: number[] = [];
  constructor(protected readonly x0: number, protected readonly kachel: number) {}
  viereck(a: P, b: P, c: P, d: P) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-9) return;
    const f = n.map(Math.abs), achse = f[1] > f[0] && f[1] > f[2] ? 1 : f[0] > f[2] ? 0 : 2;
    for (const p of [a, b, c, a, c, d]) {
      this.ort.push(this.x0 + p[0], p[1], p[2]); this.normal.push(n[0] / l, n[1] / l, n[2] / l);
      this.uv.push((achse === 0 ? p[2] : p[0]) / this.kachel, (achse === 1 ? p[2] : p[1]) / this.kachel);
    }
  }
  /** Prisma über einem Grundriss in (ab, z), von oben gesehen im Uhrzeigersinn; `fuss` weitet ihn unten auf. */
  prisma(oben: readonly (readonly [number, number])[], y0: number, y1: number, fuss = oben, unten = false) {
    const n = oben.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.viereck([fuss[i][0], y0, fuss[i][1]], [oben[i][0], y1, oben[i][1]], [oben[j][0], y1, oben[j][1]], [fuss[j][0], y0, fuss[j][1]]); }
    for (let i = 1; i + 1 < n; i += 2) { const k = Math.min(i + 2, n) % n; this.viereck([oben[0][0], y1, oben[0][1]], [oben[k][0], y1, oben[k][1]], [oben[i + 1][0], y1, oben[i + 1][1]], [oben[i][0], y1, oben[i][1]]); }
    // Was über Luft liegt, hat eine Unterseite.
    if (unten) this.viereck([fuss[0][0], y0, fuss[0][1]], [fuss[1][0], y0, fuss[1][1]], [fuss[2][0], y0, fuss[2][1]], [fuss[3][0], y0, fuss[3][1]]);
  }
  /** Balken zwischen zwei Punkten mit rechteckigem Querschnitt, an den Enden offen genug klein. `offen`: ohne Stirnflächen, wenn beide Enden in anderen Teilen stecken. */
  stab(a: P, b: P, h: number, t: number, offen = false) {
    const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), q = new THREE.Vector3(0, 1, 0); if (Math.abs(v.y) > .9) q.set(1, 0, 0);
    const s = new THREE.Vector3().crossVectors(v, q).normalize(), o = new THREE.Vector3().crossVectors(s, v), e = (p: P, x: number, y: number): P => [p[0] + s.x * x * t / 2 + o.x * y * h / 2, p[1] + s.y * x * t / 2 + o.y * y * h / 2, p[2] + s.z * x * t / 2 + o.z * y * h / 2];
    const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [x, y] = R[i], [x1, y1] = R[(i + 1) % 4]; this.viereck(e(a, x, y), e(a, x1, y1), e(b, x1, y1), e(b, x, y)); }
    if (offen) return;
    this.viereck(e(a, -1, 1), e(a, 1, 1), e(a, 1, -1), e(a, -1, -1)); this.viereck(e(b, -1, -1), e(b, 1, -1), e(b, 1, 1), e(b, -1, 1));
  }
  fertig(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeBoundingSphere(); return g;
  }
}
export const recht = (a0: number, a1: number, z0: number, z1: number) => [[a0, z0], [a1, z0], [a1, z1], [a0, z1]] as const;

export function baueWehr(feld: HoehenFeld): Wehrbau | undefined {
  const becken = feld.staubecken, W = becken?.plan.wehr; if (!becken || !W) return;
  const S = becken.spiegel, X = becken.plan.damm.linie[0][0], halb = W.dick / 2, beton = new Netz(X, 2.4), stahl = new Netz(X, 1.6), zuf = mulberry(172_601), sperren: Wehrbau['sperren'] = [];
  const grund = (ab: number, z: number) => hoeheAufFlaeche(feld, X + ab, z), krone = S + W.krone, steg = S + W.steg, felder = [...W.felder].sort((a, b) => b - a);
  // Pfeiler stehen links und rechts jedes Felds; aussen schliesst die Mauer an.
  const kanten = [...new Set(felder.flatMap(m => [m + (W.weite + W.pfeiler) / 2, m - (W.weite + W.pfeiler) / 2]).map(z => Math.round(z * 100) / 100))].sort((a, b) => b - a);

  // Mauer: Schwergewichtsprofil, wasserseitig senkrecht, talseitig mit Anlauf, in Betonierabschnitten von rund fünf Metern.
  const mauer = (von: number, bis: number) => {
    const n = Math.max(1, Math.round((von - bis) / 5));
    for (let i = 0; i < n; i++) {
      const z1 = von + (bis - von) * i / n - (i ? .012 : 0), z0 = von + (bis - von) * (i + 1) / n + .012;
      let tief = Infinity; for (const z of [z0, (z0 + z1) / 2, z1]) for (const ab of [-1.2, 0, 1.2, 2.4]) tief = Math.min(tief, grund(ab, z));
      const y0 = tief - .8, auf = W.anlauf * (krone - y0), hoehe = krone - .24;
      beton.prisma(recht(-halb, halb, z0, z1), y0, hoehe, recht(-halb, halb + auf, z0, z1));
      // Abdeckplatte mit Überstand; einzelne sind abgewittert, dort stehen Eisen heraus.
      const fehlt = i > 0 && i < n - 1 && zuf() < .22;
      if (!fehlt) { const platte = recht(-halb - .09, halb + .12, z0, z1); beton.prisma(platte, hoehe, krone, platte, true); }
      else for (let z = z0 + .3; z < z1; z += .45) stahl.stab([-.1 + .2 * zuf(), hoehe - .1, z], [-.25 + .5 * zuf(), hoehe + .2 + .25 * zuf(), z + (zuf() - .5) * .3], .016, .016);
    }
    for (let z = von; z > bis; z -= .8) sperren.push([X, z, halb + .1]);
  };
  mauer(W.sued, kanten[0] + W.pfeiler / 2); mauer(kanten[kanten.length - 1] - W.pfeiler / 2, W.nord);

  // Pfeiler: Vorkopf spitz gegen den Strom, dahinter rechteckig; oben liegt der Steg auf.
  const p = W.pfeiler / 2, vorn = -2.1, hinten = 2.5;
  for (const z of kanten) {
    let tief = Infinity; for (const ab of [vorn, 0, hinten]) tief = Math.min(tief, grund(ab, z));
    beton.prisma([[vorn - .7, z], [vorn, z - p], [hinten, z - p], [hinten, z + p], [vorn, z + p]], tief - .8, S + 1.5);
    beton.prisma(recht(-1.15, 1.35, z - p, z + p), S + 1.5, steg);
    for (const ab of [vorn, -.9, .3, 1.5, hinten - .3]) sperren.push([X + ab, z, p + .05]);
  }

  // Steg, Schütz, Winde je Feld. Im mittleren hat das Tier den Steg durchgedrückt.
  const mitte = Math.floor(felder.length / 2);
  const gelaender = (ab: number, von: number, bis: number, y: number) => {
    const n = Math.round((von - bis) / 1.55), stuetze = (i: number): P => [ab + (zuf() - .5) * .05, y, von + (bis - von) * i / n];
    let vor: { p: P; q: P } | undefined;
    for (let i = 0; i <= n; i++) {
      const a = stuetze(i), schief = zuf() < .18 ? (zuf() - .5) * .9 : (zuf() - .5) * .06, q: P = [a[0] + schief, a[1] + 1.05 - Math.abs(schief) * .3, a[2] + schief * .4];
      if (zuf() < .12 && i > 0 && i < n) { vor = undefined; continue; }
      stahl.stab(a, q, .05, .05);
      if (vor && zuf() > .14) for (const t of [.52, 1]) stahl.stab([vor.p[0] + (vor.q[0] - vor.p[0]) * t, vor.p[1] + (vor.q[1] - vor.p[1]) * t, vor.p[2] + (vor.q[2] - vor.p[2]) * t], [a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t, a[2] + (q[2] - a[2]) * t], .04, .04);
      vor = { p: a, q };
    }
  };
  const dicke = .28, aussen = [kanten[0] + p + .06, kanten[kanten.length - 1] - p - .06], feldplatte = (z0: number, z1: number) => { const f = recht(-1.2, 1.4, z0, z1); beton.prisma(f, steg, steg + dicke, f, true); };
  felder.forEach((m, i) => {
    const z0 = m - W.weite / 2, z1 = m + W.weite / 2, bruch = i === mitte;
    const links = i === 0 ? aussen[0] : z1 + W.pfeiler / 2, rechts = i === felder.length - 1 ? aussen[1] : z0 - W.pfeiler / 2;
    if (!bruch) { feldplatte(rechts, links); gelaender(-1.12, links, rechts, steg + dicke); gelaender(1.32, links, rechts, steg + dicke); }
    else for (const [a, b, r] of [[links, links - 1.7, 1], [rechts + 1.25, rechts, -1]] as const) {
      const ende = r > 0 ? b : a, fest = r > 0 ? a : b;
      feldplatte(Math.min(fest, ende), Math.max(fest, ende));
      for (let ab = -1; ab < 1.3; ab += .32) { const l = .35 + .6 * zuf(); stahl.stab([ab, steg + .08, ende], [ab + (zuf() - .5) * .25, steg + .02 - .45 * l * zuf(), ende - r * l], .02, .02); }
    }
    // Führungsschienen an den Pfeilerwangen.
    for (const z of [z0 + .06, z1 - .06]) for (const ab of [-.42, -.1]) stahl.stab([ab, S - 2.2, z], [ab, steg, z], .1, .1);
    // Die gehobene Tafel: Blech mit Querriegeln, im mittleren Feld auf einer Seite aus der Führung gerissen.
    const hub = S + .62, hoch = 1.95, kipp = bruch ? .85 : 0, vor = bruch ? .5 : 0, b = W.weite / 2 - .1;
    const am = (z: number, y: number, ab: number): P => { const t = (z - m) / b; return [-.26 + ab + vor * (1 - (y / hoch)) * .8, hub + y - kipp * (t * .5 + .5) + (bruch ? .25 : 0), z]; };
    stahl.viereck(am(m - b, 0, .04), am(m + b, 0, .04), am(m + b, hoch, .04), am(m - b, hoch, .04)); stahl.viereck(am(m + b, 0, -.04), am(m - b, 0, -.04), am(m - b, hoch, -.04), am(m + b, hoch, -.04));
    stahl.viereck(am(m + b, 0, .04), am(m - b, 0, .04), am(m - b, 0, -.04), am(m + b, 0, -.04));
    for (const y of [.1, .68, 1.27, hoch - .1]) stahl.stab(am(m - b, y, .1), am(m + b, y, .1), .13, .12);
    for (const t of [-1, -.33, .33, 1]) stahl.stab(am(m + b * t * .97, 0, .07), am(m + b * t * .97, hoch, .07), .1, .08);
    // Zwei Zahnstangen, Winde mit Handrad auf dem Steg.
    for (const t of [-.5, .5]) stahl.stab(am(m + b * t, hoch - .2, 0), [-.26 + (bruch ? .35 * t : 0), steg + (bruch ? .4 : 1.75), m + b * t], .09, .06);
    if (bruch) return;
    const y = steg + dicke, w = y + .92;
    for (const t of [-.5, .5]) { stahl.stab([-.05, y, m + b * t], [-.05, w + .2, m + b * t], .3, .34); stahl.stab([-.3, w, m + b * t], [.22, w, m + b * t], .36, .3); }
    stahl.stab([-.05, w, m - b * .5], [-.05, w, m + b * .5], .08, .08);
    const rad = .46, za = m + b * .5 + .34, ecken = 14; stahl.stab([-.05, w, m + b * .5], [-.05, w, za + .06], .07, .07);
    for (let k = 0; k < ecken; k++) { const f = (j: number): P => [-.05 + rad * Math.cos(j / ecken * 2 * Math.PI), w + rad * Math.sin(j / ecken * 2 * Math.PI), za]; stahl.stab(f(k), f(k + 1), .045, .045); if (k % 3 === 0) stahl.stab([-.05, w, za], f(k), .035, .03); }
  });
  return { beton: beton.fertig(), stahl: stahl.fertig(), sperren };
}
