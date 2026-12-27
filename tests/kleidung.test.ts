/** D906: Kleidung tragen, Werte im Kampf, Spielstand. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Gegenstand } from '../src/data/schema.js';
import { getragen, istTragbar, kleidungswerte, OHNE_KLEIDUNG, ziehe } from '../src/spiel/kleidung.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND } from '../src/spiel/spielstand.js';
import { AUSDAUER_MAX, ERHOLUNG_JE_SEK, RUHE_BIS, schritt } from '../src/spieler/ausdauer.js';
import { BOT_D407, GEGNER, HEILER, PROFILE, kampf } from '../tools/kampfbot.js';

const bestand = new Map(readdirSync('content/gegenstaende').filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(`content/gegenstaende/${f}`, 'utf8')) as Gegenstand).map(g => [g.id, g]));
const WESTE = 'chitinweste';

test('Ein Platz: anziehen, wechseln, ausziehen; nur was im Beutel liegt und Kleidung ist', () => {
  const beutel = { [WESTE]: 1, flechtenkutte: 1, chitinspan: 4 };
  const an = ziehe(WESTE, { beutel }, bestand);
  assert.deepEqual(an, { kleidung: WESTE });
  assert.deepEqual(ziehe('flechtenkutte', { beutel, ...an }, bestand), { kleidung: 'flechtenkutte' });
  assert.deepEqual(ziehe(WESTE, { beutel, ...an }, bestand), { kleidung: undefined });
  assert.equal(ziehe('chitinspan', { beutel }, bestand), null);
  assert.equal(ziehe(WESTE, { beutel: {} }, bestand), null);
  assert.equal(getragen({ beutel: {}, kleidung: WESTE }, bestand), undefined, 'weggegeben heißt ausgezogen');
  assert.deepEqual(kleidungswerte({ beutel: {}, kleidung: WESTE }, bestand), OHNE_KLEIDUNG);
});

test('Jedes tragbare Stück hat einen Vorteil und einen Preis oder wirkt nur im Griff', () => {
  const stuecke = [...bestand.keys()].filter(id => istTragbar(id, bestand));
  assert.deepEqual(stuecke.sort(), [WESTE, 'flechtenkutte', 'paddeljacke', 'stalljanker', 'wachstuchkittel', 'werkskluft'].sort());
  const w = kleidungswerte({ beutel: { [WESTE]: 1 }, kleidung: WESTE }, bestand);
  assert(Math.abs(w.schaden - 0.85) < 1e-9 && Math.abs(w.erholung - 0.9) < 1e-9 && w.griff === 0);
});

test('Die Erholung wird langsamer, die Pause davor nicht; ohne Kleidung rechnet sie wie bisher', () => {
  const leer = { wert: 10, seitZehrung: RUHE_BIS, erschoepft: false };
  assert.equal(schritt(leer, 1).wert, 10 + ERHOLUNG_JE_SEK);
  assert(Math.abs(schritt(leer, 1, 0, 0.9).wert - (10 + ERHOLUNG_JE_SEK * 0.9)) < 1e-9);
  assert.equal(schritt({ ...leer, seitZehrung: 0 }, RUHE_BIS - 0.01, 0, 0.9).wert, 10);
  assert.equal(schritt({ ...leer, wert: 99.9 }, 1, 0, 0.9).wert, AUSDAUER_MAX);
});

test('Der Spielstand behält sie, alte Stände laden ohne', () => {
  const runde = (s: typeof LEERER_STAND) => {
    const o = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
    assert.equal(o.art, 'ok');
    return (o as { huelle: { spiel: typeof LEERER_STAND } }).huelle.spiel;
  };
  assert.equal(runde({ ...LEERER_STAND, beutel: { [WESTE]: 1 }, kleidung: WESTE }).kleidung, WESTE);
  assert.equal(runde(LEERER_STAND).kleidung, undefined);
});

test('Im Kampf: die Weste spart Schaden und macht niemanden unverwundbar, beim Töten und beim Reinigen', () => {
  const weste = kleidungswerte({ beutel: { [WESTE]: 1 }, kleidung: WESTE }, bestand), n = 60;
  for (const reinigt of [false, true]) {
    const erlitten = (kleidung: typeof weste) => Array.from({ length: n }, (_, i) => kampf(GEGNER.wolf, 'klinge', PROFILE[1], i + 1, undefined, 1, undefined,
      reinigt ? { modus: 'immer' } : undefined, { ...(reinigt ? HEILER : BOT_D407), kleidung }).erlitten).reduce((a, x) => a + x, 0) / n;
    const ohne = erlitten({ ...OHNE_KLEIDUNG }), mit = erlitten(weste);
    assert(mit < ohne && mit > ohne * 0.7, `${reinigt ? 'Reinigen' : 'Töten'}: ${mit.toFixed(1)} statt ${ohne.toFixed(1)}`);
  }
});

test('Ohne Ausrüstungsprobe bleiben Bestand, Waffenerwerb und Tausch unverändert, Stoffe und Schleichen kommen mit dem Wetter', async () => {
  const { ladeSpielinhalte } = await import('../tools/spielwelt.js');
  const { GEGENSTAENDE } = await ladeSpielinhalte();
  assert(!GEGENSTAENDE.has('stalljanker') && !GEGENSTAENDE.has('paddeljacke'));
  assert((await import('../src/spiel/kleidung.js')).KLEIDUNG_AN);
  assert(!(await import('../src/spiel/fundwaffen.js')).FUNDWAFFEN_AN);
  assert(!(await import('../src/spiel/funde.js')).FUNDE_AN);
  assert((await import('../src/spiel/schleichen.js')).SCHLEICHEN_AN);
  assert(!(await import('../src/spiel/tausch.js')).TAUSCH_AN);
  assert.deepEqual(kleidungswerte({ beutel: { stalljanker: 1 }, kleidung: 'stalljanker' }, GEGENSTAENDE), OHNE_KLEIDUNG);
  assert.equal(kleidungswerte({ beutel: { [WESTE]: 1 }, kleidung: WESTE }, GEGENSTAENDE).stoff?.wasserKg, 0.65);
});
