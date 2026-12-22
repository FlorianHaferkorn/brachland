/** D567. node tools/mess/ortsabnahme.mjs <Ergebnisordner> > bericht.json
 * Prüft gepaarte Filmframes, Kameraspur, Lichtfeld und Echtzeitbudget.
 * Status 2 bedeutet, dass mindestens ein Ort die 60-Hz-Vorgabe verfehlt. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bachblicke, bachadresse } from './bachblicke.mjs';
import sharp from 'sharp';
import { laufzeiten } from './bildzeiten.mjs';

const wurzel = process.argv[2];
if (!wurzel) throw Error('Ergebnisordner fehlt');
const lese = (...pfad) => JSON.parse(readFileSync(join(wurzel,...pfad),'utf8'));
const bericht = {};
const zulauf = process.env.WEHRFAHRT === '3';
const weitere = zulauf || process.env.WEHRFAHRT === '2';
const wehr = weitere || process.env.WEHRFAHRT === '1';
const wiederholen = wehr && existsSync(join(wurzel,'wiederholung-vorher'));
const {felder} = JSON.parse(readFileSync('public/ortlicht/register.json','utf8'));
const kapitel = wehr ? ['stauwehr','sued','kies','insel','wehrbogen'] : felder.map(f=>f.id);
if (zulauf) kapitel.push('zulauf');
if (weitere) kapitel.push(...Object.keys(bachblicke));
function pruefeLicht(anfragen, id) {
  const {version} = felder.find(f=>f.id===id);
  assert(anfragen.some(([url,status])=>{
    const u = new URL(url);
    return status===200 && u.pathname==='/ortlicht/'+id+'.bin' && u.searchParams.get('v')===version;
  }),id+' – Lichtfeld oder Version falsch');
}
function messung(id, stand, aufloesung) {
  const daten = lese(stand,id+'.json');
  assert.deepEqual({width:daten.width,height:daten.height},aufloesung);
  if (stand.includes('gang-')) assert(daten.meter>1);
  if (bachblicke[id]) assert.equal(new URL(daten.url).search,bachadresse(id));
  else if (stand.endsWith('nachher')) pruefeLicht(daten.anfragen,id);
  const werte = laufzeiten(daten.bilder);
  assert.deepEqual(werte,daten.werte);
  assert(werte.bilder>0);
  if (stand.endsWith('nachher') && werte.ueberBudgetMitAbstand) process.exitCode = 2;
  if (!zulauf && !wiederholen) return werte;
  // Gleiche Laufzeit an unterschiedlichen Ufern ergibt wegen des Watens
  // nicht zwangsläufig die gleiche Wegstrecke.
  const mittel = i => Math.round(daten.bilder.reduce((s,b)=>s+b[i],0)/daten.bilder.length);
  return {...werte,meter:daten.meter,aufrufe:mittel(1),dreiecke:mittel(2)};
}
for (const id of kapitel) {
  const film = stand => join('film',stand,id);
  const a = lese(film('vorher'),'bericht.json'), b = lese(film('nachher'),'bericht.json');
  assert.deepEqual(a.spur,b.spur);
  assert.deepEqual(a.aufloesung,b.aufloesung);
  assert.deepEqual([...a.fehler,...b.fehler],[]);
  if (bachblicke[id]) {
    for (const stand of [a,b]) assert.equal(new URL(stand.url).search,bachadresse(id));
  } else {
    assert(b.licht);
    pruefeLicht(b.anfragen,wehr?'stauwehr':id);
  }
  assert(a.spur.length>2);
  if (wehr) assert.equal(a.spur.length,75);
  // Großflächige Helligkeitssprünge zwischen benachbarten Filmframes.
  // Kleine flimmernde Kanten sind damit nicht ausgeschlossen.
  async function helligkeit(stand) {
    const werte = [];
    for (let i=0;i<a.spur.length;i++) {
      const bild = join(wurzel,film(stand),String(i).padStart(4,'0')+'.jpg');
      const p = await sharp(bild).resize(64,36,{fit:'fill'}).greyscale().raw().toBuffer();
      werte.push(p.reduce((s,n)=>s+n,0)/p.length);
    }
    const sprung = werte.slice(1).map((w,i)=>Math.abs(w-werte[i]));
    return {minimum:Math.min(...werte),maximum:Math.max(...werte),groessterSprung:Math.max(...sprung)};
  }
  bericht[id] = {bilder:a.spur.length,
    helligkeitVorher:await helligkeit('vorher'),helligkeitNachher:await helligkeit('nachher')};
  if (wiederholen && id==='stauwehr') {
    // D571. Über dem umgebauten Ufer liegen Baumkronen, Dach und Himmel.
    // Auf Originalpixeln messen, unabhängig von Videokompression und Skalierung.
    const feld = {left:0,top:0,width:1280,height:260};
    for (const stand of ['vorher','nachher']) {
      const reihe = [];
      for (let i=0;i<a.spur.length;i++) {
        const bild = join(wurzel,film(stand),String(i).padStart(4,'0')+'.jpg');
        const grau = await sharp(bild).extract(feld).greyscale().raw().toBuffer();
        let kante=0;
        for (let y=1;y<feld.height;y++) for (let x=1;x<feld.width;x++) {
          const k=y*feld.width+x;
          kante+=Math.abs(grau[k]-grau[k-1])+Math.abs(grau[k]-grau[k-feld.width]);
        }
        reihe.push(kante/(2*(feld.width-1)*(feld.height-1)));
      }
      bericht[id]['kontrast-'+stand]={feld,mittel:reihe.reduce((s,n)=>s+n,0)/reihe.length,minimum:Math.min(...reihe)};
    }
  }
  if (wehr && id==='sued') {
    // D572. Zweite Flutrinne rechts hinter dem Wall. Die Reflexion des
    // eigentlichen Bacharms weiter links bleibt außerhalb dieses Fensters.
    const feld = {left:848,top:339,width:125,height:82};
    for (const stand of ['vorher','nachher']) {
      const p99 = [];
      for (let i=0;i<a.spur.length;i++) {
        const bild = join(wurzel,film(stand),String(i).padStart(4,'0')+'.jpg');
        const grau = await sharp(bild).extract(feld).greyscale().raw().toBuffer();
        p99.push(grau.sort()[Math.floor(grau.length*.99)]);
      }
      bericht[id]['suedbank-'+stand] = {feld,p99Mittel:p99.reduce((s,n)=>s+n,0)/p99.length,
        p99Minimum:Math.min(...p99),p99Maximum:Math.max(...p99)};
    }
  }
  if (weitere && id==='sued') {
    // Der Lichtstreifen liegt während der Querfahrt in der unteren Bildmitte.
    // Ohne Himmel, nahe Halme und deren Spitzen messen. Zählt helle Pixel
    // im Bildausschnitt, ohne Rückschluss auf absolute Leuchtdichten.
    for (const stand of ['vorher','nachher']) {
      const histogramm = new Uint32Array(256);
      const feld = {left:225,top:439,width:380,height:228};
      for (let i=0;i<a.spur.length;i++) {
        const bild = join(wurzel,film(stand),String(i).padStart(4,'0')+'.jpg');
        const grau = await sharp(bild).extract(feld).greyscale().raw().toBuffer();
        for (const wert of grau) histogramm[wert]++;
      }
      const anzahl = feld.width*feld.height*a.spur.length;
      let rest = Math.ceil(anzahl*.01), p99 = 255;
      while(p99>0 && rest>histogramm[p99]) rest -= histogramm[p99--];
      bericht[id]['glanz-'+stand] = {feld,p99,anteilAb230:histogramm.slice(230).reduce((a,b)=>a+b)/anzahl};
    }
  }
  if (bachblicke[id] && existsSync(join(wurzel,'bach-vorher'))) {
    for (const stand of ['vorher','nachher']) bericht[id][stand] = messung(id,'bach-'+stand,a.aufloesung);
  }
  if (!wehr || id==='stauwehr') {
    for (const stand of ['vorher','nachher']) bericht[id][stand] = messung(id,stand,a.aufloesung);
  }
}
if (wehr) {
  for (const id of ['milbinger','stauwehr']) {
    bericht[id] ??= {};
    for (const stand of ['vorher','nachher','gang-vorher','gang-nachher']) {
      bericht[id][stand] ??= messung(id,stand,{width:1280,height:720});
    }
  }
}
if (wiederholen) {
  for (const stand of ['vorher','nachher','gang-vorher','gang-nachher']) {
    const name = 'wiederholung-'+stand;
    const id = 'stauwehr';
    const basis = lese(stand,id+'.json'), lauf = lese(name,id+'.json');
    assert.equal(new URL(lauf.url).search,new URL(basis.url).search);
    assert.equal(lauf.gpu,basis.gpu);
    assert.equal(lauf.gpu,lese('vorher',id+'.json').gpu);
    assert.equal(new URL(lauf.url).search,new URL(lese(stand.includes('gang-')?'gang-vorher':'vorher',id+'.json').url).search);
    bericht[id][name] = messung(id,name,{width:1280,height:720});
    bericht[id]['gesamt-'+stand] = laufzeiten(basis.bilder,lauf.bilder);
  }
}
console.log(JSON.stringify(bericht,null,2));
