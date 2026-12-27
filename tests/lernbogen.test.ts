/** D1527. Reihenfolge laut Ortsdaten, keine Simulation von Spielwegen. Setzungen in docs/LERNBOGEN.md. */
import { deepStrictEqual, ok } from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Fragment, GegnerDaten, Ort, Strecke, type Lektion } from '../src/data/schema.js';
import { baueLernbogen, type Lernbogen } from '../src/spiel/lernbogen.js';
import { SPIELERIN } from '../src/kampf/echtzeit.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';

const lies = (pfad: string): unknown => JSON.parse(readFileSync(new URL('../content/' + pfad + '.json', import.meta.url), 'utf8'));
const weg = Strecke.parse(lies('strecken/weg-nach-brannburg'));
const auftraege = readdirSync(new URL('../content/auftraege/', import.meta.url))
  .filter(name => name.endsWith('.json')).map(name => Auftrag.parse(lies('auftraege/' + name.slice(0, -5))));

type Regel = Lektion | 'fund' | 'schwimmen';

function luecken(stationen: Strecke['stationen'], vorlauf?: Lernbogen['vorlauf']): string[] {
  const gelernt = new Map<Regel, string>();
  const ersteProbe = new Map<Regel, string>();
  const meldungen: string[] = [];

  function pruefe(regel: Regel, ort: string) {
    if (!gelernt.has(regel) && !ersteProbe.has(regel)) ersteProbe.set(regel, ort);
  }

  for (const s of stationen) {
    // Erst die Gefahr prüfen. Eine Lektion am selben Gegner gibt keinen Vorlauf.
    for (const { art } of s.gegner) {
      const gegner = GegnerDaten.parse(lies('gegner/' + art));
      const schlaege = [gegner.schlag, ...(gegner.kette ?? [])];
      if (schlaege.some(h => h.schaden > 0)) pruefe('ausdauer', s.id);
      if (schlaege.some(h => h.durch)) pruefe('rolle', s.id);
      if (schlaege.some(h => h.haltungsschaden >= SPIELERIN.haltungMax / 2)) pruefe('haltung', s.id);
      if (schlaege.length > 1 && schlaege.every(h => !h.durch)) {
        pruefe('block', s.id);
        pruefe('parade', s.id);
      }
      // Ein reinigbares Tier allein verlangt noch keinen Griff.
      if (gegner.reinigen && s.lehrt.includes('reinigen')) pruefe('reinigen', s.id);
    }
    for (const regel of [...s.lehrt, ...(vorlauf?.get(s.id) ?? [])]) {
      if (regel === 'rast' && (!s.zuflucht || Ort.parse(lies('orte/' + s.zuflucht)).art !== 'zuflucht')) continue;
      if (!gelernt.has(regel)) gelernt.set(regel, s.id);
    }
    if (s.fragment) {
      const fund = Fragment.parse(lies('fragmente/' + s.fragment));
      if (fund.fundstelle === 'weiher') pruefe('schwimmen', s.id);
      if (!gelernt.has('fund')) gelernt.set('fund', s.id);
    }
  }
  for (const [regel, ort] of ersteProbe) {
    const wann = gelernt.get(regel);
    meldungen.push(`${regel} @ ${ort} → ${wann === ort ? 'gleichzeitig' : wann ?? 'fehlt'}`);
  }

  // Auftragszweige getrennt betrachten. Die Dateireihenfolge sagt nichts über den Spielweg.
  for (const { id, ziel } of auftraege) {
    function voraussetzung(regel: Regel) {
      if (!gelernt.has(regel)) meldungen.push(`${regel} @ ${id} → fehlt`);
    }
    if (ziel.art === 'finde') {
      voraussetzung('fund');
      const fund = Fragment.parse(lies('fragmente/' + ziel.fragment));
      if (fund.fundstelle === 'weiher') voraussetzung('schwimmen');
    }
    if (ziel.art === 'reinige') voraussetzung('reinigen');
    if (ziel.art === 'regent' && talwandelBeiRast({ regenten: [ziel.regent], geheilt: [], besiegt: [] })) {
      voraussetzung('rast');
    }
  }
  return meldungen.sort();
}

// Die Kennung umfasst auch den Ort der verspäteten Einführung. Verschieben fällt dadurch auf.
const bekannt: Record<string, string> = {
  'ausdauer @ hof-am-fahrweg → gleichzeitig': 'Der Fuchs kann schon während der ersten Angriffskette treffen.',
  'rolle @ steig → gleichzeitig': 'Den ersten Rammstoß kann man nicht blocken.',
  'haltung @ steig → tor': 'Der Keiler nimmt mit einem vollen Treffer mehr als die halbe Grundhaltung.',
  'reinigen @ steigfuss → gleichzeitig': 'Schon beim ersten Griff kann der zweite Keiler angreifen.',
  'block @ furt → gleichzeitig': 'Die erste Deckungslektion beginnt am Doppelbiss.',
  'parade @ furt → gleichzeitig': 'Der Wolf setzt nach, bevor man eine einzelne Parade üben konnte.',
  'schwimmen @ was-der-tresen-weiss → fehlt': 'Bei hohem Pegel liegt die Tafel im Weiher. Die Furt lehrt Abwehr.',
};

test('Nur die bekannten Prüfungen ohne frühere Einführung bleiben übrig', () => {
  const gefunden = luecken(weg.stationen);
  for (const fall of gefunden) console.log(fall, bekannt[fall] ?? 'NEU – Einführung fehlt oder kommt zu spät.');
  deepStrictEqual(gefunden, Object.keys(bekannt).sort(), 'Neue oder entfallene Lücke im Lernbogen');
});

test('?lernbogen=1 gibt allen sieben Regeln Vorlauf', () => {
  // Hier zählen nur Stations-IDs. Die Ortsumrechnung prüft lernbogen-aufstellung.test.ts.
  const plan = baueLernbogen(weg.region, ort => ort, '?lernbogen=1');
  ok(plan);
  const funde = luecken(weg.stationen, plan.vorlauf);
  for (const fall of Object.keys(bekannt)) {
    const [probe] = fall.split(' → ');
    const [regel] = probe.split(' @ ');
    const orte = weg.stationen.filter(s => plan.vorlauf.get(s.id)?.some(l => l === regel)).map(s => s.id);
    console.log('?lernbogen=1', probe, funde.includes(fall) ? 'offen – ' + bekannt[fall] : 'geschlossen durch ' + orte.join(', '));
  }
  deepStrictEqual(funde, []);
  const ohneWeiher = new Map(plan.vorlauf);
  ohneWeiher.delete('remise');
  deepStrictEqual(luecken(weg.stationen, ohneWeiher), ['schwimmen @ was-der-tresen-weiss → fehlt']);
  const ohneHof = new Map(plan.vorlauf);
  ohneHof.delete('hof-am-fahrweg');
  const ohneAbwehr = luecken(weg.stationen, ohneHof);
  ok(ohneAbwehr.includes('parade @ furt → gleichzeitig'));
  ok(ohneAbwehr.includes('haltung @ steig → tor'));
});

test('Eine frühere Rolle hilft, eine vorgezogene Schlagfolge fällt auf', () => {
  const probe = structuredClone(weg.stationen);
  probe[0].lehrt.push('rolle');
  const hof = probe.find(s => s.id === 'hof-am-fahrweg');
  ok(hof);
  hof.gegner = [{ art: 'wolf', anzahl: 1 }];
  const funde = luecken(probe);
  ok(!funde.some(f => f.startsWith('rolle @')));
  ok(funde.includes('parade @ hof-am-fahrweg → furt'));
});

test('Ohne Fund, Griff und Rast auf der Strecke fehlt den späteren Zielen die Einführung', () => {
  const probe = weg.stationen.map(s => ({
    ...s, fragment: undefined, lehrt: s.lehrt.filter(l => l !== 'rast' && l !== 'reinigen'),
  }));
  const funde = luecken(probe);
  ok(funde.includes('fund @ die-letzte-kerbe → fehlt'));
  ok(funde.includes('reinigen @ ein-gelege-ohne-fahl → fehlt'));
  ok(funde.includes('rast @ was-im-stau-liegt → fehlt'));
});
