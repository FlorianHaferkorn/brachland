/** D1585 · Jede reale Kombination und beide gesperrten Entwürfe. Der Axthieb
 * ist nur ein Stellvertreter, er enthält weder einen Zug noch eigene Clips. */
import assert from 'node:assert/strict';
import test from 'node:test';
import plan from '../content/waffenfamilien.json';
import { Waffenfamilienplan } from '../src/data/schema.js';
import { SPIELERIN, neuerKaempfer, puffere, ruesteAus, verarbeitePuffer, type Waffe, type WaffenArt } from '../src/kampf/echtzeit.js';
import { baukasten, FAMILIEN, fuehrung } from '../src/spiel/waffenbau.js';
import { DATEN, GEGNER, duell } from '../tools/kampfprobe.js';

type Probe = { name: string; art: WaffenArt; waffe: Waffe };
const k = baukasten(), proben: Probe[] = [];
const schlagbar = (p: Probe, ausdauer: number) => {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0);
  s.werkstatt = { [p.art]: p.waffe };
  ruesteAus(s, p.art);
  s.ausdauer.wert = ausdauer;
  puffere(s, 'leicht');
  return verarbeitePuffer(s);
};

for (const art of FAMILIEN) {
  const f = k.familien[art];
  for (const kopf of f.kopf.filter(t => !t.brauchtPose)) for (const schaft of f.schaft.filter(t => !t.brauchtPose)) {
    let vorige: Probe | undefined;
    for (const aktiv of k.werkstatt.stufen.keys()) {
      const bau = { kopf: kopf.id, schaft: schaft.id, aktiv, bezahlt: aktiv };
      const { waffe } = fuehrung(art, bau);
      const p = { name: [art, kopf.id, schaft.id, aktiv].join('/'), art, waffe };
      if (vorige) {
        const a = vorige.waffe.schlag, b = waffe.schlag;
        // Echte Eingabe bei gleicher Restkraft. Höhere Stufe hat mehr Wirkung,
        // niedrigere kann in einer Lage noch angreifen, wo die höhere warten muss.
        const rest = (a.kosten + b.kosten) / 2;
        assert(schlagbar(vorige, rest) && !schlagbar(p, rest), p.name);
        assert(b.schaden > a.schaden && b.haltungsschaden > a.haltungsschaden, p.name);
      }
      proben.push(p);
      vorige = p;
    }
  }
}
for (const f of Waffenfamilienplan.parse(plan).familien) if (f.probe) {
  const temp = structuredClone(k), { kopf, schaft } = f.probe;
  temp.familien.axt.kopf.push(kopf);
  temp.familien.axt.schaft.push(schaft);
  const { waffe } = fuehrung('axt', { kopf: kopf.id, schaft: schaft.id, bezahlt: 0, aktiv: 0 }, temp);
  proben.push({ name: f.id, art: 'axt', waffe });
}

test('Keine Form oder Stufe ist in allen Kampfwerten mindestens so gut wie eine andere', () => {
  assert.equal(proben.length, 102);
  for (const a of proben) for (const b of proben) {
    if (a === b) continue;
    const x = a.waffe.schlag, y = b.waffe.schlag;
    assert(x.vorlauf < y.vorlauf || x.erholung < y.erholung || x.kosten < y.kosten ||
      x.schaden > y.schaden || x.haltungsschaden > y.haltungsschaden || x.reichweite > y.reichweite ||
      x.halbwinkel > y.halbwinkel || x.nachdrehen > y.nachdrehen, b.name + ' verdrängt ' + a.name);
  }
});

test('Kampfprobe gegen Tier, Mensch und Verhärteten mit allen drei Profilen, gleicher Saat', () => {
  const ids = ['wolf', 'axtmann', 'keiler×2/1.3'];
  const gegner = ids.map(id => GEGNER.find(g => g.id === id)!);
  for (const p of proben) {
    let siege = 0;
    for (const g of gegner) for (const profil of DATEN.profile) {
      const e = duell(g, p.art, profil, DATEN.saat, undefined, undefined, false, p.waffe);
      assert.equal(e.welt.spielerin.werte.schlag, p.waffe.schlag);
      assert.notEqual(e.ausgang, 'Zeitgrenze', p.name + ' gegen ' + g.id);
      if (e.ausgang === 'Sieg') siege++;
    }
    assert(siege > 0, p.name);
  }
});

test('Jede Grundwaffe auf jeder Stufe und jeder Entwurf gewinnt einen direkten Vergleich der Duellergebnisse', () => {
  // 14 × 18 × 3. Nur Siege zählen, bei zwei Siegen entscheidet die kürzere Zeit.
  // Eine gemeinsame Saat ist eine Regressionsprobe, keine Schätzung von Siegquoten.
  const auswahl = proben.filter(p => {
    const f = k.familien[p.art].referenz;
    return !p.name.includes('/') || p.name.startsWith([p.art, f.kopf, f.schaft, ''].join('/'));
  });
  assert.equal(auswahl.length, 14);
  const vergleich = auswahl.map(p => ({
    name: p.name,
    zeiten: GEGNER.flatMap(g => DATEN.profile.map(profil => {
      const e = duell(g, p.art, profil, DATEN.saat, undefined, undefined, false, p.waffe);
      assert.notEqual(e.ausgang, 'Zeitgrenze', p.name + ' gegen ' + g.id);
      return e.ausgang === 'Sieg' ? e.zeit : Infinity;
    })),
  }));
  for (const a of vergleich) for (const b of vergleich) if (a !== b) {
    assert(a.zeiten.some((t, i) => t < b.zeiten[i]), b.name + ' verdrängt ' + a.name);
  }
});
