/** D1721. Lokale Meter nach der GLB-Achsenumstellung. x entlang des Firsts,
 * z zur Eingangswand. Der Grundriss gibt Lage und Richtung vor, kein Strecken. */
import type { Hausblatt } from '../data/schema.js';

type Punkt = [number, number];
export interface Einbau {
  art: string;
  x0: number; x1: number; z0: number; z1: number; hoehe: number;
}
export interface Hauskoerper { ring: Punkt[]; oben?: number }

export function hauslage(b: Hausblatt, mitte: Punkt, achse: number, ort: Punkt, y: number, teile: readonly Einbau[], offen=false) {
  const [mx, mz] = mitte, l = b.laenge/2, w = b.breite/2;
  if ((ort[1]-mz)*Math.cos(achse) - (ort[0]-mx)*Math.sin(achse) < 0) achse += Math.PI;
  const c = Math.cos(achse), s = Math.sin(achse);
  const welt = (u: number, v: number): Punkt => [mx + c*(u-l) - s*v, mz + s*(u-l) + c*v];
  const lokal = (x: number, z: number): Punkt => [l + c*(x-mx) + s*(z-mz), c*(z-mz) - s*(x-mx)];
  const rechteck = (a: number, d: number, v: number, h: number) => [welt(a,v),welt(d,v),welt(d,h),welt(a,h)];
  const koerper: Hauskoerper[] = offen ? [] : [{ ring: rechteck(0,b.laenge,-w,w) }];
  for (const t of teile) koerper.push({ ring: rechteck(t.x0,t.x1,t.z0,t.z1), oben: y+t.hoehe });
  // Die Ortsaktion liegt am Tritt vor dem geschlossenen Türblatt, die Figur bleibt an ihrem Platz.
  const [tx,tz] = welt(b.tuer.x, w+b.tuer.tritt/2);
  const tuer: [number,number,number] = [tx,y+b.tuer.schwelle,tz];

  // Eben bis zu den äußersten Auflagern plus einer Zellendiagonale. So liegen
  // auch die drei Stützpunkte jedes berührten Geländedreiecks auf dem Planum.
  const links = Math.min(0,...teile.map(t=>t.x0)), rechts = Math.max(b.laenge,...teile.map(t=>t.x1));
  const hinten = Math.min(-w,...teile.map(t=>t.z0)), vorn = Math.max(w+b.tuer.tritt,...teile.map(t=>t.z1));
  function anschluss(x: number,z: number,schritt: number) {
    const rand = Math.SQRT2*schritt, auslauf = b.spiel.auslaufM;
    const dx = x-mx, dz = z-mz;
    if (Math.abs(dx)+Math.abs(dz) > 2*(rechts-links+vorn-hinten+rand+auslauf)) return 0;
    const u = l+c*dx+s*dz, v = c*dz-s*dx;
    const d = Math.hypot(Math.max(0,links-u,u-rechts), Math.max(0,hinten-v,v-vorn));
    const t = Math.max(0, Math.min(1,(d-rand)/auslauf));
    return 1-t*t*(3-2*t);
  }
  return { b, mx, mz, y, drehung: -achse, welt, lokal, tuer, koerper, teile, vorn, anschluss };
}
export type Hauslage = ReturnType<typeof hauslage>;

/** Komplementäre Pixelbereiche. Auch im Übergang gehört jedes Pixel genau einer Stufe. */
export function stufenanteil(meter: number, grenzen: Hausblatt['spiel']['stufenM']): number {
  const [a,b,c,d] = grenzen;
  const t = Math.max(0,Math.min(1,meter < c ? (meter-a)/(b-a) : (meter-c)/(d-c)));
  return (meter < c ? 0 : 1) + t*t*(3-2*t);
}

/** Beim Laden auch fehlende Teillieferungen und gemischte Generationen ablehnen. */
export function pruefeHausdaten(quelle: unknown, stufen: readonly Record<string,unknown>[]) {
  // JSON aus glTF und Vite kann unterschiedliche Schlüsselreihenfolgen haben.
  const norm = (v: unknown) => JSON.stringify(v, (_,o) =>
    o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a],[b])=>a.localeCompare(b))) : o);
  const blatt = norm(quelle);
  if (stufen.length !== 3 || stufen.some((s,i)=>s.stufe !== ['nah','mittel','fern'][i] || norm(s.blatt) !== blatt))
    throw Error('Hausblatt und Stufen passen nicht zusammen');
  return pruefeEinbau(stufen[0]);
}

export function pruefeEinbau({ hindernisse, tritt }: Record<string,unknown>) {
  if (!Array.isArray(hindernisse) || !hindernisse.length || hindernisse.some(t =>
    !t || typeof t.art !== 'string' || ![t.x0,t.x1,t.z0,t.z1,t.hoehe].every(Number.isFinite)
    || t.x0 >= t.x1 || t.z0 >= t.z1 || t.hoehe <= 0)
    || !Array.isArray(tritt) || !tritt.length || tritt.length%9 || !tritt.every(Number.isFinite))
    throw Error('Hindernisse oder Trittstein fehlen');
  return { teile: hindernisse as Einbau[], tritt: tritt as number[] };
}
