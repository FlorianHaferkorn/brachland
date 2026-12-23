/** GPU-Kosten der Kronen des Stauwehrmodells als gepaarte Passdifferenz bei festem Blick. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { playwright } from './pw.mjs';

const [ordner, port, modus = 'anteil'] = process.argv.slice(2);
if (!['anteil','farbe','maske'].includes(modus) || !ordner || !/^\d+$/.test(port ?? '')) throw Error('Neuen Ausgabeordner und Vorschauport angeben.');
mkdirSync(ordner);
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  await seite.goto('http://127.0.0.1:' + port + '/?ziel=stauwehr&absetzen=1045,885,304&zeit=.26&kontur=0&kronenalpha=' + Number(modus === 'maske') + '&kronenvergleich=' + Number(modus === 'farbe'));
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  await seite.waitForTimeout(15000);
  const daten = await seite.evaluate(async modus => {
    const szene = window.__szene;
    let wurzel;
    szene.traverse(o => { if (o.__r3f?.root) wurzel = o.__r3f.root; });
    const zustand = wurzel.getState(), renderer = zustand.gl, gl = renderer.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext) throw Error('GPU-Timer fehlt.');
    const kronen = new Set();
    szene.traverse(o => {
      if (o.name.startsWith('Laubkarten:')) o.traverse(k => { if (k.isMesh) kronen.add(k); });
      if (o.isMesh && /^(WaldLaub|WaldNadeln|Weide\d+_Krone)(-Feld\d+)?$/.test(o.name)) kronen.add(o);
    });
    if (!kronen.size) throw Error('Stauwehrkronen fehlen.');
    const gruppen = [], tiefen = [];
    for (const o of kronen) {
      if (o.parent?.userData.setzeKronenfarbe && !gruppen.includes(o.parent)) gruppen.push(o.parent);
      if (o.customDepthMaterial) tiefen.push([o, o.customDepthMaterial]);
    }
    if (modus === 'farbe' && !gruppen.length || modus === 'maske' && !tiefen.length) throw Error('Kandidat fehlt.');
    function schalte(an) {
      if (modus === 'farbe') for (const o of gruppen) o.userData.setzeKronenfarbe(an);
      if (modus === 'maske') for (const [o, m] of tiefen) o.customDepthMaterial = an ? m : undefined;
    }
    const render = renderer.render, zeichne = renderer.renderBufferDirect, schatten = renderer.shadowMap.render;
    let pass = '', ziel = '', ohne = false, abfrage = null, fertig = null, aufrufe = 0, dreiecke = 0;
    function beginne() {
      gl.finish(); // Vorherige Pässe außerhalb des GPU-Zeitfensters abschließen.
      abfrage = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, abfrage);
    }
    function beende() {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      fertig = abfrage;
      abfrage = null;
    }
    renderer.render = function (s, k) {
      const vorher = pass;
      pass = s !== szene ? '' : k === zustand.camera ? 'Hauptbild' : 'Spiegel';
      const messen = pass && pass === ziel && !fertig;
      if (messen && pass === 'Spiegel') beginne();
      try { return render.apply(this, arguments); }
      finally {
        if (messen && abfrage) beende();
        pass = vorher;
      }
    };
    renderer.shadowMap.render = function () {
      const vorher = pass;
      const haupt = vorher === 'Hauptbild' && !fertig;
      pass = 'Schatten';
      if (haupt && ziel === pass) beginne();
      try { return schatten.apply(this, arguments); }
      finally {
        if (haupt && ziel === pass && abfrage) beende();
        pass = vorher;
        if (haupt && ziel === 'Hauptbild') beginne();
      }
    };
    renderer.renderBufferDirect = function (kamera, s, geo, mat, o, gruppe) {
      if (abfrage && pass === ziel && kronen.has(o)) {
        const n = Math.min(geo.drawRange.count, gruppe?.count ?? Infinity, (geo.index ?? geo.attributes.position).count);
        aufrufe++;
        dreiecke += (o.isInstancedMesh ? o.count : 1) * n / 3;
        if (ohne && modus === 'anteil') return;
      }
      return zeichne.apply(this, arguments);
    };
    const bild = () => new Promise(ok => requestAnimationFrame(ok));
    const paare = [];
    async function messe(art, aus) {
      // Zwei volle Bilder zwischen Proben, damit Spiegel und TAA wieder reguläre Eingaben haben.
      await bild(); await bild();
      gl.getParameter(ext.GPU_DISJOINT_EXT);
      schalte(aus);
      ziel = art; ohne = aus; aufrufe = 0; dreiecke = 0;
      for (let i = 0; !fertig && i < 12; i++) await bild();
      ziel = '';
      if (!fertig) throw Error('Messpass fehlt: ' + art);
      const q = fertig; fertig = null;
      try {
        for (let i = 0; !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && i < 120; i++) await bild();
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) throw Error('GPU-Abfrage ohne Ergebnis');
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return null;
        return { ms: gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6, aufrufe, dreiecke };
      } finally { gl.deleteQuery(q); }
    }
    try {
      const arten = modus === 'maske' ? ['Schatten'] : modus === 'farbe' ? ['Hauptbild', 'Spiegel'] : ['Hauptbild', 'Spiegel', 'Schatten'];
      if (modus !== 'anteil') {
        for (const an of [false,true,false]) { schalte(an); for (let i=0; i<8; i++) await bild(); }
      }
      for (let r = 0; r < 18; r++) {
        for (let i = 0; i < arten.length; i++) {
          const art = arten[(i+r)%arten.length], erstOhne = r % 2 === 1;
          const a = await messe(art, erstOhne), b = await messe(art, !erstOhne);
          if (!a || !b) continue;
          if (!a.dreiecke || a.dreiecke !== b.dreiecke) continue;
          const [voll, alternative] = erstOhne ? [b,a] : [a,b];
          paare.push({ art, r, voll, alternative, differenzMs: voll.ms - alternative.ms });
        }
      }
      return { paare, kronennetze: kronen.size, leinwand: [gl.drawingBufferWidth, gl.drawingBufferHeight] };
    } finally {
      schalte(false);
      renderer.renderBufferDirect = zeichne; renderer.shadowMap.render = schatten; renderer.render = render;
    }
  }, modus);
  writeFileSync(ordner + '/bericht.json', JSON.stringify({ ...daten, modus, fehler }, null, 2));
  for (const art of (modus === 'farbe' ? ['Hauptbild','Spiegel'] : modus === 'maske' ? ['Schatten'] : ['Hauptbild','Spiegel','Schatten'])) {
    const werte = daten.paare.filter(p => p.art === art).map(p => p.differenzMs).sort((a,b) => a-b);
    console.log(art, werte.length, 'Paare, Median (ms)', (werte[Math.floor((werte.length-1)/2)] + werte[Math.floor(werte.length/2)])/2);
    if (werte.length < 10) process.exitCode = 1;
  }
  if (daten.leinwand[0] !== 1440 || daten.leinwand[1] !== 900) throw Error('Unerwartete Zeichenauflösung: ' + daten.leinwand.join(' × '));
  if (fehler.length) process.exitCode = 1;
} finally { await browser.close(); }
