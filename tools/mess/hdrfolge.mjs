/** Reale Produktionsshader auf kleinen HDR-Zielen. Ein beschädigtes Texel darf
 * weder den Bloom noch die Folgeframes schwärzen. node tools/mess/hdrfolge.mjs */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tsImport } from 'tsx/esm/api';
import { playwright } from './pw.mjs';

const { HDR_PRUEFPFADE } = await tsImport('../../src/scenes/Kontur.tsx', import.meta.url);
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage();
  const fehler = [];
  seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  await seite.route('http://hdr.test/**', async route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!name) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas></canvas>' });
    if (!['three.module.js', 'three.core.js'].includes(name)) return route.abort();
    await route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../../node_modules/three/build/' + name, import.meta.url)) });
  });
  await seite.goto('http://hdr.test/');
  const bericht = await seite.evaluate(async quellen => {
    const T = await import('./three.module.js');
    const n = 48, viertel = n / 4;
    const gl = new T.WebGLRenderer({ canvas: document.querySelector('canvas') });
    gl.setSize(n, n, false);
    if (!gl.extensions.has('EXT_color_buffer_float') || !gl.extensions.has('OES_texture_float_linear')) throw Error('Float-Renderziel oder Linearfilter fehlt.');
    const geom = new T.PlaneGeometry(2, 2), kamera = new T.Camera();
    const szene = new T.Scene(), netz = new T.Mesh(geom);
    netz.frustumCulled = false; szene.add(netz);
    function karte(werte) {
      const t = new T.DataTexture(werte, n, n, T.RGBAFormat, T.FloatType);
      t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
      return t;
    }
    const farben = new Float32Array(n * n * 4), tiefen = new Float32Array(farben.length).fill(.9);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const hell = x >= 8 && y >= 8 && x < 40 && y < 40;
      farben.set(hell ? [2, 3, 1, 1] : [.15, .18, .21, 1], (y*n+x)*4);
    }
    const quelle = karte(farben.slice()), tiefe = karte(tiefen);
    const ziele = Object.fromEntries(['hell','schacht','waagrecht','weich','komposition','verlauf','folge'].map(name => {
      const groesse = ['komposition','verlauf','folge'].includes(name) ? n : viertel;
      return [name, new T.WebGLRenderTarget(groesse, groesse, { type: T.HalfFloatType, depthBuffer: false })];
    }));
    const materialien = new Map();
    function zeichne(name, shader, uniforms) {
      if (!materialien.has(name)) {
        const fragmentShader = quellen[shader].replace('__TIEFE__',quellen.tiefe)
          .replace('__AO_FEINANTEIL__','1.0').replace('__TAA_MASKE__','').replace('__TAA_FEIN__','').replace('__AUSGABETON__','');
        materialien.set(name, new T.ShaderMaterial({ vertexShader: quellen.scheitel, fragmentShader,
          depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.keys(uniforms).map(k => [k, {value:null}])) }));
      }
      netz.material = materialien.get(name);
      for (const [k,value] of Object.entries(uniforms)) netz.material.uniforms[k].value = value;
      gl.setRenderTarget(ziele[name]); gl.render(szene,kamera);
    }
    function lesen(name) {
      const rt = ziele[name], daten = new Uint16Array(4 * rt.width * rt.height);
      gl.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, daten);
      return daten;
    }
    const v = (x,y=x) => new T.Vector2(x,y), px = v(1/n);
    const basis = {tTiefe:tiefe,uNah:.2,uFern:700};
    const projektion = new T.PerspectiveCamera(90,1,.2,700).projectionMatrix;
    function kette(alt, aktuelleProbe) {
      zeichne('hell','hell',{...basis,tFarbe:quelle,uTexel:px,uSchwelleHell:1.2,uSonneUv:v(.5),uSeiten:1});
      zeichne('schacht','schacht',{tHell:ziele.hell.texture,uSonneUv:v(.5)});
      zeichne('waagrecht','weich',{tQuelle:ziele.hell.texture,uRichtung:v(1/viertel,0)});
      zeichne('weich','weich',{tQuelle:ziele.waagrecht.texture,uRichtung:v(0,1/viertel)});
      zeichne('komposition','komposition',{...basis,tFarbe:quelle,tAO:tiefe,uTexel:px,uTexelAO:v(2/n),
        uSchwelle:.03,tBloom:ziele.weich.texture,uBloom:.2,tSchacht:ziele.schacht.texture,uSchacht:new T.Vector3(.2,.2,.2)});
      const u = {...basis,tAktuell:aktuelleProbe ?? ziele.komposition.texture,tVerlauf:alt ?? ziele.komposition.texture,
        uErste:alt ? 0 : 1,uMischung:.12,uTexel:px,uTanHalb:v(1),uKameraWelt:new T.Matrix4(),uVorherVP:projektion};
      zeichne('verlauf','verlauf',u);
      zeichne('folge','verlauf',{...u,tVerlauf:ziele.verlauf.texture,uErste:0});
      return Object.fromEntries(Object.keys(ziele).map(name => [name,lesen(name)]));
    }
    const gut = kette(null);
    // Eine echte grüne Leuchtfläche beansprucht den Bloom-Pass.
    if (T.DataUtils.fromHalfFloat(gut.hell[(6*viertel+6)*4+1]) < .5) throw Error('HDR-Kontrollfläche fehlt.');
    const zeilen = [];
    function vergleiche(art, ist, referenz) {
      let abweichung = 0;
      for (const [pass,daten] of Object.entries(ist)) {
        for (let i=0;i<daten.length;i++) {
          const wert = T.DataUtils.fromHalfFloat(daten[i]);
          if (!Number.isFinite(wert)) throw Error(art + ': ungültiges Texel in ' + pass + ' an ' + i);
          abweichung = Math.max(abweichung,Math.abs(wert-T.DataUtils.fromHalfFloat(referenz[pass][i])));
        }
      }
      zeilen.push({art,abweichung});
    }
    for (const [art,wert] of [['NaN',NaN],['+Inf',Infinity],['−Inf',-Infinity]]) {
      quelle.image.data.set(farben);
      for (const [x,y,c] of [[1,1,0],[24,24,1],[45,45,2]]) quelle.image.data[(y*n+x)*4+c]=wert;
      quelle.needsUpdate=true;
      vergleiche(art,kette(null),gut);
    }
    quelle.image.data.set(farben); quelle.needsUpdate=true;
    // Warme Bildgeschichte derselben Szene. Einzelne defekte Tiefen/Farbwerte
    // dürfen die Zeitauflösung auch bei teilweiser Verlaufsmischung nicht vergiften.
    const verlauf = karte(Float32Array.from(gut.verlauf,T.DataUtils.fromHalfFloat));
    const warm = kette(verlauf);
    verlauf.image.data[(24*n+24)*4+1]=NaN; verlauf.image.data[(12*n+12)*4+3]=Infinity;
    verlauf.needsUpdate=true;
    vergleiche('Verlaufsfarbe und -tiefe',kette(verlauf),warm);
    const aktuell = karte(Float32Array.from(gut.komposition,T.DataUtils.fromHalfFloat));
    const rein = kette(null,aktuell);
    aktuell.image.data[(24*n+24)*4]=NaN; aktuell.needsUpdate=true;
    vergleiche('Kompositionsziel vor TAA',kette(null,aktuell),rein);
    return zeilen;
  }, HDR_PRUEFPFADE);
  assert.deepEqual(fehler,[]);
  for (const eintrag of bericht) assert.ok(eintrag.abweichung <= .02, JSON.stringify(eintrag));
  console.table(bericht);
} finally { await browser.close(); }
