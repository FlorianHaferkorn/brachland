import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { beobachteTorfweg, torfbericht } from '../tools/mess/torfspur.mjs';
import { laufzeiten } from '../tools/mess/bildzeiten.mjs';

// Absichtlich versetztes Raster. Die erste innere X-Grenze liegt bei −36 m.
const raster = { breite:200, tiefe:220, kante:64 };
const startMs = 1_790_000_000_000;
const bilder = [[-3,-37,0],[47,-35.99,0],[113,-35.98,0],[130,-31,0],[200,-31,0],
  [253,-31,0],[269,-31,15],[333,-31,19]].map(([t,x,z])=>[startMs+t,x,z]);
const lauf = { startMs, bilder, fertig:true, fehler:null, endeMs:startMs+333, wegpunkte:[{nr:1,zeitMs:startMs+47}] };
const spur = { startMs, timer:1, takte:[{ nr:1, ab:startMs+47, bis:startMs+49 }],
  auftraege:[{ ab:startMs+50, bis:startMs+51, ende:startMs+220, status:'complete' }] };
const bericht = torfbericht(JSON.parse(JSON.stringify({raster,lauf,spur})));
assert.deepEqual(bericht.zeiten,laufzeiten(bilder));
assert.deepEqual(bericht.spitzen.map(s=>s.nr),[2,4,5,7]);
assert.deepEqual(bericht.gruppen.uebertritt,{intervalle:2,ueber50ms:1}); // genau 50 ms bleibt draußen
assert.equal(bericht.gruppen.bildNachUebertritt.ueber50ms,1);
assert.equal(bericht.gruppen.taktUndPut.ueber50ms,1);
assert.equal(bericht.gruppen.abschluss.ueber50ms,1);
assert.equal(bericht.gruppen.bisEinMeter.intervalle+bericht.gruppen.weiterWeg.intervalle,7);
assert.equal(bericht.spitzen[0].nachWegpunkt,1);
assert.equal(bericht.spitzen[0].randMeter,0.01);
assert.deepEqual(bericht.takte[0].umfeld,{nr:2,vorherMs:50,ms:66,nachherMs:17});
assert.deepEqual(bericht.spitzen[0].takte,[1]);
const ohnePut = torfbericht({raster,lauf,spur:{...spur,auftraege:[]}});
assert.equal(ohnePut.gruppen.minutentakt.ueber50ms,1);
assert.equal(ohnePut.gruppen.taktUndPut.ueber50ms,0);
const ohneTakt = torfbericht({raster,lauf,spur:{...spur,takte:[]}});
assert.equal(ohneTakt.gruppen.put.ueber50ms,1);
assert.equal(ohneTakt.aktiveTaktgeber,0);
assert.deepEqual(ohneTakt.spitzen[0].takte,[]);
assert.deepEqual(bericht.spitzen[0].puts,[1]);
assert.deepEqual(bericht.spitzen[1].puts,[]); // offene Transaktion ist keine synchrone Arbeit
assert.deepEqual(bericht.spitzen[2].abschluesse,[1]);
assert.equal(bericht.spitzen[3].uebertritt,true);
assert.deepEqual(bericht.spitzen[3].kachel,[1,2]);
assert.throws(()=>torfbericht({raster,lauf,spur:{...spur,startMs:startMs+1}}),/Fahrt/);
assert.throws(()=>torfbericht({raster,lauf:{...lauf,bilder:[bilder[0],bilder[0],bilder.at(-1)]},spur}),/Bildintervall/);

// Playwright serialisiert die Funktion. Kein Zugriff auf äußere Bindungen.
let ms = 0, aufruf;
const transaktion = new EventTarget();
transaktion.db = {name:'bank'};
class Laden {
  name='stand';
  transaction=transaktion;
  put(wert) { ms++; if (wert === null) throw Error('abgelehnt'); return wert; }
}
const window = { setInterval(fn,zeit,...args) { aufruf = () => fn.call(this,...args); return 42; } };
const original = window.setInterval;
const init = region => runInNewContext('('+beobachteTorfweg.toString()+')(optionen)',{
  URLSearchParams, location:{search:'?region='+region}, window, IDBObjectStore:Laden,
  performance:{timeOrigin:startMs,now:()=>ms}, optionen:{bank:'bank',laden:'stand',key:'aktuell'},
});
init('oental');
assert.equal(window.setInterval,original);
init('fahlmoos');
const beobachtet = window.__torfspur;
const objekt = new Laden();
window.setInterval(()=>{},2000);
assert.equal(beobachtet.timer,0);
assert.equal(window.setInterval(function (v) { assert.equal(this,window); ms+=2; return v; },60000,7),42);
assert.equal(aufruf(),7);
assert.equal(beobachtet.takte.length,0);
window.__hofwestroute={startMs,fertig:false};
ms=47;
assert.equal(aufruf(),7);
assert.equal(objekt.put('x','rast'),'x');
assert.equal(objekt.put('Inhalt','aktuell'),'Inhalt');
ms=220;
transaktion.dispatchEvent(new Event('complete'));
assert.deepEqual(torfbericht({raster,lauf,spur:JSON.parse(JSON.stringify({...beobachtet,startMs}))}),bericht);
assert.ok(!JSON.stringify(beobachtet).includes('Inhalt'));
assert.throws(()=>objekt.put(null,'aktuell'),/abgelehnt/);
assert.equal(beobachtet.auftraege[1].status,'Fehler');
objekt.put('x','aktuell');
transaktion.dispatchEvent(new Event('abort'));
assert.equal(beobachtet.auftraege[2].status,'abort');
window.__hofwestroute.fertig=true;
aufruf();
objekt.put('x','aktuell');
assert.equal(beobachtet.auftraege.length,3);
assert.equal(beobachtet.takte.length,1);
console.log('Torfspur geprüft. Versetztes Raster, Takt, Schreibzeit und Abschluss, Abbruch, fremde Uhren und unveränderte Grenzen.');
