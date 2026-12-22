import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Fragment, Ort, Region } from '../src/data/schema.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';
import { entnimmTauchzeug } from '../src/spiel/tauchzeug-spind.js';
import { aktiv, setzeBelegung } from '../src/spieler/eingabe.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';
import { TAUCHLUFT_MAX, neuerTauchgang, tauchgangSchritt, tauchlot, tauchschrittFrei } from '../src/spieler/tauchen.js';
import { baueAbsetzbecken, waehleBeckenstufen, type Beckenstufe } from '../src/world/absetzbecken.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { trittflaeche } from '../src/world/trittflaeche.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const welt = entpackeWelt(lies('public/world/oental.json').welt);
const region = Region.parse(lies('content/regions/oental.json'));
const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const ausgebaut = new Set(region.strassenkulisse?.flatMap(s => s.wege.map(w => w.osmWeg)));
const feld = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh, ausgebaut, false) };
const [sued, west, nord, ost] = welt.bbox;
function fundlage(id: string) {
  const [lat, lon] = Fragment.parse(lies('content/fragmente/' + id + '.json')).ort;
  return [((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter] as const;
}

const [x, z] = fundlage('absetzbecken');
const probe = baueAbsetzbecken(feld, welt, [x, z]);
ok(probe.status === 'ok');
const nass = waehleBeckenstufen(probe, 'fern', false, false).wasser;
const gesenkt = waehleBeckenstufen(probe, 'fern', true, true).wasser;
const tritte = trittflaeche(probe.vorher.feld);
const SCHWIMMEN_AB = 1.35;
const SCHWIMM_TIEFGANG = 1.15;

// Querprofil am realen Westufer. Die letzten zwei Punkte liegen 0,125 m auseinander.
const Z_UFER = -1547.76;
const X_WATEN = 151.758557;
const X_SCHWIMMEN = 151.883557;
function lotAn(stufe: Beckenstufe, x: number, z: number) {
  const pegel = stufe.spiegelAn(x, z);
  return pegel === undefined ? null
    : tauchlot(tritte.hoehe(x, z), pegel, stufe.feld.wasserTiefe(x, z), SCHWIMMEN_AB, SCHWIMM_TIEFGANG);
}

test('Am echten Absetzbecken ist Tauchen nur mit der ausgewählten nassen Stufe und vorhandenem Lot möglich', () => {
  const lot = lotAn(nass, x, z);
  ok(lot);
  const bereit = tauchgangSchritt(neuerTauchgang(), lot.schwimmY, 0.1, lot, false);
  const unter = tauchgangSchritt(bereit.gang, bereit.y, 0.1, lot, true);
  ok(unter.y >= lot.sohle && unter.y < lot.schwimmY);
  ok(unter.gang.luft.liter < bereit.gang.luft.liter);
  equal(lotAn(gesenkt, x, z), null);
});

test('Am Westufer bleibt der passive Auftrieb von den Watfüßen zur Oberfläche ohne Flaschenverbrauch', () => {
  const gang = neuerTauchgang({ liter: 42, fuellung: 2 });
  for (const [x, feucht] of [[145, false], [147, true]] as const) {
    equal(nass.feld.wasserTiefe(x, Z_UFER), 0);
    equal(nass.feld.nass(x, Z_UFER) > 0, feucht);
    const y = tritte.hoehe(x, Z_UFER);
    const lot = lotAn(nass, x, Z_UFER);
    equal(lot, null);
    deepStrictEqual(tauchgangSchritt(gang, y, 0.1, lot, false), { gang, y });
  }
  const watTiefe = nass.feld.wasserTiefe(X_WATEN, Z_UFER);
  ok(watTiefe >= 0.30 && watTiefe < SCHWIMMEN_AB);
  equal(lotAn(nass, X_WATEN, Z_UFER), null);

  const fussY = tritte.hoehe(X_WATEN, Z_UFER);
  const tief = lotAn(nass, X_SCHWIMMEN, Z_UFER);
  ok(tief && fussY >= tief.sohle && fussY < tief.schwimmY);
  let stand = tauchgangSchritt(gang, fussY, 0.125 / 1.9, tief, false);
  ok(stand.y > fussY && stand.y < tief.schwimmY);
  for (let bild = 0; bild < 5; bild++) {
    equal(stand.gang.modus, 'oberflaeche');
    deepStrictEqual(stand.gang.luft, gang.luft);
    stand = tauchgangSchritt(stand.gang, stand.y, 0.1, tief, false);
  }
  equal(stand.y, tief.schwimmY);
  equal(stand.gang.bereit, true);
});

test('Frisch abgeholtes Tauchzeug taucht nach der Watgrenze erst mit neuem Tastendruck', () => {
  const schuppen = Ort.parse(lies('content/orte/schuppen-nordufer.json'));
  const stand = entnimmTauchzeug(schuppen.id, { ...LEERER_STAND, fragmente: ['absetzbecken'] });
  equal(stand.beutel[BEWEGUNG.kaelte.anzug], 1);
  const [lat, lon] = schuppen.ort;
  const x = ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter;
  const z = ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter;
  equal(nass.feld.wasserTiefe(x, z), 0);
  const gang = neuerTauchgang(stand.tauchluft);
  equal(gang.luft.liter, TAUCHLUFT_MAX);
  const y = tritte.hoehe(X_WATEN, Z_UFER);
  const tief = lotAn(nass, X_SCHWIMMEN, Z_UFER);
  ok(tief);
  setzeBelegung({ rennen: ['KeyN'] });
  const drueckt = (taste: string) => aktiv('rennen', new Set([taste]));
  try {
    const auftrieb = tauchgangSchritt(gang, y, 0.1, tief, drueckt('KeyN'));
    equal(auftrieb.gang.modus, 'oberflaeche');
    deepStrictEqual(auftrieb.gang.luft, gang.luft);
    equal(auftrieb.gang.bereit, false);
    const oben = tauchgangSchritt(auftrieb.gang, auftrieb.y, 1, tief, drueckt('KeyN'));
    equal(oben.y, tief.schwimmY);
    equal(oben.gang.bereit, false);
    deepStrictEqual(oben.gang.luft, gang.luft);
    const frei = tauchgangSchritt(oben.gang, oben.y, 0.1, tief, drueckt('ShiftLeft'));
    equal(frei.y, tief.schwimmY);
    const ab = tauchgangSchritt(frei.gang, frei.y, 0.1, tief, drueckt('KeyN'));
    equal(ab.gang.modus, 'taucht');
    ok(ab.gang.luft.liter < frei.gang.luft.liter);
  } finally {
    setzeBelegung({});
  }
});

test('Loslassen an der Böschung wirkt erst im nächsten Simulationsschritt nach der Pause', () => {
  const tief = lotAn(nass, 154, Z_UFER);
  ok(tief);
  const bereit = tauchgangSchritt(neuerTauchgang(), tief.schwimmY, 0.1, tief, false);
  const unter = tauchgangSchritt(bereit.gang, bereit.y, 0.6, tief, true);
  const vorn = lotAn(nass, X_SCHWIMMEN, Z_UFER);
  ok(vorn && unter.y < vorn.sohle);
  equal(tauchschrittFrei(vorn, unter.y), false);
  equal(tauchschrittFrei(lotAn(nass, X_WATEN, Z_UFER), unter.y), false);
  const pause = tauchgangSchritt(unter.gang, unter.y, 0, tief, false);
  deepStrictEqual(pause, unter);
  const auf = tauchgangSchritt(pause.gang, pause.y, 0.1, tief, false);
  equal(auf.gang.modus, 'aufstieg');
  ok(auf.y > pause.y && auf.gang.luft.liter < pause.gang.luft.liter);
  const oben = tauchgangSchritt(auf.gang, auf.y, 1, tief, false);
  equal(oben.y, tief.schwimmY);
  equal(oben.gang.modus, 'oberflaeche');
  equal(tauchschrittFrei(vorn, oben.y), true);
});

test('Die tatsächliche Absenkung am Absetzbecken beendet den Tauchzustand ohne Luft- oder Höhensprung', () => {
  const tief = lotAn(nass, x, z);
  ok(tief && nass.feld.wasserTiefe(x, z) >= SCHWIMMEN_AB);
  const bereit = tauchgangSchritt(neuerTauchgang(), tief.schwimmY, 0.1, tief, false);
  const unter = tauchgangSchritt(bereit.gang, bereit.y, 0.6, tief, true);
  const lotNachRast = lotAn(gesenkt, x, z);
  ok(gesenkt.feld.wasserTiefe(x, z) >= 0.30);
  equal(lotNachRast, null);
  const nach = tauchgangSchritt(unter.gang, unter.y, 0.1, lotNachRast, true);
  equal(nach.y, unter.y);
  equal(nach.gang.modus, 'oberflaeche');
  equal(nach.gang.bereit, false);
  deepStrictEqual(nach.gang.luft, unter.gang.luft);
});
