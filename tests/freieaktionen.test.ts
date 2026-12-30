import assert from 'node:assert/strict';
import test from 'node:test';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import {
  frei, loeseBlock, naechsterSchlag, puffere, ruesteAus, setzeBlockAn, simuliere, type Kampfwelt,
} from '../src/kampf/echtzeit.js';
import {
  freieWaffenwahl, haengtAmKoerper, kampfEntschieden, naechsteWaffe, rollrichtung, unterbrichFreieAktion,
} from '../src/kampf/freieaktionen.js';
import { neueAusdauer, verbrauche } from '../src/spieler/ausdauer.js';

function welt(): Kampfwelt {
  const w = baueKampfwelt(0, 0, 0, []);
  w.spielerin.ausdauerFremd = true;
  ruesteAus(w.spielerin, 'klinge');
  return w;
}

for (const art of ['leicht', 'schwer'] as const) {
  test(`${art} mit echten Phasen und Kosten in leerer Welt`, () => {
    const w = welt(), s = w.spielerin;
    const { schlag } = naechsterSchlag(s, art);
    puffere(s, art);
    assert.deepEqual(simuliere(w, 1 / 60), []);
    assert.equal(s.phase, 'vorlauf');
    assert.equal(s.schlag, schlag);
    assert.deepEqual(s.ausdauer, verbrauche(neueAusdauer(), schlag.kosten));
    assert.deepEqual(simuliere(w, schlag.vorlauf + schlag.aktiv + schlag.erholung + .1), []);
    assert.equal(frei(s), true);
    assert.equal(kampfEntschieden(w), false);
    assert.equal(w.marke, undefined);
    assert.equal(w.ziel, null);
  });
}

test('Blockheben trägt das Originalfenster, ohne Treffer entsteht keine Parade', () => {
  const w = welt(), s = w.spielerin;
  assert.equal(setzeBlockAn(s), true);
  assert.equal(s.phase, 'block');
  assert.equal(s.zeit, 0);
  assert.deepEqual(simuliere(w, 1 / 30), []);
  assert.ok(s.zeit > 0);
  assert.deepEqual(s.ausdauer, neueAusdauer());
  loeseBlock(s);
  assert.equal(frei(s), true);
});

test('Rollrichtung nutzt Blick und Eingabe, die Originalkollision begrenzt den Weg', () => {
  const w = welt(), s = w.spielerin;
  assert.deepEqual(rollrichtung(0, 0, 0), [0, 1]);
  assert.ok(Math.abs(rollrichtung(Math.PI / 2, 1, 0)[0] + 1) < 1e-12);
  puffere(s, 'rolle', ...rollrichtung(0, .3, .7));
  let kontakte = 0;
  simuliere(w, s.werte.rolle.dauer + .1, (x, z) => {
    if (x > .2) kontakte++;
    return [Math.min(.2, x), z];
  });
  assert.ok(kontakte > 0 && s.x > 0 && s.x <= .2 && s.z < 0);
  assert.equal(frei(s), true);
  assert.deepEqual(s.ausdauer, verbrauche(neueAusdauer(), s.werte.rolle.kosten));
});

test('Leere Ausdauer erzeugt keine Aktion, Pause verwirft gepufferten Folgeschlag', () => {
  const w = welt(), s = w.spielerin;
  s.ausdauer = { wert: 0, seitZehrung: 0, erschoepft: true };
  puffere(s, 'schwer');
  simuliere(w, .1);
  assert.equal(frei(s), true);
  assert.equal(s.schwung, 0);
  assert.equal(setzeBlockAn(s), false);
  s.ausdauer = neueAusdauer();
  puffere(s, 'leicht');
  simuliere(w, .1);
  assert.equal(s.schwung, 1);
  puffere(s, 'schwer');
  const vorher = s.ausdauer;
  unterbrichFreieAktion(w);
  simuliere(w, 1);
  assert.equal(s.schwung, 1);
  assert.equal(frei(s), true);
  assert.equal(s.puffer, null);
  assert.deepEqual(s.ausdauer, vorher);
});

test('Waffe und Ausdauer lassen sich in die echte Begegnung übernehmen, die Aktion endet', () => {
  const w = welt(), s = w.spielerin;
  const wahl = freieWaffenwahl('klinge', false, 'axt');
  assert.equal(ruesteAus(s, wahl.waffe), true);
  assert.deepEqual(freieWaffenwahl('axt', true, 'axt'), { waffe: 'axt', gezogen: false });
  assert.deepEqual(freieWaffenwahl('speer', true, 'tausch'), { waffe: 'speer', gezogen: false });
  puffere(s, 'leicht');
  simuliere(w, .1);
  const neu = baueKampfwelt(s.x, s.z, s.blick, ['keiler']);
  ruesteAus(neu.spielerin, wahl.waffe);
  neu.spielerin.ausdauer = s.ausdauer;
  assert.equal(neu.spielerin.waffe, 'axt');
  assert.equal(neu.spielerin.ausdauer, s.ausdauer);
  assert.equal(neu.spielerin.puffer, null);
  assert.equal(frei(neu.spielerin), true);
  assert.equal(kampfEntschieden(neu), false);
  neu.gegner[0].phase = 'gefallen';
  assert.equal(kampfEntschieden(neu), true);
  assert.equal(kampfEntschieden(w), false);
});

test('D912: Was man nicht gefunden hat, lässt sich weder wählen noch durchtauschen', () => {
  const ohne = ['axt', 'speer'];
  assert.deepEqual(freieWaffenwahl('klinge', true, 'axt', ohne), { waffe: 'klinge', gezogen: true });
  assert.deepEqual(freieWaffenwahl('klinge', false, 'speer', ohne), { waffe: 'klinge', gezogen: false });
  assert.deepEqual(freieWaffenwahl('klinge', true, 'tausch', ohne), { waffe: 'klinge', gezogen: false });
  assert.deepEqual(freieWaffenwahl('klinge', true, 'tausch', ['axt']), { waffe: 'speer', gezogen: true });
  assert.deepEqual(freieWaffenwahl('axt', true, 'tausch', ['speer']), { waffe: 'axt', gezogen: false });
  assert.deepEqual([naechsteWaffe('klinge', ohne), naechsteWaffe('klinge', ['axt']), naechsteWaffe('axt', ['speer']), naechsteWaffe('klinge')], ['klinge', 'speer', 'klinge', 'axt']);
});

test('D1543: Zu sehen ist immer nur die ausgerüstete Waffe', () => {
  const alle = ['klinge', 'axt', 'speer'] as const;
  for (const wahl of alle) {
    assert.deepEqual(alle.filter(a => haengtAmKoerper(a, wahl, undefined, false)), [wahl], 'weggesteckt hängt genau eine');
    assert.deepEqual(alle.filter(a => haengtAmKoerper(a, wahl, wahl, false)), [], 'in der Hand hängt keine');
    assert.deepEqual(alle.filter(a => haengtAmKoerper(a, wahl, undefined, true)), [], 'im Sattel hängt keine');
  }
  assert.equal(haengtAmKoerper('axt', 'axt', undefined, false, ['axt']), false);
});
