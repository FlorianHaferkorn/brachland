/** Auf laufendem Vite-Entwicklungsserver die echten Instanzmaterialien und alle Altersnetze
 * in gleicher Perspektive nebeneinander prüfen: node tools/mess/strauchtafel.mjs 5173 <neues.jpg> */
import { existsSync } from 'node:fs';
import { playwright } from './pw.mjs';

const [port, bild] = process.argv.slice(2);
if (!/^\d+$/.test(port ?? '') || !bild?.endsWith('.jpg') || existsSync(bild)) throw Error('Vite-Port und neuen JPG-Pfad angeben.');
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 900, height: 1100 }, deviceScaleFactor: 1 });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  await seite.route('**/strauchtafel.html*', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;width:900px;background:#d8dbd4;color:#263029;font:17px system-ui}
    h2{margin:0;padding:9px 18px;font-size:19px;background:#263029;color:#f0f3e9} img{display:block;width:900px}
    footer{position:relative;height:28px;background:#d8dbd4} footer span{position:absolute;white-space:nowrap;transform:translateX(-50%)}
    </style><main></main>` }));
  await seite.goto('http://127.0.0.1:'+port+'/strauchtafel.html?weltlook=1');
  await seite.evaluate(async () => {
    const THREE = await import('/@id/three');
    const { STRAUCHARTEN, STRAUCH_BEGINN } = await import('/src/world/straucharten.ts');
    const { landschaftsStrauchGeometrie, hofStrauchMaterial } = await import('/src/world/hofstrauch.ts');
    const { latschenNadelkarte, latschenMaterial } = await import('/src/world/latsche.ts');
    const rendern = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    rendern.setSize(900, 260); rendern.setClearColor(0xd8dbd4);
    // Erst rasterisieren, wenn die beiden tatsächlich benutzten Farb-/Alphakarten geladen sind.
    const karten = [hofStrauchMaterial(STRAUCH_BEGINN).map, latschenNadelkarte()];
    for (let i=0; i<200 && karten.some(t=>t.image.width<=1); i++) await new Promise(resolve=>setTimeout(resolve,100));
    if (karten.some(t=>t.image.width<=1)) throw Error('Zweigkarte fehlt.');
    const mitten = [.14,.43,.75];
    const pxProMeter = 45, breite = 900/pxProMeter, hoehe = 260/pxProMeter;
    for (const [art, profil] of STRAUCHARTEN.entries()) {
      const szene = new THREE.Scene();
      szene.add(new THREE.HemisphereLight(0xfffaf0,0x899581,1.8));
      const licht = new THREE.DirectionalLight(0xfff0d7,2.1); licht.position.set(-5,8,6); szene.add(licht);
      const kamera = new THREE.OrthographicCamera(-breite/2,breite/2,hoehe*.96,-hoehe*.04,.1,80);
      kamera.position.set(0,1.4,22); kamera.lookAt(0,0,0);
      const mass = new THREE.Matrix4(), weiss = new THREE.Color(1,1,1);
      const linie = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-breite/2,0,0),new THREE.Vector3(breite/2,0,0)]);
      szene.add(new THREE.Line(linie,new THREE.LineBasicMaterial({color:0xafb6aa})));
      for (let alter=0; alter<3; alter++) {
        const variante = STRAUCH_BEGINN + art*3 + alter, h = profil.hoehen[alter];
        const material = profil.name === 'Moor-Latsche' ? latschenMaterial() : hofStrauchMaterial(variante);
        const strauch = new THREE.InstancedMesh(landschaftsStrauchGeometrie(variante),material,1);
        mass.makeRotationY(.43); mass.scale(new THREE.Vector3(h,h,h)); mass.setPosition((mitten[alter]-.5)*breite,0,0);
        strauch.setMatrixAt(0,mass); strauch.setColorAt(0,weiss); szene.add(strauch);
      }
      rendern.render(szene,kamera);
      const titel=document.createElement('h2'), foto=document.createElement('img'), zeile=document.createElement('footer');
      titel.textContent=profil.name; foto.src=rendern.domElement.toDataURL(); await foto.decode();
      for (const [i,h] of profil.hoehen.entries()) {
        const label=document.createElement('span'); label.style.left=mitten[i]*100+'%';
        label.textContent=['Jungwuchs','Aufgewachsen','Altbestand'][i]+' · '+h.toLocaleString('de-DE')+' m'; zeile.append(label);
      }
      document.querySelector('main').append(titel,foto,zeile);
    }
    rendern.dispose();
  });
  if (fehler.length) throw Error(fehler.join('\n'));
  await seite.locator('main').screenshot({ path: bild, type: 'jpeg', quality: 94 });
} finally { await browser.close(); }
