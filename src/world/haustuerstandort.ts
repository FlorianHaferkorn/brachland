import type { Weltdaten } from './osm.js';
type Punkt = readonly [number, number];

/** D1635. Eine Haustür an der Brandwand eines Reihenhauses hat keinen Antritt.
 * Erst die gewählte Wand prüfen, dann eine freie Außenwand suchen. In Metern:
 * 0,42 bis 1,02 vor der Tür, 0,30 Rand je Seite, wie bei der Hangprüfung.
 * Die 35 cm breite Schulterhälfte ist in der Kollisionsprobe bereits enthalten. */
export function freieTuerwand(ring: readonly Punkt[], bisher: number, breite: number, schwelle: number,
  hoehe: (x:number,z:number)=>number, ungeeignet: (x:number,z:number)=>boolean,
  versperrt: (x:number,z:number)=>boolean) {
  const pruefe = (k: number) => {
    const [x,z] = ring[k], [a,b] = ring[k+1], l = Math.hypot(a-x,b-z);
    if (l < breite + .60) return;
    const nx = (b-z)/l, nz = (x-a)/l;
    const cx = (x+a)/2, cz = (z+b)/2;
    if (k !== bisher && ungeeignet(cx,cz)) return;
    for (const v of [.42,.72,1.02]) {
      if (versperrt(cx+nx*v,cz+nz*v)) return;
    }
    if (k === bisher) return 0;
    let hoch = -Infinity, tief = Infinity;
    for (const u of [-breite/2,0,breite/2]) for (const v of [.12,.42,.72]) {
      const px = cx-nz*u+nx*v, pz = cz+nx*u+nz*v;
      if (ungeeignet(px,pz)) return;
      const y = hoehe(px,pz);
      hoch = Math.max(hoch,y);
      tief = Math.min(tief,y);
    }
    // Bergseitig keinen Durchgang in eine Böschung setzen.
    if (hoch > schwelle + .25) return;
    return Math.max(0,schwelle-tief,hoch-schwelle);
  };
  if (pruefe(bisher) !== undefined) return bisher;
  let beste = bisher, hub = Infinity;
  for (let k=0;k<ring.length-1;k++) {
    if (k === bisher) continue;
    const wert = pruefe(k);
    if (wert !== undefined && wert < hub) { beste = k; hub = wert; }
  }
  return beste;
}

/** Nur für generierte Zugänge. Die Schwellenhöhe und alle Wandkanten stammen
 * weiterhin aus dem Hausbau. Ein besserer Standort muss über die ganze
 * Türbreite und den Antritt an die bereits vorhandene Geländeform passen. */
export function bessererTuereingang(
  ring: readonly Punkt[], bisher: number, breite: number, schwelle: number,
  hoehe: (x: number,z: number)=>number, ungeeignet: (x: number,z: number)=>boolean, schwebe = Infinity,
  spielraum?: number,
) {
  const mitAntritt = spielraum !== undefined;
  function pruefe(wand: number) {
    const [x,z]=ring[wand], [bx,bz]=ring[wand+1];
    const l=Math.hypot(bx-x,bz-z);
    if(l<breite+.60) return;
    const tx=(bx-x)/l, tz=(bz-z)/l;
    const cx=(x+bx)/2, cz=(z+bz)/2;
    // Eine vorhandene Tür wird auch im Stall auf Verschüttung geprüft.
    // Ausweichen darf sie nur auf eine freie Wohnwand.
    const auswahl = wand !== bisher || !mitAntritt;
    if(auswahl && ungeeignet(cx,cz)) return;
    let tief=Infinity, hoch=-Infinity;
    for(const u of [-breite/2,0,breite/2]) for(const v of mitAntritt ? [.12,.42,.72] : [.12,.42]) {
      const px=cx+u*tx+v*tz,pz=cz+u*tz-v*tx;
      if(auswahl && ungeeignet(px,pz)) return;
      const y=hoehe(px,pz);
      tief=Math.min(tief,y); hoch=Math.max(hoch,y);
    }
    return {wand,l,tief,hoch};
  }
  const alt=pruefe(bisher);
  // D740: Auch ein Eingang, der mehr als zwei Stufen über dem Hof hängt, sucht eine passendere Wand.
  if(!alt || (alt.hoch-schwelle<=.25 && schwelle-alt.tief<=schwebe)) return bisher;
  let beste: ReturnType<typeof pruefe>, mitTreppe: ReturnType<typeof pruefe>, hub = Infinity;
  for(let k=0;k<ring.length-1;k++){
    if(k===bisher) continue;
    const neu=pruefe(k);
    if(neu && neu.hoch<=schwelle+.07 && neu.tief>=schwelle-.18
      && (!beste || neu.l>beste.l)) beste=neu;
    // Falls alle Wände am Hang liegen, den kleinsten Höhenunterschied wählen.
    // Eine erhöhte Schwelle braucht Platz bis zur Traufe.
    if(spielraum !== undefined && neu && neu.hoch <= schwelle + spielraum) {
      const versatz = Math.max(neu.hoch, schwelle) - Math.min(neu.tief, schwelle);
      if (versatz < hub && versatz < Math.max(alt.hoch, schwelle) - Math.min(alt.tief, schwelle)) {
        mitTreppe = neu;
        hub = versatz;
      }
    }
  }
  return beste?.wand ?? mitTreppe?.wand ?? bisher;
}

/** Die Bäume werden vor der ersten Hauskachel verteilt. An jeder möglichen
 * Türmitte einen Antritt frei lassen. Die Probe reicht von der Schwelle
 * bis zur letzten Schulterprobe, auch an langen schrägen Wänden. */
export function antrittsprobe(welt:Weltdaten, breite:number, tiefe:number, tuerbreite:number) {
  const [s,w,n,o]=welt.bbox;
  const raster=new Map<number,{x:number;z:number;nx:number;nz:number}[]>();
  const id=(x:number,z:number)=>Math.floor(x/8)*65536+Math.floor(z/8);
  for(const g of welt.gebaeude) for(const ring of g.lod2?.koerper?.map(k=>k.grundriss)??[g.punkte]) {
    const p=ring.map(([lat,lon])=>[((lon-w)/(o-w)-.5)*breite,((n-lat)/(n-s)-.5)*tiefe]);
    const umlauf=Math.sign(p.slice(1).reduce((a,[x,z],i)=>a+p[i][0]*z-p[i][1]*x,0));
    for(let i=1;i<p.length;i++) {
      const [x,z]=p[i-1],[u,v]=p[i], l=Math.hypot(u-x,v-z);
      if(l<tuerbreite+.6) continue;
      const ort={x:(x+u)/2,z:(z+v)/2,nx:umlauf*(v-z)/l,nz:umlauf*(x-u)/l};
      const k=id(ort.x,ort.z);
      const liste=raster.get(k);
      if(liste) liste.push(ort);
      else raster.set(k,[ort]);
    }
  }
  return (x:number,z:number,r:number)=>{
    const rand=r+1.02;
    for(let i=Math.floor((x-rand)/8);i<=Math.floor((x+rand)/8);i++)
      for(let j=Math.floor((z-rand)/8);j<=Math.floor((z+rand)/8);j++) {
        const liste=raster.get(i*65536+j);
        if(!liste) continue;
        for(const a of liste) {
          const u=x-a.x,v=z-a.z,t=Math.min(1.02,Math.max(0,u*a.nx+v*a.nz));
          if((u-t*a.nx)**2+(v-t*a.nz)**2<r*r) return true;
        }
      }
    return false;
  };
}
