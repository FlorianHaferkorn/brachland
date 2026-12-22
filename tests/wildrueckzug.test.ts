import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blickAuf, GEGNER_KI, neueMarke, puffere, ruesteAus, simuliere, type Kampfwelt } from '../src/kampf/echtzeit.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { baueKampfwelt, type GegnerArt } from '../src/kampf/gegnerregister.js';
import { neuerWildrueckzug } from '../src/kampf/wildrueckzug.js';
import { GEHEN } from '../src/spieler/tempo.js';
import { ladeMoorroute, ladeMoorweg, type Punkt } from '../tools/mess/moorweg-probe.js';

const SICHTWEITE = 140; // KREATUR_SICHT der RegionsSzene
const DT = .05;
type Schieber = (x: number, z: number) => [number, number];

function gehschritt(welt: Kampfwelt, ende: Punkt, tempo = GEHEN, schiebe?: Schieber) {
  // Wie KampfplatzKern übernimmt der Kampf die Position aus einem normalen
  // Gehschritt. Gegner- und Ausgangszustände berechnet ausschließlich simuliere.
  const s = welt.spielerin;
  const dx = ende[0] - s.x, dz = ende[1] - s.z;
  const distanz = Math.hypot(dx, dz);
  if (distanz > 0) {
    const t = Math.min(1, tempo * DT / distanz);
    const x = t === 1 ? ende[0] : s.x + dx * t;
    const z = t === 1 ? ende[1] : s.z + dz * t;
    [s.x, s.z] = schiebe?.(x, z) ?? [x, z];
  }
  simuliere(welt, DT, schiebe);
}

function gehe(welt: Kampfwelt, ende: Punkt, danach: () => void, schiebe?: Schieber, tempoAn?: () => number) {
  for (let i = 0; i < 5_000 && Math.hypot(welt.spielerin.x - ende[0], welt.spielerin.z - ende[1]) > .001; i++) {
    gehschritt(welt, ende, tempoAn?.() ?? GEHEN, schiebe);
    danach();
  }
  assert(Math.hypot(welt.spielerin.x - ende[0], welt.spielerin.z - ende[1]) < .001, 'Gehziel nicht erreicht');
}

test('Der echte Molch bleibt auf dem Moorweg zurück, während die bisherige Arena offen bleibt', async t => {
  const weg = ladeMoorroute();
  const moor = await ladeMoorweg();
  try {
    const ast = weg.abschnitte.find(a => a.id === 'myzelmolch:151:252');
    assert(ast);
    const molch = moor.molche.find(m => m.id === ast.id);
    assert(molch);
    const [x, z] = weg.punkte[ast.bis];
    assert(Math.hypot(x - molch.punkt[0], z - molch.punkt[1]) <= 4.5);
    const welt = baueKampfwelt(x, z, blickAuf(x, z, ...molch.punkt), ['myzelmolch'], false, molch.punkt);
    welt.marke = neueMarke();
    const [tier] = welt.gegner;
    const rueckzug = neuerWildrueckzug(molch.punkt, SICHTWEITE);
    const zurueck = weg.abschnitte.find(a => a.von === ast.bis && a.id === 'torfhuette-stecherin');
    assert(zurueck);
    let bestaetigtBei: { spielerin: Punkt; tier: Punkt; distanz: number } | undefined;
    let fernesTier: Punkt | undefined;
    for (const punkt of weg.punkte.slice(ast.bis + 1, zurueck.bis + 1)) {
      gehe(welt, punkt, () => {
        const s = welt.spielerin;
        const distanz = Math.hypot(s.x - tier.x, s.z - tier.z);
        if (!fernesTier && distanz > GEGNER_KI.wachAb) fernesTier = [tier.x, tier.z];
        if (rueckzug.beobachte(welt, DT) && !bestaetigtBei) {
          bestaetigtBei = { spielerin: [s.x, s.z], tier: [tier.x, tier.z], distanz };
        }
      }, moor.kollision.schiebeRaus, () => moor.wasser([welt.spielerin.x, welt.spielerin.z]) >= .3 ? 1.9 : GEHEN);
    }
    assert(bestaetigtBei && bestaetigtBei.distanz > SICHTWEITE);
    assert.deepEqual([tier.x, tier.z], fernesTier, 'Gegner blieb ab Ende seiner Wachreichweite am selben Ort');
    const endabstand = Math.hypot(welt.spielerin.x - tier.x, welt.spielerin.z - tier.z);
    assert(endabstand > 350);
    assert(welt.spielerin.leben > 0 && tier.leben > 0);
    assert.equal(welt.spielerin.phase, 'bereit');
    assert.equal(tier.phase, 'bereit', 'Normale Arena erkennt am Ziel noch kein Ende');
    assert(rueckzug.bestaetigt(welt));
    const bericht = kampfbericht(welt, ['myzelmolch']);
    assert.equal(bericht.sieg, false);
    assert.deepEqual(bericht.gegner.map(g => g.ausgang), ['steht']);
    assert.equal(bericht.markenLadung, neueMarke().ladung);
    t.diagnostic(JSON.stringify({ bestaetigtBei, endabstand, zielsituation: bericht.gegner[0] }));
  } finally { moor.entsorge(); }
});

test('Schwellenübertritt allein zählt nicht. Rückkehr und Frame-Unterbrechung verwerfen die bisherige Dauer', () => {
  const ort: Punkt = [0, 0];
  const welt = baueKampfwelt(0, 4, 0, ['myzelmolch'], false, ort);
  const rueckzug = neuerWildrueckzug(ort, SICHTWEITE);
  const beobachte = () => rueckzug.beobachte(welt, DT);
  gehe(welt, [0, 20], beobachte);
  const rand = Math.max(0, welt.gegner[0].z) + SICHTWEITE;
  gehe(welt, [0, rand + .4], beobachte);
  assert(!rueckzug.bestaetigt(welt));
  for (let i = 0; i < 11; i++) { simuliere(welt, DT); assert(!beobachte()); }
  gehe(welt, [0, rand - .4], beobachte);
  assert(!rueckzug.bestaetigt(welt));
  gehe(welt, [0, rand + .4], beobachte);
  for (let i = 0; i < 11; i++) { simuliere(welt, DT); assert(!beobachte()); }
  assert(!rueckzug.beobachte(welt, 8), 'Ein langer Aussetzer beweist keine beobachtete Dauer');
  for (let i = 0; i < 19; i++) { simuliere(welt, DT); assert(!beobachte()); }
  simuliere(welt, DT);
  assert(beobachte());
  const fremderKampf = baueKampfwelt(0, rand + .4, 0, ['myzelmolch'], false, ort);
  assert(!rueckzug.bestaetigt(fremderKampf));
  assert(!rueckzug.beobachte(fremderKampf, DT));
});

test('Ein weit entfernter Mensch, ein Rudel und ein unbestätigter Start lösen keinen Wildrückzug aus', () => {
  const ort: Punkt = [0, 0];
  const faelle: { aufstellung: GegnerArt[]; sichtweite: number }[] = [
    { aufstellung: ['wegelagerer'], sichtweite: SICHTWEITE },
    { aufstellung: ['myzelmolch', 'myzelmolch'], sichtweite: SICHTWEITE },
    { aufstellung: ['myzelmolch'], sichtweite: 4.5 },
  ];
  for (const { aufstellung, sichtweite } of faelle) {
    const welt = baueKampfwelt(0, 4, 0, aufstellung, false, ort);
    const rueckzug = neuerWildrueckzug(ort, sichtweite);
    gehe(welt, [0, 180], () => assert(!rueckzug.beobachte(welt, DT)));
    for (let i = 0; i < 25; i++) { simuliere(welt, DT); assert(!rueckzug.beobachte(welt, DT)); }
  }
});

test('Ein echter Sieg bleibt Sieg, auch wenn die Figur danach vom erlegten Tier weggeht', () => {
  const ort: Punkt = [0, 0];
  const welt = baueKampfwelt(0, 2.2, 0, ['myzelmolch'], false, ort);
  const s = welt.spielerin, tier = welt.gegner[0];
  ruesteAus(s, 'klinge');
  s.linie = 'unten';
  const rueckzug = neuerWildrueckzug(ort, SICHTWEITE);
  for (let i = 0; i < 1_000 && tier.phase !== 'gefallen' && s.phase !== 'gefallen'; i++) {
    if (s.phase === 'bereit') puffere(s, 'leicht');
    simuliere(welt, DT);
    assert(!rueckzug.beobachte(welt, DT));
  }
  assert.equal(kampfbericht(welt, ['myzelmolch']).gegner[0].ausgang, 'getoetet');
  gehe(welt, [0, 180], () => assert(!rueckzug.beobachte(welt, DT)));
  assert.equal(kampfbericht(welt, ['myzelmolch']).sieg, true);
});

test('Ein im echten Kampf gefallener Spieler kann keinen Rückzug bestätigen', () => {
  const ort: Punkt = [0, 0];
  const welt = baueKampfwelt(0, 1.2, 0, ['myzelmolch'], false, ort);
  const rueckzug = neuerWildrueckzug(ort, SICHTWEITE);
  for (let i = 0; i < 1_500 && welt.spielerin.phase !== 'gefallen'; i++) {
    simuliere(welt, DT);
    assert(!rueckzug.beobachte(welt, DT));
  }
  assert.equal(welt.spielerin.phase, 'gefallen');
  assert(!rueckzug.bestaetigt(welt));
});
