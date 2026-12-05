/** Reproduzierbarer Gang für die Sichtprüfung. Die Kamera folgt den Punkten einer
 * Ortsprobe oder begleitet die Füße der tatsächlich laufenden Spielerin.
 * node tools/mess/ortsblick.mjs <Probe.json[#Blick]> <Ausgabe> <Port> [URL-Parameter]
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { playwright, messSpeicher } from './pw.mjs';

const [quelle, ausgabe, port = '4173', schalter = ''] = process.argv.slice(2);
if (!quelle || !ausgabe) throw Error('Kameraakte und Ausgabeordner angeben.');
const [datei, schluessel] = quelle.split('#');
const akte = JSON.parse(readFileSync(datei, 'utf8'));
const blick = schluessel ? akte[schluessel] : akte;
if (!blick) throw Error('Bildprobe fehlt: ' + quelle);
const probe = { ...blick, schalter: { ...blick.schalter, ...Object.fromEntries(new URLSearchParams(schalter)) } };
if (!ausgabe || !/^\d+$/.test(port) || !Array.isArray(probe.start) || probe.start.length !== 3) throw Error('Probe, Start und Ausgabe prüfen.');
const { punkte, fuss, bilder = 100 } = probe;
if (!fuss && (!punkte || punkte.length < 2 || punkte.some(p => p.length !== 6 || !p.every(Number.isFinite)))) throw Error('Je Kamerastelle Auge und Blickpunkt in Spielkoordinaten angeben.');
const { chromium } = await playwright();
mkdirSync(ausgabe, { recursive: true });
const roh = mkdtempSync(join(tmpdir(), 'brachland-ortsblick-'));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 1120, height: 630 }, storageState: await messSpeicher(port, probe.gelesen) });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  seite.on('console', m => { if (m.type() === 'error' && /WebGL|Shader Error/i.test(m.text())) fehler.push(m.text()); });
  await seite.clock.install();
  const url = new URL('http://127.0.0.1:' + port);
  url.search = new URLSearchParams({ ...probe.schalter, absetzen: probe.start.join(',') }).toString();
  await seite.goto(url.href);
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  await seite.waitForFunction(([x,z]) => {
    let nah;
    window.__szene.traverse(o => {
      if (o.name !== 'Female_Ranger_Body') return;
      const ort = o.getWorldPosition(o.position.clone());
      if (Math.hypot(ort.x - x, ort.z - z) < 3) nah = o;
    });
    if (!nah) return false;
    window.__blickfigur = nah;
    return true;
  }, probe.start, { timeout: 90000 });
  // Kamera unmittelbar vor den vorhandenen Bildpass setzen. So sehen Schatten,
  // Tiefenpuffer und zeitliche Kantenglättung die Bildfolge in richtiger Reihenfolge.
  await seite.evaluate(({ punkte, fuss, fov }) => {
    const figur = window.__blickfigur;
    let wurzel = figur;
    while (!wurzel.__r3f?.root) wurzel = wurzel.parent;
    const st = wurzel.__r3f.root.getState(), cam = st.camera;
    const pass = st.internal.subscribers.find(s => s.priority === 1);

    const ort = figur.position.clone();
    window.__blickPhase = 0;
    st.internal.subscribe({ current: () => {
      figur.getWorldPosition(ort);
      if (fuss) {
        cam.position.fromArray(fuss.auge).add(ort);
        cam.lookAt(ort.x + fuss.blick[0], ort.y + fuss.blick[1], ort.z + fuss.blick[2]);
      } else {
        const t = window.__blickPhase * (punkte.length - 1);
        const k = Math.min(punkte.length - 2, Math.floor(t));
        const wert = j => punkte[k][j] + (punkte[k+1][j] - punkte[k][j]) * (t-k);
        cam.position.set(wert(0), wert(1), wert(2)); cam.lookAt(wert(3), wert(4), wert(5));
      }
      cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    } }, .5, pass.store);
    }, { punkte, fuss, fov: probe.fov ?? 48 });
  await seite.addStyleTag({content: '* { visibility: hidden !important } canvas { visibility: visible !important }'});
  const cdp = await seite.context().newCDPSession(seite);
  await seite.waitForTimeout(5000);
  const zeit = await seite.evaluate(() => Date.now());
  await seite.clock.pauseAt(new Date(zeit + 2500));
  if (fuss) await seite.keyboard.down('w');
  const spur = [];
  for (let i = 0; i < bilder; i++) {
    await seite.evaluate(phase => { window.__blickPhase = phase; }, i / (bilder - 1));
    await seite.clock.runFor(40);
    const ort = await seite.evaluate(() => {
      const figur = window.__blickfigur;
      return figur.getWorldPosition(figur.position.clone()).toArray();
    });
    const { data } = await cdp.send('Page.captureScreenshot', {format:'jpeg', quality:97});
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(join(roh, String(i).padStart(4,'0') + '.jpg'), bytes);
    if (i === 0 || i === bilder - 1 || i === Math.floor(bilder / 2)) writeFileSync(join(ausgabe, 'blick-' + i + '.jpg'), bytes);
    spur.push(ort);
  }
  if (fuss) await seite.keyboard.up('w');
  if (fehler.length) throw Error(fehler.join('\n'));
  if (fuss && Math.hypot(spur.at(-1)[0]-spur[0][0],spur.at(-1)[2]-spur[0][2]) < 1) throw Error('Figur ist weniger als einen Meter gelaufen.');
  const blickbilder = [0, Math.floor(bilder / 2), bilder - 1].flatMap(i => ['-i', join(ausgabe, 'blick-' + i + '.jpg')]);
  execFileSync('ffmpeg', ['-loglevel','error','-y', ...blickbilder, '-filter_complex',
    '[0:v]scale=640:360[a];[1:v]scale=640:360[b];[2:v]scale=640:360[c];[a][b][c]hstack=inputs=3',
    '-frames:v','1','-q:v','2',join(ausgabe,'sichtprobe.jpg')]);
  writeFileSync(join(ausgabe, 'bericht.json'), JSON.stringify({ probe, spur, fehler }));
  execFileSync('ffmpeg', ['-loglevel','error','-y','-framerate','25','-i',join(roh,'%04d.jpg'),'-an','-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',join(ausgabe,'gang.mp4')]);
} finally { await browser.close(); rmSync(roh,{recursive:true,force:true}); }
