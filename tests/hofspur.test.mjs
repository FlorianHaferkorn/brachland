import assert from 'node:assert/strict';
import { hofspur } from '../tools/mess/hofspur.mjs';
import { messroute } from '../tools/mess/hofwestroute.mjs';

const ursprung = 1_790_000_000_000, startMs = ursprung+1000, uhr = 900;
const zeiten = [-26.1,25.4,45,95,115,135,155,175,195,215,235,315,335];
const bilder = messroute('hofwest').punkte.map(([x,z],i) => [startMs+zeiten[i],x,z]);
const wegpunkte = bilder.slice(1).map(([zeitMs,x,z],i)=>({nr:i+1,zeitMs,x,z}));
bilder.splice(11,0,[startMs+295,1370,438]);
const route = { startMs, endeMs:bilder.at(-1)[0], westMs:startMs+215, bilder, wegpunkte, fertig:true };
const abnahme = hofspur({route});
assert.deepEqual(abnahme.rafSpitzen.map(e=>[e.abMs,e.ms]),[[-26.1,51.5],[235,60]]);
assert.equal(abnahme.rafSpitzen[0].timer,null);
assert.equal(abnahme.ausgabe,null);
assert.equal(abnahme.raf.anzahl,bilder.length-1);
assert.equal(abnahme.west438.maxMs,60);

const ts = ab => 1e6+(100+ab)*1000;
const marke = {name:'brachland-hofuhr',ts:ts(-100),args:{data:{startTime:uhr}},pid:10,tid:11};
const anzeige = {name:'Display::FrameDisplayed',ph:'I',pid:20,tid:21};
const dauer = (name,ab,bis,pid=20,tid=22)=>({name,ph:'X',ts:ts(ab),dur:(bis-ab)*1000,pid,tid});
const trace = [marke, ...[220,240,240,310,320].map(t=>({...anzeige,ts:ts(t)})),
  dauer('SkiaOutputDevice->ScheduleOverlays()',255,295),
  dauer('SkiaOutputSurfaceImplOnGpu::SwapBuffers',250,285),
  dauer('SkiaOutputSurfaceImplOnGpu::SwapBuffers',230,310,99),
  {...dauer('ProxyMain::BeginMainFrame',258,305,10,11),tdur:4000},
  dauer('ProxyMain::BeginMainFrame',220,310,10,12),
  ...[250,295].map(t=>({...anzeige,name:'Swap throttled',ts:ts(t)}))];
const bild = (zeit,beginn,ende,gpuMs)=>({zeit:zeit+1000,beginn:beginn+1000,ende:ende+1000,gpuMs});
const gpu = [bild(215,232,242,5),bild(235,260,302,17),bild(295,302,312,80)];
const probe = (liste,ereignisse=trace)=>hofspur({route,uhr,messung:{gpu:liste,ursprung}},ereignisse);
const ergebnis = probe(gpu);
const west = ergebnis.rafSpitzen[1];
assert.equal(west.ort.abschnitt,'Weststraße');
assert.equal(west.timer.gpuMs,17);
assert.equal(west.timer.callbackMs,42);
assert.equal(west.callbackWandMs,42); // 7 ms vorheriger und 35 ms aktueller Callback
assert.equal(west.hauptbildWandMs,37);
assert.equal(west.groesstesHauptbild.threadGesamtMs,4);
assert.equal(west.swapMitOverlaysMs,45);
assert.equal(west.callbackUndSwapMs,35);
assert.equal(west.groessterSwapOderOverlay.threadGesamtMs,null);
assert.equal(abnahme.rafSpitzen[0].callbackUndSwapMs,null);
assert.equal(west.drosselungen,1);
assert.equal(west.gegenintervall.gemeinsamMs,55);
assert.equal(ergebnis.ausgabe.zeitgleich,1);
assert.equal(ergebnis.ausgabeSpitzen.length,1);
assert.equal(ergebnis.ausgabeSpitzen[0].timer.gpuMs,17);
assert.equal(ergebnis.timerSpitzen[0].gpuMs,80);
assert.equal(probe([gpu[2]]).rafSpitzen[1].timer,null);
assert.equal(probe([...gpu,gpu[1]]).rafSpitzen[1].timer,null);
assert.equal(probe([{...gpu[1],beginn:null}]).rafSpitzen[1].timer.callbackMs,null);
assert.equal(probe([{...gpu[1],zeit:null}]).abdeckung.ohneZeit,1);
assert.equal(probe(gpu,null).ausgabeSpitzen,null);
assert.throws(()=>probe(gpu,[...trace,marke]),/Hofuhr/);
assert.throws(()=>probe(gpu,[...trace,{...anzeige,ts:ts(255),tid:33}]),/Ausgabespur/);
assert.throws(()=>hofspur({route,uhr:uhr+1,messung:{gpu,ursprung}},trace),/Hofuhr/);
assert.throws(()=>hofspur({route:{...route,fertig:false}}),/Hofroute/);
console.log('Hofspur geprüft. Erstes Paar, Weststraße, Ausgabe, verschachtelte Zeiten, fremde und fehlende Daten.');
