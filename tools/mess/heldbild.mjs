/**
 * Gestalten so, wie das Spiel sie zeigt: Loader, `legeGestaltAn` und Clipbank wie in `RegionsSzene`, ohne Welt.
 *   node tools/mess/heldbild.mjs <ziel> "<name>=<pfad.glb>[,…]" "<ansicht>[@Clip:zeit[:Lidschluss]][,…]" [haar]
 * D1845 · Die Brachgängerin mit Feldjacke trägt die Armweite des Spiels. Vorgabe Auf_Stand:0,
 * mit SCHALTER='aufnahmen=0' Idle:0.5. Ein ausdrücklich angegebener Clip hat Vorrang.
 * Heisst ein Modell `mass-…`, trägt es menschliche Maße und Haltung (D1400, sonst `?koerper=1`); Mann oder Frau sagt der Dateiname.
 * `LICHT=foto` davor stellt das weisse Studiolicht der Vorlagen ein, für den Vergleich daneben (D1401).
 * `LICHT=dreh` ist dasselbe Licht, es steht aber zur Kamera statt zur Figur: So sieht auch die Rückseite aus wie im Studio, wenn sich die Person umdreht (D1818).
 * Die Einzelsträhnen laden mit wie im Spiel, `SCHALTER=straehnen=0` zeigt nur die Karten.
 * `ZIEL=<datei>` stellt für die Ansicht `ziel` Haltung und Kamera eines Zielbilds, geschrieben von `koerperbild.ts <name> --stellung <datei>` (D1767).
 * `haar` darf eine Farbe tragen (`Long:#3a2c24`). Ansichten: kopf, schraeg (22 Grad, dort fallen volle Wangen auf, D777), profil, drei, hinten, stand, ruecken, seite, hand (rechte Hand von Nahem), brust, spiel (3,4 m hinter der Figur). Alles in einer Browsersitzung, Dichte 2 wie im Spiel: Die Bilder sind doppelt so gross wie die Masse unten.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { playwright } from './pw.mjs';

const [ziel, modelle, ansichten = 'kopf,drei,stand,ruecken', haar = 'Long'] = process.argv.slice(2);
if (!ziel || !modelle) throw Error('Aufruf: node tools/mess/heldbild.mjs <ziel> "name=pfad.glb" [ansichten] [haar]');
await mkdir(ziel, { recursive: true });
const { outputFiles } = await build({
  stdin: { resolveDir: fileURLToPath(new URL('.', import.meta.url)), loader: 'ts', contents: `
    import * as T from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { MeshoptDecoder } from 'meshoptimizer';
    import { haengeAgxLookEin } from '../../src/scenes/tonwert.ts';
    import { legeGestaltAn, STANDARD_HELD } from '../../src/spieler/held.ts';
    import { straehnenBereit } from '../../src/spieler/straehnen.ts';
    import { HAUTREZEPT_AN } from '../../src/spieler/hautrezept.ts';
    import { bewohnerClips } from '../../src/spieler/bewohnerclips.ts';
    import { stelleGangarme } from '../../src/figur/laufzeit.ts';
    import { STANDCLIP, AUFNAHMEN_HELD } from '../../src/spieler/aufnahmen.ts';
    import { haltungFuer, menschlicheMasse, KOERPER_AN } from '../../src/spieler/koerpermass.ts';
    haengeAgxLookEin();
    const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.CustomToneMapping; r.toneMappingExposure = 2 ** .55;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    r.setPixelRatio(2); document.body.appendChild(r.domElement);
    const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const szene = new T.Scene(), kamera = new T.PerspectiveCamera(28, 1, .05, 50);
    const FOTO = ${['foto', 'dreh'].includes(process.env.LICHT)}, DREH = ${process.env.LICHT === 'dreh'}, LAMPEN = []; // D1401: weisses weiches Licht wie auf den Vorlagen (g150-*), grosse Fläche vorn oben links, Aufheller, grauer Grund
    szene.background = new T.Color(FOTO ? '#7f7f80' : '#77706a');
    szene.add(FOTO ? new T.HemisphereLight('#ffffff', '#8c8a88', 1.55) : new T.AmbientLight(new T.Color(.39, .44, .51), Math.PI));
    for (const [ort, staerke, farbe] of FOTO ? [[[.9, 3.3, -3.4], .62, [1, 1, 1]], [[1.9, 2.9, -2.9], .62, [1, 1, 1]], [[-.2, 3.6, -3.2], .5, [1, 1, 1]], [[-2.6, 2, -2.6], .4, [1, 1, 1]]] : [[[-3, 4, -4], 2.4, [1, .96, .9]], [[3.2, 1.1, -3.3], .65, [.84, .92, 1]], [[2, 2.4, 2.6], 1.4, [.94, .96, 1]]]) {
      const l = new T.DirectionalLight(new T.Color(...farbe), staerke);
      l.position.fromArray(ort); l.target.position.set(0, .92, 0); l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048); l.shadow.normalBias = .002; l.shadow.bias = -.0001; l.shadow.radius = 3;
      Object.assign(l.shadow.camera, { left: -1.3, right: 1.3, bottom: -1.3, top: 1.3, near: 1, far: 10 });
      szene.add(l, l.target); LAMPEN.push([l, l.position.clone()]);
    }
    let figur, bank, clips, mixer, gangkleid, aufnahmen;
    window.lade = async (pfad, haar, koerper) => {
      bank ??= (await lader.loadAsync('/clips.glb')).animations;
      if (figur) szene.remove(figur);
      const modell = await lader.loadAsync(pfad); figur = modell.scene;
      gangkleid = koerper === 'w' && modell.parser.json.meshes.some(m => m.extras?.stuecke?.includes('Feldjacke'));
      const mass = gangkleid ? KOERPER_AN : pfad.startsWith('/mass-');
      if (mass) menschlicheMasse(figur, koerper);
      clips = bewohnerClips(haltungFuer(bank, figur, koerper, mass), modell.animations);
      if (gangkleid && !clips.some(c => c.name === 'Auf_Stand')) {
        aufnahmen ??= (await lader.loadAsync(AUFNAHMEN_HELD)).animations;
        clips = clips.concat(aufnahmen);
      }
      // Kein Vergleich mit dem ungeschalteten Bau oder der falschen Standhand.
      if (pfad.includes('foerster')) {
        const probe = modell.parser.json.materials.some(m => m.extras?.foersterstoff === 5);
        if (probe !== (new URLSearchParams(location.search).get('foersterstoff') === '5'))
          throw Error('Försterprobe und FOERSTERSTOFF=5 stimmen nicht überein');
      }
      const [art, farbe, haut] = haar.split(':');
      const eigen = pfad.match(HAUTREZEPT_AN ? /^\\/mass-([mw]-[a-z]+)/ : /^\\/mass-([mw]-[a-z]+)-schneider/)?.[1]; // D1735: Stofftöne je Figur, D1819: Haut je Figur
      legeGestaltAn(figur, { ...STANDARD_HELD, ...(eigen ? { eigen } : {}), koerper, haar: art, haarfarbe: farbe ?? STANDARD_HELD.haarfarbe, haut: +(haut ?? STANDARD_HELD.haut) }, 'oberflaeche');
      await straehnenBereit();
      szene.add(figur); mixer = new T.AnimationMixer(figur);
    };
    const SICHT = {
      kopf: [[0, 1.60, -.02], [0, .02, -1.65], .40, 672, 848], profil: [[0, 1.58, .03], [1.65, 0, 0], .44, 682, 848],
      schraeg: [[0, 1.60, 0], [-.62, .03, -1.53], .40, 672, 848], drei: [[0, 1.60, 0], [-.9, .05, -1.3], .42, 700, 848], stand: [[0, .90, 0], [0, .1, -5], 1.95, 640, 1100],
      foto: [[0, 1.63, 0], [1.468, .05, -1.108], .40, 672, 848], links: [[0, 1.63, 0], [-1.468, .05, -1.108], .40, 672, 848], oben: [[0, 1.63, 0], [0, 1.5, -.9], .40, 672, 848], // foto: Schrägsicht wie die Profilvorlagen (53 Grad)
      hinten: [[0, 1.60, -.02], [0, .02, 1.65], .40, 672, 848], hals: [[0, 1.3, 0], [0, .35, -1.6], .26, 900, 700], halsl: [[0, 1.3, 0], [-1, .3, -1.2], .26, 900, 700], halsr: [[0, 1.3, 0], [1, .3, -1.2], .26, 900, 700], // Halsausschnitt, 16 cm unter dem Kopf (D1227)
      buste: [[0, 1.49, 0], [0, .02, -3.2], .56, 900, 1000],
      ruecken: [[0, .90, 0], [0, .1, 5], 1.95, 640, 1100], seite: [[0, .90, 0], [5, .1, 0], 1.95, 640, 1100], seiteb: [[0, .90, 0], [-5, .1, 0], 1.95, 640, 1100],
      ganz: [[0, .90, 0], [-3, .1, -4], 1.95, 640, 1100], // schräg von vorn, ganze Figur (D1351)
      halb: [[0, 1.25, 0], [-1.4, .2, -2.4], 1.0, 800, 800], schuh: [[0, .18, 0], [-.8, .35, -1.3], .5, 800, 600],
      hand: [[0, .8, 0], [-.45, .25, -1], .30, 800, 700], brust: [[0, 1.36, 0], [-.5, .1, -1.9], .62, 800, 800],
      spiel: [[0, 1.15, 0], [.6, .9, 3.4], 2.2, 1000, 700],
      abstand3m: [[0,.90,0], [0,0,-3], 1.95, 640, 1100],
    };
    const ZIEL = ${process.env.ZIEL ? await readFile(process.env.ZIEL, 'utf8') : 'null'};
    window.bild = (name, clip, zeit, lid = 0) => {
      figur.traverse(o => { const i = o.morphTargetDictionary?.Lidschluss; if (i !== undefined) o.morphTargetInfluences[i] = lid; });
      const [mitte, weg, hoehe, b, h] = SICHT[name === 'ziel' ? 'stand' : name];
      mixer.stopAllAction();
      if (!clip) {
        clip = gangkleid ? STANDCLIP : 'Idle';
        zeit = clip === 'Idle' ? .5 : 0;
      }
      const c = clips.find(a => a.name === clip); if (!c) throw Error('Clip fehlt ' + clip);
      mixer.clipAction(c).reset().play(); mixer.setTime(zeit);
      if (gangkleid && name !== 'ziel') stelleGangarme(figur, clip);
      if (name === 'ziel') figur.traverse(o => { const k = o.isBone && ZIEL.knochen[o.name]; if (k) { o.quaternion.fromArray(k); o.position.fromArray(k, 4); } });
      szene.updateMatrixWorld(true);
      // Der Kopf wandert mit der Pose; die Kopfansichten folgen ihm.
      const m = new T.Vector3(...mitte);
      if (mitte[1] > 1.4) { const k = figur.getObjectByName('Head').getWorldPosition(new T.Vector3()); m.set(k.x, k.y + .075, k.z); }
      if (name.startsWith('hals')) { const k = figur.getObjectByName('Head').getWorldPosition(new T.Vector3()); m.set(k.x, k.y - .1, k.z + .02); }
      if (name === 'hand') figur.getObjectByName('middle_01_r').getWorldPosition(m);
      kamera.position.copy(m).add(new T.Vector3(...weg)); kamera.lookAt(m);
      kamera.fov = T.MathUtils.radToDeg(2 * Math.atan(hoehe / 2 / Math.hypot(...weg))); kamera.aspect = b / h;
      if (DREH) for (const [l, ort] of LAMPEN) l.position.copy(ort).applyAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-weg[0], -weg[2]));
      kamera.clearViewOffset(); let [bb, hh] = [b, h];
      if (name === 'ziel') { const k = ZIEL.kamera; kamera.position.set(0, k.hoehe, -k.abstand); kamera.lookAt(0, k.hoehe, 0); kamera.fov = T.MathUtils.radToDeg(2 * Math.atan(k.h / 2 / k.f)); kamera.aspect = k.b / k.h; [bb, hh] = [k.b, k.h]; kamera.setViewOffset(k.b, k.h, k.b / 2 - k.quer, 0, k.b, k.h); }
      kamera.updateProjectionMatrix(); r.setSize(bb, hh, false); r.render(szene, kamera);
      r.info.autoReset = true;
      // Haarkanten schreiben ihre Deckung in den Alphakanal. Als PNG kämen sie zu hell heraus und stünden in jeder Bildtafel weiss umrandet da (D929).
      const flach = Object.assign(document.createElement('canvas'), { width: r.domElement.width, height: r.domElement.height }), stift = flach.getContext('2d'); stift.fillStyle = '#000'; stift.fillRect(0, 0, flach.width, flach.height); stift.drawImage(r.domElement, 0, 0);
      return [flach.toDataURL('image/png').split(',')[1], r.info.render.triangles, r.info.render.calls];
    };` },
  bundle: true, write: false, platform: 'browser', target: 'es2022', format: 'iife', logLevel: 'error',
});
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const s = await browser.newPage(), fehler = [];
  s.on('pageerror', e => fehler.push(String(e)));
  s.on('console', m => { if (m.type() === 'error') fehler.push(m.text().slice(0, 300)); });
  const liste = modelle.split(',').map(x => x.split('='));
  await s.route('**/*', async r => {
    const p = new URL(r.request().url()).pathname, m = liste.find(([n]) => p === '/' + n + '.glb');
    if (p === '/clips.glb') return r.fulfill({ body: await readFile(process.env.CLIPS ?? 'public/figuren/held/held-clips.glb') });
    if (p === '/figuren/held/held-clips-aufnahmen.glb') return r.fulfill({ body: await readFile('public' + p) });
    if (m) return r.fulfill({ body: await readFile(resolve(m[1])) });
    // D1690: Stoffkarten der Schneiderei, `SCHNEIDER=1` davor.
    if (/^\/figuren\/held\/schneider\/[\w-]+\.webp$/.test(p)) return r.fulfill({ body: await readFile("public" + p), contentType: 'image/webp' });
    if (/^\/figuren\/held\/(?:gangkleid\/)?[\w-]+-straehnen\.bin$/.test(p)) return r.fulfill({ body: await readFile('public' + p), contentType: 'application/octet-stream' });
    if (/\.(bin|glb|webp)$/.test(p)) { fehler.push('Datei nicht ausgeliefert: ' + p); return r.fulfill({ status: 404, body: '' }); } // D1825: Die Strähnen aus einem Unterordner fehlten, und das Bild zeigte still nur die Haarkarten.
    return r.fulfill({ body: '<!doctype html><body></body>', contentType: 'text/html' });
  });
  const stufe = process.env.FOERSTERSTOFF;
  const weitere = process.env.SCHALTER ? '&' + process.env.SCHALTER : ''; // D1819: etwa SCHALTER='heldfein=1&haut=1'
  await s.goto('http://localhost/' + (process.env.SCHNEIDER === '1' || weitere ? '?schneider=' + (process.env.SCHNEIDER ?? '0') + weitere : ['4','5'].includes(stufe) ? '?foersterstoff=' + stufe : ''));
  await s.addScriptTag({ content: outputFiles[0].text });
  for (const [name, datei] of liste) {
    await s.evaluate(([p, h, k]) => window.lade(p, h, k), ['/' + name + '.glb', haar, /(\/m-|foerster|wirt|bursche|brachgaenger\.)[^/]*$/.test(datei) ? 'm' : 'w']);
    if (process.env.SCHNEIDER === '1') await s.waitForTimeout(1500); // Stoffkarten laden nach
    for (const a of ansichten.split(',')) {
      const [sicht, wann = ''] = a.split('@'), [clip, zeit, lid] = wann.split(':');
      const [bild, dreiecke, aufrufe] = await s.evaluate(p => window.bild(...p), [sicht, clip, Number(zeit ?? 0), Number(lid ?? 0)]);
      await writeFile(join(ziel, `${name}-${a.replace(/[@:]/g, '_')}.png`), Buffer.from(bild, 'base64'));
      console.log(name, a, dreiecke, 'Dreiecke', aufrufe, 'Aufrufe (Hauptbild und Schatten zusammen)');
    }
    if (fehler.length) throw Error(fehler.join('\n'));
    if (stufe === '5' && name === 'mass-m-foerster' && process.env.LICHT === 'foto' && ansichten.split(',').includes('stand')) {
      const { farbvergleich, VORHER } = await import('./foersterstoff.mjs');
      const werte = await farbvergleich(VORHER, join(ziel, name + '-stand.png'));
      console.log('Westenmittel, sRGB 0–255 und linear, Helligkeit Y', JSON.stringify(werte, null, 2));
    }
  }
} finally { await browser.close(); }
