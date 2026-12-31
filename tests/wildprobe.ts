import { ladeSpielwelt } from '../tools/spielwelt.js';

/** Der D893-Aufbau mit den Grundvorkommen vor Heilung und dem Wildbachbett. */
export async function wildbasis(id:string,schalter:string) {
  const spiel=await ladeSpielwelt(id,schalter+(id==='aschefeld'?'&aschefeld=1':''));
  const {welt,region,bewohnt}=spiel;
  const {ankunft}=await import('../src/spiel/region.js');
  const {mitMoorgehoelz,torfrelief}=await import('../src/world/torfstadel.js');
  const {STREUNENDE,ORTE}=await import('../src/data/inhalte.js');
  const {baueTerrain}=await import('../src/world/terrain.js');
  const {WASSER_UEBER_GRUND}=await import('../src/world/baender.js');
  const {hoeheAufFlaeche,spiegelAufFlaeche,aufsatzboden}=await import('../src/world/lod.js');
  const {mitWildbach}=await import('../src/world/wildbach.js');
  const {baueStrassenwuchsfeld}=await import('../src/world/strassenwuchs.js');
  const {hofbauLagen}=await import('../src/world/hofbau.js');
  const {lageDerKlause}=await import('../src/world/biberklause.js');
  const {verteileKreaturen}=await import('../src/world/vorkommen.js');
  const {berichtigeHeimatplaetze}=await import('../src/world/heimatplatz.js');
  const {propsWieSzene}=await import('../src/world/szenenprops.js');
  const {wildstand,wildstart}=await import('../src/world/wildstand.js');
  const {TORFSTADEL_AN,HOFBAU_AN,WILDBACH_AN,WEGBRACHE_AN,WOHNWEGQUERSCHNITT_AN}=await import('../src/world/echt.js');
  const {baueQuerschnittGrasmaske,querschnittFreihaltung}=await import('../src/world/strassenquerschnitt.js');
  const {fahrbahnbreite}=await import('../src/world/osm.js');
  const {abflussGrasmaske}=await import('../src/world/hausabfluss.js');
  const terrain=baueTerrain(welt);
  const moor=TORFSTADEL_AN && id==='fahlmoos';
  if(moor && spiel.feld.feldwegrelief) spiel.feld.feinrelief=torfrelief(spiel.feld.feldwegrelief);
  const feld=mitWildbach(WILDBACH_AN,id,welt,spiel.feld,hoeheAufFlaeche,spiegelAufFlaeche,WASSER_UEBER_GRUND);
  const strassen=WEGBRACHE_AN?baueStrassenwuchsfeld(welt,region.strassenkulisse,bewohnt):undefined;
  const hoefe=HOFBAU_AN?hofbauLagen(id,welt,aufsatzboden(feld)):[];
  const klause=id==='oental'?lageDerKlause(welt.bbox,feld):undefined;
  const masken=(region.strassenkulisse??[]).flatMap(s=>s.wege.flatMap(({osmWeg,querschnitt})=>{
    const weg=welt.wege.find(w=>w.quelle?.osmId===osmWeg);
    return weg && querschnitt?[querschnittFreihaltung(weg.punkte.map(spiel.nachWelt),querschnitt,fahrbahnbreite(weg))]:[];
  }));
  if(id==='oental') masken.push(abflussGrasmaske());
  const maske=WOHNWEGQUERSCHNITT_AN?baueQuerschnittGrasmaske(masken):undefined;
  let bestand=propsWieSzene(welt,terrain,feld,maske?.enthaelt,welt.gebaeude.map(g=>g.lod2),hoefe,strassen)
    .filter(p=>!klause?.freihalten(p.position[0],p.position[2]));
  if(moor) bestand=mitMoorgehoelz(bestand,(x,z)=>hoeheAufFlaeche(feld,x,z));
  const tiere=verteileKreaturen(welt,STREUNENDE.filter(k=>region.kreaturen.includes(k.id)),terrain.rasterZuWelt,
    (x,z)=>hoeheAufFlaeche(feld,x,z),feld.breiteMeter,feld.tiefeMeter);
  // D180, Versatz der drei Wegelager in main.tsx.
  const lager=id==='oental'?([['steinbruch-wart',55,40],['hof-tremmel',-60,35],['almhuette',45,-50]] as const)
    .map(([ort,dx,dz])=>{const [x,z]=spiel.nachWelt(ORTE.get(ort)!.ort); return {x:x+dx,z:z+dz};}):[];
  const heim=berichtigeHeimatplaetze(tiere,welt,feld);
  const eingabe=[region,welt,feld,bestand,heim,strassen,
    (x:number,z:number)=>!!klause?.freihalten(x,z)||!!maske?.enthaelt(x,z),lager] as const;
  const gesamt=()=>wildstand(...eingabe);
  const start=(karte:import('../src/data/schema.js').Wildboden)=>wildstart(...eingabe,karte);
  maske?.textur.dispose();
  const anreise=id==='oental'?undefined:ankunft(region,region.nachbarn[0].region,feld.breiteMeter,feld.tiefeMeter);
  return {spiel,feld,gesamt,start,anreise,heim};
}

export async function wildprobe(id='oental') {
  const {gesamt,...basis}=await wildbasis(id,'wildwuchs=1');
  const wild=gesamt();
  return {...basis,wild,freiraum:wild.frei,ziele:wild.ziele,staemme:[...wild.alt,...wild.staemme]};
}
