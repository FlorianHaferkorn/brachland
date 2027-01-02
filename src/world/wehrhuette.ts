/**
 * BRACHLAND — Kleines Schieberhaus am Betonwehr (D1786, nur mit `?flut=1&wehrziel=1`)
 *
 * Flo, 31.12.2026: „ja, kleine Hütte wie auf dem Zielbild“. Das amtliche Haus (31,5 m lang, 243 m²) steht mit dem Schalter nicht da, das Nordfeld wird frei.
 * Vorlage: `ort-wehr.jpg` (Tür, Fenster, Pegellatte und Tafel zum See) und `ort-wehr-hinten.jpg` (Gitterfenster, Fallrohr). Masse in `content/staubecken.json`
 * (`flut.wehr.ziel.huette`), Höhen über dem Spiegel, damit Tür und Fenster bei Flut über Wasser liegen. Abweichung vom Bild: Die Tür misst 1,95 m und die Traufe
 * liegt deshalb höher, und Betonstufen führen von jeher durch die Böschung zum Seegrund. Bei Flut schaut nur das Podest heraus, die Stufen darunter sind der
 * Ausstieg für Schwimmer; nach dem Ablaufen tragen sie Schlamm und Algen, und man kommt trocken zur Tür (Leitung, 31.12.2026).
 *
 * Der Platz für den Abgang bleibt frei (`abgang`): Öffnung 1,5 × 0,8 m an der Nordwand, hinter dem Fensterfeld. Innen zeigt ihn das Raumbild (`wehrkammer.ts`, D1808), begehbar ist er nicht.
 */
import * as THREE from 'three';
import type { Hauskoerper } from './hauslage.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import { treibbahn, type Treibstamm } from './treibholz.js';
import { recht, type P } from './wehrbau.js';
import { Zielnetz } from './wehrziel.js';

/** Öffnung in einer Längswand: Mitte in z, Breite, Unterkante über dem Spiegel, Höhe. */
export interface Oeffnung { z: number; breit: number; unten: number; hoch: number }
export interface Huettenplan {
  /** Index des amtlichen Hauses, das die Hütte ersetzt. */ gebaeude: number;
  /** Nordgiebel (z), Vorder- und Rückwand (Meter stromab der Achse). Im Süden schliesst der Pfeiler an. */ nord: number; vorn: number; hinten: number;
  /** Fussboden, Traufe, First über dem Spiegel; Wandstärke. */ boden: number; traufe: number; first: number; wand: number;
  tuer: Oeffnung; fenster: Oeffnung; hinterfenster: Oeffnung;
  /** Mitte in z und Mitte über dem Spiegel, Breite, Höhe. */ tafel: Schildmass; zaehlung: Schildmass; welle: Schildmass; anzeige: Schildmass & { ab: number };
  /** Podest vor der Tür: Oberkante über dem Spiegel, Tiefe; Treppe nach Norden. */ podest: { oben: number; tief: number; stufe: number; auftritt: number; /** Geländerhöhe über der Stufe. Pflicht ab .5 m Absturz (BayBO Art. 36), die Höhe ist eine Setzung (D1810). */ gelaender: number };
  /** Freie Bodenfläche für den späteren Abgang: Beginn stromab der Achse und in z, Länge stromab, Breite in z. */ abgang: { ab: number; nord: number; lang: number; breit: number };
  /** Ohne Treibholz: Meter vor der Wand, nördlich des Giebels, südlich der Türmitte. */ frei: { tief: number; nord: number; sued: number };
}
export interface Schildmass { z: number; y: number; breit: number; hoch: number }
/** Felder auf dem gemeinsamen Schilderbogen, Bruchteile der Breite und Höhe von links oben. */
export const BOGEN = { tafel: [0, 0, .56, .58], zaehlung: [.58, 0, .42, .87], welle: [0, .62, .28, .315] } as const;
/** Bildschirm und Leuchtdioden teilen sich ein leuchtendes Blatt von 1024 × 662 Punkten. */
export const ANZEIGEBLATT = [1024, 662] as const, BILDFELD = [0, 0, 1, 576 / 662] as const, DIODENFELD = [0, 576 / 662, 1, 86 / 662] as const;
export interface Wehrhuette {
  /** Mitte des Türblatts im Raum, halbe Breite samt Zarge, Unterkante: Dort ist der Stahl lackiert. */ tuer: readonly [x: number, z: number, halb: number, unten: number];
  beton: THREE.BufferGeometry; stahl: THREE.BufferGeometry; putz: THREE.BufferGeometry; dach: THREE.BufferGeometry; teile: THREE.BufferGeometry; glas: THREE.BufferGeometry; schilder: THREE.BufferGeometry; anzeige: THREE.BufferGeometry;
  /** Unsichtbar: Podest und Stufen als Trittfläche der Figuren. */ tritt: THREE.BufferGeometry;
  /** Südgiebel in der Welt: Dort sitzt das Moos am Ortgang. */ sued: number;
  /** D1788: Hier geht die Seeseite in die Talseite über, und so hoch liegt der Erdboden an der Rückwand. */ mitte: number; fuss: number;
  koerper: Hauskoerper[]; /** Fussboden, für den Werkstoff. */ boden: number;
}

/** Wie `Zielnetz`, dazu je Ecke eine Farbe. Kleinteile verschiedener Werkstoffe kommen so mit einem Aufruf aus. */
class Farbnetz extends Zielnetz {
  readonly farbe: number[] = []; ton = new THREE.Color();
  setze(f: string) { this.ton.set(f); return this; }
  private fuelle() { while (this.farbe.length < this.ort.length) this.farbe.push(this.ton.r, this.ton.g, this.ton.b); }
  override viereck(a: P, b: P, c: P, d: P) { super.viereck(a, b, c, d); this.fuelle(); }
  override ecke(p: P, n: P, u: number, v: number, bruch = 0) { super.ecke(p, n, u, v, bruch); this.fuelle(); }
  kasten(a0: number, a1: number, y0: number, y1: number, z0: number, z1: number) { const r = recht(a0, a1, z0, z1); this.prisma(r, y0, y1, r, true); }
  override fertig() { const g = super.fertig(); g.setAttribute('color', new THREE.Float32BufferAttribute(this.farbe, 3)); return g; }
}
/** Kachelmass des Dachbilds: 16 Ziegel zu 0,2 m quer, 13 Reihen zu 0,25 m entlang der Neigung, wie beim Stammstück Dachstück. */
class Dachnetz extends Zielnetz { steil = 1; override ecke(p: P, n: P, u: number, v: number, bruch = 0) { super.ecke(p, n, u / 3.2, v / this.steil / 3.25, bruch); } }
/** Rechtecke mit festem Ausschnitt auf einem Bogen, zum See gerichtet: Links im Bild ist Norden. */
function schildnetz(X: number, felder: readonly { ab: number; m: Schildmass; S: number; bogen: readonly [number, number, number, number] }[]): THREE.BufferGeometry {
  const ort: number[] = [], uv: number[] = [], normal: number[] = [];
  for (const { ab, m, S, bogen: [u, v, b, h] } of felder) for (const [i, k] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
    ort.push(X + ab, S + m.y + (k - .5) * m.hoch, m.z + (i - .5) * m.breit); normal.push(-1, 0, 0); uv.push(u + b * i, 1 - v - h * (1 - k));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeBoundingSphere(); return g;
}

/** So weit liegen die Trefferkörper unter den Stufen: Der Körperradius reicht über zwei Auftritte, und wer auf einer Stufe steht, darf die nächste betreten. */
const UNTER_STUFE = .6;
/** Trefferkörper allein, ohne Netze: Hütte bis unter das Dach, Podest und Stufen von der Seite. Hinauf trägt `tritt`. */
export function huettenkoerper(feld: HoehenFeld): Hauskoerper[] {
  const becken = feld.staubecken, W = becken?.plan.wehr, H = W?.ziel?.huette; if (!becken || !W || !H) return [];
  const X = becken.plan.damm.linie[0]![0], S = becken.spiegel, sued = Math.min(...W.felder) - W.weite / 2 - W.pfeiler, ring = (a0: number, a1: number, z0: number, z1: number) => recht(a0, a1, z0, z1).map(([ab, z]) => [X + ab, z] as [number, number]);
  const stufen = treppe(feld, H, X, S);
  return [{ ring: ring(H.vorn, H.hinten, H.nord, sued) }, { ring: ring(H.vorn - H.podest.tief, H.vorn, H.tuer.z - .65, H.tuer.z + .65), oben: S + H.podest.oben - UNTER_STUFE },
    ...stufen.map(s => ({ ring: ring(H.vorn - H.podest.tief + .05, H.vorn, s.z0, s.z1), oben: s.oben - UNTER_STUFE })),
    // Geländer zum See und am Südende des Podests; an der Treppe folgt die Oberkante den Stufen.
    ...((a, y) => [{ ring: ring(a - .03, a + .03, H.tuer.z - .65, H.tuer.z + .65), oben: y }, { ring: ring(a, H.vorn, H.tuer.z + .57, H.tuer.z + .63), oben: y }, ...stufen.map(s => ({ ring: ring(a - .03, a + .03, s.z0, s.z1), oben: s.oben + H.podest.gelaender }))])(H.vorn - H.podest.tief + .1, S + H.podest.oben + H.podest.gelaender)];
}
/**
 * Treibholz ohne die Stämme in der Hütte und vor ihrer Tür. Bisher lagen sie im und am grossen Haus; im Zielbild ist das Wasser dort frei. Gilt für Bild und
 * Sperren zugleich. Wurzelteller, Äste und Bewehrung gehen mit ihrem Stamm.
 */
export function raeumeHuette(feld: HoehenFeld, holz: readonly Treibstamm[]): Treibstamm[] {
  const becken = feld.staubecken, H = becken?.plan.wehr?.ziel?.huette; if (!becken || !H) return [...holz];
  const X = becken.plan.damm.linie[0]![0], x0 = X + H.vorn - H.frei.tief, x1 = X + H.hinten + .3, z0 = H.nord - H.frei.nord, z1 = H.tuer.z + H.frei.sued, gruppen: Treibstamm[][] = [];
  for (const h of holz) if (h.art === 'bruch' || h.art === 'moder' || !gruppen.length) gruppen.push([h]); else gruppen.at(-1)!.push(h);
  const drin = (h: Treibstamm) => { for (let i = 0; i <= 12; i++) { const t = i / 12, x = h.a[0] + (h.b[0] - h.a[0]) * t, z = h.a[2] + (h.b[2] - h.a[2]) * t; if (x > x0 - h.r && x < x1 + h.r && z > z0 - h.r && z < z1 + h.r) return true; } return false; };
  // D1788: Vor der Seeseite treibt nichts: weder was dort ankommt (Mitte) noch was auf seiner Fahrt dort durchkommt (Leib). Äste gehen mit ihrem Stamm.
  const frei = becken.plan.wehr!.ziel!.umgebung.treibgut, [fx, fz] = frei.ort;
  const quert = ([ax, az, bx, bz]: [number, number, number, number]) => { const lx = bx - ax, lz = bz - az, t = Math.max(0, Math.min(1, ((fx - ax) * lx + (fz - az) * lz) / (lx * lx + lz * lz || 1))); return Math.hypot(ax + lx * t - fx, az + lz * t - fz) < frei.fahrt; };
  const vorn = ([h]: Treibstamm[]) => h!.schwimmt && (Math.hypot((h!.a[0] + h!.b[0]) / 2 - fx, (h!.a[2] + h!.b[2]) / 2 - fz) < frei.radius
    || !!h!.weg && treibbahn(h!.weg, (h!.b[0] - h!.a[0]) / 2, (h!.b[2] - h!.a[2]) / 2, 200).some(quert));
  return gruppen.filter(g => !g.some(drin) && !vorn(g)).flat();
}
/** Grundriss samt Treppe und einem Meter Luft: Hier bleibt kein angeschwemmtes Uferholz liegen, es ragte sonst durch Boden und Wände. */
export function huettenplatz(feld: HoehenFeld): ((x: number, z: number) => boolean) | undefined {
  const becken = feld.staubecken, H = becken?.plan.wehr?.ziel?.huette; if (!becken || !H) return;
  const X = becken.plan.damm.linie[0]![0], sued = Math.min(...becken.plan.wehr!.felder) - becken.plan.wehr!.weite / 2 - becken.plan.wehr!.pfeiler;
  return (x, z) => x > X + H.vorn - H.podest.tief - 1 && x < X + H.hinten + 1 && z > H.nord - 1 && z < sued + 1;
}
function treppe(feld: HoehenFeld, H: Huettenplan, X: number, S: number) {
  const aus: { z0: number; z1: number; oben: number; unten: number }[] = [], mitte = X + H.vorn - H.podest.tief / 2;
  for (let i = 0; i < 14; i++) { const z1 = H.tuer.z - .65 - i * H.podest.auftritt, z0 = z1 - H.podest.auftritt, oben = S + H.podest.oben - (i + 1) * H.podest.stufe, g = hoeheAufFlaeche(feld, mitte, z0); if (oben < g + .06) break; aus.push({ z0, z1, oben, unten: g - .3 }); }
  return aus;
}

/** Trittfläche: Podest eben, darunter eine Schräge durch die Mitte jeder Stufe. Die Sohlen gleiten so ohne Ruck, höchstens eine halbe Stufe neben dem Beton. */
function trittflaeche(feld: HoehenFeld, H: Huettenplan, X: number, S: number): THREE.BufferGeometry {
  const stufen = treppe(feld, H, X, S), x0 = X + H.vorn - H.podest.tief, x1 = X + H.vorn, y = S + H.podest.oben, sued = H.tuer.z + .65, nord = H.tuer.z - .65, letzte = stufen.at(-1), ort: number[] = [];
  const feldchen = (z0: number, y0: number, z1: number, y1: number) => ort.push(x0, y0, z0, x0, y1, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x1, y0, z0);
  feldchen(nord, y, sued, y); if (letzte) feldchen(letzte.z0, letzte.oben - H.podest.stufe / 2, nord, y - H.podest.stufe / 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.computeBoundingBox(); return g;
}

/** `beton` und `stahl` hängt das Bild an die Netze des Wehrs: Fundament, Treppe, Tür und Gitter brauchen keinen eigenen Aufruf. */
export function baueWehrhuette(feld: HoehenFeld): Wehrhuette | undefined {
  const becken = feld.staubecken, W = becken?.plan.wehr, H = W?.ziel?.huette; if (!becken || !W || !H) return;
  const S = becken.spiegel, X = becken.plan.damm.linie[0]![0], sued = Math.min(...W.felder) - W.weite / 2 - W.pfeiler, nord = H.nord, w = H.wand, zuf = mulberry(178_640);
  const grund = (ab: number, z: number) => hoeheAufFlaeche(feld, X + ab, z), putz = new Zielnetz(X, 2.2), beton = new Zielnetz(X, 2.4), stahl = new Zielnetz(X, 1.6), teile = new Farbnetz(X, 1), glas = new Zielnetz(X, 1);
  const boden = S + H.boden, traufe = S + H.traufe, first = S + H.first, mitte = (H.vorn + H.hinten) / 2, neigung = (first - traufe) / (mitte - H.vorn), fuss = S - .12, dach = new Dachnetz(X, 1); dach.steil = Math.sin(Math.atan(neigung));
  let tief = Infinity; for (const ab of [H.vorn, 0, H.hinten]) for (const z of [nord, (nord + sued) / 2, sued]) tief = Math.min(tief, grund(ab, z));
  /** Fläche mit gewünschter Seite; `innen` 1 heisst dunkler Innenanstrich. */
  const flaeche = (n: Zielnetz, a: P, b: P, c: P, d: P, seite: P, innen = 0) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], k = (u[1]! * v[2]! - u[2]! * v[1]!) * seite[0] + (u[2]! * v[0]! - u[0]! * v[2]!) * seite[1] + (u[0]! * v[1]! - u[1]! * v[0]!) * seite[2];
    if (k > 0) n.viereck(a, b, c, d); else n.viereck(a, d, c, b);
    while (n.bruch.length < n.ort.length / 3) n.bruch.push(innen);
  };

  // Längswände mit Öffnungen, Leibungen in Wandstärke.
  const wand = (aussen: number, s: 1 | -1, offen: readonly Oeffnung[], unten: number) => {
    const innen = aussen - s * w, streifen: [number, number, number, number][] = []; let z = nord;
    for (const o of [...offen].sort((a, b) => a.z - b.z)) { const l = o.z - o.breit / 2, r = o.z + o.breit / 2, u = S + o.unten, h = u + o.hoch; streifen.push([z, l, unten, traufe], [l, r, unten, u], [l, r, h, traufe]); z = r;
      for (const [p, q, seite] of [[[l, u], [l, h], [0, 0, 1]], [[r, u], [r, h], [0, 0, -1]], [[l, h], [r, h], [0, -1, 0]], [[l, u], [r, u], [0, 1, 0]]] as const) flaeche(putz, [aussen, p[1], p[0]], [aussen, q[1], q[0]], [innen, q[1], q[0]], [innen, p[1], p[0]], seite); }
    streifen.push([z, sued, unten, traufe]);
    for (const [a,b,y0,y1] of streifen) {
      if (b-a<.01 || y1-y0<.01) continue;
      if (s>0 && y0===unten) {
        // Der Putz steht am Sockel zwei Zentimeter vor dem Ziegel.
        // Die Schale bricht unter dem Fenster bis zur nassen Ecke aus.
        const rand = (z:number)=>grund(aussen+.1,z)+.72+.55*Math.max(0,1-Math.abs(z-sued)/1.4);
        const l = rand(a), r = rand(b), x = aussen-.02;
        flaeche(putz,[x,y0,a],[x,y0,b],[x,r,b],[x,l,a],[1,0,0],-1);
        flaeche(putz,[x,l,a],[x,r,b],[aussen,r,b],[aussen,l,a],[0,-1,0]);
        flaeche(putz,[aussen,l,a],[aussen,r,b],[aussen,y1,b],[aussen,y1,a],[1,0,0]);
      } else flaeche(putz,[aussen,y0,a],[aussen,y0,b],[aussen,y1,b],[aussen,y1,a],[s,0,0]);
      if (y1>boden) {
        const v=Math.max(y0,boden);
        flaeche(putz,[innen,v,a],[innen,v,b],[innen,y1,b],[innen,y1,a],[-s,0,0],1);
      }
    }
  };
  wand(H.vorn, -1, [H.fenster, H.tuer], fuss); wand(H.hinten, 1, [H.hinterfenster], tief - .3);
  for (const [z, s] of [[nord, -1], [sued, 1]] as const) {
    const unten = tief - .3, i = z - s * w; flaeche(putz, [H.vorn, unten, z], [H.hinten, unten, z], [H.hinten, traufe, z], [H.vorn, traufe, z], [0, 0, s]); flaeche(putz, [H.vorn, traufe, z], [H.hinten, traufe, z], [mitte, first, z], [mitte, first, z], [0, 0, s]);
    flaeche(putz, [H.vorn, boden, i], [H.hinten, boden, i], [H.hinten, traufe, i], [H.vorn, traufe, i], [0, 0, -s], 1);
  }
  flaeche(putz, [H.vorn, boden, nord], [H.hinten, boden, nord], [H.hinten, boden, sued], [H.vorn, boden, sued], [0, 1, 0], 1); flaeche(putz, [H.vorn, traufe, nord], [H.hinten, traufe, nord], [H.hinten, traufe, sued], [H.vorn, traufe, sued], [0, -1, 0], 1);

  // Betonfundament zum See, Podest und Treppe: bei Flut unter Wasser.
  const block = (a0: number, a1: number, z0: number, z1: number, y0: number, y1: number) => { const r = recht(a0, a1, z0, z1); beton.prisma(r, y0, y1, r); };
  block(H.vorn - .05, mitte, nord, sued - .01, tief - .4, fuss); block(H.vorn - H.podest.tief, H.vorn, H.tuer.z - .65, H.tuer.z + .65, grund(H.vorn - .5, H.tuer.z) - .3, S + H.podest.oben);
  for (const s of treppe(feld, H, X, S)) block(H.vorn - H.podest.tief + .05, H.vorn, s.z0, s.z1, s.unten, s.oben);

  // Rohrgeländer: Handlauf und Knieholm vom Podest bis zum Fuss der Treppe, Pfosten höchstens 1,2 m auseinander.
  { const st = treppe(feld, H, X, S), P0 = H.podest, a = H.vorn - P0.tief + .1, y = S + P0.oben, zs = H.tuer.z + .6, zk = H.tuer.z - .6, fuss: P[] = [[H.vorn - .03, y, zs], [a, y, zs], [a, y, zk]], schritt = Math.max(1, Math.floor(1.2 / P0.auftritt));
    for (let i = schritt - 1; i < st.length; i += schritt) fuss.push([a, st[i]!.oben, (st[i]!.z0 + st[i]!.z1) / 2]); if (st.length % schritt) { const e = st.at(-1)!; fuss.push([a, e.oben, (e.z0 + e.z1) / 2]); }
    for (const [t, dick] of [[1, .022], [.5, .015]] as const) stahl.rohr(fuss.map(([x, v, z]) => [x, v + P0.gelaender * t, z] as P), dick, 5); for (const [x, v, z] of fuss.slice(1)) stahl.rohr([[x, v - .05, z], [x, v + P0.gelaender, z]], .02, 5); }

  // Dach: zwei durchhängende Ziegelflächen mit Überstand, Firstreihe, Trauf- und Ortbretter.
  const ueber = .3, zn = nord - .22, zs = sued - .02, spalten = 9, reihen = 5, senk = (t: number, q: number) => .075 * Math.sin(Math.PI * t) + .03 * Math.sin(q * 2.1 + t * 5);
  for (const s of [-1, 1] as const) {
    const aussen = s < 0 ? H.vorn - ueber : H.hinten + ueber, am = (i: number, j: number): P => { const t = j / spalten, r = i / reihen, ab = aussen + (mitte - aussen) * r, rand = i ? 0 : .04 * (zuf() - .5); return [ab - s * rand, first + .07 - neigung * Math.abs(mitte - ab) - senk(t, i) + rand * .5, zn + (zs - zn) * t]; };
    const r = Array.from({ length: reihen + 1 }, (_, i) => Array.from({ length: spalten + 1 }, (_, j) => am(i, j)));
    dach.gitter(s < 0 ? r.map(z => [...z].reverse()) : r);
    const y = first - neigung * Math.abs(mitte - aussen); teile.setze('#3b3128').stab([aussen + s * -.03, y - .015, zn], [aussen + s * -.03, y - .015, zs], .17, .03);
    for (const z of [zn + .02]) teile.stab([aussen, y - .04, z], [mitte, first - .03, z], .16, .03);
    for (let j = 0; j < 7; j++) { const z = nord + .3 + (sued - nord - .6) * j / 6; teile.stab([aussen - s * .06, y - .03, z], [aussen - s * (ueber + .02), y - .03 + neigung * ueber, z], .1, .07); }
  }
  dach.rohr(Array.from({ length: 7 }, (_, j): P => [mitte, first + .075 - senk(j / 6, reihen), zn + (zs - zn) * j / 6]), .1, 6);
  // Gemauerter Abzug am First, wie im Bild ein kurzer Stumpf.
  teile.setze('#4a3a30').kasten(mitte + .22, mitte + .56, first - .35, first + .55, nord + 1.7, nord + 2.04); teile.setze('#2b2723').kasten(mitte + .19, mitte + .59, first + .55, first + .62, nord + 1.67, nord + 2.07);
  // Dachrinnen und das abgebrochene Fallrohr an der Rückseite.
  const rinne = (ab: number) => first - neigung * Math.abs(mitte - ab) + .02, rh = H.hinten + ueber + .05, rv = H.vorn - ueber - .05; for (const ab of [rh, rv]) stahl.rohr([[ab, rinne(ab), zn], [ab, rinne(ab) - .03, zs]], .055, 5);
  const zr = sued - .55, yr = rinne(rh) - .05; stahl.rohr([[rh, yr, zr], [rh - .02, yr - .16, zr], [H.hinten + .09, yr - .42, zr], [H.hinten + .09, yr - 1.35, zr], [H.hinten + .15, yr - 1.52, zr - .02], [H.hinten + .32, yr - 1.6, zr - .05]], .05, 6);

  // Fenster: Holzrahmen mit Sprossen vorn, Gitterstäbe hinten; vor der Scheibe bleibt die Leibung.
  const rahmen = (o: Oeffnung, ab: number, sp: number, re: number, f: string) => {
    const l = o.z - o.breit / 2, r = o.z + o.breit / 2, u = S + o.unten, h = u + o.hoch, d = .06; teile.setze(f);
    for (const [y0, y1, a, b] of [[u, u + d, l, r], [h - d, h, l, r], [u + d, h - d, l, l + d], [u + d, h - d, r - d, r]] as const) {
      // Die Stirnflächen des hinteren Rahmens stecken in der Leibung.
      if (ab<0) teile.kasten(ab-.035,ab+.035,y0,y1,a,b);
      else if (b-a>d+.001) teile.stab([ab,(y0+y1)/2,a],[ab,(y0+y1)/2,b],d,.07,true);
      else teile.stab([ab,y0,(a+b)/2],[ab,y1,(a+b)/2],.07,d,true);
    }
    for (let i = 1; i < sp; i++) { const z = l + (r - l) * i / sp; teile.stab([ab, u + d, z], [ab, h - d, z], .035, i * 2 === sp ? .055 : .026, true); }
    for (let i = 1; i < re; i++) { const y = u + (h - u) * i / re; teile.stab([ab, y, l + d], [ab, y, r - d], .026, .035, true); }
    flaeche(glas, [ab, u, l], [ab, u, r], [ab, h, r], [ab, h, l], [ab < 0 ? -1 : 1, 0, 0]);
  };
  rahmen(H.fenster, H.vorn + .14, 3, 4, '#5b5f58'); rahmen(H.hinterfenster, H.hinten - .16, 2, 3, '#4d4a42');
  { const o = H.fenster; beton.prisma(recht(H.vorn - .07, H.vorn + .1, o.z - o.breit / 2 - .06, o.z + o.breit / 2 + .06), S + o.unten - .07, S + o.unten + .005, undefined, true); }
  { const o = H.hinterfenster, l = o.z - o.breit / 2, u = S + o.unten, h = u + o.hoch, ab = H.hinten - .05; for (let i = 1; i < 6; i++) { const z = l + o.breit * i / 6; stahl.stab([ab, u, z], [ab, h, z], .022, .022, true); } for (const t of [.3, .7]) stahl.stab([ab + .012, u + o.hoch * t, l], [ab + .012, u + o.hoch * t, l + o.breit], .035, .012, true);
    beton.prisma(recht(H.hinten - .1, H.hinten + .07, l - .06, l + o.breit + .06), u - .07, u + .005, undefined, true); }

  // Stahltür: Blatt in der Leibung, umgekantete Ränder, zwei Bänder, Drückergarnitur.
  { const o = H.tuer, l = o.z - o.breit / 2, r = o.z + o.breit / 2, u = S + o.unten, h = u + o.hoch, ab = H.vorn + .09; const kasten = (a0: number, a1: number, y0: number, y1: number, z0: number, z1: number) => { const q = recht(a0, a1, z0, z1); stahl.prisma(q, y0, y1, q, true); };
    kasten(ab, ab + .05, u + .01, h - .03, l + .04, r - .04); for (const [y0, y1, a, b] of [[u, h, l, l + .045], [u, h, r - .045, r], [h - .045, h, l, r]] as const) kasten(ab - .035, ab + .06, y0, y1, a, b);
    for (const y of [u + .1, u + 1, h - .2]) kasten(ab - .012, ab, y, y + .07, l + .07, r - .07); for (const y of [u + .3, h - .45]) stahl.rohr([[ab - .02, y, l + .05], [ab - .02, y + .13, l + .05]], .018, 5);
    kasten(ab - .02, ab, u + .95, u + 1.13, r - .14, r - .09); stahl.rohr([[ab - .01, u + 1.07, r - .115], [ab - .06, u + 1.07, r - .115], [ab - .06, u + 1.06, r - .23]], .01, 5);
    beton.prisma(recht(H.vorn - .04, H.vorn + w, l, r), u - .09, u + .01, undefined, true); }

  // Pegellatte neben der Tür: weisse Latte, schwarze Teilung alle zehn Zentimeter, jede fünfte breit.
  { const z = (H.fenster.z + H.fenster.breit / 2 + H.tuer.z - H.tuer.breit / 2) / 2, ab = H.vorn - .045, y0 = S - 1.4, y1 = S + 1.25; teile.setze('#918d7f').kasten(ab, H.vorn - .005, S + .15, y1, z - .06, z + .06); teile.setze('#5b5843').kasten(ab, H.vorn - .005, y0, S + .15, z - .06, z + .06); teile.setze('#1d1c1a');
    for (let k = Math.ceil(y0 * 10); k < y1 * 10 - 1; k++) { const y = k / 10, b = k % 5 ? .05 : .09; if (k % 2 || !(k % 5)) flaeche(teile, [ab - .003, y, z - .055], [ab - .003, y, z - .055 + b], [ab - .003, y + (k % 5 ? .05 : .03), z - .055 + b], [ab - .003, y + (k % 5 ? .05 : .03), z - .055], [-1, 0, 0]); } }

  // Schilder: Blechtafel mit umgebogenem Rand, Klemmbrett mit Bleistift an der Schnur.
  const schild = (m: Schildmass, dick: number, f: string) => { teile.setze(f).kasten(H.vorn - dick, H.vorn, S + m.y - m.hoch / 2 - .012, S + m.y + m.hoch / 2 + .012, m.z - m.breit / 2 - .012, m.z + m.breit / 2 + .012); };
  schild(H.tafel, .02, '#5a4b3c'); schild(H.zaehlung, .024, '#54422f');
  { const m = H.zaehlung, y = S + m.y + m.hoch / 2 - .03, z = m.z - m.breit / 2 - .03, ab = H.vorn - .035, l = m.hoch * .8; teile.setze('#8a7f68').rohr([[ab, y, z], [ab - .012, y - l * .55, z - .006], [ab - .006, y - l, z + .004]], .0035, 3);
    teile.setze('#9a7a2c').rohr([[ab - .006, y - l + .004, z + .004], [ab - .01, y - l - .135, z + .012]], .0055, 6); teile.setze('#2a2622').rohr([[ab - .01, y - l - .135, z + .012], [ab - .011, y - l - .158, z + .0135]], .0025, 3); }

  // Nachgerüstet 2026: Schaltschrank aus Stahlblech, darauf der Industriebildschirm am Halter, Kabelkanal zur Decke. Die Leuchtdioden sitzen in der Schranktür.
  { const m = H.anzeige, z0 = m.z - m.breit / 2, z1 = m.z + m.breit / 2, y0 = S + m.y - m.hoch / 2, y1 = S + m.y + m.hoch / 2, oben = y0 - .07, vorn = m.ab + .03;
    teile.setze('#7f847f').kasten(vorn, m.ab + .43, boden + .1, oben, z0 - .02, z1 + .02); teile.setze('#3a3d3b').kasten(vorn + .03, m.ab + .41, boden, boden + .1, z0, z1); teile.setze('#6d726e').kasten(vorn - .012, vorn, boden + .13, oben - .03, z0 + .01, m.z - .004); teile.kasten(vorn - .012, vorn, boden + .13, oben - .03, m.z + .004, z1 - .01);
    teile.setze('#222524').kasten(vorn - .03, vorn - .012, oben - .42, oben - .30, m.z + .03, m.z + .05); teile.setze('#1b1e1e').kasten(m.ab + .006, m.ab + .055, y0 - .018, y1 + .018, z0 - .018, z1 + .018); teile.kasten(m.ab + .055, m.ab + .1, oben, S + m.y + .08, m.z - .05, m.z + .05); teile.kasten(m.ab + .03, m.ab + .2, oben, oben + .012, m.z - .14, m.z + .14);
    // Kabelkanal aus Blech: vom Schrank zur Rückwand, dort hinauf zur Decke, ein Deckel fehlt und die Leitungen hängen heraus.
    const r = H.hinten - w; teile.setze('#8b908a').kasten(m.ab + .43, r, boden + .12, boden + .2, z1 - .12, z1); teile.kasten(r - .06, r, boden + .12, traufe - .04, z1 - .12, z1);
    teile.setze('#17191a'); for (const [dz, tief] of [[-.2, .1], [.16, .16]] as const) teile.rohr([[m.ab + .07, S + m.y - .06, m.z + dz * .3], [m.ab + .14, oben + .03 - tief * .1, m.z + dz * .8], [m.ab + .28, oben + .005, m.z + dz]], .007, 4); teile.rohr([[r - .07, traufe - .3, z1 - .05], [r - .2, traufe - .62, z1 - .02], [r - .08, traufe - .9, z1 - .06]], .009, 4); }
  const g = (ab: number, m: Schildmass, bogen: readonly [number, number, number, number]) => ({ ab, m, S, bogen });
  return {
    tuer: [X + H.vorn + .09, H.tuer.z, H.tuer.breit / 2 + .01, S + H.tuer.unten], beton: beton.fertig(), stahl: stahl.fertig(), putz: putz.fertig(), dach: dach.fertig(), teile: teile.fertig(), glas: glas.fertig(), boden, koerper: huettenkoerper(feld), tritt: trittflaeche(feld, H, X, S),
    sued, mitte: X + .6, fuss: (grund(H.hinten + .1, nord) + grund(H.hinten + .1, (nord + sued) / 2) + grund(H.hinten + .1, sued)) / 3,
    schilder: schildnetz(X, [g(H.vorn - .023, H.tafel, BOGEN.tafel), g(H.vorn - .027, H.zaehlung, BOGEN.zaehlung), g(H.vorn + .086, H.welle, BOGEN.welle)]),
    anzeige: schildnetz(X, [g(H.anzeige.ab + .004, H.anzeige, BILDFELD), g(H.anzeige.ab + .016, { z: H.anzeige.z - H.anzeige.breit * .25, y: H.anzeige.y - H.anzeige.hoch / 2 - .16, breit: .24, hoch: .02 }, DIODENFELD)]),
  };
}
