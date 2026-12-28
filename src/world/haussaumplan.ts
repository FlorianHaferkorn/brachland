/** D1721. Standorte in Hausmetern, vom Licht an der freien Traufkante
 * und den feuchten Stellen am Sockel ausgehend. Keine Renderabhängigkeit. */
import type { Hausblatt } from '../data/schema.js';
import type { Hauslage } from './hauslage.js';
import { mulberry } from './wandschaden.js';

export function freierHaussaum(lagen: Hauslage[]) {
  // Das 1-m-Raster der Wiese darf weder auf den Haustritt noch durch den
  // Kies und die festen Einbauten wachsen. Die eigenen Horste stehen genauer.
  return (x: number, z: number) => {
    for (const l of lagen) {
      const { b } = l, { breiteM, abstandM } = b.spiel.saum;
      if (Math.abs(x-l.mx) + Math.abs(z-l.mz) > b.laenge + b.breite) continue;
      const [u,v] = l.lokal(x,z);
      if (u < -abstandM || u > b.laenge + abstandM || v < -b.breite/2) continue;
      const vor = Math.abs(u-b.tuer.x) <= b.tuer.breite ? b.laube.tiefe : breiteM;
      if (v <= b.breite/2 + abstandM + vor) return true;
    }
    return false;
  };
}

export function saumplan(l: Hauslage, art: 'gras'|'farn') {
  const { b, teile } = l, saum = b.spiel.saum, farn = art === 'farn';
  const wurf = mulberry(b.saat + (farn ? 0 : 1));
  const gruppen = farn ? [] : saumplan(l,'farn');
  const bank = teile.find(t=>t.art==='Bank');
  const orte: { u: number; v: number; mass: number; drehung: number; radius: number }[] = [];
  for (let i=0; i<saum[art]*48 && orte.length<saum[art]; i++) {
    // Farn_scan_a: halbe Diagonale aus den GLB-Grenzen (haus.py).
    // Das Gras steht in Trupps an feuchten Farnfüßen und an der Kieskante.
    const mass = farn ? .65+.24*wurf() : .21+.27*wurf();
    const radius = mass * (farn ? Math.hypot(.442,.491) : 1.55/2);
    let u = wurf()*b.laenge;
    if (farn && i<saum.farn && bank) {
      // Zuerst neben der Bank und beim Fass, danach die übrige freie Wand.
      u = i%2 ? bank.x0-radius-wurf()*saum.breiteM : radius+saum.abstandM+wurf()*saum.breiteM;
    } else if (gruppen.length && wurf()<.56) {
      u = gruppen[Math.floor(wurf()*gruppen.length)].u + (wurf()*2-1)*saum.breiteM;
    }
    const v = b.breite/2 + saum.abstandM + saum.breiteM*(farn ? wurf() : .5+.85*wurf());
    if (u<0 || u>b.laenge || v-b.breite/2 < radius + b.stein.tiefe || Math.abs(b.tuer.x-u) < b.tuer.breite+radius ||
        teile.some(t => u>t.x0-radius && u<t.x1+radius && v>t.z0-radius && v<t.z1+radius)) continue;
    if (orte.some(a => Math.hypot(u-a.u,v-a.v) < (radius+a.radius)*(farn ? .62 : .34))) continue;
    orte.push({ u, v, mass, radius, drehung:wurf()*Math.PI*2 });
  }
  return orte;
}

interface Knoten { u: number; y: number }
export interface Trieb { von: Knoten; bis: Knoten; radius: number }

/** Abgewickelte Wand wie teile.py:efeu. u < 0 liegt am Giebel. Junge
 * Seitentriebe laufen unter der Bank und im Lichtspalt über dem Sturz
 * nach rechts. Längen, Abstände und Streuung nach dem Zielbild gesetzt. */
export function ranken(b: Hausblatt): Trieb[] {
  const { blatt, trieb, wurzeln } = b.vorplatz.efeu, f = b.fenster;
  const wurf = mulberry(b.saat+2), holz: Trieb[] = [];
  const achse = Math.min(...b.raster), frei = achse-f.breite-3*blatt;
  const grenze = b.geschoss-b.laube.balken-1.6*blatt;
  const oben = f.bruestung+f.hoehe+2*blatt, unten = f.bruestung-2*blatt;
  if (frei <= 0 || oben >= grenze || unten <= 0) return holz;

  function wachse(von: Knoten, u: number, y: number, r: number) {
    const n = Math.ceil(Math.hypot(u-von.u,y-von.y)/(3*blatt));
    let a = von;
    const knoten = [a];
    for (let i=1;i<=n;i++) {
      const t = i/n, streu = i===n ? 0 : blatt;
      const bis = { u:von.u+(u-von.u)*t+(wurf()-.5)*streu, y:von.y+(y-von.y)*t+(wurf()-.5)*streu };
      holz.push({ von:a, bis, radius:r*(1-.66*t) });
      knoten.push(bis);
      a = bis;
    }
    return knoten;
  }
  for (const u of wurzeln) {
    const stamm = wachse({u,y:0},frei*.37,grenze,trieb);
    const ast = (t: number) => stamm[Math.round(t*(stamm.length-1))];
    wachse(ast(.08),achse*.74,unten,trieb*.62);
    wachse(ast(.2),frei*.94,oben*.68,trieb*.48);
    wachse(ast(.35),frei*.05,oben*.84,trieb*.55);
    // Ein eigener Eckknoten verhindert die Abkürzung durch das Mauerwerk.
    for (const t of [.5,.74]) {
      const ecke = wachse(ast(t),0,grenze*(t+.1),trieb*.52).at(-1)!;
      wachse(ecke,-f.breite*(t+.15),grenze*(t+.24),trieb*.42);
    }
    const kopf = wachse(ast(.65),frei*.81,oben,trieb*.51).at(-1)!;
    wachse(kopf,achse+f.breite*.65,grenze-.4*blatt,trieb*.38);
    wachse(ast(.95),achse*.55,grenze-.7*blatt,trieb*.33);
  }
  return holz;
}
