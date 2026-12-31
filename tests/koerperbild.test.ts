/** D1769 · Proportionen der ausgelieferten Menschen gegen ihre Zielbilder. Höchstens 1,5 % der Körpergrösse je Messpunkt, nah und fern.
 * Wer noch nicht besteht, steht mit Messwert unter `offen` in tools/mess/koerperbild.json. Dort darf er nicht schlechter werden, und wer besteht, muss aus der Liste. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type * as T from 'three';
import { GRENZE, ladeFigur, miss, missPortraet, VORLAGEN, type Figur, type Messung } from '../tools/mess/koerperbild.js';

const SPIEL = .002;
const alle = (fig: Figur, n: string) => (['vorn', 'portraet', 'profil'] as const).flatMap(art => {
  const v = VORLAGEN[n]!, m: Messung | undefined = art === 'vorn' ? v.vorn && miss(fig, v.vorn) : v[art] && missPortraet(fig, v[art]);
  return m ? [{ art, wert: m.schlimmste, punkt: m.fehler.reduce((a, b) => a.anteil > b.anteil ? a : b).name, fehler: m.fehler }] : [];
});

for (const [n, v] of Object.entries(VORLAGEN)) for (const weite of ['nah', 'fern'] as const) {
  // Brachgänger und Brachgängerin sind Spielfiguren und haben keine Fernfassung.
  if (weite === 'fern' && !v.id.startsWith('dorf-')) continue;
  test(`D1769: ${n} (${weite}) hat die Proportionen des Zielbilds`, async t => {
    for (const m of alle(await ladeFigur(v.id, true, weite === 'fern'), n)) {
      const offen = v.offen?.[weite]?.[m.art], text = `${n} ${weite} ${m.art}: ${m.punkt} liegt ${(100 * m.wert).toFixed(2)} % der Körpergrösse daneben`;
      assert.ok(Number.isFinite(m.wert), text);
      if (offen === undefined) { assert.ok(m.wert <= GRENZE, text); for (const f of m.fehler) if (f.grenze) assert.ok(f.anteil <= f.grenze, `${n} ${weite} ${m.art}: ${f.name} liegt ${(100 * f.anteil).toFixed(2)} % der Körpergrösse daneben, erlaubt ${(100 * f.grenze).toFixed(2)} %`); }
      else { t.diagnostic('OFFEN ' + text); assert.ok(m.wert <= offen + SPIEL, text + `, eingetragen sind ${(100 * offen).toFixed(2)} %`); assert.ok(m.wert > GRENZE, `${n} ${weite} ${m.art} besteht jetzt, bitte aus der Liste nehmen`); }
    }
  });
}

test('D1769: Gegenprobe, abgesenkte Schultern fallen durch', async () => {
  const tiefer = (scene: T.Object3D) => { for (const s of ['l', 'r']) { const k = scene.getObjectByName('clavicle_' + s)!, a = k.parent!.worldToLocal(k.getWorldPosition(k.position.clone()).add({ x: 0, y: -.05, z: 0 } as T.Vector3)); k.position.copy(a); } };
  const datei = process.env.KOERPER, gut = miss(await ladeFigur('dorf-wirt', true, false, undefined, datei), VORLAGEN.wirt!.vorn!), schlecht = miss(await ladeFigur('dorf-wirt', true, false, tiefer, datei), VORLAGEN.wirt!.vorn!);
  const w = (m: Messung) => m.fehler.find(e => e.name === 'schulter')!.anteil;
  assert.ok(w(gut) <= GRENZE, `Ausgang ${(100 * w(gut)).toFixed(2)} %`); assert.ok(w(schlecht) > GRENZE, `abgesenkt nur ${(100 * w(schlecht)).toFixed(2)} %`);
});

test('D1767: Die Körpergrösse steht als ein Wert in den Daten, und die Figur hat sie', async () => {
  const { groessen } = JSON.parse(readFileSync('content/koerpergroessen.json', 'utf8')) as { groessen: Record<string, { groesse: number; roh: number }> };
  const fig = await ladeFigur('dorf-wirt', true, false, undefined, process.env.KOERPER), P = fig.netze().find(n => n.name === 'Kopf')!.P;
  let hoch = 0; for (let i = 1; i < P.length; i += 3) hoch = Math.max(hoch, P[i]!);
  assert.ok(Math.abs(hoch - groessen.wirtSchneider!.groesse) < .005, `Scheitel bei ${hoch.toFixed(3)} m, eingetragen ${groessen.wirtSchneider!.groesse} m`);
});
