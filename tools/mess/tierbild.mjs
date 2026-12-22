/**
 * Tiere mit Gelenken im Prüfstand: gleicher Lader, gleiche Tonwertkurve wie im Spiel, ohne Welt.
 *   node tools/mess/tierbild.mjs <ziel> "<name>=<pfad.glb>[,…]" "<ansicht>[@Clip:zeit][,…]" [verborgene Netze mit +]
 * Ohne Angabe bleiben Fernstufen (`…_fern`) verborgen.
 * Ansichten: drei, seite, vorn, oben, hinten, kopf. Der Ausschnitt folgt der Hüllkugel des Modells.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { playwright } from './pw.mjs';

const [ziel, modelle, ansichten = 'drei,seite,vorn', ohne = ''] = process.argv.slice(2);
if (!ziel || !modelle) throw Error('Aufruf: node tools/mess/tierbild.mjs <ziel> "name=pfad.glb" [ansichten] [verborgenes Netz]');
await mkdir(ziel, { recursive: true });
const { outputFiles } = await build({
  stdin: { resolveDir: fileURLToPath(new URL('.', import.meta.url)), loader: 'ts', contents: `
    import * as T from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { MeshoptDecoder } from 'meshoptimizer';
    import { haengeAgxLookEin } from '../../src/scenes/tonwert.ts';
    haengeAgxLookEin();
    const r = new T.WebGLRenderer({ antialias: true });
    r.toneMapping = T.CustomToneMapping; r.toneMappingExposure = 2 ** .55; r.shadowMap.enabled = true;
    document.body.appendChild(r.domElement);
    const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), szene = new T.Scene(), kamera = new T.PerspectiveCamera(28, 1.5, .02, 100);
    szene.background = new T.Color('#77706a');
    szene.add(new T.HemisphereLight(new T.Color(.62, .7, .82), new T.Color(.3, .26, .21), 2.2));
    const boden = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#5b544c', roughness: .95 })); boden.receiveShadow = true; szene.add(boden);
    const sonne = new T.DirectionalLight(new T.Color(1, .93, .82), 3); sonne.castShadow = true; sonne.shadow.mapSize.set(2048, 2048); szene.add(sonne, sonne.target);
    let tier, clips, mixer, kugel, kasten;
    window.lade = async (pfad, ohne) => {
      if (tier) szene.remove(tier);
      const g = await lader.loadAsync(pfad); tier = g.scene; clips = g.animations; mixer = new T.AnimationMixer(tier); szene.add(tier); tier.updateMatrixWorld(true);
      tier.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (ohne ? ohne.split('+').includes(o.name) : o.name.endsWith('_fern')) o.visible = false; } });
      kasten = new T.Box3().setFromObject(tier, true); kugel = kasten.getBoundingSphere(new T.Sphere());
      const R = kugel.radius; sonne.position.copy(kugel.center).add(new T.Vector3(-.6, 1.1, -.75).multiplyScalar(R * 3)); sonne.target.position.copy(kugel.center);
      Object.assign(sonne.shadow.camera, { left: -R * 1.3, right: R * 1.3, top: R * 1.3, bottom: -R * 1.3, near: R * .5, far: R * 8 }); sonne.shadow.camera.updateProjectionMatrix(); sonne.shadow.normalBias = R * .004;
      return clips.map(c => c.name + ' ' + c.duration.toFixed(2)).join(', ');
    };
    const SICHT = { drei: [[-.8, .32, -1], 1], seite: [[-1, .12, 0], 1], rechts: [[1, .12, 0], 1], vorn: [[0, .15, -1], .8], oben: [[0, 1, .001], 1], hinten: [[.7, .4, 1], 1], kopf: [[-.75, .25, -1], .34] };
    window.bild = (sicht, clip, zeit) => {
      mixer.stopAllAction();
      if (clip) { const c = clips.find(a => a.name === clip); if (!c) throw Error('Clip fehlt ' + clip); mixer.clipAction(c).reset().play(); mixer.setTime(zeit); }
      const [weg, f] = SICHT[sicht], m = kugel.center.clone(); if (sicht === 'kopf') { m.z = kasten.min.z + (kasten.max.z - kasten.min.z) * .14; }
      const R = kugel.radius * f; kamera.position.copy(m).addScaledVector(new T.Vector3(...weg).normalize(), R * 3.5); kamera.lookAt(m);
      r.setSize(1200, 800, false); r.info.reset(); r.render(szene, kamera);
      return [r.domElement.toDataURL('image/png').split(',')[1], r.info.render.triangles, r.info.render.calls];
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
    return m ? r.fulfill({ body: await readFile(resolve(m[1])) }) : r.fulfill({ body: '<!doctype html><body></body>', contentType: 'text/html' });
  });
  await s.goto('http://localhost/');
  await s.addScriptTag({ content: outputFiles[0].text });
  for (const [name] of liste) {
    console.log(name, await s.evaluate(([p, o]) => window.lade(p, o), ['/' + name + '.glb', ohne]));
    for (const a of ansichten.split(',')) {
      const [sicht, wann = ''] = a.split('@'), [clip, zeit = 0] = wann.split(':');
      const [bild, dreiecke, aufrufe] = await s.evaluate(p => window.bild(...p), [sicht, clip, Number(zeit)]);
      await writeFile(join(ziel, `${name}-${a.replace(/[@:]/g, '_')}${ohne ? '-ohne' : ''}.png`), Buffer.from(bild, 'base64'));
      console.log(' ', a, dreiecke, 'Dreiecke', aufrufe, 'Aufrufe (Hauptbild und Schatten)');
    }
    if (fehler.length) throw Error(fehler.join('\n'));
  }
} finally { await browser.close(); }
