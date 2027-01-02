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
import { normalabfluss } from '../engine/wasserphysik.js';
import { STURZ } from './wehrsturz.js';
import { steinlagen, rundsteine, senkentiefen } from './wehrumgebung.js';
import { spaltfuellung } from './flutpegel.js';
import { mulberry } from './props.js';
import { treibholz, treibplatte } from './treibholz.js';
import { baueWehr, Netz, recht, type P, type Tafelmass, type Wehrbau } from './wehrbau.js';

export interface Strahl { /** Letzte Lücke zwischen den Stämmen und Auftreffen auf Bach oder Kies. */ von: P; nach: P; /** Geschwindigkeit am Austritt in m/s, Flugzeit in s. */ v: P; zeit: number; breit: number;
  /** Teilstrom in m³/s. Nach einem Holztreffer fließt derselbe Strom weiter. */
  film?: P[]; strom: number; folge?: boolean; haupt?: boolean;
  /** Läuft erst über dieses Stück Stamm, ehe es fällt: nicht der Druck des Sees, sondern das Gefälle treibt es. */ stamm?: P[]; /** Endet auf dem nächsten Stamm statt im Bach. */ trifft?: boolean }
/** Beiwert der Austrittsgeschwindigkeit: kurzes Rohrstück, nicht scharfkantiges Loch (0,97). Der Weg durch das Holz kostet Druck. */
export const AUSTRITT = .82;
/** Triebe in den Fugen, aus dem Strauchbestand der Region: `art` zählt ab `STRAUCH_BEGINN` (Hasel, je Art drei Grössen), `lage` steht in der Welt. */
export interface Bewuchs { art: number; lage: THREE.Matrix4 }
export interface Wehrziel extends Wehrbau {
  feld: HoehenFeld;
  brombeeren: THREE.Matrix4[]; birken: THREE.Matrix4[]; lager: ReturnType<typeof steinlagen>; rund: ReturnType<typeof rundsteine>;
  zuschlag: { lage: THREE.Matrix4; aussen: THREE.Vector3; anteil: number }[];
  farne: THREE.Matrix4[];
  /** Mitte der beiden mittleren Pfeiler in z, Süd und Nord: trennt die Felder in der Reihenfolge von `FELDOFFEN`. */ feldgrenzen: readonly [number, number]; steine: THREE.BufferGeometry; dach: THREE.BufferGeometry; /** So weit sinkt das Dachstück mit dem Wasser. */ dachsinkt: number; bewuchs: Bewuchs[]; uferkraut: THREE.Matrix4[]; /** Alte Ziegelflicken im Beton: Mitte in der Welt, halbe Breite und Höhe. */ flicken: [x: number, y: number, z: number, breit: number, hoch: number][]; /** Oberkante des Stegs in der Welt, darauf sitzt das Moos. */ deck: number; strahlen: THREE.BufferGeometry; strahl: Strahl[]; grundkarte: THREE.DataTexture; wellen: number[]; ablauf: number[]; /** Rücken frei: Unterkante der mittleren Tafel an der Stelle `z`. */ unterkante: (z: number) => number }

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
  gitter(r: readonly (readonly P[])[], rund = false, bruch: (i: number, j: number) => number = () => 0,
    sichtbar?: (i: number,j: number) => boolean, karte?: (i: number,j: number) => [number,number]) {
    const n = r.length, m = r[0]!.length, um = (j: number) => (rund ? (j + m) % m : klemme(j, 0, m - 1));
    const normal = (i: number, j: number): P => { const a = r[Math.max(0, i - 1)]![j]!, b = r[Math.min(n - 1, i + 1)]![j]!, c = r[i]![um(j - 1)]!, d = r[i]![um(j + 1)]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const o: P = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]; return Math.hypot(...o) < 1e-9 ? [0, 1, 0] : o; };
    const weg: number[] = [0]; for (let j = 1; j <= m; j++) { const a = r[0]![j - 1]!, b = r[0]![um(j)]!; weg.push(weg[j - 1]! + Math.hypot(b[0] - a[0], b[2] - a[2], (b[1] - a[1]))); }
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < (rund ? m : m - 1); j++) if (!sichtbar || sichtbar(i,j)) for (const [k, l] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) { const p = r[i + k]![um(j + l)]!; const uv = karte?.(i+k,j+l);
      this.ecke(p, normal(i+k,um(j+l)), uv ? uv[0]*this.kachel : weg[j+l]!, uv ? uv[1]*this.kachel : p[1], bruch(i+k,um(j+l)));
     }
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

/** D1847. Links vorn in ort-wehr-hinten sind die breiten Spreiten
 * von der Seite, schräg und von oben sichtbar. Umriss relativ zur
 * Wuchshöhe abgenommen, Einzug am Blattstiel, leichte Rinnen an den Adern.
 * Blattgrün aus dem D747-Kraut, da dort kein Pestwurzscan vorliegt. */
export function pestwurzblatt() {
  const ort:number[]=[], farbe:number[]=[], index:number[]=[], uv:number[]=[];
  const punkt=(p:THREE.Vector3,ton:number,u=0,z=0)=>{
    ort.push(...p.toArray());
    // Grüne Spreite unten mittig in weed_plant_02, Stiel nach rechts.
    uv.push(.49-.36*u,.632-.18*z+.036*u);
    farbe.push(ton,ton,ton);
    return ort.length/3-1;
  };
  const rand = [[-.28,.06],[-.18,.38],[.13,.53],[.43,.43],[.52,.12],[.47,-.20],
    [.24,-.49],[-.14,-.47],[-.31,-.23],[-.28,-.06],[.0,.0]] as const;
  // Fünf Blattstiele aus demselben Wurzelstock. Alle Maße als
  // Setzungen zur Silhouette des linken unteren Zielausschnitts.
  for (const [winkel,h,r] of [[.2,.72,.48],[1.8,.61,.41],[3.3,.80,.42],[4.9,.54,.48],[2.5,.94,.33]] as const) {
    const achse=new THREE.Vector3(Math.cos(winkel),0,Math.sin(winkel));
    const quer=new THREE.Vector3(-achse.z,0,achse.x);
    const hals=achse.clone().multiplyScalar(1.-h).setY(h);
    const v=punkt(hals,.82);
    for (const t of [-1,1]) {
      const a=punkt(quer.clone().multiplyScalar(.009*t).setY(0),.75);
      const b=punkt(hals.clone().addScaledVector(quer,.009*t),.82);
      if (t===1) index.push(a-2,a,b,b,b-2,a-2);
    }
    const mitte=punkt(hals.clone().addScaledVector(achse,r*.18).setY(h+.05),1.18,.18);
    const kanten=rand.map(([u,z],i)=>i===rand.length-1 ? v :
      punkt(hals.clone().addScaledVector(achse,u*r).addScaledVector(quer,z*r)
        .setY(h-r*(.48*u+.38*z*z)+.02*(i%2)),.85+.15*(i%2),u,z));
    for(let i=0;i<kanten.length;i++) index.push(mitte,kanten[i]!,kanten[(i+1)%kanten.length]!);
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(farbe,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

export function blattgruppen(kraut:THREE.Mesh,nessel:THREE.Mesh) {
  // D747 packt drei Pflanzen je Horst. Je Lage die erste vollständige
  // Pflanze jeder Art mit ihren gewölbten Blättern aus der Nahstufe.
  return [kraut,nessel].map((quelle,art)=>{
    const g = quelle.geometry, p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const ort: number[] = [], karte: number[] = [];
    const v = new THREE.Vector3(), zahl = p.count/3;
    for (let i=0;i<zahl;i++) {
      v.fromBufferAttribute(p,i).applyMatrix4(quelle.matrixWorld);
      v.y += (art ? .38 : .68)*Math.hypot(v.x,v.z);
      ort.push(v.x,v.y,v.z);
      karte.push(uv.getX(i),uv.getY(i));
    }
    const teil = new THREE.BufferGeometry();
    teil.setIndex(Array.from(g.index!.array.slice(0,g.index!.count/3)));
    teil.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
    teil.setAttribute('uv',new THREE.Float32BufferAttribute(karte,2));
    teil.setAttribute('nessel',new THREE.Float32BufferAttribute(new Float32Array(zahl).fill(art),1));
    teil.computeBoundingBox();
    const { min,max } = teil.boundingBox!, breite = art ? 1 : .5;
    const hoch = max.y-min.y;
    teil.translate(0,-min.y,0).scale(breite,1/hoch,breite);
    teil.computeVertexNormals();
    return teil;
  });
}

/** D1847. Am alten Schieberhaus steigt der Efeu vom Sockel bis zum
 * Fenstergitter. Wandmaß, Fenster und Gelände wie in wehrhuette. */
export function wehrEfeu(feld:HoehenFeld):import('./wildefeu.js').Efeuwand | undefined {
  const b=feld.staubecken, w=b?.plan.wehr, h=w?.ziel?.huette;
  if (!b || !w || !h) return;
  // Der linke Streifen am Fenster lässt den freigelegten Eckverband frei.
  const f=h.hinterfenster, start=f.z-f.breit/2-1.6, u=f.z-start, y=b.spiegel+f.unten;
  return {start:[b.plan.damm.linie[0]![0]+h.hinten,start],normal:[1,0],
    laenge:u,
    traufe:y+f.hoch, boden:(x,z)=>hoeheAufFlaeche(feld,x,z),
    oeffnungen:[{u0:u-f.breit/2,u1:u+f.breit/2,y0:y,y1:y+f.hoch}],
    saat:1847,hausprobe:0};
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

  // Pfeiler: runder Vorkopf gegen den Strom, bis auf Höhe des Stegs. Talseitig hat das Wasser den Fuss ausgespült, Zuschlag liegt frei.
  const zuschlag: Wehrziel['zuschlag'] = [];
  const kopf = -2.8 + p, hinten = 2.5, umriss: [ab: number, z: number][] = [];
  for (let i = 0; i <= 8; i++) { const w = Math.PI / 2 + i / 8 * Math.PI; umriss.push([kopf + p * Math.cos(w), p * Math.sin(w)]); }
  for (const ab of [.2, 1.1, 1.75, 2.28]) umriss.push([ab, -p]); umriss.push([hinten, -p + .2], [hinten + .02, 0], [hinten, p - .2]); for (const ab of [2.28, 1.75, 1.1, .2]) umriss.push([ab, p]);
  kanten.forEach((z, nr) => {
    let tief = Infinity; for (const ab of [-2.1, 0, hinten]) tief = Math.min(tief, grund(ab, z)); /* D1788: Die Sohle nebenan liegt tiefer als der Grund unter dem Pfeiler. */ for (const s of [-p, p]) for (const ab of [-1.2, -.65, 0, .65, 1.2, 2]) tief = Math.min(tief, grund(ab, z + s)); const bett = grund(hinten + .3, z), H = Z.fuss.hoch;
    const stufen = [tief - .8, bett + .05, bett + H * .22, bett + H * .42, bett + H * .62, bett + H * .93, bett + H, Math.max(bett + H + .5, S + .3), deck - .22, deck - .1, deck - .04];
    // Talseitiger Ausbruch. Zwischen den letzten beiden Stufen
    // bleibt eine kurze überhängende Lippe über dem freigelegten Korn.
    const wunde = (i: number, j: number) => i >= 1 && i <= 5
      ? weich(.6, 1.6, umriss[j]![0]) * (.40 + .60 * rau(i, j, nr)) : 0;
    const ringe = stufen.map((y, i) => umriss.map(([ab, dz], j): P => { const e = wunde(i, j) * Z.fuss.tief, l = Math.hypot(ab > 1.9 ? ab - 1.4 : 0, dz) || 1, fase = ab>=2.28 && dz!==0 ? (i>=8 ? [.025,.13,.24][i-8]!*(.70+.55*rau(j,nr,8)) : i<=4 ? .11*(1-i/6) : 0)+.035*rau(j,i,nr) : i===10 ? .07 : 0, nx = ab > 1.9 ? (ab - 1.4) / l : ab < kopf ? (ab - kopf) / p : 0, nz = dz / (ab < kopf ? p : l), sockel = (ab < kopf + .01 && y < Math.min(bett + 1.2, S - 2.5) ? .14 * Math.max(0, -nx) : 0) + (i === stufen.length - 2 ? .03 + .07 * rau(j, nr, 3) : 0); return [ab - nx * (e + fase) + nx * sockel, y + (i === stufen.length - 1 ? .06 * rau(j, nr, 9) : 0) + (i > 1 && i < 7 ? (rau(j, i, nr + 5) - .5) * .045 * wunde(i, j) + (i > 4 && ab > .6 ? (rau(j, nr, 11) - .5) * .16 * H : 0) : 0), z + dz - nz * (e + fase) + (i === stufen.length - 2 ? nz * sockel : 0)]; }));
    // Vom seitlichen Ansatz über die Stirn zur Gegenseite. Die feinere
    // Schale ersetzt die alten Flächen und teilt deren Anschlusskanten.
    beton.gitter(ringe, true, (i,j) => wunde(i,j) > 0 ? (i === 1 ? 1.25 : 1)
      : 4+Math.max(0,stufen[i]!-stufen[6]!), (i,j) => i>=8 || j<11 || j>=17);
    // Acht einzelne Kantenabbrüche pro Kopf. Jeder sitzt in der Schale
    // zwischen zwei intakten Querschnitten, 2–8 cm tief (D1847).
    const schaft = [ringe[7]!.slice(11,18)];
    for (let k=0;k<8;k++) {
      const stelle = (k+.27+.46*rau(k,nr,37))/8;
      for (const rand of [-1,0,1]) {
        const t = stelle+.018*rand;
        schaft.push(schaft[0]!.map((a,j)=>{
          const o = misch(a,ringe[8]![j+11]!,t);
          if (!rand && j===(k%2 ? 2 : 4)) {
            const d = .02+.06*rau(k,nr,39);
            return [o[0]-.8*d,o[1],o[2]+(j===2 ? .6 : -.6)*d] as P;
          }
          return o;
        }));
      }
    }
    schaft.push(ringe[8]!.slice(11,18));
    stein.gitter(schaft,false,(i,j)=>4+schaft[i]![j]![1]-stufen[6]!);
    const spalten: number[] = [];
    for (let j=11; j<17; j++) {
      const a = umriss[j]!, b = umriss[j+1]!;
      const n = Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.064);
      for (let k=0;k<n;k++) spalten.push(j+k/n);
    }
    spalten.push(17);
    const reihen = [1,4,4,4,6,2,1].flatMap((n,i)=>Array.from({length:n},(_,k)=>i+k/n)).concat(7);
    // Hofkies, 64² Höhen aus integrierter Normale und Umgebungsverdeckung.
    const korn = (i: number,j: number) => {
      const k = (j&63)+64*(i&63);
      return parseInt(Z.umgebung.steine.relief.slice(2*k,2*k+2),16)/255;
    };
    const hoehe = (i: number,j: number) => korn(i+nr*9+5,j+nr*4);
    // Die Karte bleibt lotrecht, auch an der gebrochenen Kante. Der mittlere
    // Ausschnitt der Aufnahme bildet hier grobes statt feines Korn ab.
    const zeile = (y: number) => (y-bett)/.06;
    const karte = (y: number,j: number): [number,number] => [(96.5+j+nr*4)/256,1-(101.5+zeile(y)+nr*9)/256];
    const schnitt = (i: number,j: number) => {
      const q = spalten[j]!, k = Math.floor(q);
      return misch(ringe[i]![k]!,ringe[i]![k+1]!,q-k);
    };
    const ende = spalten.length-1;
    const schale = reihen.map((t,i) => spalten.map((_,j): P => {
      const k = Math.floor(t), o = misch(schnitt(k,j),schnitt(k+1,j),t-k);
      if (!j || j===ende || !i || t===7) return o;
      const a = schnitt(7,j-1), b = schnitt(7,j+1);
      const dx = b[2]-a[2], dz = a[0]-b[0], l = Math.hypot(dx,dz);
      // Schollen von vier bis acht Rasterweiten. Die Bruchlippe läuft
      // über die Ecken weiter, einzelne Brocken bleiben halb im Mörtel.
      const mulde = hoehe(Math.floor(i/5),Math.floor(j/5));
      const scholle = hoehe(20,Math.floor(j/4));
      const zunge = weich(.22,.78,hoehe(19,Math.floor(j/3))*.6+scholle*.4);
      // Den Versatz der groben Schalung mitrechnen, sonst addieren
      // sich beide Höhen genau an den Ecken der Bruchlippe.
      const basis = schnitt(6,j)[1]-stufen[6]!;
      const rand = (klemme(basis+.10*(hoehe(20,j)-.5)+.08*(scholle-.5)+.27*zunge*scholle,-.19,.25)-basis)*weich(3,5,t);
      const q = zeile(o[1]+rand), u = Math.floor(q);
      const hub = hoehe(u,j)*(1-q+u)+hoehe(u+1,j)*(q-u);
      const d = t>=6 ? 0 : (.025+.042*(1-hub)+.013*mulde)*Math.min(t,6-t,1);
      return [o[0]-d*dx/l,o[1]+rand,o[2]-d*dz/l];
    }));
    stein.gitter(schale,false,(i,j) => reihen[i]!>=6 ? 4+Math.max(0,schale[i]![j]![1]-schale[reihen.length-2]![j]![1])
      : i<=1 ? 1.25 : 1,undefined,(i,j)=>{
        // Karte um die Unterseite falten statt die letzte Zeile über
        // den gesamten Rücksprung zu strecken.
        const o = schale[i]![j]!, a = schale[reihen.length-4]![j]!;
        const tiefe = reihen[i]!>5 ? Math.hypot(o[0]-a[0],o[2]-a[2]) : 0;
        return karte(o[1]+tiefe,j);
      });
    // Die Zentren stecken im Mörtel. Die unterste Reihe verdeckt
    // den Anschluss an die Sohle. Seitlich läuft der Verbund um die Ecken.
    for (const [reihe,i] of [1,3,5,8,10,13,16,18].entries()) {
      for (let j=4+2*(reihe%2);j<ende-3;j+=4) {
        const spalte = j+Math.round(3*hoehe(i,j)-1.5);
        const ze = i + Math.round(2*hoehe(i+1,j)-1);
        const o = misch(schale[ze]![spalte]!,schale[ze+1]![spalte]!,hoehe(i+2,j));
        const d = .06+.09*Math.sqrt(hoehe(i,j));
        const lage = new THREE.Matrix4().makeRotationX(Math.PI*hoehe(i+1,j));
        lage.multiply(new THREE.Matrix4().makeRotationY(hoehe(i,j+1)*Math.PI));
        lage.scale(new THREE.Vector3(d,.73*d,.87*d));
        const a = schnitt(7,spalte-1), b = schnitt(7,spalte+1);
        const aussen = new THREE.Vector3(b[2]-a[2],0,a[0]-b[0]).normalize();
        lage.setPosition(X+o[0],o[1],o[2]);
        zuschlag.push({lage,aussen,anteil:.70+.05*hoehe(i,j)});
      }
    }
    // Drei an beiden Enden im Beton verbleibende gebogene Stäbe, Ø 22 mm
    // als Setzung nach den Stäben des gebrochenen Stegs.
    for (const [j,unten,oben] of [[16,2,14],[23,7,19],[32,3,16]] as const) {
      const stange = Array.from({length:5},(_,k):P=>{
        const i = Math.round(unten+(oben-unten)*k/4);
        const o = schale[i]![j]!, bogen = Math.sin(k*Math.PI/4);
        return [o[0]-.06+(.17+.08*hoehe(i,j))*bogen,o[1],o[2]+.16*bogen*(hoehe(i,j)-.5)];
      });
      stahl.rohr(stange,.011);
    }
    const deckel = ringe.at(-1)!, mp: P = [-.2, deck + .15, z]; for (let j = 0; j < deckel.length; j++) { const c = deckel[j]!, d = deckel[(j + 1) % deckel.length]!; beton.ecke(mp, [0, 1, 0], mp[0], z); beton.ecke(d, [0, 1, 0], d[0], d[2]); beton.ecke(c, [0, 1, 0], c[0], c[2]); }
    // Moospolster um die Krone: wulstig, mit Fransen, die bis zu 45 cm über die Kante hängen.
    { const zm = mulberry(178_650 + nr), am = (t: number): P => { const q = t * deckel.length, j = Math.floor(q) % deckel.length, f = q - Math.floor(q), c = deckel[j]!, d = deckel[(j + 1) % deckel.length]!; return [c[0] + (d[0] - c[0]) * f, 0, c[2] + (d[2] - c[2]) * f]; }, n = 48, zotte = Array.from({ length: n }, () => .06 + .39 * zm() ** 2.6), wulst = Array.from({ length: n }, () => .5 + .5 * zm());
      const reihe = (aus: (j: number) => number, y: (j: number) => number) => Array.from({ length: n }, (_, j): P => { const c = am(j / n), l = Math.hypot(c[0] + .2, c[2] - z), k = 1 + aus(j) / l; return [-.2 + (c[0] + .2) * k, y(j), z + (c[2] - z) * k]; });
      // Runde Polster mit auslaufenden Enden. Der Saum folgt der
      // gebrochenen Deckkante, die langen Halme hängen über den Wulst.
      const dicke = zotte.map((v,j)=>am(j/n)[0]<.6 ? 1 :
        weich(.05,.16,.5*v+.25*(zotte[(j+n-1)%n]!+zotte[(j+1)%n]!)));
      const rand = (j:number)=>dicke[j]!;
      const zunge = (j:number)=>rand(j)*(.12+zotte[j]!);
      const saum = [
        reihe(j=>.04+.24*rand(j),j=>deck-.05-zunge(j)),
        reihe(j=>.04+.24*rand(j),j=>deck-.03-.40*zunge(j)),
        reihe(j=>.13*rand(j),j=>deck+.03+.10*rand(j)*wulst[j]!),
        reihe(j=>-.12-.24*rand(j),()=>deck+.03)
      ];
      beton.gitter(saum,true,()=>3,(_,j)=>rand(j)+rand((j+1)%n)>.01);
      for (let j=0;j<n;j++) {
        const [x,y,q] = saum[2]![j]!;
        if (x<1.6 || rand(j)<.55) continue;
        for (const k of [-1,0,1]) {
          const a = q+.026*k, l = .12+.42*wulst[(j+k+n)%n]!;
          const spitze:P = [x+.13,y-l,a+.08*k];
          const wurzel:P = [x-.05,y-.04,a], knick:P = [x+.10,y+.04,a+.025*k];
          const rechts:P = [knick[0],knick[1],knick[2]+.018];
          for (const v of [wurzel,rechts,knick,knick,rechts,spitze])
            beton.ecke(v,[1,0,0],x,a,3);
        }
      }
    }
    // Jeder der vier entfallenen Seitenstäbe verbrauchte vier Werte. Den
    // gemeinsamen Zufallsstrom für Steg und Bruchstücke beibehalten.
    for (let k = 0; k < 16; k++) zuf();
  });

  // Steg: Platte auf zwei Trägern, die Kanten ausgebrochen. In der Mitte ist er durchgebrochen und hängt als V an der Bewehrung.
  const bruchort = (m: number) => m - .35, senkung = (m: number, z: number, tief: number) => { const o = bruchort(m), t = z > o ? (m + b - z) / (m + b - o) : (z - m + b) / (o - m + b); return tief * klemme(t) ** 1.25; };
  const bahn = (a0: number, a1: number, z0: number, z1: number, oben: (z: number) => number, dick: number, zahl: number, zacken = 0) => {
    const r = Array.from({ length: zahl + 1 }, (_, i) => { const z = z0 + (z1 - z0) * i / zahl, e = i === zahl ? zacken : 0, l = .05 * zuf() + e * zuf() * .3, q = .05 * zuf() + e * zuf() * .3; return { z, zv: z - Math.sign(z1 - z0) * e * zuf(), zh: z - Math.sign(z1 - z0) * e * zuf(), v: a0 + l, h: a1 - q, y: oben(z) }; }), um = z1 > z0;
    // Nur an der talseitigen Deckkante. Die Polster folgen beiden
    // Bruchhälften bis zum jeweiligen Ende, auch nach der Absenkung.
    if (a1===1.4) {
      const wuchs = mulberry(Math.round(z0*100));
      const polster = r.flatMap((c,i)=>{
        const d = r[i+1];
        return d ? [c,{zh:(c.zh+d.zh)/2,y:(c.y+d.y)/2,h:(c.h+d.h)/2}] : [c];
      }).map(({zh,y,h})=>{
        const polsterhoehe = wuchs()**2;
        const lang = .035+.32*polsterhoehe;
        const ort = (x:number,dy:number,dz=0):P=>[h+x,y+dy,zh+dz];
        for (const k of [-1,0,1]) {
          const a=ort(-.05,.02), b=ort(.16,.06,.04*k), c=ort(.16,.06,.04*k+.023);
          const d=ort(.21,-lang-.31*wuchs(),.13*k);
          for (const v of [a,b,c,b,c,d]) beton.ecke(v,[1,0,0],h,zh,3);
        }
        return [ort(-.025+.08*polsterhoehe,-lang),ort(.04+.12*polsterhoehe,-lang*.37),
          ort(.04+.05*polsterhoehe,.02+.24*lang),ort(-.16,.0)];
      });
      if (!um) polster.reverse();
      beton.gitter([0,1,2,3].map(j=>polster.map(q=>q[j]!)),false,()=>3);
    }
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
    // Auf den vorhandenen Querträgern je Rippe ein genieteter Anschluss.
    const rippen = bruch ? 7 : 8;
    for (let i=0;i<rippen;i++) for (const [y,t] of [[.09,.17],[T.hoch-.07,.16]] as const) {
      const z=m-tb+2*tb*(i+.5)/rippen;
      const rand=[am(z-.034,y,t),am(z,y+.034,t),am(z+.034,y,t),am(z,y-.034,t)];
      for (let j=0;j<4;j++) for (const v of [rand[j]!,rand[(j+1)%4]!,am(z,y,t+.025)])
        stahl.ecke(v,[1,0,0],v[2],v[1]);
    }
    // Winde: In der Mitte ist der Steg unter ihr weggebrochen, sie sitzt gekippt auf der hochgedrückten Tafel.
    const ort = bruch ? m - .95 : m - .15, lage = new THREE.Matrix4().makeTranslation(-.28, deck - (bruch ? Z.bruch.winde : 0), ort), oben = S + T.unten + T.hoch - .05;
    if (bruch) lage.multiply(new THREE.Matrix4().makeRotationX(Z.bruch.kipp * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationZ(-.07));
    schuetzwinde(stahl, lage, [bruch ? 0 : oben - deck, bruch ? 1.9 : 1.95 - .18 * i], { dreh: .3 + i * .7 });
  });
  const auf = (tief: number) => (z: number) => (Math.abs(z - M) < b ? (Math.abs(z - bruchort(M)) < .55 ? null : deck - senkung(M, z, tief)) : deck);
  rohrgelaender(stahl, -1.12, aussenkante[0]!, aussenkante[1]!, auf(Z.bruch.tief), 178_611); rohrgelaender(stahl, 1.32, aussenkante[0]!, aussenkante[1]!, auf(Z.bruch.tief * .72), 178_612);

  // Strahlen: Der See drückt durch den Verhau. Jeder Austritt sitzt in der letzten Lücke zwischen den gezeichneten Stämmen, danach fällt das Wasser frei.
  // v = Beiwert · √(2 g h) mit h = Wasser über dem Austritt: Tiefe Austritte springen weiter als hohe. Die Bahn darf keinen Stamm schneiden.
  const strahl: Strahl[] = [], w = mulberry(178_620), stamm = treibholz(feld, felder[mitte]!, true).filter(h => h.bricht && (h.art === 'bruch' || h.art === 'moder')).map(h => ({ a: [h.a[0] - X, h.a[1], h.a[2]] as P, b: [h.b[0] - X, h.b[1], h.b[2]] as P, r: h.r }));
  const luft = (q: P) => Math.min(...stamm.map(({ a, b: e, r }) => { const d = [0, 1, 2].map(i => e[i]! - a[i]!), t = klemme(d.reduce((s, v, i) => s + v * (q[i]! - a[i]!), 0) / d.reduce((s, v) => s + v * v, 0)); return Math.hypot(...d.map((v, i) => q[i]! - a[i]! - v * t)) - r; }));
  // Nur die Wahl der Lücken bezieht sich auf das Bett vor der Ablagerung.
  const ziel = (ab: number, z: number, tal = feld.vorKies ?? feld) => { const g = hoeheAufFlaeche(tal,X + ab,z), t = ab > 1.3 ? tal.wasserTiefe(X + ab, z) : 0; return t > 0 ? g + t - (tal === feld ? Math.min(t,.04) : .04) : g; };
  felder.forEach((m, i) => { if (i === mitte) return; /* Wenige kräftige Strahlen, viele Rinnsale. */ const stark = 5, n = 16, tief = .58 * (S - ziel(2.6, m)) - .35;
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
        buendel.push({ strom: 0, von, nach: am(zeit), v, zeit, breit: breit * (j ? .6 : 1) });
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
        kette.push({ strom: 0, folge: stufe > 0, von, nach: fall(zeit), v, zeit, breit: breit * (1 + .25 * stufe), stamm: [p0, am(s, (t + t1) / 2), von], trifft }); if (!trifft) break;
        const q = fall(zeit), naechster = hier.map(n => { const c = Math.max(.03, Math.min(.97, (q[2] - n.a[2]) / (n.b[2] - n.a[2]))); return { n, c, d: Math.hypot(...am(n, c).map((x, i) => x - q[i]!)) }; }).sort((x, y) => x.d - y.d)[0]!; if (naechster.d > .45) break; s = naechster.n; t = naechster.c;
      }
      if (kette.length) {
        // Oberflächenfilm im freien Abstand von 4 mm zur Rinde, einmal je Zulauf.
        const strom = kette[0]!.breit * .004 * Math.hypot(...kette[0]!.v);
        for (const teil of kette) teil.strom = strom;
        strahl.push(...kette); k++;
      }
    } });
  // D1847: Austritte und die Kollisionsprobe bleiben dieselben. Für die kräftigsten
  // Lücken je Feld die freie Fläche zwischen den Zylindern in 2-cm-Streifen bestimmen.
  const auslauf = becken.plan.auslauf!;
  for (const m of felder) {
    if (m === M) continue;
    const buendel = new Map<P, Strahl[]>();
    for (const s of strahl) if (!s.stamm && Math.abs(s.von[2] - m) < b) {
      const liste = buendel.get(s.von) ?? [];
      liste.push(s); buendel.set(s.von, liste);
    }
    const luecken = Array.from(buendel, ([von, teile]) => {
      const [x, y, z] = von, tempo = Math.hypot(...teile[0]!.v);
      // Ort-wehr-hinten: Hauptstrahlen bis 90 cm. An der letzten Holzlage
      // begrenzen Rinde, Spiegel, Feldrand und Höhe des Grundabflusses die Öffnung.
      let breite = .02, flaeche = .02 * Math.min(auslauf.bachhoehe, 2 * luft(von), 2 * (S - y));
      for (let j = 1; j <= 22; j++) {
        const d = j * .02;
        if (Math.abs(z - m) + d + .01 > b) break;
        const h = Math.min(auslauf.bachhoehe, 2 * (S - y), 2 * luft([x, y, z - d]), 2 * luft([x, y, z + d]));
        if (h < .02) break;
        breite += .04; flaeche += .04 * h;
      }
      return { teile, breite, kapazitaet: flaeche * tempo, z };
    }).sort((a, b) => b.kapazitaet - a.kapazitaet);
    const haupt: number[] = [];
    for (const { teile, breite, kapazitaet, z } of luecken) {
      const gross = breite >= .4 && haupt.length < 3 && haupt.every(ort => Math.abs(ort - z) >= .9);
      if (gross) haupt.push(z);
      // Zweige eines Austritts teilen dessen Strom im bisherigen Breitenverhältnis.
      const summe = teile.reduce((a, t) => a + t.breit, 0), erste = teile[0]!.breit;
      for (const t of teile) {
        const anteil = t.breit / summe;
        t.haupt = gross && t === teile[0];
        t.breit = gross ? breite * (t.breit / erste) : Math.min(.04, t.breit);
        t.strom = gross ? kapazitaet * anteil : t.breit ** 2 * Math.hypot(...t.v);
      }
    }
  }
  for (const s of strahl) if (!s.trifft) {
    // Die Lücke bestimmt den Druck. Sichtbar wird der Film über dem
    // nächsten Stamm im Strömungsweg. Drei Punkte auf der Rundung,
    // mindestens 4 mm Abstand zur Rinde wie beim Schleier.
    if (s.haupt) {
      const [x,y,z] = s.von;
      let nah = .70;
      for (const h of stamm) {
        const dz = h.b[2]-h.a[2];
        if (Math.abs(dz) < .4) continue;
        const dx = h.b[0]-h.a[0], dy = h.b[1]-h.a[1];
        const u = klemme(((x-h.a[0])*dx+(y-h.a[1]-h.r)*dy+(z-h.a[2])*dz)/(dx*dx+dy*dy+dz*dz));
        const [a,b,c] = misch(h.a,h.b,u), r = h.r+.004;
        const d = Math.hypot(x-a,y-b-r,z-c);
        if (a <= .35 || b+r >= S || d >= nah || a+r >= s.nach[0]) continue;
        nah = d;
        s.film = [0,.5,1].map(t => [a+r*Math.sin(t),b+r*Math.cos(t),c]);
      }
    }
    // Schneide die bestehende Parabel mit der neuen Kiesbank.
    const [x,y,z] = s.von, [vx,vy,vz] = s.v;
    const am = (t: number): P => [x+vx*t,y+vy*t-4.905*t*t,z+vz*t];
    const frei = ([a,h,b]: P) => h > ziel(a,b,feld);
    let t = s.zeit;
    while (t > .002 && !frei(am(t))) t -= .002;
    while (t < 2 && frei(am(t+.002)) && luft(am(t+.002)) > .0) t += .002;
    s.zeit = t; s.nach = am(t);
  }
  const fuellung = spaltfuellung(auslauf, W.weite, strahl.reduce((q, t) => q + (t.folge ? 0 : t.strom), 0));
  for (const t of strahl) t.strom *= fuellung;
  // Büsche auf den Köpfen der mittleren Pfeiler, kleine Triebe an den Flanken und aussen.
  const busch = (art: number, ab: number, y: number, z: number, h: number, breit: number, dreh: number, neig = 0): Bewuchs => ({ art, lage: new THREE.Matrix4().compose(new THREE.Vector3(X + ab, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, dreh, neig)), new THREE.Vector3(h * breit, h, h * breit)) });
  const [k0, k1, k2, k3] = kanten as [number, number, number, number], bewuchs = [busch(0, -2.55, S + 1.7, k2 + .5, .95, .9, 1.1, .7), busch(0, 1.9, deck - .02, k2, .95, .9, .2), busch(0, 1.7, deck - .02, k1 + .2, 1.1, .8, 3), busch(0, -1.9, deck - .02, k0 - .3, .8, .9, 2.9), busch(0, -1.6, deck - .02, k3, .7, .9, 4)];
  // Jungbirken wurzeln in den Fugen der Innenköpfe und am südlichen Widerlager.
  const birken = [k2,k1,k0].map((z,i)=>{
    const [ab,dz,h,dreh] = Z.umgebung.steine.birken[i]!;
    return new THREE.Matrix4().makeRotationY(dreh).scale(new THREE.Vector3(h,h,h)).setPosition(X+ab,deck+.01,z+dz);
  });
  const platte = treibplatte(feld, 'dach')!, dn = new THREE.Vector3().crossVectors(new THREE.Vector3(...platte.quer), new THREE.Vector3(...platte.hoch)).normalize(); if (dn.y < 0) dn.negate();
  const dach = dachstueck((a, c, h) => [platte.ort[0] + platte.quer[0] * a + platte.hoch[0] * c + dn.x * h, platte.ort[1] + platte.quer[1] * a + platte.hoch[1] * c + dn.y * h, platte.ort[2] + platte.quer[2] * a + platte.hoch[2] * c + dn.z * h]);
  const flicken: Wehrziel['flicken'] = [[X - 2.75, S + .85, k1 + .05, .7, .24], [X - 2.7, S + .95, k2 - .2, .5, .3]];
  // Je Arm zwei voneinander getrennte Ringquellen. Nur tatsächliche Treffer im Bach,
  // kein Ring mitten auf einem Stein oder unter einem durchgehenden Stamm.
  const wellen = felder.filter(m => m !== M).flatMap(m => {
    const nass = strahl.filter(s => !s.trifft && Math.abs(s.von[2] - m) < b && feld.wasserTiefe(X + s.nach[0], s.nach[2]) > .04)
      .sort((a, b) => b.strom - a.strom);
    const erste = nass[0], zweite = erste && nass.find(s => Math.hypot(s.nach[0] - erste.nach[0], s.nach[2] - erste.nach[2]) > .6);
    return [erste, zweite].flatMap(s => s ? [X + s.nach[0], s.nach[2]] : [0, 0]);
  });
  const ablauf = felder.filter(m => m !== M).map(m => {
    const q = strahl.reduce((summe, t) => summe + (!t.folge && Math.abs(t.von[2] - m) < b ? t.strom : 0), 0);
    return q > 0 ? normalabfluss(q, W.weite, STURZ.gefaelle).tempo : 0;
  });
  const lager = steinlagen(Z.umgebung,(x,z)=>grund(x-X,z),feld.wasserTiefe,X,W.felder,W.weite,W.pfeiler);
  const rund = rundsteine(Z.umgebung,(x,z)=>grund(x-X,z),feld.wasserTiefe,lager);
  const grundkarte = kieskarte(feld, X, [...lager,...rund]);
  // Die Schirmblätter und beide D747-Scanhorste sind auf Meter gebracht.
  // Im Talbild bilden die breiten Blätter links eine niedrige Gruppe.
  const { pestwurz, kraut } = Z.umgebung.steine;
  const uferkraut = [...pestwurz,...kraut].map(([x,z,h],i) => {
    const quer = h*(i<pestwurz.length ? 1.4 : 1.);
    return new THREE.Matrix4().makeRotationY(Math.atan2(z-858,x-1091))
      .scale(new THREE.Vector3(quer,h,quer)).setPosition(x,grund(x-X,z),z);
  });
  const farne = Z.umgebung.steine.farn.map(([x,z,h])=>new THREE.Matrix4()
    .makeRotationY(Math.atan2(z-858,x-1091)).scale(new THREE.Vector3().setScalar(h/.46)).setPosition(x,grund(x-X,z),z));
  const brombeeren = Z.umgebung.steine.brombeeren.map(([x,z,h,dreh])=>new THREE.Matrix4()
    .makeRotationY(dreh).scale(new THREE.Vector3(h,h,h)).setPosition(x,grund(x-X,z),z));
  return { feld, brombeeren, birken, lager, rund, zuschlag, farne, uferkraut, grundkarte, wellen, ablauf, feldgrenzen: [M + W.weite / 2 + W.pfeiler / 2, M - W.weite / 2 - W.pfeiler / 2], dach, dachsinkt: platte.sinkt, bewuchs, flicken, deck, beton: beton.fertig(), stahl: stahl.fertig(), steine: stein.fertig(), sperren: alt.sperren, strahl, strahlen: strahlnetz(strahl, X, M, b), unterkante: z => S + Z.tafelmitte.unten - Z.tafelmitte.kipp * (z - M) / (2 * (b - .03)) };
}

/** D1847: Gemeinsamer Ausschnitt unter den Außenfeldern, 16 × 24 m.
 * Rot trägt die Höhe von Boden und Steinkappen über 41 m in 2-cm-Stufen.
 * Grün lenkt den Schaum quer um dieselben Steine wie in lesesteine.ts.
 * Blau trägt die Senkenmaske. Kein Lesen aus dem gerade beschriebenen Tiefenpuffer. */
function kieskarte(feld: HoehenFeld, X: number, lager: Wehrziel['lager']) {
  const B = 128, H = 192, daten = new Uint8Array(4 * B * H);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const grund = new Float32Array(B*H);
  const hoehe = (y: number) => Math.round(klemme((y - 41) / 5.1) * 255);
  for (let j = 0; j < H; j++) for (let i = 0; i < B; i++) {
    const k = 4 * (j * B + i);
    grund[j*B+i] = boden(X + (i + .5) / 8, 847 + (j + .5) / 8);
    daten[k] = hoehe(grund[j*B+i]!);
    daten[k + 1] = 128;
  }
  // Blau: zusammenhängende Senken bis zur Überlaufhöhe. Die beiden
  // Schützmulden sind zum Stau offen. Dort ist die Querrinne maßgeblich.
  const tiefe = senkentiefen(grund,B);
  for (let j=8;j<H-8;j++) for (let i=1;i<B-1;i++) {
    const k = j*B+i, x = (i+.5)/8, z = 847+(j+.5)/8;
    const quer = Math.min(grund[k-8*B]!,grund[k+8*B]!)-grund[k]!;
    if (x<5 && Math.abs(Math.abs(z-859)-7)<2)
      tiefe[k] = Math.max(tiefe[k]!,quer*weich(1,2,x)*(1-weich(4,5,x)));
  }
  // Unterhalb der 12-%-Grenze Platz für die bilineare Uferkante lassen.
  const grenze = tiefe.slice().sort()[Math.floor(.92*tiefe.length)]!;
  tiefe.forEach((t,k)=>{ daten[4*k+2] = Math.round(255*weich(grenze,grenze+.005,t)); });
  for (const s of lager) {
    const u = (s.x - X) * 8, v = (s.z - 847) * 8, r = s.breite * .5;
    for (let j = Math.max(0, Math.floor(v - 16*r)); j < Math.min(H, v + 16*r); j++)
      for (let i = Math.max(0, Math.floor(u - 16*r)); i < Math.min(B, u + 16*r); i++) {
        const k = 4 * (j * B + i), z = (j + .5 - v) / 8, dx = (i + .5 - u) / 8, c = Math.cos(s.winkel), a = Math.sin(s.winkel);
        const d = Math.hypot((dx*c-z*a)/r, (dx*a+z*c)*2/s.tiefe);
        if (d < 1) daten[k] = Math.max(daten[k]!, hoehe(s.y + s.hoehe * Math.sqrt(1 - d*d)));
        const quer = -z * (1 - weich(.65, 2, d));
        if (Math.abs(quer * 128) > Math.abs(daten[k+1]! - 128)) daten[k+1] = Math.round(128 + 128 * quer);
      }
  }
  const karte = new THREE.DataTexture(daten, B, H, THREE.RGBAFormat);
  karte.magFilter = karte.minFilter = THREE.LinearFilter;
  karte.needsUpdate = true;
  return karte;
}

/** D1847: Bewegungsunschärfe im Zeitmaß wie die Frachtkarte des Wildbachs.
 * 2 s umlaufend, 1 m quer. 25–42 ms bei 4–7 m/s ergeben die 10–30 cm aus dem Auftrag.
 * Die Saat verteilt die Belichtungszeiten und Querlagen. Anzahl aus der mittleren
 * Deckung der weichen Striche, keine Schätzung der Wassermenge. */
export function tropfenfeld() {
  const breite = 256, hoehe = 1024, daten = new Uint8Array(breite * hoehe), w = mulberry(184_700);
  for (let i = 0; i < 5300; i++) {
    const x = w() * breite, y = w() * hoehe, rx = 2.5, ry = (.025 + .017 * w()) * hoehe / 4;
    for (let j = Math.ceil(y - ry); j <= y + ry; j++) for (let k = Math.ceil(x - rx); k <= x + rx; k++) {
      const stelle = ((j + hoehe) % hoehe) * breite + (k + breite) % breite;
      const strich = (1 - weich(0, 1, Math.abs(k - x) / rx)) * (1 - weich(.5, 1, Math.abs(j - y) / ry));
      daten[stelle] = Math.round(daten[stelle]! + (255 - daten[stelle]!) * strich);
    }
  }
  // Grün: 80 cm quer über die Hauptbahn. 20 cm Kern und vier Fäden
  // je Seite. Das seitliche Wandern folgt der Länge der Bewegungsunschärfe.
  const karte = new Uint8Array(2 * daten.length);
  for (let j = 0; j < hoehe; j++) for (let i = 0; i < breite; i++) {
    const k = j * breite + i, x = Math.abs((i + .5) / breite - .5) * .8;
    const phase = 2 * Math.PI * j / hoehe;
    // Mitwandernde Einschnürung im Takt der Striche, mittig immer
    // mindestens 15 cm Kern. Die Teilstrahlen laufen seitlich davon weg.
    const kern = .085 + .030 * (.5 + .5*Math.sin(phase*7 + .6*Math.sin(phase*5)));
    const faden = Math.floor((x - kern) / .075);
    const mitte = kern + .0375 + .075 * faden + .018 * Math.sin(phase * 9 + faden * 2 + (i < breite / 2 ? 0 : 1.7));
    const spur = 1 - weich(.004, .016, Math.abs(x - mitte));
    karte[2*k] = daten[k]!;
    karte[2*k+1] = Math.round(x < kern ? 179 + 37*daten[k]!/255 : spur * (.125*255 + .16*daten[k]!));
  }
  return { breite, hoehe, daten, karte };
}

/**
 * D1847, ort-wehr-hinten: zwei bis drei breite Fächer je sichtbarer Gruppe, dazwischen Holz.
 * Die Hülle öffnet sich erst nach der Lücke. Breite und Tempo liefern aus dem Teilstrom die örtliche Schichtdicke.
 * position = Bahnmitte, uv = quer und Flugzeit (s), lauf = Austrittshöhe, halbe Ausgangsbreite oder Art, Fallhöhe (m) bzw. Zeitversatz, Höhe über dem Aufprall (m).
 * zug = Tangente bzw. Abwurfgeschwindigkeit (m/s) und volle Breite (m). Art 1 fliegt, 2 steht über dem Aufprall.
 */
function strahlnetz(strahl: readonly Strahl[], X: number, mitte: number, halb: number): THREE.BufferGeometry {
  const ort: number[] = [], uv: number[] = [], schicht: number[] = [], lauf: number[] = [], zug: number[] = [];
  const ecke = (p: P, u: number, v: number, l: P, z: readonly [number, number, number, number], rest = 0, dicke = 0) => {
    schicht.push(dicke);
    ort.push(X + p[0], p[1], p[2]); uv.push(u, v); lauf.push(...l, rest); zug.push(...z);
  };
  const tafel = (p: P, breit: number, hoch: number, l: P, tempo: P) => {
    for (const [s, g] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const)
      ecke([p[0], p[1] + hoch * g, p[2]], s, g, l, [...tempo, breit], hoch*g);
  };
  strahl.forEach(({ von, nach, v, zeit, breit, stamm, trifft, strom, haupt, film }, nr) => {
    // Parabelfehler je Sehne g·Δt²/8 unter 2 cm. Auch die Spritzer am Holz passen so in das Netz.
    const rinnsal = breit < .06, m = Math.max(3, Math.ceil(zeit / .125));
    // Seitliche Streuung nach dem Ablösen. Die dichten Kerne weiten sich langsamer als die Rinnsale.
    const reihe = Array.from({ length: m + 1 }, (_, i) => {
      const t = zeit * i / m, y = v[1] - 9.81 * t;
      const p: P = [von[0] + v[0] * t, von[1] + v[1] * t - 4.905 * t * t, von[2] + v[2] * t];
      // Am Stamm zusammenhängender Film, fallend gut doppelt so weit
      // verteilt. Nebenzweige bleiben schmal, Rinnsale lösen sich auf.
      const anfang = haupt ? .60 : breit * (stamm || rinnsal ? 1 : .54);
      const breite = Math.min(anfang * (1 + (haupt ? 1 : .85) * t / zeit), 2 * (Math.abs(p[2] - mitte) - halb));
      return { p, z: [v[0], y, v[2], breite] as const, t: t + nr * 3.7, w: von[1] - p[1] };
    });
    if (film) {
      // Die freie Parabel setzt erst hinter der Rinde ein. Der im Holz
      // verborgene Abschnitt bekommt keine zweite durchsichtige Fläche.
      const ab = Math.max(0,(film[2]![0]-von[0])/v[0]);
      const start = reihe.findIndex(r => r.t > nr*3.7+ab);
      if (start > 0) reihe.splice(0,start,...film.map((p,i) => {
        const t = i*.5, l = Math.hypot(...v);
        return {p,z:[l*Math.cos(t),-l*Math.sin(t),0,reihe[0]!.z[3]] as const,
          t:nr*3.7+ab-(1-t)*Math.hypot(film[2]![0]-film[0]![0],film[2]![1]-film[0]![1])/l,w:t*.08-.08};
      }));
    }
    // Am Stamm liegt das Band quer zum Weg über die Rundung; mit 1 m/s gerechnet.
    if (stamm) {
      const weg = Math.hypot(...stamm[0]!.map((x, i) => x - stamm[2]![i]!)), z = [v[0] * .5, -.35, v[2] * 1.6] as const, l = Math.hypot(...z);
      reihe[0]!.z = [v[0], -.3, v[2], breit];
      reihe.unshift(...stamm.slice(0, 2).map((p, i) => ({
        p, z: [z[0] / l, z[1] / l, z[2] / l, breit * (.45 + .3 * i)] as const,
        t: nr * 3.7 - weg * (1 - i / 2), w: von[1] - p[1],
      })));
    }
    // Quermaß der Fracht bleibt auf der Flugbahn fest, der Fächer zieht die Tropfen auseinander.
    const art = Math.min(.49, breit * .5);
    for (let i = 0; i < reihe.length - 1; i++) for (const [k, s] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]] as const) { const r = reihe[k]!; ecke(r.p, s, r.t, [von[1], art, r.w], r.z, r.p[1] - nach[1], strom / (r.z[3] * Math.hypot(r.z[0], r.z[1], r.z[2]))); }
    if (rinnsal) return;
    // Aufprall am Fuß: Spritzer bis 1 m, feiner Dunst bis 1 m nach Talbild und Auftrag.
    // Setzung für den unelastischen Stoß: höchstens die halbe spezifische Energie zurück.
    const energie = .5 * (v[0] ** 2 + (v[1] - 9.81 * zeit) ** 2 + v[2] ** 2);
    const hoehe = Math.min(1, energie / (2 * 9.81)), rand = Math.abs(nach[2] - mitte) - halb;
    // Am Stamm ein seitlicher Spritzer, die weitere Stufe des Films folgt dem vorhandenen Holzprofil.
    const zahl = trifft ? 1 : haupt ? 6 : 3;
    for (let k = 0; k < zahl; k++) {
      const q = trifft ? (nr % 2 ? -.75 : .75) : 2 * k / (zahl - 1) - 1, vy = Math.sqrt(2 * 9.81 * hoehe * (1 - .75 * q * q)), dauer = 2 * vy / 9.81;
      const vx = v[0] * .25, vz = q * Math.min(2 * breit, rand - .03) / dauer;
      const anteil = Math.min(1, Math.sqrt(energie / (vx * vx + vy * vy + vz * vz)));
      tafel(nach, .004 + .006 * Math.abs(q), 0, [von[1], 1, nr * .37 + k / zahl], [vx * anteil, vy * anteil, vz * anteil]);
    }
    // Nur an den Haupttreffern, für den feinen mitgerissenen Nebel
    // bis 60 % der Geschwindigkeitshöhe, begrenzt auf 2 m (Talbild).
    if (haupt && !trifft) tafel(nach, Math.min(2.15, 2 * rand), Math.min(2, .60 * energie / 9.81), [von[1], 2, nr * .37], [0, 0, 0]);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('schicht', new THREE.Float32BufferAttribute(schicht, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lauf', new THREE.Float32BufferAttribute(lauf, 4)); g.setAttribute('zug', new THREE.Float32BufferAttribute(zug, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ort.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.computeBoundingSphere(); g.boundingSphere!.radius += 2; return g;
}
