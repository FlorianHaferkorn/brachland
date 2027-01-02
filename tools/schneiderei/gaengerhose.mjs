/**
 * D1818 · node --import tsx tools/schneiderei/gaengerhose.mjs <hose-hoch.glb> <koerperordner> <ziel.json.gz>
 * Die in hose.py gefallene Hose der Brachgängerin aus dem Stand in die Bindepose legen, als Kleidungsteil neben Jacke und
 * Schultertuch (Format wie `kleidbau.mjs nach`). Gewichte vom Körper darunter, m im Binderaum, vorn −Z.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as T from 'three';
import { bereit, io, rueckbindung, skelett, vektor } from './einkleiden.mjs';
import { STOFF, Grund, faeden, falle } from '../stofffall.mjs';

const [quelle, ordner, ziel] = process.argv.slice(2), MODELL = 'public/figuren/held/w-waldlaeufer-fein.glb';
/** Rapport der Hosenbahnen in hosenbesatz.py: UV mal diese Länge ergibt Meter im Zuschnitt. */
const RAPPORT = .16;
/** Kleine Aufsätze, die unter Jacke und Hemdschoß hervorschauen. Gürtel, Bund und Garn liegen verdeckt oder tragen im Spielabstand nichts bei. */
const AUFSATZ = /^(Gesäßtasche|Knieflicken)/;
const glatt = (a, b, v) => { const t = T.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Export aus Blender (vorn +Z) in den Figurenraum (vorn −Z): halbe Drehung um die Hochachse. */
const drehe = v => v.set(-v.x, v.y, -v.z);

/** D1845. G150, vorn Z. 310–332. Die freie Paspel reicht am rechten
 * Schenkel quer von Sp. 170 bis 193. Links läuft der Eingriff schräg
 * unter den Jackenschoß. Breite und Doppellage aus hosenbesatz.py,
 * Neigung aus schnittmasse.json. Wie dort ist der Eingriff geschlossen.
 * In der exportierten UV-Karte läuft die Höhe ab RAPPORT nach unten. */
function eingriffe(h, aus, auflagen) {
  const vorn = [];
  h.karte.forEach((feld,i) => {
    if (h.teil[i] || feld.every(([,v])=>v<-.15 || v>.03)) return;
    const [[a,b],[u,v],[x,y]] = feld;
    // Vorder- und Hinterhose haben dieselbe Karte mit umgekehrtem Umlauf.
    const d = (u-a)*(y-b)-(v-b)*(x-a);
    if (d>0) vorn.push({f:h.F[i],a,b,u,v,x,y,d});
  });
  const dicke = .0012;
  for (const [name,seite,[mitte],breite,lang,winkel,lagen] of auflagen) {
    if (!name.startsWith('Eingriff')) continue;
    const quer = seite<0, laenge = quer ? 23*.003107 : lang;
    const schritte = Math.ceil(laenge/.008), karte = new Map();
    const profil = [[-.5,0],[-.32,1],[0,.25],[.32,1],[.5,0]];
    for (let j=0;j<=schritte;j++) for (const [anteil,grat] of profil) {
      const t = (j/schritte-.5)*laenge, w = anteil*breite;
      const u = seite*(mitte+(quer ? t : w*Math.cos(winkel)-t*Math.sin(winkel)));
      const v = -(quer ? .043+w+.13*t : .049+w*Math.sin(winkel)+t*Math.cos(winkel));
      const start = aus.P.length;
      for (const q of vorn) {
        const l = ((u-q.a)*(q.y-q.b)-(v-q.b)*(q.x-q.a))/q.d;
        const r = ((v-q.b)*(q.u-q.a)-(u-q.a)*(q.v-q.b))/q.d;
        if (l<0 || r<0 || l+r>1) continue;
        const [a,b,c] = q.f.map(e=>new T.Vector3(...h.P[e]));
        const n = new T.Triangle(a,b,c).getNormal(new T.Vector3());
        const p = a.multiplyScalar(1-l-r).addScaledVector(b,l).addScaledVector(c,r);
        const g = new Map();
        q.f.forEach((e,k)=>{
          for (const [bein,f] of h.G[e]) g.set(bein,(g.get(bein)??0)+f*[1-l-r,l,r][k]);
        });
        const gew = [...g].sort((a,b)=>b[1]-a[1]).slice(0,4);
        const gesamt = gew.reduce((s,[,f])=>s+f,0);
        aus.G.push(gew.map(([bein,f])=>[bein,f/gesamt]));
        const e = aus.P.length;
        aus.P.push(p.addScaledVector(n,dicke*(.5+lagen*grat)).toArray());
        karte.set(e,[u,v]);
        const bogen = profil.length;
        if (j && anteil>-.5) for (const f of [[e-bogen-1,e-bogen,e],[e-bogen-1,e,e-1]]) {
          // Bei beiden Zuschnitten ist der Vektor längs des Eingriffs
          // auf der Karte nach unten bzw. beim rechten nach links gerichtet.
          const [[x,y],[s,z],[a,b]] = f.map(i=>karte.get(i));
          if ((s-x)*(b-y)<(z-y)*(a-x)) f.reverse();
          aus.F.push(f); aus.karte.push(f.map(i=>karte.get(i))); aus.teil.push(1);
        }
        break;
      }
      assert(aus.P.length===start+1, name+' außerhalb der Vorderhose');
    }
  }
}

/** D1839. Die vier Bahnen von hose.py sind bis in die UV-Karte metrisch. Ab der
 * letzten vollen Wadenreihe schneiden wir Vorder- und Hinterhose neu. Dieselben
 * Indizes an Innen- und Außennaht nähen die Bahnen schon vor dem Fall zusammen.
 * Der Stiefel muss im selben Stand liegen wie der Schnitt (nicht im Binderaum). */
export function hosenfall(h, schuh, hin, nr, traeger) {
  const { hose, umfang } = JSON.parse(readFileSync(new URL('./schnittmasse.json', import.meta.url))).brachgaengerin;
  const namen = new Map(Array.from(nr, ([n, i]) => [i, n]));
  const P = [], G = [], F = [];
  for (let i = 0; i < schuh.pos.length / 3; i++) {
    P.push(schuh.pos.slice(3*i, 3*i+3));
    G.push(schuh.gew.slice(4*i, 4*i+4).map((w, j) => [namen.get(schuh.gel[4*i+j]), w]).filter(([, w]) => w > 0));
  }
  for (let i = 0; i < schuh.idx.length; i += 3) F.push(schuh.idx.slice(i, i+3));
  const leder = hin({ P, G }).P;
  // D1845. Am Knie hatte die nachträgliche Querschnittskorrektur
  // sehr steile Rücksprünge zwischen den Zeilen der Schnittbahn stehen
  // lassen. Vor dem Fall längs der Stoffbahn ausgleichen, über der
  // Kniescheibe nach dem Bildmaß belassen. Gleicher Weg für die Flicken.
  const nachbarn = h.P.map(()=>new Set());
  for(const f of h.F) for(const a of f) for(const b of f) if(a!==b) nachbarn[a].add(b);
  for(let r=0;r<5;r++) h.P=h.P.map((p,i)=>{
    const g=nachbarn[i], w=.45*glatt(.28,.335,p[1])*glatt(.62,.54,p[1]);
    return !w || !g.size ? p : p.map((v,k)=>v+w*[...g].reduce((a,b)=>a+h.P[b][k]-v,0)/g.size);
  });
  // G150 Profil Z. 378–433. Die Kniescheibe steht rund zwei
  // Bildpunkte vor der Flucht des unteren Schenkels. Einzug der
  // auslaufenden Abnäher bis etwa ein Bildpunkt (3,107 mm).
  const vorderbahn = new Map();
  h.karte.forEach((feld,i)=>{
    const [[a,b],[u,v],[x,y]]=feld;
    if (h.teil[i] || (u-a)*(y-b)<=(v-b)*(x-a)) return;
    h.F[i].forEach((e,j)=>vorderbahn.set(e,Math.abs(feld[j][0])));
  });
  for (const [i,u] of vorderbahn) {
    const p=h.P[i], y=p[1];
    if (y<.39 || y>.63) continue;
    const seite = glatt(.125,.208,u)*glatt(.258,.208,u);
    const zug = Math.abs(y-.562-.20*(u-.175));
    const knie = glatt(.39,.488,y)*glatt(.604,.488,y)*glatt(.105,0,Math.abs(u-.119));
    p[2] += .003107*(seite*glatt(.012,0,zug)-2*knie);
  }
  const haut = new Grund();
  if (traeger) haut.dazu(traeger.F,traeger.P.flat());
  const aus = { P: h.P.slice(), G: h.G.slice(), F: [], karte: [], teil: [] };
  const anschluss = -.515, naht = new Map();
  h.F.forEach((f, i) => {
    const uv = h.karte[i];
    if (!h.teil[i] && uv.some(([, y]) => y < anschluss) && f.every(j => h.P[j][1] < .41)) return;
    aus.F.push(f); aus.karte.push(uv); aus.teil.push(h.teil[i]);
    for (let k = 0; k < 3; k++) if (uv[k][1] === anschluss && uv[(k+1)%3][1] === anschluss) naht.set(f[k], f[(k+1)%3]);
  });
  for (const seite of [1, -1]) {
    const ring = [[...naht.keys()].find(i => h.P[i][0] * seite > 0)];
    while (naht.get(ring.at(-1)) !== ring[0]) {
      assert(ring.length < naht.size, 'Wadennaht offen');
      ring.push(naht.get(ring.at(-1)));
    }
    // Oberhalb der Ösen messen. Der Senkelbogen verschob die Schaftmitte
    // auf Saumhöhe um drei Zentimeter nach vorn.
    const oben = ring.map(i => h.P[i]), schaft = leder.filter(p => p[0]*seite > 0 && Math.abs(p[1] - .192) < .012);
    const mitte = (l, k) => (Math.max(...l.map(p => p[k])) + Math.min(...l.map(p => p[k]))) / 2;
    const x = mitte(schaft, 0), z = mitte(schaft, 2), mx = mitte(oben, 0), mz = mitte(oben, 2);
    const flaechen = F.filter(f => f.some(i => leder[i][0]*seite > 0 && leder[i][1] > .1))
      .map(f => f.map(i => new T.Vector3(...leder[i])));
    const zeilen = new Map();
    for (const f of flaechen) {
      const ys = f.map(p => Math.floor(p.y*1000));
      for (let k = Math.min(...ys); k <= Math.max(...ys); k++) {
        if (!zeilen.has(k)) zeilen.set(k, []);
        zeilen.get(k).push(f);
      }
    }
    // Außenhaut einschließlich Zunge, Schnürung und Schaftrand. Der Strahl
    // startet im Schaft, die äußerste Fläche trägt den gefassten Hosenrand.
    const strahl = new T.Ray(), ort = new T.Vector3();
    function auflage(y, dx, dz) {
      if (y > obenAmSchuh) return 0;
      strahl.origin.set(x, y, z); strahl.direction.set(dx, 0, dz).normalize();
      let r = 0;
      for (const [a,b,c] of zeilen.get(Math.floor(y*1000)) ?? []) {
        if (a.y < y && b.y < y && c.y < y || a.y > y && b.y > y && c.y > y) continue;
        if (strahl.intersectTriangle(a,b,c,false,ort)) r = Math.max(r, ort.distanceTo(strahl.origin));
      }
      return r;
    }
    // Nach innen zeigende Laschen, Zungenunterseite und offener Schaft dürfen
    // das Bein nicht in den Schuh ziehen. Der Fall bekommt die äußere Hülle
    // zwischen den echten Schnittebenen statt der nächsten beliebigen Ecke.
    const obenAmSchuh = Math.max(...leder.filter(p => p[0]*seite > 0).map(p => p[1]));
    const grund = { ebene(u,y,w,E,i) {
      const weit = Math.hypot(u-x,w-z), dx = (u-x)/weit, dz = (w-z)/weit;
      const r = auflage(y,dx,dz);
      if (!r) { haut.ebene(u,y,w,E,i); return; }
      E.set([x+dx*r, y, z+dz*r, dx, 0, dz], i);
    } };
    // D1841. G150 vorn, Z. 490–529, Profil Z. 505–526. Die beiden
    // Brüche bei etwa 7 und 19 px über dem Rand weichen je rund 3 px
    // nach außen aus. Für vier solche Wege 12 px Zugabe statt 100 mm.
    // Den Umschlag erst über der Zunge ansetzen, nicht durch die Schnürung
    // ziehen. 3,107 mm je Bildpunkt nach gliedmass.json.
    const mm = .003107, schritte = 32, n = ring.length;
    const laenge = mitte(oben, 1) - hose.schaft + Math.min(hose.mehr, 12*mm);
    const start = [], schnitt = [], halt = [], quad = [], nrNeu = [], uv = [];
    const um = umfang.bein.at(-2)[1], saum = 2 * hose.saum[1], kreis = Math.PI*2;
    // Die angenähte Wadenkante ist ungleich geteilt. Gleiche Stichweite
    // für alle Ecken hätte dort schon vor dem Fall bis zu 60 % Zug erzeugt.
    function bogen(P) {
      const weg = [0];
      P.forEach((p,j) => weg.push(weg.at(-1) + Math.hypot(...p.map((v,k) => P[(j+1)%n][k]-v))));
      return weg.map(v => v/weg.at(-1));
    }
    const anteil = bogen(oben);
    const arg = oben.map(([u,,w], j) => Math.atan2(w-mz, u-mx) + kreis*anteil[j]);
    const richtung = Math.atan2(arg.reduce((s,v) => s+Math.sin(v),0), arg.reduce((s,v) => s+Math.cos(v),0));
    const stoff = { ...STOFF.feldjacke, masse: .4, reib: STOFF.schultertuch.reib, imStand: 0, selbst: .005 };
    function abstand(y, dx, dz) {
      return Math.max(...[-.004,0,.004].map(a=>auflage(y+a,dx,dz))) + stoff.dick;
    }
    const rand = oben.map((_,j) => {
      const a = richtung - kreis*j/n, dx = Math.cos(a), dz = Math.sin(a);
      const y = hose.schaft + .009*seite - .016*dz - .005*seite*dx;
      return { dx, dz, y, r: Math.max(saum/kreis, abstand(y,dx,dz)) };
    });
    // Der doppelte Saum überspannt einzelne Ösen. Einseitig glätten,
    // damit die Auflage nicht wieder durch das Leder sinkt.
    for (let r=0; r<16; r++) {
      const alt = rand.map(p=>p.r);
      rand.forEach((p,j)=>{ p.r = Math.max(p.r, (alt.at(j-1)+alt[(j+1)%n])/2); });
    }
    // Rechts vorn (licht11, Stand x 430, Z. 1900) kippt der
    // letzte Ring über seine Auflage hinaus. Zur Schaftweite zurück,
    // die untere Rundung über die äußere halbe Bahn auslaufen lassen.
    if(seite>0) for(const p of rand)
      p.r=Math.max(abstand(p.y,p.dx,p.dz),p.r-.005*glatt(.35,1,p.dx));
    const unten = rand.map(({dx,dz,y,r})=>[x+dx*r,y,z+dz*r]);
    const teilung = bogen(unten);
    const bahnen = oben.map(([u,y,w],j) => {
      const { dx, dz, y: ende, r } = rand[j];
      // Stützen in Bildpunkten über dem Saum. Der obere Bruch läuft
      // seitlich schräg aus, der untere folgt dem Anstieg über der Zunge.
      const punkt = (h,weite) => [x+dx*weite,ende+mm*h,z+dz*weite];
      const bruch = 19 + 3*dx*seite;
      const bahn = [[u,y,w], [(u+x+dx*um/kreis)/2, (y+ende+mm*34)/2, (w+z+dz*um/kreis)/2],
        punkt(34,um/kreis), punkt(bruch+6,r), punkt(bruch,r+3*mm),
        punkt(12,r), punkt(7,r+3*mm), punkt(3,r+mm), unten[j]];
      return new T.CatmullRomCurve3(bahn.map(p=>new T.Vector3(...p))).getSpacedPoints(schritte);
    });
    for (let i=0; i<=schritte; i++) {
      // Den Schaft bis zur Wulst mit der Weite der 23-cm-Zeile
      // umschließen. Erst den doppelten Rand auf Saumweite einziehen.
      const t = i/schritte, wade = umfang.bein.at(-1)[1];
      const breite = um+(wade-um)*glatt(0,.68,t)+(saum-wade)*glatt(.8,1,t);
      for (let j=0; j<n; j++) {
        const f = anteil[j]+(teilung[j]-anteil[j])*glatt(0,.65,t), a = kreis*f;
        start.push(bahnen[j][i].toArray());
        schnitt.push([breite/kreis*Math.cos(a), -t*laenge, breite/kreis*Math.sin(a)]);
        // Wie D1839 an den vorgelegten Brüchen 85 % Formhalt. Die
        // hängende Bahn bleibt frei. 400 g/m² aus hosenbesatz.py.
        halt.push(!i || i===schritte ? 1 : .85*glatt(.28,.65,t));
        uv.push([breite, anschluss-t*laenge, f]);
        if (i) {
          const m = i*n+j, l = i*n+(j+1)%n;
          quad.push([l-n,m-n,m,l]);
        }
      }
    }
    const gefallen = Float64Array.from(start.flat());
    const info = { F:quad, schnitt, halt, z:start.length };
    falle('Hosenbein '+seite,{info,P:gefallen},grund,stoff,.21);
    // Die D1818-Maßkontrolle bleibt erhalten. Der im Profil gekrümmte
    // Knöchel und die Wadennaht liegen in dieser Standaufnahme nicht
    // übereinander. Die beiden Umrisskanten je Zeile laufen zusätzlich
    // zur Mitte des alten Schnitts, die Tiefenfalten bleiben frei.
    const reihen = [];
    for(let i=0;i<42;i++){
      const y=.12+i*.006;
      const alt=h.P.filter(p=>Math.sign(p[0])===seite && Math.abs(p[1]-y)<.012);
      const neu=start.flatMap((_,k)=>Math.abs(gefallen[3*k+1]-y)<.012?[gefallen[3*k]]:[]);
      if(!alt.length||!neu.length)continue;
      const lo = Math.min(...neu), hi = Math.max(...neu), ziel=mitte(alt,0);
      const mass = umfang.breite.slice().reverse();
      const j = Math.max(1,mass.findIndex(([a])=>a>=y));
      const [a,b]=mass[j-1],[c,d]=mass[j];
      reihen.push([y,(lo+hi)/2,ziel, (b+(d-b)*glatt(a,c,y))/Math.max(.09,hi-lo)]);
    }
    for (let k = 0; k < start.length; k++) {
      if (k < n || halt[k] === 1) continue;
      const p=Array.from(gefallen.subarray(3*k,3*k+3));
      const w=glatt(obenAmSchuh,umfang.bein.at(-2)[0],p[1])*glatt(mitte(oben,1),mitte(oben,1)-.047,p[1]);
      if(w){
        let s=0,d=0;
        for(const [y,m,ziel,f] of reihen){
          const g=Math.exp(-(((p[1]-y)/.012)**2));
          s+=g; d+=g*(ziel+(p[0]-m)*f-p[0]);
        }
        if(s) p[0]+=w*d/s;
      }
      gefallen.set(p, 3*k);
    }
    // Im Lichtvergleich D1841 läuft bei Z. 440–460 ein Grat quer über
    // die Wade. Die freie Bahn längs und quer über die benachbarten
    // Schnittreihen glätten. Zwischen den unteren Wülsten nur
    // hochfrequente Knicke ausgleichen, dann Kontakt und Zug nachlösen.
    for (let r=0;r<4;r++) {
      const vor=gefallen.slice();
      for (let i=1;i<schritte;i++) for (let j=0;j<n;j++) {
        const e=i*n+j, links=i*n+(j+n-1)%n, rechts=i*n+(j+1)%n;
        for (let k=0;k<3;k++) {
          const o=3*e+k;
          const quer=(vor[3*links+k]+vor[3*rechts+k])/2;
          const laengs=(vor[o-3*n]+vor[o+3*n])/2;
          gefallen[o]+=.24*(quer-vor[o])+.45*(laengs-vor[o]);
        }
      }
    }
    // Die Bahn stößt tangential auf die gerundete Falz statt im
    // letzten Stich wieder nach außen zu springen. Danach Zug prüfen.
    if(seite>0) rand.forEach(({dx,dz,r},j)=>{
      for(let i=1;i<=3;i++) {
        const k=3*((schritte-i)*n+j);
        const diff=r-Math.hypot(gefallen[k]-x,gefallen[k+2]-z);
        const zug=Math.max(0,diff)*glatt(.35,1,dx)*glatt(4,1,i);
        gefallen[k]+=zug*dx;
        gefallen[k+2]+=zug*dz;
      }
    });
    // Der Kontakt und die Breitenkorrektur dürfen die Kette nicht erneut
    // auseinanderziehen. Nach D923 in der Ruhelage mit einseitigen
    // Längenschranken nachlösen. Fest sind nur die beiden Anschlussnähte.
    const { I, L } = faeden(quad,schnitt,start.length).zug;
    // Bis 5 % frei, darüber iterieren bis auf 1 % Restfehler
    // bzw. das Doppelte der Ringumlauflänge in beide Richtungen.
    const grenze = 4*n;
    let dehnung = 0;
    for (let r=0; r<=grenze; r++) {
      dehnung = 0;
      for (let i=0; i<L.length; i++) {
        const a = I[2*i], b = I[2*i+1], u = 3*a, v = 3*b;
        const l = Math.hypot(gefallen[v]-gefallen[u],gefallen[v+1]-gefallen[u+1],gefallen[v+2]-gefallen[u+2]);
        dehnung = Math.max(dehnung,l/L[i]);
        if (l<=L[i]*1.05 || r===grenze) continue;
        const wa = Number(halt[a]<1), wb = Number(halt[b]<1);
        if (!wa && !wb) continue;
        const zug = (1-1.05*L[i]/l)/(wa+wb);
        for (let k=0;k<3;k++) {
          const d = (gefallen[v+k]-gefallen[u+k])*zug;
          gefallen[u+k] += wa*d;
          gefallen[v+k] -= wb*d;
        }
      }
      if (r===grenze || r>0 && dehnung<1.06) break;
      for (let k=n; k<schritte*n; k++) {
        const i=3*k, dx=gefallen[i]-x, dz=gefallen[i+2]-z, weit=Math.hypot(dx,dz);
        const min=abstand(gefallen[i+1],dx,dz);
        if (weit<min) { gefallen[i]=x+dx*min/weit; gefallen[i+2]=z+dz*min/weit; }
      }
    }
    console.log('Hosensaum',seite,'größte Fadendehnung nach Kontakt',dehnung.toFixed(3));
    assert(dehnung <= 1.15, 'Mehr als 15 % Zug am Schaft');
    for (let k=0; k<start.length; k++) {
      if (k<n) { nrNeu.push(ring[k]); continue; }
      const p=Array.from(gefallen.subarray(3*k,3*k+3));
      nrNeu.push(aus.P.length); aus.P.push(p);
      // An der Zunge und am Schaft folgt der Saum dem Leder. Zum Knie
      // entlang der Kette in die bisherigen Gewichte überblenden.
      const nah = leder.reduce((best,q,l) => {
        const d = (p[0]-q[0])**2 + (p[1]-q[1])**2 + (p[2]-q[2])**2;
        return d < best[0] ? [d,l] : best;
      }, [Infinity,-1])[1];
      // Den Umschlag nicht einzeln an wechselnde Ösen binden.
      // Mittlere Bindung der benachbarten Schaftpunkte.
      const schaft = new Map();
      for(const [j,l] of leder.entries()) {
        const d=Math.hypot(...l.map((x,k)=>x-p[k]));
        if(d<.032) for(const [b,w] of G[j]) schaft.set(b,(schaft.get(b)??0)+w*(.032-d));
      }
      const summe=[...schaft.values()].reduce((a,b)=>a+b,0);
      const glattG=summe?[...schaft].map(([b,w])=>[b,w/summe]):G[nah];
      const g = glatt(.26,.17,p[1]), gewichte = new Map(glattG.map(([b,w]) => [b,w*g]));
      for (const [b,w] of h.G[ring[k%n]]) gewichte.set(b,(gewichte.get(b) ?? 0) + w*(1-g));
      aus.G.push([...gewichte].filter(([, w]) => w > 0));
    }
    // G150 unten rechts, der umgelegte Rand läuft innen wieder hoch.
    // Saumdicke 3 mm wie am alten Hosenrand, Umschlag 14 mm wie am Tuch.
    for (const [versatz,hoehe,weg] of [[.0004,-.001,.0012],[.0015,-.0015,.0024],[.0026,-.001,.0036],[.003,0,.0048],[.003,.007,.0118],[.003,.014,.0188]]) {
      const beginn = nrNeu.length;
      rand.forEach(({dx,dz},j)=>{
        nrNeu.push(aus.P.length);
        // Anschluss direkt am gerechneten letzten Ring, einschließlich der Zunge.
        const [u,v,w]=aus.P[nrNeu[schritte*n+j]];
        // An der Zunge zieht die äußere Bahn gleich über dem Rand
        // wieder ein. Auch die innere Falz folgt diesem Querschnitt.
        let einzug=versatz;
        if(hoehe>0) {
          for(let e=1;e<=4;e++) {
            const [a,b,c]=aus.P[nrNeu[(schritte-e)*n+j]];
            if(b<=v+hoehe+.004) einzug=Math.max(einzug,versatz+(u-a)*dx+(w-c)*dz);
          }
        }
        aus.P.push([u-dx*einzug, v+hoehe, w-dz*einzug]);
        aus.G.push(aus.G[nrNeu[schritte*n+j]]);
        uv.push([saum,anschluss-laenge-weg,teilung[j]]);
        const m = beginn+j, l = beginn+(j+1)%n;
        quad.push([l-n,m-n,m,l]);
      });
    }
    for (const q of quad) for (const dreieck of [[0,1,2],[0,2,3]]) {
      aus.F.push(dreieck.map(k => nrNeu[q[k]])); aus.teil.push(0);
      aus.karte.push(dreieck.map(k => {
        const [b,y,f] = uv[q[k]];
        return [b*(q[k]%n===0 && (k===0 || k===3) ? 1 : f),y];
      }));
    }
  }
  eingriffe(h,aus,hose.auflagen);
  const da = [...new Set(aus.F.flat())], neu = new Map(da.map((k,i) => [k,i]));
  return { ...aus, P: da.map(i => aus.P[i]), G: da.map(i => aus.G[i]), F: aus.F.map(q => q.map(i => neu.get(i))) };
}

if (process.argv[1]?.endsWith('/gaengerhose.mjs')) {
await bereit;
const punkte = a => Array.from({ length: a.getCount() }, (_, i) => drehe(vektor(a, i)));

// ---- Körper im Stand mit seinen Gewichten, in Zellen von 4 cm.
const haut = (await io.read(join(ordner, 'koerper.glb'))).getRoot().listMeshes()[0].listPrimitives()[0], G = haut.getExtras().gewichte;
const weg = punkte(haut.listTargets()[0].getAttribute('POSITION')), K = punkte(haut.getAttribute('POSITION')).map((p, i) => p.add(weg[i]));
assert.equal(G.length, K.length);
const ZELLE = .04, zellen = new Map(), zelle = p => [p.x, p.y, p.z].map(v => Math.floor(v / ZELLE));
const BEIN = /^(pelvis|spine_01|thigh|calf|foot|ball)/;
K.forEach((p, i) => { if (!G[i].some(([b, w]) => w > .3 && BEIN.test(b))) return; const s = zelle(p).join(); if (!zellen.has(s)) zellen.set(s, []); zellen.get(s).push(i); });
/** Mitte zwischen den Beinen: das Tuch einer Seite folgt unter dem Schritt nie dem anderen Bein. */
const SCHRITT = .8;
function gewichte(p) {
  const [a, b, c] = zelle(p), m = new Map();
  for (let r = 1; r < 6; r++) {
    m.clear(); let summe = 0;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const e of zellen.get([a + i, b + j, c + k].join()) ?? []) {
      const q = K[e], fremd = Math.sign(q.x) !== Math.sign(p.x) ? glatt(SCHRITT + .03, SCHRITT - .05, p.y) : 0;
      const w = Math.exp(-q.distanceToSquared(p) / (2 * .028 ** 2)) * (1 - fremd); if (w < 1e-9) continue;
      summe += w; for (const [n, v] of G[e]) m.set(n, (m.get(n) ?? 0) + w * v);
    }
    if (summe > 1e-5) break;
  }
  const l = [...m].filter(([n]) => !fremdesBein(n, p)).sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, [, w]) => x + w, 0);
  assert(s > 0, 'Kein Körper bei ' + p.toArray()); return l.map(([n, w]) => [n, w / s]).filter(([, w]) => w > 1e-3);
}
const fremdesBein = (n, p) => p.y < SCHRITT - .05 && (n.endsWith('_l') && p.x > 0 || n.endsWith('_r') && p.x < 0);

// ---- Hose: nur die Aussenseite. `SOLIDIFY` hängt die zweite Seite geschlossen hinter die erste, danach folgen die Ränder.
const d = await io.read(quelle), teile = [];
for (const n of d.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) if (n.getName() === 'Hose' || AUFSATZ.test(n.getName())) {
  const I = Array.from(p.getIndices().getArray()), P = punkte(p.getAttribute('POSITION')), N = punkte(p.getAttribute('NORMAL')), uv = Array.from({ length: P.length }, (_, i) => p.getAttribute('TEXCOORD_0').getElement(i, []).map(v => v * RAPPORT));
  teile.push({ name: n.getName(), I, P, N, uv });
}
const hose = teile.find(t => t.name === 'Hose'); assert(hose, 'Hose fehlt');
{
  const { I, P } = hose, z = I.length / 3, mitte = t => P[I[3 * t]].clone().add(P[I[3 * t + 1]]).add(P[I[3 * t + 2]]).divideScalar(3);
  const M = Array.from({ length: z }, (_, t) => mitte(t)), passt = n => { for (let t = 0; t < n; t += Math.max(1, Math.floor(n / 400))) if (M[t].distanceTo(M[t + n]) > .012) return false; return true; };
  let n = Math.floor(z / 2); while (n > z / 3 && !passt(n)) n--; assert(passt(n), 'Zwei Stoffseiten nicht gefunden');
  // Aussen ist die Hälfte, deren Dreiecke von der Beinachse weg zeigen.
  const achse = p => { const s = Math.sign(p.x) || 1, h = K.filter(q => Math.abs(q.y - p.y) < .02 && Math.sign(q.x) === s && Math.abs(q.x) < .25); return h.reduce((a, q) => a.add(q), new T.Vector3()).divideScalar(h.length || 1); };
  let aussen = 0; for (let t = 0; t < n; t += 97) { const [a, b, c] = [0, 1, 2].map(k => P[I[3 * t + k]]), f = b.clone().sub(a).cross(c.clone().sub(a)), r = M[t].clone().sub(achse(M[t])).setY(0); aussen += Math.sign(f.dot(r)); }
  const ab = aussen > 0 ? 0 : n; hose.I = I.slice(3 * ab, 3 * (ab + n)); console.log('Hose', n, 'Dreiecke je Seite von', z, 'aussen', ab ? 'hinten' : 'vorn');
}

/**
 * Beinumfang, Breite und Lage gegen die Studie: Der Fall trifft den Zuschnitt nur auf einige Prozent, links und rechts verschieden, und
 * schnürte das Bein auf 33 cm Höhe bis 23 mm nach innen ein (X-Beine). Je Höhe wird das Tuch um seine Mitte auf Breite und Umfang
 * gezogen und die Mitte neben die Linie Hüfte, Knie, Knöchel gelegt. Oben am Gesäß und am gerafften Saum läuft es aus, die Falten bleiben gerechnet.
 */
const MASS = JSON.parse(readFileSync(new URL('./schnittmasse.json', import.meta.url), 'utf8')).brachgaengerin.umfang, rig = await skelett(await io.read(MODELL), null, 'w');
const tafel = name => { const S = MASS[name].slice().reverse(); return y => { let k = 1; while (k < S.length - 1 && S[k][0] < y) k++; const [a, b] = [S[k - 1], S[k]]; return a[1] + (b[1] - a[1]) * T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1); }; };
const soll = tafel('bein'), breite = tafel('breite'), neben = tafel('mitte');
/** Gelenk im Stand, m. */
const gelenk = n => { const m = rig.ziehe([new T.Vector3().fromArray(rig.gelenke.find(g => g.getName() === n).getWorldTranslation())], [[[n, 1]]]); return m.getVertexPosition(0, new T.Vector3()); };
const beinlinie = s => { const l = ['thigh', 'calf', 'foot'].map(n => gelenk(n + s)); return y => { const [a, b] = y > l[1].y ? [l[0], l[1]] : [l[1], l[2]]; return a.x + (b.x - a.x) * (a.y - y) / (a.y - b.y); }; };
function massband(q) {
  q = q.map(p => [p.x, p.z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = [];
  for (const l of [q, [...q].reverse()]) { const ab = h.length; for (const p of l) { while (h.length > ab + 1 && kreuz(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); }
  return h.reduce((s, p, i) => s + Math.hypot(p[0] - h[(i + 1) % h.length][0], p[1] - h[(i + 1) % h.length][1]), 0);
}
// Drei Läufe: Ein einzelner lässt an engen Stauchfalten einen Rest, weil die Werte über die Höhe geglättet sind.
for (const lauf of [1, 2, 3]) for (const seite of [1, -1]) {
  const linie = beinlinie(seite > 0 ? '_r' : '_l'), da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite), Z = 80, reihen = [], wirkt = y => glatt(.76, .69, y) * glatt(.15, .2, y);
  for (let j = 0; j < Z; j++) {
    const y = j / 100, q = da.filter(p => Math.abs(p.y - y) < .012); if (q.length < 20) { reihen.push(null); continue; }
    const [x0, x1] = [Math.min(...q.map(p => p.x)), Math.max(...q.map(p => p.x))], mx = (x0 + x1) / 2, mz = q.reduce((s, p) => s + p.z, 0) / q.length, kx = T.MathUtils.clamp(breite(y) / (x1 - x0), .78, 1.28); let kz = 1;
    for (let r = 0; r < 12; r++) kz *= (soll(y) / massband(q.map(p => ({ x: p.x * kx, z: p.z * kz })))) ** 1.4; kz = T.MathUtils.clamp(kz, .8, 1.25);
    reihen.push([kx, kz, mx, mz, linie(y) + seite * neben(y) - mx]); if (lauf === 1 && j % 5 === 0 && y > .14 && y < .75) console.log(seite > 0 ? 'rechts' : 'links ', y.toFixed(2), 'Umfang', (100 * massband(q)).toFixed(1), 'soll', (100 * soll(y)).toFixed(1), 'Breite', (1000 * (x1 - x0)).toFixed(0), 'soll', (1000 * breite(y)).toFixed(0), 'Mitte rückt', (1000 * seite * reihen[j][4]).toFixed(0), 'mm nach aussen, Tiefe mal', kz.toFixed(2));
  }
  const weich = y => { const s = [0, 0, 0, 0, 0]; let g = 0; for (let j = 0; j < Z; j++) { if (!reihen[j]) continue; const w = Math.exp(-(((j / 100 - y) / .02) ** 2)); g += w; reihen[j].forEach((v, k) => { s[k] += w * v; }); } return g > 1e-6 ? s.map(v => v / g) : null; };
  for (const teil of teile) for (const p of teil.P) if (Math.sign(p.x) === seite && p.y < .76) { const e = weich(p.y); if (!e) continue; const f = wirkt(p.y); p.x = e[2] + (p.x - e[2]) * (1 + (e[0] - 1) * f) + e[4] * f; p.z = e[3] + (p.z - e[3]) * (1 + (e[1] - 1) * f); }
}

/** Einzelne Falten stehen seitlich bis 13 mm über die Kante der Studie hinaus. Innen- und Außenkante rücken zu neun Zehnteln dorthin, innen nur unterhalb des Schritts, vorn und hinten bleiben die Falten. */
const KANTE = .9;
for (const seite of [1, -1]) {
  const linie = beinlinie(seite > 0 ? '_r' : '_l'), da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite), Z = 160, zug = [];
  for (let j = 0; j < Z; j++) {
    const y = j / 200, q = da.filter(p => Math.abs(p.y - y) < .008).map(p => seite * p.x); if (q.length < 12) { zug.push(null); continue; }
    const m = seite * linie(y) + neben(y), b = breite(y) / 2; zug.push([m - b - Math.min(...q), m + b - Math.max(...q), m, b]);
  }
  const weich = y => { const s = [0, 0, 0, 0]; let g = 0; for (let j = 0; j < Z; j++) { if (!zug[j]) continue; const w = Math.exp(-(((j / 200 - y) / .01) ** 2)); g += w; zug[j].forEach((v, k) => { s[k] += w * v; }); } return g > 1e-6 ? s.map(v => v / g) : null; };
  for (const teil of teile) for (const p of teil.P) if (Math.sign(p.x) === seite && p.y < .7) { const e = weich(p.y); if (!e) continue; const a = T.MathUtils.clamp((seite * p.x - e[2]) / e[3], -1, 1); p.x += seite * KANTE * glatt(.7, .62, p.y) * glatt(.2, .26, p.y) * a * a * (a > 0 ? e[1] : e[0] * glatt(.6, .54, p.y)); }
}

/**
 * Der Saum liegt auf dem Schaft: Die Zugabe staut sich darüber, der Rand rollt auf den letzten 2,5 cm nach innen bis ans Leder. Der Fall lässt ihn
 * als steifes Rohr abstehen, weil der doppelte Umschlag dort seine Form behält.
 */
const LUFT = .003, ROLLE = .026, stiefel = JSON.parse(readFileSync(join(ordner, 'stiefel.json'), 'utf8')).p.map(([x, z, y]) => new T.Vector3(-x, y, z));
for (const seite of [1, -1]) {
  const FACH = 48, da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite && p.y < .26), schaft = stiefel.filter(p => Math.sign(p.x) === seite && p.y > .11), rand = da.filter(p => p.y < .2);
  const [mx, mz] = ['x', 'z'].map(k => (Math.min(...rand.map(p => p[k])) + Math.max(...rand.map(p => p[k]))) / 2), fach = p => ((Math.atan2(p.x - mx, p.z - mz) / (2 * Math.PI) + 1) * FACH) % FACH, weit = p => Math.hypot(p.x - mx, p.z - mz), ring = (f, aus) => Array.from({ length: FACH }, (_, k) => aus(f.filter(p => { const d = Math.abs(fach(p) - k); return Math.min(d, FACH - d) < 1.2; })));
  const tief = ring(da, q => Math.min(...q.map(p => p.y))), stelle = (t, p) => { const f = fach(p), a = Math.floor(f), u = f - a; return t[a % FACH] * (1 - u) + t[(a + 1) % FACH] * u; };
  const leder = ring(schaft, q => q); let bewegt = 0;
  for (const p of da) { const h = p.y - stelle(tief, p), g = glatt(ROLLE, 0, h); if (g <= 0) continue; const q = leder[Math.round(fach(p)) % FACH].filter(s => Math.abs(s.y - p.y) < .014), ziel = Math.max(...q.map(weit)) + LUFT, r = weit(p); if (!q.length || r <= ziel) continue; const f = 1 + (ziel / r - 1) * g; p.x = mx + (p.x - mx) * f; p.z = mz + (p.z - mz) * f; bewegt = Math.max(bewegt, r * (1 - f)); }
  console.log(seite > 0 ? 'rechts' : 'links ', 'Saum', (1000 * Math.min(...tief)).toFixed(0), 'bis', (1000 * Math.max(...tief)).toFixed(0), 'mm, rollt bis', (1000 * bewegt).toFixed(0), 'mm nach innen');
}

/**
 * Stoff folgt dem Knochen nicht wie Haut: Zug verteilt sich über das Tuch. Die Gewichte der nächsten Haut springen am Knie auf 17 mm von einem
 * Knochen zum anderen und im Schritt von Bein zu Bein, dort wurden Dreiecke 84 mm lang. Deshalb laufen sie entlang des Gewebes aus, nicht durch die Luft.
 */
const LAEUFE = 100;
function verteilt(W, F) {
  const nachbar = W.map(() => new Set()); for (const q of F) for (let k = 0; k < 3; k++) { nachbar[q[k]].add(q[(k + 1) % 3]); nachbar[q[(k + 1) % 3]].add(q[k]); }
  const namen = [...new Set(W.flatMap(g => g.map(([n]) => n)))], B = namen.length, nr = new Map(namen.map((n, i) => [n, i])), N = nachbar.map(s => [...s]); let a = new Float64Array(W.length * B), b = new Float64Array(a.length);
  W.forEach((g, i) => { for (const [n, w] of g) a[i * B + nr.get(n)] = w; });
  for (let l = 0; l < LAEUFE; l++) { for (let i = 0; i < W.length; i++) for (let k = 0; k < B; k++) { let s = 0; for (const j of N[i]) s += a[j * B + k]; b[i * B + k] = .4 * a[i * B + k] + .6 * s / N[i].length; } [a, b] = [b, a]; }
  return W.map((_, i) => { const g = namen.map((n, k) => [n, a[i * B + k]]).sort((x, y) => y[1] - x[1]).slice(0, 4).filter(([, w]) => w > 1e-3), s = g.reduce((x, [, w]) => x + w, 0); return g.map(([n, w]) => [n, w / s]); });
}
let tuch; teile.sort((a, b) => (b === hose) - (a === hose));

const aus = { P: [], F: [], G: [], karte: [], teil: [] };
for (const t of teile) {
  // Harte Kanten liegen doppelt im Netz, jeder Ort bekommt eine Ecke. Die Bildorte bleiben je Dreieckecke.
  const nr = new Map(), von = [], ecke = t.P.map((p, i) => { const s = p.toArray().map(v => Math.round(v * 2e5)).join(); if (!nr.has(s)) { nr.set(s, von.length); von.push(i); } return nr.get(s); });
  const F = []; for (let k = 0; k < t.I.length; k += 3) { const q = [t.I[k], t.I[k + 1], t.I[k + 2]]; if (new Set(q.map(i => ecke[i])).size === 3) F.push(q); }
  const da = [...new Set(F.flat().map(i => ecke[i]))], neu = new Map(da.map((e, i) => [e, i])), P = da.map(e => t.P[von[e]]);
  // Aufgesetzte Taschen folgen dem Tuch, auf dem sie sitzen.
  const W = t === hose ? verteilt(P.map(gewichte), F.map(q => q.map(i => neu.get(ecke[i])))) : P.map(p => tuch.W[tuch.P.reduce((b, q, i) => { const d = q.distanceToSquared(p); return d < b[0] ? [d, i] : b; }, [9, 0])[1]]);
  if (t === hose) tuch = { P, W };
  const { bindung } = rueckbindung(rig, P, da.map(e => t.N[von[e]].normalize()), W), start = aus.P.length;
  aus.P.push(...bindung.map(p => p.toArray().map(v => Math.round(v * 1e5) / 1e5))); aus.G.push(...W.map(g => g.map(([b, w]) => [b, Math.round(w * 1e4) / 1e4])));
  const versatz = teile.indexOf(t) * 3; // Jedes Teil eigene Bildinsel
  for (const q of F) { aus.F.push(q.map(i => start + neu.get(ecke[i]))); aus.karte.push(q.map(i => t.uv[i].map((v, k) => Math.round((v + (k ? 0 : versatz)) * 1e4) / 1e4))); aus.teil.push(t.name === 'Hose' ? 0 : 1); }
  console.log(t.name, P.length, 'Ecken', F.length, 'Dreiecke, Höhe', Math.min(...bindung.map(p => p.y)).toFixed(3), 'bis', Math.max(...bindung.map(p => p.y)).toFixed(3));
}
const roh = gzipSync(JSON.stringify(aus), { level: 9 }); writeFileSync(ziel, roh); console.log(ziel, (roh.length / 1024).toFixed(0), 'KB');
}
