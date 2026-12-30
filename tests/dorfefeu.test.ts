/** D1701 · Beide Giebelfelder von 506 in der Hauskachel. Alle Längen in m. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Dorfheute } from '../src/data/schema.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen } from '../tools/laibungen.js';
import { CylinderGeometry, ImageLoader, Line3, Matrix4, PerspectiveCamera, ShaderLib, Vector3, Vector4 } from 'three';
import sharp from 'sharp';
import type { Efeupolster, Dorfgruppe } from '../src/world/dorfteil.js';
import massstab from '../content/massstab.json';
import dorf from '../content/dorfheute.json';

Dorfheute.parse(dorf);
const m=dorf.wuchs.giebelefeu;
const blatt=massstab.referenzen.find(r=>r.id==='efeublatt')!;
// Frontalprojektion mit 1-cm-Proben. Öffnungen bleiben Teil der Bruttofläche.
// Eine Probe zählt höchstens einmal, unabhängig von der Zahl überdeckter Blätter.
async function raster(x:number,z:number,nx:number,nz:number,l:number,oben:number,
                      boden:(x:number,z:number)=>number,mitte:number) {
  const {data,info}=await sharp('public/material/efeu-karten-farbe.webp')
    .raw().toBuffer({resolveWithObject:true});
  const tiefe=await sharp('public/material/efeu-karten-normal.webp').extractChannel('alpha').raw().toBuffer();
  const gruen=Array.from({length:256},(_,i)=>((i/255+.055)/1.055)**2.4);
  const k=info.width/2, fuss=(u:number)=>boden(x-nz*u,z+nx*u), unten=fuss(mitte);
  const uBei=(p:Vector3)=>(p.z-z)*nx-(p.x-x)*nz;
  const spalten=Math.round(l*100), zeilen=Math.ceil((oben-unten+.2)*100);
  const bild=new Uint8Array(spalten*zeilen);
  function feld(u0:number,u1:number,y0:number,y1:number,deckt:(u:number,y:number)=>boolean) {
    for(let i=Math.max(0,Math.round(u0*100));i<Math.min(spalten,Math.round(u1*100));i++) {
      const u=(i+.5)/100, grund=fuss(u);
      for(let j=Math.max(0,Math.round((y0-grund)*100));j<Math.round((Math.min(oben,y1)-grund)*100);j++)
        if(deckt(u,grund+(j+.5)/100)) bild[j*spalten+i]=1;
    }
  }
  function karte(p:Efeupolster) {
    const u=uBei(new Vector3(...p.ort)),y=p.ort[1],c=Math.cos(p.winkel),s=Math.sin(p.winkel);
    feld(u-p.breite/2,u+p.breite/2,y-p.hoehe/2,y+p.hoehe/2,(a,b)=>{
      const r=(u-a+p.versatz[0])/p.kante, t=(b-y+p.versatz[1])/p.kante;
      const du=c*r-s*t, dv=s*r+c*t;
      const f=Math.max(0,Math.min(1,(Math.hypot(du,dv)-.42)/.08));
      if(f===1) return false;
      const i=Math.floor((p.kachel%2+.5+du)*k),j=Math.floor((Math.floor(p.kachel/2)+.5-dv)*k);
      const quer=Math.abs((r*p.quer[0]+t*p.quer[1])*p.kante);
      const index=j*info.width+i;
      const blatt=gruen[data[4*index+1]]+.010*(tiefe[index]/255-.25);
      return (!p.lichtung || blatt>=p.lichtung+.012*quer) && (1-f*f*(3-2*f))*data[4*index+3]>=127.5;
    });
  }
  function dreieck(a:Vector3,b:Vector3,c:Vector3) {
    const ua=uBei(a),ub=uBei(b),uc=uBei(c);
    feld(Math.min(ua,ub,uc),Math.max(ua,ub,uc),Math.min(a.y,b.y,c.y),Math.max(a.y,b.y,c.y),(u,y)=>{
      const p=(u-ua)*(b.y-a.y)-(y-a.y)*(ub-ua);
      const q=(u-ub)*(c.y-b.y)-(y-b.y)*(uc-ub);
      const r=(u-uc)*(a.y-c.y)-(y-c.y)*(ua-uc);
      return (p>=0&&q>=0&&r>=0)||(p<=0&&q<=0&&r<=0);
    });
  }
  function umriss() {
    // Außen erreichbare Kanten im 1-cm-Raster. Geschlossene Löcher im Laub
    // zählen nicht zur Länge. Fluten vom Rand mit Vierernachbarschaft.
    const frei=new Uint8Array(bild.length), schlange=new Int32Array(bild.length);
    let anzahl=0, kanten=0;
    function besuche(i:number) {
      if(bild[i]) kanten++;
      else if(!frei[i]) { frei[i]=1; schlange[anzahl++]=i; }
    }
    for(let i=0;i<spalten;i++) { besuche(i); besuche(bild.length-1-i); }
    for(let i=0;i<bild.length;i+=spalten) { besuche(i); besuche(i+spalten-1); }
    for(let k=0;k<anzahl;k++) {
      const i=schlange[k];
      if(i%spalten) besuche(i-1);
      if(i%spalten<spalten-1) besuche(i+1);
      if(i>=spalten) besuche(i-spalten);
      if(i+spalten<bild.length) besuche(i+spalten);
    }
    // Bodenanschluss je Spalte wie bisher. Für waagerechte Reihen die
    // Geländeneigung herausrechnen, damit die Probe am Sturz waagerecht bleibt.
    const versatz=Array.from({length:spalten},(_,i)=>Math.round(100*(unten-fuss((i+.5)/100))));
    const breiten=[];
    let band=0;
    const drittel=[0,0,0];
    for(let j=0;j<zeilen;j++) {
      let breite=0, lauf=0;
      for(let i=0;i<spalten;i++) {
        const da=bild[j*spalten+i];
        breite+=da;
        const h=j+versatz[i];
        lauf=h>=100*m.sockelzoneM && bild[h*spalten+i] ? lauf+1 : 0;
        band=Math.max(band,lauf);
      }
      if(breite) breiten.push(breite);
      const stufe=Math.floor(3*j/(100*(oben-unten)));
      if(stufe<3) drittel[stufe]+=breite/1e4;
    }
    const mittel=breiten.reduce((a,b)=>a+b,0)/breiten.length;
    const streuung=Math.sqrt(breiten.reduce((a,b)=>a+(b-mittel)**2,0)/breiten.length)/mittel;
    return {umfang:kanten/100,streuung,band:band/100,drittel};
  }
  function auswertung() {
    // Halbmeterfelder ab der Mitte des Sockelpfeilers, drei nebeneinander.
    const start=Math.round(100*(mitte-.75));
    const links=Math.ceil(start/50), breite=links+Math.ceil((spalten-start)/50);
    const reihen=Math.ceil(zeilen/50), felder=new Uint16Array(breite*reihen);
    let summe=0,gesamt=0,abstandTraufe=Infinity;
    for(let i=0;i<spalten;i++) {
      const hoehe=Math.round((oben-fuss((i+.5)/100))*100);
      gesamt+=hoehe;
      for(let j=0;j<hoehe;j++) if(bild[j*spalten+i]) {
        summe++;
        abstandTraufe=Math.min(abstandTraufe,(hoehe-j)/100);
        felder[Math.floor(j/50)*breite+links+Math.floor((i-start)/50)]++;
      }
    }
    const sockel=Array.from({length:9},(_,i)=>felder[Math.floor(i/3)*breite+links+i%3]/2500);
    const verbunden=new Set([links+1]);
    // Vierernachbarschaft ab der mittleren Bodenzelle, ab 1 % Blattfläche.
    for(const i of verbunden) {
      for(const j of [i-breite,i+breite,i-1,i+1]) {
        if(Math.abs(i%breite-j%breite)<=1 && felder[j]>=25) verbunden.add(j);
      }
    }
    const zusammen=Array.from(verbunden).reduce((a,i)=>a+felder[i],0)/summe;
    return {...umriss(),abstandTraufe,flaeche:summe/1e4,gesamt:gesamt/1e4,anteil:summe/gesamt,sockel,zusammen};
  }
  return {karte,dreieck,auswertung};
}

// Instanzlisten des Farbdurchgangs. Nur das Laden ins DOM entfällt.
// Die Deckungsprobe oben liest dieselbe WebP-Datei direkt.
async function sichtprobe(haupt:Dorfgruppe) {
  const {dorfsatz}=await import('../src/scenes/Dorfteile.js');
  const lade=ImageLoader.prototype.load;
  ImageLoader.prototype.load=()=>({} as HTMLImageElement);
  let satz:ReturnType<typeof dorfsatz>;
  try { satz=dorfsatz(m=>m); } finally { ImageLoader.prototype.load=lade; }
  const quelle={stand:1,je:new Map([['506',[haupt]]])};
  const kamera=new PerspectiveCamera(55,16/9,.2,200);
  const puffer=satz.alle.find(n=>n.name==='Giebelefeu 506');
  assert.equal(!!puffer,!!haupt.efeu);
  const bei=(d:number,zeit:number)=>{
    kamera.position.set(1363-.88*d,39,405+.47*d);
    kamera.lookAt(1363,39,405);
    satz.aktualisiere(quelle,kamera,zeit);
    if(puffer) {
      assert.ok(puffer.visible && puffer.count<=puffer.instanceMatrix.count);
      assert.equal(puffer.count,haupt.efeu!.karten.length);
      assert.equal(puffer.geometry.index!.count,6);
      assert.equal(puffer.geometry.groups.length,0);
    }
    const aktiv=satz.alle.filter(n=>n.visible && n.count);
    const dreiecke=aktiv.reduce((a,n)=>a+n.count*n.geometry.index!.count/3,0);
    return {aufrufe:aktiv.length,dreiecke};
  };
  const nah=bei(15,0),fern=bei(58,1);
  assert.deepEqual(bei(15,2),nah);
  if(haupt.efeu) {
    assert.equal(nah.dreiecke-fern.dreiecke,11*haupt.efeu.nah.size);
    assert.equal(haupt.efeu.waende.length,2);
    // Material-Hooks prüfen, ohne eine Shaderübersetzung vorzutäuschen.
    let licht=0;
    for(const n of satz.alle) {
      const m=n.material;
      if(Array.isArray(m) || !m.customProgramCacheKey().includes('giebel')) continue;
      const shader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
      m.onBeforeCompile(shader,null!);
      assert.match(shader.fragmentShader,/gegenlicht \+= max/);
      assert.match(shader.fragmentShader,/getHemisphereLightIrradiance/);
      assert.ok(!n.castShadow && n.receiveShadow);
      assert.match(shader.fragmentShader,/indirectDiffuse \+= diffuseColor.rgb \* vec3\(\.132,\.118,\.10\)/);
      assert.match(shader.fragmentShader,/indirectSpecular\+=hemisphereLights/);
      assert.match(shader.fragmentShader,/#define GEGENLICHT/);
      licht++;
      if(n===puffer) {
        assert.deepEqual(m.color.toArray(),dorf.wuchs.giebelefeu.blattton);
        assert.match(shader.fragmentShader,/sampledDiffuseColor.g/);
        assert.ok(shader.fragmentShader.includes('mix('+dorf.wuchs.giebelefeu.tief.toFixed(2)+', 1.0'));
        assert.match(shader.vertexShader,/vNormalMapUv=vMapUv/);
        assert.match(shader.fragmentShader,/length\(vPolster\)/);
      } else {
        const matrix=shader.uniforms.uFelder.value as Matrix4;
        for(const t of haupt.efeu.nah) {
          const {x,y,z,w}=new Vector4(t.ort[0],t.ort[2],0,1).applyMatrix4(matrix);
          assert.ok((x>0 && x<1 && y>0 && y<.25) || (z>0 && z<1 && w>0 && w<.25));
        }
      }
    }
    assert.equal(licht,2);
  }
  satz.freigeben();
  return {nah,fern};
}

async function probe(an:boolean) {
  const spiel=await ladeSpielwelt('oental',an ? 'dorfefeu=1' : '');
  const { DORFEFEU_AN }=await import('../src/world/dorfheute.js');
  assert.equal(DORFEFEU_AN,an);
  const { efeu }=await import('../src/scenes/Mustergarten.js');
  const g=efeu().translate(0,-.5,0), rohr=new CylinderGeometry(.5,.5,1,6);
  const gruppen:Dorfgruppe[]=[];
  const {geo,oeffnungen}=mitOeffnungen(()=>spiel.baueHauskachel([m.haus],undefined,{gruppen}));
  const [haupt]=gruppen;
  assert.ok(geo && haupt.ranklaub);
  const ring=spiel.umrisse(m.haus)[0], boden=spiel.boden.oberflaeche!;
  const loecher=[...oeffnungen.fenster,...oeffnungen.tueren];
  // Aufmaß aus terrain.ts · Giebelfenster ab 92 cm, zwei gleich hohe Geschosse.
  const bank=Math.min(...oeffnungen.fenster.filter(o=>o.breite===1.08).map(o=>o.unten));
  const schwelle=bank-.92+spiel.welt.gebaeude[m.haus].lod2!.t/2;
  assert.ok(Number.isFinite(schwelle));
  const felder=new Map<number,Awaited<ReturnType<typeof raster>>>();
  for(let i=1;i<ring.length;i++) {
    const [x,z]=ring[i-1],[x1,z1]=ring[i],l=Math.hypot(x1-x,z1-z);
    const nx=(z1-z)/l, nz=(x-x1)/l;
    if(nx>-.8 || nz<.4 || l<4) continue;
    const oben=schwelle+spiel.welt.gebaeude[m.haus].lod2!.t/2;
    const mitte=i===7 ? .883 : l/2;
    const r=await raster(x,z,nx,nz,l,oben,boden,mitte);
    felder.set(i,r);
    for(const k of haupt.efeu?.karten??[]) {
      const [a,y,b]=k.ort;
      const d=(a-x)*nx+(b-z)*nz;
      if(Math.abs(d)>.25) continue;
      assert.ok(d>0 && k.kante>=.6 && k.kante<=1.1);
      const u=(b-z)*nx-(a-x)*nz;
      assert.ok(u-k.breite/2>=-1e-8 && u+k.breite/2<=l+1e-8 && y+k.hoehe/2<=oben);
      for(const o of loecher) {
        if(y+k.hoehe/2<o.unten || y-k.hoehe/2>o.oben || Math.abs((a-o.x)*o.nx+(b-o.z)*o.nz)>.3) continue;
        assert.ok(Math.abs((a-o.x)*o.nz-(b-o.z)*o.nx)>=(o.breite+k.breite)/2,'Laibung frei');
      }
      r.karte(k);
    }
  }
  assert.equal(felder.size,2);
  const karten=haupt.efeu?.karten.length??0;
  const sicht=await sichtprobe(haupt);
  assert.equal(!!karten,an);
  let wurzeln=0, haft=0, hang=0, tief=0, hoch=0, vorn=0, dreiecke=0;
  const abstand:number[]=[], spitzen:number[]=[];
  const holz:Line3[]=[];
  const punkt=new Vector3(), pos=g.attributes.position, index=g.index!;
  for(const t of haupt.teile) {
    const laub=t.form==='blatt', netz=laub ? g : rohr;
    assert.ok(laub || t.form==='rohr');
    dreiecke+=netz.index!.count/3;
    const p=new Vector3(...t.ort), y=new Vector3(...t.y), z=new Vector3(...t.z);
    const a=p.clone().addScaledVector(y,-.5), b=p.clone().addScaledVector(y,.5);
    for(let i=1;i<ring.length;i++) {
      const [x0,z0]=ring[i-1], [x1,z1]=ring[i], l=Math.hypot(x1-x0,z1-z0);
      const nx=(z1-z0)/l, nz=(x0-x1)/l;
      if(nx>-.8 || nz<.4 || l<4) continue;
      const d=(q:Vector3)=>(q.x-x0)*nx+(q.z-z0)*nz;
      const u=(p.z-z0)*nx-(p.x-x0)*nz;
      if(u<=0 || u>=l || Math.abs(d(p))>.26) continue;
      vorn+=netz.index!.count/3;
      if(an && !laub && a.y<boden(a.x,a.z)) {
        wurzeln++;
        assert.ok(Math.abs(a.y-boden(a.x,a.z)+m.bodenEinstandM)<1e-8);
      } else if(an) {
        assert.ok(holz.some(h=>h.closestPointToPoint(a,true,punkt).distanceTo(a)<1e-8),'Ansatz auf dem Holz');
      }
      if(!laub) {
        if(!an) continue;
        holz.push(new Line3(a,b));
        if(d(b)<0) {
          haft++;
          assert.ok(Math.abs(z.length()-m.haftwurzelM)<1e-8 && d(a)>0);
        }
        if(y.y<-.2 && d(b)>.12) hang++;
        // Die frei hängende Spitze endet im 5-mm-Spross nach dem Knick.
        if(Math.abs(z.length()-.005)<1e-8) {
          const davor=holz.at(-2)!;
          assert.ok(davor.end.distanceTo(a)<1e-8 && b.y<a.y && a.y<davor.start.y && d(b)>d(a));
          spitzen.push(davor.distance()+y.length());
        }
      } else {
        // Projizierte Dreiecksflächen in m² vor Überdeckung.
        const lage=new Matrix4().makeBasis(new Vector3(...t.x),y,z).setPosition(p);
        const ecken=Array.from({length:pos.count},(_,j)=>new Vector3().fromBufferAttribute(pos,j).applyMatrix4(lage));
        let flaeche=0;
        for(let j=0;j<index.count;j+=3) {
          const a=ecken[index.getX(j)], b=ecken[index.getX(j+1)], c=ecken[index.getX(j+2)];
          felder.get(i)!.dreieck(a,b,c);
          const n=b.clone().sub(a).cross(c.clone().sub(a));
          flaeche+=.5*Math.abs(n.x*nx+n.z*nz);
        }
        const h=p.y-boden(p.x,p.z);
        if(h<m.sockelzoneM) tief+=flaeche;
        if(h>3.5) hoch+=flaeche;
        if(!an) continue;
        const band=p.y>=schwelle-.10 && p.y<=schwelle+.09;
        abstand.push(d(p)-(band ? .07 : 0));
        assert.ok(y.length()>=blatt.min && y.length()<=blatt.max && z.length()<=.070001);
        assert.ok(z.y>0 && z.x*nx+z.z*nz>0 && y.y<0,'Spreite zum Licht, Spitze abwärts');
        for(const q of ecken) {
          assert.ok(d(q)>0,'Blatt vor der Wand');
          if(q.y>=schwelle-.10 && q.y<=schwelle+.09) assert.ok(d(q)>.07,'Balken frei');
          for(const o of loecher) {
            if(q.y<o.unten || q.y>o.oben || Math.abs((q.x-o.x)*o.nx+(q.z-o.z)*o.nz)>.3) continue;
            assert.ok(Math.abs((q.x-o.x)*o.nz-(q.z-o.z)*o.nx)>o.breite/2,'Öffnung frei');
          }
        }
      }
    }
  }
  if(an) {
    dreiecke+=2*karten; vorn+=2*karten;
    assert.equal(wurzeln,4);
    assert.ok(haft>=4*wurzeln && hang>0);
    assert.ok(tief>hoch);
    assert.ok(spitzen.length>4 && spitzen.every(l=>l>=.10 && l<=.40));
    const breiten=haupt.efeu!.karten.filter(k=>k.lichtung).map(k=>2/Math.hypot(...k.quer));
    assert.ok(breiten.length && breiten.every(b=>b>=.05 && b<=.40));
    console.log('Zungen und freie Spitzen in m',Math.min(...breiten),Math.max(...breiten),
      spitzen.length,Math.min(...spitzen),Math.max(...spitzen));
    assert.equal(abstand.length,haupt.efeu!.nah.size);
    console.log('Abstand der Blattmitten in m',Math.min(...abstand),Math.max(...abstand));
    assert.ok(abstand.every(d=>d>=.05 && d<=.15),'5 bis 15 cm vor Wand oder Balken');
  }
  geo.dispose(); rohr.dispose(); g.dispose();
  return {dreiecke,vorn,tief,hoch,karten,sicht,bewuchs:[...felder.values()].map(r=>r.auswertung()),...(an ? {wurzeln,haft,hang} : {})};
}

if(process.argv.includes('--vorher')) console.log(JSON.stringify(await probe(false)));
else {
  const vorher:Awaited<ReturnType<typeof probe>>=JSON.parse(execFileSync(process.execPath,
    ['--import','tsx',fileURLToPath(import.meta.url),'--vorher'],{encoding:'utf8'}).trim().split('\n').at(-1)!);
  const nachher=await probe(true);
  console.log('506 · Bewuchs am Hauptkörper vor Sichtauswahl',JSON.stringify({vorher,nachher}));
  assert.ok(nachher.dreiecke<=1.08*vorher.dreiecke && nachher.vorn<=1.5*vorher.vorn);
  assert.ok(nachher.tief>2*vorher.tief && nachher.hoch>vorher.hoch);
  assert.ok(nachher.dreiecke-vorher.dreiecke<=25000);
  assert.equal(nachher.sicht.nah.aufrufe-vorher.sicht.nah.aufrufe,1);
  // Runde 2, 27.12.2026, vor dem Umbau mit demselben Außenkantenmaß
  // auf den beiden Wandteilen (79 Karten und 599 Einzelblätter).
  const runde2=[49.82,56.68];
  for(const [i,feld] of nachher.bewuchs.entries()) {
    const [unten,mitte,oben]=feld.drittel;
    assert.ok(unten>mitte && mitte>oben,'Von unten nach oben fallende Deckung');
    assert.ok(feld.umfang>=3*runde2[i],'Dreifacher Außenumriss je Pfeiler');
    assert.ok(feld.streuung>=.40,'Variationskoeffizient der bedeckten Breite je cm Höhe');
    assert.ok(feld.band<=.60,'Keine durchgehende Querreihe über 60 cm oberhalb des Sockels');
    assert.ok(feld.abstandTraufe<=.50,'Blätter im letzten halben Meter vor der Traufe');
    assert.ok(feld.anteil>=.20 && feld.anteil<=.30);
    assert.ok(feld.sockel.every(d=>d>=.85),'1,5 m breiter Sockel mit mindestens 85 % Deckung je Feld');
    assert.ok(feld.zusammen>.99,'Deckung vom Boden aus zusammenhängend');
  }
}
