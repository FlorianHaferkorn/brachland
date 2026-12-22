/** D569. Für breite Naturbäche wird längs der OSM-Achse ein gemeinsames
 * Höhenprofil vorbereitet. Der Höhenraster liefert die Talform, keine
 * vermessenen Pegel. Die Wehrpegel sind ausschließlich Sache des Wehrbetts. */
import type { Weltdaten } from './osm.js';
import type { HoehenFeld } from './lod.js';
import { MASSSTAB, WEG_TEILUNG } from './terrain.js';
import { BAUWERKE } from './bauwerke.js';

interface Punkt {
  x: number;
  z: number;
  s: number;
  y: number;
  nx: number;
  nz: number;
  halb: number;
  mitte: number;
  drift: number;
  bogen: number;
  anteil: number;
}
export interface Bachstueck {
  a: Punkt;
  b: Punkt;
  dx: number;
  dz: number;
  laenge: number;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function weich(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
// D570. Der alte Korridor von 3,45 m schnitt weiter ausgreifende
// Prallufer ab. Alle Abfragen nutzen dieselbe Reichweite, auch das Feinraster.
const REICHWEITE = 5;

/** Kubische Linie mit begrenzten Ableitungen. Am Scheitel wechselt die
 * Richtung stetig, ohne über die äußere Uferstütze hinauszuschwingen. */
export function bachmitte(st: Bachstueck, t: number) {
  const { a, b, laenge } = st;
  return mix(a.mitte, b.mitte, t*t*(3-2*t)) +
    laenge * t * (1-t) * ((1-t)*a.drift-t*b.drift);
}

const zelle = (x: number, z: number) => Math.floor(x / 8) * 65536 + Math.floor(z / 8);
const id = (x: number, z: number) => Math.round(x * 100) * 1e6 + Math.round(z * 100);

export function baueBachbett(
  welt: Weltdaten,
  feld: HoehenFeld,
  grund: (x: number, z: number) => number,
  spiegel: (x: number, z: number) => number,
) {
  const [s, w, n, o] = welt.bbox;
  const ort = ([lat, lon]: readonly number[]) => [
    ((lon - w) / (o - w) - 0.5) * feld.breiteMeter,
    ((n - lat) / (n - s) - 0.5) * feld.tiefeMeter,
  ];
  const teile = new Map<number, Bachstueck>();
  const eimer = new Map<number, Bachstueck[]>();
  // Flächen und schmale Gräben samt Puffer vom Umbau ausnehmen.
  const frei = new Set<number>();
  function sperre(x: number, z: number) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) frei.add(zelle(x + i * 8, z + j * 8));
  }
  for (const t of feld.teiche) {
    const xs = t.punkte.map((p) => p[0]),
      zs = t.punkte.map((p) => p[1]);
    const rechts = Math.max(...xs) + 8,
      unten = Math.max(...zs) + 8;
    for (let x = Math.min(...xs); x <= rechts; x += 8) for (let z = Math.min(...zs); z <= unten; z += 8) sperre(x, z);
  }
  // Keine Uferverformung unter Hausfundamenten und Hofterrassen.
  for (const haus of welt.gebaeude) {
    for (const ecke of haus.punkte) {
      const [x, z] = ort(ecke);
      sperre(x, z);
    }
  }
  const reihen: Punkt[][] = [];
  for (const l of welt.linien) {
    const p = l.punkte.map(ort);
    const halb = l.breite / (2 * MASSSTAB.stauchung);
    const bach = l.art === 'stream' && halb >= 1.5 && halb <= 2;
    const reihe: Punkt[] = [];
    let station = 0;
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        dx = p[i][0] - x,
        dz = p[i][1] - z;
      const d = Math.hypot(dx, dz),
        anzahl = Math.ceil(d / WEG_TEILUNG);
      for (let j = 0; j < anzahl; j++) {
        const a = x + (dx * j) / anzahl,
          b = z + (dz * j) / anzahl;
        if (!bach) {
          sperre(a, b);
          continue;
        }
        reihe.push({
          x: a,
          z: b,
          s: station + (d * j) / anzahl,
          y: 0,
          nx: -dz / d,
          nz: dx / d,
          halb,
          mitte: 0,
          drift: 0,
          bogen: 0,
          anteil: 0,
        });
      }
      station += d;
    }
    if (reihe.length > 0) {
      const [x, z] = p[p.length - 1];
      reihe.push({ ...reihe[reihe.length - 1], x, z, s: station });
      reihen.push(reihe);
    }
  }
  // Auch am Fuß und Kopf des Falls bleibt ein Streifen unverändert.
  const folgen = reihen.map((r) => {
    const hoehen = r.map((p) => grund(p.x, p.z));
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1],
        b = r[i];
      if (hoehen[i - 1] - hoehen[i] >= 0.22 * Math.max(1, b.s - a.s)) {
        sperre(a.x, a.z);
        sperre(b.x, b.z);
      }
    }
    return { r, hoehen };
  });
  let meter = 0;
  for (const { r, hoehen } of folgen) {
    const geeignet = r.map((p, i) => {
      if (!i || i === r.length - 1 || frei.has(zelle(p.x, p.z))) return false;
      if (Math.abs(p.x) > feld.breiteMeter / 2 - 8 || Math.abs(p.z) > feld.tiefeMeter / 2 - 8) return false;
      if (
        BAUWERKE.some(
          (b) => Math.hypot(b.ursprung.x - p.x, b.ursprung.z - p.z) < Math.max(160, b.frei?.props ?? 0) + 12,
        )
      )
        return false;
      const vor = r[i - 1],
        nach = r[i + 1];
      if (
        Math.abs(hoehen[i] - hoehen[i - 1]) > 0.19 * (p.s - vor.s) ||
        Math.abs(hoehen[i] - hoehen[i + 1]) > 0.19 * (nach.s - p.s)
      )
        return false;
      // Mittelrichtung beider Stücke als gemeinsame Gehrung für die Wasserfläche.
      const skalar = vor.nx * p.nx + vor.nz * p.nz;
      if (skalar < 0.84) return false;
      const links = spiegel(p.x + p.nx * p.halb, p.z + p.nz * p.halb),
        rechts = spiegel(p.x - p.nx * p.halb, p.z - p.nz * p.halb);
      if (Math.abs(links - rechts) > 0.96) return false;
      p.y = Math.min(links, rechts) + 0.035;
      return true;
    });
    for (let i = r.length - 2; i > 0; i--) {
      const p = r[i],
        vor = r[i - 1];
      if (!geeignet[i]) continue;
      const f = 1 / (1 + vor.nx * p.nx + vor.nz * p.nz);
      const kurve = vor.nx * p.nz - vor.nz * p.nx;
      p.nx = (p.nx + vor.nx) * f;
      p.nz = (p.nz + vor.nz) * f;
      // Die OSM-Linie bleibt im Wasser. Der Niedrigwasserlauf nutzt
      // die Breite der Aue in versetzten Bögen. Am Innenufer engt eine
      // Kiesbank die Furt ein, gegenüber weitet sich der Kolk.
      const phase = r[0].x * 0.163 + r[0].z * 0.231;
      const windung = p.s * 0.224 + phase + 0.84 * Math.sin(0.134*p.s-phase);
      p.bogen = Math.tanh(1.46*Math.sin(windung) + 0.56*Math.sin(0.367*p.s+phase) - 2.7*kurve);
      const bank = Math.abs(p.bogen) * (0.32 + 0.23 * Math.sin(0.52*p.s-phase));
      const breite = p.halb * (0.9 + 0.18*Math.sin(p.s*0.41+phase) + 0.09*Math.sin(windung*0.56));
      const aussen = Math.min(3.43, breite + 1.53 * Math.abs(p.bogen));
      const innen = Math.max(0.53, breite - 1.21 * Math.abs(p.bogen) - bank);
      p.halb = (aussen + innen) / 2;
      p.mitte = Math.sign(p.bogen) * (aussen - innen) / 2;
    }
    for (let i = 1; i < r.length - 1; i++) {
      if (!geeignet[i]) continue;
      const start = i;
      while (geeignet[i + 1]) i++;
      const ende = i;
      if (r[ende].s - r[start].s < 16) continue;
      // Tiefpass und Rückstau. Kleine Gegensteigungen aus dem Mikrorelief
      // werden zu ruhigen Spiegeln, große Höhensprünge bleiben im Altmodell.
      const pegel: number[] = [];
      for (let k = ende; k >= start; k--) {
        const y = k === ende || k === start ? r[k].y : (r[k - 1].y + 2 * r[k].y + r[k + 1].y) * 0.25;
        pegel[k] = Math.max(y, pegel[k + 1] ?? y);
      }
      for (let k = start + 1; k < ende; k++) {
        const p = r[k];
        p.anteil =
          weich(Math.min(p.s - r[start].s, r[ende].s - p.s) / 6) *
          (1 - weich((Math.abs(pegel[k] - p.y) - 0.24) / 0.28));
        p.y = pegel[k];
      }
      for (let k = start + 1; k < ende; k++) {
        const p = r[k], a = r[k-1], b = r[k+1];
        const vor = (p.mitte - a.mitte)/(p.s - a.s);
        const nach = (b.mitte - p.mitte)/(b.s - p.s);
        if (vor*nach > 0) p.drift = 2*vor*nach/(vor+nach);
      }
      for (let k = start; k < ende; k++) {
        const a = r[k],
          b = r[k + 1];
        if (!(a.anteil || b.anteil)) continue;
        const t = { a, b, dx: b.x - a.x, dz: b.z - a.z, laenge: b.s - a.s };
        meter += t.laenge;
        teile.set(id((a.x + b.x) / 2, (a.z + b.z) / 2), t);
        for (let x = Math.floor((Math.min(a.x, b.x) - REICHWEITE) / 8); x <= Math.floor((Math.max(a.x, b.x) + REICHWEITE) / 8); x++)
          for (let z = Math.floor((Math.min(a.z, b.z) - REICHWEITE) / 8); z <= Math.floor((Math.max(a.z, b.z) + REICHWEITE) / 8); z++) {
            const key = x * 65536 + z,
              liste = eimer.get(key);
            if (liste) liste.push(t);
            else eimer.set(key, [t]);
          }
      }
    }
  }
  function profil(x: number, z: number) {
    const liste = eimer.get(zelle(x, z));
    if (!liste) return;
    let st: Bachstueck | undefined, t = 0, u = REICHWEITE;
    for (const l of liste) {
      // Rückprojektion desselben gegehrten Querschnitts wie beim Wasser.
      // Kürzester Abstand zur Achse allein versetzt an einem Knick die
      // Station und kann die Wasserfläche am Außenbogen abschneiden.
      const ax=x-l.a.x, az=z-l.a.z;
      const quer=(az*l.dx-ax*l.dz)/l.laenge;
      if (Math.abs(quer)>=Math.abs(u)) continue;
      const vor=quer*(l.a.nx*l.dx+l.a.nz*l.dz);
      const nach=quer*(l.b.nx*l.dx+l.b.nz*l.dz);
      const breite=l.laenge*l.laenge+nach-vor;
      if (breite<=0) continue;
      const ort=(ax*l.dx+az*l.dz-vor)/breite;
      if (ort < -1e-8 || ort > 1+1e-8) continue;
      st=l;
      t=Math.max(0,Math.min(1,ort));
      u=quer;
    }
    if (!st) return;
    const { a, b } = st,
      anteil = mix(a.anteil, b.anteil, t);
    if (!anteil) return;
    const bogen = mix(a.bogen, b.bogen, t),
      mitte = bachmitte(st,t);
    const quer = u - mitte, s = mix(a.s,b.s,t);
    const prall = Math.max(0, bogen * Math.sign(quer));
    const gleit = Math.max(0, -bogen * Math.sign(quer));
    // Versetzte Ausbrüche an der Außenkante, schräg auslaufender Kies
    // innen. Kurze Wellen ändern die Uferkante, nicht die Lage des Talwegs.
    const scholle = Math.sin(1.46*s+u) * Math.cos(0.83*s-u*0.39);
    const kerbe = 0.11*Math.sin(1.5*x+0.8*z) + 0.13*scholle + 0.065*Math.sin(z*2.7-x);
    const halb = mix(a.halb,b.halb,t);
    const rand = Math.abs(quer) - halb - kerbe;
    const rinne = 0.32 * halb * bogen;
    const q = (quer-rinne) / Math.max(0.4,halb+kerbe-Math.sign(quer-rinne)*rinne);
    const pegel = mix(a.y, b.y, t);
    // Flache Kiesrücken zwischen den Kolken. Das Ufer läuft nach dem
    // Abbruch in eine niedrige Terrasse aus, ohne Damm entlang der Achse.
    const tiefe = 0.50 + 0.48*bogen*bogen + 0.14*Math.sin(0.61*s+u*0.3);
    const abbruch = 0.18 + prall*(0.25+0.08*scholle)-0.07*gleit;
    const boden = pegel + (rand < 0
      ? -tiefe * Math.max(0,1-q*q)
      : abbruch * Math.min(1,rand/(0.54-0.21*prall+0.41*gleit))) +
      0.036 * Math.sin(2.5*x-1.6*z) * Math.cos(1.7*z+x);
    const gewicht = anteil * (1-weich((Math.abs(u)-3.83)/(REICHWEITE-3.83))) *
      (1-weich((rand-0.64)/(1.46+0.44*gleit)));
    return { gewicht, boden, pegel, rand };
  }
  function umfasst(x: number, z: number, r: number) {
    if (r > 1.5) {
      for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++)
        for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++)
          if (eimer.has(i * 65536 + j)) return true;
      return false;
    }
    const liste = eimer.get(zelle(x, z));
    if (!liste) return false;
    const grenze = (REICHWEITE + r) ** 2;
    for (const l of liste) {
      const dx = x - l.a.x,
        dz = z - l.a.z;
      const t = Math.max(0, Math.min(1, (dx * l.dx + dz * l.dz) / (l.laenge * l.laenge)));
      if ((dx - t * l.dx) ** 2 + (dz - t * l.dz) ** 2 < grenze) return true;
    }
    return false;
  }
  const grundfeld: HoehenFeld = { ...feld };
  return { profil, umfasst, meter, teile, grundfeld, stueck: (x: number, z: number) => teile.get(id(x, z)) };
}

/** Eine Kiesbank im Innenbogen und die flach auslaufende Vegetation haben
 * dieselbe Bezugslinie. Der Abstand zur Wasserlinie wird am Profil überprüft. */
export function uferlage(b:Bachstueck,t:number,seite:number,abstand:number) {
  const {a}=b;
  const n = seite * (mix(a.halb,b.b.halb,t)+abstand)+bachmitte(b,t);
  return {x:a.x+t*b.dx+n*mix(a.nx,b.b.nx,t),z:a.z+t*b.dz+n*mix(a.nz,b.b.nz,t)};
}
