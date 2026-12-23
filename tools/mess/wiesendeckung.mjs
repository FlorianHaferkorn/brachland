/** Anteil der sichtbaren Grashalme im Vordergrund einer festgelegten Spielkamera.
 * node tools/mess/wiesendeckung.mjs <Kamera.json#Blick> <Ausgabe.json> <Port>
 * Zwei direkte Renderdurchgänge derselben Pose, ohne Bildnachbearbeitung oder Zeitschritt.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { playwright, messSpeicher } from './pw.mjs';

const [quelle, ausgabe, port] = process.argv.slice(2);
if (!quelle || !ausgabe || !/^\d+$/.test(port)) throw Error('Kamera, neue Ergebnisdatei und Preview-Port angeben.');
const [datei, name] = quelle.split('#');
const probe = JSON.parse(readFileSync(datei, 'utf8'))[name];
if (!probe?.punkte?.length) throw Error('Kamera mit Weltkoordinaten fehlt.');
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 1120, height: 630 }, storageState: await messSpeicher(port) });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  const parameter = new URLSearchParams({ ...probe.schalter, absetzen: probe.start.join(',') });
  await seite.goto(`http://127.0.0.1:${port}/?${parameter}`);
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  await seite.waitForTimeout(5000);
  const mittelpunkt = Math.floor(probe.punkte.length / 2);
  const messung = await seite.evaluate(({ auge, fov }) => {
    const szene = window.__szene;
    let zustand;
    szene.traverse(o => { zustand ??= o.__r3f?.root.getState(); });
    const renderer = zustand.gl, kamera = zustand.camera.clone(), gl = renderer.getContext();
    kamera.clearViewOffset();
    kamera.position.fromArray(auge);
    kamera.lookAt(...auge.slice(3));
    kamera.fov = fov;
    kamera.updateProjectionMatrix();
    kamera.updateMatrixWorld();

    const materialien = new Set();
    szene.traverse(o => {
      if (o.name.startsWith('Grasteppich')) o.traverse(teil => {
        if (teil.isMesh) materialien.add(teil.material);
      });
    });
    if (!materialien.size) throw Error('Keine Grasteppiche im Spielausschnitt.');
    const markierung = { value: 0 };
    for (const material of materialien) {
      const anpassen = material.onBeforeCompile.bind(material);
      const schluessel = material.customProgramCacheKey();
      material.customProgramCacheKey = () => schluessel + '-deckungsprobe';
      material.onBeforeCompile = (shader, r) => {
        anpassen(shader, r);
        shader.uniforms.uMessfarbe = markierung;
        shader.fragmentShader = 'uniform float uMessfarbe;\n' + shader.fragmentShader.replace(
          '#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = vec3(uMessfarbe);');
      };
      material.needsUpdate = true;
    }
    const breite = gl.drawingBufferWidth, hoehe = gl.drawingBufferHeight;
    // WebGL liest von unten. Die untersten/obersten 5 bzw. 55 % entfallen.
    const unten = Math.floor(.05 * hoehe), zeilen = Math.floor(.45 * hoehe) - unten;
    function bild(wert) {
      markierung.value = wert;
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(szene, kamera);
      const pixel = new Uint8Array(4 * breite * zeilen);
      gl.readPixels(0, unten, breite, zeilen, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel;
    }
    const schwarz = bild(0), weiss = bild(1);
    let summe = 0;
    for (let i = 0; i < weiss.length; i += 4) summe += Math.max(0, weiss[i] - schwarz[i]);
    if (summe === 0 || gl.getError() !== gl.NO_ERROR) throw Error('Kein gültiges Signal der Grashalme.');
    return { breite, hoehe, unten, zeilen, materialien: materialien.size, deckungProzent: 100 * summe / (255 * breite * zeilen) };
  }, { auge: probe.punkte[mittelpunkt], fov: probe.fov ?? 48 });
  if (fehler.length) throw Error(fehler.join('\n'));
  writeFileSync(ausgabe, JSON.stringify({ quelle, port, kamerastelle: mittelpunkt, ...messung }, null, 2) + '\n', { flag: 'wx' });
  console.log(name, messung.deckungProzent.toFixed(2) + ' %');
} finally { await browser.close(); }
