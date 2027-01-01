/** Ortsbezogene Quellen zusammenführen. Eine Ortsakte gilt ausschließlich für ihre Region und ID. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
// Registerpfade mit Schrägstrich, auch unter Windows.
import { join } from 'node:path/posix';
import { z } from 'zod';
import { Hofbauten, Ort, Region, Revierkarte, Strecke } from '../src/data/schema.js';
import { Akte } from './ortlogik.js';

function dateien<T>(ordner: string, schema: { parse: (wert: unknown) => T }) {
  return readdirSync(ordner).filter(name => name.endsWith('.json')).sort().map(name => {
    const pfad = join(ordner, name);
    return { pfad, daten: schema.parse(JSON.parse(readFileSync(pfad, 'utf8'))) };
  });
}

interface Ortseintrag {
  id: string;
  name: string;
  region: string;
  quellen: string[];
  akte: string | null;
  zielbild: string | null;
  kameras: string[];
  freigabe: string | null;
  offen: string[];
}

export function ortinventar() {
  const regionen = dateien('content/regions', Region);
  const orte = new Map<string, Ortseintrag>();
  function eintragen(region: string, id: string, name: string, quelle: string) {
    if (!regionen.some(r => r.daten.id === region)) throw new Error(`${quelle}: unbekannte Region ${region}`);
    const schluessel = `${region}/${id}`;
    let ort = orte.get(schluessel);
    if (!ort) {
      ort = { region, id, name, quellen: [], akte: null, zielbild: null, kameras: [], freigabe: null, offen: [] };
      orte.set(schluessel, ort);
    }
    ort.quellen.push(quelle);
    return ort;
  }
  for (const { daten, pfad } of regionen) {
    if (daten.enklave) eintragen(daten.id, 'enklave', daten.enklave.name, pfad + '#enklave');
    for (const ort of daten.verborgeneOrte ?? []) eintragen(daten.id, ort.id, ort.name, pfad + '#verborgeneOrte/' + ort.id);
  }
  for (const { daten, pfad } of dateien('content/orte', Ort)) eintragen(daten.region, daten.id, daten.name, pfad);
  for (const { daten, pfad } of dateien('content/reviere', Revierkarte)) {
    for (const revier of daten.reviere) eintragen(daten.region, revier.id, revier.name, pfad + '#reviere/' + revier.id);
  }
  for (const { daten, pfad } of dateien('content/strecken', Strecke)) {
    for (const s of daten.stationen) {
      eintragen(daten.region, s.zuflucht ?? `${daten.id}-${s.id}`, s.name, pfad + '#stationen/' + s.id);
    }
  }
  const hofdatei = 'content/hofbauten.json';
  for (const hof of Hofbauten.parse(JSON.parse(readFileSync(hofdatei, 'utf8'))).hofbauten) {
    eintragen(hof.region, 'hof' + hof.gebaeude, 'Hof ' + hof.gebaeude, hofdatei + '#gebaeude/' + hof.gebaeude);
  }
  const register = z.object({ bauwerke: z.array(z.object({ name: z.string(), region: z.string().default('oental') })) });
  for (const pfad of ['public/bauten/register.json', 'public/bauten-ziel/register.json']) {
    for (const bau of register.parse(JSON.parse(readFileSync(pfad, 'utf8'))).bauwerke) {
      eintragen(bau.region, bau.name, bau.name, pfad + '#' + bau.name);
    }
  }
  const ledger = new Set(Array.from(readFileSync('docs/_INDEX.md', 'utf8').matchAll(/^\| (D\d+) \|/gm), m => m[1]));
  for (const { pfad, daten } of dateien('tools/ort', Akte)) {
    if (pfad !== `tools/ort/${daten.id}.json`) throw new Error(`${pfad}: Dateiname passt nicht zur ID ${daten.id}`);
    const ort = eintragen(daten.region, daten.id, daten.name, pfad);
    ort.name = daten.name;
    ort.akte = pfad;
    ort.zielbild = daten.zielbild.bild;
    ort.kameras = daten.kameras.map(k => k.name);
    ort.freigabe = daten.zielbild.freigabe;
    if (!existsSync(ort.zielbild) || !statSync(ort.zielbild).isFile()) ort.offen.push('Zielbilddatei fehlt');
    if (!ort.freigabe) ort.offen.push('Zielbildfreigabe offen');
    else if (!ledger.has(ort.freigabe)) ort.offen.push('Freigabeverweis fehlt im Ledger');
    if (!daten.laufzeit) ort.offen.push('Spielzugang fehlt');
  }
  for (const ort of orte.values()) {
    if (!ort.akte) ort.offen.push('Ortsakte fehlt', 'Zielbild unzugeordnet', 'Messkamera unzugeordnet', 'Freigabe unbelegt');
  }
  return regionen.map(({ daten }) => ({
    region: daten.id, name: daten.name,
    orte: [...orte.values()].filter(o => o.region === daten.id).sort((a, b) => a.id.localeCompare(b.id, 'de')),
  }));
}
