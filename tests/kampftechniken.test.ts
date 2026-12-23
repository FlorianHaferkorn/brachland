/** D914: Nachsetzen nach der Parade und der Waffenwechsel in der Erholung. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blickAuf, KEILER, loeseTreffer, neuerKaempfer, puffere, ruesteAus, SCHRITT, schrittKaempfer, setzeBlockAn, setzeSchlagAn, SPIELERIN, UEBUNGSGEGNER, verarbeitePuffer, WAFFEN,
  type Kaempfer, type Kampftechnik,
} from '../src/kampf/echtzeit.js';
import { kampftechnik } from '../src/spiel/techniken.js';
import { BOT_D407, GEGNER, kampf, PROFILE } from '../tools/kampfbot.js';

const NACHSETZEN = kampftechnik({ gelernt: ['nachsetzen'] }) as Kampftechnik, WECHSEL = kampftechnik({ gelernt: ['wechsel-im-fluss'] }) as Kampftechnik;
const schritt = (...k: Kaempfer[]) => k.forEach(x => schrittKaempfer(x, SCHRITT));

/** Sie pariert einen Schlag und steht danach frei vor ihm. */
function pariert(technik?: Kampftechnik): [Kaempfer, Kaempfer] {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0), g = neuerKaempfer('g', { ...UEBUNGSGEGNER, haltungMax: 1000 }, 0, -1.6, blickAuf(0, -1.6, 0, 0));
  ruesteAus(s, 'klinge');
  s.technik = technik;
  setzeSchlagAn(g);
  for (let t = 0; t < 3; t += SCHRITT) {
    if (g.phase === 'vorlauf' && g.schlag.vorlauf - g.zeit < 0.05 && s.phase === 'bereit') setzeBlockAn(s);
    if (loeseTreffer(g, [s]).some(e => e.pariert)) { s.phase = 'bereit'; s.zeit = 0; return [s, g]; }
    schritt(s, g);
  }
  throw new Error('keine Parade');
}
/** Haltungsschaden des nächsten Schlags. */
function haltungsschaden(s: Kaempfer, g: Kaempfer, art: 'leicht' | 'schwer'): number {
  const vorher = g.haltung = 1000;
  puffere(s, art);
  assert.ok(verarbeitePuffer(s));
  for (let t = 0; t < 2; t += SCHRITT) { schrittKaempfer(s, SCHRITT); if (loeseTreffer(s, [g]).length) return vorher - g.haltung; }
  throw new Error('kein Treffer');
}

test('Nach der Parade trifft der erste leichte Schlag die Haltung doppelt, danach wieder einfach', () => {
  const [ohne, a] = pariert(), einfach = haltungsschaden(ohne, a, 'leicht');
  const [s, g] = pariert(NACHSETZEN);
  assert.equal(haltungsschaden(s, g, 'leicht'), 2 * einfach);
  s.phase = 'bereit'; s.zeit = 0; s.komboOffen = 0;
  assert.equal(haltungsschaden(s, g, 'leicht'), einfach);
});

test('Der schwere Schlag bekommt nichts, und nach zwei Sekunden ist es vorbei', () => {
  const [ohne, a] = pariert(), [mit, b] = pariert(NACHSETZEN);
  assert.equal(haltungsschaden(mit, b, 'schwer'), haltungsschaden(ohne, a, 'schwer'));
  const [s, g] = pariert(NACHSETZEN), [o, h] = pariert();
  for (let t = 0; t < 2.05; t += SCHRITT) schrittKaempfer(s, SCHRITT);
  assert.equal(haltungsschaden(s, g, 'leicht'), haltungsschaden(o, h, 'leicht'));
});

test('Der Wechsel in der Erholung verkürzt sie nicht und beginnt die Kette der neuen Waffe von vorn', () => {
  const lauf = (technik?: Kampftechnik) => {
    const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0);
    ruesteAus(s, 'axt');
    s.technik = technik;
    puffere(s, 'schwer'); verarbeitePuffer(s);
    assert.equal(ruesteAus(s, 'klinge'), false, 'nicht im Vorlauf');
    while (s.phase !== 'erholung') schrittKaempfer(s, SCHRITT);
    const gewechselt = ruesteAus(s, 'klinge');
    let dauer = 0;
    while (s.phase === 'erholung') { schrittKaempfer(s, SCHRITT); dauer += SCHRITT; }
    puffere(s, 'leicht'); verarbeitePuffer(s);
    return { gewechselt, dauer, schlag: s.schlag.name };
  };
  const ohne = lauf(), mit = lauf(WECHSEL);
  assert.deepEqual([ohne.gewechselt, mit.gewechselt], [false, true]);
  assert.equal(mit.dauer, ohne.dauer);
  assert.equal(mit.schlag, WAFFEN.klinge.leicht[0].name);
});

test('Im Kampf: Nachsetzen bricht öfter die Haltung, ohne den Keiler (nie pariert) zu ändern', () => {
  const lauf = (name: string, haltungNachParade: number) => Array.from({ length: 60 }, (_, i) =>
    kampf(GEGNER[name], 'klinge', PROFILE[2], 100 + i, undefined, 1, undefined, undefined, { ...BOT_D407, technik: { haltungNachParade, nachParadeS: 2 } }));
  const mittel = (e: ReturnType<typeof lauf>, k: 'brueche' | 'zeit') => e.reduce((n, x) => n + x[k], 0) / e.length;
  // Faktor knapp über 1: derselbe Bot, der nach der Parade leicht schlägt, nur ohne Wirkung.
  const ohne = lauf('wolf+wolf', 1.0001), mit = lauf('wolf+wolf', NACHSETZEN.haltungNachParade!);
  assert.ok(mittel(mit, 'brueche') > mittel(ohne, 'brueche') + 0.5, `${mittel(ohne, 'brueche')} → ${mittel(mit, 'brueche')}`);
  assert.ok(mittel(mit, 'zeit') > mittel(ohne, 'zeit') * 0.7, 'kürzer, aber nicht viel');
  assert.equal(mittel(lauf('keiler', 2), 'zeit'), mittel(lauf('keiler', 1.0001), 'zeit'));
  assert.ok(KEILER.schlag.durch);
});
