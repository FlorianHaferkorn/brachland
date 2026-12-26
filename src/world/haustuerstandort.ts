type Punkt = readonly [number, number];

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
