/** Prüft rohe, aufgelöste RGB16F-Szenenpixel vor Bloom und TAA bei einer Stauwehrfahrt.
 * node tools/mess/hdrquelle.mjs <neuer-ausgabeordner> [vorschauport]
 * Die synchrone GPU-Lesung und Kontrollzeichnungen kosten Bildzeit.
 */
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HalfFloatType } from 'three';
import { playwright } from './pw.mjs';

// D615. Originale Kameramatrizen und Pixel von oben links, 960 × 540.
const UFERSTELLEN = [
  { x: 569, y: 156,
    sicht: [0.5591929034707734, 2.7755575615628914e-17, 0.8290375725550237, 0, 0.2430903303968007, 0.9560450191966827, -0.16396649821469284, 0, -0.792597241968139, 0.2932199196323718, 0.5346135901333643, 0, 1048.2511396282566, 45.87573106753962, 882.807078631297, 1],
    projektion: [1.080552446421281, 0, 0, 0, 0, 1.9209821269711662, 0, 0, 0.0005208333333332606, 0.0014403292181070168, -1.0000333338888983, -1, 0, 0, -0.40000666677777963, 0] },
  { x: 570, y: 153,
    sicht: [0.5591929034707421, 1.3877787807814457e-17, 0.8290375725550447, 0, 0.24700167370830906, 0.9545852692471811, -0.16660473259058645, 0, -0.7913870544134869, 0.2979378521374664, 0.5337973083207312, 0, 1048.7079827247983, 45.89448889116197, 882.4989340718187, 1],
    projektion: [1.080552446421281, 0, 0, 0, 0, 1.9209821269711662, 0, 0, 0.0007812499999999659, -0.0002057613168724881, -1.0000333338888983, -1, 0, 0, -0.40000666677777963, 0] },
  { x: 539, y: 154,
    sicht: [0.5591929034707457, -4.163336342344337e-17, 0.8290375725550424, 0, 0.2429911786547972, 0.9560816920206521, -0.1638996195202398, 0, -0.7926276451171191, 0.29310032102153516, 0.5346340973162517, 0, 1048.2768027276315, 45.87708949925468, 882.7897686522002, 1],
    projektion: [1.080552446421281, 0, 0, 0, 0, 1.9209821269711662, 0, 0, -0.0005208333333332606, -0.000617283950617331, -1.0000333338888983, -1, 0, 0, -0.40000666677777963, 0] },
  { x: 562, y: 150,
    sicht: [0.5591929034707496, 2.7755575615628914e-17, 0.8290375725550398, 0, 0.2507086149095694, 0.953178187390053, -0.16910509600227397, 0, -0.7902205306862624, 0.3024092311484772, 0.5330104781316299, 0, 1048.6460626696778, 45.88831549057563, 882.5406996763612, 1],
    projektion: [1.080552446421281, 0, 0, 0, 0, 1.9209821269711662, 0, 0, -0.0007812499999999659, 0.0002057613168724881, -1.0000333338888983, -1, 0, 0, -0.40000666677777963, 0] },
];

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
  // D634. Der Fund am Wehr hält die Welt an. Den Text wie im Spiel
  // bestätigen und die Lesepause nicht von der Fahrzeit abziehen.
  const fund = seite.locator('#fundtext-titel:visible', { hasText: /^Am Stauwehr$/ });
  const start = performance.now();
  await fund.waitFor({ state: 'visible', timeout: 14000 });
  const vorFund = performance.now() - start;
  await seite.keyboard.press('Enter');
  await fund.waitFor({ state: 'hidden', timeout: 3000 });
  await seite.waitForTimeout(Math.max(0, 14000 - vorFund));
  await seite.keyboard.up('w');
  await seite.keyboard.up('Shift');
  const spur = await seite.evaluate(() => { window.__hdrquelle.aktiv = false; return window.__hdrquelle; });
  // D615. Schmale Uferdreiecke bei vier Kamerastellungen der Fahrt.
  // Projektion samt Subpixelversatz festhalten, damit ein anderer Bildtakt den
  // Treffer nicht auslässt. Erst nach der unveränderten Bewegungsprobe prüfen.
  const ufer = await seite.evaluate(funde => new Promise((ok, fehler) => {
    const szene = window.__szene;
    let zustand;
    szene.traverse(o => { zustand ??= o.__r3f?.root.getState(); });
    const gl = zustand.gl, render = gl.render;
    const frist = setTimeout(() => fehler(new Error('Hauptbild für Uferprobe fehlt.')), 10000);
    gl.render = function (welt, blick) {
      render.call(gl, welt, blick);
      const ziel = gl.getRenderTarget();
      if (welt !== szene || blick !== zustand.camera || !ziel?.depthTexture) return;
      clearTimeout(frist);
      gl.render = render;
      const masken = new Map(), kamera = blick.clone();
      const schatten = gl.shadowMap.autoUpdate;
      try {
        kamera.matrixAutoUpdate = kamera.matrixWorldAutoUpdate = false;
        gl.shadowMap.autoUpdate = false;
        szene.traverseVisible(o => {
          if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
          if (o.material?.isMeshPhysicalMaterial && o.geometry?.attributes.wasserlauf) return;
          masken.set(o, o.layers.mask);
          o.layers.mask = 0;
        });
        const werte = funde.map(({ x, y, sicht, projektion }) => {
          kamera.matrix.fromArray(sicht);
          kamera.matrixWorld.copy(kamera.matrix);
          kamera.matrixWorldInverse.copy(kamera.matrix).invert();
          kamera.projectionMatrix.fromArray(projektion);
          kamera.projectionMatrixInverse.copy(kamera.projectionMatrix).invert();
          const lese = maske => {
            kamera.layers.mask = maske;
            gl.setRenderTarget(null);
            gl.setRenderTarget(ziel);
            gl.clear(true, true, true);
            render.call(gl, szene, kamera);
            const pixel = new Uint16Array(4);
            gl.readRenderTargetPixels(ziel, x, ziel.height - 1 - y, 1, 1, pixel);
            return Array.from(pixel);
          };
          return { x, y, leer: lese(0), rgba16f: lese(blick.layers.mask) };
        });
        ok({ samples: ziel.samples, werte });
      } catch (e) { fehler(e); }
      finally {
        for (const [o, maske] of masken) o.layers.mask = maske;
        gl.shadowMap.autoUpdate = schatten;
        gl.setRenderTarget(null);
        gl.setRenderTarget(ziel);
        render.call(gl, szene, blick);
      }
    };
  }), UFERSTELLEN);
  writeFileSync(join(ausgabe, 'bericht.json'), JSON.stringify({ url, ...spur, ufer, fehler }, null, 2) + '\n');
  assert.deepEqual(fehler, []);
  assert.ok(spur.bilder >= 60 && spur.belegt >= .9 * spur.bilder, 'Zu wenige belegte Hauptbilder.');
  assert.equal(spur.fehlerbilder, 0, 'Ungültige RGB16F-Werte im Hauptbild. Fundorte und Quelle im Bericht.');
  assert.ok(ufer.samples >= 4, 'Am Wasserrand fehlt die Mehrfachabtastung.');
  for (const { x, y, leer, rgba16f } of ufer.werte) {
    assert.notDeepEqual(rgba16f, leer, 'Kein Wasser an der Prüfstelle ' + x + '/' + y);
    assert.ok(rgba16f.every(b => (b & 0x7c00) !== 0x7c00), 'Ungültiges Wasserpixel bei ' + x + '/' + y);
  }
  console.log(ufer.werte.length + ' feste Uferproben gültig.');
  console.log(spur.bilder + ' gültige HDR-Bilder.');
} finally {
  await browser.close();
}
