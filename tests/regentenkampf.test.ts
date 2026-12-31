/** D905: Regenten im Echtzeitkampf — Regeln und Fairness. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Move } from '../src/data/schema.js';
import { REGENTENHINWEIS, regentenzeile } from '../src/ui/balkenlauf.js';
import { test } from 'node:test';
import { SCHRITT, blickAuf, imBogen, loeseTreffer, setzeBlockAn, vorwaerts } from '../src/kampf/echtzeit.js';
import { amKoerper, baueRegentenkampf, grosseFassung, moeglich, regentenbild, simuliereRegent, type Kampffassung } from '../src/spiel/regentenkampf.js';
import { REGENTEN, ladeRegent, regentenkampf } from '../tools/regentsim.js';
import { PROFILE } from '../tools/kampfbot.js';

const steht = (id: string, x: number, z: number, saat = 1) => {
  const { regent, daten } = ladeRegent(id);
  const k = baueRegentenkampf(daten, regent, { x: 0, z: 0, achse: 0 }, { x, z, blick: blickAuf(x, z, 0, 0) }, saat);
  return { ...k, daten, regent, g: k.welt.gegner[0], s: k.welt.spielerin };
};

test('Phasen: kein Hieb überspringt eine, auch kein tödlicher; jede wechselt Element und öffnet ihn', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, regent, g, s } = steht(id, 3, 0);
    const wechsel: number[] = [];
    for (let i = 0; i < 40 && g.phase !== 'gefallen'; i++) {
      s.leben = 100; s.phase = 'aktiv'; s.zeit = 0; s.erreicht = new Set(); s.blick = blickAuf(s.x, s.z, 0, 0);
      s.schlag = { ...s.schlag, schaden: 5000, reichweite: 6, aktiv: 0.2 };
      welt.stopp = 0;
      const vorher = lauf.phase, { ereignisse, treffer } = simuliereRegent(welt, lauf, SCHRITT);
      for (const e of ereignisse) if (e.art === 'phase') {
        wechsel.push(e.phase);
        assert.equal(lauf.phase, vorher + 1);
        assert.equal(g.phase, 'betaeubt'); assert.equal(g.betaeubtFuer, daten.umschalten);
        assert.equal(g.leben, regent.phasen[e.phase].abKpAnteil * daten.leben);
        assert.deepEqual(g.werte.elemente, regent.phasen[e.phase].elemente);
        assert(treffer.every(t => !t.toedlich));
      }
    }
    assert.deepEqual(wechsel, regent.phasen.slice(1).map((_, i) => i + 1), id);
    assert.equal(g.phase, 'gefallen', id);
  }
});

test('Der Flussvater wendet nicht und weicht nicht vom Fleck, die anderen bleiben an der Leine', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, g, s } = steht(id, 4, -9);
    for (let t = 0; t < 40; t += SCHRITT) {
      s.leben = 100; s.haltung = 100;
      const w = t * 0.5; s.x = Math.sin(w) * 9; s.z = -Math.cos(w) * 9 - 6;
      simuliereRegent(welt, lauf, SCHRITT);
      if (daten.fest) assert.deepEqual([g.x, g.z, lauf.achse], [0, 0, 0]);
      else assert(Math.hypot(g.x, g.z) <= daten.leine! + 1e-9);
      assert.equal(g.blick, lauf.achse);
    }
    if (!daten.fest) assert(Math.hypot(g.x, g.z) > 1, `${id} ist nicht gegangen`);
  }
});

test('Niemand steht im Körper, und niemand schiebt ihn', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, g, s } = steht(id, 0.2, 0.3);
    lauf.pause = 99;
    for (let t = 0; t < 1.5; t += SCHRITT) simuliereRegent(welt, lauf, SCHRITT);
    assert(amKoerper(lauf, g, s.x, s.z).rand >= s.werte.radius - 0.01, id);
    if (daten.fest) assert.deepEqual([g.x, g.z], [0, 0]);
  }
});

test('Wahl der Schläge: nach Winkel, Abstand, Phase und Wasser; neben dem Fisch keine Stauwelle', () => {
  const { lauf, g, s } = steht('flussvater', 1.6, 0);
  const namen = (nass: boolean) => moeglich(lauf, g, s, { imWasser: () => nass }).map(x => x.daten.move);
  assert.deepEqual(namen(true), ['wehrschlag']);
  lauf.phase = 2;
  assert.deepEqual(namen(false), ['wehrschlag', 'schlickgriff']);
  assert.deepEqual(namen(true), ['wehrschlag', 'schlickgriff', 'klaerstrom']);
  lauf.phase = 0; s.x = 0; s.z = -8;
  assert.deepEqual(namen(true), ['stauwelle']);
  s.z = 8;
  assert.deepEqual(namen(true), []);
});

test('D905: Die Namenszeile nennt jeden Hieb nur während seines eigenen Vorlaufs, auch beim großen Wels', () => {
  assert.equal(REGENTENHINWEIS, false);
  for (const id of REGENTEN) {
    const { daten, regent } = ladeRegent(id);
    const namen = new Map(daten.schlaege.map(({ move }) => [move, Move.parse(JSON.parse(readFileSync(`content/moves/${move}.json`, 'utf8'))).name]));
    for (const d of daten.gross ? [daten, grosseFassung(daten)] : [daten]) {
      for (const [phase, p] of regent.phasen.entries()) {
        const offen = new Set(d.schlaege.filter(h => h.phasen[0] <= phase + 1 && phase + 1 <= h.phasen[1]).map(h => h.move));
        // Frontal in Reichweite, beim kleinen Wels zusätzlich seitlich am Leib. Die Kampfregel wählt selbst.
        for (const [x, z] of d.fest ? [[0, -8], [d.koerper.radius + 1, 0]] : [[0, -3.5]]) {
          for (let saat = 1; saat <= 32 && offen.size; saat++) {
            const { lauf, welt } = baueRegentenkampf(d, regent, { x: 0, z: 0, achse: 0 }, { x, z, blick: 0 }, saat, m => namen.get(m)!);
            const g = welt.gegner[0], zeile = () => regentenzeile(regent, lauf, g);
            const weiter = () => simuliereRegent(welt, lauf, SCHRITT, { imWasser: () => true });
            lauf.phase = phase; lauf.pause = 0;
            g.leben = p.abKpAnteil * d.leben;
            g.werte = { ...g.werte, elemente: p.elemente };
            assert.equal(zeile(), regent.name);
            const e = weiter().ereignisse[0];
            if (e?.art !== 'ansage' || !offen.delete(e.move)) continue;
            const h = d.schlaege.find(a => a.move === e.move)!;
            assert.equal(e.dauer, h.vorlauf);
            const hiebe = [h, ...(h.kette ?? [])];
            let gezaehlt = 0;
            for (let i = 0; i < 10 / SCHRITT && g.phase !== 'bereit'; i++) {
              if (g.phase === 'vorlauf') {
                const nr = g.schwung - 1, soll = hiebe[nr];
                assert.equal(zeile(), `${namen.get(h.move)}${nr ? ' (' + (nr + 1) + ')' : ''} · Phase ${phase + 1} · ${regent.name} ${p.verhalten}`);
                assert.equal(g.schlag.vorlauf, soll.vorlauf);
                assert.equal(g.schlag.reichweite, soll.reichweite);
                assert.equal(g.schlag.halbwinkel, soll.halbwinkelGrad * (Math.PI / 180));
                assert(g.zeit < soll.vorlauf);
                if (nr === gezaehlt) { assert(g.zeit <= SCHRITT); gezaehlt++; }
                if (g.zeit + SCHRITT < soll.vorlauf) {
                  weiter();
                  assert.equal(g.phase, 'vorlauf');
                  continue;
                }
              } else assert.equal(zeile(), regent.name);
              weiter();
            }
            assert.equal(gezaehlt, hiebe.length);
            assert.equal(g.phase, 'bereit');
            assert.equal(zeile(), regent.name);
          }
        }
        assert.deepEqual([...offen], [], `${id} Phase ${phase + 1}`);
      }
    }
  }
});

test('Eine unterbrochene Ansage verschwindet beim Phasenwechsel sofort', () => {
  for (const id of REGENTEN) {
    const { lauf, welt, g, regent, daten } = steht(id, 0, id === 'flussvater' ? -8 : -3.5);
    lauf.pause = 0;
    simuliereRegent(welt, lauf, SCHRITT);
    assert.notEqual(regentenzeile(regent, lauf, g), regent.name);
    g.leben = lauf.schwellen[0] * daten.leben;
    simuliereRegent(welt, lauf, SCHRITT);
    assert.equal(lauf.phase, 1);
    assert.equal(regentenzeile(regent, lauf, g), regent.name);
  }
});

// Gleiche Ausgangslage wie bei der Ansageprobe. Das Los bestimmt den Schlag, auch im Gegenlauf.
function angriff(d: Kampffassung, regent: ReturnType<typeof ladeRegent>['regent'], phase: number, move: string, probe = true) {
  const fern = move === 'stauwelle' || move === 'klaerstrom';
  const x = d.fest && !fern ? d.koerper.radius + 1 : 0, z = d.fest ? fern ? -8 : 0 : -3.5;
  for (let saat = 1; saat <= 32; saat++) {
    const { welt, lauf } = baueRegentenkampf(d, regent, { x: 0, z: 0, achse: 0 }, { x, z, blick: blickAuf(x, z, 0, 0) }, saat);
    const g = welt.gegner[0], p = regent.phasen[phase];
    lauf.phase = phase; lauf.pause = 0;
    g.leben = p.abKpAnteil * d.leben;
    g.werte = { ...g.werte, elemente: p.elemente };
    if (probe) lauf.bildtakt = { schritte: 0 };
    const weiter = (dt = SCHRITT) => simuliereRegent(welt, lauf, dt, { imWasser: () => true });
    const e = weiter().ereignisse[0];
    if (e?.art === 'ansage' && e.move === move) return { welt, lauf, g, weiter, bild: () => regentenbild(lauf, g) };
  }
  throw new Error(`${move} in Phase ${phase + 1} nicht gewählt`);
}

test('Regententakt: alle Schlag-Phasen-Paare vom Ausholen über den echten Treffer und Stopp bis zur Erholung', () => {
  const gesehen = new Set<string>();
  for (const id of REGENTEN) {
    const { daten, regent } = ladeRegent(id);
    const fassungen: Kampffassung[] = daten.gross ? [daten, grosseFassung(daten)] : [daten];
    for (const d of fassungen) for (const h of d.schlaege) for (let nr = h.phasen[0]; nr <= h.phasen[1]; nr++) {
      const k = angriff(d, regent, nr - 1, h.move), alt = angriff(d, regent, nr - 1, h.move, false);
      assert.equal(alt.bild().dt, undefined);
      assert.equal(alt.bild().hub, undefined);
      const hiebe = [h, ...(h.kette ?? [])], zeiten: string[] = [];
      let getroffen = 0, stopps = 0, rest = Infinity, vorher = '', alterHub = 0;
      for (let i = 0; i < 10 / SCHRITT; i++) {
        const b = k.bild(), s = hiebe[k.g.schwung - 1];
        if (b.phase === 'bereit') break;
        if (b.phase !== vorher) { zeiten.push(b.phase); vorher = b.phase; rest = Infinity; }
        assert.equal(b.move, h.move);
        assert.equal(k.g.schlag.reichweite, s.reichweite);
        assert.equal(b.zeit, k.g.zeit / (d.takt ?? 1));
        if (d.fest) {
          assert.equal(b.hub, undefined);
          assert.equal(b.achse, 0);
          assert(b.ansageziel === k.lauf.ziel); // +0 und −0 sind dieselbe Richtung.
        } else {
          // Nachrechnung des bisherigen Zugs in Regentenort bei einem Bild je Kampfschritt.
          alterHub += (.35 * b.anteil - alterHub) * 8 * SCHRITT;
          if (b.phase === 'vorlauf') assert.equal(b.hub, .35 * (b.zeit / s.vorlauf));
          if (b.phase === 'aktiv') assert.equal(b.hub, .35);
          if (b.phase === 'erholung') {
            assert(b.hub! >= 0 && b.hub! <= rest);
            rest = b.hub!;
            if (b.zeit + SCHRITT >= s.erholung) assert(rest < .001, h.move);
          }
        }
        const steht = (k.welt.stopp ?? 0) > 1e-9;
        const schritt = k.weiter();
        assert.deepEqual(schritt, alt.weiter());
        const neu = k.bild();
        if (steht) { assert.deepEqual(neu, { ...b, dt: 0 }); stopps++; }
        else assert.equal(neu.dt, SCHRITT);
        if (schritt.treffer.length) {
          assert.equal(b.phase, 'vorlauf');
          assert.equal(neu.phase, 'aktiv');
          assert(neu.zeit * (d.takt ?? 1) < SCHRITT);
          assert.equal(schritt.treffer[0].schaden, s.schaden);
          // Wie simuliereRegent unmittelbar zur Trefferprüfung: Zielrichtung statt Körperachse.
          const [fx, fz] = vorwaerts(neu.ziel), figur = k.welt.spielerin;
          for (const rand of [-.05, .05]) {
            const ab = s.reichweite + figur.werte.radius + rand;
            assert.equal(imBogen({ ...k.g, blick: neu.ziel }, { ...figur, x: neu.x + fx * ab, z: neu.z + fz * ab }), rand < 0);
          }
          if (!d.fest) {
            const vorherAmTreffer = alterHub + (.35 - alterHub) * 8 * SCHRITT;
            assert(vorherAmTreffer < neu.hub!);
            if (h.move === 'giftbiss') assert.equal(vorherAmTreffer.toFixed(6), '0.291844');
            if (h.move === 'kesselschlag' && getroffen) assert.equal(vorherAmTreffer.toFixed(6), '0.283400');
          }
          getroffen++;
        }
      }
      assert.deepEqual(zeiten, hiebe.flatMap(() => ['vorlauf', 'aktiv', 'erholung']));
      assert.equal(getroffen, hiebe.length);
      assert(stopps > 0);
      assert.equal(k.bild().phase, 'bereit');
      assert.equal(k.bild().move, '');
      assert.deepEqual(k.welt, alt.welt);
      if (h.move === 'giftbiss') assert(Math.abs(k.g.z + h.schritt!) < 1e-9);
      gesehen.add(h.move);
    }
  }
  assert.equal(gesehen.size, 12);
});

test('Regententakt: Giftbiss dreht nur das Ziel nach, kann verfehlen und endet dennoch in Erholung', () => {
  const { daten, regent } = ladeRegent('brutmutter');
  const k = angriff(daten, regent, 0, 'giftbiss');
  k.welt.spielerin.x = -3.5; k.welt.spielerin.z = 0;
  const anfang = k.bild();
  k.weiter(4 * SCHRITT);
  assert.equal(k.bild().achse, anfang.achse);
  assert.equal(k.bild().ziel, 4 * SCHRITT * k.g.schlag.nachdrehen);
  for (let i = 0; i < 2 / SCHRITT && k.g.phase !== 'erholung'; i++) {
    assert.equal(k.weiter().treffer.length, 0);
    assert.equal(k.bild().achse, anfang.achse);
    assert.equal(k.bild().z, k.g.z);
  }
  assert.equal(k.bild().phase, 'erholung');
  assert(k.bild().hub! > 0);
});

test('Regententakt: Parade bricht die Kette ab, Phasenwechsel beendet auch den zweiten Vorlauf', () => {
  const { daten, regent } = ladeRegent('werksleib');
  const k = angriff(daten, regent, 0, 'kesselschlag');
  k.weiter(k.g.schlag.vorlauf - 2 * SCHRITT);
  assert(setzeBlockAn(k.welt.spielerin));
  assert(k.weiter(3 * SCHRITT).treffer[0]?.pariert);
  assert.equal(k.bild().phase, 'betaeubt');
  assert.equal(k.bild().move, '');
  assert.equal(k.bild().hub, undefined);
  assert.deepEqual(k.g.folge, []);
  const folge = angriff(daten, regent, 0, 'kesselschlag');
  for (let i = 0; i < 2 / SCHRITT && folge.g.schwung < 2; i++) folge.weiter();
  assert.equal(folge.g.schwung, 2);
  assert.equal(folge.bild().phase, 'vorlauf');
  folge.g.leben = folge.lauf.schwellen[0] * daten.leben;
  folge.weiter();
  assert.equal(folge.bild().dauer, daten.umschalten);
  assert.equal(folge.bild().move, '');
  assert.equal(folge.bild().hub, undefined);
});

test('Der Klärstrom trifft nur im Wasser, und wer während der Ansage hinausgeht, steht sicher', () => {
  for (const nass of [true, false]) {
    const { welt, lauf, g, s } = steht('flussvater', 1.6, 0);
    lauf.phase = 2; lauf.schlaege = lauf.schlaege.filter(x => x.daten.move === 'klaerstrom'); lauf.pause = 0;
    let imWasser = true, schaden = 0;
    for (let t = 0; t < 2.5; t += SCHRITT) {
      if (g.phase === 'vorlauf' && g.zeit > 0.5) imWasser = nass;
      for (const e of simuliereRegent(welt, lauf, SCHRITT, { imWasser: () => imWasser }).treffer) schaden += e.schaden;
    }
    assert.equal(schaden > 0, nass);
    assert(s.leben > 0);
  }
});

test('Er schlägt zur Seite, ohne sich zu drehen, und trifft nur, wohin er zielt', () => {
  const { welt, lauf, g, s } = steht('flussvater', 2, 0);
  lauf.pause = 0;
  let gezielt = false;
  for (let t = 0; t < 1.2; t += SCHRITT) {
    for (const e of simuliereRegent(welt, lauf, SCHRITT).treffer) if (e.auf === s.id && e.schaden > 0) gezielt = true;
    assert.equal(g.blick, 0);
  }
  assert(gezielt);
  // Derselbe Schlag, während die Figur auf die andere Seite gerollt ist: vorbei.
  const [fx, fz] = vorwaerts(lauf.ziel);
  g.phase = 'aktiv'; g.erreicht = new Set(); g.blick = lauf.ziel; s.phase = 'bereit'; s.x = -fx * 2; s.z = -fz * 2;
  assert.equal(loeseTreffer(g, [s]).length, 0);
});

test('Gleiche Saat, gleicher Kampf, egal in welchen Stücken gerechnet', () => {
  const lauf = (dt: number) => {
    const k = steht('brutmutter', 2.5, -4, 7); let n = 0;
    for (let i = 0; i < Math.round(12 / dt); i++) { k.s.leben = 100; n += simuliereRegent(k.welt, k.lauf, dt).ereignisse.length; }
    return [n, k.lauf.zuletzt, k.lauf.wuerfel];
  };
  assert.deepEqual(lauf(SCHRITT), lauf(SCHRITT * 4));
});

test('D1107: Der erste Regent sagt jeden Schlag mindestens eine Sekunde vorher an, den häufigsten am kürzesten', () => {
  const v = ladeRegent('flussvater').daten.schlaege.map(s => [s.move, s.vorlauf] as const).sort((a, b) => a[1] - b[1]);
  assert.equal(v[0][0], 'wehrschlag');
  assert(v[0][1] >= 1, `${v[0][1]} s`);
});

test('Fairness: wer aufpasst, gewinnt mit der Flasche; wer müde ist, hat eine Chance; keiner bleibt stehen', () => {
  const n = 30, quote = (id: string, waffe: 'klinge' | 'speer', p: number, schluecke: number) => {
    const g = ladeRegent(id), e = Array.from({ length: n }, (_, i) => regentenkampf(id, waffe, PROFILE[p], i + 1, schluecke, g));
    assert(e.every(x => x.sieg || x.rest <= 0), `${id}: Patt`);
    return e.filter(x => x.sieg).length / n;
  };
  const muede: number[] = [];
  for (const id of REGENTEN) {
    assert(quote(id, 'klinge', 0, 3) >= 0.75, `${id} aufmerksam`);
    muede.push(quote(id, 'klinge', 1, 3));
    assert(muede.at(-1)! >= 0.25, `${id} müde`);
    assert(quote(id, 'klinge', 1, 0) < 0.6, `${id} ist ohne Flasche zu leicht`);
  }
  assert(muede[2] < muede[0], 'Der letzte Regent ist nicht schwerer als der erste');
});
