/**
 * Bildpaare vor Haustüren (G-153): dieselbe Kamera mit und ohne Schalter (`SCHALTER`, Vorgabe `&hausplanum=0`), ein Browser.
 *   node tools/mess/hausbilder.mjs <ausordner> <port> <region> "<name>=<x,z,grad>;<kamera x,y,z,tx,ty,tz>" …
 * Kameras liefert `npx tsx tools/haussitzcheck.ts <region> --kamera=<index,index>`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { playwright } from './pw.mjs';

const [aus, port, region, ...blicke] = process.argv.slice(2);
if (!aus || !port || !region || !blicke.length) throw Error('Aufruf: hausbilder.mjs <ausordner> <port> <region> "<name>=<x,z,grad>;<kamera>" …');
mkdirSync(aus, { recursive: true });
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  for (const blick of blicke) {
    const [name, rest] = blick.split('='), [ort, kamera] = rest.split(';');
    for (const [stand, schalter] of [['vorher', process.env.SCHALTER ?? '&hausplanum=0'], ['nachher', '']]) {
      const seite = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      seite.on('pageerror', e => console.log(name, stand, 'FEHLER', e.message));
      await seite.goto(`http://127.0.0.1:${port}/?region=${region}&absetzen=${ort}&kamera=${kamera}&fov=55&zeit=.26${schalter}`, { waitUntil: 'domcontentloaded' });
      await seite.waitForFunction(() => document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
      await seite.waitForTimeout(9000);
      await seite.addStyleTag({ content: '* { visibility: hidden !important; } canvas { visibility: visible !important; }' });
      await seite.waitForTimeout(400);
      await seite.screenshot({ path: join(aus, `${name}-${stand}.png`) });
      await seite.close();
      console.log(name, stand);
    }
  }
} finally { await browser.close(); }
