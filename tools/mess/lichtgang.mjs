/**
 * G-147. Ab Repo-Wurzel mit lokaler Produktionsvorschau, pro Lauf frischer Kontext.
 * node tools/mess/lichtgang.mjs --ort Felsmulde --folge 0110 --port 4173
 * node tools/mess/lichtgang.mjs --ort Stauwehr --folge 11 --versatz 1000 --spur
 * --fixtures erzeugt und prüft nur den aktuellen Spielstand im Speicher.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { playwright } from './pw.mjs';
import { beobachteGang } from './gangwache.mjs';
import { gangzeiten } from './gangzeiten.mjs';
import { markiereGang, beginneLichtspur, beendeLichtspur } from './ganglicht.mjs';

export function lichtplan(args) {
  const { values: v } = parseArgs({args, options:{
    ort:{type:'string'}, folge:{type:'string', default:'0110'}, port:{type:'string', default:'4173'},
    versatz:{type:'string', default:'0'}, spur:{type:'boolean'}, fixtures:{type:'boolean'},
  }});
  assert.ok(['Felsmulde','Stauwehr'].includes(v.ort), 'Ort Felsmulde oder Stauwehr angeben');
  assert.match(v.folge, /^[01]{1,8}$/);
  assert.ok(/^\d+$/.test(v.port) && +v.port > 0 && +v.port <= 65535, 'Lokalen Port prüfen');
  assert.ok(/^\d+$/.test(v.versatz) && +v.versatz < 2000, 'Vorlaufversatz in ms von 0 bis 1999');
  return { ort:v.ort, folge:v.folge, port:+v.port, versatz:+v.versatz, spur:!!v.spur, fixtures:!!v.fixtures };
}

export async function gangstand(ort) {
  assert.ok(['Felsmulde','Stauwehr'].includes(ort));
  const quelle = pfad => tsImport(pathToFileURL(resolve(pfad)).href, import.meta.url);
  const [{LEERER_STAND, ergaenzeStand}, {AKTUELLE_VERSION, verpacke, oeffne, schluessel}, {STANDARD_HELD}] =
    await Promise.all(['src/spiel/spielstand.ts','src/spiel/speicherformat.ts','src/spieler/held.ts'].map(quelle));
  const start = ort === 'Felsmulde' ? [-814,597.2] : [1045,885];
  const huelle = verpacke({...LEERER_STAND, held:STANDARD_HELD, region:'oental', position:start,
    fragmente:['stauwehr']}, new Date(0));
  const offen = oeffne(huelle, ergaenzeStand);
  assert.ok(AKTUELLE_VERSION >= 5);
  assert.equal(huelle.version, AKTUELLE_VERSION);
  assert.equal(huelle.spiel.version, AKTUELLE_VERSION);
  assert.equal(offen.art, 'ok');
  assert.deepEqual(offen.huelle.spiel.position, start);
  assert.equal(offen.huelle.spiel.region, 'oental');
  assert.ok(offen.huelle.spiel.held);
  assert.deepEqual(offen.huelle.spiel.fragmente, ['stauwehr']);
  return { ort, start, huelle, schluessel:[schluessel(1,'aktuell'), schluessel(1,'rast')] };
}

export function gangspeicher(origin, stand) {
  return { cookies:[], origins:[{origin, localStorage:[], indexedDB:[{name:'brachland', version:1,
    stores:[{name:'spielstand', autoIncrement:false, indexes:[],
      records:stand.schluessel.map(key => ({ key, value:stand.huelle }))}]}]}] };
}

async function pruefeFassungen(seite, stand) {
  const daten = await seite.evaluate(async schluessel => {
    const lies = anfrage => new Promise((ok, fehler) => {
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error);
    });
    const db = await lies(indexedDB.open('brachland'));
    try {
      const fach = db.transaction('spielstand','readonly').objectStore('spielstand');
      return await Promise.all(schluessel.map(async key => {
        const h = await lies(fach.get(key));
        return [h?.version, h?.spiel?.version, h?.spiel?.region, h?.spiel?.fragmente?.includes('stauwehr')];
      }));
    } finally { db.close(); }
  }, stand.schluessel);
  for (const f of daten) assert.deepEqual(f,[stand.huelle.version,stand.huelle.version,'oental',true]);
}

async function frei(seite) {
  const dialog = seite.getByRole('dialog').first();
  if (await dialog.isVisible()) throw Error('Dialog vor Messung: '+(await dialog.innerText()).slice(0,120));
  if (await seite.evaluate(()=>document.hidden)) throw Error('Seite vor Messung verdeckt');
}

function netz(seite, fels) {
  return seite.evaluate(([x,z]) => {
    const g = window.__szene.children.find(o=>o.isGroup && Math.hypot(o.position.x-x,o.position.z-z)<0.2);
    if (!g) return null;
    const materialien = new Set();
    let netze=0, indices=0;
    g.traverse(o=>{
      if (!o.isMesh) return;
      netze++;
      materialien.add(o.material.id);
      indices += o.geometry.index?.count ?? o.geometry.attributes.position.count;
    });
    return {id:g.id,kinder:g.children.map(o=>o.id),netze,materialien:materialien.size,indices};
  }, fels ? [-800,600] : [1110,871]);
}

async function foto(seite, ordner, titel, name) {
  await seite.evaluate(text=>{
    const el=document.createElement('div');
    el.id='mess-schild';
    el.style.cssText='position:fixed;right:13px;bottom:10px;z-index:9999;color:#fff;background:#121715ef;font:600 14px system-ui;padding:6px 10px';
    el.textContent=text;
    document.body.appendChild(el);
  }, titel+' · '+name);
  try { await seite.screenshot({path:ordner+'/'+name+'.png'}); }
  finally { await seite.evaluate(()=>document.getElementById('mess-schild')?.remove()); }
}

export async function messeLichtgang(seite, ursprung, stand, filter, plan, ordner) {
  const { ort, start } = stand, fels = ort === 'Felsmulde';
  const dauer = fels ? 22000 : 90000;
  assert.equal(ort,plan.ort);
  assert.ok(filter==='0' || filter==='1');
  await seite.addInitScript(markiereGang);
  const antwort = await seite.goto(ursprung+'/?wasserfilter='+filter,{waitUntil:'domcontentloaded'});
  assert.ok(antwort?.ok(), 'Spielnavigation fehlgeschlagen');
  await seite.getByRole('button',{name:'Menü',exact:true}).waitFor();
  await seite.locator('canvas').first().waitFor();
  await seite.keyboard.press('F3');
  await seite.getByText(/Ladezeit/).first().waitFor();
  await seite.keyboard.press('F3');
  await frei(seite);
  const umgebung = await seite.evaluate(() => ({
    einstieg:[...document.scripts].filter(s=>s.type==='module' && s.src).map(s=>new URL(s.src).pathname),
    fenster:[innerWidth,innerHeight,devicePixelRatio], browser:navigator.userAgent,
  }));
  assert.ok(umgebung.einstieg.length, 'Einstiegsmodul fehlt');
  assert.deepEqual(umgebung.fenster,[1280,720,1]);
  await seite.mouse.move(680,300);
  await seite.mouse.down();
  try { await seite.mouse.move(fels?1244:993,300,{steps:32}); }
  finally { await seite.mouse.up(); }
  await seite.waitForTimeout(3000+plan.versatz);
  await frei(seite);
  await pruefeFassungen(seite,stand);
  const vorher = await netz(seite,fels);
  assert.ok(vorher?.netze>0, 'Bauwerk am Start fehlt');
  const titel = ort+' · Filter '+filter+' · '+plan.versatz+' ms';
  await foto(seite,ordner,titel,'Start');
  if (plan.spur) await seite.evaluate(beginneLichtspur);
  let spur, messung;
  try { spur=await seite.evaluate(beobachteGang,{start,dauer,fels}); }
  finally { if (plan.spur) messung=await seite.evaluate(beendeLichtspur); }
  const daten = {ort,FILTER:filter,SPUR:plan.spur?'1':'0',versatz:plan.versatz,
    version:stand.huelle.version,umgebung,vorher,...spur,...messung};
  const {pruefung,zeiten,...bericht} = gangzeiten(daten);
  if (!pruefung.gueltig) {
    await writeFile(ordner+'/abbruch.json',JSON.stringify({...daten,pruefung}),{flag:'wx'});
    throw Error('Ungültiger Lauf: '+pruefung.fehler.join(', '));
  }
  const nachher=await netz(seite,fels);
  assert.ok(nachher?.netze>0, 'Bauwerk am Ende fehlt');
  await foto(seite,ordner,titel,'Ende');
  await pruefeFassungen(seite,stand);
  return {...daten,nachher,zeiten,pruefung,meter:pruefung.meter,bericht};
}

/** Auch als einmaliger Aufruf aus spielabnahme.mjs mit deren Browser und Server. */
export async function lichtreihe(browser, ursprung, plan, stand) {
  const basis = resolve('.cache/mess');
  await mkdir(basis,{recursive:true});
  const reihe = await mkdtemp(basis+'/lichtgang-'+plan.ort+'-');
  console.log('Ausgabe',reihe);
  const ergebnisse = [];
  let referenz;
  for (const [i,filter] of [...plan.folge].entries()) {
    const ordner = reihe+'/'+(i+1)+'-Filter-'+filter;
    await mkdir(ordner);
    const kontext = await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,
      storageState:gangspeicher(ursprung,stand)});
    try {
      kontext.setDefaultTimeout(30000);
      const seite = await kontext.newPage();
      const fehler = [];
      seite.on('pageerror', e=>fehler.push(e.message));
      seite.on('request', anfrage=>{
        const url=new URL(anfrage.url());
        if (['http:','https:'].includes(url.protocol) && url.origin!==ursprung) fehler.push('Fremdanfrage '+url.origin);
      });
      const daten = await messeLichtgang(seite,ursprung,stand,filter,plan,ordner);
      assert.deepEqual(fehler,[]);
      referenz ??= daten.umgebung;
      assert.deepEqual(daten.umgebung,referenz,'Build, Browser oder Fenster während A/B gewechselt');
      await writeFile(ordner+'/spur.json',JSON.stringify(daten),{flag:'wx'});
      const {zeiten,pruefung}=daten;
      ergebnisse.push({nr:i+1,filter,zeiten,pruefung,ersterTaktMs:daten.bericht.ersterTaktMs});
      console.log(i+1,filter,zeiten.fps.toFixed(2),zeiten.p95Ms.toFixed(1),zeiten.maxMs.toFixed(1),
        zeiten.ueber25ms,zeiten.ueber50ms,zeiten.ueberBudgetMitAbstand,pruefung.meter.toFixed(2));
    } finally { await kontext.close(); }
  }
  await writeFile(reihe+'/reihe.json',JSON.stringify({plan,version:stand.huelle.version,umgebung:referenz,ergebnisse},null,2),{flag:'wx'});
}

async function main(args) {
  const plan=lichtplan(args);
  const stand=await gangstand(plan.ort);
  console.log('Spielstand',stand.huelle.version,stand.ort,stand.start,stand.schluessel);
  if (plan.fixtures) return;
  const ursprung='http://127.0.0.1:'+plan.port;
  const {chromium}=await playwright();
  const browser=await chromium.launch({args:['--disable-background-networking','--proxy-server='+ursprung,
    '--proxy-bypass-list=<-loopback>;'+new URL(ursprung).host,'--use-angle=metal','--enable-gpu-rasterization','--ignore-gpu-blocklist']});
  try { await lichtreihe(browser,ursprung,plan,stand); }
  finally { await browser.close(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  await main(process.argv.slice(2));
