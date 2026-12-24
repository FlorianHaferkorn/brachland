/** D567. Vergleich auf identischen Kamerabahnen, Aufnahme getrennt von Echtzeit-FPS.
 * node tools/mess/ortsfilm.mjs vorher <Ordner> <Port> [Orts-ID ...]
 * node tools/mess/ortsfilm.mjs nachher <Ordner> <Port> [Orts-ID ...]
 * node tools/mess/ortsfilm.mjs film <Ordner>
 * node tools/mess/ortsfilm.mjs gang <Abnahmeordner> <Aufnahmeordner vorher> <Aufnahmeordner nachher> [Gegenlaufordner]
 * MATERIALZEIT=1 synchronisiert auch Wasser und Wind in der Wehrfahrt.
 * Der Export liest Echtzeitmessungen aus <Ordner>/../{vorher,nachher}/<Orts-ID>.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bachblicke, bachadresse } from './bachblicke.mjs';
import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert';
import { tsImport } from 'tsx/esm/api';
import { laufzeiten } from './bildzeiten.mjs';
import { playwright } from './pw.mjs';

// WEHRFAHRT=1 zeigt zusätzlich beide Ufer aus der Nähe.
const zulauf = process.env.WEHRFAHRT === '3';
const weitere = zulauf || process.env.WEHRFAHRT === '2';
const wehr = weitere || process.env.WEHRFAHRT === '1';
const blicke = {
  kies:[1138,45.3,844,1113,42,847],
  sued:[1129,44,854,1145,41.9,847],
  insel:[1141,48,850,1110,40,849],
  wehrbogen:[1110,49,862,1118,40,849],
};
const orte = wehr ? {stauwehr:'Stauwehr',sued:'Südufer',kies:'Nordarm',insel:'Zwischen den Bacharmen',wehrbogen:'Am Übergang'} : { fahlmoos:'Fahlmoos', hochrunst:'Hochrunst', milbinger:'Milbinger', hof708:'Hof 708', stauwehr:'Stauwehr' };
if (zulauf) {
  orte.zulauf = 'Zulauf am Spielstart';
  blicke.zulauf = [1049,46.6,882.4,1064,42,875.2];
}
if (weitere) for (const [id,b] of Object.entries(bachblicke)) {
  orte[id] = b.name;
  blicke[id] = b.blick;
}
const [modus, ziel, port, ...auswahl] = process.argv.slice(2);
const takt = 25, anzahl = 75;
const bild = i => String(i).padStart(4,'0')+'.jpg';
const lese = pfad => JSON.parse(readFileSync(pfad,'utf8'));
const schreibe = (pfad, inhalt) => writeFileSync(pfad, JSON.stringify(inhalt,null,2), { flag:'wx' });

// Im Browser erst nach allen Spielkameras setzen, nach dem Zeichnen auslesen.
function spurAnlegen({ punkt, fov, materialzeit }) {
  let wurzel;
  window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState();
  const pass = s.internal.subscribers.find(e => e.priority === 1);
  const spur = window.__ortsfilm = { punkt, zeit:30 };
  s.internal.subscribe({current:()=>{ s.clock.elapsedTime = spur.zeit; }}, -900, pass.store); // nach der Spieluhr (D1096, Rang −1000)
  s.internal.subscribe({current:()=>{
    const [x,y,z,a,b,c] = spur.punkt;
    const k = s.camera;
    k.position.set(x,y,z);
    k.lookAt(a,b,c);
    k.fov = fov;
    k.updateProjectionMatrix();
    k.updateMatrixWorld(true);
    if (materialzeit) {
      // RegionsSzene zählt für Wasser und Baumwind eigene Deltas. Die
      // Spieluhr allein synchronisiert diese Uniforms nicht. Vor dem
      // Spiegelpass auch die bereits kompilierten Materialien erreichen.
      const wasser = new Set(), wind = new Set();
      function sammle(m) {
        if (!m) return;
        const u = s.gl.properties.get(m).uniforms;
        if (m.userData.istWasser && m.userData.zeit) {
          wasser.add(m.userData.zeit);
          if (u?.zeit) wasser.add(u.zeit);
        }
        if (u?.uWindAmp && u.uZeit) wind.add(u.uZeit);
      }
      window.__szene.traverse(o=>{
        if (Array.isArray(o.material)) o.material.forEach(sammle);
        else sammle(o.material);
        sammle(o.customDepthMaterial);
      });
      for (const u of wasser) u.value = spur.zeit;
      for (const u of wind) u.value = spur.zeit;
      spur.uhren = {wasser,wind};
    }
  }}, materialzeit ? .49 : .5, pass.store);
  s.internal.subscribe({current:()=>{
    spur.bild = { zeit:s.clock.elapsedTime, matrix:s.camera.matrixWorld.toArray(), projektion:s.camera.projectionMatrix.toArray() };
    if (materialzeit && spur.uhren) {
      for (const [art,uhren] of Object.entries(spur.uhren)) {
        if (uhren.size && [...uhren].every(u=>u.value===spur.zeit)) spur.bild[art] = spur.zeit;
      }
    }
  }}, 2, pass.store);
  const {width,height} = s.gl.domElement;
  return {width,height};
}

async function aufnahme(browser, id) {
  const { waehleZielort } = await tsImport('../../src/spiel/zielort.ts', import.meta.url);
  const suche = bachblicke[id] ? bachadresse(id) : '?ziel='+(wehr?'stauwehr':id)+'&zielkamera=1&zeit=.26&ortlicht=1';
  const {parameter} = waehleZielort(suche);
  const punkt = blicke[id] ?? parameter.get('kamera').split(',').map(Number);
  const fov = blicke[id] ? 56 : Number(parameter.get('fov'));
  const [x,y,z,a,b,c] = punkt;
  const dx = a-x, dz = c-z, d = Math.hypot(dx,dz);
  // Kurzer Kameraslider. In der Mitte exakt die Referenz aus der Ortsakte.
  const weg = i => {
    const t = i/(anzahl-1)-.5;
    const u = t * Math.min(2.4, .21*d) / d;
    return [x-u*dz,y,z+u*dx,a,b,c];
  };
  const url = 'http://127.0.0.1:'+port+'/'+suche;
  const ordner = join(ziel,modus,id);
  const vorher = modus === 'nachher' ? lese(join(ziel,'vorher',id,'bericht.json')) : undefined;
  const seite = await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const fehler = [], anfragen = [];
  seite.on('pageerror', e => fehler.push(e.message));
  seite.on('console', m => {
    if (m.type()==='error' || m.text().includes('Ortslicht konnte nicht geladen werden')) fehler.push(m.text());
  });
  seite.on('response', r => { if (/ortlicht|lichtfeld/.test(r.url())) anfragen.push([r.url(),r.status()]); });
  console.log(url);
  await seite.clock.install();
  await seite.goto(url, {waitUntil:'domcontentloaded'});
  await seite.waitForFunction(()=>window.__szene && document.body.textContent.includes('Ladezeit'), null, {timeout:150000});
  const ladezeit = await seite.evaluate(()=>document.body.textContent.match(/Ladezeit\s*[\d.,]+\s*s/)?.[0]);
  await seite.addStyleTag({content:'* { visibility:hidden!important } canvas { visibility:visible!important }'});
  const materialzeit = wehr && process.env.MATERIALZEIT==='1';
  const aufloesung = await seite.evaluate(spurAnlegen, { punkt:weg(0),fov,materialzeit });
  const cdp = await seite.context().newCDPSession(seite);
  await seite.waitForTimeout(5000);
  await seite.clock.pauseAt(new Date(await seite.evaluate(()=>Date.now()+2500)));
  await seite.clock.runFor(512);
  const licht = await seite.evaluate(()=>{
    let anzahl = 0;
    window.__szene.traverse(o=>{
      if (!o.material) return;
      const m = Array.isArray(o.material)?o.material:[o.material];
      if (m.some(e=>e.customProgramCacheKey?.().includes('-ortlicht-'))) anzahl++;
    });
    return anzahl;
  });
  console.log(id,ladezeit,aufloesung,licht,'Objekte mit Lichtfeld');
  if (fehler.length) throw Error(fehler.join('\n'));
  if (vorher) deepStrictEqual(aufloesung,vorher.aufloesung);
  mkdirSync(ordner);
  const spur = [];
  for (let i=0; i<anzahl; i++) {
    const p = weg(i), zeit = 30+i/takt;
    await seite.evaluate(daten=>{ Object.assign(window.__ortsfilm,daten); }, {punkt:p,zeit});
    await seite.clock.runFor(1000/takt);
    const stand = await seite.evaluate(()=>window.__ortsfilm.bild);
    deepStrictEqual(stand.zeit,zeit);
    if (materialzeit) deepStrictEqual([stand.wasser,stand.wind],[zeit,zeit]);
    deepStrictEqual(stand.matrix.slice(12,15),p.slice(0,3));
    if (vorher) deepStrictEqual(stand,vorher.spur[i]);
    const {data} = await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:98});
    writeFileSync(join(ordner,bild(i)),Buffer.from(data,'base64'),{flag:'wx'});
    spur.push(stand);
  }
  if (fehler.length) throw Error(fehler.join('\n'));
  schreibe(join(ordner,'bericht.json'),{url,ladezeit,vorlauf:7.5,aufloesung,licht,anfragen,fehler,spur});
  await seite.close();
}

if (modus==='gang') {
  if (!ziel || !port || !auswahl.length || auswahl.length>2) throw Error('Abnahmeordner und zwei Wehrgang-Aufnahmen angeben.');
  await gangfilm([port,auswahl[0]],auswahl[1]);
} else if (!ziel || auswahl.some(id=>!Object.hasOwn(orte,id))) throw Error('Ausgabeordner und ggf. Orts-IDs angeben.');
else if (modus==='film' && !port) {
  await film();
} else {
  if (!['vorher','nachher'].includes(modus) || !/^\d+$/.test(port) || Number(port)<1 || Number(port)>65535) throw Error('vorher/nachher, Ausgabeordner und Port angeben.');
  mkdirSync(join(ziel,modus),{recursive:true});
  const { chromium } = await playwright();
  const browser = await chromium.launch({args:['--use-angle=metal','--enable-gpu-rasterization','--ignore-gpu-blocklist']});
  try {
    for (const id of auswahl.length?auswahl:Object.keys(orte)) await aufnahme(browser,id);
  } finally { await browser.close(); }
}

// Die Bildrate kommt aus dem separaten Echtzeitlauf am selben Ort.
function beschriftung(id, stand, aufnahme) {
  if (blicke[id]) return 'Uferfahrt';
  const messung = lese(join(ziel,'..',stand,id+'.json'));
  const adresse = url => {
    const ort = new URL(url);
    ort.searchParams.sort();
    return ort.href;
  };
  deepStrictEqual(adresse(messung.url),adresse(aufnahme.url));
  deepStrictEqual({width:messung.width,height:messung.height},aufnahme.aufloesung);
  const fps = messung.werte.fps;
  if (!Number.isFinite(fps) || fps <= 0) throw Error('Echtzeitmessung prüfen: '+id+' '+stand);
  return 'Ø '+fps.toFixed(1).replace('.',',')+' FPS';
}

// Kapitel separat sowie als durchgehende MP4. Keine Zwischenbildberechnung.
async function film() {
  const { default:sharp } = await import('sharp');
  const ordner = join(ziel,'vergleich');
  const kapitel = Object.keys(orte);
  const titelwerte = new Map();
  for (const id of kapitel) {
    const [alt,neu] = ['vorher','nachher'].map(m=>lese(join(ziel,m,id,'bericht.json')));
    deepStrictEqual(alt.spur.length,anzahl);
    deepStrictEqual(alt.spur,neu.spur);
    deepStrictEqual(alt.aufloesung,neu.aufloesung);
    deepStrictEqual(alt.fehler,[]);
    deepStrictEqual(neu.fehler,[]);
    titelwerte.set(id,{vorher:beschriftung(id,'vorher',alt),nachher:beschriftung(id,'nachher',neu)});
    const geladen = neu.anfragen.some(([url,status])=>new URL(url).pathname==='/ortlicht/'+(wehr?'stauwehr':id)+'.bin' && status===200);
    if (bachblicke[id]) {
      for (const stand of [alt,neu]) deepStrictEqual(new URL(stand.url).search,bachadresse(id));
    } else if (!neu.licht || !geladen) throw Error('Lichtfeld prüfen: '+id);
  }
  mkdirSync(ordner);
  const render = (...args) => execFileSync('ffmpeg',['-v','error','-n',...args],{cwd:ordner,stdio:'inherit'});
  const ausgabe = ['-pix_fmt','yuv420p','-movflags','+faststart'];
  for (const id of kapitel) {
    const eingabe = [];
    for (const neu of [false,true]) {
      const stand = neu?'nachher':'vorher', farbe = neu?'#c2e69b':'#e5c99d';
      const text = neu?'Nachher':'Vorher';
      const rechts = titelwerte.get(id)[stand];
      const svg = `<svg width="1280" height="80" xmlns="http://www.w3.org/2000/svg">
        <rect width="1280" height="80" fill="#141b18"/><rect x="28" y="21" width="6" height="38" fill="${farbe}"/>
        <g font-family="Helvetica, sans-serif" font-size="35" fill="#f3f5ef">
        <text x="54" y="52" font-weight="bold" fill="${farbe}">${text}</text>
        <text x="305" y="52">${orte[id]}</text>
        <text x="1244" y="52" font-weight="bold" text-anchor="end" fill="${farbe}">${rechts}</text>
        </g></svg>`;
      const titel = id+'-'+stand+'.png';
      await sharp(Buffer.from(svg)).png().toFile(join(ordner,titel));
      eingabe.push('-i',titel,'-framerate',String(takt),'-i','../'+stand+'/'+id+'/%04d.jpg');
    }
    const filter = '[0:v]format=yuv420p[a];[2:v]format=yuv420p[b];'
      + '[1:v]scale=1280:720:in_range=pc:out_range=tv,setsar=1,format=yuv420p[v];'
      + '[3:v]scale=1280:720:in_range=pc:out_range=tv,setsar=1,format=yuv420p[n];'
      + '[a][v][b][n]vstack=inputs=4[out]';
    render(...eingabe,'-filter_complex',filter,'-map','[out]','-frames:v',String(anzahl),
      '-c:v','libx264','-preset','fast','-crf','15',...ausgabe,id+'.mp4');
    const bilder = ['vorher','nachher'].flatMap((stand,i)=>[
      {input:join(ordner,id+'-'+stand+'.png'),top:800*i,left:0},
      {input:join(ziel,stand,id,bild(Math.floor(anzahl/2))),top:800*i+80,left:0}
    ]);
    await sharp({create:{width:1280,height:1600,channels:3,background:'#141b18'}}).composite(bilder)
      .jpeg({quality:97,chromaSubsampling:'4:4:4'}).toFile(join(ordner,id+'.jpg'));
  }
  writeFileSync(join(ordner,'kapitel.txt'),kapitel.map(id=>'file '+id+'.mp4\n').join(''),{flag:'wx'});
  const name = weitere ? 'Bachufer' : wehr ? 'Stauwehr-Vergleich' : 'Lichtfelder';
  render('-f','concat','-i','kapitel.txt','-c','copy','-movflags','+faststart',name+'.mp4');
  render('-i',name+'.mp4','-vf','scale=720:900:flags=lanczos,setsar=1','-c:v','libx264','-profile:v','main',
    '-level:v','3.1','-crf','18',...ausgabe,name+'-Handy.mp4');
  for (const datei of [name+'.mp4',name+'-Handy.mp4']) {
    const info = execFileSync('ffprobe',['-v','error','-of','json','-show_entries',
      'stream=codec_name,width,height,nb_frames,duration,pix_fmt,r_frame_rate',datei],{cwd:ordner});
    const [spur] = JSON.parse(info).streams;
    console.log(datei,spur);
    deepStrictEqual(Number(spur.nb_frames),anzahl*kapitel.length);
    deepStrictEqual(spur.r_frame_rate,takt+'/1');
    deepStrictEqual(spur.codec_name,'h264');
    deepStrictEqual(spur.pix_fmt,'yuv420p');
  }
}

// D575. Die Aufnahme hält echte Standzeiten fest. Die Werte im Kopf
// stammen aus allen Gehtests derselben Programmfassung, auch mit Ausreißern.
async function gangfilm(aufnahmen, gegenlauf) {
  const {default:sharp} = await import('sharp');
  if (gegenlauf && resolve(ziel)===resolve(gegenlauf)) throw Error('Doppelte Messreihe');
  const reihen = gegenlauf ? [ziel,gegenlauf] : [ziel];
  const ordner = join(ziel,gegenlauf ? 'spielvergleich-gesamt' : 'spielvergleich');
  const daten = aufnahmen.map((pfad,i)=>{
    const stand = i ? 'nachher' : 'vorher';
    const video = lese(join(pfad,'bericht.json'));
    deepStrictEqual([video.ort,video.format,video.eingabe,video.dauerZielMs,video.videoFps,video.fehler],
      ['wehrgang','1280x720','W',10000,60,[]]);
    const laeufe = reihen.flatMap(reihe=>['gang-','wiederholung-gang-'].map(prefix=>{
      const lauf = lese(join(reihe,prefix+stand,'stauwehr.json'));
      deepStrictEqual([lauf.url,lauf.width,lauf.height],[video.url,1280,720]);
      if (!(lauf.meter>20)) throw Error('Wehrgang zu kurz');
      deepStrictEqual(laufzeiten(lauf.bilder),lauf.werte);
      return lauf;
    }));
    for (const lauf of laeufe) deepStrictEqual(lauf.gpu,laeufe[0].gpu);
    return {pfad,video,gpu:laeufe[0].gpu,werte:laufzeiten(...laeufe.map(l=>l.bilder))};
  });
  deepStrictEqual(daten[0].gpu,daten[1].gpu);
  deepStrictEqual(new URL(daten[0].video.url).search,new URL(daten[1].video.url).search);
  mkdirSync(ordner);
  schreibe(join(ordner,'bildzeiten.json'),{laeufeJeStand:reihen.length*2,vorher:daten[0].werte,nachher:daten[1].werte});
  const eingabe = [];
  const zahl = n=>n.toFixed(1).replace('.',',');
  for (const [i,{pfad,werte}] of daten.entries()) {
    const titel = join(ordner,i?'nachher.png':'vorher.png');
    const svg = `<svg width="1280" height="80" xmlns="http://www.w3.org/2000/svg">
      <rect width="1280" height="80" fill="#141b18"/>
      <g font-family="Helvetica, sans-serif" font-size="35" fill="#f3f5ef">
        <text x="32" y="52" font-weight="bold" fill="${i?'#c2e69b':'#e5c99d'}">${i?'Nachher':'Vorher'}</text>
        <text x="246" y="52">Stauwehr · Gehen</text>
        <text x="1248" y="52" text-anchor="end">Ø ${zahl(werte.fps)} FPS    ·    p95 ${zahl(werte.p95Ms)} ms</text>
      </g></svg>`;
    await sharp(Buffer.from(svg)).png().toFile(titel);
    eingabe.push('-loop','1','-framerate','60','-i',titel,'-i',join(pfad,'fahrt.mp4'));
  }
  const ausgabe = join(ordner,'Stauwehr-Gehen.mp4');
  const ffmpeg = (...args)=>execFileSync('ffmpeg',['-v','error','-n',...args],{stdio:'inherit'});
  ffmpeg(...eingabe,'-filter_complex',
    '[0:v]format=yuv420p[a];[2:v]format=yuv420p[b];'
    + '[1:v]scale=1280:720:out_range=tv,format=yuv420p[v];[3:v]scale=1280:720:out_range=tv,format=yuv420p[n];'
    + '[a][v][b][n]vstack=inputs=4:shortest=1,fps=30,scale=720:900:flags=lanczos,setsar=1,format=yuv420p[out]',
    '-map','[out]','-t','10','-c:v','libx264','-preset','fast','-crf','16','-profile:v','main','-level:v','3.1',
    '-color_range','tv','-movflags','+faststart',ausgabe);
  ffmpeg('-ss','4.4','-i',ausgabe,'-frames:v','1','-q:v','1',join(ordner,'Stauwehr-Gehen.jpg'));
  const info = execFileSync('ffprobe',['-v','error','-of','json','-show_entries','stream=nb_frames,codec_name,pix_fmt',ausgabe]);
  deepStrictEqual(JSON.parse(info).streams,[{codec_name:'h264',pix_fmt:'yuv420p',nb_frames:'300'}]);
}
