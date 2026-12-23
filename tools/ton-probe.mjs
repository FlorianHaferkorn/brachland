// D824. Rendert die Klänge des Stücks in einem OfflineAudioContext zu WAV-Dateien und meldet Spitze und
// Effektivwert: stumm oder übersteuert fällt ohne Lautsprecher auf. Abhören ersetzt das nicht.
// Aufruf: node tools/ton-probe.mjs [ordner]   (Vorgabe .cache/ton)
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const PW = process.env.PW_DIR ?? '.cache/mess';
const { chromium } = await import(path.resolve(PW, 'node_modules/playwright/index.mjs'));
const ordner = process.argv[2] ?? '.cache/ton';
await mkdir(ordner, { recursive: true });
const { outputFiles: [bundel] } = await build({ entryPoints: ['src/ton/stueckklang.ts'], bundle: true, write: false, format: 'iife', globalName: 'K' });

const PROBEN = {
  heulen: [3.5, 'K.heulen(c, c.destination, 0.1, 1)'],
  knurren: [1, 'K.knurren(c, c.destination, 0.1, 1)'],
  hecheln: [1.2, 'K.hecheln(c, c.destination, 0.1, 1)'],
  reinigen: [6, 'const g = K.griffKlang(c, c.destination); for (let t = 0; t < 2.6; t += 0.05) c.suspend(t + 0.05).then(() => { g.setze(t / 2.55, c.currentTime); c.resume(); }); c.suspend(2.7).then(() => { K.befreit(c, c.destination, c.currentTime); c.resume(); })'],
  getoetet: [3, 'K.verstummt(c, c.destination, 0.1)'],
  dorf: [5, 'K.holzschlag(c, c.destination, 0.1, 1); K.holzschlag(c, c.destination, 1.2, 1); K.huhn(c, c.destination, 2, 0.8); K.stimmen(c, c.destination, 3, 0.7)'],
  mulde: [3.5, 'const e = K.echo(c, c.destination); K.tropfen(c, e, 0.1, 1); K.tropfen(c, e, 1.3, 1); K.tropfen(c, e, 2.1, 1)'],
};

const browser = await chromium.launch();
const seite = await browser.newPage();
await seite.addScriptTag({ content: bundel.text });
let schlecht = 0;
for (const [name, [dauer, code]] of Object.entries(PROBEN)) {
  const werte = await seite.evaluate(async ([dauer, code]) => {
    const c = new OfflineAudioContext(1, Math.round(dauer * 44100), 44100);
    new Function('c', 'K', code)(c, window.K);
    return Array.from((await c.startRendering()).getChannelData(0), v => +v.toFixed(5));
  }, [dauer, code]);
  const spitze = werte.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const rms = Math.sqrt(werte.reduce((s, v) => s + v * v, 0) / werte.length);
  const kopf = Buffer.alloc(44);
  kopf.write('RIFF', 0); kopf.writeUInt32LE(36 + werte.length * 2, 4); kopf.write('WAVEfmt ', 8);
  kopf.writeUInt32LE(16, 16); kopf.writeUInt16LE(1, 20); kopf.writeUInt16LE(1, 22); kopf.writeUInt32LE(44100, 24);
  kopf.writeUInt32LE(88200, 28); kopf.writeUInt16LE(2, 32); kopf.writeUInt16LE(16, 34); kopf.write('data', 36); kopf.writeUInt32LE(werte.length * 2, 40);
  const daten = Buffer.alloc(werte.length * 2);
  werte.forEach((v, i) => daten.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  await writeFile(path.join(ordner, `${name}.wav`), Buffer.concat([kopf, daten]));
  const ok = spitze > 0.02 && spitze < 0.99;
  if (!ok) schlecht++;
  console.log(name.padEnd(10), 'Spitze', spitze.toFixed(3), 'Effektiv', rms.toFixed(4), ok ? '' : '  <-- stumm oder übersteuert');
}
await browser.close();
process.exit(schlecht ? 1 : 0);
