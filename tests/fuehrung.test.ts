/** D868–D870: der Platz des Wolfs am Bach, die zwei Schritte der Magd und wer ein Stück mitgeht. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { Bewohner, Gespraech, Stueck } from '../src/data/schema.js';
import { Abendgang, baueGeleitgang, Standgang } from '../src/bewohner/fuehrung.js';
import { aufWeg, nebenher, wegseite } from '../src/bewohner/geleit.js';
import { erwartetSpieler, MULDE_ANFANG, muldenschritt, stehtBeimWolf, stueckstimme, stuecktiere, uebergabeziel, wolfUnterwegs, wolfWeichtVor, type Stueckstand } from '../src/spiel/stueck.js';
import { Spieluhr, TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { beginne } from '../src/bewohner/gespraech.js';
import { entpackeWelt } from '../src/world/osm.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { anmarsch } from '../src/spieler/begleiter.js';
import { weichtVor } from '../src/spiel/eimer.js';
import { STEG } from '../src/world/bachsteg.js';

type P = [number, number];
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const s = Stueck.parse(lies('content/stueck/der-eimer.json'));
const [magd, alte, bursche] = ['magd', 'alte', 'bursche'].map(n => Bewohner.parse(lies(`content/bewohner/dorf-${n}.json`)));
const region = lies('content/regions/oental.json');
const [sued, west, nord, ost] = region.bbox;
const m = ([la, lo]: readonly number[]): P => [((lo - west) / (ost - west) - .5) * (ost - west) * 111320 * Math.cos((sued + nord) / 2 * Math.PI / 180),
  ((nord - la) / (nord - sued) - .5) * (nord - sued) * 111320];
const d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const zurStrecke = (p: P, a: P, b: P) => {
  const q = d(a, b) ** 2 || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / q));
  return d(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
};
const wolf = m(s.wolf.bach.ort), amBach = m(magd.plaetze.bach.ort), platz = m(magd.plaetze[s.uebergabe.platz].ort), w = s.wolf.weicht;
const rein: Stueckstand = { besiegt: [], gereinigt: [s.wolf.id], fragmente: ['eimer-am-becken'] };

test('Der Wolf sitzt etwa sechs Meter vom Platz der Magd und auf keinem ihrer Wege', () => {
  assert(Math.abs(d(wolf, platz) - 6) < .5, `${d(wolf, platz)} m`);
  assert(d(wolf, platz) > w.unter, 'an ihrem Platz allein löst sie nichts aus');
  for (const weg of magd.wege) {
    const p = [magd.plaetze[weg.von].ort, ...weg.punkte, magd.plaetze[weg.nach].ort].map(m);
    // Der Weg beginnt an ihrem Platz; er führt nirgends näher heran als dieser und nie unter die Grenze.
    for (let i = 1; i < p.length; i++) assert(zurStrecke(wolf, p[i - 1], p[i]) > w.unter + .3, `${weg.von}–${weg.nach}`);
  }
  assert.equal(stuecktiere(s, rein, { verlassen: true, wolfDa: true })[0].ruht, true, 'er läuft dort nicht umher');
  assert.equal(stuecktiere(s, rein, { verlassen: true, wolfDa: false })[0].ruht, undefined);
});

test('Zwei Schritte auf den Spieler zu bringen sie unter die Grenze, wenn er auf der Seite des Wolfs steht', () => {
  const zuWolf = Math.atan2(wolf[1] - platz[1], wolf[0] - platz[0]), u = s.uebergabe;
  for (let grad = -180; grad <= 180; grad += 5) for (const fern of [1.9, 2.8, 4, 6.5]) {
    const r = zuWolf + grad * Math.PI / 180, spieler: P = [platz[0] + Math.cos(r) * fern, platz[1] + Math.sin(r) * fern];
    const ziel = uebergabeziel(s, platz, spieler, wolf);
    assert(d(ziel, platz) <= u.schritte * u.weite + 1e-9, 'nicht mehr als zwei Schritte');
    assert(d(ziel, spieler) < d(platz, spieler), 'sie kommt ihm näher');
    assert(d(ziel, spieler) > .89, 'und nicht durch ihn hindurch');
    const wer = wolfWeichtVor(s, weichtVor(s, rein, 1), wolf, new Map([['dorf-magd', { x: ziel[0], z: ziel[1] }]]));
    if (Math.abs(grad) <= 75) assert(wer, `${grad}° auf ${fern} m`);
    if (Math.abs(grad) >= 120) assert.equal(wer, null, `${grad}°: Sie geht vom Wolf weg`);
  }
});
test('Wer den Weg von der Mulde herunterkommt und sie anspricht, steht auf der richtigen Seite', () => {
  // Das Geleit läuft denselben Weg hinauf; heim kommt man ihn umgekehrt.
  const weg = s.geleit!.weg.map(m), von = weg[1];
  for (const fern of [1.6, 1.9, 2.8, 4, 6.5]) {
    const t = fern / d(von, platz), spieler: P = [platz[0] + (von[0] - platz[0]) * t, platz[1] + (von[1] - platz[1]) * t];
    assert(d(uebergabeziel(s, platz, spieler, wolf), wolf) < w.unter, `${fern} m`);
  }
  // So stand die Figur im durchgehenden Lauf (D873): mit zwei geraden Schritten blieben 5,04 m.
  assert(d(uebergabeziel(s, platz, [-63.2, 25.4], wolf), wolf) < w.unter - .15);
});

test('Die Alte tritt bis auf zwei Meter an ihn heran, der Bursche bleibt drüben am Ufer; vor ihnen und vor dem Spieler weicht er nicht', () => {
  for (const b of [alte, bursche]) {
    const p = b.plaetze['beim-wolf'], stand = { ort: m(p.ort), drehung: p.blick * Math.PI / 180, platz: 'beim-wolf', tritt: 1 }, g = new Standgang(() => stand);
    let nah = Infinity;
    const x: P[] = [];
    for (let t = 0; t < 60; t += 1) { const a = g.jetzt(t * 1000); x.push([a.x, a.z]); nah = Math.min(nah, d([a.x, a.z], wolf)); }
    if (b === alte) assert(Math.abs(nah - w.vertraut) < .15, `${b.id}: ${nah} m`); else assert(nah > 5 && nah < 7, `${b.id}: ${nah} m`);
    assert(new Set(x.map(String)).size === 2, 'tritt heran und wieder zurück');
    assert.equal(wolfWeichtVor(s, weichtVor(s, rein, 1), wolf, new Map([[b.id, { x: x[10][0], z: x[10][1] }]])), null);
  }
  // Wer auf Gesprächsnähe an die Magd herankommt, spricht sie an und nicht einen von den beiden.
  const r = Math.atan2(wolf[1] - platz[1], wolf[0] - platz[0]);
  for (let g = -90; g <= 90; g += 10) {
    const p: P = [platz[0] + Math.cos(r + g * Math.PI / 180) * 3.2, platz[1] + Math.sin(r + g * Math.PI / 180) * 3.2];
    for (const b of [alte, bursche]) assert(d(m(b.plaetze['beim-wolf'].ort), p) - 1 > 3.2, `${b.id} bei ${g}°`);
  }
});
test('Bis zur Übergabe bleibt die Magd an ihrem Platz, danach gilt wieder ihr Tag', () => {
  assert.equal(erwartetSpieler(s, rein, true), true);
  assert.equal(erwartetSpieler(s, rein, false), false);
  assert.equal(erwartetSpieler(s, { ...rein, gereinigt: [], besiegt: [s.wolf.id] }, true), false);
  assert.equal(erwartetSpieler(s, { ...rein, bewohner: { je: { 'dorf-magd': { merker: { 'wolf-rein': 1.7 } } } } }, true), false);
});
test('Beim Wolf stehen sie nur am Tag der Rückkehr, und nicht, wer schon vom Wasser getrunken hat', () => {
  const gesagt = { ...rein, bewohner: { je: { 'dorf-magd': { merker: { 'wolf-rein': 1.7 } } } } };
  assert.equal(stehtBeimWolf(s, rein, true, 'dorf-alte', ['dorf-magd'], 1.6), true);
  assert.equal(stehtBeimWolf(s, rein, false, 'dorf-alte', ['dorf-magd'], 1.6), false, 'noch in Sicht der Mulde');
  assert.equal(stehtBeimWolf(s, gesagt, true, 'dorf-alte', ['dorf-magd'], 1.9), true);
  assert.equal(stehtBeimWolf(s, gesagt, true, 'dorf-alte', ['dorf-magd'], 2.3), false);
  assert.equal(stehtBeimWolf(s, rein, true, 'dorf-alte', ['dorf-magd', 'dorf-alte'], 1.6), false);
  assert.equal(stehtBeimWolf(s, { ...rein, gereinigt: [], besiegt: [s.wolf.id] }, true, 'dorf-alte', [], 1.6), false);
  assert.equal(stehtBeimWolf(s, rein, true, 'dorf-magd', [], 1.6), false);
});

test('D871: Die Leute stellen sich um, sobald der Spieler die Mulde verlassen hat, der Wolf erst bei seiner Ankunft', () => {
  const geht = { folgt: true, geladen: false };
  let x = muldenschritt(s, rein, MULDE_ANFANG, 20, geht);
  assert.equal(x, MULDE_ANFANG, 'an der Mulde ändert sich nichts');
  x = muldenschritt(s, rein, x, s.wolf.folgtAb, geht);
  assert.deepEqual(x, { verlassen: true, wolfDa: false });
  assert.equal(erwartetSpieler(s, rein, x.verlassen), true);
  assert.equal(stehtBeimWolf(s, rein, x.verlassen, 'dorf-alte', ['dorf-magd'], 1.6), true);
  assert.deepEqual(stuecktiere(s, rein, x)[0].ort, s.wolf.mulde.ort, 'sein Platz wechselt erst, wenn er da ist');
  assert.equal(muldenschritt(s, rein, x, 5, geht), x, 'wer umkehrt, stellt niemanden zurück');
  assert.equal(muldenschritt(s, rein, x, 900, { ...geht, folgt: false }).wolfDa, true, 'folgt er nicht mehr, ist er da');
  const weit = d(m(s.wolf.mulde.ort), m(alte.plaetze['beim-wolf'].ort));
  assert(weit - s.wolf.folgtAb > 300, `außer Sicht: noch ${weit - s.wolf.folgtAb} m bis zum Bach`);
});
test('D871: Neu geladen unterwegs sitzt der Wolf schon am Bach, neu geladen an der Mulde geht er noch nach', () => {
  const laden = { folgt: true, geladen: true };
  assert.deepEqual(muldenschritt(s, rein, MULDE_ANFANG, 400, laden), { verlassen: true, wolfDa: true });
  assert.deepEqual(muldenschritt(s, rein, MULDE_ANFANG, 15, laden), MULDE_ANFANG);
  assert.deepEqual(muldenschritt(s, { ...rein, gereinigt: [] }, MULDE_ANFANG, 400, laden), MULDE_ANFANG, 'umgangen: niemand kommt');
  assert.deepEqual(muldenschritt(s, { ...rein, auftraege: { [s.auftrag.id]: 'abgeholt' } }, MULDE_ANFANG, 5, laden), { verlassen: true, wolfDa: true });
});
test('D872: Vor der Ankunft beginnt die Übergabe nicht, danach immer', () => {
  const g = Gespraech.parse(lies('content/gespraeche/magd.json'));
  let gedaechtnis = { ...NEUES_GEDAECHTNIS, gespraeche: 2 };
  const rede = (wolfDa: boolean) => {
    const x = beginne(g, { welt: { ...rein, regenten: [], geheilt: [], auftraege: { [s.auftrag.id]: 'angenommen' }, gereinigt: [s.wolf.id], begegnungen: [] },
      auftrag: () => 'erfuellt', gedaechtnis, tag: 1.6, jetztMs: 0, waffe: false, tut: 'schoepfen', wasser: { lage: 'voll', getrunken: [] },
      wolfUnterwegs: wolfUnterwegs(s, rein, wolfDa) });
    gedaechtnis = x.gedaechtnis;
    return x;
  };
  const erst = rede(false);
  assert.equal(erst.lauf!.knoten, 'rein-wartet');
  for (let i = 0; i < 5; i++) assert.equal(rede(false).lauf!.knoten, 'rein-wartet-still', 'wer weiter fragt, bekommt eine Geste');
  assert.deepEqual([gedaechtnis.merker['wolf-rein'], erst.wirkungen.length], [undefined, 0], 'kein Lohn, kein Merker');
  const dann = rede(true);
  assert.equal(dann.lauf!.knoten, 'nach-rein');
  assert(dann.gedaechtnis.merker['wolf-rein'] !== undefined);
  assert.equal(wolfUnterwegs(s, { ...rein, auftraege: { [s.auftrag.id]: 'abgeholt' } }, false), false);
});
test('D871: Vom Wolf am Bach reden die anderen erst nach der Übergabe', () => {
  for (const wer of ['dorf-alte', 'dorf-bursche', 'dorf-wirt']) {
    assert.equal(stueckstimme(s, rein, wer, 1.7), undefined);
    assert.ok(stueckstimme(s, { ...rein, bewohner: { je: { 'dorf-magd': { merker: { 'wolf-rein': 1.6 } } } } }, wer, 1.7));
    assert.ok(stueckstimme(s, { ...rein, auftraege: { [s.auftrag.id]: 'abgeholt' } }, wer, 1.7));
  }
});
test('D873: Das letzte Stück des Wolfs führt an allen vorbei, über trockenen Boden und nicht unter die Grenze der Magd', () => {
  const welt = entpackeWelt(lies('public/world/oental.json').welt), feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const leute = [alte, bursche].flatMap(b => { const { ort, blick } = b.plaetze['beim-wolf'], [x, z] = m(ort), w = blick * Math.PI / 180;
    return [[x, z], [x - Math.sin(w), z - Math.cos(w)]] as P[]; });
  const anweg = s.wolf.anweg.map(m);
  // Er löst sich 12 bis 40 m hinter dem Spieler von der Spur, irgendwo auf dem Weg von der Mulde.
  const heim = s.geleit!.weg.map(m), start: P[] = [];
  for (let i = 1; i < heim.length; i++) for (let t = 0; t <= 1; t += .1) {
    const p: P = [heim[i - 1][0] + (heim[i][0] - heim[i - 1][0]) * t, heim[i - 1][1] + (heim[i][1] - heim[i - 1][1]) * t], f = d(p, platz);
    if (f > 30 && f < 60 && p[1] > platz[1]) start.push(p);
  }
  assert(start.length > 5);
  for (const von of [anweg[0], ...start]) {
    const weg = [von, ...anmarsch({ x: von[0], z: von[1] }, { anweg, platz: wolf, leute: () => leute })];
    for (let i = 1; i < weg.length; i++) {
      for (const l of leute) assert(zurStrecke(l, weg[i - 1], weg[i]) > 1.5, `${l} auf ${weg[i - 1]} – ${weg[i]}`);
      assert(zurStrecke(platz, weg[i - 1], weg[i]) > w.unter, 'die Magd bleibt außerhalb der Grenze');
      for (let t = 0; t <= 1; t += .02) assert(feld.wasserTiefe(weg[i - 1][0] + (weg[i][0] - weg[i - 1][0]) * t, weg[i - 1][1] + (weg[i][1] - weg[i - 1][1]) * t) < .05, `nass zwischen ${weg[i - 1]} und ${weg[i]}`);
    }
  }
});
test('D1202: Der Bursche kommt trocken an seinen Platz bei der Übergabe, und der Bach liegt zwischen ihm und dem Wolf', () => {
  const welt = entpackeWelt(lies('public/world/oental.json').welt), feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const { ort, blick } = bursche.plaetze['beim-wolf'], da = m(ort), wk = blick * Math.PI / 180, vorn: P = [da[0] - Math.sin(wk), da[1] - Math.cos(wk)];
  const tief = (a: P, b: P) => { let t = 0; for (let i = 0; i <= 1; i += .005) t = Math.max(t, feld.wasserTiefe(a[0] + (b[0] - a[0]) * i, a[1] + (b[1] - a[1]) * i)); return t; };
  assert.equal(tief(m(bursche.plaetze.bach.ort), da), 0);
  assert.equal(tief(da, vorn), 0);
  assert(tief(vorn, wolf) > .1, 'der Bach liegt dazwischen');
  assert(d(da, vorn) + d(vorn, wolf) - d(da, wolf) < .05, 'er schaut zum Wolf');
});
/** Die Figur folgt der Führung wie in der Szene, der Spieler läuft den Weg ab. */
function gehe(geleit: NonNullable<typeof s.geleit>, start: P, tempo: number, sekunden: number, andere: P) {
  const weg = geleit.weg.map(m), gesagt: string[] = [], figur: P = [...start];
  let weit = 0, vorbei = 0, spieler = aufWeg(weg, 0).ort;
  const g = baueGeleitgang(geleit, weg, { spieler: () => spieler, figur: id => (id === geleit.wer ? figur : andere), imKampf: () => false,
    ruht: () => false, bereit: () => vorbei === 0, sagt: t => gesagt.push(t), vorbei: () => { vorbei++; } });
  const spur: { abstand: number; seite: number; s: number }[] = [], gang: P[] = [];
  for (let t = 0; t < sekunden; t += 1 / 30) {
    weit += tempo / 30; spieler = aufWeg(weg, weit).ort;
    const a = g(t * 1000);
    if (!a) continue;
    const fern = d([a.x, a.z], figur), schritt = Math.min(fern, a.tempo * (fern > .6 ? 1.3 : 1) / 30);
    if (fern > 1e-9) { figur[0] += (a.x - figur[0]) / fern * schritt; figur[1] += (a.z - figur[1]) / fern * schritt; }
    gang.push([...figur]);
    if (!vorbei) spur.push({ abstand: d(figur, spieler), seite: wegseite(weg, Math.min(weit, 1e9), figur), s: weit });
  }
  return { gesagt, spur, vorbei, weg, gang };
}
test('Der Bursche geht in der Szene bis zu den Spuren mit und danach nicht noch einmal', () => {
  const x = gehe(s.geleit!, m(bursche.plaetze.bach.ort), 4.2, 260, amBach);
  assert.deepEqual(x.gesagt, [s.geleit!.anfang, ...s.geleit!.saetze.map(y => y.sagt), s.geleit!.abschied]);
  assert.equal(x.vorbei, 1);
  assert(x.spur.every(p => p.abstand < 9), `${Math.max(...x.spur.map(p => p.abstand))}`);
});
test('D1494: Das Geleit bleibt auf Hin- und Rückweg auf den Bohlen, auch mit seitlichem Versatz', () => {
  const { gang } = gehe(s.geleit!, m(bursche.plaetze.bach.ort), 4.2, 260, amBach);
  const querungen: number[] = [];
  let davor = 0;
  for (const [x, z] of gang) {
    const laengs = (x - STEG.x) * STEG.dx + (z - STEG.z) * STEG.dz;
    const quer = Math.abs((x - STEG.x) * STEG.dz - (z - STEG.z) * STEG.dx);
    if (Math.abs(laengs) <= STEG.lang / 2 && quer < 3) {
      assert(quer < STEG.breit / 2, `dorf-bursche bei ${x}/${z} neben den Bohlen`);
      if (laengs * davor < 0) querungen.push(Math.sign(laengs));
    }
    davor = laengs;
  }
  assert.deepEqual(querungen, [1, -1]);
});
test('Die Magd geht wirklich neben ihm und wechselt auf die Seite, die der Bursche nicht sieht', () => {
  const g = magd.geleit!, b = m(bursche.plaetze.bach.ort), x = gehe(g, amBach, 4.2, 60, b);
  assert.deepEqual(x.gesagt, [...g.saetze.map(y => y.sagt), g.abschied]);
  const neben = x.spur.filter(p => p.s > g.neben!.beiMeter + 12 && p.s < 34);
  assert(neben.length > 20 && neben.every(p => p.abstand < 2), `${Math.max(...neben.map(p => p.abstand))}`);
  const zum = wegseite(x.weg, 5, b);
  assert.equal(x.spur.find(p => p.s > 5)!.seite, zum, 'erst auf der Seite des Burschen');
  assert(neben.every(p => p.seite === -zum), 'dann auf der anderen');
  assert(x.spur.filter(p => p.s > 4).every(p => p.abstand > .75), 'sie läuft nicht durch ihn hindurch');
});
test('Was das Gespräch ankündigt, erzählt es nicht selbst', () => {
  const k = Gespraech.parse(lies('content/gespraeche/magd.json')).knoten['morgen-tragen'];
  assert.doesNotMatch(JSON.stringify(k), /nebeneinander|andere Seite/);
  assert.deepEqual(k.folgen, [{ art: 'merke', merker: magd.geleit!.nachMerker }]);
  const [x, z] = nebenher([[0, 0], [100, 0]], 50, [50, 0], 1, 1.1);
  assert.deepEqual([x, +z.toFixed(2)], [50, 1.1]);
});

test('D878: Alte und Bursche gehen abends zu Fuß ins Haus, sind nachts nicht anzusprechen und morgens wieder da', () => {
  for (const b of [alte, bursche]) for (const platz of ['bach', 'beim-wolf']) {
    const abend = s.plaetze[b.id].abend!, uhr = new Spieluhr(1), ort = m(b.plaetze[platz].ort), tuer = m(b.plaetze[abend.platz].ort);
    const g = new Abendgang(b, abend, uhr, m, () => platz, new Standgang(() => ({ ort, drehung: 0, platz, tritt: 1 })));
    const um = (t: number) => { uhr.stelle(1 + t); return g.jetzt(0); };
    // Zum ersten Gespräch am Morgen steht der Bursche schon da, sonst fehlt er beim Aufbruch. Die Alte braucht etwas länger.
    for (const t of [b === bursche ? .26 : .31, .5, .8]) { assert.equal(um(t).tut, 'stehen', `${b.id} ${t}`); assert(d([um(t).x, um(t).z], ort) <= 1.01); assert.equal(g.heim(0), false); }
    for (const t of [.96, .999, 0, .18]) { const a = um(t); assert.equal(a.tut, 'drinnen'); assert.equal(a.zu, true); assert(d([a.x, a.z], tuer) < .1); assert.equal(g.heim(0), true); }
    // Dazwischen kein Sprung: nie weiter, als er in der Zeit gehen kann.
    let vor = um(.8);
    for (let t = .8; t < .96; t += 1 / TAG_SEKUNDEN) { const a = um(t); assert(d([a.x, a.z], [vor.x, vor.z]) < 2, `${b.id} ${platz} ${t}`); vor = a; }
    const w = m(s.wolf.bach.ort);
    for (let t = .8; t < .96; t += .0005) { const a = um(t); assert(d([a.x, a.z], w) > 1.4, `${b.id} läuft durch den Wolf`); }
  }
});

test('D1201: Wer am Unterstand über den Bach geht, tritt am Ende auf die Bohlen und nicht von der Seite', () => {
  for (const b of [magd, alte, bursche]) {
    let drauf = 0;
    for (const weg of b.wege) {
      const p = [b.plaetze[weg.von].ort, ...weg.punkte, b.plaetze[weg.nach].ort].map(m);
      for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += .005) {
        const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t - STEG.x, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t - STEG.z;
        const quer = Math.abs(x * STEG.dz - z * STEG.dx);
        if (Math.abs(x * STEG.dx + z * STEG.dz) > STEG.lang / 2 || quer > 3) continue;
        drauf++;
        assert(quer < STEG.breit / 2, `${b.id} ${weg.von}–${weg.nach}: ${quer.toFixed(2)} m neben der Mitte`);
      }
    }
    assert(drauf > 0, b.id);
  }
});
