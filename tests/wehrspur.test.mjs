/** D578. Synthetische Browseruhr, verschachtelte GC-Ereignisse und
 * asynchrone Rückmeldung erst nach dem Ende des Spielbilds. */
import assert from 'node:assert/strict';
import { belegung, wehrspur } from '../tools/mess/wehrspur.mjs';

assert.equal(belegung([{ab:1,bis:4},{ab:2,bis:3},{ab:4,bis:6},{ab:7,bis:9}],2,8),5);
const route = {start:100, ende:210}, marke = {pid:1,tid:2};
const bilder = [100,160,180,200].map(beginn=>({beginn,ende:beginn+12,gpuMs:19}));
const ausgabe = [{ab:100,bis:140,ms:40},{ab:140,bis:200,ms:60}];
const ereignis = (name,ts,dauer,tid=2) => ({...marke,tid,name,ts,dur:dauer*1000,ph:'X'});
const trace = [ereignis('RunTask',95,40),ereignis('V8.GC_MC_INCREMENTAL_START',116,10),
  ereignis('MinorGC',118,6),ereignis('Layout',130,3),ereignis('MajorGC',115,20,7),
  ereignis('SkiaOutputSurfaceImplOnGpu::SwapBuffers',155,20,3)];
const put = {ab:107,uebergeben:108,bis:185,status:'complete'};
const probe = speicher => wehrspur(route,{speicher,sicherung:105,verworfen:0},bilder,ausgabe,trace,marke,e=>e.ts);
const spur = probe([put]);
assert.equal(spur.minutenauftragMs,5);
assert.equal(spur.auftraege[0].bisAbschlussMs,78);
assert.equal(spur.ausgabespitzen[0].abMs,40);
assert.deepEqual(spur.spielspitzen[0],{ms:60,callbackMs:12,pauseMs:48,pass:'Gesamt',gpuMs:19,
  abMs:0,bisMs:60,hauptWandMs:35,gcMs:10,layoutMs:3,swapWandMs:5,putMs:1});
assert.throws(()=>probe([]),/Speicherauftrag/);
assert.throws(()=>probe([{...put,status:'abort'}]),/Speicherauftrag/);
assert.throws(()=>probe([{...put,bis:undefined}]),/Speicherauftrag/);
console.log('Wehrspur – Überlappungen, fremde Threads und unvollständige Schreibaufträge geprüft.');
