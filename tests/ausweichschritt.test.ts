/** D1462 · Ausweichschritt nach CMU 102_24. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Bewegung } from '../src/data/schema.js';
import {
  FUCHS, KEILER, KIMODO_SPIELERIN, PUFFER, REINIGEN, SCHRITT, SPIELERIN, TRINKEN, UEBUNGSGEGNER,
  blickAuf, frei, imBogen, kannRollen, kannSchreiten, loeseTreffer, neueMarke, neuerKaempfer, puffere,
  schrittKaempfer, schrittSektor, schritttempo, schrittweg, setzeBlockAn, setzeRolleAn, setzeSchlagAn, setzeSchrittAn, simuliere,
  trenneKoerper, unverwundbar, verarbeitePuffer, type Kaempfer, type Kampfwelt,
} from '../src/kampf/echtzeit.js';
import { neuerKampfdruck, rollrichtung } from '../src/kampf/freieaktionen.js';
import { drueckeReinigen, rolleImGriff } from '../src/kampf/markengriff.js';
import { ausweichhalt, ausweichtaste, restlicherRollendruck } from '../src/kampf/rollenvorrang.js';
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
    { bremsen: 6.01 }, { beckentempo: [0,0,0] }, { beckentempo: [1,2,0] }, { beckentempo: [0,2,1] },
    { kosten: SPIELERIN.rolle.kosten }, { strecke: SPIELERIN.rolle.strecke },
  ]) assert.ok(!Bewegung.safeParse({ ...BEWEGUNG, schritt: { ...r, ...falsch } }).success);
});

test('Weg aus der Ruhe, Kraftspitzen und Haftgrenze auf der Ebene', () => {
  const weg = (t: number) => schrittweg(r, t);
  const h = r.dauer / 10000;
  nah(weg(-h), 0);
  nah(weg(r.dauer + h), r.strecke);
  assert.deepEqual([r.dauer,r.strecke,r.kosten,r.folgeAb,r.unverwundbarVon,r.unverwundbarBis,r.halteschwelle,r.bremsen],
    [.75,1.1,12,.5,.06,.24,.15,6]);
  nah(weg(10*r.dauer/23), .4927, .0001); // Schnitt der Aufnahmen
  nah(weg(15*r.dauer/23), .9046, .0001);
  nah(weg(h) / h, 0, 1e-5);
  nah((r.strecke - weg(r.dauer - h)) / h, 0, 1e-5);
  const a = (t: number) => (weg(t + h) - 2 * weg(t) + weg(t - h)) / (h * h);
  const tempo = (t: number) => schritttempo(r, t);
  const intervall = r.dauer / (r.beckentempo.length - 1);
  const massstab = r.strecke / (intervall * r.beckentempo.reduce((s,v) => s+v));
  for (const [i,v] of r.beckentempo.entries()) nah(tempo(i*intervall), v*massstab);
  const spitze = (.5719 - .1687) * massstab / intervall;
  nah(a(1.5*intervall), spitze, 1e-4);
  nah(a(14.5*intervall), (1.5819 - 1.9163) * massstab / intervall, 1e-4);
  for (let i=1; i<10000; i++) {
    assert.ok(Math.abs(a(i*h)) <= spitze + 1e-4);
    assert.ok(weg(i*h) > weg((i-1)*h));
  }
  nah(spitze, 13.84, .005);
  nah(tempo(10*intervall), 3.09, .005);
  // CMU 102_24, Beckenweg in Metern auf 0,876 m Beinlänge, Bilder 66, 72 und 78.
  const aufnahme = (.661571 - 2 * .538803 + .441726) / .05 ** 2;
  nah(aufnahme, 10.28, .005);
  assert.ok(spitze > aufnahme && aufnahme > BEWEGUNG.laufen.kimodo.muTrocken * SCHWERKRAFT);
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

test('K aus dem Stand wartet ohne Antritt, im Lauf bleibt der Blick beim Druck für den Schritt maßgeblich', () => {
  const code = 'KeyK', blick = 0;
  const { druck } = ausweichtaste(null, { art: 'druck', code }, 0, r.halteschwelle, blick);
  assert.equal(druck?.blick, blick);
  for (let i = 0; i < 5; i++) {
    const n = ausweichtaste(druck, { art: 'bild' }, i * 1000 / 60, r.halteschwelle, Math.PI / 2);
    assert.equal(n.aktion, undefined);
    assert.equal(n.druck?.blick, blick);
    for (const tempo of [0, .27, .8]) assert.ok(ausweichhalt(tempo, n.druck?.blick), 'auch im eben begonnenen Antritt');
    for (const tempo of [1.4, 4.2, 8.5]) assert.ok(!ausweichhalt(tempo, n.druck?.blick));
  }
  const s = figur(Math.PI / 2);
  const los = ausweichtaste(druck, { art: 'los', code }, 80, r.halteschwelle, s.blick);
  assert.equal(los.aktion, 'schritt');
  assert.equal(los.blick, blick);
  assert.ok(!ausweichhalt(0, los.druck?.blick));
  // Links beim Druck wäre nach der Drehung vorwärts und damit eine Rolle.
  const [x,z] = rollrichtung(los.blick, 0, -1);
  const w = welt(s);
  rolleImGriff(w, x, z, los.aktion, los.blick);
  simuliere(w, SCHRITT);
  assert.equal(s.phase, 'schritt');
  nah(s.zeit, SCHRITT);
  assert.equal(s.schrittBlick, blick);
  nah(s.rolleX, -1);
  nah(s.rolleZ, 0);
});

test('Kurzer Druck vorwärts rollt beim Loslassen, auch am Rand des Sektors und mit gedrehtem Blick', () => {
  const code = 'KeyK', druck = ausweichtaste(null, { art: 'druck', code }, 0, r.halteschwelle);
  assert.equal(druck.aktion, undefined);
  const kurz = ausweichtaste(druck.druck, { art: 'los', code }, 80, r.halteschwelle);
  assert.equal(kurz.aktion, 'schritt');
  for (const blick of [0,Math.PI/2,-Math.PI,4*Math.PI]) for (const grad of [-22.51,-22.5,0,22.5,22.51]) {
    const s = figur(blick), davor = s.ausdauer.wert, winkel = blick + grad*Math.PI/180;
    const rx = -Math.sin(winkel), rz = -Math.cos(winkel);
    const vor = Math.abs(grad) <= 22.5;
    assert.equal(schrittSektor(blick,rx,rz), vor ? 0 : Math.sign(grad));
    puffere(s, kurz.aktion, rx, rz);
    assert.equal(s.puffer?.art, vor ? 'rolle' : 'schritt');
    assert.ok(verarbeitePuffer(s));
    assert.equal(s.phase, vor ? 'rolle' : 'schritt');
    nah(s.ausdauer.wert, davor - (vor ? s.werte.rolle.kosten : r.kosten));
    const regel = vor ? s.werte.rolle : r;
    schrittKaempfer(s, regel.dauer);
    nah(s.x, rx * regel.strecke); nah(s.z, rz * regel.strecke); nah(s.blick, blick);
  }
  const s = figur();
  s.ausdauer.wert = r.kosten;
  assert.ok(!setzeSchrittAn(s, 0, -1), 'Zu wenig Ausdauer für die Rolle ergibt keinen Vorwärtsschritt');
});

test('Zurück, seitlich, diagonal und ohne Taste relativ zum unveränderten Blick', () => {
  const d = Math.SQRT1_2;
  for (const [vor, seit, x, z] of [
    [-1,0,1,0], [0,1,0,-1], [0,-1,0,1], [0,0,1,0],
    [1,1,-d,-d], [1,-1,-d,d], [-1,1,d,-d], [-1,-1,d,d],
  ]) {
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
  setzeSchrittAn(s, 1, 0);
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
    nah(s.restschwung!.x, schritttempo(r, r.folgeAb));
    nah(s.restschwung!.z, 0);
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
    nah(s.restschwung!.x, schritttempo(r, r.folgeAb));
    nah(s.restschwung!.z, 0);
  }
});

test('Folgeschlag behält Zeiten, Reichweite, Vorschritt und Treffer, Restschwung geht durch schiebe', () => {
  const v = schritttempo(r,r.folgeAb), halt = v/r.bremsen;
  nah(v,1.65114,1e-5);
  for (const wand of [.01,Infinity]) {
    const s = figur(), vergleich = figur();
    setzeSchrittAn(s,1,0);
    schrittKaempfer(s, r.folgeAb);
    const ab = s.x;
    for (const k of [s,vergleich]) {
      puffere(k,'leicht');
      assert.ok(verarbeitePuffer(k));
    }
    const ziel = () => neuerKaempfer('g', UEBUNGSGEGNER, 0, -s.schlag.reichweite, Math.PI);
    const links = ziel(), rechts = ziel();
    let getroffen = false;
    for (let i=1; i<=60; i++) {
      schrittKaempfer(s,SCHRITT,(x,z) => [Math.min(x,ab+wand),z]);
      schrittKaempfer(vergleich,SCHRITT);
      const t = Math.min(halt,i*SCHRITT);
      nah(s.x, ab+Math.min(wand,v*t-.5*r.bremsen*t*t));
      nah(s.z, vergleich.z);
      assert.equal(s.schlag, vergleich.schlag);
      assert.equal(s.phase, vergleich.phase);
      nah(s.zeit, vergleich.zeit);
      links.x = s.x;
      const treffer = loeseTreffer(s,[links]);
      assert.deepEqual(treffer, loeseTreffer(vergleich,[rechts]));
      if (treffer.length) getroffen = true;
    }
    assert.ok(getroffen);
    assert.equal(s.restschwung,undefined);
  }
});

test('Wand nimmt den Schwung bereits im Schritt auf', () => {
  const s = figur();
  setzeSchrittAn(s,1,0);
  for(let i=0;i<60;i++) schrittKaempfer(s,SCHRITT,(x,z) => [Math.min(.1,x),z]);
  assert.ok(setzeBlockAn(s));
  schrittKaempfer(s,SCHRITT);
  nah(s.x,.1);
  const diagonal = figur();
  setzeSchrittAn(diagonal,1,1);
  for (let i=0; i<60; i++) schrittKaempfer(diagonal,SCHRITT,(x,z) => [Math.min(.1,x),z]);
  assert.ok(setzeBlockAn(diagonal));
  nah(diagonal.restschwung!.x, 0);
  nah(diagonal.restschwung!.z, schritttempo(r,r.folgeAb)*Math.SQRT1_2);
});

test('Druck im Schlag wartet auf das Ende der Sperre, nach Treffer und Betäubung nur der gewöhnliche Puffer', () => {
  for (const art of ['schritt', 'rolle'] as const) for (const phase of ['vorlauf','zucken','betaeubt'] as const) {
    const s = figur(), w = welt(s);
    if (phase === 'vorlauf') setzeSchlagAn(s);
    else s.phase = phase;
    const sperre = phase === 'vorlauf' ? s.schlag.vorlauf + s.schlag.aktiv : phase === 'zucken' ? s.werte.zucken! : s.werte.betaeubt;
    if (phase !== 'vorlauf') {
      // Früh gedrückt verfällt die Eingabe, kurz vor dem Ende der Sperre gilt sie.
      const frueh = { ...s, puffer: null };
      puffere(frueh, art, 1, 0);
      for (let i = 0; i <= Math.round(PUFFER / SCHRITT); i++) schrittKaempfer(frueh, SCHRITT);
      assert.equal(frueh.puffer, null);
      simuliere(w, sperre - PUFFER / 2);
    }
    puffere(s, art, 1, 0);
    simuliere(w, phase === 'vorlauf' ? sperre - SCHRITT : PUFFER / 2 - SCHRITT);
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
  assert.ok(!schrittAusBogen({ ...s, blick: Math.PI }, g, 0, 1));
  assert.ok(schrittAusBogen({ ...s, phase: 'reinigen' }, g, 0, 1, REINIGEN.loesen));
  assert.deepEqual([s, g], vorher);
  g.zeit = g.schlag.vorlauf - SCHRITT;
  assert.ok(!schrittAusBogen(s, g, 0, 1));
});

test('Eine früh gedrückte Rolle verfällt im Zucken, mit und ohne Kimodo', () => {
  for (const werte of [SPIELERIN, KIMODO_SPIELERIN]) {
    const s = neuerKaempfer('s', werte, 0, 0), w = welt(s);
    s.phase = 'zucken';
    puffere(s, 'rolle', 1, 0);
    simuliere(w, PUFFER);
    assert.equal(s.puffer, null);
    simuliere(w, SCHRITT);
    assert.notEqual(s.phase, 'rolle');
  }
});
