/** D1556–D1560 · Manöver in Metern und Sekunden, ohne Szene. */
import assert from 'node:assert/strict';
import test from 'node:test';
import roh from '../content/gegnersinn.json';
import { GegnersinnDaten } from '../src/data/schema.js';
import { GEGNERSINN, schalterAn } from '../src/spiel/region.js';
import { verhaerte, verhaerteterZu } from '../src/spiel/verhaertete.js';
import { baueKampfwelt, type GegnerArt } from '../src/kampf/gegnerregister.js';
import {
  GEGNER_KI, SCHRITT, WAFFEN, WOLF, FUCHS, blickAuf, winkelDiff, setzeSchlagAn, setzeRolleAn, simuliere,
} from '../src/kampf/echtzeit.js';
import { mitFolgeAnsage } from '../src/kampf/kampfbild.js';
import { antrieb, lenke } from '../src/kampf/gegnersinn.js';
import { GEGNER, WAFFENARTEN, gegnersinnBefund, gegnersinnVergleich } from '../tools/kampfprobe.js';

function platz(art: GegnerArt, d = 2) {
  const w = baueKampfwelt(0, 0, 0, [art], false, [0, -d]);
  w.gegnersinn = true;
  return { w, g: w.gegner[0], s: w.spielerin };
}

test('Nur gegnersinn=1. Ohne Schalter derselbe Ablauf, Wachlinie und Übung bleiben beim alten Verhalten', () => {
  assert.equal(GEGNERSINN, false);
  assert(!schalterAn('gegnersinn', '?kampfprobe=1&gegnersinn=0'));
  assert(schalterAn('gegnersinn', '?gegnersinn=1'));
  for (const art of ['wolf', 'wachwolf', 'kapsel'] as const) {
    const { w } = platz(art);
    const alt = baueKampfwelt(0, 0, 0, [art], false, [0, -2]);
    if (art === 'wolf') w.gegnersinn = false;
    assert.deepEqual(simuliere(w, 6), simuliere(alt, 6));
    assert.deepEqual(w.gegner, alt.gegner);
  }
  const falsch = structuredClone(roh);
  falsch.arten.wolf.kraftN = -1;
  assert(!GegnersinnDaten.safeParse(falsch).success);
  assert(!GegnersinnDaten.safeParse({ ...roh, warteAnteil: 0.21 }).success);
});

test('Kraftgrenze, Haftreibung, Drehmoment und Bremsweg bei 120 Hz', () => {
  const motor = antrieb('wolf', WOLF);
  const a = 285 / 42, traegheit = 42 * (1.46 ** 2 + 0.56 ** 2) / 12;
  assert(Math.abs(motor.a - a) < 1e-10);
  assert(Math.abs(motor.alpha - 285 * 0.45 / traegheit) < 1e-10);
  assert(Math.abs(antrieb('fuchs', FUCHS).a - 0.72 * 9.81) < 1e-10);
  const { w, g } = platz('wolf', 8);
  simuliere(w, SCHRITT);
  const j = g.jagd!;
  const v = 3;
  j.vx = v; j.vz = j.omega = 0;
  let weg = 0;
  for (let i = 0; i < Math.ceil(v / (a * SCHRITT)); i++) {
    lenke(j, motor, SCHRITT, 0, 0, 0);
    weg += j.vx * SCHRITT;
  }
  assert(Math.abs(weg - v ** 2 / (2 * a)) <= v * SCHRITT);
  assert(Math.abs(j.vx) < 1e-10);
  lenke(j, motor, SCHRITT, 0, v, motor.alpha * SCHRITT / 2);
  assert(Math.abs(j.vz - a * SCHRITT / 2) < 1e-10);
  assert(Math.abs(j.omega - motor.alpha * SCHRITT / 2) < 1e-10);
});

test('An der Wand bleibt der Antrieb begrenzt und der Weg führt um das Ende herum', () => {
  for (const art of ['wolf', 'keiler', 'wegelagerer'] as const) {
    const { w, g } = platz(art, 6);
    const wand = (x: number, z: number): [number, number] => [x, Math.abs(x) < 1.8 && z > -4 && z < -3 ? -4 : z];
    let vorbei = false;
    for (let i = 0; i < 10 / SCHRITT && !g.schwung; i++) {
      simuliere(w, SCHRITT, wand);
      if (Math.abs(g.x) >= 1.8) vorbei = true;
      if (!vorbei) assert(g.z <= -4);
      assert(Math.hypot(g.jagd!.vx, g.jagd!.vz) <= (g.werte.tempo ?? GEGNER_KI.tempo) + 1e-10);
    }
    assert(vorbei && g.schwung === 1, art);
  }
});

test('Die Flanke öffnet sich früher. Wolf und Fuchs laufen einen weiteren Bogen als der Keiler', () => {
  const winkelBeimAnsatz = (art: GegnerArt) => {
    const { w, g } = platz(art, 6);
    for (let i = 0; i < 6 / SCHRITT && !g.schwung; i++) simuliere(w, SCHRITT);
    assert.equal(g.phase, 'vorlauf');
    return Math.abs(blickAuf(0, 0, g.x, g.z));
  };
  const keiler = winkelBeimAnsatz('keiler');
  for (const art of ['wolf', 'fuchs'] as const) {
    assert(winkelBeimAnsatz(art) > keiler + Math.PI / 4);
    const vorne = platz(art), hinten = platz(art);
    hinten.s.blick = Math.PI;
    simuliere(vorne.w, SCHRITT); simuliere(hinten.w, SCHRITT);
    assert.equal(vorne.g.phase, 'bereit');
    assert.equal(hinten.g.phase, 'vorlauf');
  }
});

test('Die Ansage bleibt über alle Arten und Kettenglieder lang genug, Nachdrehen bleibt begrenzt', () => {
  for (const art of Object.keys(roh.arten) as GegnerArt[]) {
    const { w, g, s } = platz(art);
    g.werte = mitFolgeAnsage(g.werte);
    const schlaege = [g.werte.schlag, ...(g.werte.kette ?? [])];
    for (const [i, schlag] of schlaege.entries()) {
      for (let n = 0; n < 8 / SCHRITT && g.schwung <= i; n++) simuliere(w, SCHRITT);
      assert.equal(g.schwung, i + 1, art);
      assert.equal(g.schlag, schlag);
      assert(g.zeit <= SCHRITT);
      const anfang = g.zeit;
      let dauer = 0;
      while (g.phase === 'vorlauf' && dauer < 2) {
        const blick = g.blick;
        simuliere(w, SCHRITT);
        assert(Math.abs(g.blick - blick) <= schlag.nachdrehen * SCHRITT + 1e-10, art);
        dauer += SCHRITT;
      }
      assert.equal(g.phase, 'aktiv', art);
      assert(Math.abs(anfang + dauer - schlag.vorlauf) <= SCHRITT + 1e-10, art);
      assert(s.leben > 0);
    }
  }
});

test('Biss ins Leere oder in die Rolle führt zum Absetzen, Treffer zum Nachbiss', () => {
  for (const art of ['wolf', 'fuchs', 'myzelmolch'] as const) for (const rolle of [false, true]) {
    const { w, g, s } = platz(art, 1.4);
    assert(setzeSchlagAn(g));
    simuliere(w, g.schlag.vorlauf - 0.15);
    if (rolle) assert(setzeRolleAn(s, 0, 0));
    else s.z += 4;
    const ereignisse = simuliere(w, 0.15 + g.schlag.aktiv + SCHRITT);
    assert.equal(ereignisse.some(e => e.ausgewichen), rolle);
    assert.equal(g.folge.length, 0);
    const vorher = g.z;
    simuliere(w, 0.35);
    assert(g.z < vorher && g.schwung === 1, art);
  }
  const { w, g } = platz('wolf', 1.4);
  assert(setzeSchlagAn(g));
  simuliere(w, 1);
  assert.equal(g.schwung, 2);
});

test('Ohne Öffnung weicht ein verletzter Gegner zurück und fasst wieder Mut', () => {
  for (const art of ['wolf', 'fuchs', 'keiler', 'wegelagerer'] as const) {
    const { w, g } = platz(art);
    g.leben *= 0.5;
    simuliere(w, 0.3);
    assert(g.z < -2 && !g.schwung, art);
    simuliere(w, 5);
    assert(g.schwung > 0, art);
  }
});

test('Eine sichtbare Öffnung beendet selbst bei frischer Wunde das Lauern im ersten Schritt', () => {
  for (const art of Object.keys(roh.arten) as GegnerArt[]) {
    for (const lage of ['rücken', 'trinken', 'zucken', 'betaeubt', 'wechsel'] as const) {
      const { w, g, s } = platz(art, art === 'myzelmolch' ? 1.5 : 2);
      g.leben *= 0.5;
      if (lage === 'rücken') s.blick = Math.PI;
      else if (lage === 'wechsel') {
        s.phase = 'vorlauf'; s.zeit = roh.reaktionS;
        s.schlag = { ...s.schlag, geraet: { element: 'brand', dauer: 0, nachbrand: 0, wechsel: true } };
      } else s.phase = lage;
      simuliere(w, SCHRITT);
      assert.equal(g.phase, 'vorlauf', art + ' ' + lage);
      assert.equal(g.zeit, SCHRITT);
      assert.equal(g.schlag, g.werte.schlag);
    }
  }
});

test('Eine alte Kartusche ist keine Öffnung. Beim Trinken muss der Fuchs seinen Schwung noch abbremsen', () => {
  const { w, g, s } = platz('fuchs');
  s.schlag = { ...s.schlag, geraet: { element: 'brand', dauer: 0, nachbrand: 0, wechsel: true } };
  simuliere(w, SCHRITT);
  assert.equal(g.phase, 'bereit');
  const j = g.jagd!, { a, alpha } = antrieb('fuchs', g.werte);
  j.vx = 3; j.vz = j.omega = 0;
  j.absetzen = roh.arten.fuchs.absetzenS;
  s.phase = 'trinken';
  simuliere(w, SCHRITT);
  assert.equal(j.absetzen, 0);
  assert.equal(g.phase, 'bereit');
  assert(j.vx < 3);
  assert(Math.abs(j.omega) / alpha + Math.hypot(j.vx - 3, j.vz) / a <= SCHRITT + 1e-10);
  simuliere(w, 1);
  assert.equal(g.schwung, 1);
});

/** Letzter aktiver Schritt mit bereits erfolgtem Kontakt, ohne Trefferstopp. */
function nachKontakt(art: GegnerArt, hart = false) {
  const { w, s } = platz(art, 1.5);
  if (hart) verhaerte(w, verhaerteterZu('verhaertet:jagdhuette')!);
  const g = w.gegner[0];
  assert(setzeSchlagAn(g));
  g.schlag = g.folge.at(-1) ?? g.schlag;
  g.folge = [];
  g.phase = 'aktiv';
  g.zeit = g.schlag.aktiv - SCHRITT / 2;
  g.erreicht.add(s.id);
  simuliere(w, SCHRITT);
  assert.equal(g.phase, 'erholung');
  return { w, g, s };
}

test('Späte Wunde im Nahbereich erzwingt weder eine zweite Erholung noch erneutes Lauern', () => {
  for (const art of Object.keys(roh.arten) as GegnerArt[]) {
    const { w, g } = nachKontakt(art);
    const pause = g.schlag.erholung;
    simuliere(w, pause - 0.1);
    g.leben *= 0.5;
    simuliere(w, 0.1 - SCHRITT);
    assert.equal(g.schwung, 1, art);
    simuliere(w, 0.2 * pause + SCHRITT);
    assert.equal(g.schwung, 2, art);
  }
});

test('Weitere Wunden nach der Freigabe starten die 20-Prozent-Frist nicht neu', () => {
  for (const art of ['wegelagerer', 'keiler', 'wolf', 'fuchs', 'myzelmolch'] as const) {
    const { w, g } = nachKontakt(art);
    const pause = g.schlag.erholung;
    simuliere(w, pause);
    assert.equal(g.phase, 'bereit', art);
    const schritte = Math.ceil(0.2 * pause / SCHRITT);
    for (let n = 0; n < schritte && g.schwung === 1; n++) {
      g.leben--;
      simuliere(w, SCHRITT);
    }
    assert.equal(g.schwung, 2, art);
  }
});

test('Beim verhärteten Keiler läuft eine Wunde während der Betäubung aus', () => {
  const { w, g } = nachKontakt('keiler', true);
  const z = g.z;
  g.phase = 'betaeubt'; g.zeit = 0;
  g.leben *= 0.5;
  simuliere(w, g.werte.betaeubt - SCHRITT);
  assert.equal(g.schwung, 1);
  simuliere(w, 3 * SCHRITT);
  assert.equal(g.schwung, 2);
  assert.equal(g.z, z);
});

test('Vierteldrehung des verhärteten Keilers bleibt im Kraftbudget und im Zeitfenster der Grundregel', () => {
  const { w, g, s } = nachKontakt('keiler', true);
  s.x = 2; s.z = g.z;
  const { a, alpha } = antrieb('keiler', g.werte);
  const traegheit = 110 * (1.8 ** 2 + 0.7 ** 2) / 12;
  assert(Math.abs(a - 470 / 110) < 1e-10);
  assert(Math.abs(alpha - 470 * 0.55 / traegheit) < 1e-10);
  const pause = g.schlag.erholung + (Math.PI / 2 - GEGNER_KI.zielt) / GEGNER_KI.drehrate;
  const j = g.jagd!;
  for (let i = 0; i < Math.floor(1.2 * pause / SCHRITT) && g.schwung === 1; i++) {
    const { omega, vx, vz } = j;
    const blick = g.blick;
    simuliere(w, SCHRITT);
    assert(Math.abs(j.omega - omega) / alpha + Math.hypot(j.vx - vx, j.vz - vz) / a <= SCHRITT + 1e-10);
    assert(Math.abs(g.blick - blick - j.omega * SCHRITT) < 1e-10);
  }
  assert.equal(g.schwung, 2);
  assert(Math.abs(j.omega) <= g.schlag.nachdrehen);
  assert(Math.abs(winkelDiff(g.blick, blickAuf(g.x, g.z, s.x, s.z))) <= GEGNER_KI.zielt);
});

test('Wölfe lösen selbst denselben Startplatz auf, stellen von zwei Seiten und wechseln mit Atempause', () => {
  for (const n of [2, 3]) {
    const w = baueKampfwelt(0, 0, 0, Array(n).fill('wolf'));
    w.gegnersinn = true;
    for (const g of w.gegner) { g.x = 0; g.z = -5; g.blick = Math.PI; }
    const folge: string[] = [];
    let zuletzt = -Infinity, zange = false;
    for (let i = 0; i < 15 / SCHRITT && folge.length < n; i++) {
      simuliere(w, SCHRITT);
      const schlagen = w.gegner.filter(g => g.phase !== 'bereit');
      assert(schlagen.length <= 1);
      const vorn = schlagen[0];
      if (!vorn) continue;
      if (vorn.id !== folge.at(-1)) {
        assert((i - zuletzt) * SCHRITT >= GEGNER_KI.atempause);
        folge.push(vorn.id);
      }
      zuletzt = i;
      const peilung = (a: typeof vorn) => blickAuf(w.spielerin.x, w.spielerin.z, a.x, a.z);
      if (w.gegner.some(a => Math.abs(winkelDiff(peilung(vorn), peilung(a))) > Math.PI / 2)) zange = true;
    }
    assert.equal(new Set(folge).size, n);
    assert(zange);
  }
});

test('Menschen sehen weder die vorgewählte Linie noch den Puffer und nutzen das Taumeln', () => {
  const { w, g, s } = platz('wegelagerer', 1.5);
  s.linie = 'rechts';
  s.puffer = { art: 'schwer', rest: 0.3, rx: 0, rz: 0 };
  s.phase = 'betaeubt'; s.betaeubtFuer = 1;
  const kontrolle = structuredClone(w);
  kontrolle.spielerin.puffer = null; kontrolle.spielerin.linie = 'links';
  simuliere(w, 0.1); simuliere(kontrolle, 0.1);
  assert.deepEqual(g, kontrolle.gegner[0]);
  assert.equal(g.phase, 'vorlauf');
});

test('Menschen decken den sichtbaren Hieb und kontern danach', () => {
  const { w, g, s } = platz('wegelagerer', 1.5);
  s.linie = 'rechts';
  assert(setzeSchlagAn(s, WAFFEN.klinge.schwer));
  simuliere(w, roh.reaktionS - SCHRITT);
  assert.notEqual(g.deckung, s.schlagLinie);
  simuliere(w, 3 * SCHRITT);
  assert.equal(g.deckung, 'rechts');
  const neu = simuliere(w, 0.36);
  assert(neu.some(e => e.gedeckt));
  simuliere(w, 0.2);
  assert.equal(g.phase, 'vorlauf');
  assert.equal(s.phase, 'erholung');
});

test('Der Axtmann muss den Hieb nach der Betäubung erst lesen', () => {
  const { w, g, s } = platz('axtmann', 1.5);
  s.linie = 'rechts';
  assert(setzeSchlagAn(s, WAFFEN.klinge.schwer));
  g.phase = 'betaeubt'; g.betaeubtFuer = roh.reaktionS;
  simuliere(w, 2 * roh.reaktionS - SCHRITT);
  assert.equal(g.phase, 'bereit');
  assert.notEqual(g.deckung, 'rechts');
  simuliere(w, 4 * SCHRITT);
  assert.equal(g.deckung, 'rechts');
});

test('Zeitaufteilung bleibt deterministisch, Regenten liefern mit beiden Schalterstellungen dieselben Werte', () => {
  const a = platz('wolf', 6), b = platz('wolf', 6);
  simuliere(a.w, 4);
  for (let i = 0; i < 4 * 30; i++) simuliere(b.w, 1 / 30);
  assert.deepEqual(a.g, b.g);
  for (const g of GEGNER.filter(g => 'boss' in g)) {
    const { aus, an } = gegnersinnVergleich(g, 1);
    assert.deepEqual(aus, an, g.id);
    assert.equal(aus.n, WAFFENARTEN.length);
  }
});

test('Die fünf beanstandeten Pausen bleiben im Paarvergleich unter der Grenze', () => {
  // Kurzauszug der 400er-Probe, einschließlich des doppelten Speertreffers am Molch (Saat 1515015).
  for (const id of ['fuchs', 'myzelmolch', 'wegelagerer', 'wolf', 'fuchs×2.5/1.4']) {
    const { aus, an } = gegnersinnVergleich(GEGNER.find(g => g.id === id)!, 20);
    assert.equal(gegnersinnBefund(aus, an).pause, true, id);
    assert.equal(an.patt, 0, id);
  }
});
