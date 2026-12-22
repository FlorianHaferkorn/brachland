import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { beobachteGang, pruefeGang } from '../tools/mess/gangwache.mjs';

// Die echte seite.evaluate-Funktion ohne Browser oder Spiel. Eine Uhr in ms und nur die benötigten Zugriffe.
async function probe({ fels = false, ausfall, ab = 5000 } = {}) {
  const start = fels ? [-814, 597.2] : [1045, 885], dauer = fels ? 22000 : 90000;
  let t = 0, taste = '', naechstes, frist, wechsel;
  const zustand = { frameloop: 'always', gl: {info:{render:{frame:0}}} };
  const szene = {traverse: fn => fn({__r3f:{root:{getState:()=>zustand}}})};
  const position = {x:start[0], y:1, z:start[1]};
  szene.children = [{type:'Object3D', position, parent:szene}];
  const window = {__szene:szene, lichtzeiten:[], schreibzeiten:[], dispatchEvent(e) {
    if (e.typ === 'keyup') assert.equal(taste, e.key);
    taste = e.typ === 'keyup' ? '' : e.key;
  }};
  const document = {hidden:false, addEventListener(_,fn){wechsel=fn;}, removeEventListener(){wechsel=null;},
    getElementById:()=>ausfall==='Fund'?{closest:()=>null,textContent:'Am Stauwehr'}:null};
  const beobachte = runInNewContext('('+beobachteGang.toString()+')', {
    document, window, performance:{now:()=>t+3},
    requestAnimationFrame(fn){naechstes=fn;return 1;},cancelAnimationFrame(){naechstes=null;},
    setTimeout(fn){frist=fn;return 2;},clearTimeout(){frist=null;},
    KeyboardEvent:class {constructor(typ,{key}){this.typ=typ;this.key=key;}},
  });
  const ergebnis = beobachte({start,dauer,fels});
  for (; t <= dauer && naechstes; t += 50) {
    const fehler = t >= ab ? ausfall : '';
    if (fehler === 'Seite') { document.hidden = true; wechsel(); break; }
    if (fehler === 'Frist') { frist(); break; }
    if (fehler === 'Fund' || fehler === 'Menü') zustand.frameloop = 'never';
    if (fehler !== 'Zeichnung') zustand.gl.info.render.frame++;
    if (t % 2000 === 500 && fehler !== 'Uhr') window.lichtzeiten.push([t,2000]);
    if (t === 60000) {
      window.lichtzeiten.push([t,60000]);
      window.schreibzeiten.push([t+3,t+21,'platz-1/aktuell']);
    }
    const weg = fehler === 'Halt' || !taste ? 0 : taste === 'w' ? 0.12 : -0.12;
    position.x += 0.829 * weg;
    position.z -= 0.559 * weg;
    naechstes(t);
  }
  assert.equal(taste,'');
  assert.ok(!wechsel && !naechstes && !frist);
  return {...await ergebnis, ort:fels?'Felsmulde':'Stauwehr'};
}

test('22 s Stand mit Licht und 90 s mit zehn echten Abschnitten',async()=>{
  for (const fels of [true,false]) {
    const d = await probe({fels});
    const p = pruefeGang(d);
    assert.deepEqual(p.fehler,[]);
    assert.equal(p.takte,fels?11:45);
    assert.equal(p.abschnitte.length,fels?0:10);
    assert.ok(fels?p.meter===0:p.meter>210);
  }
});

for (const [ausfall,grund] of [['Fund',/Lesepause/],['Menü',/pausiert/],['Halt',/steht/],
    ['Uhr',/Lichttakt/],['Zeichnung',/Zeichnung/],['Seite',/verdeckt/],['Frist',/Zeitüberschreitung/]]) {
  test('Abbruch mit Tastenfreigabe nach über 150 m bei '+ausfall,async()=>{
    const d=await probe({ausfall,ab:76000});
    assert.match(d.abbruch,grund);
    const p=pruefeGang(d);
    assert.ok(p.meter>150 && p.takte>10 && d.sichern.length===1 && !p.gueltig);
  });
}

test('Standprobe scheitert bei Pause oder fehlenden Zeichnungen trotz externer rAF',async()=>{
  for (const ausfall of ['Fund','Uhr','Zeichnung']) {
    assert.equal(pruefeGang(await probe({fels:true,ausfall})).gueltig,false);
  }
});

test('Nachprüfung der Rohspur erkennt stille Abbrüche trotz guter Summen',async()=>{
  const d=await probe();
  const pruefe = (teil,grund)=>{
    const p=pruefeGang({...d,...teil,meter:220,zeiten:{fps:60}});
    assert.ok(!p.gueltig);
    assert.match(p.fehler.join(),grund);
  };
  pruefe({takte:d.takte.filter(([t])=>t!==68500)},/Lichttakt/);
  pruefe({sichern:[[60002,60050,'platz-1/rast']]},/Minutensicherung/);
  pruefe({wechsel:d.wechsel.slice(0,-1)},/Tastenfolge/);
  pruefe({zeichenschritte:10},/Zeichnung/);
  const halt=d.bilder.map(b=>b[0]<80000?b:[b[0],b[1],...d.bilder[1600].slice(2)]);
  pruefe({bilder:halt},/Stillstand/);
  pruefe({bilder:d.bilder.map(([t,u,x,y,z])=>[t,u,1045,y,885])},/Weg/);
  const verkehrt = d.bilder.map(([t,u,x,y,z])=>[t,u,2090-x,y,1770-z]);
  pruefe({bilder:verkehrt,wechsel:d.wechsel.map(([t,k,x,z])=>[t,k,2090-x,1770-z])},/Abschnitt/);
});

test('Passfolge muss das Messfenster decken und zeitlich zu den Lichtmarken passen',async()=>{
  const d=await probe({fels:true});
  const licht=d.takte.map(([t])=>({von:t+25,bis:t+60,n:48,id:[1,2,3]}));
  const daten={...d,SPUR:'1',FILTER:'1',unvollstaendig:0,licht,hauptbild:d.bilder.map(([t])=>[t,t+5])};
  assert.ok(pruefeGang(daten).gueltig);
  const mitHimmel=licht.map(l=>({...l,himmel:[1,2,3,4]}));
  assert.ok(pruefeGang({...daten,licht:mitHimmel}).gueltig);
  mitHimmel.at(-1).himmel[3]=9;
  assert.ok(!pruefeGang({...daten,licht:mitHimmel}).gueltig);
  assert.ok(!pruefeGang({...daten,licht:licht.slice(0,-2)}).gueltig);
  assert.ok(!pruefeGang({...daten,licht:licht.map(l=>({...l,von:l.von+600,bis:l.bis+600}))}).gueltig);
  assert.ok(!pruefeGang({...daten,hauptbild:[]}).gueltig);
  assert.ok(!pruefeGang({...daten,FILTER:'0'}).gueltig);
});
