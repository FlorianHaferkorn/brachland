/** D1815: Tiere biegen sich in die Kurve, ihre Füße stehen still und liegen auf dem eigenen Boden. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { baueGelenktier, type Gelenkart } from '../src/world/gelenktier.js';
import { KEILER_FEIN, KEILERLAEUFE } from '../src/world/keiler-bewegung.js';
import { MOLCH_FEIN } from '../src/world/molch-bewegung.js';
import { WOLF_K7_FEIN } from '../src/world/wolf-bewegung.js';
import { baueBiegung, type Biegewerte } from '../src/world/tierbogen.js';
import { lade } from './tierlader.js';

const WERTE = JSON.parse(readFileSync('content/tierbiegung.json', 'utf8')).arten as Record<string, Biegewerte>, dt = 1 / 60, GRAD = 180 / Math.PI;

test('Im Bogen zeigt zuerst der Kopf, dann die Brust in die Kurve; Becken und Schwanz kommen nach', () => {
  for (const [name, w] of Object.entries(WERTE)) {
    const b = baueBiegung(w), v = .5, rate = .5, ab: Record<string, number> = {}; let kurs = 0; b.schritt(0, 0, dt);
    for (let i = 0; i < 60; i++) b.schritt(0, v * dt, dt);
    let a = b.schritt(0, v * dt, dt); assert(Math.abs(a.becken) + Math.abs(a.brust) + Math.abs(a.hals) + Math.abs(a.schwanz) < 1e-9, name + ': geradeaus gerade');
    const halbzeit: Record<string, number> = {}, lauf: (typeof a)[] = [];
    for (let i = 0; i < 300; i++) { kurs += rate * dt; a = b.schritt(kurs, v * dt, dt); lauf.push({ ...a }); }
    for (const k of ['hals', 'brust', 'becken', 'schwanz'] as const) { ab[k] = lauf.at(-1)![k]; halbzeit[k] = lauf.findIndex(l => Math.abs(l[k]) > Math.abs(ab[k]) / 2); }
    assert(ab.hals > 0 && ab.brust > 0 && ab.becken < 0 && ab.schwanz < 0, name + ': Vorn hinein, hinten zurück');
    assert(halbzeit.brust < halbzeit.becken && halbzeit.becken < halbzeit.schwanz, `${name}: Reihenfolge ${JSON.stringify(halbzeit)}`);
    // Dauerhafter Bogen: Brust gegen Becken = Rumpflänge / Halbmesser; die weiche Grenze nimmt höchstens ein Fünftel davon weg.
    const soll = w.lang * rate / v, ist = ab.brust - ab.becken; assert(ist <= soll * 1.02 && ist > soll * .75, `${name}: ${(ist * GRAD).toFixed(0)} statt ${(soll * GRAD).toFixed(0)} Grad`);
    for (let i = 0; i < 300; i++) a = b.schritt(kurs, 0, dt); assert(Math.abs(a.becken) + Math.abs(a.brust) + Math.abs(a.hals) + Math.abs(a.schwanz) < .03, name + ': im Stand wieder gerade');
  }
});

const eben = () => 0, hang = (x: number, z: number) => x * .25 + .07 * Math.max(0, Math.sin(x * 5.1) * Math.sin(z * 4.3)), p = new Vector3();
async function laufe(art: Gelenkart, skala: number, v: number, dreh: number, boden: (x: number, z: number) => number, an: boolean, maske?: boolean[][]) {
  const roh = await lade(art.datei.split('/').pop()!.slice(0, -4)), fehlt = ['Attack', 'Idle_HitReact_Left', 'Idle_HitReact_Right', 'Death'].filter(c => !roh.animations.some(a => a.name === c)).map(c => { const k = roh.animations[0].clone(); k.name = c; return k; });
  const tier = baueGelenktier(art, { ...roh, animations: [...roh.animations, ...fehlt] }, boden, true, an), l = { x: 0, y: 0, z: 0, kurs: 0 }, namen = (art.laeufe ?? KEILERLAEUFE).map(q => q.pfote), alt = namen.map(() => new Vector3()), weg = [0, 0, 0, 0], tritte = [0, 0, 0, 0], war = [false, false, false, false], fest: boolean[][] = []; let tief = 0;
  for (let i = 0; i < 480; i++) {
    l.kurs += dreh * dt; l.x -= Math.sin(l.kurs) * v * dt; l.z -= Math.cos(l.kurs) * v * dt; tier.zeichne(l, dt, undefined, 0, skala); tier.objekt.updateMatrixWorld(true); fest[i] = [];
    namen.forEach((n, j) => { tier.objekt.getObjectByName(n)!.getWorldPosition(p); const ab = p.y - boden(p.x, p.z), steht = maske ? maske[i][j] : ab < .045 * skala; fest[i][j] = steht; if (i > 90 && steht) { if (war[j]) weg[j] += Math.hypot(p.x - alt[j].x, p.z - alt[j].z); else tritte[j]++; tief = Math.min(tief, ab); } war[j] = steht; alt[j].copy(p); });
  }
  tier.loese(); return { rutschen: weg.map((w, j) => 100 * w / Math.max(1, tritte[j])), tief: 100 * tief, fest };
}
const KEILER_NEU: Gelenkart = { ...KEILER_FEIN, laeufe: KEILERLAEUFE }, TIERE = [[WOLF_K7_FEIN, WOLF_K7_FEIN, 1.4, .8, 2.5], [MOLCH_FEIN, MOLCH_FEIN, 1, .5, 1.5], [KEILER_FEIN, KEILER_NEU, 1, .8, 13]] as const;
for (const [alt, neu, skala, v, grenze] of TIERE) test(`${neu.name}: In der Kurve rutscht kein Fuß, am Hang steckt keiner im Boden`, async t => {
  const a = await laufe(alt, skala, v, .8, eben, false), b = await laufe(neu, skala, v, .8, eben, true), m = (x: number[]) => x.map(r => r.toFixed(1)).join(' '); t.diagnostic(`Bogen, Rutschen je Stand in cm: vorher ${m(a.rutschen)}, jetzt ${m(b.rutschen)}`);
  assert(Math.max(...b.rutschen) < grenze); if (neu === KEILER_NEU) assert(Math.max(...b.rutschen) < Math.max(...a.rutschen) / 3);
  const c = await laufe(alt, skala, v, .15, eben, false), h0 = await laufe(alt, skala, v, .15, hang, false, c.fest), h1 = await laufe(neu, skala, v, .15, hang, true, c.fest); t.diagnostic(`Hang mit Steinen, tiefster Fuß in cm: vorher ${h0.tief.toFixed(1)}, jetzt ${h1.tief.toFixed(1)}`);
  assert(h1.tief > h0.tief / 2 && h0.tief < -3);
});

test('Im Bogen und beim Umschlagen der Richtung springt weder Pfote noch Kopf', async t => {
  for (const [, neu, skala, v] of TIERE) {
    const roh = await lade(neu.datei.split('/').pop()!.slice(0, -4)), fehlt = ['Attack', 'Idle_HitReact_Left', 'Idle_HitReact_Right', 'Death'].filter(c => !roh.animations.some(a => a.name === c)).map(c => { const k = roh.animations[0].clone(); k.name = c; return k; });
    const tier = baueGelenktier(neu, { ...roh, animations: [...roh.animations, ...fehlt] }, eben, true, true), l = { x: 0, y: 0, z: 0, kurs: 0 }, namen = [neu.biegt!.hals.at(-1)!, ...neu.laeufe!.map(q => q.pfote)], a = namen.map(() => new Vector3()), b = namen.map(() => new Vector3()), ruck = namen.map(() => 0);
    for (let i = 0; i < 660; i++) {
      l.kurs += (i < 60 ? 0 : i < 360 ? .8 : -.8) * dt; l.x -= Math.sin(l.kurs) * v * dt; l.z -= Math.cos(l.kurs) * v * dt; tier.zeichne(l, dt, undefined, 0, skala); tier.objekt.updateMatrixWorld(true);
      namen.forEach((n, j) => { tier.objekt.getObjectByName(n)!.getWorldPosition(p); if (i > 20) ruck[j] = Math.max(ruck[j], p.clone().addScaledVector(a[j], -2).add(b[j]).length() * 100); b[j].copy(a[j]); a[j].copy(p); });
    }
    t.diagnostic(`${neu.name}: größter Ruck in cm je Bild ${ruck.map(r => r.toFixed(1)).join(' ')}`); assert(Math.max(...ruck) < 8, neu.name); tier.loese();
  }
});

test('Im Angriff führt der Clip allein, und die Biegung hinterlässt keine Spur', async () => {
  const roh = await lade('k7-wolf-fein'), tiere = [false, true].map(an => baueGelenktier(WOLF_K7_FEIN, roh, eben, true, an)), l = { x: 0, y: 0, z: 0, kurs: 0 };
  for (let i = 0; i < 240; i++) { if (i < 120) { l.kurs += .8 * dt; l.x -= Math.sin(l.kurs) * .8 * dt; l.z -= Math.cos(l.kurs) * .8 * dt; } for (const t of tiere) t.zeichne(l, dt, i < 120 ? undefined : 'Attack', (i - 120) / 120, 1.4); }
  const [a, b] = tiere.map(t => t.objekt); a.updateMatrixWorld(true); b.updateMatrixWorld(true);
  for (const n of ['Head', 'Back', 'Torso3', 'Tail8', 'FFL', 'FFBR']) assert(a.getObjectByName(n)!.getWorldPosition(new Vector3()).distanceTo(b.getObjectByName(n)!.getWorldPosition(new Vector3())) < .002, n); tiere.forEach(t => t.loese());
});
