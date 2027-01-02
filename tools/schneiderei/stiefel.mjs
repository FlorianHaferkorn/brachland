/**
 * D1767 · node --import tsx tools/schneiderei/stiefel.mjs [Ausgabeordner] [wirt|brachgaengerin]
 * Der echte Stiefel der Figur im Stand als Auflage für den Hosensaum (hose.py). Bisher fiel der Saum auf eine glatte Röhre
 * am Schaftrand, im Zielbild liegt er vorn auf dem Rist. Ausgabe in Blenderlage: +Z oben, −Y vorn, m im Spielmaß.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as T from 'three';
import { band, verringere } from '../magdteile.mjs';
import { bereit, io, netz, skelett, trenneStiefel, vektor } from './einkleiden.mjs';

/** D1839. Nur am Gangkleid: Die Ösen und Schnürsenkel von duo03 haben
 * eigene geschlossene Netze. Beim Ausdünnen mit dem ganzen Stiefel gingen
 * die Öffnungen verloren. Beide Beschläge bekommen ein eigenes Kontingent,
 * bleiben aber im selben Zeichenaufruf und behalten die Fußgewichte. */
export function besohle(n, roh) {
  const punkt = (a,i) => a.pos.slice(3*i, 3*i+3);
  const wurzel = Array.from({ length: roh.pos.length/3 }, (_, i) => i);
  const finde = i => wurzel[i] === i ? i : (wurzel[i] = finde(wurzel[i]));
  for (let k = 0; k < roh.idx.length; k += 3) {
    const a = finde(roh.idx[k]);
    wurzel[finde(roh.idx[k+1])] = a;
    wurzel[finde(roh.idx[k+2])] = a;
  }
  const teile = new Map(), ort = new Map();
  wurzel.forEach((_, i) => {
    const a = finde(i);
    if (!teile.has(a)) teile.set(a, []);
    teile.get(a).push(i); ort.set(punkt(roh,i).join(), i);
  });
  const art = new Map(), paare = [], laufsohlen = [], kordel = new Map();
  for (const [a, ecken] of teile) {
    const P = ecken.map(i => punkt(roh,i));
    const breite = k => Math.max(...P.map(p => p[k])) - Math.min(...P.map(p => p[k]));
    // D1845. Im Original von duo03 sind Profil, Absatz und
    // Brandsohle jeweils sieben geschlossene Ringe mit UV-Trennkante.
    // Die getrennt ausgedünnten Deckel rissen früher an dieser Kante.
    if (P.every(p => p[1] < .05)) {
      art.set(a, 'Sohle');
      if (ecken.length === 7*53) laufsohlen.push(ecken);
      continue;
    }
    if (P.some(p => p[1] < .06 || p[1] > .16)) continue;
    if (breite(0) < .012 && breite(1) < .012) {
      art.set(a, 'Öse');
      paare.push([0,1,2].map(k => P.reduce((s,p) => s+p[k],0)/P.length));
    } else if (breite(0) > .05 && breite(1) < .025) {
      art.set(a, 'Senkel');
      // Die sechs Ösenpaare geben die vorhandenen Kreuzungen vor.
      // G150 vorn Z. 523–551, eine Pixelbreite statt 4,5 mm.
      for (let j=0;j<P.length;j+=9) {
        const ring = P.slice(j,j+8);
        const mitte = [0,1,2].map(k=>ring.reduce((s,p)=>s+p[k],0)/ring.length);
        for (let t=j;t<j+9 && t<P.length;t++) {
          kordel.set(ecken[t],P[t].map((x,k)=>mitte[k]+.68*(x-mitte[k])));
        }
      }
    }
  }
  if (laufsohlen.length!==6) throw Error('Sohlenringe von duo03 fehlen');
  const detail = i => art.get(finde(i));
  const alt = Array.from({length:n.pos.length/3}, (_,i) => detail(ort.get(punkt(n,i).join())));
  n.idx = n.idx.filter((_,k) => !alt[n.idx[k-k%3]]);
  const benutzt = [...new Set(n.idx)], um = new Map(benutzt.map((i,j) => [i,j])), grund = benutzt.length;
  for (const [k,b] of [['pos',3],['nor',3],['far',3],['gel',4],['gew',4],['uv',2]]) {
    n[k] = benutzt.flatMap(i => n[k].slice(b*i,b*i+b));
  }
  n.idx = n.idx.map(i => um.get(i));
  for (let i = 0; i < grund; i++) {
    const [,,z] = punkt(n,i), kappe = T.MathUtils.smoothstep(-z,.112,.166);
    // D1841. G150, Zeilen 539–576 und Fersenansicht unten
    // rechts. Abrieb an Kappe und Absatz, getrennt vom trockenen Lehm.
    // D1845. 79/60/47 → 62/49/41 in licht-nah, in lineares sRGB
    // umgerechnet. Nur die vorgestoßene Kappe ist blank gescheuert.
    const ton = [.151,.116,.104];
    // Übermalung vorn, Zehenansatz über dem hellen Kappenrand.
    // Zwei flache Biegekehlen hinter der Kappe, Abstand 12 mm,
    // Setzung 1,6 mm Einsenkung bei gestrecktem Standfuß.
    const [x,y] = punkt(n,i), quer=Math.abs(x)-.122;
    const zug=z+.115+.24*quer*quer/.06;
    const falz=Math.exp(-((zug/.004)**2))+.64*Math.exp(-(((zug+.012)/.003)**2));
    const oben=T.MathUtils.smoothstep(y,.045,.067)*Math.max(0,n.nor[3*i+1]);
    n.pos[3*i+1]-=.0016*falz*oben;
    for (let k=0;k<3;k++) n.far[3*i+k]=ton[k]*(1+.82*kappe)*(1-.32*falz*oben);
  }
  function ecke(i,p,norm,farbe) {
    const a = n.pos.length/3;
    n.pos.push(...p); n.nor.push(...norm); n.far.push(...farbe);
    n.uv.push(...roh.uv.slice(2*i,2*i+2));
    n.gel.push(...roh.gel.slice(4*i,4*i+4)); n.gew.push(...roh.gew.slice(4*i,4*i+4));
    return a;
  }
  for (const [typ, ziel, farbe] of [['Öse', 1152, [.105,.079,.049]], ['Senkel', 1080, [.052,.033,.019]]]) {
    const neu = new Map(), teil = verringere({ ...roh, idx: roh.idx.filter(i => detail(i) === typ) }, ziel);
    for (const i of teil.idx) {
      if (!neu.has(i)) neu.set(i,ecke(i, kordel.get(i) ?? punkt(roh,i), roh.nor.slice(3*i,3*i+3), farbe));
      n.idx.push(neu.get(i));
    }
  }
  const V = a => new T.Vector3(...a);
  function flaeche(P, F, farbe, anker) {
    const ab = n.pos.length/3, geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(P.flat(),3));
    geo.setIndex(F.flatMap(([a,b,c,d]) => d == null ? [a,b,c] : [a,b,c,a,c,d]));
    geo.computeVertexNormals();
    P.forEach((p,j) => ecke(anker(p), p, new T.Vector3().fromBufferAttribute(geo.attributes.normal,j).toArray(), farbe));
    for (const i of geo.index.array) n.idx.push(ab+i);
    geo.dispose();
  }
  for (const s of [1,-1]) {
    const leder = wurzel.map((_,i) => i).filter(i => roh.pos[3*i]*s > 0 && !detail(i));
    const nah = p => {
      let a, d = Infinity;
      for (const i of leder) {
        const q = (roh.pos[3*i]-p[0])**2 + (roh.pos[3*i+1]-p[1])**2 + (roh.pos[3*i+2]-p[2])**2;
        if (q < d) { d = q; a = i; }
      }
      return a;
    };
    const [a,b] = paare.filter(p => p[0]*s > 0).sort((a,b) => b[1]-a[1]);
    const knoten = V(a).lerp(V(b),.5).add(new T.Vector3(0,-.011,-.023));
    // G150 Seite, Knoten vor der Zunge, Schleife 12 Bildpunkte tief.
    // Breite und freie Enden wie die Schnürstiefel in bewohnerkleid.mjs.
    for (const seite of [-1,1]) {
      const punkt = (x,y,z) => ({ p: knoten.clone().add(new T.Vector3(x*seite*.77,y,z)).toArray(), n:[0,.5,-.866] });
      const oese = a[0]*seite > b[0]*seite ? a : b;
      const schlaufe = [[0,0,0],[.016,.005,-.011],[.034,.003,-.024],[.043,-.004,-.028],
        [.041,-.012,-.025],[.026,-.014,-.017],[.01,-.006,-.007],[0,0,0]];
      for (const linie of [[{ p:oese, n:[0,0,-1] }, punkt(.014,.007,.008), punkt(0,0,0)],
        schlaufe.map(q => punkt(...q)), [punkt(0,0,0),punkt(.009,-.017,-.014),punkt(.022,-.035,-.03),punkt(.024,-.042,-.051)]]) {
        const g = band(linie, .0031);
        flaeche(g.P,g.F,[.074,.047,.029],nah);
      }
    }
    // Fünf Stollen unter dem Ballen und drei am Absatz, aus dem Profil der
    // Seitenansicht. Außenkontur und Höhen aus der echten Laufsohle.
    const sohle = laufsohlen.flat().map(i=>punkt(roh,i)).filter(p=>p[0]*s>0 && p[1]<.008);
    for (const z of [-.141,-.115,-.089,-.063,-.037,.062,.088,.114]) {
      // Nur der eigentliche Aufstand trägt Stollen. Die alte
      // Rechteckhülle ragte am runden Ballen neben die Laufsohle.
      const lagen = [-.009,-.006,.006,.009].map(d=>{
        const reihe = sohle.filter(p => Math.abs(z+d-p[2]) < .008);
        if(!reihe.length) return null;
        const x0 = Math.min(...reihe.map(p => p[0])), x1 = Math.max(...reihe.map(p => p[0]));
        const y = Math.min(...reihe.map(p => p[1]));
        const einzug = .006 + (Math.abs(d)>.007?.003:0);
        return [x0+einzug,(x0+x1)/2,x1-einzug,y,z+d];
      });
      if(lagen.some(q=>!q || q[2]-q[0]<.025)) continue;
      for(const seite of [0,1]) {
        const P=[],F=[];
        for(const [x0,m,x1,y,z] of lagen){
          const [a,b]=seite?[m+.004,x1]:[x0,m-.004], i=P.length;
          P.push([a,y,z],[b,y,z],[b,.011,z],[a,.011,z]);
          if(i)for(let k=0;k<4;k++){
            const l=(k+1)%4;
            F.push([i-4+k,i-4+l,i+l,i+k]);
          }
        }
        F.push([3,2,1,0],[12,13,14,15]);
        flaeche(P,F,[.018,.013,.009],nah);
      }
    }
    // Die Rahmenkante läuft auf dem Originalring mit. Die Bodenfläche
    // der beiden Aufstände ist wie bisher 6 mm über den Stollen.
    for (const ring of laufsohlen) {
      if (roh.pos[3*ring[0]]*s<0) continue;
      const rahmen = roh.pos[3*ring[0]+1]>.01;
      const reihen = rahmen ? [0,3,5,6] : [0,3,6];
      const P=[], F=[], vor=n.pos.length/3, B=52;
      for (const r of reihen) for(let j=0;j<B;j++){
        const p=punkt(roh,ring[53*r+j]);
        if (!rahmen && !r) p[1]+=.006;
        P.push(p);
      }
      // Die UV-Duplikate an beiden Enden werden zur selben Ecke.
      // Oben und unten quer von linker zu rechter Kante schließen.
      const oben=P.length-B;
      for(let j=0;j<B;j++) {
        const k=(j+1)%B;
        for(let i=0;i<oben;i+=B) F.push([i+j,i+B+j,i+B+k,i+k]);
      }
      for(let i=0;i<B/2;i++) {
        const q=[...new Set([i,i+1,B-1-i,(B-i)%B])];
        F.push(q,q.map(j=>oben+j).reverse());
      }
      if (P[1][0]<P[0][0]) for(const q of F) q.reverse();
      flaeche(P,F,rahmen?[.070,.045,.031]:[.030,.021,.015],nah);
      P.forEach(([x,y,z],i)=>{
        n.uv[2*(vor+i)]=(x+s*y)/.2106;
        n.uv[2*(vor+i)+1]=(z+y)/.2106;
        if(rahmen && Math.floor(i/B)===2) n.far.splice(3*(vor+i),3,.110,.074,.050);
      });
    }
  }
  // G150 Profil: Sohlenlänge 98 px, Kappe etwa 17 px hoch,
  // Absatz frei unter dem 13 px hohen Rahmen. Leisten und Zunge
  // gemeinsam anpassen, damit Ösen und Schnürung aufliegen.
  const weich=T.MathUtils.smoothstep;
  for(let i=0;i<n.pos.length;i+=3){
    const [x,y,z]=n.pos.slice(i,i+3), s=Math.sign(x);
    const mitte=s*(.105+.010*weich(-z,.01,.16));
    const spitze=weich(-z,.12,.174);
    const fessel=weich(y,.064,.125)*(1-weich(y,.15,.19));
    const spann=weich(-z,.006,.09)*weich(y,.028,.072);
    const steg=weich(z,-.042,-.018)*(1-weich(z,.026,.052));
    n.pos[i]=mitte+(x-mitte)*(1-.11*fessel-.11*spitze);
    // Kappenrand aus G150 Z. 550–566. Nur oberhalb der
    // Rahmenkante den Scheitel absenken und die Flanken runden.
    const kappe=weich(-z,.103,.155)*weich(y,.040,.064);
    n.pos[i+1]=y-.010*spann-.005*kappe+.011*steg*(1-weich(y,.008,.042));
    n.pos[i+2]=z+.008*spitze;
  }
  // Die ursprüngliche UV-Insel streckt die Narbung am Spann zu
  // Streifen. Flanken, Kappe und Schaft in ihrer breiten Ebene
  // abwickeln. Gleiche Bindung und Normale an beiden Seiten der Naht.
  const inseln=new Map();
  for(let i=0;i<n.idx.length;i+=3) {
    const f=n.idx.slice(i,i+3);
    if(f.some(j=>j>=grund)) continue;
    const [a,b,c]=f.map(j=>new T.Vector3(...punkt(n,j)));
    const norm=b.sub(a).cross(c.sub(a)).toArray().map(Math.abs);
    const seite=norm.indexOf(Math.max(...norm));
    for(let k=0;k<3;k++){
      const j=f[k], achsen=inseln.get(j)??new Map();
      if(!achsen.has(seite)){
        const e=achsen.size? n.pos.length/3 : j;
        if(e!==j) for(const [name,l] of [['pos',3],['nor',3],['gel',4],['gew',4],['far',3],['uv',2]])
          n[name].push(...n[name].slice(l*j,l*j+l));
        const [x,y,z]=punkt(n,j);
        n.uv[2*e]=(seite===0?z:x)/.2106;
        n.uv[2*e+1]=(seite===1?z:y)/.2106;
        achsen.set(seite,e); inseln.set(j,achsen);
      }
      n.idx[i+k]=achsen.get(seite);
    }
  }
  return n;
}

if (process.argv[1]?.endsWith('/stiefel.mjs')) {
await bereit;
const ziel = process.argv[2] ?? '.cache/schneiderei/wirt-kleid', frau = process.argv[3] === 'brachgaengerin', d = await io.read(`public/figuren/held/${frau ? 'w-waldlaeufer' : 'm-wirt'}-fein.glb`);
if (frau) trenneStiefel(d, netz(d, 'Female_Ranger_Feet'), 'Female_Ranger_Feet', [5]); else trenneStiefel(d, netz(d, 'Magd_Kleid_Feet'));
const rig = await skelett(d, frau ? null : 'wirtSchneider', frau ? 'w' : 'm'), p = netz(d, 'Stiefel_Feet'), a = k => p.getAttribute(k), r = Array.from({ length: a('POSITION').getCount() }, (_, i) => i);
const m = rig.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, k) => [rig.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[k]]).filter(([, w]) => w)));
const P = r.map(i => { const q = m.getVertexPosition(i, new T.Vector3()); return [-q.x, q.z, q.y].map(x => Math.round(x * 1e5) / 1e5); }), I = Array.from(p.getIndices().getArray()), f = [];
// Die Drehung in die Blenderlage spiegelt nicht: Umlauf bleibt.
for (let i = 0; i < I.length; i += 3) f.push([I[i], I[i + 1], I[i + 2]]);
await writeFile(join(ziel, 'stiefel.json'), JSON.stringify({ p: P, f }));
const h = P.map(q => q[2]); console.log('Stiefel', P.length, 'Ecken, Höhe', Math.min(...h), 'bis', Math.max(...h), 'x', Math.min(...P.map(q => q[0])), Math.max(...P.map(q => q[0])), 'y', Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[1])));
}
