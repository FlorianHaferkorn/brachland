/** Modellierte Grasrücken und feuchte Senken unterhalb der Auflösung der Höhendaten.
 * Die Höhen sitzen auf den vorhandenen Geländeecken. Karte, Kamera und Laufzeit ändern sie nicht. */
import { fahrbahnbreite, type Biom, type Weltdaten } from './osm.js';
import { istLoserFeldweg } from './feldwegrelief.js';
import type { Terrasse } from './bauwerke.js';
import type { Wasserfeld } from './wasserfeld.js';

type Punkt = readonly [number, number];
const klemm = (t: number) => Math.max(0, Math.min(1, t));
const weich = (t: number) => { const u = klemm(t); return u*u*(3-2*u); };

export function baueWiesenrelief(
  welt: Weltdaten, breite: number, tiefe: number, schritt: number,
  wasser: Pick<Wasserfeld, 'teiche' | 'nasseAn'>, terrassen: readonly Terrasse[],
  rauschen: (x: number, z: number) => number,
): (x: number, z: number) => number {
  const spalten = Math.ceil(breite / schritt) + 1, zeilen = Math.ceil(tiefe / schritt) + 1;
  const [sued, west, nord, ost] = welt.bbox;
  const ort = ([lat,lon]: Punkt): Punkt => [((lon-west)/(ost-west)-.5)*breite, ((nord-lat)/(nord-sued)-.5)*tiefe];
  // Schutz und Höhe werden nur für benötigte 64×64-Ecken-Felder angelegt.
  const kachelspalten = Math.ceil(spalten / 64);
  const sperren = new Map<number, Uint8Array>(), hoehen = new Map<number, Int16Array>();
  const schluessel = (i: number, j: number) => (j >> 6) * kachelspalten + (i >> 6);
  const adresse = (i: number, j: number) => ((j & 63) << 6) + (i & 63);

  function schuetze(x0: number, z0: number, x1: number, z1: number, abstand: (x: number, z: number) => number, erdweg = false) {
    // Eine Randzelle kann über die Sohle reichen. Alle Ecken im Stützbereich
    // bleiben exakt auf der alten Höhe. Die anschließenden drei Meter laufen aus.
    // Beim unbefestigten Feldweg folgt selbst die verdichtete Mitte noch einem
    // Teil der breiten Geländeform. Die feineren Radspuren liegen darauf.
    const fuss = erdweg ? 0 : Math.SQRT2 * schritt, saum = erdweg ? 2 : 3;
    const schutz = erdweg ? .76 : 1, rand = fuss + saum;
    const i1 = Math.min(spalten-1, Math.ceil((x1+rand+breite/2)/schritt));
    const j1 = Math.min(zeilen-1, Math.ceil((z1+rand+tiefe/2)/schritt));
    for (let j=Math.max(0,Math.floor((z0-rand+tiefe/2)/schritt)); j<=j1; j++)
      for (let i=Math.max(0,Math.floor((x0-rand+breite/2)/schritt)); i<=i1; i++) {
        const d = abstand(i*schritt-breite/2, j*schritt-tiefe/2);
        if (d>=rand) continue;
        const key = schluessel(i,j);
        let tafel = sperren.get(key);
        if (!tafel) { tafel = new Uint8Array(4096); sperren.set(key,tafel); }
        const k = adresse(i,j);
        tafel[k] = Math.max(tafel[k], Math.round(255*schutz*(1-weich((d-fuss)/saum))));
      }
  }
  function schuetzeBand(punkte: readonly Punkt[], halb: number, erdweg = false) {
    for (let n=1; n<punkte.length; n++) {
      const [x,z] = punkte[n-1], [xx,zz] = punkte[n], dx=xx-x, dz=zz-z, l2=dx*dx+dz*dz;
      if (!l2) continue;
      schuetze(Math.min(x,xx)-halb,Math.min(z,zz)-halb,Math.max(x,xx)+halb,Math.max(z,zz)+halb,(px,pz) => {
        const u=px-x, v=pz-z, t=klemm((u*dx+v*dz)/l2);
        return Math.hypot(u-t*dx,v-t*dz)-halb;
      }, erdweg);
    }
  }
  for (const weg of welt.wege) schuetzeBand(weg.punkte.map(ort), fahrbahnbreite(weg)/2, istLoserFeldweg(weg));
  for (const bach of welt.linien) schuetzeBand(bach.punkte.map(ort), bach.breite/2);
  for (const see of wasser.teiche) {
    if (see.punkte.length >= 3) schuetzeBand([...see.punkte, see.punkte[0]], 0);
  }
  for (const haus of welt.gebaeude) {
    if (!haus.punkte.length) continue;
    const punkte=haus.punkte.map(ort), xs=punkte.map(p=>p[0]), zs=punkte.map(p=>p[1]);
    const x0=Math.min(...xs), x1=Math.max(...xs), z0=Math.min(...zs), z1=Math.max(...zs);
    schuetze(x0,z0,x1,z1,(x,z) => Math.hypot(Math.max(0,x0-x,x-x1),Math.max(0,z0-z,z-z1)));
  }
  for (const t of terrassen) schuetze(t.x-t.rAussen,t.z-t.rAussen,t.x+t.rAussen,t.z+t.rAussen,
    (x,z) => Math.hypot(x-t.x,z-t.z)-t.rAussen);

  // Trockene und feuchte Anteile gehen über die Grenzen der Landnutzungszellen ineinander über.
  // Einzelne Strauchinseln teilen den Boden der angrenzenden Wiese.
  const anteile: Partial<Record<Biom,number>> = { wiese:1, moor:1, gebuesch:.55, acker:.42 };
  const n = welt.aufloesung;
  function eckhoehe(i: number, j: number): number {
    const key=schluessel(i,j), k=adresse(i,j);
    let tafel=hoehen.get(key);
    if (!tafel) { tafel = new Int16Array(4096).fill(-32768); hoehen.set(key,tafel); }
    if (tafel[k] !== -32768) return tafel[k]*.001;
    const u=Math.min(n-1,i*schritt/breite*(n-1)), v=Math.min(n-1,j*schritt/tiefe*(n-1));
    const a=Math.floor(u), b=Math.floor(v), c=Math.min(n-1,a+1), d=Math.min(n-1,b+1);
    const fx=weich(u-a), fz=weich(v-b);
    const ul=welt.biome[b][a], ur=welt.biome[b][c], ll=welt.biome[d][a], lr=welt.biome[d][c];
    const deckung=((anteile[ul]??0)*(1-fx)+(anteile[ur]??0)*fx)*(1-fz)
      + ((anteile[ll]??0)*(1-fx)+(anteile[lr]??0)*fx)*fz;
    const frei=deckung*(1-(sperren.get(key)?.[k]??0)/255);
    let h=0;
    if (frei>0) {
      const x=i*schritt-breite/2, z=j*schritt-tiefe/2;
      const ufer=1-weich(wasser.nasseAn(x,z)*3);
      if (ufer>0) {
        const torf=(((ul==='moor'?1:0)*(1-fx)+(ur==='moor'?1:0)*fx)*(1-fz)
          + ((ll==='moor'?1:0)*(1-fx)+(lr==='moor'?1:0)*fx)*fz);
        const drift=rauschen(x*.048+6,z*.048-11)-.5;
        // Gebogene Geländezüge und dazwischen abschnittsweise tiefer eingesunkene Rinnen.
        const quer=.82*x+.57*z+7*drift, laengs=.82*z-.57*x;
        const boden=rauschen(quer*.115+4,laengs*.078-3);
        const kamm=rauschen(quer*.31-6,laengs*.17+5);
        const grasruecken=.78*(boden-.47)+.40*(kamm-.48);
        const bulte=.92*(boden-.53)+.53*(weich((kamm-.31)/.62)-.45);
        h=frei*ufer*((1-torf)*grasruecken+torf*bulte);
      }
    }
    tafel[k]=Math.round(1000*h);
    return tafel[k]*.001;
  }
  return (x,z) => {
    const u=(x+breite/2)/schritt, v=(z+tiefe/2)/schritt;
    if (u<0 || v<0 || u>=spalten-1 || v>=zeilen-1) return 0;
    const i=Math.floor(u), j=Math.floor(v), fx=u-i, fz=v-j;
    if (fx===0 && fz===0) return eckhoehe(i,j);
    if (fx+fz<=1) return (1-fx-fz)*eckhoehe(i,j)+fx*eckhoehe(i+1,j)+fz*eckhoehe(i,j+1);
    return (fx+fz-1)*eckhoehe(i+1,j+1)+(1-fx)*eckhoehe(i,j+1)+(1-fz)*eckhoehe(i+1,j);
  };
}
