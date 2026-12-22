import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ausgabe, befund, beginne, bodenBefund, cpuBildIndizes, parameter, pruefe, weg } from '../tools/mess/torfanlauf.mjs';

const [a,b,c] = weg.punkte;
const startMs = 10000;
// Synthetische Zeitmarken mit der langen Lücke am wirklichen Messort.
const bilder = [[0,...a],[5100,...b],[11984,-378,1073],[12000,-376.64,1071.66],
  [12166,-376.006,1070.876],[12200,-375.9,1070.75],[13000,-373,1067],[15800,...c]]
  .map(([t,x,z])=>[startMs+t,x,z]);
const wegpunkte = [bilder[1],bilder.at(-1)].map(([zeitMs,x,z],i)=>({nr:i+1,zeitMs,x,z}));
const route = {fertig:true,fehler:null,bilder,wegpunkte,startMs,westMs:15100,endeMs:25800};

test('Torfanlauf hält Region, Blick und Ziel fest',()=>{
  const p = parameter('');
  assert.equal(p.get('region'),'fahlmoos');
  assert.equal(p.has('kontur'),false);
  assert.equal(p.get('zeit'),'0.45');
  const [x,z,grad] = p.get('absetzen').split(',').map(Number);
  assert.deepEqual([x,z],[-410.187689,1109.020136]);
  assert.ok(Math.abs(grad*Math.PI/180+318/320)<1e-12);
  assert.throws(()=>parameter('&region=oental'));
  assert.equal(pruefe(route).rafMaxMs,166);
  assert.equal(pruefe(route).spitzeAbMs,12000);
  assert.deepEqual(cpuBildIndizes([{ort:b},{ort:bilder[4].slice(1)},{ort:c}]),[1]);
  assert.throws(()=>pruefe({...route,fertig:false}));
  assert.throws(()=>pruefe({...route,bilder:bilder.map((v,i)=>i===1?[v[0],0,0]:v)}));
  assert.throws(()=>pruefe({...route,bilder:bilder.filter((_,i)=>i<3 || i>5)}));
});

test('Ausgabe bleibt unabhängig von der rAF-Spitze und fehlt bei Spurverlust',()=>{
  const marke = {name:'brachland-hofuhr',ts:1e6,pid:1,tid:2,args:{data:{startTime:500}}};
  const traceEvents = [marke,...[11977,11993,12009,12025,12041,12160,12250].map(t=>({
    name:'Display::FrameDisplayed',ph:'I',pid:3,tid:4,ts:1e6+(500+t)*1000,
  }))];
  const aufnahme = {uhr:500,messung:{ursprung:9000},traceEvents};
  const d = ausgabe(route,aufnahme);
  assert.equal(d.maxMs,119);
  assert.equal(d.ueberlappendeSpitzen.length,2);
  assert.equal(ausgabe(route,{...aufnahme,traceEvents:null}),null);
  assert.equal(ausgabe(route,{...aufnahme,messung:{spurverlust:true}}),null);
  assert.throws(()=>ausgabe(route,{...aufnahme,uhr:480}));
  assert.throws(()=>ausgabe(route,{...aufnahme,messung:{ursprung:11000}}));
});

test('Feste und laufende Uhr verwenden den vorhandenen Regler, Versatz nur vor W',async()=>{
  for(const modus of ['fest','lauf','versetzt']){
    let wert=.45, aktiv=false, sichtbar=true, pause=0;
    const seite = {
      getByLabel:name=>({
        inputValue:()=>{assert.equal(name,'Tageszeit');assert.ok(sichtbar);return String(wert);},
        click:()=>{assert.equal(name,'Zeit laufen lassen');aktiv=true;},
        waitFor:()=>assert.ok(name==='Zeit anhalten'?aktiv:!sichtbar),
      }),
      keyboard:{press:k=>{assert.equal(k,'F3');sichtbar=!sichtbar;}},
      evaluate:()=>9000,waitForTimeout:ms=>{pause+=ms;},
    };
    const uhr=await beginne(seite,modus);
    assert.equal(pause,modus==='versetzt'?1000:0);
    assert.equal(aktiv,modus!=='fest');
    if(aktiv) wert=.46;
    assert.equal((await befund(seite,route,uhr)).uhr.ende,wert);
    sichtbar=false;
    wert=aktiv ? .45 : .46;
    await assert.rejects(befund(seite,route,uhr));
  }
});

test('Bodenpflanzen dürfen nur vor dem Losgehen hochgeladen werden', () => {
  const profil = { strecke: 'torfanlauf', samples: 100, fehler: [], route, programme: [],
    audio: { tasten: [{ code: 'KeyW', zeitMs: 2000 }] } };
  const bild = '/material/bodenflach-karten-farbe.webp?v=2';
  const karte = { beginnMs: 12000, dauerMs: 0.1, bild };
  const programm = { beginnMs: 12000, dauerMs: 18, name: 'getProgramInfoLog', schluessel: 'physical,boden-bodenbusch' };
  const probe = (...programme) => bodenBefund({ ...profil, programme });
  assert.equal(probe(karte, programm).length, 2);
  assert.deepEqual(probe({ ...karte, beginnMs: 1900 }, { ...programm, dauerMs: 1 }), []);
  assert.equal(probe({ ...karte, bild: '/material/bodenbusch-karten-normal.webp' }).length, 1);
  assert.ok(bodenBefund({ ...profil, audio: {} }).length);
  assert.ok(bodenBefund({ ...profil, programme: undefined }).length);
});
