/** Ohne Browser. Die serialisierte Init-Funktion erhält eine kontrollierte Uhr
 * und nachgebildete, erst im Folgecallback lesbare Timer. */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createContext, runInContext } from 'node:vm';
import { hofspur } from '../tools/mess/hofspur.mjs';
import { messroute } from '../tools/mess/hofwestroute.mjs';
import { hofTimerEinrichten, starteHofaufnahme } from '../tools/mess/hofaufnahme.mjs';

async function probe(timer, verlust, wert = 7_000_000) {
  let zeit = 40, naechste, ungueltig = false, anzahl = 0, entfernt = 0, gerendert = 0;
  const gl = {
    getExtension:()=>timer ? {TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2} : null,
    getParameter:()=>ungueltig, createQuery:()=>++anzahl,
    beginQuery:()=>{}, endQuery:()=>{}, deleteQuery:()=>entfernt++,
    QUERY_RESULT_AVAILABLE:3, QUERY_RESULT:4,
    getQueryParameter(q,art) {
      if (art===3) return q===1;
      assert.equal(q,1,'Kein blockierendes Lesen der übrigen Timer');
      return wert;
    },
  };
  const vorher = function () { gerendert++; };
  const window = { __szene:{onBeforeRender:vorher}, requestAnimationFrame:f=>{ naechste=f; return 123; } };
  const original = window.requestAnimationFrame;
  const kontext = createContext({window,performance:{timeOrigin:1e12,now:()=>zeit,mark:()=>({startTime:zeit})}});
  const seite = { evaluate:f=>runInContext('('+f.toString()+')()',kontext), waitForTimeout:async()=>{} };
  seite.evaluate(hofTimerEinrichten);
  const cdp = new EventEmitter();
  let beendet = false;
  cdp.detach = async()=>{ beendet=true; };
  cdp.send = async (name,optionen)=>{
    if (name==='Tracing.start') { assert.equal(optionen.transferMode,'ReportEvents'); return; }
    assert.equal(name,'Tracing.end');
    cdp.emit('Tracing.dataCollected',{value:[{name:'fremd',ph:'X'},{name:'Display::FrameDisplayed',ph:'I',ts:42,args:{inhalt:'privat'}}]});
    cdp.emit('Tracing.tracingComplete',{dataLossOccurred:verlust});
  };
  const stopp = await starteHofaufnahme({newBrowserCDPSession:async()=>cdp},seite);
  const bild = stempel=>{
    assert.equal(window.requestAnimationFrame(()=>{
      for (let i=0;i<2;i++) window.__szene.onBeforeRender({getContext:()=>gl});
      zeit+=4;
    }),123);
    zeit=stempel+2;
    naechste(stempel);
  };
  bild(41); bild(58);
  ungueltig=true;
  bild(102);
  ungueltig=false;
  const { messung, traceEvents, uhr } = await stopp();
  assert.ok(beendet);
  assert.equal(uhr,40);
  assert.equal(window.__szene.onBeforeRender,vorher);
  assert.equal(window.requestAnimationFrame,original);
  assert.equal(gerendert,6);
  assert.equal(anzahl,timer?3:0);
  assert.equal(entfernt,anzahl);
  assert.equal(messung.verworfen,timer ? (wert===null ? 2 : 1) : 0);
  assert.equal(messung.ausstehend,timer?1:0);
  assert.equal(messung.timer,timer);
  assert.deepEqual(Array.from(messung.gpu,b=>[b.zeit,b.beginn,b.ende,b.gpuMs]),
    [[41,43,47,timer && wert!==null ? 7 : null],[58,60,64,null],[102,104,108,null]]);
  assert.equal(messung.spurverlust,verlust);
  if (verlust) assert.equal(traceEvents,null);
  else {
    assert.equal(traceEvents.length,1);
    assert.equal(traceEvents[0].name,'Display::FrameDisplayed');
    assert.equal(traceEvents[0].args,undefined);
  }
}
await probe(true,false);
await probe(false,true);
await probe(true,false,null);
console.log('Hofaufnahme geprüft. Ein Timer pro Rendercallback, verzögerte Ergebnisse, Verwerfen, fehlende Erweiterung und Datenverlust.');

// D609 beginnt bei −51,6 ms. Eine Ausgabe über W darf als Gegenintervall
// dienen, aber die Zahl vollständiger Ausgaben auf der Strecke nicht erhöhen.
const weg = messroute('hofwest');
const startMs = 1000;
const bilder = weg.punkte.map(([x,z],i)=>[startMs+(i ? 47.5+16*(i-1) : -51.6),x,z]);
const route = { bilder, startMs, endeMs:bilder.at(-1)[0], westMs:bilder[weg.fahrbahnAb][0], fertig:true,
  wegpunkte:bilder.slice(1).map(([zeitMs,x,z],i)=>({nr:i+1,zeitMs,x,z})) };
const trace = [{name:'brachland-hofuhr',ts:900000,pid:1,tid:2,args:{data:{startTime:900}}},
  ...[-60,38,54,70].map(ms=>({name:'Display::FrameDisplayed',ph:'I',pid:3,tid:4,ts:(1000+ms)*1000}))];
const bericht = hofspur({route,uhr:900,messung:{ursprung:0,gpu:[]}},trace);
assert.equal(bericht.ausgabe.anzahl,2);
assert.equal(bericht.ausgabe.ueber50,0);
assert.deepEqual(bericht.rafSpitzen[0].gegenintervall,{nr:1,abMs:-60,ms:98,gemeinsamMs:89.6,rand:true});
console.log('Ausgabe über W zeitlich zugeordnet und aus der Zahl vollständiger Ausgabeintervalle ausgeklammert.');
