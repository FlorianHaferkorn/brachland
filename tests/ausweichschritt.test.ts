/** D1462 · Ausweichschritt mit den Arbeitswerten aus den Bewegungsdaten. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Bewegung } from '../src/data/schema.js';
import {
  FUCHS, KEILER, KIMODO_SPIELERIN, REINIGEN, SCHRITT, SPIELERIN, TRINKEN, UEBUNGSGEGNER,
  blickAuf, frei, imBogen, kannRollen, kannSchreiten, loeseTreffer, neueMarke, neuerKaempfer, puffere,
  schrittKaempfer, schrittweg, setzeBlockAn, setzeRolleAn, setzeSchlagAn, setzeSchrittAn, simuliere,
  trenneKoerper, unverwundbar, verarbeitePuffer, type Kaempfer, type Kampfwelt,
} from '../src/kampf/echtzeit.js';
import { neuerKampfdruck, rollrichtung } from '../src/kampf/freieaktionen.js';
import { drueckeReinigen, rolleImGriff } from '../src/kampf/markengriff.js';
import { ausweichtaste, restlicherRollendruck } from '../src/kampf/rollenvorrang.js';
import { gerolltBeiLandung } from '../src/spieler/bewegung.js';
import { aktionenVon, setzeBelegung } from '../src/spieler/eingabe.js';
import { Doppelknopf } from '../src/spieler/gamepad.js';
import { BEWEGUNG, SCHWERKRAFT } from '../src/spieler/tempo.js';
import { schrittAusBogen } from '../tools/kampfbot.js';

const r = Bewegung.parse(BEWEGUNG).schritt;
const figur = (blick = 0) => neuerKaempfer('s', KIMODO_SPIELERIN, 0, 0, blick);
const welt = (spielerin: Kaempfer, ...gegner: Kaempfer[]): Kampfwelt => ({ spielerin, gegner, ziel: null, friedlich: true });
const nah = (a: number, b: number, fehler = 1e-9) => assert.ok(Math.abs(a - b) <= fehler, `${a} ≠ ${b}`);

test('Schema hält die Reihenfolge der Fenster sowie den Vorteil bei Weg und Kosten fest', () => {
  for (const falsch of [
    { unverwundbarBis: r.unverwundbarVon }, { folgeAb: r.dauer }, { halteschwelle: 0 },
    { kosten: SPIELERIN.rolle.kosten }, { strecke: SPIELERIN.rolle.strecke },
  ]) assert.ok(!Bewegung.safeParse({ ...BEWEGUNG, schritt: { ...r, ...falsch } }).success);
});

test('Weg aus der Ruhe, Kraftspitzen und Haftgrenze auf der Ebene', () => {
  const weg = (t: number) => schrittweg(r, t);
  const h = r.dauer / 10000;
  nah(weg(-h), 0);
  nah(weg(r.dauer + h), r.strecke);
  nah(weg(r.dauer / 2), r.strecke / 2);
  nah(weg(h) / h, 0, 1e-5);
  nah((r.strecke - weg(r.dauer - h)) / h, 0, 1e-5);
  const a = (t: number) => (weg(t + h) - 2 * weg(t) + weg(t - h)) / (h * h);
  const spitze = 10 * r.strecke / (Math.sqrt(3) * r.dauer ** 2);
  const t = r.dauer * (3 - Math.sqrt(3)) / 6;
  nah(a(t), spitze, 1e-4);
  nah(a(r.dauer - t), -spitze, 1e-4);
  const mu = spitze / SCHWERKRAFT;
  if (mu > BEWEGUNG.laufen.kimodo.muTrocken) assert.match(r.warum, /Abweichung/);
  for (const wert of [spitze, mu]) assert.ok(r.real.includes(wert.toFixed(2).replace('.', ',')));
});

test('Dauer, Ausdauer und Schutzgrenzen einschließlich tatsächlichem Treffer', () => {
  const s = figur(), voll = s.ausdauer.wert;
  assert.ok(r.kosten < s.werte.rolle.kosten && r.strecke < s.werte.rolle.strecke);
  s.ausdauer.wert = r.kosten / 2;
  assert.ok(!kannSchreiten(s) && !setzeSchrittAn(s, 1, 0));
  assert.equal(s.ausdauer.wert, r.kosten / 2);
  s.ausdauer.wert = voll;
  assert.ok(setzeSchrittAn(s, 1, 0));
  assert.equal(s.ausdauer.wert, voll - r.kosten);
  assert.ok(!frei(s));
  schrittKaempfer(s, r.unverwundbarVon / 2);
  assert.ok(!unverwundbar(s));
  schrittKaempfer(s, r.unverwundbarVon / 2);
  assert.ok(unverwundbar(s));
  const g = neuerKaempfer('g', UEBUNGSGEGNER, s.x, -1, Math.PI);
  g.phase = 'aktiv';
  assert.equal(loeseTreffer(g, [s])[0].ausgewichen, true);
  schrittKaempfer(s, r.unverwundbarBis - s.zeit);
  assert.ok(!unverwundbar(s));
  assert.deepEqual(loeseTreffer(g, [s]), [], 'ein Schwung trifft nur einmal');
  const zweitesZiel = { ...s, ausdauer: { ...s.ausdauer } };
  const neuerAngriff = { ...g, erreicht: new Set<string>() };
  assert.ok(loeseTreffer(neuerAngriff, [zweitesZiel])[0].schaden > 0);
  schrittKaempfer(s, r.dauer - SCHRITT - s.zeit);
  assert.equal(s.phase, 'schritt');
  schrittKaempfer(s, SCHRITT);
  assert.ok(frei(s));
  nah(s.x, r.strecke);
});

test('Vor, zurück, seitlich, diagonal und ohne Taste relativ zum unveränderten Blick', () => {
  for (const [vor, seit, x, z] of [[1,0,-1,0], [-1,0,1,0], [0,1,0,-1], [0,-1,0,1], [0,0,1,0], [1,1,-Math.SQRT1_2,-Math.SQRT1_2]]) {
    const s = figur(Math.PI / 2);
    puffere(s, 'schritt', ...rollrichtung(s.blick, vor, seit));
    simuliere(welt(s), r.dauer + SCHRITT);
    nah(s.x, x * r.strecke); nah(s.z, z * r.strecke);
    nah(s.blick, Math.PI / 2);
  }
});

test('Das Ziel dreht nur den Blick, Wand und freier Weg bei 30, 60 und 120 Bildern/s', () => {
  for (const wand of [Infinity, r.strecke / 3]) {
    const lauf = (hz: number) => {
      const s = figur(), g = neuerKaempfer('g', KEILER, 0, -4), w = welt(s, g);
      w.ziel = g.id;
      puffere(s, 'schritt', 1, 0);
      const weg: number[] = [];
      for (let i = 0; i < Math.ceil(r.dauer * 30); i++) {
        for (let j = 0; j < hz / 30; j++) simuliere(w, 1 / hz, (x, z) => [Math.min(x, wand), z]);
        weg.push(s.x);
        nah(s.z, 0);
        nah(s.blick, blickAuf(s.x, s.z, g.x, g.z));
      }
      nah(s.x, Math.min(wand, r.strecke));
      return weg;
    };
    const bezug = lauf(120);
    for (const hz of [30, 60]) lauf(hz).forEach((x, i) => nah(x, bezug[i], .01));
  }
});

test('Aufrecht bleibt der Körper fest', () => {
  const s = figur(), g = neuerKaempfer('g', { ...UEBUNGSGEGNER, koerperfest: true }, 0, -s.werte.radius);
  setzeSchrittAn(s, 0, -1);
  trenneKoerper(s, g, SCHRITT);
  assert.ok(s.z > 0);
});

test('Gleiche Ausgangsphasen wie die Rolle und vier Folgeaktionen genau ab der Grenze', () => {
  for (const phase of ['bereit','vorlauf','aktiv','erholung','block','trinken','reinigen','zucken','betaeubt','rolle','gefallen'] as const) {
    const s = figur();
    s.phase = phase;
    assert.equal(kannSchreiten(s), kannRollen(s), phase);
    if (phase === 'trinken') { s.zeit = TRINKEN.bisSchluck; assert.ok(kannSchreiten(s)); }
  }
  for (const beginne of [setzeSchlagAn, setzeBlockAn, (s: Kaempfer) => setzeRolleAn(s, 1, 0), (s: Kaempfer) => setzeSchrittAn(s, 0, 1)]) {
    const s = figur();
    setzeSchrittAn(s, 1, 0);
    schrittKaempfer(s, r.folgeAb - SCHRITT);
    assert.ok(!beginne(s));
    schrittKaempfer(s, SCHRITT);
    assert.ok(beginne(s));
    assert.equal(s.zeit, 0);
    nah(s.x, schrittweg(r, r.folgeAb));
  }
  for (const art of ['leicht', 'schwer', 'rolle', 'schritt'] as const) {
    const s = figur();
    setzeSchrittAn(s, 1, 0);
    schrittKaempfer(s, r.folgeAb - SCHRITT);
    puffere(s, art, -1, 0);
    assert.ok(!verarbeitePuffer(s));
    schrittKaempfer(s, SCHRITT);
    assert.ok(verarbeitePuffer(s));
    assert.equal(s.puffer, null);
  }
});

test('Druck im Schlag und in der Trefferreaktion wartet auf das Ende der Sperre', () => {
  for (const art of ['schritt', 'rolle'] as const) for (const phase of ['vorlauf','zucken','betaeubt'] as const) {
    const s = figur(), w = welt(s);
    if (phase === 'vorlauf') setzeSchlagAn(s);
    else s.phase = phase;
    const sperre = phase === 'vorlauf' ? s.schlag.vorlauf + s.schlag.aktiv : phase === 'zucken' ? s.werte.zucken! : s.werte.betaeubt;
    puffere(s, art, 1, 0);
    simuliere(w, sperre - SCHRITT);
    assert.ok(s.puffer);
    simuliere(w, 4 * SCHRITT);
    assert.equal(s.phase, art);
    assert.equal(s.puffer, null);
  }
});

test('Griff lösen, danach den Schritt einmal ausführen', () => {
  const s = figur(), g = neuerKaempfer('f', FUCHS, 0, -REINIGEN.reichweite);
  g.leben *= REINIGEN.schwelle / 2; g.phase = 'betaeubt';
  const w = welt(s, g);
  w.marke = neueMarke();
  assert.equal(drueckeReinigen(w), 'begonnen');
  rolleImGriff(w, 1, 0, 'schritt');
  simuliere(w, w.marke.werte.loesen - SCHRITT);
  assert.equal(s.phase, 'reinigen');
  simuliere(w, 4 * SCHRITT);
  assert.equal(w.marke.ziel, null);
  assert.equal(s.phase, 'schritt');
  assert.equal(s.puffer, null);
});

test('Halteschwelle, Wiederholung, Loslassen zwischen Bildern, Fokusverlust und freie Belegung', () => {
  const ab = r.halteschwelle * 1000;
  setzeBelegung({ rolle: ['KeyP', 'Maus1'] });
  try {
    assert.ok(!aktionenVon('KeyK').includes('rolle'));
    for (const code of ['KeyP', 'Maus1', 'Pad:B:tippen']) {
      assert.ok(aktionenVon(code).includes('rolle'));
      const t = new Set<string>();
      assert.ok(neuerKampfdruck(t, code) && !neuerKampfdruck(t, code, true));
      const druck = ausweichtaste(null, { art: 'druck', code }, 0, r.halteschwelle);
      assert.equal(druck.aktion, undefined);
      const los = { art: 'los', code } as const;
      const bild = { art: 'bild' } as const;
      assert.deepEqual(ausweichtaste(druck.druck, bild, ab / 2, r.halteschwelle), druck);
      assert.deepEqual(ausweichtaste(druck.druck, { art: 'druck', code }, ab / 2, r.halteschwelle), druck);
      assert.equal(ausweichtaste(druck.druck, los, ab - 1, r.halteschwelle).aktion, 'schritt');
      for (const wechsel of [los, bild]) {
        const n = ausweichtaste(druck.druck, wechsel, ab, r.halteschwelle);
        assert.equal(n.aktion, 'rolle');
        assert.equal(ausweichtaste(n.druck, los, ab + 1, r.halteschwelle).aktion, undefined);
      }
      const weg = ausweichtaste(druck.druck, { art: 'abbruch' }, ab / 2, r.halteschwelle);
      assert.equal(ausweichtaste(weg.druck, los, ab, r.halteschwelle).aktion, undefined);
    }
  } finally { setzeBelegung({}); }
});

test('Pad meldet den echten Druck und das Loslassen, die Landung verbraucht den Druck', () => {
  const b = new Doppelknopf('Pad:B:tippen', 'Pad:B:halten', r.halteschwelle);
  assert.deepEqual(b.schritt(true, 0, true).runter, [b.tippen]);
  assert.deepEqual(b.schritt(true, r.halteschwelle * 2, true).runter, []);
  assert.deepEqual(b.schritt(false, r.halteschwelle * 3, true), { runter: [], hoch: [b.tippen] });
  const druck = 1000;
  assert.ok(gerolltBeiLandung(druck, druck + 1));
  assert.ok(!gerolltBeiLandung(restlicherRollendruck(druck, druck), druck + 1));
});

test('Vorgabe rollt sofort, Schritt auch per Puffer unerreichbar, Gegner ebenso', () => {
  assert.deepEqual(ausweichtaste(null, { art: 'druck', code: 'KeyK' }, 0), { druck: null, aktion: 'rolle' });
  for (const werte of [SPIELERIN, KEILER, FUCHS, UEBUNGSGEGNER]) {
    const k = neuerKaempfer('k', werte, 0, 0), vorher = structuredClone(k);
    assert.ok(!kannSchreiten(k) && !setzeSchrittAn(k, 1, 0));
    puffere(k, 'schritt');
    assert.deepEqual(k, vorher);
  }
});

test('Übungsbot prüft den ganzen Bogen samt Kapsel, ohne den Kampf zu verändern', () => {
  const s = figur(), g = neuerKaempfer('g', KEILER, 0, -KEILER.schlag.reichweite, Math.PI);
  setzeSchlagAn(g);
  assert.ok(imBogen(g, s));
  const vorher = structuredClone([s, g]);
  assert.ok(schrittAusBogen(s, g, 0, 1));
  assert.ok(schrittAusBogen({ ...s, phase: 'reinigen' }, g, 0, 1, REINIGEN.loesen));
  assert.deepEqual([s, g], vorher);
  g.zeit = g.schlag.vorlauf - SCHRITT;
  assert.ok(!schrittAusBogen(s, g, 0, 1));
});
