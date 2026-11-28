/** Spielbare M1-Stichprobe in beiden Regionen. Aufruf: node tools/mess/ortsrunde.mjs <neuer-name> <port> [wiederholungen] */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [name, port, wiederholungen = '2'] = process.argv.slice(2);
if (!/^[a-z0-9_-]+$/i.test(name ?? '') || !/^\d+$/.test(port ?? '') || +port < 1 || +port > 65535
    || !/^[1-9]$/.test(wiederholungen)) throw Error('Neuen Messnamen, Vorschauport und optional 1–9 Wiederholungen angeben.');
const fels = JSON.parse(readFileSync(new URL('../ort/felsmulde.json', import.meta.url)));
const strecken = [
  ['hof', '&ziel=milbinger', 'hofwest'],
  ['milbinger', '&ziel=milbinger', 'ort:milbinger'],
  ['stauwehr', '&echt=1&stimmung=zielbild', '1045,885,304'],
  ['fels', '&ziel=felsmulde&echt=1&lookfels=1', fels.laufzeit.start.join(',')],
  ['fahlmoos', '&region=fahlmoos', '0,0,310'],
];
const ordner = '.cache/mess/' + name;
mkdirSync('.cache/mess', { recursive: true });
mkdirSync(ordner);
const laeufe = [];
for (let runde = 1; runde <= Number(wiederholungen); runde++) {
  for (const [ort, parameter, strecke] of strecken) {
    const lauf = name + '-' + runde + '-' + ort;
    const kind = spawnSync(process.execPath, [fileURLToPath(new URL('vergleich.mjs', import.meta.url)), lauf, parameter, strecke, port], { stdio: 'inherit' });
    if (kind.status !== 0) throw Error('Messung abgebrochen: ' + lauf);
    const d = JSON.parse(readFileSync('.cache/mess/' + lauf + '/bericht.json', 'utf8'));
    if (d.route && (!d.route.fertig || d.route.fehler)) throw Error('Weg unvollständig: ' + lauf);
    const zeiten = d.route ? d.route.bilder.map(b => b[0]) : d.lauf.zeitpunkte;
    const ueber25ms = zeiten.slice(1).filter((t, i) => t - zeiten[i] > 25).length;
    laeufe.push({ lauf, ort, runde, fps: d.fps, p95Ms: d.p95Ms, maxMs: d.maxMs, ueber25ms, ueber50ms: d.ueber50ms });
    writeFileSync(ordner + '/uebersicht.json', JSON.stringify(laeufe, null, 2) + '\n');
  }
}
console.table(laeufe);
