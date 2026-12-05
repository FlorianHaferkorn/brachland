/** Prüft rohe, aufgelöste RGB16F-Szenenpixel vor Bloom und TAA bei einer Stauwehrfahrt.
 * node tools/mess/hdrquelle.mjs <neuer-ausgabeordner> [vorschauport]
 * Die synchrone GPU-Lesung und Kontrollzeichnungen kosten Bildzeit.
 */
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HalfFloatType } from 'three';
import { playwright } from './pw.mjs';

const [ausgabe, port = '4173'] = process.argv.slice(2);
if (!ausgabe || !/^\d+$/.test(port) || +port < 1 || +port > 65535) throw Error('Ausgabeordner und Vorschauport prüfen.');
mkdirSync(ausgabe);
const url = 'http://127.0.0.1:' + port + '/?absetzen=1045,885,304&zeit=.26&kontur=0&echt=1&stimmung=zielbild';
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(String(e)));
  seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  await seite.goto(url);
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  await seite.waitForTimeout(8000);
  await seite.evaluate(halbformat => {
    const szene = window.__szene;
    let zustand;
    szene.traverse(o => { zustand ??= o.__r3f?.root.getState(); });
    const gl = zustand.gl, kamera = zustand.camera, zeichne = gl.render.bind(gl);
    const daten = new Uint16Array(960 * 540 * 4), probe = new Uint16Array(4);
    // Exponent 31 steht in IEEE binary16 für ±Inf und NaN.
    const endlich = wert => (wert & 0x7c00) !== 0x7c00;
    const spur = window.__hdrquelle = { aktiv: false, bilder: 0, belegt: 0, fehlerbilder: 0, fehlerpixel: 0, funde: [] };

    // Erneut in unveränderter Projektionsmatrix zeichnen. Zuerst auf
    // Wiederholbarkeit prüfen, dann bis zum einzelnen Netz halbieren.
    function findeQuelle(ziel, x, y) {
      const sichtbar = new Map();
      szene.traverseVisible(o => {
        if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.layers.test(kamera.layers)) sichtbar.set(o, o.layers.mask);
      });
      const alle = Array.from(sichtbar.keys());
      function pruefe(menge) {
        const auswahl = new Set(menge);
        for (const [netz, maske] of sichtbar) netz.layers.mask = auswahl.has(netz) ? maske : 0;
        // readRenderTargetPixels bindet das aufgelöste Ziel. Für die nächste
        // Kontrollzeichnung erneut den Multisample-Framebuffer binden.
        gl.setRenderTarget(null);
        gl.setRenderTarget(ziel);
        gl.clear(true, true, true);
        zeichne(szene, kamera);
        gl.readRenderTargetPixels(ziel, x, y, 1, 1, probe);
        return !probe.subarray(0, 3).every(endlich);
      }
      const schatten = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      try {
        if (pruefe([])) return { ungueltigeLeerkontrolle: true };
        if (!pruefe(alle)) return { wiederholbar: false };
        let menge = alle;
        while (menge.length > 1) {
          const halb = Math.ceil(menge.length / 2);
          const links = menge.slice(0, halb), rechts = menge.slice(halb);
          if (pruefe(links)) menge = links;
          else if (pruefe(rechts)) menge = rechts;
          else return { wiederholbar: true, gemeinsam: menge.length };
        }
        const [netz] = menge;
        if (!netz) return { wiederholbar: true, gemeinsam: 0 };
        return { wiederholbar: true, name: netz.name, gruppe: netz.parent?.name, material: netz.material?.type,
          uniformen: Object.keys(netz.material?.uniforms ?? {}), eckpunkte: netz.geometry.attributes.position.count,
          ohneNetzFehler: pruefe(alle.filter(o => o !== netz)) };
      } finally {
        for (const [netz, maske] of sichtbar) netz.layers.mask = maske;
        gl.shadowMap.autoUpdate = schatten;
        gl.setRenderTarget(null);
        gl.setRenderTarget(ziel);
        zeichne(szene, kamera);
      }
    }

    gl.render = function (welt, blick) {
      zeichne(welt, blick);
      const ziel = gl.getRenderTarget();
      if (!spur.aktiv || welt !== szene || blick !== kamera || !ziel?.depthTexture) return;
      if (ziel.width !== 960 || ziel.height !== 540 || ziel.texture.type !== halbformat) throw Error('Unerwartetes Hauptbildformat.');
      gl.readRenderTargetPixels(ziel, 0, 0, 960, 540, daten);
      spur.bilder++;
      if (daten[4 * (270 * 960 + 480)] > 0) spur.belegt++;
      let anzahl = 0, stelle = 0;
      for (let i = 0; i < daten.length; i += 4) {
        if (!endlich(daten[i]) || !endlich(daten[i + 1]) || !endlich(daten[i + 2])) {
          anzahl++;
          stelle = i;
        }
      }
      if (!anzahl) return;
      spur.fehlerbilder++;
      spur.fehlerpixel += anzahl;
      if (spur.funde.length >= 4) return;
      const pixel = stelle / 4, x = pixel % 960, y = Math.floor(pixel / 960);
      spur.funde.push({ bild: spur.bilder, anzahl, x, yVonOben: 539 - y,
        kamera: kamera.matrixWorld.toArray(), projektion: kamera.projectionMatrix.toArray(),
        rgba16f: Array.from(daten.subarray(stelle, stelle + 4)), quelle: findeQuelle(ziel, x, y) });
    };
  }, HalfFloatType);
  await seite.keyboard.down('Shift');
  await seite.keyboard.down('w');
  await seite.evaluate(() => { window.__hdrquelle.aktiv = true; });
  await seite.waitForTimeout(14000);
  await seite.keyboard.up('w');
  await seite.keyboard.up('Shift');
  const spur = await seite.evaluate(() => { window.__hdrquelle.aktiv = false; return window.__hdrquelle; });
  writeFileSync(join(ausgabe, 'bericht.json'), JSON.stringify({ url, ...spur, fehler }, null, 2) + '\n');
  assert.deepEqual(fehler, []);
  assert.ok(spur.bilder >= 60 && spur.belegt >= .9 * spur.bilder, 'Zu wenige belegte Hauptbilder.');
  assert.equal(spur.fehlerbilder, 0, 'Ungültige RGB16F-Werte im Hauptbild. Fundorte und Quelle im Bericht.');
  console.log(spur.bilder + ' gültige HDR-Bilder.');
} finally {
  await browser.close();
}
