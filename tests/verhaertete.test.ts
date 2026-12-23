/** Verhärtete an festen Plätzen (D898): Lage, Kampf mit und ohne Reinkultur, Folgen im Spielstand. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import oekonomie from '../content/oekonomie.json';
import { REINIGEN, SCHRITT, neueMarke, simuliere, type Kampfwelt } from '../src/kampf/echtzeit.js';
import { GEGNER_WERTE, baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { drueckeReinigen } from '../src/kampf/markengriff.js';
import { folgenDerBegegnung, materialVonGetoeteten } from '../src/spiel/begegnungen.js';
import { laeuterung } from '../src/spiel/marke.js';
import { vermerkeBegegnung } from '../src/spiel/reviere.js';

import { werteZiel } from '../src/spiel/auftraege.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { istVerhaertet, verhaerte, verhaerteterZu, verhaerteteIn } from '../src/spiel/verhaertete.js';
import { ladeGehwelt, sucheWeg } from '../tools/mess/wegsuche.js';

const tal = verhaerteteIn('oental');
const rahmen = (id: string) => ({ begegnung: id, vorkommen: id, region: 'oental', zeit: 1 });

function kampf(id: string, reinkultur: boolean): Kampfwelt {
  const v = verhaerteterZu(id)!;
  const w = verhaerte(baueKampfwelt(0, 1.6, 0, [v.gegnerart], false, [0, 0]), v);
  w.marke = neueMarke();
  w.marke.reinkultur = reinkultur;
  return w;
}

test('Vier Plätze im Tal, frei, trocken, abseits anderer Tiere und zu Fuß erreichbar', async () => {
  assert.equal(tal.length, 4);
  const w = await ladeGehwelt('oental');
  const [sued, west, nord, ost] = JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt.bbox;
  const meter = ([lat, lon]: readonly number[]): [number, number] =>
    [((lon - west) / (ost - west) * 2 - 1) * w.halbB, (1 - (lat - sued) / (nord - sued) * 2) * w.halbT];
  const zuflucht = (id: string): [number, number] => {
    const o = JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')), [x, z] = meter(o.ort);
    return [x + o.aufwachen[0], z + o.aufwachen[1]];
  };
  const start = { jagdhuette: 'almhuette', quelltopf: 'unterstand-mitte', uferweg: 'stadel-hangweg' } as Record<string, string>;
  for (const v of tal) {
    const p = meter(v.ort);
    assert(w.schub(p) < 1e-4 && w.tiefe(p) < 0.3, v.id);
    assert(Math.min(...w.tiere.map(t => Math.hypot(t[0] - p[0], t[1] - p[1]))) > 40, `${v.id}: anderes Tier zu nah`);
    let frei = 0;
    for (let r = 1; r <= 12; r++) for (let k = 0; k < 24; k++) {
      const q = [p[0] + Math.cos(k * Math.PI / 12) * r, p[1] + Math.sin(k * Math.PI / 12) * r] as const;
      if (w.schub(q) < 1e-4 && w.tiefe(q) <= 1.1) frei++;
    }
    assert(frei / 288 > 0.9, `${v.id}: nur ${frei} von 288 Stellen im Kampfraum frei`);
    assert(sucheWeg(w, zuflucht(start[v.platz]), p, 4).length > 1, v.id);
  }
});

test('Er hält länger, trifft härter und trägt seinen Zustand; Ort und Blick bleiben', () => {
  for (const v of tal) {
    const vorher = baueKampfwelt(3, 4, 0.5, [v.gegnerart], false, [1, 2]).gegner[0], g = kampf(v.id, true).gegner[0];
    const art = GEGNER_WERTE[v.gegnerart];
    assert.equal(g.zustand, 'verhaertet');
    assert.equal(g.leben, art.lebenMax * v.leben);
    assert.equal(g.werte.schlag.schaden, art.schlag.schaden * v.schaden);
    const da = verhaerte(baueKampfwelt(3, 4, 0.5, [v.gegnerart], false, [1, 2]), v).gegner[0];
    assert.deepEqual([da.id, da.x, da.z, da.blick], [vorher.id, vorher.x, vorher.z, vorher.blick]);
    assert.deepEqual(Object.keys(da).sort(), Object.keys({ ...vorher, zustand: 0 }).sort());
  }
});

test('Ohne Reinkultur greift die Marke nicht, mit ihr kostet er drei Ladungen und eine Reinkultur', () => {
  const id = 'verhaertet:jagdhuette';
  const wund = (w: Kampfwelt) => {
    const g = w.gegner[0];
    g.leben = g.werte.lebenMax * REINIGEN.schwelle * 0.9;
    g.phase = 'betaeubt'; g.zeit = 0;
  };
  const ohne = kampf(id, false);
  wund(ohne);
  assert.equal(drueckeReinigen(ohne), 'verhaertet');

  // Gleicher Aufbau für beide: dauernd betäubt, die Marke setzt immer neu an. Der Betäubungsrest verlängert dabei jeden Griff.
  const reinige = (w: Kampfwelt) => {
    let griffe = 0;
    for (let t = 0; t < 60 && w.gegner[0].phase !== 'gefallen'; t += SCHRITT) {
      if (w.spielerin.phase === 'bereit') { wund(w); if (drueckeReinigen(w) === 'begonnen') griffe++; }
      simuliere(w, SCHRITT);
    }
    return griffe;
  };
  const normal = kampf(id, true), mit = kampf(id, true), voll = mit.marke!.ladung;
  normal.gegner[0].zustand = undefined;
  const griffe = reinige(mit);
  assert(griffe > reinige(normal), `${griffe} Griffe`);
  assert.equal(kampfbericht(mit, ['keiler']).gegner[0].ausgang, 'gereinigt');
  assert(Math.abs(voll - mit.marke!.ladung - REINIGEN.verhaertet.ladung) < 1e-9);

  const stand: Spielstand = { ...LEERER_STAND, beutel: { reinkultur: 2, quellwasser: 1 } };
  const f = folgenDerBegegnung(stand, kampfbericht(mit, ['keiler']), rahmen(id));
  assert.deepEqual([f.gereinigt, f.getoetet, f.stand.gereinigt], [1, 0, [id]]);
  assert.deepEqual(f.stand.beutel, { reinkultur: 1, quellwasser: 1 });
  assert.equal(stand.beutel.reinkultur, 2);
  assert.equal(laeuterung(f.stand), oekonomie.marke.laeuterung.verhaerteter);
  assert.deepEqual(materialVonGetoeteten(f.ereignisse), {});
  // Kein gewöhnliches Tier seiner Art: Aufträge zählen ihn nicht mit.
  assert.equal(werteZiel({ art: 'reinige', kreatur: 'wurzelkeiler', anzahl: 1 }, f.stand).ist, 0);
  const o = oeffne(JSON.parse(JSON.stringify(verpacke(f.ereignisse.reduce(vermerkeBegegnung, f.stand)))), ergaenzeStand);
  assert(o.art === 'ok');
  const { gereinigt, beutel, begegnungen } = o.huelle.spiel;
  assert.deepEqual([gereinigt, beutel.reinkultur, begegnungen.length], [[id], 1, 1]);
});

test('Getötet gibt er genau einen Härtling, und drei zahlen den zweiten Preis der dritten Stufe', () => {
  let stand: Spielstand = { ...LEERER_STAND, beutel: { reinkultur: 1 } };
  const beute: Record<string, number> = {};
  for (const v of tal) {
    const w = kampf(v.id, true);
    w.gegner[0].leben = 0; w.gegner[0].phase = 'gefallen';
    const f = folgenDerBegegnung(stand, kampfbericht(w, [v.gegnerart]), rahmen(v.id));
    assert.equal(f.getoetet, 1);
    for (const [g, n] of Object.entries(materialVonGetoeteten(f.ereignisse))) beute[g] = (beute[g] ?? 0) + n;
    stand = f.stand;
  }
  assert.deepEqual(beute, { haertling: 4 });
  assert.equal(stand.beutel.reinkultur, 1);
  assert(beute.haertling >= oekonomie.schmiede[2].preis.haertling!);
});

test('Gewöhnliche Tiere kosten keine Reinkultur', () => {
  assert.equal(istVerhaertet('wurzelkeiler:3:4'), false);
  const w = kampf('verhaertet:jagdhuette', true), b = kampfbericht(w, ['keiler']);
  b.gegner[0].ausgang = 'gereinigt';
  const f = folgenDerBegegnung({ ...LEERER_STAND, beutel: { reinkultur: 1 } }, b, rahmen('wurzelkeiler:3:4'));
  assert.equal(f.stand.beutel.reinkultur, 1);
});
