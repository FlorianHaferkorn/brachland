/**
 * BRACHLAND — Betonwehr nach den Zielbildern (D1786, `?flut=1&wehrziel=1`, Vorgabe aus)
 *
 * Vorlagen: `docs/bilder/zielbild/ort-wehr.jpg` (Seeseite) und `ort-wehr-hinten.jpg` (trockene Rückseite), Freigabe D1785. Achse, Felder, Pfeilerbreite,
 * Krone und Sperren kommen unverändert aus `wehrbau.ts` (D1780): Hier entsteht nur das Bild. Der Steg liegt seit D1788 höher, eigenes Mass in `ziel.steg`.
 *
 * Bauart nach Schützenwehren: Die Tafel gleitet in Führungen an den Pfeilern und hängt an einer Zahnstange, auf dem Steg steht die Winde mit Handrad,
 * Ritzel und grossem Zahnrad. Benannte Abweichung (D398): eine Stange in der Mitte wie im Zielbild; üblich sind bei dieser Breite zwei. Einseitig
 * gezogen verkantet die Tafel, deshalb hängen die äusseren schief. `ab` läuft stromab, `z` nach Süden.
 */
import * as THREE from 'three';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import { treibholz, treibplatte } from './treibholz.js';
import { baueWehr, Netz, recht, type P, type Tafelmass, type Wehrbau } from './wehrbau.js';

export interface Strahl { /** Letzte Lücke zwischen den Stämmen und Auftreffen auf Bach oder Kies. */ von: P; nach: P; /** Geschwindigkeit am Austritt in m/s, Flugzeit in s. */ v: P; zeit: number; breit: number; /** Läuft erst über dieses Stück Stamm, ehe es fällt: nicht der Druck des Sees, sondern das Gefälle treibt es. */ stamm?: P[]; /** Endet auf dem nächsten Stamm statt im Bach. */ trifft?: boolean }
/** Beiwert der Austrittsgeschwindigkeit: kurzes Rohrstück, nicht scharfkantiges Loch (0,97). Der Weg durch das Holz kostet Druck. */
export const AUSTRITT = .82;
/** Triebe in den Fugen, aus dem Strauchbestand der Region: `art` zählt ab `STRAUCH_BEGINN` (Hasel, je Art drei Grössen), `lage` steht in der Welt. */
export interface Bewuchs { art: number; lage: THREE.Matrix4 }
export interface Wehrziel extends Wehrbau { /** Mitte der beiden mittleren Pfeiler in z, Süd und Nord: trennt die Felder in der Reihenfolge von `FELDOFFEN`. */ feldgrenzen: readonly [number, number]; steine: THREE.BufferGeometry; dach: THREE.BufferGeometry; /** So weit sinkt das Dachstück mit dem Wasser. */ dachsinkt: number; bewuchs: Bewuchs[]; /** Alte Ziegelflicken im Beton: Mitte in der Welt, halbe Breite und Höhe. */ flicken: [x: number, y: number, z: number, breit: number, hoch: number][]; /** Oberkante des Stegs in der Welt, darauf sitzt das Moos. */ deck: number; strahlen: THREE.BufferGeometry; strahl: Strahl[]; /** Rücken frei: Unterkante der mittleren Tafel an der Stelle `z`. */ unterkante: (z: number) => number }

const klemme = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), weich = (a: number, b: number, v: number) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const misch = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Wie `Netz`, dazu runde Teile mit glatten Normalen und je Ecke der Anteil freigelegten Zuschlags. */
export class Zielnetz extends Netz {
  readonly bruch: number[] = [];
  /** Lage im Raum für das nächste Teil; `null`: wie gebaut. */ lage: THREE.Matrix4 | null = null;
  private readonly v = new THREE.Vector3();
  private dreh(p: P): P { if (!this.lage) return p; this.v.set(...p).applyMatrix4(this.lage); return [this.v.x, this.v.y, this.v.z]; }
  private kehr = false;
  override viereck(a: P, b: P, c: P, d: P) { if (this.kehr) super.viereck(this.dreh(a), this.dreh(d), this.dreh(c), this.dreh(b)); else super.viereck(this.dreh(a), this.dreh(b), this.dreh(c), this.dreh(d)); }
  /** `Netz.stab` dreht seine Flächen nach innen; ohne `?wehrziel=1` bleibt das bildgleich, hier zeigen sie nach aussen. */
  override stab(a: P, b: P, h: number, t: number, offen = false) { this.kehr = true; super.stab(a, b, h, t, offen); this.kehr = false; }
  ecke(p: P, n: P, u: number, v: number, bruch = 0) {
    const q = this.dreh(p), m = this.lage ? this.v.set(...n).transformDirection(this.lage) : this.v.set(...n).normalize();
    this.ort.push(this.x0 + q[0], q[1], q[2]); this.normal.push(m.x, m.y, m.z); this.uv.push(u / this.kachel, v / this.kachel);
    while (this.bruch.length < this.ort.length / 3 - 1) this.bruch.push(0); this.bruch.push(bruch);
  }
  /** Fläche über einem Punktraster `r[i][j]`; Normalen aus den Nachbarn. `rund`: j läuft im Kreis. Aussen liegt, wo i × j hinzeigt. */
  gitter(r: readonly (readonly P[])[], rund = false, bruch: (i: number, j: number) => number = () => 0) {
    const n = r.length, m = r[0]!.length, um = (j: number) => (rund ? (j + m) % m : klemme(j, 0, m - 1));
    const normal = (i: number, j: number): P => { const a = r[Math.max(0, i - 1)]![j]!, b = r[Math.min(n - 1, i + 1)]![j]!, c = r[i]![um(j - 1)]!, d = r[i]![um(j + 1)]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const o: P = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]; return Math.hypot(...o) < 1e-9 ? [0, 1, 0] : o; };
    const weg: number[] = [0]; for (let j = 1; j <= m; j++) { const a = r[0]![j - 1]!, b = r[0]![um(j)]!; weg.push(weg[j - 1]! + Math.hypot(b[0] - a[0], b[2] - a[2], (b[1] - a[1]))); }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < (rund ? m : m - 1); j++) for (const [k, l] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) { const p = r[i + k]![um(j + l)]!; this.ecke(p, normal(i + k, um(j + l)), weg[j + l]!, p[1], bruch(i + k, um(j + l))); }
  }
  /** Rundes Rohr entlang von Punkten. */
  rohr(punkte: readonly P[], r: number, seiten = 5) {
    const ringe = punkte.map((p, i) => { const a = punkte[Math.max(0, i - 1)]!, b = punkte[Math.min(punkte.length - 1, i + 1)]!, t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(0, 1, 0); if (Math.abs(t.y) > .9) s.set(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(t, s).normalize(), w = new THREE.Vector3().crossVectors(t, u); return Array.from({ length: seiten }, (_, j): P => { const f = -j / seiten * 2 * Math.PI, c = Math.cos(f) * r, d = Math.sin(f) * r; return [p[0] + u.x * c + w.x * d, p[1] + u.y * c + w.y * d, p[2] + u.z * c + w.z * d]; }); });
    this.gitter(ringe, true);
  }
  /** Scheibe quer zu `ab`: Umriss in (z, y) um `m`, mit Dicke; `loch` lässt einen Ring übrig. */
  scheibe(m: P, umriss: readonly (readonly [number, number])[], dick: number, loch = 0) {
    const n = umriss.length, p = (ab: number, i: number, k: number): P => { const [z, y] = umriss[i % n]!, f = k < 1 ? k / Math.hypot(z, y) : 1; return [m[0] + ab, m[1] + y * f, m[2] + z * f]; }, v = -dick / 2, h = dick / 2; this.kehr = true;
    for (let i = 0; i < n; i++) {
      this.viereck(p(v, i, 1), p(v, i + 1, 1), p(h, i + 1, 1), p(h, i, 1));
      if (loch) { this.viereck(p(v, i, loch), p(v, i + 1, loch), p(v, i + 1, 1), p(v, i, 1)); this.viereck(p(h, i, 1), p(h, i + 1, 1), p(h, i + 1, loch), p(h, i, loch)); if (i % 2 === 0) this.viereck(p(h, i, loch), p(h, i + 2, loch), p(v, i + 2, loch), p(v, i, loch)); }
    }
    if (!loch) for (let i = 1; i + 1 < n; i += 2) { const j = Math.min(i + 2, n - 1); this.viereck(p(h, 0, 1), p(h, i, 1), p(h, i + 1, 1), p(h, j, 1)); this.viereck(p(v, 0, 1), p(v, j, 1), p(v, i + 1, 1), p(v, i, 1)); }
    this.kehr = false;
  }
  override fertig(): THREE.BufferGeometry { const g = super.fertig(); while (this.bruch.length < this.ort.length / 3) this.bruch.push(0); g.setAttribute('bruch', new THREE.Float32BufferAttribute(this.bruch, 1)); return g; }
}
/** Zahnkranz: abwechselnd Kopf und Fuss des Zahns. */
const zaehne = (n: number, r: number, tief: number): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const w = i / n * Math.PI, q = i % 2 ? r : r - tief; return [q * Math.cos(w), q * Math.sin(w)]; });

/**
 * Stammstück Schützwinde: Bock aus zwei Gusswangen, grosses Zahnrad, Ritzel, Zahnstange, Handrad. Ursprung auf dem Steg unter der Stange, Handrad nach
 * Norden, Zahnrad nach Süden wie auf der Seeseite des Zielbilds. `lage` stellt sie auf, `stange` nennt unteres und oberes Ende der Zahnstange über dem Ursprung.
 */
export function schuetzwinde(n: Zielnetz, lage: THREE.Matrix4, stange: readonly [number, number], { dreh = 0, rad = .74 }: { dreh?: number; rad?: number } = {}) {
  n.lage = lage;
  const mz = 1.0, my = rad + .2, wangen = [-.24, .24];
  n.stab([0, .05, -.45], [0, .05, mz + .55], .1, .62);
  for (const ab of wangen) {
    // Gusswange: unten breit, um das Lager schmal; dazwischen das Bockfeld der Stange.
    for (const [z0, z1, zo, h] of [[mz - .42, mz + .42, mz, my + .1], [-.2, .34, .08, .98]] as const) { const d = .035 * Math.sign(ab), s = zo === mz ? .13 : .17, a = [z0, .1], b = [z1, .1], c = [zo + s, h], e = [zo - s, h], q = (p: number[], w: number): P => [ab + w, p[1]!, p[0]!]; const [i, o] = ab > 0 ? [-d, d] : [d, -d];
      n.viereck(q(a, o), q(e, o), q(c, o), q(b, o)); n.viereck(q(a, i), q(b, i), q(c, i), q(e, i)); n.viereck(q(a, i), q(e, i), q(e, o), q(a, o)); n.viereck(q(b, o), q(c, o), q(c, i), q(b, i)); n.viereck(q(e, i), q(c, i), q(c, o), q(e, o)); }
  }
  // Grosses Rad mit sechs Speichen und Nabe, davor Ritzel und Zwischenrad.
  n.scheibe([0, my, mz], zaehne(24, rad, .07), .12, rad - .17);
  for (let k = 0; k < 6; k++) { const w = dreh + k / 6 * 2 * Math.PI; n.stab([0, my, mz], [0, my + (rad - .14) * Math.sin(w), mz + (rad - .14) * Math.cos(w)], .1, .07, true); }
  n.rohr([[-.34, my, mz], [.34, my, mz]], .075, 6);
  n.scheibe([.02, .62, .19], zaehne(9, .16, .05), .16); n.rohr([[-.32, .62, .19], [.32, .62, .19]], .045, 5);
  // Zahnstange mit Zähnen zum Ritzel hin.
  const [u, o] = stange; n.stab([0, u, 0], [0, o, 0], .09, .09);
  for (let y = u + .06; y < o - .05; y += .115) { const z = .045, t = .1; n.viereck([-.045, y, z], [.045, y, z], [.045, y + .035, z + t * .6], [-.045, y + .035, z + t * .6]); n.viereck([-.045, y + .035, z + t * .6], [.045, y + .035, z + t * .6], [.045, y + .075, z], [-.045, y + .075, z]); }
  // Handrad auf kurzer Welle.
  const hz = -.78, hy = .62, hr = .33, ecken = 12, kreis = Array.from({ length: ecken + 1 }, (_, i): P => [-.2, hy + hr * Math.sin(i / ecken * 2 * Math.PI), hz + hr * Math.cos(i / ecken * 2 * Math.PI)]);
  n.rohr(kreis, .026, 4); for (let k = 0; k < 5; k++) { const w = dreh * 2 + k / 5 * 2 * Math.PI; n.stab([-.2, hy, hz], [-.2, hy + hr * Math.sin(w), hz + hr * Math.cos(w)], .035, .025); }
  n.rohr([[-.3, hy, hz], [.12, hy, hz]], .035, 5); n.stab([.06, hy, hz], [.06, hy, .1], .06, .06); n.stab([.06, .05, hz], [.06, hy, hz], .07, .09);
  n.lage = null;
}

/** Stammstück Schütztafel: Blech mit schweren Riegeln oben und unten, einem Mittelriegel und stehenden Rippen auf beiden Seiten. `am(z, y)`: Lage eines Punkts der Tafel. */
export function schuetztafel(n: Zielnetz, m: number, halb: number, hoch: number, am: (z: number, y: number, ab: number) => P, rippen = 7) {
  const a = m - halb, b = m + halb;
  n.viereck(am(b, 0, .03), am(a, 0, .03), am(a, hoch, .03), am(b, hoch, .03)); n.viereck(am(a, 0, -.03), am(b, 0, -.03), am(b, hoch, -.03), am(a, hoch, -.03));
  for (const s of [-1, 1]) {
    for (const [y, h, t] of [[.09, .18, .16], [hoch - .07, .14, .14]] as const) n.stab(am(a, y, s * .09), am(b, y, s * .09), h, t);
    if (hoch > 1.5) n.stab(am(a, hoch * .52, s * .07), am(b, hoch * .52, s * .07), .1, .1);
    for (let i = 0; i < rippen; i++) { const z = a + (b - a) * (i + .5) / rippen; n.stab(am(z, .16, s * .06), am(z, hoch - .12, s * .06), .08, .07, true); }
  }
}

/** Stammstück Rohrgeländer: Pfosten und zwei Holme als Rohr, einzelne verbogen, abgerissen oder fehlend. `boden(z)`: Höhe des Stegs, `null` heisst weggebrochen. */
export function rohrgelaender(n: Zielnetz, ab: number, von: number, bis: number, boden: (z: number) => number | null, saat: number) {
  const w = mulberry(saat), zahl = Math.round(Math.abs(bis - von) / 1.45); let holm: P[][] = [[], []];
  const lege = () => { for (const h of holm) if (h.length > 1) n.rohr(h, .027, 4); holm = [[], []]; };
  for (let i = 0; i <= zahl; i++) {
    const z = von + (bis - von) * i / zahl, y = boden(z), krumm = w(), schief = (krumm < .22 ? (w() - .5) * .7 : (w() - .5) * .07), hoch = 1.05 - Math.abs(schief) * .35;
    const oben: P = [ab + schief * .6 * Math.sign(ab), (y ?? boden(von)!) + hoch - (y === null ? .5 : 0), z + schief * .5], fuss: P = [ab, (y ?? oben[1]) - .04, z];
    if (y !== null && w() > .08) n.rohr([fuss, oben], .03, 4);
    const fehlt = w() < .1 && i > 1 && i < zahl; if (fehlt) lege();
    for (const [k, t] of [[0, 1], [1, .52]] as const) { const p = misch(fuss, oben, t), vor = holm[k]!.at(-1); if (vor) { const d = misch(vor, p, .5); holm[k]!.push([d[0], d[1] - .05 * w() - (krumm < .22 ? .1 : 0), d[2]]); } if (!(k === 1 && w() < .12)) holm[k]!.push(p); }
  }
  lege();
}

/** Stammstück Dachstück: abgerissene Ecke eines Ziegeldachs, jede Reihe liegt über der unteren. `am(a, b, h)`: quer, dachaufwärts, darüber; Meter. */
export function dachstueck(am: (a: number, b: number, h: number) => P, reihen = 5, spalten = 7): THREE.BufferGeometry {
  const ort: number[] = [], uv: number[] = [], b = .2, l = .25, fehlt = new Set(['4:0', '4:1', '3:0', '0:6', '1:6', '0:3', '4:6', '2:6']);
  const flaeche = (e: readonly P[], t: readonly (readonly [number, number])[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { ort.push(...e[i]!); uv.push(...t[i]!); } };
  for (let r = 0; r < reihen; r++) for (let s = 0; s < spalten; s++) {
    if (fehlt.has(`${r}:${s}`)) continue;
    const a = (s - spalten / 2) * b, c = r * l, rutsch = ((r * 7 + s * 5) % 4) * .012, u = (s + 7) / 16, v = (r + 3) / 13, u1 = u + 1 / 16, v1 = v + 1 / 13;
    flaeche([am(a, c - rutsch, .05), am(a + b, c - rutsch, .05), am(a + b, c + l + .03, .018), am(a, c + l + .03, .018)], [[u, v], [u1, v], [u1, v1], [u, v1]]);
    flaeche([am(a, c - rutsch, .018), am(a + b, c - rutsch, .018), am(a + b, c - rutsch, .05), am(a, c - rutsch, .05)], [[u, v], [u1, v], [u1, v + .01], [u, v + .01]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

export function baueWehrziel(feld: HoehenFeld): Wehrziel | undefined {
  const alt = baueWehr(feld), becken = feld.staubecken, W = becken?.plan.wehr, Z = W?.ziel; if (!alt || !becken || !W || !Z) return;
  const S = becken.spiegel, X = becken.plan.damm.linie[0]![0], halb = W.dick / 2, beton = new Zielnetz(X, 2.4), stahl = new Zielnetz(X, 1.6), stein = new Zielnetz(X, 2.4), zuf = mulberry(178_601);
  const grund = (ab: number, z: number) => hoeheAufFlaeche(feld, X + ab, z), krone = S + W.krone, steg = S + Z.steg, deck = steg + .28, p = W.pfeiler / 2, b = W.weite / 2;
  const felder = [...W.felder].sort((a, c) => c - a), mitte = Math.floor(felder.length / 2), kanten = [...new Set(felder.flatMap(m => [m + b + p, m - b - p]).map(z => Math.round(z * 100) / 100))].sort((a, c) => c - a);
  const rau = (a: number, c: number, d: number) => { const s = Math.sin(a * 12.9898 + c * 78.233 + d * 37.719) * 43758.5453; return s - Math.floor(s); };

  // Mauer in Betonierabschnitten wie im Bestand; seeseitig ein abgesetzter Fuss, der nach dem Auslaufen sichtbar wird.
  const mauer = (von: number, bis: number) => {
    const n = Math.max(1, Math.round((von - bis) / 5));
    for (let i = 0; i < n; i++) {
      const z1 = von + (bis - von) * i / n - (i ? .012 : 0), z0 = von + (bis - von) * (i + 1) / n + .012; let tief = Infinity, vorn = Infinity;
      for (const z of [z0, (z0 + z1) / 2, z1]) for (const ab of [-1.2, 0, 1.2, 2.4]) { tief = Math.min(tief, grund(ab, z)); if (ab < 0) vorn = Math.min(vorn, grund(ab, z)); }
      const y0 = tief - .8, auf = W.anlauf * (krone - y0), hoehe = krone - .24, fehlt = i > 0 && i < n - 1 && zuf() < .22;
      beton.prisma(recht(-halb, halb, z0, z1), y0, hoehe, recht(-halb, halb + auf, z0, z1));
      if (vorn < S - .9) beton.prisma(recht(-halb - .22, -halb + .05, z0, z1), y0, Math.min(vorn + .55, S - .5), recht(-halb - .34, -halb + .05, z0, z1));
      if (!fehlt) { const platte = recht(-halb - .09, halb + .12, z0, z1); beton.prisma(platte, hoehe, krone, platte, true); }
      else for (let z = z0 + .3; z < z1; z += .45) stahl.stab([-.1 + .2 * zuf(), hoehe - .1, z], [-.25 + .5 * zuf(), hoehe + .2 + .25 * zuf(), z + (zuf() - .5) * .3], .016, .016);
    }
  };
  // D1788: Seitenmauer. Bis zur alten Krone dasselbe Profil mit Anlauf, darüber senkrecht, damit sie nirgends weiter vorsteht als ihre Sperre.
  const seite = (von: number, bis: number) => {
    const { fuss, stufen, auftritt } = Z.seitenmauer, kopf = von - stufen * auftritt, hub = (deck - S - fuss) / stufen, fuge = (kopf + bis) / 2 + .6;
    for (const [z1, z0] of [[von, fuge], [fuge - .024, bis]] as const) {
      let tief = Infinity; for (const z of [z0, (z0 + z1) / 2, z1]) for (const ab of [-1.2, 0, 1.2, 2.4]) tief = Math.min(tief, grund(ab, z));
      const y0 = tief - .8; beton.prisma(recht(-halb, halb, z0, z1), y0, krone, recht(-halb, halb + W.anlauf * (krone - y0), z0, z1));
    }
    for (const [z1, z0] of [[kopf, fuge], [fuge - .024, bis]] as const) { const platte = recht(-halb - .09, halb + .12, z0, z1); beton.prisma(recht(-halb, halb, z0, z1), krone, deck - .22); beton.prisma(platte, deck - .22, deck, platte, true); }
    for (let i = 0; i < stufen; i++) { const z = von - i * auftritt; beton.prisma(recht(-halb, halb, z - auftritt, z), krone, S + fuss + i * hub); }
    const tritt = (z: number) => (z < kopf ? deck : S + fuss + (von - z) / auftritt * hub - .06);
    for (const [ab, saat] of [[-halb + .07, 178_613], [halb - .07, 178_614]] as const) { rohrgelaender(stahl, ab, bis - .06, kopf, tritt, saat); rohrgelaender(stahl, ab, kopf, von - .12, tritt, saat + 2); stahl.rohr([[ab, tritt(von - .12) - .1, von - .12], [ab, tritt(von - .12) + 1.1, von - .12]], .035, 5); }
    // Alte Kette am Fuss der Treppe: Hier geht niemand mehr hinauf.
    const glieder = 14, y = tritt(von) + .92, am = (t: number): P => [(-halb + .07) * (1 - 2 * t), y - .26 * 4 * t * (1 - t), von - .12];
    for (let k = 0; k < glieder; k++) { const a = am(k / glieder), c = am((k + 1) / glieder); stahl.stab(a, c, k % 2 ? .05 : .016, k % 2 ? .016 : .05, true); }
  };
  seite(W.sued, kanten[0]! + p); mauer(Z.huette ? Z.huette.nord + .25 : kanten.at(-1)! - p, W.nord); // Im Schieberhaus ersetzt dessen Fundament die Mauer.

  // Pfeiler: runder Vorkopf gegen den Strom, bis auf Höhe des Stegs. Talseitig hat das Wasser den Fuss ausgespült, Zuschlag und Stahl liegen frei.
  const kopf = -2.8 + p, hinten = 2.5, umriss: [ab: number, z: number][] = [];
  for (let i = 0; i <= 8; i++) { const w = Math.PI / 2 + i / 8 * Math.PI; umriss.push([kopf + p * Math.cos(w), p * Math.sin(w)]); }
  for (const ab of [.2, 1.1, 1.75, 2.28]) umriss.push([ab, -p]); umriss.push([hinten, -p + .2], [hinten + .02, 0], [hinten, p - .2]); for (const ab of [2.28, 1.75, 1.1, .2]) umriss.push([ab, p]);
  kanten.forEach((z, nr) => {
    let tief = Infinity; for (const ab of [-2.1, 0, hinten]) tief = Math.min(tief, grund(ab, z)); /* D1788: Die Sohle nebenan liegt tiefer als der Grund unter dem Pfeiler. */ for (const s of [-p, p]) for (const ab of [-1.2, -.65, 0, .65, 1.2, 2]) tief = Math.min(tief, grund(ab, z + s)); const bett = grund(hinten + .3, z), H = Z.fuss.hoch, aussen = nr === 0 || nr === kanten.length - 1;
    const stufen = [tief - .8, bett + .05, bett + H * .22, bett + H * .42, bett + H * .62, bett + H * .82, bett + H, Math.max(bett + H + .5, S + .3), deck - .22, deck - .1, deck - .04];
    const wunde = (i: number, j: number) => { const [ab] = umriss[j]!, y = stufen[i]!, t = (y - bett) / H; return ab < .6 || i < 1 || t >= 1 ? 0 : weich(.6, 1.6, ab) * weich(1.02, .62, t) * (.35 + .65 * weich(-.1, .3, t)) * (.55 + .6 * rau(i, j, nr)) * (aussen ? .7 : 1); };
    const ringe = stufen.map((y, i) => umriss.map(([ab, dz], j): P => { const e = wunde(i, j) * Z.fuss.tief * 1.25, l = Math.hypot(ab > 1.9 ? ab - 1.4 : 0, dz) || 1, fase = i === stufen.length - 1 ? .07 : 0, nx = ab > 1.9 ? (ab - 1.4) / l : ab < kopf ? (ab - kopf) / p : 0, nz = dz / (ab < kopf ? p : l), sockel = (ab < kopf + .01 && y < Math.min(bett + 1.2, S - 2.5) ? .14 * Math.max(0, -nx) : 0) + (i === stufen.length - 2 ? .03 + .07 * rau(j, nr, 3) : 0); return [ab - nx * (e + fase) + nx * sockel, y + (i === stufen.length - 1 ? .06 * rau(j, nr, 9) : 0) + (i > 1 && i < 7 ? (rau(j, i, nr + 5) - .5) * .16 * wunde(i, j) + (i > 4 && ab > .6 ? (rau(j, nr, 11) - .5) * .5 : 0) : 0), z + dz - nz * (e + fase) + (i === stufen.length - 2 ? nz * sockel : 0)]; }));
    beton.gitter(ringe, true, (i, j) => klemme(wunde(i, j) * 1.5));
    const deckel = ringe.at(-1)!, mp: P = [-.2, deck + .15, z]; for (let j = 0; j < deckel.length; j++) { const c = deckel[j]!, d = deckel[(j + 1) % deckel.length]!; beton.ecke(mp, [0, 1, 0], mp[0], z); beton.ecke(d, [0, 1, 0], d[0], d[2]); beton.ecke(c, [0, 1, 0], c[0], c[2]); }
    // Moospolster um die Krone: wulstig, mit Fransen, die bis zu 45 cm über die Kante hängen.
    { const zm = mulberry(178_650 + nr), am = (t: number): P => { const q = t * deckel.length, j = Math.floor(q) % deckel.length, f = q - Math.floor(q), c = deckel[j]!, d = deckel[(j + 1) % deckel.length]!; return [c[0] + (d[0] - c[0]) * f, 0, c[2] + (d[2] - c[2]) * f]; }, n = 48, zotte = Array.from({ length: n }, () => .06 + .39 * zm() ** 2.6), wulst = Array.from({ length: n }, () => .5 + .5 * zm());
      const reihe = (aus: (j: number) => number, y: (j: number) => number) => Array.from({ length: n }, (_, j): P => { const c = am(j / n), l = Math.hypot(c[0] + .2, c[2] - z), k = 1 + aus(j) / l; return [-.2 + (c[0] + .2) * k, y(j), z + (c[2] - z) * k]; });
      beton.gitter([reihe(() => .006, j => deck - .06 - zotte[j]!), reihe(j => .02 + .03 * wulst[j]!, j => deck - .05 - zotte[j]! * .55), reihe(j => .03 + .05 * wulst[j]!, () => deck - .03), reihe(j => .01 + .03 * wulst[j]!, j => deck + .05 + .05 * wulst[j]!), reihe(() => -.42, () => deck + .03)], true, () => 3); }
    // Bewehrung vor der Wunde, vom Wasser verbogen.
    for (let k = 0; k < 4; k++) { const s = k < 2 ? -1 : 1, ab = 1.35 + .72 * (k % 2), e: P = [ab + .1, bett + H * (.62 + .25 * zuf()), z + s * (p - .1)], a: P = [ab, bett + .1, z + s * (p - .16 + .1 * zuf())]; stahl.rohr([a, [ab + .12 * zuf(), (a[1] + e[1]) / 2, z + s * (p - .05 * zuf())], e], .013, 3); }
  });

  // Steg: Platte auf zwei Trägern, die Kanten ausgebrochen. In der Mitte ist er durchgebrochen und hängt als V an der Bewehrung.
  const bruchort = (m: number) => m - .35, senkung = (m: number, z: number, tief: number) => { const o = bruchort(m), t = z > o ? (m + b - z) / (m + b - o) : (z - m + b) / (o - m + b); return tief * klemme(t) ** 1.25; };
  const bahn = (a0: number, a1: number, z0: number, z1: number, oben: (z: number) => number, dick: number, zahl: number, zacken = 0) => {
    const r = Array.from({ length: zahl + 1 }, (_, i) => { const z = z0 + (z1 - z0) * i / zahl, e = i === zahl ? zacken : 0, l = .05 * zuf() + e * zuf() * .3, q = .05 * zuf() + e * zuf() * .3; return { z, zv: z - Math.sign(z1 - z0) * e * zuf(), zh: z - Math.sign(z1 - z0) * e * zuf(), v: a0 + l, h: a1 - q, y: oben(z) }; }), um = z1 > z0;
    for (let i = 0; i < zahl; i++) { const c = r[i]!, d = r[i + 1]!, f = (q: typeof c, k: 0 | 1, y: number): P => [k ? q.h : q.v, q.y - y, k ? q.zh : q.zv], v4 = (e: P, g: P, h: P, k: P) => (um ? beton.viereck(e, g, h, k) : beton.viereck(k, h, g, e));
      v4(f(c, 0, 0), f(d, 0, 0), f(d, 1, 0), f(c, 1, 0)); v4(f(c, 1, dick), f(d, 1, dick), f(d, 0, dick), f(c, 0, dick)); v4(f(c, 0, dick), f(d, 0, dick), f(d, 0, 0), f(c, 0, 0)); v4(f(c, 1, 0), f(d, 1, 0), f(d, 1, dick), f(c, 1, dick)); if (i === zahl - 1) v4(f(d, 0, 0), f(d, 0, dick), f(d, 1, dick), f(d, 1, 0)); }
  };
  const M = felder[mitte]!, aussenkante = [kanten[0]! + p + .06, kanten.at(-1)! - p - .06];
  felder.forEach((m, i) => {
    const z0 = m - b, z1 = m + b, bruch = i === mitte, T: Tafelmass = bruch ? Z.tafelmitte : Z.tafel, tb = b - .03; // Die Tafel greift in die Nut zwischen den Führungen.
    if (!bruch) { bahn(-1.2, -.42, z0, z1, () => deck, .16, 7); bahn(-.1, 1.4, z0, z1, () => deck, .16, 7); for (const ab of [-1.02, -.5, .1, 1.2]) stahl.stab([ab, steg + .06, z0], [ab, steg + .06, z1], .12, .1); }
    else {
      const o = bruchort(m);
      for (const [a0, a1, tief] of [[-1.2, -.42, Z.bruch.tief], [-.1, 1.4, Z.bruch.tief * .72]] as const) for (const [von, bis] of [[z1, o + .12], [z0, o - .1]] as const) {
        bahn(a0, a1, von, bis, z => deck - senkung(m, z, tief), .16, 5, .4);
        for (let k = 0; k < 5; k++) { const ab = a0 + (a1 - a0) * (k + .5) / 5, y = deck - tief - .08, r = Math.sign(bis - von), l = .25 + .5 * zuf(), frei = (q: number, z: number) => Math.max(q, S + T.unten - T.kipp * (z - m) / (2 * tb) + .03); // Der Rücken hat die Stäbe hochgebogen: nichts hängt unter die Tafel.
          stahl.rohr([[ab, y + .06, bis - r * .35], [ab + (zuf() - .5) * .1, frei(y - l * .3, bis + r * l * .35), bis + r * l * .35], [ab + (zuf() - .5) * .25, frei(y - l * .8, bis + r * l * .4), bis + r * l * .7]], .012, 3); }
      }
      for (const ab of [-1.02, 1.2]) for (const [von, bis] of [[z1, o + .7], [z0, o - .6]] as const) { const tief = ab < 0 ? Z.bruch.tief : Z.bruch.tief * .72; stahl.stab([ab, steg + .05, von], [ab, steg + .05 - senkung(m, bis, tief), bis], .12, .1); }
    }
    // Führungen an den Pfeilerwangen, vom Bett bis unter den Steg.
    for (const s of [-1, 1]) { const z = m + s * (b - .05), y0 = Math.min(grund(.8, m + s * (b - .3)), S - 2.2) - .2; for (const ab of [-.5, -.06]) stahl.stab([ab, y0, z], [ab, steg, z], .1, .1); }
    // Die gehobene Tafel. Sie hängt an einer Stange und hat sich verkantet.
    const am = (z: number, y: number, ab: number): P => [-.28 + ab, S + T.unten + y - T.kipp * (z - m) / (2 * tb), z]; schuetztafel(stahl, m, tb, T.hoch, am, bruch ? 7 : 8);
    // Winde: In der Mitte ist der Steg unter ihr weggebrochen, sie sitzt gekippt auf der hochgedrückten Tafel.
    const ort = bruch ? m - .95 : m - .15, lage = new THREE.Matrix4().makeTranslation(-.28, deck - (bruch ? Z.bruch.winde : 0), ort), oben = S + T.unten + T.hoch - .05;
    if (bruch) lage.multiply(new THREE.Matrix4().makeRotationX(Z.bruch.kipp * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationZ(-.07));
    schuetzwinde(stahl, lage, [bruch ? 0 : oben - deck, bruch ? 1.9 : 1.95 - .18 * i], { dreh: .3 + i * .7 });
  });
  const auf = (tief: number) => (z: number) => (Math.abs(z - M) < b ? (Math.abs(z - bruchort(M)) < .55 ? null : deck - senkung(M, z, tief)) : deck);
  rohrgelaender(stahl, -1.12, aussenkante[0]!, aussenkante[1]!, auf(Z.bruch.tief), 178_611); rohrgelaender(stahl, 1.32, aussenkante[0]!, aussenkante[1]!, auf(Z.bruch.tief * .72), 178_612);

  // Losgespülte Brocken am Pfeilerfuss und Geröll unter den Strahlen, halb im Kies.
  const brocken = (ab: number, z: number, r: number, bruch: number) => {
    const w = zuf() * 6.28, [sx, sy, sz] = [1 + .5 * zuf(), .55 + .3 * zuf(), .8 + .4 * zuf()], y = grund(ab, z) + r * sy * .25;
    stein.gitter([-.85, -.25, .45, .98].map((h, i) => Array.from({ length: 6 }, (_, j): P => { const q = Math.sqrt(1 - h * h) * r * (.82 + .36 * rau(i, j, ab * 7 + z)), f = w + j / 6 * 2 * Math.PI; return [ab + Math.cos(f) * q * sx, y + h * r * sy, z + Math.sin(f) * q * sz]; })), true, () => bruch);
  };
  for (const z of kanten.slice(1, -1)) for (let k = 0; k < 4; k++) brocken(hinten + .15 + 1.1 * zuf(), z + (zuf() - .5) * 2.1, .14 + .2 * zuf() ** 2, .8);

  // Strahlen: Der See drückt durch den Verhau. Jeder Austritt sitzt in der letzten Lücke zwischen den gezeichneten Stämmen, danach fällt das Wasser frei.
  // v = Beiwert · √(2 g h) mit h = Wasser über dem Austritt: Tiefe Austritte springen weiter als hohe. Die Bahn darf keinen Stamm schneiden.
  const strahl: Strahl[] = [], w = mulberry(178_620), stamm = treibholz(feld, felder[mitte]!, true).filter(h => h.bricht && (h.art === 'bruch' || h.art === 'moder')).map(h => ({ a: [h.a[0] - X, h.a[1], h.a[2]] as P, b: [h.b[0] - X, h.b[1], h.b[2]] as P, r: h.r }));
  const luft = (q: P) => Math.min(...stamm.map(({ a, b: e, r }) => { const d = [0, 1, 2].map(i => e[i]! - a[i]!), t = klemme(d.reduce((s, v, i) => s + v * (q[i]! - a[i]!), 0) / d.reduce((s, v) => s + v * v, 0)); return Math.hypot(...d.map((v, i) => q[i]! - a[i]! - v * t)) - r; }));
  const ziel = (ab: number, z: number) => { const g = grund(ab, z), t = ab > 1.3 ? feld.wasserTiefe(X + ab, z) : 0; return t > 0 ? g + t - .04 : g; };
  felder.forEach((m, i) => { if (i === mitte) return; /* Wenige kräftige Strahlen, viele Rinnsale. */ const stark = 4, n = 16, tief = .58 * (S - ziel(2.6, m)) - .35;
    for (let k = 0; k < n; k++) for (let versuch = 0; versuch < 240; versuch++) {
      // Quer gleichmässig verteilt, die Höhen gewürfelt: keine gemeinsame Oberkante.
      const z = m + (((k * 5 + .15 + .7 * w()) % n) / n * 2 - 1) * (b - .3), h = .25 + (tief - .25) * ((k * .618 + .3 * w()) % 1), y = S - h, kopf = stamm.reduce((q, s) => { const t = (z - s.a[2]) / (s.b[2] - s.a[2]); return t < 0 || t > 1 || Math.abs(s.a[1] + (s.b[1] - s.a[1]) * t - y) > s.r + .3 ? q : Math.max(q, s.a[0] + (s.b[0] - s.a[0]) * t); }, .45);
      const von: P = [kopf, y, z], v0 = AUSTRITT * Math.sqrt(2 * 9.81 * h), gier = (w() - .5) * .6, nick = (w() - .6) * .35, breit = k < stark ? .24 + .14 * w() : .012 + .03 * w() ** 1.5;
      if (luft(von) < .03) continue;
      // Ein Austritt zerfällt in Strähnen, die etwas auseinanderlaufen.
      const buendel: Strahl[] = [];
      for (let j = 0, zahl = k < stark ? 2 : 1; j < zahl; j++) {
        const g = gier + (j - (zahl - 1) / 2) * .17, e = nick + (j ? (w() - .5) * .14 : 0), v: P = [v0 * Math.cos(e) * Math.cos(g), v0 * Math.sin(e), v0 * Math.cos(e) * Math.sin(g)], am = (t: number): P => [von[0] + v[0] * t, y + v[1] * t - 4.905 * t * t, z + v[2] * t];
        let zeit = 0, frei = true; for (; zeit < 2; zeit += .02) { const q = am(zeit); if (q[1] <= ziel(q[0], q[2])) break; if (luft(q) < .02) { frei = false; break; } }
        if (!frei) { if (j) continue; break; } for (let q = am(zeit); zeit > 0 && q[1] < ziel(q[0], q[2]); q = am(zeit)) zeit -= .002;
        buendel.push({ von, nach: am(zeit), v, zeit, breit: breit * (j ? .6 : 1) });
      }
      if (buendel.length && Math.abs(buendel[0]!.nach[2] - m) < b + .6) { strahl.push(...buendel); break; }
    }
    // Schleier: Was oben durch den Verhau sickert, hat seinen Druck verloren. Es läuft ein Stück am Stamm hinab, löst sich von seiner Rundung und fällt auf den nächsten, bis es unten ist.
    const hier = stamm.filter(s => Math.abs((s.a[2] + s.b[2]) / 2 - m) < b && Math.abs(s.a[2] - s.b[2]) > .8);
    const am = (s: (typeof stamm)[number], t: number): P => [s.a[0] + (s.b[0] - s.a[0]) * t + .82 * s.r + .012, s.a[1] + (s.b[1] - s.a[1]) * t + .6 * s.r, s.a[2] + (s.b[2] - s.a[2]) * t];
    for (let k = 0, versuch = 0; k < 7 && versuch < 400; versuch++) {
      let s = hier[Math.floor(w() * hier.length)]!, t = .08 + .84 * w(); const kette: Strahl[] = [], breit = .16 + .34 * w() ** 1.5; if (strahl.some(o => o.stamm && Math.abs(o.von[2] - am(s, t)[2]) < .22 && Math.abs(o.von[1] - am(s, t)[1]) < .5)) continue;
      for (let stufe = 0; stufe < 4; stufe++) {
        const ab = s.a[1] > s.b[1] ? 1 : -1, lang = Math.hypot(...[0, 1, 2].map(i => s.b[i]! - s.a[i]!)), neigt = Math.abs(s.a[1] - s.b[1]) / lang, weg = Math.min(.25 + 1.1 * w(), 1.6 * neigt + .12) * (stufe ? .4 : 1), t1 = Math.max(.03, Math.min(.97, t + ab * weg / lang)), p0 = am(s, t), von = am(s, t1);
        if (p0[1] > S - .12 || [0, .5, 1].some(u => luft(am(s, t + (t1 - t) * u)) < .004)) break;
        // Am Stamm schneller, je steiler er liegt; Reibung an der Rinde hält es langsam.
        const tempo = .5 + 1.3 * Math.sqrt(neigt), v: P = [.55 + .35 * w(), 0, ab * Math.sign(s.b[2] - s.a[2]) * tempo * .55]; let zeit = 0, trifft = false;
        const fall = (u: number): P => [von[0] + v[0] * u, von[1] - 4.905 * u * u, von[2] + v[2] * u];
        for (; zeit < 2; zeit += .01) { const q = fall(zeit); if (q[1] <= ziel(q[0], q[2])) break; if (zeit > .04 && luft(q) < .015) { trifft = true; break; } } zeit -= .01; if (zeit < .09 || Math.abs(fall(zeit)[2] - m) > b - .12) break;
        kette.push({ von, nach: fall(zeit), v, zeit, breit: breit * (1 + .25 * stufe), stamm: [p0, am(s, (t + t1) / 2), von], trifft }); if (!trifft) break;
        const q = fall(zeit), naechster = hier.map(n => { const c = Math.max(.03, Math.min(.97, (q[2] - n.a[2]) / (n.b[2] - n.a[2]))); return { n, c, d: Math.hypot(...am(n, c).map((x, i) => x - q[i]!)) }; }).sort((x, y) => x.d - y.d)[0]!; if (naechster.d > .45) break; s = naechster.n; t = naechster.c;
      }
      if (kette.length) { strahl.push(...kette); k++; }
    } });
  // Büsche auf den Köpfen der mittleren Pfeiler, kleine Triebe an den Flanken und aussen.
  const busch = (art: number, ab: number, y: number, z: number, h: number, breit: number, dreh: number, neig = 0): Bewuchs => ({ art, lage: new THREE.Matrix4().compose(new THREE.Vector3(X + ab, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, dreh, neig)), new THREE.Vector3(h * breit, h, h * breit)) });
  const [k0, k1, k2, k3] = kanten as [number, number, number, number], bewuchs = [busch(1, -1.7, deck, k2 + .1, 2.2, .62, .4), busch(1, -1.45, deck, k1 - .1, 2.4, .58, 2.2), busch(0, -2.55, S + 1.7, k2 + .5, .95, .9, 1.1, .7), busch(0, 1.9, deck - .02, k2, .95, .9, .2), busch(0, 1.7, deck - .02, k1 + .2, 1.1, .8, 3), busch(0, -1.9, deck - .02, k0 - .3, .8, .9, 2.9), busch(0, -1.6, deck - .02, k3, .7, .9, 4)];
  const platte = treibplatte(feld, 'dach')!, dn = new THREE.Vector3().crossVectors(new THREE.Vector3(...platte.quer), new THREE.Vector3(...platte.hoch)).normalize(); if (dn.y < 0) dn.negate();
  const dach = dachstueck((a, c, h) => [platte.ort[0] + platte.quer[0] * a + platte.hoch[0] * c + dn.x * h, platte.ort[1] + platte.quer[1] * a + platte.hoch[1] * c + dn.y * h, platte.ort[2] + platte.quer[2] * a + platte.hoch[2] * c + dn.z * h]);
  const flicken: Wehrziel['flicken'] = [[X - 2.75, S + .85, k1 + .05, .7, .24], [X - 2.7, S + .95, k2 - .2, .5, .3]];
  return { feldgrenzen: [M + W.weite / 2 + W.pfeiler / 2, M - W.weite / 2 - W.pfeiler / 2], dach, dachsinkt: platte.sinkt, bewuchs, flicken, deck, beton: beton.fertig(), stahl: stahl.fertig(), steine: stein.fertig(), sperren: alt.sperren, strahl, strahlen: strahlnetz(strahl, X, felder.filter((_, i) => i !== mitte)), unterkante: z => S + Z.tafelmitte.unten - Z.tafelmitte.kipp * (z - M) / (2 * (b - .03)) };
}

/**
 * Alle Strähnen, ihre Spritzer und der Sprühnebel in einem Netz. `position` ist die Mitte, der Eckenschattierer zieht jede Bahn quer zum Blick auf: `zug` trägt Laufrichtung (Null: steht aufrecht)
 * und Breite. `uv`: quer 0 bis 1, längs bei Strähnen die Flugzeit in Sekunden, sonst die Höhe 0 bis 1. `lauf`: Höhe des Austritts, Art (0 Strähne, 0,25 Schleier am Stamm, 1 Spritzer, 2 Nebel), Weg 0 bis 1 oder Würfel.
 */
function strahlnetz(strahl: readonly Strahl[], X: number, felder: readonly number[]): THREE.BufferGeometry {
  const ort: number[] = [], uv: number[] = [], lauf: number[] = [], zug: number[] = [], n = 8, w = mulberry(178_621);
  const ecke = (p: P, u: number, v: number, l: P, z: readonly [number, number, number, number]) => { ort.push(X + p[0], p[1], p[2]); uv.push(u, v); lauf.push(...l); zug.push(...z); };
  const tafel = (p: P, breit: number, hoch: number, l: P) => { for (const [s, g] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) ecke([p[0], p[1] + hoch * g, p[2]], s, g, l, [0, 0, 0, breit]); };
  strahl.forEach(({ von, nach, v, zeit, breit, stamm, trifft }, nr) => {
    // Im ersten Drittel bleibt der Strahl geschlossen und wird mit dem Tempo schmaler, dann reisst er auf und fächert weit aus.
    const faechert = (t: number, u: number) => breit * (1 - .25 * Math.min(1, u * 3)) + (.10 + Math.min(3.2 * breit, .5 + .9 * breit)) * Math.max(0, u - .28) ** 1.25 * Math.sqrt(t / .6);
    const m = stamm || breit < .06 ? Math.max(3, Math.min(6, Math.ceil(zeit * 10))) : n, reihe = Array.from({ length: m + 1 }, (_, i) => { const t = zeit * i / m; return { p: [von[0] + v[0] * t, von[1] + v[1] * t - 4.905 * t * t, von[2] + v[2] * t] as P, z: [v[0], v[1] - 9.81 * t, v[2], stamm ? breit + (.16 + .9 * breit) * t ** 1.3 : faechert(t, i / m)] as const, t: t + nr * 3.7, w: i / m }; });
    // Am Stamm liegt das Band quer zum Weg über die Rundung; mit 1 m/s gerechnet.
    if (stamm) { const weg = Math.hypot(...stamm[0]!.map((x, i) => x - stamm[2]![i]!)), z = [v[0] * .5, -.35, v[2] * 1.6] as const, l = Math.hypot(...z); reihe.forEach(r => { r.w = .3 + .7 * r.w; }); reihe[0]!.z = [v[0], -.3, v[2], breit]; reihe.unshift(...stamm.slice(0, 2).map((p, i) => ({ p, z: [z[0] / l, z[1] / l, z[2] / l, breit * (.45 + .3 * i)] as const, t: nr * 3.7 - weg * (1 - i / 2), w: .15 * i }))); }
    const art = stamm ? .25 : breit < .06 ? .12 : 0;
    for (let i = 0; i < reihe.length - 1; i++) for (const [k, s] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]] as const) { const r = reihe[k]!; ecke(r.p, s, r.t, [von[1], art, r.w], r.z); }
    if (!trifft) tafel([nach[0], nach[1] - .05, nach[2]], .34 + 4 * Math.min(.16, breit), .3 + 2.6 * Math.min(.16, breit), [von[1], 1, nr * .37]);
  });
  for (const m of felder) { const hier = strahl.filter(s => !s.trifft && Math.abs(s.von[2] - m) < 2.8); for (let k = 0; k < 6 && hier.length; k++) { const s = hier[Math.floor((k + w()) / 6 * hier.length)]!; tafel([s.nach[0] + .5 * w(), s.nach[1] - .1, s.nach[2] + (w() - .5)], 2.3 + 1.2 * w(), 1.3 + 1.1 * w(), [s.von[1], 2, k + w()]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lauf', new THREE.Float32BufferAttribute(lauf, 3)); g.setAttribute('zug', new THREE.Float32BufferAttribute(zug, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ort.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.computeBoundingSphere(); g.boundingSphere!.radius += 2; return g;
}
