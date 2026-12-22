import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { ladePlatz, oeffne, schluessel, schreibePlatz, type Ablage, type Fassung } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { neueTauchluft } from '../src/spieler/tauchen.js';

function neueAblage() {
  const daten = new Map<string, unknown>();
  let warte: Promise<boolean> | undefined;
  const ablage: Ablage = {
    lies: async k => structuredClone(daten.get(k)),
    schreibe: async (k, wert) => { daten.set(k, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      if (warte) {
        const erfolg = await warte;
        warte = undefined;
        if (!erfolg) throw new Error('Rastschreibung abgebrochen');
      }
      daten.set(aktuell, structuredClone(huelle));
      if (raste || !daten.has(rast)) daten.set(rast, structuredClone(huelle));
    },
  };
  return {
    ablage,
    speichere: neueRastschreibung(async (stand, opt) => {
      try { return (await schreibePlatz(ablage, 1, stand, opt)).ok; }
      catch { return false; }
    }),
    haltePaar() {
      let bestaetige!: (erfolg: boolean) => void;
      warte = new Promise<boolean>(r => { bestaetige = r; });
      return bestaetige;
    },
    async lies(art: Fassung) {
      const stand = oeffne(await ablage.lies(schluessel(1, art)), ergaenzeStand);
      ok(stand.art === 'ok', 'Spielstand muss lesbar sein');
      return stand.huelle.spiel;
    },
  };
}

const start: Spielstand = { ...LEERER_STAND, beutel: { tauchzeug: 1 }, tauchluft: { liter: 42, fuellung: 0 } };
const rastoptionen = { rast: true, fuelltTauchluft: true };

test('Abbruch verwirft die Füllung auch für einen bereits eingereihten Positions-Autosave', async () => {
  const a = neueAblage();
  await a.speichere(start);
  const fertig = a.haltePaar();
  const bestaetigt: Spielstand[] = [];
  const rast = a.speichere(start, { ...rastoptionen, beiErfolg: stand => { bestaetigt.push(stand); } });
  const auto = a.speichere({ ...start, position: [1, 2] });
  fertig(false);
  await Promise.all([rast, auto]);
  deepStrictEqual(bestaetigt, []);
  deepStrictEqual((await a.lies('aktuell')).position, [1, 2]);
  for (const art of ['aktuell', 'rast'] as const) {
    deepStrictEqual((await a.lies(art)).tauchluft, start.tauchluft);
  }
});

test('Bei Erfolg überlebt die Füllung alte Autosaves, neuer Verbrauch und Wiederholung bleiben wirksam', async () => {
  const a = neueAblage();
  await a.speichere(start);
  const fertig = a.haltePaar();
  const bestaetigt: Array<Spielstand['tauchluft']> = [];
  const rast = a.speichere(start, { ...rastoptionen, beiErfolg: s => { bestaetigt.push(s.tauchluft); } });
  const auto = a.speichere({ ...start, position: [3, 4] });
  equal(bestaetigt.length, 0);
  deepStrictEqual((await a.lies('rast')).tauchluft, start.tauchluft);
  fertig(true);
  await Promise.all([rast, auto]);
  deepStrictEqual(bestaetigt, [{ liter: 300, fuellung: 1 }]);
  deepStrictEqual((await a.lies('aktuell')).position, [3, 4]);
  deepStrictEqual((await a.lies('aktuell')).tauchluft, bestaetigt[0]);
  deepStrictEqual((await a.lies('rast')).tauchluft, bestaetigt[0]);

  const verbraucht = { ...start, tauchluft: { liter: 99, fuellung: 1 } };
  await a.speichere(verbraucht);
  const geladen = await ladePlatz(a.ablage, 1, ergaenzeStand);
  ok(geladen.art === 'geladen');
  deepStrictEqual(geladen.stand.tauchluft, verbraucht.tauchluft);
  await a.speichere(geladen.stand, rastoptionen);
  deepStrictEqual((await a.lies('rast')).tauchluft, { liter: 300, fuellung: 2 });
});

test('Echter V1-Altstand und Rast ohne Tauchzeug brauchen kein neues Pflichtfeld', async () => {
  const a = neueAblage();
  const alt = JSON.parse(readFileSync(new URL('./staende/v1-frueh-ohne-neue-felder.json', import.meta.url), 'utf8'));
  await a.ablage.schreibe('aktuell', alt);
  const geladen = await ladePlatz(a.ablage, 1, ergaenzeStand);
  ok(geladen.art === 'geladen');
  equal(geladen.vonVersion, 1);
  equal(geladen.stand.tauchluft, undefined);
  deepStrictEqual(neueTauchluft(geladen.stand.tauchluft), { liter: 300, fuellung: 0 });
  await a.speichere(geladen.stand, { rast: true });
  equal((await a.lies('rast')).tauchluft, undefined);
});
