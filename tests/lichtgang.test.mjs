import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { gangstand, gangspeicher, lichtplan, messeLichtgang } from '../tools/mess/lichtgang.mjs';
import { markiereGang, beginneLichtspur, beendeLichtspur } from '../tools/mess/ganglicht.mjs';
import { gangzeiten } from '../tools/mess/gangzeiten.mjs';

test('V5 oder aktueller, beide Fassungen von Platz 1 in eigener Sitzung, kein alter Startpunkt',async()=>{
  for (const [ort,start] of [['Stauwehr',[1045,885]],['Felsmulde',[-814,597.2]]]) {
    const d = await gangstand(ort);
    const speicher = gangspeicher('http://127.0.0.1:4173', d);
    const db = speicher.origins[0].indexedDB[0];
    assert.equal(db.version,1);
    const fach = db.stores[0];
    assert.deepEqual(fach.records.map(x=>x.key),['platz-1/aktuell','platz-1/rast']);
    for (const {value:h} of fach.records) {
      assert.ok(h.version>=5);
      assert.equal(h.spiel.version,h.version);
      assert.deepEqual(h.spiel.position,start);
      assert.ok(h.spiel.held);
      assert.deepEqual(h.spiel.fragmente,['stauwehr']);
    }
  }
  await assert.rejects(gangstand('Wehr'));
});

test('A/B-Folge ist explizit und die Passmessung bleibt optional',()=>{
  const args=['--ort','Felsmulde'];
  assert.deepEqual(lichtplan(args),{ort:'Felsmulde',folge:'0110',port:4173,versatz:0,spur:false,fixtures:false});
  assert.equal(lichtplan([...args,'--spur','--versatz','1000']).versatz,1000);
  for (const paar of [['--folge','01a'],['--port','0'],['--versatz','2000'],['--zeit','0.26'],['--v4']])
    assert.throws(()=>lichtplan([...args,...paar]));
});

// Dieselbe Funktionsserialisierung wie beim Aufruf über seite.evaluate.
const rufe = (fn,umgebung) => runInNewContext('('+fn.toString()+')()',umgebung);

test('Timer-Eintritt, synchroner put-Aufruf und asynchroner Abschluss bleiben getrennt',()=>{
  let t=100;
  const window={setInterval:(fn,ms,...a)=>fn(...a)};
  const ereignisse={};
  class Speicher {
    name='spielstand';
    transaction={addEventListener:(typ,fn)=>{ereignisse[typ]=fn;}};
    put(){t+=2;return 7;}
  }
  rufe(markiereGang,{window,performance:{now:()=>t},IDBObjectStore:Speicher});
  assert.equal(window.setInterval(x=>x,2000,4),4);
  window.setInterval(()=>{},60000);
  window.setInterval(()=>{},500);
  assert.deepEqual(structuredClone(window.lichtzeiten),[[100,2000],[100,60000]]);
  assert.equal(new Speicher().put('Inhalt','platz-1/aktuell'),7);
  assert.equal(window.schreibzeiten.length,0);
  t=127;ereignisse.complete();
  assert.deepEqual(structuredClone(window.schreibzeiten),[[100,127,'platz-1/aktuell',2]]);
  new Speicher().put('Inhalt','platz-1/rast');ereignisse.abort();
  assert.equal(window.schreibfehler.length,1);
  assert.equal(window.schreibzeiten.length,1);
});

test('Himmel und Zielkennungen in 48 Aufrufen, Rückbau und unvollständiges Ende',()=>{
  let t=0,ziel,seite,stufe;
  const gl={setRenderTarget(z,s,m){ziel=z;seite=s;stufe=m;},getRenderTarget:()=>ziel,
    getActiveCubeFace:()=>seite,getActiveMipmapLevel:()=>stufe,render(){t++;return 13;}};
  const vorher=[gl.render,gl.setRenderTarget];
  const camera={};
  const szene={traverse(fn){fn({__r3f:{root:{getState:()=>({gl,camera})}}});}};
  const umgebung={window:{__szene:szene},performance:{now:()=>t}};
  rufe(beginneLichtspur,umgebung);
  assert.equal(gl.render(szene,camera),13);
  const himmel={id:4,children:[{id:5,geometry:{id:6},material:{id:7}}]};
  const ziele=[0,1,2].map(n=>({isWebGLCubeRenderTarget:true,width:n?256:128,texture:{isPMREMTexture:n===2}}));
  for (let i=0;i<49;i++) {
    const n=i%48;
    gl.setRenderTarget(ziele[Math.min(2,Math.floor(n/6))],n%6,Math.max(0,Math.floor(n/6)-2));
    gl.render(himmel,camera);
  }
  const spur=structuredClone(rufe(beendeLichtspur,umgebung));
  assert.deepEqual(spur.hauptbild,[[0,1]]);
  assert.equal(spur.unvollstaendig,1);
  assert.deepEqual(spur.licht,[{von:1,n:48,id:[1,2,3],himmel:[4,5,6,7],ersteSeiteBis:2,bis:49}]);
  assert.deepEqual([gl.render,gl.setRenderTarget],vorher);
});

test('Gleichzeitige Licht- und Minutentakte führen zu genau einer Gruppe',()=>{
  const bilder=Array.from({length:4501},(_,i)=>{
    const x=i%900,weg=Math.min(x,900-x)*.05;
    return [i*20,i*20+5,1045+.829*weg,43,885-.559*weg];
  });
  const wechsel=bilder.filter((_,i)=>!(i%450)).map(([t,,x,,z],i)=>[t,i===10?'':i%2?'s':'w',x,z]);
  const takte=Array.from({length:45},(_,i)=>[1000+i*2000,2000]);
  takte.push([47000,60000]);
  const d={ort:'Stauwehr',bilder,wechsel,takte,sichern:[[47015,47062,'platz-1/aktuell',1.25]]};
  const {pruefung,zeiten,teile,sicherungen}=gangzeiten(d);
  assert.deepEqual(pruefung.fehler,[]);
  assert.equal(teile.gemeinsam.bilder,10);
  assert.equal(teile.sicherung.bilder,0);
  assert.equal(teile.licht.bilder,440);
  assert.equal(sicherungen[0].bisAbschlussMs,47);
  assert.equal(sicherungen[0].aufrufMs,1.25);
  assert.equal(sicherungen[0].ueberlappendeIntervalle.bilder,4);
  assert.equal(Object.values(teile).reduce((s,t)=>s+t.bilder,0),zeiten.bilder);
  assert.ok(Math.abs(Object.values(teile).reduce((s,t)=>s+t.saldoMs,0)-(zeiten.dauerMs-zeiten.bilder*zeiten.budgetMs))<1e-5);
  assert.equal(gangzeiten({...d,schreibfehler:[[1,2]]}).zeiten,undefined);
  assert.equal(gangzeiten({...d,sichern:[]}).zeiten,undefined);
});

test('Felsmulde vom Einstieg bis zur Ergebnisprüfung ohne echten Browser',async()=>{
  const plan=lichtplan(['--ort','Felsmulde','--folge','1','--versatz','1000']);
  const stand=await gangstand(plan.ort);
  const position={x:-814,y:450,z:597.2};
  let t=0, naechstes, lesungen=0, schild, adresse, vorlauf;
  const zustand={frameloop:'always',gl:{info:{render:{frame:0}}}};
  const szene={traverse(fn){fn({__r3f:{root:{getState:()=>zustand}}});}};
  const gruppe={id:1,isGroup:true,position:{x:-800,z:600},children:[],
    traverse(fn){fn({isMesh:true,material:{id:3},geometry:{index:{count:33}}});}};
  szene.children=[{type:'Object3D',position,parent:szene},gruppe];
  const window={__szene:szene,setInterval(){}};
  const document={hidden:false,addEventListener(){},removeEventListener(){},
    scripts:[{type:'module',src:'http://127.0.0.1:4173/assets/index-123.js'}],
    createElement:()=>({style:{},remove(){schild=null;}}),body:{appendChild(el){schild=el;}},
    getElementById:()=>schild};
  function anfrage(result) {
    const req={result};
    queueMicrotask(()=>req.onsuccess());
    return req;
  }
  const indexedDB={open:()=>anfrage({close(){},transaction:()=>({objectStore:()=>({
    get(key){lesungen++;assert.ok(stand.schluessel.includes(key));return anfrage(stand.huelle);},
  })})})};
  const umgebung={window,document,indexedDB,URL,navigator:{userAgent:'Test'},IDBObjectStore:class {},
    innerWidth:1280,innerHeight:720,devicePixelRatio:1,performance:{now:()=>t+3},
    requestAnimationFrame(fn){naechstes=fn;return 1;},cancelAnimationFrame(){naechstes=null;},
    setTimeout(){return 1;},clearTimeout(){}};
  const fotos=[];
  const bereit={waitFor(){},isVisible:()=>false,first(){return this;}};
  const seite={
    addInitScript:fn=>rufe(fn,umgebung),
    goto(url){adresse=url;return {ok:()=>true};},
    async evaluate(fn,wert){
      const ergebnis=runInNewContext('('+fn.toString()+')(wert)',{...umgebung,wert});
      for(; naechstes && t<=22000; t+=20){
        if(t%2000===500) window.lichtzeiten.push([t,2000]);
        zustand.gl.info.render.frame++;
        naechstes(t);
      }
      return structuredClone(await ergebnis);
    },
    getByRole:()=>bereit,getByText:()=>bereit,locator:()=>bereit,
    keyboard:{press(){}},mouse:{move(){},down(){},up(){}},
    waitForTimeout(ms){vorlauf=ms;},screenshot({path}){assert.ok(schild.textContent);fotos.push(path);},
  };
  const lauf=await messeLichtgang(seite,'http://127.0.0.1:4173',stand,'1',plan,'ohne-datei');
  assert.equal(adresse,'http://127.0.0.1:4173/?wasserfilter=1');
  assert.deepEqual(fotos,['ohne-datei/Start.png','ohne-datei/Ende.png']);
  assert.equal(vorlauf,4000);
  assert.equal(lesungen,4);
  assert.equal(lauf.bericht.ersterTaktMs,500);
  assert.equal(lauf.pruefung.takte,11);
  assert.equal(lauf.zeiten.bilder,1100);
  assert.equal(lauf.version,stand.huelle.version);
  assert.equal(lauf.meter,0);
});
