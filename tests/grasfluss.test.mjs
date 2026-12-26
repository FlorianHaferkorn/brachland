/** D1535. Prüft die erzeugten Teppiche und Bodenattribute ohne Bildausgabe.
 * Die Schalter werden beim Modulstart gelesen, daher je Kombination ein Prozess. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { BLATT_GLSL, BLATTHANG, BLATTFREI, MITTELANTEIL, WURZELANTEIL, RISPE_GLSL, halmmittel,
  ADERMITTEL, NAHANTEIL, NARBENMITTEL, WIESENBILD_GLSL, FLECK, WUCHSZONE,
  grasprofil, grasprofilGlsl, grasring, zonenende } from '../src/world/grasfluss.ts';

const modus = process.argv[2] ?? '';
const fluss = modus === 'fluss' || modus === 'beide', fern = modus === 'fern' || modus === 'beide';
const adresse = new URL('http://localhost/?weltlook=1');
if (fluss) adresse.searchParams.set('grasfluss', '1');
if (fern) adresse.searchParams.set('grasfern', '1');
Object.defineProperty(globalThis, 'location', { value: adresse });
const { GRASFLUSS_AN, GRASFERN_AN } = await import('../src/world/echt.ts');
assert.equal(GRASFLUSS_AN, fluss);
assert.equal(GRASFERN_AN, fern);
const { STIMMUNG } = await import('../src/world/stimmung.ts');
const { mitTallicht } = await import('../src/world/milbingerlicht.ts');
const { himmelslicht } = await import('../src/world/sonnenlauf.ts');
const { baueGrasteppich } = await import('../src/world/grasteppich.ts');
const { baueKachelGeometrie, baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.ts');
const { baueBodenMaterial, grasZeit, grasMitte } = await import('../src/world/bodenmaterial.ts');
const { baueGrasspitzen } = await import('../src/world/grasspitzen.ts');
const shader = material => {
  const s = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(s, {});
  return s;
};
const { BIOM_FARBE } = await import('../src/world/terrain.ts');
const feld = { hoehe: (x, z) => x * .02 + z * .03, biom: () => 'wiese', nass: () => .1,
  wasserTiefe: () => 0, bodenfarbe: (_x, _z, f) => f.set(BIOM_FARBE.wiese) };
const weich = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
// D1461. Der alte Faktor verkleinerte beide Achsen zugleich.
const vorherigerRand = (halb, innen, d) => innen
  ? weich(13.5, 29.4, d) * (1 - weich(50.4, 70.6, d))
  : 1 - weich(.45 * halb, Number((halb * .98).toFixed(1)), d);
const nahprobe = [];
const ringe = [[8, 0, 1, .265], [30, 0, 1, .38], [72, 30, 3, .81]].map(([halb, innen, texel, alt]) => {
  const regel = halb >= 30 && grasring(halb, innen);
  const wechsel = fluss && !!regel;
  const bau = baueGrasteppich(feld, () => false, 1, halb, .2, innen, texel, undefined, undefined, false, false, undefined, true);
  const s = shader(bau.mesh.children[0].material), u = s.uniforms;
  if (regel) assert.equal(s.vertexShader.includes(grasprofilGlsl(regel)), wechsel);
  assert.equal(bau.mesh.children[0].geometry.index.count / 3, wechsel && innen ? 4 : 8);
  assert.equal(u.uRaster.value.z, wechsel && innen ? 1.08 : alt);
  assert.equal(s.vertexShader.includes(WIESENBILD_GLSL), (fluss || fern) && innen > 0);
  assert.equal(s.fragmentShader.includes('float zeichnung ='), (fluss || fern) && innen > 0);
  if (!innen) {
    for (const text of ['narbenWurzelton(narbeAmHalm(ort))', 'mix(.66, 1.12', 'vQ = smoothstep(2., 15., abst)'])
      assert.ok(s.vertexShader.includes(text));
    assert.ok(s.fragmentShader.includes('diffuseColor.rgb *= halme.rgb / max(.002,halme.a)'));
    assert.equal(s.vertexShader.includes('float uebergabe = smoothstep(12., 20., abst)'), halb === 30 && (fluss || fern));
  }
  if (!wechsel) {
    assert.ok(s.vertexShader.includes('float da = step(h3, dicht) * rand;'));
    assert.equal(u.uFeld.value.image.width, 2 * Math.ceil((halb + 4) / texel));
  }
  bau.ziehNach(0, 0);
  if (!innen || (!fluss && !fern)) assert.deepEqual(u.uTon.value.image.data.slice(0, 3), new Float32Array(new THREE.Color(BIOM_FARBE.wiese).toArray()));
  if (!innen) {
    // Gleiche Feld- und Tontexel im Schutzkreis auch bei größerem Puffer.
    // Der niedrige Bestand behält zusätzlich das gesamte Shaderpaar.
    if (halb < 30) nahprobe.push(s.vertexShader, s.fragmentShader);
    const n = u.uFeld.value.image.width;
    for (const textur of [u.uFeld,u.uTon]) {
      const daten = textur.value.image.data;
      for (let z = -12; z < 12; z++) {
        const start = 4*((n/2+z)*n + n/2-12);
        nahprobe.push(Buffer.from(daten.buffer,daten.byteOffset+4*start,24*4*4).toString('base64'));
      }
    }
  }
  if (fluss) {
    // Nach einer einzigen Zeile sind Texturen, Ursprung und Raster noch alt.
    const schritt = regel ? regel.nachziehen : 4;
    const bild = () => [u.uFeld.value.image.data, u.uTon.value.image.data, u.uRaster.value.clone(), u.uFeldUrsprung.value.clone()];
    const vorher = bild(), kopie = vorher.slice(0, 2).map(d => d.slice());
    bau.ziehNach(schritt, 0, -Infinity);
    assert.deepEqual(bild(), vorher);
    assert.deepEqual(bild().slice(0, 2), kopie);
    bau.ziehNach(schritt, 0);
    assert.notEqual(bild()[0], vorher[0]);
    // Rückweg und Gegenrichtung einschließlich negativer Texelgrenzen.
    for (const x of [0, -schritt, 0]) bau.ziehNach(x, 0);
    assert.deepEqual(bild().slice(0, 2), kopie);
    assert.deepEqual(bild().slice(2), vorher.slice(2));
  }
  if (wechsel) {
    const radius = zonenende(regel.aus) + regel.reserve;
    const halbe = Math.min(...bau.mesh.children.map(t => t.geometry.getAttribute('aFenster')?.getX(0)
      ?? t.geometry.getAttribute('aZelle').getX(0)));
    assert.ok(Number.isInteger(halbe + Math.ceil(2 * halb / regel.abstand) / 2), 'Wurzeln um eine halbe Zelle versetzt');
    assert.ok(-halbe * regel.abstand >= radius + .5 * regel.abstand - 1e-6);
    assert.ok(u.uFeld.value.image.width / 2 * texel >= radius + 1.5 * texel - 1e-6);
    for (let k = 0; k <= 64; k++) {
      let vor = grasprofil(regel, 0, k / 64);
      for (let i = 1; i <= 1100; i++) {
        const jetzt = grasprofil(regel, i / 10, k / 64);
        // Feste Wurzeln und identische Atlaswahl. Selbst für das ungünstigste
        // Los muss jede Achse den alten Faktor erreichen. Normierung je Raster.
        const vorher = vorherigerRand(halb, innen, i / 10);
        assert.ok(jetzt.hoehe >= vorher - 1e-8 && jetzt.breite / regel.faktor >= vorher - 1e-8);
        if (i <= 120) {
          assert.equal(jetzt.hoehe, vorher);
          assert.equal(jetzt.breite, vorher);
        }
        assert.ok(Math.abs(jetzt.hoehe - vor.hoehe) <= .1 * 2 / 6 + 1e-8);
        assert.ok(Math.abs(jetzt.deckung - vor.deckung) * alt ** 2 <= .025001);
        assert.ok(Math.abs(jetzt.breite - vor.breite) < .04);
        vor = jetzt;
      }
      assert.equal(vor.hoehe, 0);
      assert.equal(vor.breite, 0);
    }
  }
  if (wechsel && innen) {
    const voll = grasprofil(regel,40,.5);
    assert.ok(Math.abs(voll.deckung * alt**2 - 1) < 1e-8);
    assert.ok((alt / regel.abstand)**2 * bau.mesh.children[0].geometry.index.count/24 < .29);
  }
  return { halb, innen, regel, bau, texel, u, alt };
});

// GLSL-Gegenrechnung für die ortsfeste Zeichnung, ohne Dunst bei mittlerer Böe.
const bruch = x => x - Math.floor(x);
function saat(x,z) {
  const a = bruch(x * 123.34), b = bruch(z * 456.21);
  const c = a * (a + 45.32) + b * (b + 45.32);
  return bruch((a + c) * (b + c));
}
const mix = THREE.MathUtils.lerp;
function rauschen(x,z) {
  const a = Math.floor(x), b = Math.floor(z);
  const zeile = j => mix(saat(a,j),saat(a+1,j),weich(0,1,x-a));
  return mix(zeile(b),zeile(b+1),weich(0,1,z-b)) - .5;
}
const filter = (x,z,a,b) => 1 - weich(.25,.5,Math.max(x/a,z/b));
function muster(x,z,d,dx=0,dz=0,hx=1,hz=0) {
  const [a,b] = WUCHSZONE, p = x/5, q = z/5;
  const zug = rauschen(x/a,z/b) * filter(dx,dz,a,b);
  const quer = (.5*rauschen(p,q) + .25*(rauschen(p-hx*.3,q-hz*.3)+rauschen(p+hx*.3,q+hz*.3))) * filter(dx,dz,5,5);
  return 1 + mix(.5,1,weich(40,90,d)) * (.28*zug + .08*quer*(1-weich(-.25,.25,zug)));
}

if (fluss || fern) {
  // D1541. Unabhängige Rechnung aus der echten Alpha-Kette. Je Farbkanal
  // werden die D1461-Werte der drei Höhenstufen linear interpoliert.
  const { default: sharp } = await import('sharp');
  const { setzeHorstMips } = await import('../src/world/alphamips.ts');
  const { HORST_SCHWELLE } = await import('../src/world/grashorst.ts');
  const atlas = new THREE.DataTexture();
  const { data, info } = await sharp('public/material/wiesengras.webp').raw().toBuffer({ resolveWithObject: true });
  setzeHorstMips(atlas, data, info.width, info.height, 7);
  const linear = Array.from({length:256}, (_,i) => new THREE.Color(i/255,0,0).convertSRGBToLinear().r);
  const narbe = await sharp('public/material/grasnarbe-farbe.webp').removeAlpha().raw().toBuffer();
  const scan = [0,0,0];
  for (let i=0; i<narbe.length; i++) scan[i%3] += linear[narbe[i]] * 3 / narbe.length;
  scan.forEach((v,i) => assert.ok(Math.abs(v-NARBENMITTEL[i]) < .00001));
  assert.equal(NAHANTEIL, weich(2,15,8));
  assert.equal(MITTELANTEIL, weich(2,15,12));
  assert.equal(WURZELANTEIL, 1-weich(8,14,12));

  const hell = c => .2126*c[0] + .7152*c[1] + .0722*c[2];
  function horst({ data, width, height }, art, grund, trocken, nass, dicht, meter = 8) {
    const rgb = [0,0,0], durch = [0,0,0], q = weich(2,15,meter), seite = height/2;
    let n=0, ader=0, frei=0;
    const blatt = rgb.map((_,i) => mix([1.02,1.10,1.01][i],[1.20,1.12,.91][i],trocken)*1.01);
    const unten = grund.map((v,i) => mix(v, mix(mix([.063,.126,.028][i],[.152,.231,.054][i],.5),
      [.134,.155,.044][i],trocken*.36), .31));
    for (let y=0;y<seite;y++) for (let x=0;x<seite;x++) {
      const k=4*((y+(art>>1)*seite)*width + x+(art%2)*seite), alpha=data[k+3]/255;
      if (alpha < HORST_SCHWELLE) continue;
      const t=1-(y+.5)/seite, fuss=Math.max(0,1-2*t), oben=Math.max(0,2*t-1);
      const licht=.66*fuss + (1-fuss-oben)*mix(.66,1.12,weich(.02,.7,.5)) + oben*1.12;
      const farbe=blatt.map((v,i) => v * (1.10*licht-.132*fuss) * linear[data[k+i]]/alpha);
      const struktur = mix(1,THREE.MathUtils.clamp(hell(farbe)/.13,.52,1.55),.66);
      const wurzel = (.1+.45*(1-weich(.18,.88,dicht)))*fuss;
      for (let i=0;i<3;i++) {
        const kontakt = .76*(1-weich(8,14,meter))*(1-nass)*fuss*(scan[i]*[1.09,1.23,1.16][i]-.66*unten[i]);
        const ton = mix(farbe[i],(unten[i]*licht+kontakt)*struktur,mix(.62*q,1,wurzel))
          * mix([1.08,1.04,.92][i],[1.30,1.27,1.02][i],q);
        rgb[i] += ton;
        durch[i] += ton * (1-wurzel);
      }
      frei += 1-wurzel;
      ader += THREE.MathUtils.clamp((.2126*linear[data[k]]+.7152*linear[data[k+1]]+.0722*linear[data[k+2]])/alpha/.13-1,-.72,.85);
      n++;
    }
    assert.ok(n>0 && n<seite**2);
    return { alpha:n/seite**2, rgb:rgb.map(v=>v/n), durch:durch.map(v=>v/n), ader:ader/n, frei:frei/n };
  }

  // D1541. Diffuse Strahldichte vor Tonwertkurve und Dunst. Talweg aus
  // strecken.mjs, Licht wie in RegionsSzene. Schattenanteile und Anstiege
  // in m/m sind Prüffälle, keine aus den JPEGs geschätzten Normalen.
  const lauf = himmelslicht(.26);
  const licht = mitTallicht({ ...STIMMUNG.daemmerung, sonnenstand: lauf.stand });
  const rgb = c => new THREE.Color(c).toArray();
  const oben = rgb(licht.umgebung), unten = rgb(licht.hemiBoden), sonne = rgb(licht.sonne);
  const richtung = new THREE.Vector3(...lauf.stand).normalize();
  const gegen = Math.max(0, new THREE.Vector3(44,0,12).normalize().dot(richtung));
  function beleuchtet(farbe, gx, gz, neigung, frei, schatten, sicht) {
    const n = new THREE.Vector3(-gx*neigung,1,-gz*neigung).normalize();
    const einfall = Math.max(0,n.dot(richtung)) * licht.sonneStaerke * lauf.staerke * (1-licht.schatten*schatten);
    return farbe.map((wert,j) => wert/Math.PI * (sonne[j]*einfall*(.90+.75*gegen**2*(frei[j] ?? frei))
      + mix(unten[j],oben[j],.5+.5*n.y)*licht.umgebungStaerke*.92*sicht));
  }
  const fernshader = shader(ringe[2].bau.mesh.children[0].material);
  const mittenshader = shader(ringe[1].bau.mesh.children[0].material);
  assert.ok(mittenshader.vertexShader.includes('vec2(-.8), vec2(.8)) * .64'));
  assert.ok(mittenshader.vertexShader.includes(`, ${MITTELANTEIL}, wiesenanteil)`));
  assert.ok(mittenshader.vertexShader.includes(`${WURZELANTEIL} - rest`));
  assert.ok(fernshader.vertexShader.includes(BLATT_GLSL));
  assert.ok(fernshader.vertexShader.includes('neigung = blattHang(-hanggradient)'));
  assert.ok(fernshader.vertexShader.includes('(.10 + .45 * luecke) * (1. - 2. * y)'));
  assert.ok(fernshader.vertexShader.includes('smoothstep(16., 50., abst)'));
  assert.equal(fernshader.fragmentShader.includes('textureGrad(uKarte, uv'),fluss);
  for (const s of [mittenshader,fernshader]) {
    assert.ok(s.fragmentShader.includes('reflectedLight.indirectDiffuse *= .92'));
    assert.ok(s.fragmentShader.includes('.90 + .75 * gegenlicht * gegenlicht'));
  }
  assert.ok(fernshader.fragmentShader.includes('(1. - max(0., vHalmY))'));
  assert.ok(mittenshader.fragmentShader.includes('(1. - vHalmY)'));
  function pruefeLicht(mitte, karte, grund, stufe, frei, durch, vorher) {
    for (const [gx,gz] of [[-.25,.28],[-.15,.28],[0,0],[.18,.25]]) {
      for (const [schatten,sicht] of [[0,1],[.5,.7],[1,.45]]) {
        const strahl = (ton,hang,frei) => beleuchtet(ton,gx,gz,hang,frei,schatten,sicht);
        const soll = strahl(mitte,.64,durch);
        const weit = strahl(karte,BLATTHANG,frei);
        const luecke = strahl(grund,BLATTHANG,BLATTFREI);
        // Negativkontrolle mit der früheren Referenz, voller Hangneigung
        // und Durchlicht bis zum Fuß. Das Rot-Grün-Verhältnis muss ausreißen.
        if (vorher && gx===-.25 && schatten===0) {
          const alt = strahl(vorher,1,1);
          assert.ok(alt[0]/alt[1] > 1.05*soll[0]/soll[1]);
        }
        // Anteil der vom ersten sichtbaren Horst verdeckten Bodenfläche.
        for (const deckung of fern ? [0,.5,1] : [1]) {
          const ist = weit.map((v,j) => mix(luecke[j],v,deckung));
          const delta = ist.map((v,j)=>v/soll[j]-1);
          const farbton = (ist[0]/ist[1])/(soll[0]/soll[1])-1;
          assert.ok(delta.every(d=>Math.abs(d)<=.12) && Math.abs(farbton)<=.05,
            JSON.stringify({stufe,gx,gz,schatten,sicht,deckung,delta,farbton}));
        }
      }
    }
  }

  // Dieselben Weltpunkte auf dem 1-m- und 3-m-Gitter (Texelmitten).
  // 15° Blick unter die Waagerechte, zwei gedrehte Karten je Horst.
  // Getrennte Proben vor und nach der Beleuchtung, jeweils ohne Dunst.
  const probe = (r,x,z) => {
    const n=r.u.uFeld.value.image.width, ort=r.u.uFeldUrsprung.value;
    const k=4*(Math.floor((z-ort.y)/r.texel)*n+Math.floor((x-ort.x)/r.texel));
    return { feld:r.u.uFeld.value.image.data.slice(k,k+4), ton:r.u.uTon.value.image.data.slice(k,k+4) };
  };
  for (const biom of ['wiese','siedlung']) {
    const grund = new THREE.Color(BIOM_FARBE[biom]).toArray();
    const ort = { ...feld, biom:()=>biom, bodenfarbe:(_x,_z,f)=>f.set(BIOM_FARBE[biom]), wiesenTal:true, wiesenNutzung:()=>1 };
    const x0=biom==='wiese'?62:1451, z0=biom==='wiese'?228:396;
    const bestand=ringe.map(r=>{
      const bau=baueGrasteppich(ort,()=>false,1,r.halb,.2,r.innen,r.texel,undefined,undefined,false,false,undefined,true);
      bau.ziehNach(x0,z0);
      return {...r,bau,u:shader(bau.mesh.children[0].material).uniforms};
    });
    const kachel = baueKachelGeometrie(ort,{mitte:[x0,z0]},0,undefined,true);
    const ton=kachel.attributes.wiesenton;
    const boden=[0,1,2].map(j=> {
      let summe=0;
      for(let i=0;i<ton.count;i++) summe+=ton.getComponent(i,j);
      return summe/ton.count;
    });
    kachel.dispose();
    const proben=[];
    for (let i=-7;i<7;i++) for(let j=-7;j<7;j++) {
      const x=3*(Math.floor(x0/3)+i+.5), z=3*(Math.floor(z0/3)+j+.5);
      const nah=probe(bestand[1],x,z), entfernt=probe(bestand[2],x,z);
      assert.deepEqual(nah.ton.slice(0,3),new Float32Array(grund));
      assert.equal(nah.ton[3],entfernt.ton[3]);
      proben.push({x,z,nah,entfernt});
    }
    const trocken = proben.reduce((s,p)=>s+p.nah.ton[3],0)/proben.length;
    const dicht = proben.reduce((s,p)=>s+p.nah.feld[1],0)/proben.length;
    const blume=.09*(Math.hypot(.02,.03)*3+.28), stroh=.01+.30*trocken;
    const anteil=[1-blume-stroh,0,blume,stroh];
    // Die 8-m-Gegenprobe bleibt für beide Biome bestehen. Für die Wiese
    // ist zusätzlich der letzte unveränderte Halm bei 12 m maßgebend.
    const acht = new Float32Array(3);
    halmmittel(acht,0,new THREE.Color(...grund),trocken,dicht,Math.hypot(.02,.03),true,0);
    for (const stufe of atlas.mipmaps) {
      const probe8=anteil.map((_,i)=>horst(stufe,i,grund,trocken,0,dicht));
      const horste=biom==='wiese' ? anteil.map((_,i)=>horst(stufe,i,grund,trocken,0,dicht,12)) : probe8;
      const mittel = wert => horste.reduce((s,h,i)=>s+h.alpha*anteil[i]*wert(h,i),0);
      const alpha=mittel(()=>1), ader=mittel(h=>h.ader)/alpha, frei=mittel(h=>h.frei)/alpha;
      const nah=grund.map((_,j)=>mittel(h=>h.rgb[j])/alpha);
      const durch=nah.map((v,j)=>mittel(h=>h.durch[j])/alpha/v);
      acht.forEach((v,j)=>assert.ok(Math.abs(v/(mittel((_,i)=>probe8[i].rgb[j])/alpha)-1)<=.12));
      const pruefe = (v,j,d) => assert.ok(Math.abs(v/nah[j]-1)<=.12,
        JSON.stringify({biom,d,j,wert:v,nah:nah[j],stufe:stufe.height}));
      if (fern) boden.forEach((v,j)=>pruefe(v,j,'Boden'));
      for (const d of [20,40,90]) {
        const q=weich(16,50,d), karte=[];
        const deckung=bestand.slice(1).map(r=>fluss ? grasprofil(r.regel,d,.5).deckung
          : (vorherigerRand(r.halb,r.innen,d)/r.alt)**2);
        for (let j=0;j<3;j++) {
          const wert=proben.reduce((s,p)=>s+p.entfernt.ton[j] * mix(1,muster(p.x,p.z,d,0,0,-.25,-.375),q)
            * (1+(ader-ADERMITTEL)*mix(.24,.08,q)),0)/proben.length;
          karte.push(wert);
          pruefe(wert,j,d);
          if (deckung[0]+deckung[1]) pruefe(mix(nah[j],wert,deckung[1]/(deckung[0]+deckung[1])),j,d);
        }
        pruefeLicht(nah,karte,boden,stufe.height,frei,durch,biom==='wiese' ? Array.from(acht) : null);
      }
      if (!fluss) continue;
      // Kein Deckungsverlust gegenüber D1461, auch im Wechselband.
      const flaeche = bestand.map(r=>{
        let summe=0, hoehe=0;
        for (let i=0;i<1024;i++) {
          const p=probe(r,x0+(i%32-16)*.4,z0+(Math.floor(i/32)-16)*.4).feld;
          const h=(i*127%1024)/1024, nah=r.halb<30;
          const hoch = p[2] * (nah ? .46 + .56*h : .75 + .71*h);
          const breit=2*hoch*.81*(nah?1+.28*weich(.5,.91,p[1]):1);
          const flaeche = p[1]*breit*hoch*alpha*4/Math.PI/Math.tan(Math.PI/12)/1024;
          summe += flaeche;
          hoehe += flaeche*hoch;
        }
        return { summe, hoehe };
      });
      // Auch zwischen den Stützstellen je 10 cm höchstens ein Prozentpunkt
      // Deckung, 1 cm mittlere Höhe und .003 Reflexion (Setzungen D1541).
      const fernlicht = proben.reduce((s,p)=>s+hell(p.entfernt.ton),0)/proben.length;
      let vor;
      for (let i=0;i<=1000;i++) {
        const d=i/10;
        let alt=0,neu=0,hoehe=0,fernanteil=0;
        bestand.forEach((r,j)=>{
          const vorher=(vorherigerRand(r.halb,r.innen,d)/r.alt)**2;
          const profil = r.regel ? grasprofil(r.regel,d,.5) : { deckung:vorher, hoehe:Math.sqrt(vorher)*r.alt };
          alt += flaeche[j].summe*vorher;
          neu += flaeche[j].summe*profil.deckung;
          hoehe += flaeche[j].hoehe*profil.deckung*profil.hoehe;
          if (r.innen) fernanteil = flaeche[j].summe*profil.deckung;
        });
        const deckung=-Math.expm1(-neu);
        assert.ok(neu>=alt-1e-7);
        if (i<=120) assert.ok(Math.abs(neu-alt)<1e-7);
        hoehe = neu ? hoehe/neu : 0;
        const licht = mix(hell(nah),fernlicht,neu ? fernanteil/neu : 1);
        if (i>120) {
          assert.ok(Math.abs(deckung-vor.deckung)<.01,JSON.stringify({d,deckung,vor,biom}));
          assert.ok(Math.abs(hoehe-vor.hoehe)<.01,JSON.stringify({d,hoehe,vor,biom}));
          assert.ok(Math.abs(licht-vor.licht)<.003);
        }
        vor={deckung,hoehe,licht};
      }
    }
    for (const r of bestand) r.bau.dispose();
  }
  atlas.dispose();
}
for (const r of ringe) r.bau.dispose();

if (fluss && fern) {
  // Auf der Talwiese bleibt der Hub des Dreiecksnetzes bestehen, wenn
  // das zusätzliche Wegprofil in 25–50 m Abstand zur Kamera ausläuft.
  const { entpackeWelt } = await import('../src/world/osm.ts');
  const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.ts');
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
  const tal = baueHoehenfeld(welt);
  tal.feldwegrelief = baueFeldwegrelief(welt,tal);
  const teppich = baueGrasteppich(tal,()=>false,1,72,.2,30,3,undefined,undefined,false,false,undefined,true);
  teppich.ziehNach(0,0);
  const s = shader(teppich.mesh.children[0].material), u = s.uniforms;
  assert.ok(s.vertexShader.includes('if (h.w > 192.) return'));
  const { data, width } = u.uHalmsohle.value.image, ursprung = u.uSohlenUrsprung.value;
  const raster = u.uFeldUrsprung.value, feld = u.uFeld.value.image;
  let vorher = 0, jetzt = 0, proben = 0;
  for (let x=25.1;x<55;x+=.5) for (let z=5.1;z<40;z+=.5) {
    const a=2*(x-ursprung.x), b=2*(z-ursprung.y);
    const i=4*((Math.floor(b)%width)*width+Math.floor(a)%width);
    if (data[i+3]<=192 || tal.biom(x,z)!=='wiese') continue;
    const dx=bruch(a), dz=bruch(b);
    const h=data[i]+data[i+1]*dx+data[i+2]*dz+(data[i+3]-256)*Math.max(0,dx+dz-1);
    const gx=(x-raster.x)/3-.5, gz=(z-raster.y)/3-.5;
    const j=4*(Math.floor(gz)*feld.width+Math.floor(gx));
    const zeile=k=>mix(feld.data[k],feld.data[k+4],bruch(gx));
    const grob=mix(zeile(j),zeile(j+4*feld.width),bruch(gz));
    const soll=hoeheAufFlaeche(tal,x,z);
    vorher=Math.max(vorher,(soll-grob)*weich(25,50,Math.hypot(x,z)));
    jetzt=Math.max(jetzt,Math.abs(soll-h));
    proben++;
  }
  assert.ok(proben>1000 && vorher>.05 && jetzt<.001, JSON.stringify({proben,vorher,jetzt}));
  teppich.dispose();
}

const material = baueBodenMaterial(), boden = shader(material);
assert.equal(boden.fragmentShader.includes('float grasLicht'), fern);
if (fern) {
  assert.equal(boden.uniforms.uGrasZeit, grasZeit);
  assert.equal(boden.uniforms.uGrasMitte, grasMitte);
  assert.ok(boden.fragmentShader.includes('distance(vWeltPos.xz, uGrasMitte)'));
  assert.ok(boden.fragmentShader.includes('smoothstep(12., 34., weit)'));
  assert.ok(boden.fragmentShader.includes('smoothstep(12., 42., weit)'));
  assert.ok(boden.fragmentShader.includes('wind) * .34 - uGrasZeit * 1.4'));
  assert.ok(boden.fragmentShader.includes(WIESENBILD_GLSL));
  assert.ok(boden.fragmentShader.includes('blattHang(scanBasis.xz / max(.001, scanBasis.y))'));
  assert.ok(boden.fragmentShader.includes(`gegen * gegen * ${BLATTFREI}, grasLicht`));
  assert.ok(boden.fragmentShader.includes('mix(1., .92, grasLicht)'));
  assert.ok(boden.fragmentShader.includes('normal = normalize(mix(normal, blatt'));
  assert.ok(boden.fragmentShader.indexOf('normal = normalize(mix(normal, blatt') < boden.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  assert.ok(FLECK.every(m => m >= 2 && m <= 8) && WUCHSZONE.every(m => m >= 20 && m <= 60));
  // 55° vertikal (RegionsSzene), 900 Zeilen wie in strecken.mjs.
  // Auf 250 m bei 5° Streifblick drückt der Tiefenfuß den 5-m-Fleck
  // in den Mittelton. Die großräumige Zeichnung muss stehen bleiben.
  const pixel = 2 * 250 * Math.tan(55 * Math.PI / 360) / 900;
  // 75 m, 15° Streifblick längs zur Neigung von 0,10 m/m, 900 Zeilen.
  // Der lange Fuß verdeckt die Tiefe, quer dazu bleibt der Strich auflösbar.
  const quer = pixel * 75/250, tief = quer/Math.sin(Math.PI/12);
  assert.equal(filter(quer,tief,.17,.17),0);
  assert.ok(1-weich(.25,.5,Math.max(quer/.24,tief/1.20+.10*tief/.45))>.5);
  assert.ok(boden.fragmentShader.includes('max(fuss.yx / .24, fuss / 1.20 + pixel.y / .45)'));
  assert.ok(WIESENBILD_GLSL.includes('.08 * quer * filterung * insel'));
  for (let grad = 0; grad <= 90; grad++) {
    const a = grad * Math.PI / 180, tiefe = pixel / Math.sin(5 * Math.PI / 180);
    const x = pixel * Math.cos(a) + tiefe * Math.sin(a);
    const z = pixel * Math.sin(a) + tiefe * Math.cos(a);
    assert.equal(filter(x,z,...WUCHSZONE), 1);
  }
  function kontrast(dx,dz,weit=90) {
    let summe=0, quadrat=0;
    for(let x=-64;x<64;x++) for(let z=-64;z<64;z++) {
      const wert=muster(x,z,weit,dx,dz);
      summe+=wert;
      quadrat+=wert*wert;
    }
    const n=128**2, mittel=summe/n;
    return { mittel, streuung:Math.sqrt(quadrat/n-mittel**2) };
  }
  const karte=kontrast(0,0), boden250=kontrast(pixel,pixel/Math.sin(15*Math.PI/180));
  assert.deepEqual(boden250,karte);
  assert.ok(Math.abs(kontrast(0,0,20).streuung/karte.streuung-.5)<1e-8);
  assert.ok(boden250.streuung>.01);
  const streifend=kontrast(pixel,pixel/Math.sin(5*Math.PI/180));
  assert.ok(streifend.streuung>.01 && Math.abs(streifend.mittel-karte.mittel)<.01);
  const testfeld = { ...feld, biom: x => x < 8 ? 'wald' : x < 32 ? 'siedlung' : 'wiese', wasserTiefe: x => x > 56 ? 1 : 0,
    wiesenNutzung: x => x === 16 ? -1 : .6, wiesenrelief: x => x < 32 ? -.22 : .22 };
  for (const indexiert of [true, false]) {
    const kachel = baueKachelGeometrie(testfeld, { mitte: [32, 32] }, 1, undefined, indexiert);
    const stand = kachel.attributes.wiesenstand;
    for (let i = 0; i < stand.count; i++) {
      const x = kachel.attributes.position.getX(i);
      assert.equal(stand.getX(i), x < 8 || x === 16 || x > 56 ? 0 : 1);
      if (stand.getX(i)) {
        assert.ok(Math.abs(stand.getY(i) - .6) < .002);
        assert.equal(stand.getZ(i), x < 32 ? 1 : 0);
      }
    }
    const spitzen = baueGrasspitzen([kachel], x => x === 26);
    const { geometry: g } = spitzen.mesh;
    assert.ok(g.instanceCount > 0);
    assert.equal(g.attributes.normal.count, g.attributes.position.count);
    assert.equal(shader(spitzen.mesh.material).uniforms.uGrasZeit, grasZeit);
    assert.ok(shader(spitzen.mesh.material).fragmentShader.includes(WIESENBILD_GLSL));
    assert.ok(shader(spitzen.mesh.material).fragmentShader.includes(RISPE_GLSL));
    assert.ok(shader(spitzen.mesh.material).vertexShader.includes(BLATT_GLSL));
    for (let i = 0; i < g.instanceCount; i++) {
      const a = g.attributes.aAnfang, b = g.attributes.aEnde;
      assert.ok(a.getX(i) > 26 || b.getX(i) < 26);
      for (const p of [a, b]) assert.ok(Math.abs(p.getY(i) - feld.hoehe(p.getX(i), p.getZ(i))) < 1e-5);
    }
    spitzen.entsorge();
    kachel.dispose();
  }
}
material.dispose();
if (modus) {
  process.stdout.write(JSON.stringify(nahprobe));
} else {
  for (const fall of ['fluss', 'fern', 'beide']) {
    const ausgabe = execFileSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), fall]);
    assert.deepEqual(JSON.parse(ausgabe.toString()), nahprobe, 'Abweichung vom Nahbestand bei ' + fall);
  }
  console.log('Grasübergänge und Fernwiese in allen vier Schalterkombinationen bestanden');
}
