/** node tools/mess/ortsrunde.mjs <name> <port> [wiederholungen] [--zielorte [id] | --welt <weltmanifest.json>] */
import { bildzeiten } from './bildzeiten.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [name, port, wiederholungen = '2', modus, auswahl, ...uebrig] = process.argv.slice(2);
if (uebrig.length || (modus && !['--zielorte', '--welt'].includes(modus)) || (modus === '--welt' && !auswahl)
    || !/^[a-z0-9_-]+$/i.test(name ?? '') || !/^\d+$/.test(port ?? '') || +port < 1 || +port > 65535
    || !/^[1-9]$/.test(wiederholungen)) throw Error('Neuen Messnamen, Vorschauport und optional 1–9 Wiederholungen angeben.');
const aktenordner = new URL('../ort/', import.meta.url);
const optionen = new URLSearchParams(process.env.MESS_ORTSOPTIONEN);
const arten = new Set((process.env.MESS_WELT_ARTEN ?? '').split(',').filter(Boolean));
const weltstrecken = () => {
  const { regionen } = JSON.parse(readFileSync(auswahl, 'utf8'));
  return regionen.flatMap(({ proben }) => proben.filter(p => !arten.size || arten.has(p.art))
    .map(p => [p.id, p.extra, p.ort, '1440x900', 1, 60]));
};
const strecken = modus === '--welt' ? weltstrecken()
  : modus === '--zielorte' ? readdirSync(aktenordner).filter(f => f.endsWith('.json')).sort().flatMap(datei => {
  const a = JSON.parse(readFileSync(new URL(datei, aktenordner)));
  if (!a.laufzeit || (auswahl && a.id !== auswahl)) return [];
  const weg = a.messweg ? 'ort:' + a.id : a.laufzeit.start.join(',');
  const { format, dpr, min } = a.abnahme.bildrate;
  return [[a.id, '&ziel=' + encodeURIComponent(a.id), weg, format, dpr, min]];
}) : [
  ['hof', '&ziel=milbinger', 'hofwest'],
  ['milbinger', '&ziel=milbinger', 'ort:milbinger'],
  ['stauwehr', '&echt=1&stimmung=zielbild', '1045,885,304'],
  ['fels', '&ziel=felsmulde&echt=1&lookfels=1', JSON.parse(readFileSync(new URL('felsmulde.json', aktenordner))).laufzeit.start.join(',')],
  ['fahlmoos', '&region=fahlmoos', '0,0,310'],
];
if (!strecken.length) throw Error('Keine spielbaren Zielorte gefunden.');
const ordner = '.cache/mess/' + name;
mkdirSync('.cache/mess', { recursive: true });
mkdirSync(ordner);
const laeufe = [];
for (let runde = 1; runde <= Number(wiederholungen); runde++) {
  for (const [ort, parameter, strecke, format = '960x540', dpr = 1, min] of strecken) {
    const lauf = name + '-' + runde + '-' + ort;
    try {
      const adresse = new URLSearchParams(parameter);
      for (const [schalter, wert] of optionen) if (!adresse.has(schalter)) adresse.set(schalter, wert);
      const kind = spawnSync(process.execPath, [fileURLToPath(new URL('vergleich.mjs', import.meta.url)),
        lauf, '&' + adresse.toString(), strecke, port, format, String(dpr)], { stdio: 'inherit' });
      if (kind.error) throw kind.error;
      if (kind.status !== 0) throw Error('Prozessende ' + (kind.signal ?? kind.status));
      const d = JSON.parse(readFileSync('.cache/mess/' + lauf + '/bericht.json', 'utf8'));
      if (d.route && (!d.route.fertig || d.route.fehler)) throw Error('Weg unvollständig');
      if (modus && format.split('x').some((mass, i) => d.leinwand?.[i] !== Math.floor(Number(mass) * dpr)))
        throw Error('Zeichenfläche weicht vom Prüfprofil ab: ' + d.leinwand);
      const zeiten = d.route ? d.route.bilder.map(b => b[0]) : d.lauf.zeitpunkte;
      const zeitenMs = zeiten.slice(1).map((t, i) => t - zeiten[i]);
      const { bilder, fps, zielFps, budgetMs, p95Ms, p99Ms, maxMs, ueberBudget,
        davonImRundungsband, rundungsbandMs, ueberBudgetMitAbstand, ueber25ms, ueber50ms,
        alleIntervalleImBudget } = bildzeiten(zeitenMs, Math.max(60, min ?? 60));
      if (bilder !== d.bilder || bilder < 10) throw Error('Unvollständige Bildzeitmessung');
      const mittelErreicht = fps >= zielFps;
      const fpsErreicht = mittelErreicht && alleIntervalleImBudget;
      laeufe.push({ lauf, ort, runde, strecke, format, dpr, leinwand: d.leinwand, bilder, fps,
        zielFps, mittelErreicht, fpsErreicht, budgetMs, alleIntervalleImBudget, p95Ms, p99Ms, maxMs,
        ueberBudget, rundungsbandMs, davonImRundungsband, ueberBudgetMitAbstand, ueber25ms, ueber50ms });
      if (!fpsErreicht) process.exitCode = 1;
    } catch (fehler) {
      laeufe.push({ lauf, ort, runde, fehler: fehler.message });
      process.exitCode = 1;
    }
    writeFileSync(ordner + '/uebersicht.json', JSON.stringify(laeufe, null, 2) + '\n');
  }
}
console.table(laeufe.map(l => l.fehler ? { ort: l.ort, runde: l.runde, fehler: l.fehler } : {
  ort: l.ort, runde: l.runde, format: l.format, bilder: l.bilder, fps: l.fps.toFixed(2),
  p95Ms: l.p95Ms.toFixed(2), p99Ms: l.p99Ms.toFixed(2), maxMs: l.maxMs.toFixed(2),
  ueberBudget: l.ueberBudget, davonImRundungsband: l.davonImRundungsband, zielErreicht: l.fpsErreicht,
}));
