/** D1591–D1595 · Tasten, Grenzschritte, Gegenimpuls und beide Wege der Kampfprobe. */
import assert from 'node:assert/strict';
import test from 'node:test';
import roh from '../content/kampffluss.json';
import { schwerkraft } from '../content/physik.json';
import { KampfflussDaten } from '../src/data/schema.js';
import {
  aktiviereKampffluss, AXTMANN, FUCHS, KEILER, KOMBO_AB, loeseTreffer, merkeWechsel,
  neuerKaempfer, PARADE, PUFFER, puffere, ruesteAus, SCHRITT, schrittKaempfer,
  setzeBlockAn, setzeSchlagAn, simuliere, SPIELERIN, UEBUNGSGEGNER, verarbeitePuffer, WAFFEN,
  type Kampfwelt, type WaffenArt,
} from '../src/kampf/echtzeit.js';
import { kontaktAmKopf, uebertrageImpuls } from '../src/kampf/kampffluss.js';
import { kampfdruck, neueKampfabsicht } from '../src/kampf/kampfeingabe.js';
import { schwung, waffenkoerper, zielMasse } from '../src/kampf/gewicht.js';
import { KAMPFFLUSS, schalterAn } from '../src/spiel/region.js';
import { istStartsuche, spielstartAdresse } from '../src/spieler/controller.js';
import { DATEN, GEGNER, duell, WAFFENARTEN } from '../tools/kampfprobe.js';

const nahe = (ist: number, soll: number) => assert.ok(Math.abs(ist - soll) < 1e-9, ist + ' statt ' + soll);

function platz(an = true, art: WaffenArt = 'klinge') {
  const s = neuerKaempfer('spielerin', SPIELERIN, 0, 0);
  const g = neuerKaempfer('ziel', UEBUNGSGEGNER, 0, -1.5, Math.PI);
  const w: Kampfwelt = { spielerin: s, gegner: [g], ziel: null, friedlich: true, richtung: false };
  ruesteAus(s, art);
  if (an) aktiviereKampffluss(w);
  return { s, g, w };
}

test('Eigener Adressschalter, regulärer Spielstart, keine stillen Vorgaben', () => {
  assert(!KAMPFFLUSS);
  assert(!schalterAn('kampffluss', '?kampfprobe=1&kampffluss=0'));
  assert(schalterAn('kampffluss', '?kampffluss=1'));
  assert(istStartsuche('?kampffluss=1'));
  assert.equal(spielstartAdresse('?kampf=kapsel&kampffluss=1'), '/?kampffluss=1');
  assert(!KampfflussDaten.safeParse({ ...roh, reibung: 0 }).success);
  assert(!KampfflussDaten.safeParse({ ...roh, seitlichGrad: 180 }).success);
});

test('Zwei Drücke vor dem ersten Schritt, genau zwei bezahlte Hiebe auch an der 300-ms-Grenze der Axt', () => {
  for (const an of [false, true]) for (const art of WAFFENARTEN) {
    const { w, s } = platz(an, art);
    w.gegner = [];
    const a = neueKampfabsicht();
    for (const code of ['KeyJ', 'KeyI']) kampfdruck(a, code, false, false, an);
    puffere(s, a.schlag!);
    if (a.danach) puffere(s, a.danach);
    simuliere(w, SCHRITT);
    assert.equal(s.schlag, an ? WAFFEN[art].schlag : WAFFEN[art].schwer);
    simuliere(w, 0.8);
    assert.equal(s.schwung, an ? 2 : 1);
    assert.equal(s.schlag, WAFFEN[art].schwer);
    assert.equal(s.puffer, null);
    simuliere(w, 2);
    assert.equal(s.schwung, an ? 2 : 1);
  }
});

test('Stopp hält die Eingabe, zu früher Wunsch im langen Vorlauf verfällt, kein Abbruch im Aktiven', () => {
  const { w, s } = platz(true, 'axt');
  puffere(s, 'schwer');
  simuliere(w, SCHRITT);
  puffere(s, 'rolle', 1, 0);
  w.stopp = SCHRITT * 6;
  simuliere(w, SCHRITT * 6);
  assert.equal(s.puffer?.rest, PUFFER);
  simuliere(w, PUFFER + SCHRITT);
  assert.equal(s.puffer, null);
  simuliere(w, 0.6);
  assert.equal(s.phase, 'aktiv');
  puffere(s, 'rolle', 1, 0);
  puffere(s, 'leicht');
  assert(!verarbeitePuffer(s));
  simuliere(w, 0.35);
  assert.equal(s.phase, 'rolle');
  assert.equal(s.rolleX, 1);
  assert.equal(s.schwung, 1);
});

test('Kein Folgeangriff vor 35 %, danach Glied eins nach schwerem Hieb und Laufangriff', () => {
  for (const art of WAFFENARTEN) for (const lauf of [false, true]) {
    const { s } = platz(true, art);
    s.rennt = lauf;
    puffere(s, lauf ? 'leicht' : 'schwer');
    assert(verarbeitePuffer(s));
    assert.equal(s.schlag, lauf ? WAFFEN[art].lauf : WAFFEN[art].schwer);
    s.phase = 'erholung';
    s.zeit = s.schlag.erholung * KOMBO_AB - SCHRITT;
    puffere(s, 'leicht');
    assert(!verarbeitePuffer(s));
    s.zeit = s.schlag.erholung * KOMBO_AB;
    assert(verarbeitePuffer(s));
    assert.equal(s.schlag, WAFFEN[art].leicht[0]);
    assert.equal(s.kombo, 0);
  }
});

test('Hieb → Rückhand im ersten erlaubten Schritt, auch in unterschiedlich großen Bildern', () => {
  for (const bilder of [1, 5, 10, 50]) {
    const { s, w } = platz();
    w.gegner = [];
    puffere(s, 'leicht');
    puffere(s, 'leicht');
    for (let i = 0; i < bilder; i++) simuliere(w, 50 * SCHRITT / bilder);
    assert.equal(s.schwung, 1);
    simuliere(w, SCHRITT);
    assert.equal(s.schlag, WAFFEN.klinge.leicht[1]);
    nahe(s.zeit, SCHRITT);
    nahe(s.ausdauer.wert, 100 - 18 - 16);
  }
});

test('Wechsel und Folgeangriff warten gemeinsam, mit Technik bleibt die alte Erholung bindend', () => {
  for (const technik of [false, true]) {
    const { s, w } = platz(true, 'axt');
    w.gegner = [];
    s.technik = { wechselInErholung: technik };
    puffere(s, 'leicht');
    simuliere(w, 0.4);
    merkeWechsel(s, 'speer', 1.12);
    puffere(s, 'leicht');
    simuliere(w, 0.2);
    assert.equal(s.waffe, technik ? 'speer' : 'axt');
    assert.equal(s.schlag, WAFFEN.axt.schlag);
    simuliere(w, 0.4);
    assert.equal(s.schwung, technik ? 2 : 1);
    simuliere(w, 0.1);
    assert.equal(s.waffe, 'speer');
    assert.equal(s.schlag, WAFFEN.speer.schlag);
    assert.equal(s.schadenFaktor, 1.12);
    assert.equal(s.kampffluss?.wechsel, undefined);
  }
});

test('Die Rolle löst den Block, verwirft den Wechsel und bezahlt nur einmal', () => {
  const { w, s } = platz();
  s.kampffluss!.block = true;
  simuliere(w, SCHRITT);
  merkeWechsel(s, 'axt', 1);
  puffere(s, 'rolle', 3, 4);
  simuliere(w, 0.1);
  assert.equal(s.phase, 'rolle');
  nahe(s.rolleX, 0.6);
  nahe(s.rolleZ, 0.8);
  nahe(s.ausdauer.wert, 100 - s.werte.rolle.kosten);
  assert.equal(s.kampffluss?.wechsel, undefined);
});

test('Ein U-Tipp zwischen zwei Bildabfragen schützt für einen einzigen Regelschritt', () => {
  const { w, s } = platz();
  const a = neueKampfabsicht();
  kampfdruck(a, 'KeyU', false, false, true);
  s.kampffluss!.block = false;
  s.kampffluss!.blockTipp = a.blockTipp;
  simuliere(w, SCHRITT);
  assert.equal(s.phase, 'block');
  simuliere(w, SCHRITT);
  assert.equal(s.phase, 'bereit');
});

test('Gehaltene Deckung greift mitten im Bild, der Direktkonter nur bei gelungener Parade', () => {
  for (const zeit of [PARADE, PARADE + SCHRITT]) {
    const { w, s, g } = platz();
    s.phase = 'erholung';
    s.zeit = s.schlag.erholung * KOMBO_AB - SCHRITT;
    s.kampffluss!.block = true;
    simuliere(w, SCHRITT * 3);
    assert.equal(s.phase, 'block');
    nahe(s.zeit, 2 * SCHRITT);
    s.zeit = zeit;
    g.phase = 'aktiv';
    const [e] = loeseTreffer(g, [s]);
    assert(e.geblockt);
    assert.equal(!!e.pariert, zeit === PARADE);
    puffere(s, 'leicht');
    simuliere(w, SCHRITT);
    assert.equal(s.phase, e.pariert ? 'vorlauf' : 'block');
    assert.equal(s.schwung, e.pariert ? 1 : 0);
    if (e.pariert) {
      assert.equal(s.kampffluss?.konter, undefined);
      nahe(s.ausdauer.wert, 100 - s.schlag.kosten);
    }
  }
});

test('Kein Konter nach Ablauf, bei Erschöpfung oder ohne Schalter', () => {
  for (const art of ['aus', 'leer', 'abgelaufen']) {
    const { w, s, g } = platz(art !== 'aus');
    assert(setzeBlockAn(s));
    g.phase = 'aktiv';
    assert(loeseTreffer(g, [s])[0].pariert);
    if (art === 'leer') s.ausdauer.wert = 1;
    if (art === 'abgelaufen') simuliere(w, g.betaeubtFuer! + SCHRITT);
    puffere(s, 'schwer');
    assert(!verarbeitePuffer(s));
    assert.equal(s.phase, 'block');
  }
});

test('Impulserhaltung auf beiden Achsen, kein zweiter voller Impuls im selben Schwung', () => {
  for (const art of WAFFENARTEN) {
    const waffe = waffenkoerper(art), kopf = kontaktAmKopf(waffe, 0.37, 'rechts');
    const vorher = schwung(waffe).impuls;
    nahe(kopf.masse * kopf.tempo, vorher);
    const v = { x: 0, z: 0 }, u = { x: 0, z: 0 };
    const j = uebertrageImpuls(kopf, 40, v);
    const rest = uebertrageImpuls(kopf, 75, u);
    assert(j > rest && rest > 0);
    for (const achse of ['x', 'z'] as const) {
      nahe(v[achse] * 40 + u[achse] * 75 + kopf.masse * kopf.tempo * kopf[achse], vorher * kopf[achse]);
    }
  }
  const kopf = { masse: 2, tempo: 10, x: 1, z: 0 }, v = { x: 0, z: 2 };
  nahe(uebertrageImpuls(kopf, 8, v), 16);
  nahe(kopf.tempo, 2);
  assert.deepEqual(v, { x: 2, z: 2 });
});

test('Gleitweg v²/(2μg), kein Durchdringen der Wand und kein Rückwärtsgleiten', () => {
  for (const dt of [SCHRITT, 0.1, 1]) {
    const { g } = platz();
    g.gleiten = { x: 2, z: 0 };
    for (let t = 0; t < 1; t += dt) schrittKaempfer(g, dt);
    nahe(g.x, 4 / (2 * roh.reibung * schwerkraft));
    assert.equal(g.gleiten, undefined);
    g.x = 0;
    g.gleiten = { x: 2, z: 0 };
    schrittKaempfer(g, 0.1, (x, z) => [Math.min(x, 0.05), z]);
    schrittKaempfer(g, 0.1);
    nahe(g.x, 0.05);
  }
});

test('Kapsel, Trefferseite ohne Linienkampf und unveränderte Schaden-, Haltungs- und Ansagewerte', () => {
  for (const art of WAFFENARTEN) for (const schwer of [false, true]) {
    const treffer = (an: boolean) => {
      const { w, s, g } = platz(an, art);
      puffere(s, schwer ? 'schwer' : 'leicht');
      const [e] = simuliere(w, (schwer ? WAFFEN[art].schwer : WAFFEN[art].schlag).vorlauf + SCHRITT);
      return { e, s, g, w };
    };
    const a = treffer(false), b = treffer(true);
    assert(!a.e.einschlag && a.g.stoss);
    assert(b.e.einschlag && !b.g.stoss);
    assert.equal(b.e.linie, undefined);
    assert.equal(b.e.einschlag.linie, b.s.schlag.linie);
    nahe(b.e.schaden, a.e.schaden);
    nahe(b.g.leben, a.g.leben);
    nahe(b.g.haltung, a.g.haltung);
    nahe(b.w.stopp!, a.w.stopp!);
    nahe(b.s.schlag.vorlauf, a.s.schlag.vorlauf);
    nahe(b.g.werte.schlag.vorlauf, a.g.werte.schlag.vorlauf);
  }
});

test('Gegenschwung wechselt die Seite, Fuchs weicht schneller als Keiler, gegnerische Axt wirkt auf die Spielerin', () => {
  function stoss(werte: typeof FUCHS, index: number) {
    const { s, g } = platz();
    g.werte = werte;
    s.ohneLinien = true;
    assert(setzeSchlagAn(s, WAFFEN.klinge.leicht[index]));
    s.phase = 'aktiv';
    const [e] = loeseTreffer(s, [g]);
    nahe(Math.hypot(g.gleiten!.x, g.gleiten!.z), e.einschlag!.impuls / zielMasse(werte.gegnerart!));
    return g.gleiten!;
  }
  const links = stoss(FUCHS, 0), rechts = stoss(FUCHS, 1);
  assert(links.x < 0 && rechts.x > 0 && links.z < 0 && rechts.z < 0);
  assert(Math.abs(links.x) > Math.abs(stoss(KEILER, 0).x));
  const { s, g } = platz();
  g.werte = AXTMANN;
  assert(setzeSchlagAn(g));
  g.phase = 'aktiv';
  assert(loeseTreffer(g, [s])[0].einschlag);
  assert(s.gleiten && s.gleiten.z > 0);
});

test('Die Deckung fängt die Waffe ab, ein parierter Hieb wird abgelenkt', () => {
  for (const parade of [false, true]) {
    const { s, g } = platz();
    g.werte = AXTMANN;
    g.ohneLinien = true;
    assert(setzeSchlagAn(g) && setzeBlockAn(s));
    s.zeit = parade ? PARADE : PARADE + SCHRITT;
    g.phase = 'aktiv';
    const [e] = loeseTreffer(g, [s]);
    assert(e.geblockt && !e.schaden && !s.stoss);
    assert.equal(!!e.einschlag, !parade);
    assert.equal(!!s.gleiten, !parade);
    nahe(s.ausdauer.wert, parade ? 100 : 100 - g.schlag.haltungsschaden / 2);
  }
});

test('Kampfprobe aktiviert ausschließlich die gewählte Welt und beendet jede Paarung', () => {
  for (const gegner of GEGNER) for (const art of WAFFENARTEN) for (const profil of DATEN.profile) {
    const e = duell(gegner, art, profil, DATEN.saat, undefined, undefined, false, undefined, true);
    assert(e.welt.spielerin.kampffluss);
    assert.notEqual(e.ausgang, 'Zeitgrenze', [gegner.id, art, profil.name].join('/'));
  }
  assert(!duell(GEGNER[0], 'klinge', DATEN.profile[0], DATEN.saat).welt.spielerin.kampffluss);
});
