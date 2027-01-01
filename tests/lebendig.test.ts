/** D1711 · Ablauf ohne Renderer am Kopf des ausgelieferten 30-Hz-Pakets. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ROH from '../content/lebendig.json';
import { auswahl, hoertZu, istRuhe, sanft, sperrgrund, lebendigGewaehlt, neueFolge, type Aufnahme } from '../src/bewohner/lebendig.js';
import { LebendigDaten } from '../src/data/schema.js';

const plan = LebendigDaten.parse(ROH);
const paket = readFileSync('public/figuren/held/lebendig.bin');
const { hz, clips }: { hz: number; clips: Record<string, Aufnahme & { anzahl: number }> } =
  JSON.parse(paket.toString('utf8', 4, 4 + paket.readUInt32LE(0)));
const bewohner = Object.keys(plan.bewohner);

test('Vorgabe aus, nur die sechs Dorfbewohner und die passende Kleidung und Ausstattung', () => {
  for (const suche of ['', '?standhaltung=1', '?lebendig=0', '?lebendig=ja']) assert(!lebendigGewaehlt(suche));
  assert(lebendigGewaehlt('?bewohner=1&lebendig=1'));
  assert.equal(neueFolge('steinbruch-wart', true, clips), null);
  assert.equal(bewohner.length, 6);
  assert(hoertZu(3.19) && !hoertZu(3.2));
  assert.equal(sanft(.5), .5);
  assert.equal(sanft(1 - 1e-14), 1);
  for (const id of bewohner) {
    const frei = auswahl(id, false);
    assert(frei.length >= 5);
    assert(!frei.some(n => /^22_|^62_/.test(n)));
    assert.equal(frei.includes('HandsInPockets_ID'), ['dorf-bursche', 'dorf-foerster', 'dorf-wirt'].includes(id));
  }
  assert.deepEqual(plan.bewohner['dorf-schmied'].tisch, ['62_03', '62_05', '62_07', '62_11']);
  assert.deepEqual(plan.bewohner['dorf-wirt'].tisch, ['22_18']);
  for (const id of bewohner) for (const name of ['22_18', '62_05', '40_10b', '40_10c', '40_10d', '40_11b', '40_11c', '40_11d'])
    assert(sperrgrund(id, name, true));
  assert.deepEqual(Object.fromEntries(bewohner.map(id => [id, plan.bewohner[id].tempo])), {
    'dorf-alte': .75, 'dorf-foerster': .82, 'dorf-wirt': .8, 'dorf-magd': .8, 'dorf-schmied': .8, 'dorf-bursche': .95,
  });
  const kaputt = structuredClone(ROH);
  kaputt.bewohner['dorf-alte'].frei.push('62_07');
  assert(!LebendigDaten.safeParse(kaputt).success);
});

test('Budget, Raster, Länge, Winkelmatrix und erste bis letzte Haltemöglichkeit', () => {
  assert(paket.length <= 1_500_000);
  assert.equal(hz, 30);
  assert.deepEqual(Object.keys(clips).sort(), Object.keys(plan.schnitte).sort());
  for (const id of bewohner) {
    const { tempo } = plan.bewohner[id];
    for (const name of auswahl(id, true)) {
      const a = clips[name];
      assert.equal(a.dauer, (a.anzahl - 1) / hz);
      if (istRuhe(name)) assert(a.dauer / tempo - 2 * plan.naht >= plan.ruheMin && a.dauer / tempo <= 20);
      if (name.startsWith('40_')) assert(a.dauer >= 2 && a.dauer <= 5);
      let vor = 0;
      for (const t of a.halte) {
        assert(t > vor && (t - vor) / tempo <= 1.5);
        vor = t;
      }
      assert.equal(vor, a.dauer);
      for (const n of auswahl(id, true)) {
        const grad = a.anschluss![n];
        assert(grad >= 0 && grad <= 180);
      }
    }
  }
});

function reihe(id: string, innen: boolean, saat: number, spricht = false) {
  const f = neueFolge(id, innen, clips, saat)!;
  const rate = (n: string) => n.startsWith('62_') ? 1 : plan.bewohner[id].tempo;
  const knapp = !!plan.bewohner[id].ohne;
  const anfang = f.schritt(0, spricht).clip;
  assert(istRuhe(anfang));
  const starts = new Map([[anfang, 0]]), paare = new Map<string, number>();
  const folge = [anfang];
  let ruhe = 0, rein = 0;
  for (let i = 1; i <= 900 * 10; i++) {
    const p = f.schritt(.1, spricht);
    assert(p.zeit >= 0 && p.zeit <= clips[p.clip].dauer);
    if (i <= 900) ruhe += (istRuhe(p.clip) ? p.anteil : 0) + (istRuhe(p.alt) ? 1 - p.anteil : 0);
    if (istRuhe(p.clip) && p.anteil === 1) rein++;
    if (p.clip === folge.at(-1)) continue;
    assert(!sperrgrund(id, p.clip, innen));
    assert.notEqual(istRuhe(p.clip), istRuhe(p.alt));
    if (!istRuhe(p.clip)) {
      assert(rein >= 50, id + ' mindestens fünf Sekunden unvermischte Ruhe');
      rein = 0;
    }
    assert.equal(p.alt, folge.at(-1));
    assert(p.anteil >= 0 && p.anteil < 1 && p.altzeit <= clips[p.alt].dauer);
    const naht = (clips[p.alt].dauer - p.altzeit) / rate(p.alt) + p.zeit / rate(p.clip);
    assert(naht >= 1 - 1e-8 && naht <= 1.4);
    const paar = p.alt + '/' + p.clip;
    const ab = i / 10 - p.zeit / rate(p.clip);
    if (knapp) {
      // D1739: Fünf Abschnitte nach dem Aussortieren unpassender Haltungen. Statt der Sperrzeit: erst nach allen anderen derselben Art.
      const art = auswahl(id, innen).filter(n => !sperrgrund(id, n, innen) && !n.startsWith('62_') && istRuhe(n) === istRuhe(p.clip)), letzte = folge.lastIndexOf(p.clip);
      if (letzte >= 0 && !p.clip.startsWith('62_')) assert(art.every(n => n === p.clip || folge.lastIndexOf(n) > letzte), id + ' ' + p.clip);
    } else {
      assert(ab - (paare.get(paar) ?? -Infinity) >= 90 - 1e-8, id + ' ' + paar);
      assert(ab - (starts.get(p.clip) ?? -Infinity) >= 90 - 1e-8, id + ' ' + p.clip);
    }
    starts.set(p.clip, ab);
    paare.set(paar, ab);
    folge.push(p.clip);
  }
  // Obergrenze 85 statt 75 % seit den 10-s-Ruhefenstern (Flo, 28.12.2026: „noch zu schnell“).
  assert(ruhe >= 540 && ruhe <= 765, id + ' Ruheanteil ' + ruhe);
  const alle = auswahl(id, innen).filter(n => !sperrgrund(id, n, innen));
  assert.deepEqual([...starts.keys()].sort(), alle.sort());
  if (id === 'dorf-schmied' && innen) assert(folge[1].startsWith('62_'));
  return folge;
}

test('D1739: Unpassende Haltungen sind je Figur gesperrt, Verschränken nur mit geprüfter Armlage', () => {
  for (const id of bewohner) for (const innen of [false, true]) {
    const alle = auswahl(id, innen);
    assert.equal(alle.some(n => n.startsWith('ArmsFolded')), ['dorf-foerster', 'dorf-wirt'].includes(id), id);
    assert.equal(alle.includes('40_10e'), !['dorf-magd', 'dorf-schmied', 'dorf-alte'].includes(id), id);
  }
});

test('90 s Ruheanteil, Wechsel, Einzel- und Paarsperre in allen sechs Rollen', () => {
  for (const id of bewohner) for (const innen of [false, true]) {
    const a = reihe(id, innen, 0);
    assert.deepEqual(a, reihe(id, innen, 0, true));
    assert.notDeepEqual(a, reihe(id, innen, 1));
  }
});

test('Keine Standfolge ohne Ruhe oder ohne passende Tischhöhe für die Arbeit', () => {
  const nurGesten = Object.fromEntries(plan.warten.map(k => [k, clips[k]]));
  assert.equal(neueFolge('dorf-wirt', true, nurGesten), null);
  const ohneTisch = Object.fromEntries(auswahl('dorf-schmied', false).map(n => [n, clips[n]]));
  const f = neueFolge('dorf-schmied', true, ohneTisch)!;
  for (let i = 0; i < 100; i++) assert(!f.schritt(1, false).clip.startsWith('62_'));
});

test('Zuwenden in 0,6 und 1,0 s, ruhiger Anfang, kein Erstarren im Gespräch', () => {
  for (const id of bewohner) {
    const f = neueFolge(id, true, clips)!;
    const a = f.schritt(.3, true);
    assert(Math.abs(a.kopf - .5) < 1e-8 && a.rumpf > 0 && a.rumpf < a.kopf);
    const b = f.schritt(.3, true);
    assert.equal(b.kopf, 1);
    assert(b.rumpf < 1);
    const c = f.schritt(.4, true);
    assert.equal(c.rumpf, 1);
    assert(Math.abs(c.zeit - plan.bewohner[id].tempo) < 1e-8);
    const d = f.schritt(1, false);
    assert.equal(d.kopf + d.rumpf, 0);
    assert(d.zeit > c.zeit);
  }
});
