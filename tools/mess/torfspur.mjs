/** MESS_TORFSPUR=1 bei --fall torfweg. Nachlesen ohne Browser mit
 * node tools/mess/torfspur.mjs .cache/mess/torfweg-…/roh.json */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { laufzeiten } from './bildzeiten.mjs';

// Als Init-Skript vor der Reise installieren. Keine neue Uhr ab W erfinden.
// Der Timer läuft schon vor W und kann das Schreiben auch auslassen.
export function beobachteTorfweg({ bank, laden, key }) {
  if (new URLSearchParams(location.search).get('region') !== 'fahlmoos') return;
  const spur = window.__torfspur = { timer:0, takte:[], auftraege:[] };
  const jetzt = () => performance.timeOrigin + performance.now();
  const aktiv = () => window.__hofwestroute?.startMs != null && !window.__hofwestroute.fertig;
  const intervall = window.setInterval;
  window.setInterval = function (fn, ms, ...args) {
    if (ms !== 60_000 || typeof fn !== 'function') return intervall.apply(this, arguments);
    const nr = ++spur.timer;
    return intervall.call(this, function (...werte) {
      if (!aktiv()) return fn.apply(this, werte);
      const ab = jetzt();
      try { return fn.apply(this, werte); }
      finally { spur.takte.push({ nr, ab, bis:jetzt() }); }
    }, ms, ...args);
  };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (wert, k) {
    if (!aktiv() || k !== key || this.name !== laden || this.transaction.db.name !== bank)
      return put.apply(this, arguments);
    const eintrag = { ab:jetzt(), bis:null, ende:null, status:'offen' };
    spur.auftraege.push(eintrag);
    let anfrage;
    try { anfrage = put.apply(this, arguments); }
    catch (e) { eintrag.status = 'Fehler'; throw e; }
    finally { eintrag.bis = jetzt(); }
    for (const art of ['complete','abort']) this.transaction.addEventListener(art, () => {
      eintrag.ende = jetzt();
      eintrag.status = art;
    }, { once:true });
    return anfrage;
  };
}

const rund = ms => +ms.toFixed(3);
const zahl = Number.isFinite;

export function torfbericht({ raster, lauf, spur }) {
  const { breite, tiefe, kante } = raster;
  const { bilder, startMs, endeMs, wegpunkte } = lauf;
  if (![breite,tiefe,kante].every(x => zahl(x) && x > 0) || !zahl(startMs) ||
      !lauf.fertig || bilder.length < 2 || endeMs !== bilder.at(-1)[0] ||
      bilder.some(b => b.length !== 3 || !b.every(zahl)) ||
      wegpunkte.some((w,i) => w.nr !== i+1 || !zahl(w.zeitMs) || w.zeitMs > endeMs ||
        (i && w.zeitMs < wegpunkte[i-1].zeitMs))) throw Error('Torfweg oder Raster unvollständig.');
  if (spur?.startMs !== startMs || !Number.isInteger(spur.timer) || spur.timer < 0 ||
      !Array.isArray(spur.takte) || !Array.isArray(spur.auftraege) ||
      spur.takte.some(t => !Number.isInteger(t.nr) || t.nr < 1 || t.nr > spur.timer) ||
      [...spur.takte,...spur.auftraege].some(e => !zahl(e.ab) || !zahl(e.bis) ||
        e.ab < startMs || e.bis < e.ab || (e.ende != null && (!zahl(e.ende) || e.ende < e.bis))))
    throw Error('Torfspur fehlt oder gehört zu einer anderen Fahrt.');
  const zeiten = laufzeiten(bilder);
  // Dieselben Zellkanten wie baueKachelraster. Die Kartenmitte ist keine Rasterecke.
  const zelle = ([,x,z]) => [Math.floor((x+breite/2)/kante), Math.floor((z+tiefe/2)/kante)];
  const rand = v => Math.abs(v - Math.round(v/kante)*kante);
  const wechsel = new Set();
  for (let i=1; i<bilder.length; i++) {
    const [a,b] = zelle(bilder[i-1]), [x,z] = zelle(bilder[i]);
    if (a !== x || b !== z) wechsel.add(i);
  }
  // Halb offene Zeitfenster. Asynchrone Transaktionsdauer ist keine CPU-Zeit.
  const treffer = (liste,a,b) => liste.flatMap((e,j) => e.ab < b && (e.ab >= a || e.bis > a) ? [j+1] : []);
  const gruppen = {}, spitzen = [];
  let wegpunkt = 0;
  for (let i=1; i<bilder.length; i++) {
    const [a,x0,z0] = bilder[i-1], [b,x,z] = bilder[i];
    while (wegpunkte[wegpunkt]?.zeitMs <= a) wegpunkt++;
    const grenze = wechsel.has(i);
    const abstand = grenze ? 0 : Math.min(rand(x0+breite/2),rand(z0+tiefe/2),rand(x+breite/2),rand(z+tiefe/2));
    const takte = treffer(spur.takte,a,b), puts = treffer(spur.auftraege,a,b);
    const abschluesse = spur.auftraege.flatMap((e,j) => e.ende != null && e.ende >= a && e.ende < b ? [j+1] : []);
    const takt = takte.length > 0, schreiben = puts.length > 0;
    const zaehle = (name, trifft) => {
      const g = gruppen[name] ??= { intervalle:0, ueber50ms:0 };
      if (trifft) { g.intervalle++; if (b-a > 50) g.ueber50ms++; }
    };
    zaehle('uebertritt',grenze);
    zaehle('bildVorUebertritt',wechsel.has(i+1));
    zaehle('bildNachUebertritt',wechsel.has(i-1));
    zaehle('bisEinMeter',abstand <= 1);
    zaehle('weiterWeg',abstand > 1);
    zaehle('minutentakt',takt);
    zaehle('put',schreiben);
    zaehle('taktUndPut',takt && schreiben);
    zaehle('abschluss',abschluesse.length > 0);
    zaehle('uebertrittUndTakt',grenze && takt);
    zaehle('ohneEreignis',!grenze && !takt && !schreiben && !abschluesse.length);
    if (b-a > 50) spitzen.push({ nr:i, abMs:rund(a-startMs), ms:rund(b-a), nachWegpunkt:wegpunkt,
      x:rund(x), z:rund(z), kachel:zelle(bilder[i]), uebertritt:grenze, randMeter:rund(abstand),
      takte, puts, abschluesse });
  }
  // Der Timer oder das spätere put kann unmittelbar neben der Spitze liegen.
  const umfeld = t => {
    const nr = bilder.findIndex(([zeit]) => zeit > t);
    if (nr <= 0) return null;
    const dauer = i => i > 0 && i < bilder.length ? rund(bilder[i][0]-bilder[i-1][0]) : null;
    return { nr, vorherMs:dauer(nr-1), ms:dauer(nr), nachherMs:dauer(nr+1) };
  };
  const zeile = (e,i) => ({ id:i+1, abMs:rund(e.ab-startMs), synchronMs:rund(e.bis-e.ab), umfeld:umfeld(e.ab) });
  return {
    hinweis:'Ab W, Ort am Intervallende. Gruppen überlappen. Rasterübertritt belegt keinen Neubau. Takt und put im selben Intervall belegen zeitliche Nähe, keine Ursache.',
    fehler:lauf.fehler, zeiten, gruppen, timerRegistriert:spur.timer,
    aktiveTaktgeber:new Set(spur.takte.map(t=>t.nr)).size,
    takte:spur.takte.map((t,i)=>({...zeile(t,i), geber:t.nr})),
    auftraege:spur.auftraege.map((e,i)=>({...zeile(e,i), status:e.status, endeMs:e.ende == null ? null : rund(e.ende-startMs)})),
    spitzen,
  };
}

export async function beginneTorfspur(seite, raster, speicher) {
  await seite.addInitScript(beobachteTorfweg, speicher);
  return async lauf => {
    const spur = await seite.evaluate(() => ({ ...window.__torfspur, startMs:window.__hofwestroute.startMs }));
    const roh = { raster, lauf, spur };
    mkdirSync('.cache/mess', {recursive:true});
    const ort = mkdtempSync('.cache/mess/torfweg-'+Date.now()+'-');
    writeFileSync(ort+'/roh.json',JSON.stringify(roh),{flag:'wx'});
    const bericht = torfbericht(roh);
    writeFileSync(ort+'/bericht.json',JSON.stringify(bericht,null,2),{flag:'wx'});
    console.log('Torfspur',ort,bericht.gruppen,'Aktive 60-s-Timer',bericht.aktiveTaktgeber);
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const roh = JSON.parse(readFileSync(process.argv[2],'utf8'));
  console.log(JSON.stringify(torfbericht(roh),null,2));
}
