/** D1808: feste Raumbilder unter der Hütte am Wehr. Maße, Lage und freie Sicht auf die leuchtenden Punkte. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { baueHuettenraum, baueKammer, baueVorraum, BLICKE, FAHRT, imBild, KAMMER, SCHWELLEN, STANDORTE, STIEGE, TAFEL, type Raumteil } from '../src/world/wehrkammer.js';

const W = JSON.parse(readFileSync('content/staubecken.json', 'utf8')).flut.wehr, H = W.ziel.huette;
const nah = (a: number, b: number, t = .011) => assert.ok(Math.abs(a - b) <= t, `${a} statt ${b}`);
const huelle = (teile: Raumteil[]) => { const k = new THREE.Box3(); for (const t of teile) { t.form.computeBoundingBox(); k.union(t.form.boundingBox!); } return k; };

test('Kammer 3,6 × 3,2 × 2,10 m, zwölf Steigungen von 46,70 auf 44,40, 59 Grad', () => {
  nah(2 * KAMMER.halb, 3.6); nah(KAMMER.tief, 3.2); nah(KAMMER.hoch, 2.1);
  assert.equal(STIEGE.stufen, 12); nah(STIEGE.stufen * STIEGE.hoehe, 2.3); nah(Math.atan(STIEGE.hoehe / STIEGE.auftritt) * 180 / Math.PI, 59, .5);
  assert.ok((STIEGE.stufen - 1) * STIEGE.auftritt + .17 <= STIEGE.lang, 'der Lauf passt in die Öffnung');
});

test('Die Öffnung liegt da, wo der Grundriss der Hütte sie frei hält', () => {
  nah(.2 - (STIEGE.x0 + STIEGE.lang), H.abgang.ab); nah(844.1 - (STIEGE.z0 + STIEGE.breit), H.abgang.nord); nah(STIEGE.lang, H.abgang.lang); nah(STIEGE.breit, H.abgang.breit); nah(STIEGE.gelaender, .9);
});

test('Alle drei Räume stehen, die Kammer bleibt in ihren Wänden', () => {
  const sued = Math.min(...W.felder) - W.weite / 2 - W.pfeiler - H.wand;
  for (const teile of [baueKammer(), baueVorraum(), baueHuettenraum({ ...H, sued })]) { assert.ok(teile.length > 6); for (const t of teile) { const p = t.form.attributes.position!; assert.ok(p.count > 0 && Number.isFinite(t.form.boundingBox!.min.x + t.form.boundingBox!.max.y), t.stoff); assert.equal(t.form.attributes.color!.count, p.count); } }
  const k = huelle(baueKammer().filter(t => ['tafel', 'schirm', 'riss', 'gewebe', 'kunst', 'chrom', 'diode', 'platte'].includes(t.stoff)));
  assert.ok(k.min.x >= -KAMMER.halb - .001 && k.max.x <= KAMMER.halb + .02 && k.min.y >= -.03 && k.max.y <= KAMMER.hoch && k.min.z >= -KAMMER.tief - .001, JSON.stringify(k));
});

test('Die leuchtenden Punkte liegen frei: nicht hinter den Knöpfen und nicht hinter den Bildschirmen', () => {
  const punkt = ([u, v]: readonly [number, number]) => [TAFEL.x + (u - .5) * TAFEL.breit, TAFEL.y + (.5 - v) * TAFEL.hoch, TAFEL.z] as const;
  const schirme = baueKammer().filter(t => t.stoff === 'schirm' || t.stoff === 'riss').map(t => t.form.boundingBox!);
  for (const seite of [16 / 10, 1672 / 941, 21 / 9]) for (const ort of [STANDORTE.moor, STANDORTE.hauptwerk]) {
    const [x, y] = imBild(punkt(ort), 'kammer', seite); assert.ok(x > .05 && x < .95 && y > .05 && y < .8, `${x} ${y}`);
    for (const s of schirme) { const [l, o] = imBild([s.min.x, s.max.y, s.max.z], 'kammer', seite), [r, u] = imBild([s.max.x, s.min.y, s.max.z], 'kammer', seite); assert.ok(!(x > l && x < r && y > o && y < u), `Punkt ${ort} hinter dem Schirm`); }
  }
  assert.ok(BLICKE.kammer.auge[2] < KAMMER.wand, 'der Blick steht in der offenen Tür');
});

test('Übergänge: hin und zurück vorhanden, höchstens eine Sekunde, die Kamera bleibt im Raum und fährt in Gehrichtung', () => {
  assert.ok(FAHRT.aus + FAHRT.ein <= 1);
  for (const [a, b] of [['huette', 'vorraum'], ['vorraum', 'kammer']] as const) assert.ok(SCHWELLEN[a][b] && SCHWELLEN[b][a], `${a} und ${b}`);
  assert.ok(SCHWELLEN.huette.draussen);
  for (const [raum, tore] of Object.entries(SCHWELLEN)) for (const [tor, p] of Object.entries(tore)) {
    const b = BLICKE[raum as keyof typeof BLICKE], weg = Math.hypot(...p.auge.map((v, i) => v - b.auge[i]!)); assert.ok(weg > .2 && weg < 2.2, `${raum} → ${tor}: ${weg.toFixed(2)} m`);
    assert.ok(p.auge[1] > 1.1 && p.auge[1] < 1.8 && Math.abs(p.auge[0]) < 1.8, `${raum} → ${tor}`);
    // Hinunter und durch die Stahltür geht der Blick nach vorn, nicht rückwärts.
    if ((raum === 'huette' && tor === 'vorraum') || (raum === 'vorraum' && tor === 'kammer')) assert.ok(p.auge.reduce((s, v, i) => s + (v - b.auge[i]!) * (p.ziel[i]! - p.auge[i]!), 0) > 0, `${raum} → ${tor} rückwärts`);
  }
});
