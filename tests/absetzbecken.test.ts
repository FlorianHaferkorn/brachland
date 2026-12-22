import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { BufferGeometry } from 'three';

Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?region=oental&weltlook=1'),configurable:true});
const {entpackeWelt} = await import('../src/world/osm.js');
const {Region} = await import('../src/data/schema.js');
const {baueHoehenfeld,baueKachelGeometrie,baueKachelraster,hoeheAufFlaeche,KACHEL} = await import('../src/world/lod.js');
const {baueFeldwegrelief} = await import('../src/world/feldwegrelief.js');
const {baueAbsetzbecken,beckenBodenBereit,beckenNahkacheln,leseBeckenmessung,istBeckenSpielprobe,naheAmBecken,beckenNachRast,leseBeckenSpielmodus,waehleBeckenstufen,istRegulaeresBecken,beckenPropHoehe} = await import('../src/world/absetzbecken.js');
const {startSuche,verlaufFuerFortsetzung} = await import('../src/spiel/wiederaufnahme.js');

type Punkt = readonly [x:number,z:number];
type Stufe = import('../src/world/absetzbecken.js').Beckenstufe;
const lies=(pfad:string)=>JSON.parse(readFileSync(pfad,'utf8'));
const welt = entpackeWelt(lies('public/world/oental.json').welt);
const region=Region.parse(lies('content/regions/oental.json'));
const roh=baueHoehenfeld(welt,undefined,undefined,region.nahhoehen);
const ausgebaut=new Set(region.strassenkulisse?.flatMap(s=>s.wege.map(w=>w.osmWeg)));
const feld={...roh,feldwegrelief:baueFeldwegrelief(welt,roh,ausgebaut,false)};
const [s,w,n,o]=welt.bbox;
const [lat,lon]=lies('content/fragmente/absetzbecken.json').ort;
const ziel: Punkt=[((lon-w)/(o-w)-.5)*feld.breiteMeter,((n-lat)/(n-s)-.5)*feld.tiefeMeter];
const entwurf=baueAbsetzbecken(feld,welt,ziel);
assert(entwurf.status==='ok',entwurf.status==='gesperrt'?entwurf.grund:'');
const {vorher,nachher,notwendig}=entwurf;

function hoeheImNetz(g: BufferGeometry,x:number,z:number) {
  const pos=g.getAttribute('position'), index=g.getIndex()!;
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    const x0=pos.getX(a), z0=pos.getZ(a);
    const dx=pos.getX(b)-x0, dz=pos.getZ(b)-z0, ex=pos.getX(c)-x0, ez=pos.getZ(c)-z0;
    const det=dx*ez-dz*ex;
    if(Math.abs(det)<1e-8)continue;
    const u=((x-x0)*ez-(z-z0)*ex)/det, v=(dx*(z-z0)-dz*(x-x0))/det;
    if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)
      return pos.getY(a)+u*(pos.getY(b)-pos.getY(a))+v*(pos.getY(c)-pos.getY(a));
  }
  return undefined;
}

function pruefeGeometrie(stufe:Stufe) {
  const [west,nord,ost,sued]=notwendig;
  const wasser=stufe.wasserGeometrie();
  const terrain=baueKachelraster(stufe.feld).filter(k=>k.mitte[0]+KACHEL/2>=west&&k.mitte[0]-KACHEL/2<=ost
    &&k.mitte[1]+KACHEL/2>=nord&&k.mitte[1]-KACHEL/2<=sued)
    .map(k=>baueKachelGeometrie(stufe.feld,k,0,0,true));
  assert(terrain.length>0&&terrain.length<=9);
  const position=wasser.getAttribute('position'), tiefe=wasser.getAttribute('wasserlauf');
  const normal=wasser.getAttribute('normal');
  assert.equal(position.count,tiefe.count);
  assert(position.count>0 && position.count<6000);
  let flaeche=0;
  try {
    for(let i=0;i<position.count;i+=3) {
      const a=i+1,b=i+2;
      const x=(position.getX(i)+position.getX(a)+position.getX(b))/3;
      const z=(position.getZ(i)+position.getZ(a)+position.getZ(b))/3;
      assert(x>west+1&&x<ost-1&&z>nord+1&&z<sued-1);
      const grund=terrain.map(g=>hoeheImNetz(g,x,z)).find(y=>y!==undefined);
      assert(grund!==undefined);
      const d=stufe.feld.wasserTiefe(x,z);
      assert(d>0);
      assert(Math.abs(grund+d-stufe.pegel)<0.001);
      assert.equal(stufe.spiegelAn(x,z),stufe.pegel);
      for(const k of [i,a,b]){
        assert(Math.abs(position.getY(k)-stufe.pegel)<0.001);
        assert(normal.getY(k)>0.99);
      }
      flaeche+=Math.abs((position.getX(a)-position.getX(i))*(position.getZ(b)-position.getZ(i))
        -(position.getX(b)-position.getX(i))*(position.getZ(a)-position.getZ(i)))/2;
    }
  } finally {
    wasser.dispose();
    for(const g of terrain)g.dispose();
  }

  const grad=new Map<string,number>();
  for(const kante of stufe.ufer) {
    for(const [x,z] of kante) {
      const schluessel=Math.round(x*1e5)+':'+Math.round(z*1e5);
      grad.set(schluessel,(grad.get(schluessel)??0)+1);
      assert(Math.abs(hoeheAufFlaeche(stufe.feld,x,z)-stufe.pegel)<0.001);
    }
  }
  assert(grad.size>20);
  assert([...grad.values()].every(g=>g===2),'Uferkontur ist an einem Ende offen.');
  return flaeche;
}

test('Beide Stufen schließen im vorhandenen Œntaler LOD0 und teilen die gemessene Wasserebene',()=>{
  const vor=pruefeGeometrie(vorher),nach=pruefeGeometrie(nachher);
  assert(vor>1400&&vor<1900&&nach>900&&nach<1300&&nach<0.8*vor);
  assert(entwurf.hebungMax>0.4&&entwurf.hebungMax<=0.55);
  assert(Math.abs(vorher.pegel-nachher.pegel-1.15)<1e-9);
  const [west,nord,ost,sued]=notwendig;
  for (const [x,z] of [[west,nord],[ost,sued],[west-1,(nord+sued)/2]]) {
    assert.equal(vorher.feld.hoehe(x,z),feld.hoehe(x,z));
    assert.equal(nachher.feld.hoehe(x,z),feld.hoehe(x,z));
    assert.equal(vorher.feld.wasserTiefe(x,z),feld.wasserTiefe(x,z));
    assert.equal(nachher.feld.wasserTiefe(x,z),feld.wasserTiefe(x,z));
  }
  assert.equal(vorher.feld.teiche.length,feld.teiche.length-1);
  const andereTeiche = feld.teiche.filter(t=>vorher.feld.teiche.includes(t));
  assert.deepEqual(vorher.feld.teiche,andereTeiche);
  assert.deepEqual(nachher.feld.teiche,andereTeiche);
  for (const t of andereTeiche) for (const [x,z] of t.punkte) {
    for (const stufe of [vorher,nachher]) {
      assert.equal(stufe.feld.hoehe(x,z),feld.hoehe(x,z));
      assert.equal(stufe.feld.wasserTiefe(x,z),feld.wasserTiefe(x,z));
      assert.equal(stufe.feld.nass(x,z),feld.nass(x,z));
      assert.equal(stufe.spiegelAn(x,z),undefined);
    }
  }
});

test('Ausstieg vom Fundbereich zum kartierten Weg bleibt vor und nach der Rast passierbar',()=>{
  // Vereinfacht aus der gegen Kollision geprüften Schwimmspur in Runde 05.
  const spur: Punkt[]=[[204.352102,-1564.402355],[204.460163,-1564.489600],
    [203.960163,-1564.489600],[177.460163,-1537.989600]];
  assert(Math.hypot(spur.at(-1)![0]-ziel[0],spur.at(-1)![1]-ziel[1])<9);
  const wasserMax=[0,0], steilMax=[0,0];
  for(let i=1;i<spur.length;i++){
    const [x0,z0]=spur[i-1],[x1,z1]=spur[i],dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz);
    const anzahl=Math.ceil(l/0.125);
    for(let k=0;k<=anzahl;k++) {
      const x=x0+dx*k/anzahl,z=z0+dz*k/anzahl;
      for(const [j,stufe] of [vorher,nachher].entries()){
        const d=stufe.feld.wasserTiefe(x,z);
        wasserMax[j]=Math.max(wasserMax[j],d);
        if(d>=1.35)continue;
        const h=hoeheAufFlaeche(stufe.feld,x,z);
        steilMax[j]=Math.max(steilMax[j],Math.atan2(hoeheAufFlaeche(stufe.feld,x-1.4*dx/l,z-1.4*dz/l)-h,1.4)*180/Math.PI);
      }
      assert.equal(vorher.feld.hoehe(x,z),nachher.feld.hoehe(x,z));
    }
  }
  assert(wasserMax[0]>1.35&&wasserMax[0]<2.1);
  assert(wasserMax[1]>0.3&&wasserMax[1]<1.35);
  assert(steilMax.every(g=>g<32));
  for (const stufe of [vorher,nachher]) assert.equal(stufe.feld.wasserTiefe(...spur[0]),0);
});

test('Ohne örtliche Daten und bei groben Geländeänderungen bleibt die Probe gesperrt',()=>{
  assert.equal(baueAbsetzbecken({...feld,teiche:[]},welt,ziel).status,'gesperrt');
  const flach=baueAbsetzbecken({...feld,hoehe:()=>vorher.pegel-2},welt,ziel);
  assert.equal(flach.status,'gesperrt');
  if(flach.status==='gesperrt')assert.match(flach.grund,/Uferhebung/);
  const kopie={...welt,gebaeude:[...welt.gebaeude,{...welt.gebaeude[0],
    punkte:[[lat,lon],[lat+0.00001,lon],[lat,lon+0.00001]] as [number,number][]}]};
  const bebaut=baueAbsetzbecken(feld,kopie,ziel);
  assert.equal(bebaut.status,'gesperrt');
  if(bebaut.status==='gesperrt')assert.match(bebaut.grund,/Gebäude/);
});

test('Nur eine validierte Œntal-Messadresse kann den Beckenpegel auswählen',()=>{
  const basis='?region=oental&weltlook=1&messung=1&absetzen=204.352102,-1564.402355,135&zeit=.26';
  assert.equal(leseBeckenmessung(basis+'&beckenprobe=vor','oental'),'vorher');
  assert.equal(leseBeckenmessung(basis+'&beckenprobe=nach','oental'),'nachher');
  assert.equal(leseBeckenmessung(basis,'oental'),undefined);
  assert.equal(leseBeckenmessung(basis+'&beckenprobe=stand','oental'),undefined);
  assert.equal(leseBeckenmessung(basis+'&beckenprobe=vor','fahlmoos'),undefined);
  assert.equal(leseBeckenmessung(basis.replace('region=oental&','')+'&beckenprobe=vor','oental'),undefined);
  assert.equal(leseBeckenmessung(basis.replace('messung=1','messung=0')+'&beckenprobe=nach','oental'),undefined);
  assert.equal(leseBeckenmessung(basis.replace('204.352102,-1564.402355','NaN,0')+'&beckenprobe=nach','oental'),undefined);
  assert.equal(leseBeckenmessung(basis+'&beckenprobe=nach&ziel=stauwehr','oental'),undefined);
  const adresse={pathname:'/',search:basis+'&beckenprobe=nach',hash:''};
  assert.equal(startSuche(adresse,verlaufFuerFortsetzung(undefined,'/'+adresse.search,'')),undefined);
});

test('Nur die Kacheln mit lokaler Beckenüberdeckung werden auf LOD0 festgelegt',()=>{
  const kacheln=baueKachelraster(feld);
  const nah=beckenNahkacheln(kacheln,notwendig);
  assert.equal(nah.size,6);
  assert.deepEqual([...nah].map(k=>[k.ix,k.iz]), [[33,6],[34,6],[33,7],[34,7],[33,8],[34,8]]);
  const [west,nord,ost,sued]=notwendig;
  assert([...nah].every(({mitte:[x,z]})=>x+KACHEL/2>west&&x-KACHEL/2<ost&&z+KACHEL/2>nord&&z-KACHEL/2<sued));
  assert(nah.size < kacheln.length/100);
});

test('Das Wassernetz wartet auf sämtliche lokalen Terrainkacheln',()=>{
  const kacheln=baueKachelraster(feld);
  const nah=beckenNahkacheln(kacheln,notwendig);
  const auswahl=[...nah].map(kachel=>({kachel,lod:0}));
  const gebaut=new Set(auswahl.map(k=>k.kachel));
  assert(beckenBodenBereit(nah,auswahl,k=>gebaut.has(k)));
  const letzte=auswahl.at(-1)!;
  gebaut.delete(letzte.kachel);
  assert(!beckenBodenBereit(nah,auswahl,k=>gebaut.has(k)));
  gebaut.add(letzte.kachel);
  assert(!beckenBodenBereit(nah,[...auswahl.slice(0,-1),auswahl[0]],k=>gebaut.has(k)));
  assert(!beckenBodenBereit(nah,[...auswahl.slice(0,-1),{...letzte,lod:1}],k=>gebaut.has(k)));
});

test('Bestätigte Rast wechselt erst in Beckennähe. Rückkehr liest die bestätigte Stufe.',async()=>{
  const {neueRastschreibung}=await import('../src/spiel/rastschreibung.js');
  const {LEERER_STAND}=await import('../src/spiel/spielstand.js');
  const {adresseFuer}=await import('../src/spiel/region.js');
  const basis={...LEERER_STAND,region:'fahlmoos',regenten:['flussvater']};
  let erlaubt=false;
  let sichtbar: typeof basis=basis, geschrieben: typeof basis=basis;
  const schreibe=neueRastschreibung(async neu=>{
    if(!erlaubt)return false;
    geschrieben=structuredClone(neu);
    return true;
  });
  const optionen={rast:true,schliesstTalwandelAb:true,beiErfolg:(neu:typeof basis)=>{sichtbar=neu;}};
  const nah=naheAmBecken(notwendig,...ziel,60);
  assert(nah);
  await schreibe(basis,optionen);
  assert(!beckenNachRast(false,sichtbar.talwandel===true,nah));
  erlaubt=true;
  const rast=schreibe(basis,optionen);
  assert(!beckenNachRast(false,sichtbar.talwandel===true,nah));
  await rast;
  assert.equal(geschrieben.talwandel,true);
  assert(!beckenNachRast(false,sichtbar.talwandel===true,naheAmBecken(notwendig,0,0,60)));
  assert(beckenNachRast(false,sichtbar.talwandel===true,nah));
  assert(beckenNachRast(true,true,false),'Beim Verlassen bleibt die angewandte Stufe erhalten.');

  const hin=adresseFuer('fahlmoos','?region=oental&beckenprobe=stand');
  const zurueck=adresseFuer('oental',hin);
  assert(!istBeckenSpielprobe(hin,'fahlmoos'));
  assert(istBeckenSpielprobe(zurueck,'oental'),'Bei Rückkehr entfällt der explizite Regionsparameter.');
  assert(!istBeckenSpielprobe(zurueck+'&absetzen=200,-1500','oental'));
  assert(!istBeckenSpielprobe(zurueck+'&zeit=.26','oental'));
  assert(!istBeckenSpielprobe('?region=oental&beckenprobe=nach','oental'));
  const wiederAufgenommen=structuredClone(geschrieben);
  const stufe=wiederAufgenommen.talwandel===true?nachher:vorher;
  assert.equal(stufe.pegel,nachher.pegel);
});

test('Beim Live-Wechsel behalten Nachbarkacheln ihre Positionen und teilen Wasser und Kante',()=>{
  const kacheln=[...beckenNahkacheln(baueKachelraster(feld),notwendig)];
  let nasseGrenzen=0, geaenderteNasswerte=0;
  const netze=kacheln.map(k=>[k,...[vorher,nachher].map(s=>baueKachelGeometrie(s.feld,k,0,0,true,true))] as const);
  try {
    for(const [k,a,b] of netze){
      assert.deepEqual(a.getAttribute('position').array,b.getAttribute('position').array);
      const n=a.getAttribute('nass'), m=b.getAttribute('nass');
      for(let i=0;i<n.count;i++) if(Math.abs(n.getX(i)-m.getX(i))>0.02) geaenderteNasswerte++;
      for(const [l,c,d] of netze){
        const ost=l.ix===k.ix+1&&l.iz===k.iz, sued=l.iz===k.iz+1&&l.ix===k.ix;
        if(!ost&&!sued)continue;
        for(let i=1;i<32;i++){
          const x=k.mitte[0]+(ost?KACHEL/2:i*2-KACHEL/2), z=k.mitte[1]+(sued?KACHEL/2:i*2-KACHEL/2);
          for(const [s,g,h] of [[vorher,a,c],[nachher,b,d]] as const) {
            const an=hoeheImNetz(g,Math.fround(x),Math.fround(z)), gegen=hoeheImNetz(h,Math.fround(x),Math.fround(z));
            assert(an!==undefined&&gegen!==undefined);
            assert(Math.abs(an-gegen)<0.001);
            for(const versatz of [-0.001,0.001]) {
              const tiefe=s.feld.wasserTiefe(x+(ost?versatz:0),z+(sued?versatz:0));
              assert(Math.abs(tiefe-s.feld.wasserTiefe(x,z))<0.005);
            }
            if(s.feld.wasserTiefe(x,z)>0.05)nasseGrenzen++;
          }
        }
      }
    }
  } finally { for(const [,a,b] of netze){a.dispose();b.dispose();} }
  assert(nasseGrenzen>0&&geaenderteNasswerte>0);
});

const fernadresse = '?region=oental&beckenprobe=stand&beckenfern=1';
const fernStufen = (bestaetigt: boolean, nahTrocken = false) =>
  waehleBeckenstufen(entwurf, 'fern', bestaetigt, nahTrocken);

test('Ferne bestätigte Rast wechselt nur Wasser, Tiefenabfrage und die zugehörige Bodennässe', async () => {
  const { TERRAIN_SICHT, WEITE_WEIT } = await import('../src/scenes/sichtweiten.js');
  const { TEPPICH_HALB } = await import('../src/world/grasteppich.js');
  const { neueRastschreibung } = await import('../src/spiel/rastschreibung.js');
  const { LEERER_STAND } = await import('../src/spiel/spielstand.js');
  const schuppen = [440.50, -1237.54] as const; // Außenpunkt D618, 395 m vom Fund.
  const puffer = Math.round(TEPPICH_HALB * 1.5 * WEITE_WEIT) + 8;
  const nahkacheln = beckenNahkacheln(baueKachelraster(feld), notwendig);
  const auswahl = [...nahkacheln].filter(k =>
    Math.hypot(k.mitte[0] - schuppen[0], k.mitte[1] - schuppen[1]) - k.radius <= TERRAIN_SICHT)
    .map(kachel => ({ kachel, lod: 0 }));
  assert.equal(nahkacheln.size, 6);
  assert(beckenBodenBereit(nahkacheln, auswahl, () => true));
  assert(!naheAmBecken(notwendig, ...schuppen, puffer, true));

  let sichtbar = LEERER_STAND;
  const schreibe = neueRastschreibung(async () => true);
  const rast = schreibe({ ...LEERER_STAND, region: 'oental', regenten: ['flussvater'] }, {
    rast: true, schliesstTalwandelAb: true, beiErfolg: stand => { sichtbar = stand; },
  });
  assert.equal(fernStufen(sichtbar.talwandel === true).wasser, vorher);
  await rast;
  const fern = fernStufen(sichtbar.talwandel === true);
  assert.equal(fern.wasser, nachher);
  assert.equal(fern.bewuchs, vorher);
  assert.equal(fern.wasser.spiegelAn(...ziel), nachher.pegel);
  assert.equal(fern.wasser.feld.wasserTiefe(...ziel), nachher.feld.wasserTiefe(...ziel));
  assert.notEqual(fern.wasser.feld.wasserTiefe(...ziel), vorher.feld.wasserTiefe(...ziel));
  assert.equal(waehleBeckenstufen(entwurf, 'nah', true, false).wasser, vorher, 'D618 ohne Schalter');
  assert.equal(fernStufen(true, beckenNachRast(false, true, naheAmBecken(notwendig, ...ziel, puffer, true))).bewuchs, nachher);
  assert.equal(fernStufen(true, beckenNachRast(true, true, false)).bewuchs, nachher, 'Einmaliges Nachziehen');
});

test('Abgebrochene Rast und unbelegte Annäherung behalten beide hohen Stufen', async () => {
  const { neueRastschreibung } = await import('../src/spiel/rastschreibung.js');
  const { LEERER_STAND } = await import('../src/spiel/spielstand.js');
  let bestaetigt = false;
  const schreibe = neueRastschreibung(async () => false);
  await schreibe({ ...LEERER_STAND, regenten: ['flussvater'] }, {
    rast: true, schliesstTalwandelAb: true, beiErfolg: () => { bestaetigt = true; },
  });
  assert.equal(bestaetigt, false);
  assert.equal(beckenNachRast(false, bestaetigt, true), false);
  const beide = fernStufen(bestaetigt, true);
  assert.equal(beide.wasser, vorher);
  assert.equal(beide.bewuchs, vorher);
});

test('Nach Kachelneuaufbau wird direkt die bestätigte Wasserstufe eingehängt', () => {
  const erwartet = beckenNahkacheln(baueKachelraster(feld), notwendig);
  const auswahl = [...erwartet].map(kachel => ({ kachel, lod: 0 }));
  assert(!beckenBodenBereit(erwartet, auswahl.slice(1), () => true));
  const neu = baueAbsetzbecken(feld, welt, ziel);
  assert(neu.status === 'ok');
  const stufe = waehleBeckenstufen(neu, 'fern', true, false);
  assert(beckenBodenBereit(erwartet, auswahl, () => true));
  const netz = stufe.wasser.wasserGeometrie();
  try {
    assert.equal(stufe.wasser, neu.nachher);
    assert(Math.abs(netz.getAttribute('position').getY(0) - nachher.pegel) < 0.001);
    for (let i = 0; i < 120; i++) {
      const phasen = waehleBeckenstufen(neu, 'fern', true, i >= 60);
      assert.equal(phasen.wasser, stufe.wasser, 'Wasser bleibt bei Bewegung und Bewuchswechsel identisch');
      assert.equal(phasen.bewuchs, i < 60 ? neu.vorher : neu.nachher);
    }
  } finally { netz.dispose(); }
});

test('Die Fernprobe endet beim Regionswechsel und liest nach Rückkehr den gespeicherten Zustand', async () => {
  const { adresseFuer } = await import('../src/spiel/region.js');
  assert.equal(leseBeckenSpielmodus(fernadresse, 'oental'), 'fern');
  assert.equal(leseBeckenSpielmodus(fernadresse.replace('beckenfern=1', 'beckenfern=0'), 'oental'), 'nah');
  assert.equal(leseBeckenSpielmodus('?region=oental&beckenfern=1', 'oental'), undefined);
  assert.equal(leseBeckenSpielmodus(fernadresse + '&zeit=.26', 'oental'), undefined);
  const statisch = '?region=oental&weltlook=1&messung=1&absetzen=204,-1564&beckenprobe=vor&beckenfern=1';
  assert.equal(leseBeckenSpielmodus(statisch, 'oental'), undefined);
  assert.equal(leseBeckenmessung(statisch, 'oental'), 'vorher');
  const fahlmoos = adresseFuer('fahlmoos', fernadresse);
  assert.equal(leseBeckenSpielmodus(fahlmoos, 'fahlmoos'), undefined);
  const modus = leseBeckenSpielmodus(adresseFuer('oental', fahlmoos), 'oental');
  assert.equal(modus, 'fern');
  const belegt = structuredClone({ talwandel: true });
  const geladen = waehleBeckenstufen(entwurf, modus, belegt.talwandel, belegt.talwandel);
  assert.equal(geladen.wasser, nachher);
  assert.equal(geladen.bewuchs, nachher);
});

test('Die Ecken des Bewuchsrings werden vor dem Nachziehen berücksichtigt', () => {
  const [west, nord] = notwendig;
  assert(!naheAmBecken(notwendig, west - 75, nord - 75, 80));
  assert(naheAmBecken(notwendig, west - 75, nord - 75, 80, true));
  assert(!naheAmBecken(notwendig, west - 81, nord - 75, 80, true));
});

test('Die Freigabe erfasst Start und Rückkehr mit der geladenen Œntaler Karte', async () => {
  const { adresseFuer, regionAusSuche } = await import('../src/spiel/region.js');
  const { verlaufFuerAnkunft } = await import('../src/spiel/wiederaufnahme.js');
  const { starteSpiel } = await import('../src/start.js');
  for (const suche of ['', '?held=editor', '?region=oental', '?region=OENTAL&weite=1', '?messung=0']) {
    assert(istRegulaeresBecken(suche, regionAusSuche(suche)), suche);
  }
  const hin = adresseFuer('fahlmoos', '');
  const verlauf = verlaufFuerAnkunft({ pathname: '/', search: hin, hash: '' }, {});
  assert.equal(startSuche({ pathname: '/', search: hin, hash: '' }, verlauf), '');
  assert(!istRegulaeresBecken(hin, regionAusSuche(hin)));
  const zurueck = adresseFuer('oental', hin);
  assert.equal(zurueck, '');
  assert(istRegulaeresBecken(zurueck, regionAusSuche(zurueck)));
  assert(!istRegulaeresBecken('', 'fahlmoos'));
  assert(!istRegulaeresBecken('', undefined));
  assert(!istRegulaeresBecken('?region=unbekannt', 'oental'));
  assert(!istRegulaeresBecken('?region=oental&region=fahlmoos', 'oental'));

  const adresse = new URL('http://localhost/');
  let historie: unknown;
  const fortsetzen = (region: string) => starteSpiel(adresse, async () => region, async r => r === 'fahlmoos',
    (pfad, verlauf) => { adresse.href = new URL(pfad, adresse).href; historie = verlauf; },
    async () => {}, undefined, () => historie);
  await fortsetzen('fahlmoos');
  assert.equal(adresse.search, hin);
  assert(!istRegulaeresBecken(adresse.search, regionAusSuche(adresse.search)));
  await fortsetzen('oental');
  assert.equal(adresse.search, zurueck);
  assert(istRegulaeresBecken(adresse.search, regionAusSuche(adresse.search)));
});

test('Mess- und Vergleichsadressen fallen nicht auf das reguläre Becken zurück', () => {
  const gesperrt = [
    '?absetzen=204,-1564', '?kampf=0', '?stimmung=tag', '?kamera=1', '?zeit=.26', '?ansicht=1',
    '?regent=1', '?ziel=stauwehr', '?stube=schuppen', '?messung=1', '?beckenprobe=vor', '?beckenprobe=unbekannt',
    '?beckenfern=1', '?weltlook=0', '?gewaesser=0',
  ];
  for (const suche of gesperrt) assert(!istRegulaeresBecken(suche, 'oental'), suche);
  const statisch = '?region=oental&beckenprobe=vor&absetzen=204,-1564&messung=1&weltlook=1';
  const live = '?region=oental&beckenprobe=stand';
  assert(!istRegulaeresBecken(statisch, 'oental'));
  assert.equal(leseBeckenmessung(statisch, 'oental'), 'vorher');
  assert(!istRegulaeresBecken(live, 'oental'));
  assert.equal(leseBeckenSpielmodus(live, 'oental'), 'nah');
  assert.equal(leseBeckenSpielmodus(live + '&beckenfern=1', 'oental'), 'fern');
});

test('Regulärer Bewuchs bleibt aus dem Hochwasser, trockene Fußlagen folgen dem LOD0', () => {
  const standort = (art: 'laubbaum' | 'findling' | 'blume', x: number, z: number) => ({
    art, position: [x, hoeheAufFlaeche(feld, x, z) + 0.02, z] as [number, number, number],
  });
  assert.equal(beckenPropHoehe(standort('laubbaum', ...ziel), feld, vorher, notwendig), undefined);
  const blumeImBecken = standort('blume', 170.6897907598921, -1555.4083254237282);
  assert(vorher.feld.wasserTiefe(blumeImBecken.position[0], blumeImBecken.position[2]) > 1);
  assert.equal(beckenPropHoehe(blumeImBecken, feld, vorher, notwendig), undefined);
  const findling = standort('findling', ...ziel);
  assert.equal(typeof beckenPropHoehe(findling, feld, vorher, notwendig), 'number');

  const baum = standort('laubbaum', 206.9912738475105, -1526.666053312581);
  assert.equal(beckenPropHoehe(baum, feld, vorher, notwendig), baum.position[1]);
  const ufer = standort('blume', 197.39, -1536.51);
  const [x, y, z] = ufer.position;
  const delta = hoeheAufFlaeche(vorher.feld, x, z) - hoeheAufFlaeche(feld, x, z);
  assert(delta > 0.05 && delta < 0.08);
  assert.equal(beckenPropHoehe(ufer, feld, vorher, notwendig), y + delta);
  const aussen = standort('laubbaum', notwendig[0] - 1, notwendig[1] - 1);
  assert.equal(beckenPropHoehe(aussen, feld, vorher, notwendig), aussen.position[1]);
});

test('Der warme Weltcache und der geladene Spielstand reichen offline für die Rückkehrstufe', async t => {
  const { regionAusSuche, adresseFuer } = await import('../src/spiel/region.js');
  const { ergaenzeStand, LEERER_STAND } = await import('../src/spiel/spielstand.js');
  const { oeffne, verpacke } = await import('../src/spiel/speicherformat.js');

  const cache = new Map<string, Response>();
  for (const [name, wert] of [
    ['__WELTSTAND__', 'becken-offline-test'],
    ['caches', {
      open: async () => ({
        match: async (pfad: string) => cache.get(pfad)?.clone(),
        put: async (pfad: string, antwort: Response) => { cache.set(pfad, antwort.clone()); },
      }),
      keys: async () => ['brachland-welt-becken-offline-test'],
    }],
  ] as const) {
    const vorher = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value: wert, configurable: true });
    t.after(() => {
      if (vorher) Object.defineProperty(globalThis, name, vorher);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  let online = true;
  const netz = t.mock.method(globalThis, 'fetch', async (pfad: RequestInfo | URL) => {
    assert(online, 'Die Rückkehr darf keine neue Weltdatenanfrage auslösen.');
    assert(pfad === '/world/oental.json' || pfad === '/world/fahlmoos.json');
    return new Response(readFileSync('public' + pfad, 'utf8'));
  });
  const { holeWeltdaten } = await import('../src/world/weltladen.js');
  await holeWeltdaten('/world/oental.json');
  await holeWeltdaten('/world/fahlmoos.json');
  online = false;
  const hin = adresseFuer('fahlmoos', '');
  const ausFahlmoos = await holeWeltdaten('/world/fahlmoos.json') as { welt: Parameters<typeof entpackeWelt>[0] };
  assert.deepEqual(entpackeWelt(ausFahlmoos.welt).bbox, Region.parse(lies('content/regions/fahlmoos.json')).bbox);
  assert(!istRegulaeresBecken(hin, regionAusSuche(hin)));
  const suche = adresseFuer('oental', hin);
  const aktiveRegion = regionAusSuche(suche);
  assert(istRegulaeresBecken(suche, aktiveRegion));
  const ausCache = await holeWeltdaten(`/world/${aktiveRegion}.json`) as { welt: Parameters<typeof entpackeWelt>[0] };
  assert.equal(netz.mock.callCount(), 2);
  const wiederGeladen = entpackeWelt(ausCache.welt);
  const offlineRoh = baueHoehenfeld(wiederGeladen, undefined, undefined, region.nahhoehen);
  const offlineFeld = { ...offlineRoh, feldwegrelief: baueFeldwegrelief(wiederGeladen, offlineRoh, ausgebaut, false) };
  const becken = baueAbsetzbecken(offlineFeld, wiederGeladen, ziel);
  assert(becken.status === 'ok');

  for (const talwandel of [undefined, true]) {
    const stand = verpacke({ ...LEERER_STAND, region: aktiveRegion, talwandel }, new Date(0));
    const geladen = oeffne(JSON.parse(JSON.stringify(stand)), ergaenzeStand);
    assert(geladen.art === 'ok');
    const bestaetigt = geladen.huelle.spiel.talwandel === true;
    const stufe = waehleBeckenstufen(becken, 'fern', bestaetigt, bestaetigt);
    assert.equal(stufe.wasser.pegel, talwandel ? nachher.pegel : vorher.pegel);
  }
});
