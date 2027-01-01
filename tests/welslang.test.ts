/** D1781: der lange Flussvater im Betonwehr (`?flut=1&welslang=1`): Lage im Durchlass, Heck auf dem Kies, Schläge auf den Punkt, Sterben, Sperren, Schalter. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Mesh, SkinnedMesh, Vector3 } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js');
const { welslager, leibsperren, WELSFELD, LEIBSPERREN } = await import('../src/world/welslang.js'), { LANGKUGEL, langwurf, WASSERLAGE } = await import('../src/scenes/Welslang.js'), { kampfclip, kampfzusatz } = await import('../src/scenes/Flussvater.js');
const { WELSLANG_AN } = await import('../src/world/echt.js'), { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, W = becken.plan.wehr!, ort = welslager(feld)!, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const { scene, animations } = await lade('flussvater-lang'), haut = scene.getObjectByName('Haut') as SkinnedMesh, zeiten = haut.userData.kampf as Record<string, number[]>, regeln = JSON.parse(readFileSync('content/regentenkampf/flussvater.json', 'utf8'));
const mixer = new AnimationMixer(scene), v = new Vector3();
/** Ecken der Haut in Metern der Welt; ohne Clip die Ruhelage. */
function ecken(clip = '', t = 0, jede = 3): Vector3[] {
  mixer.stopAllAction(); if (clip) { mixer.clipAction(animations.find(a => a.name === clip)!).play(); mixer.setTime(Math.min(t, animations.find(a => a.name === clip)!.duration - 1e-4)); }
  scene.updateMatrixWorld(true); haut.skeleton.update(); const n = haut.geometry.getAttribute('position').count, l: Vector3[] = [];
  for (let i = 0; i < n; i += jede) l.push(haut.getVertexPosition(i, v).clone().applyMatrix4(haut.matrixWorld)); return l;
}
const ruhe = ecken('', 0, 1);

test('Ein Tier von gut 30 m: Der Leib füllt den Durchlass und steckt nicht im Pfeiler', () => {
  assert(WELSLANG_AN && ort[2] === WELSFELD && ort[1] === becken.spiegel);
  const quer = ruhe.filter(p => Math.abs(p.x) < W.dick / 2), sued = Math.max(...quer.map(p => p.z)), nord = Math.min(...quer.map(p => p.z)), halb = W.weite / 2;
  assert(sued > halb * .75 && nord < -halb * .75, `Der Leib reicht von ${nord.toFixed(2)} bis ${sued.toFixed(2)}, der Durchlass ist ±${halb}`);
  assert(sued < halb + .35 && nord > -halb - .35, `Der Leib steckt im Pfeiler: ${nord.toFixed(2)} bis ${sued.toFixed(2)}`);
  assert(haut.userData.lang > 30 && haut.userData.lang < 38);
});

/** D1837: Querschnitte hinter dem Wehr entlang der Leibesachse, die hinter dem Wehr nach Norden schwingt; `quer` zur Achse, `luft` über dem Kies darunter. */
const schnitte = LEIBSPERREN.flatMap(([x, z], i) => { if (x < 3 || i < 8 || i === LEIBSPERREN.length - 1) return []; const a = LEIBSPERREN[i - 1], b = LEIBSPERREN[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return [{ x, z, p: ruhe.filter(p => p.x > 1 && Math.abs((p.x - x) * t[0] + (p.z - z) * t[1]) < .28 && Math.hypot(p.x - x, p.z - z) < 2.8).map(p => ({ quer: (p.x - x) * -t[1] + (p.z - z) * t[0], luft: ort[1] + p.y - boden(ort[0] + p.x, ort[2] + p.z) })) }]; });

test('Vorn liegt er im Wasser, hinten auf dem trockenen Kies: Das Heck schwebt nicht und steckt nicht tief', () => {
  const vorn = ruhe.filter(p => p.x < -3); assert(vorn.some(p => p.y > .8) && vorn.some(p => p.y < -1), 'Der Vorderleib ragt nicht halb aus dem Wasser');
  // Das Bett ist uneben: Es zählt der kleinste Abstand im ganzen Querschnitt, nicht der unter dem tiefsten Punkt.
  for (const { x, z, p } of schnitte.slice(1)) { const luft = Math.min(...p.map(q => q.luft)); assert(luft < .15 && luft > -.8, `Bei ${x}/${z} liegen ${luft.toFixed(2)} m zwischen Bauch und Kies`); }
});

test('Hinter dem Wehr läuft der Leib stetig aus und liegt breit auf dem Kies (Zielbild ort-wehr-hinten, D1785)', () => {
  /* Der letzte Schnitt trifft schon die Flosse. */ const breit = schnitte.slice(0, -1).filter((_, i) => i % 2 === 0).map(({ p }) => { const s = p.filter(q => q.luft > .35).map(q => q.quer); return Math.max(...s) - Math.min(...s); });
  assert(breit[0] > 3.2, `Gleich hinter dem Wehr nur ${breit[0].toFixed(2)} m breit`); for (let i = 1; i < breit.length; i++) assert(breit[i] < breit[i - 1] * 1.12 && breit[i] > breit[i - 1] * .45, `Der Leib springt: ${breit.map(b => b.toFixed(2)).join(' ')}`);
  for (const { x, z, p } of schnitte.slice(3)) assert(p.filter(q => q.luft < .22).length > 20, `Bei ${x}/${z} berührt er den Kies kaum`);
});

test('Das Heck schwingt nach rechts und lässt Pfeiler, Hütte und den Bach im Süden frei (Zielbild regent-flussvater-schwanz, D1837)', () => {
  /* Im Durchlass selbst sind die Hautstränge an den Pfeiler gewachsen, sie zählen nicht. */ const heck = ruhe.filter(p => p.x > 1), pfeiler = (W.felder[1] + W.felder[2]) / 2 - ort[2], ende = ruhe.filter(p => p.x > 1).reduce((a, b) => (b.z < a.z ? b : a));
  assert(ende.z < -6.2 && ende.z > -8, `Die Flosse endet bei ${ende.z.toFixed(1)}`); assert(Math.min(...heck.filter(p => p.z < pfeiler + W.pfeiler / 2 - .15).map(p => p.x)) > 4, 'Der Schwanz liegt am Pfeiler');
  assert(Math.max(...heck.filter(p => p.x > 2).map(p => p.z)) < 2.4, 'Er liegt noch im südlichen Bach'); assert(ort[2] + ende.z > W.ziel!.huette!.tuer.z + 4, 'Die Hütte ist verstellt');
});

test('Im Durchlass des Tiers klemmt kein Holz, die anderen Felder bleiben unverändert', () => {
  const mit = treibholz(feld), ohne = treibholz(feld, WELSFELD), im = (h: { a: readonly number[]; b: readonly number[] }, m: number) => [h.a, h.b].every(q => q[0] > ort[0] && Math.abs(q[2] - m) < W.weite / 2);
  assert(mit.some(h => im(h, WELSFELD)) && !ohne.some(h => im(h, WELSFELD)));
  assert.deepEqual(ohne, mit.filter(h => !im(h, WELSFELD)));
});

test('Sperren folgen dem Leib: Jede sitzt auf der Achse und ragt nicht aus der Haut', () => {
  assert.equal(leibsperren(ort).length, LEIBSPERREN.length);
  for (const [x, z, r] of LEIBSPERREN) { const s = ruhe.filter(p => Math.hypot(p.x - x, p.z - z) < r + 1.2); assert(s.length > 20, `Kein Leib bei ${x}/${z}`); const weit = Math.max(...s.map(p => Math.hypot(p.x - x, p.z - z))); assert(weit > r * .8, `Sperre bei ${x} ist breiter als der Leib`); }
  for (let i = 1; i < LEIBSPERREN.length; i++) { const [a, b] = [LEIBSPERREN[i - 1], LEIBSPERREN[i]]; assert(Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + .1, `Lücke hinter ${a[0]}`); }
});

test('Jeder Schlag des Regelwerks hat seine Bewegung; Ansage, Treffer und Ausklang stimmen mit den Kampfdaten', () => {
  const namen: Record<string, string[]> = { wehrschlag: ['Wehrschlag_L', 'Wehrschlag_R', 'Wehrschlag_S'], stauwelle: ['Stauwelle'], schlickgriff: ['Schlickgriff'], klaerstrom: ['Klaerstrom'] };
  for (const s of regeln.schlaege) for (const n of namen[s.move]) { assert.deepEqual(zeiten[n], [s.vorlauf, s.aktiv, s.erholung]); const c = animations.find(a => a.name === n)!; assert(Math.abs(c.duration - s.vorlauf - s.aktiv - s.erholung) < .02); assert(langwurf(n).length); }
  assert.equal(zeiten.Betaeubt[0], regeln.betaeubt); assert.equal(zeiten.Umschalten[0], regeln.umschalten);
  for (const [ziel, soll] of [[.6, 'Wehrschlag_L'], [-.6, 'Wehrschlag_R'], [Math.PI, 'Wehrschlag_S']] as const) assert.equal(kampfclip({ move: 'wehrschlag', phase: 'vorlauf', zeit: .3, ziel, achse: 0 }, zeiten)!.name, soll);
  const { Sterben, ...rest } = zeiten; assert(Sterben[0] > 8); kampfzusatz(animations, rest);
});

const kopf = (clip: string, t: number) => { const l = ecken(clip, t, 7).filter((_, i) => ruhe[i * 7].x < -14); return l.reduce((a, p) => a.add(p), new Vector3()).divideScalar(l.length); };
test('Der Kopf ist im Treffer am schnellsten: Die Schläge sitzen auf dem Punkt', () => {
  for (const n of ['Wehrschlag_L', 'Wehrschlag_R', 'Stauwelle']) { const [vor] = zeiten[n], tempo = (t: number) => kopf(n, t + .04).distanceTo(kopf(n, t - .04)) / .08, treffer = tempo(vor - .06);
    // Seitlich zieht der Muskel, beim Ausfall fällt der Vorderleib nur unter seinem Gewicht.
    assert(treffer > (n === 'Stauwelle' ? 2.4 : 4) && treffer < 14, `${n}: ${treffer.toFixed(1)} m/s beim Treffer`); assert(treffer > 2.5 * tempo(vor * .5), `${n} holt so schnell aus, wie er schlägt`); }
  // +x hebt, was davor liegt: Beim Ausfall geht der Kopf vor dem Schlag hoch.
  assert(kopf('Stauwelle', zeiten.Stauwelle[0] - .5).y > kopf('', 0).y + .8);
  // Links vom Tier liegt im Kampf die Seite mit positivem Winkel; blickt es nach Südwesten, ist das der Südosten.
  const l = kopf('Wehrschlag_L', zeiten.Wehrschlag_L[0]).sub(kopf('', 0)), blick = 2.27; assert(l.x * -Math.sin(blick + Math.PI / 2) + l.z * -Math.cos(blick + Math.PI / 2) > 1, 'Der linke Schlag geht nicht nach links');
});

test('Sterben: Er rollt zur Seite, sinkt und liegt am Ende still', () => {
  const T = zeiten.Sterben[0], anfang = kopf('Sterben', 0), ende = kopf('Sterben', T); assert(ende.y < anfang.y - .3, `Der Kopf sinkt nur um ${(anfang.y - ende.y).toFixed(2)} m`); assert(kopf('Sterben', T - 1).distanceTo(ende) < .08, 'Er bewegt sich noch');
  for (const [i, p] of ecken('Sterben', T, 9).entries()) if (Math.abs(ruhe[i * 9].x) < .8) assert(p.distanceTo(ruhe[i * 9]) < .6, 'Der verwachsene Leib löst sich aus dem Wehr');
});

test('Die Wasserebene liegt längs im Vorderleib: Maul bei −z, der Trefferkörper mittendrin', () => {
  const { ort: o, dreh } = WASSERLAGE, c = Math.cos(dreh), sn = Math.sin(dreh), lokal = (p: Vector3) => [(p.x - o[0]) * c - (p.z - o[2]) * sn, (p.x - o[0]) * sn + (p.z - o[2]) * c];
  for (const p of ruhe) if (p.x < -7 && p.x > -15) { const [x, z] = lokal(p); if (Math.abs(p.y) < .3) assert(Math.abs(x) < 3.2 && z < 1.5, `${x.toFixed(1)}/${z.toFixed(1)}`); }
  const [x, z] = lokal(new Vector3(-12.3, 0, 7.4)); assert(Math.abs(x) < .3 && Math.abs(z + 6.6) < .3);
});

test('Keine Haltung verlässt die Hülle; Aufwand und Wasserdaten stimmen', () => {
  for (const a of animations) for (const q of [0, .3, .55, .8, 1]) for (const p of ecken(a.name, a.duration * q, 23)) assert(LANGKUGEL.containsPoint(p), `${a.name} verlässt die Hülle`);
  let dreiecke = 0; scene.traverse(o => { if (o instanceof Mesh) dreiecke += o.geometry.index!.count / 3; }); assert(dreiecke < 65000, `${dreiecke} Dreiecke`);
  const w = haut.userData.wasser; assert(w.spanten.length === w.gelenke.length && w.spanten.flat().every(Number.isFinite)); for (const [n] of [...w.gelenke.flat(), ...w.faeden]) assert(scene.getObjectByName(n), n);
});

test('Ohne Schalter ändert sich nichts', () => { const t = readFileSync('src/world/echt.ts', 'utf8'); assert.match(t, /WELSLANG_AN = FLUT_AN && WEHRBAU_AN && an\('welslang'\)/); });

test('D1812: Das Maul ist breiter als tief, der Unterkiefer dick; hinter der Tafel wölbt sich der Leib hoch auf', () => {
  const g = haut.geometry, P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), G = g.getAttribute('skinWeight'), nr = haut.skeleton.bones.findIndex(b => b.name === 'Kiefer'), l: Vector3[] = [];
  for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === nr && G.getComponent(i, k) > .95) l.push(new Vector3().fromBufferAttribute(P, i).applyMatrix4(haut.bindMatrix));
  const spanne = (k: 'x' | 'y' | 'z') => Math.max(...l.map(p => p[k])) - Math.min(...l.map(p => p[k])); assert(spanne('x') > spanne('z') * 1.6, `Kiefer ${spanne('x').toFixed(2)} m breit, ${spanne('z').toFixed(2)} m lang`);
  const hoch = (x: number) => { const s = ruhe.filter(p => Math.abs(p.x - x) < .22).map(p => p.y); return Math.max(...s) - Math.min(...s); }; assert(hoch(2.4) > 5 && hoch(5) > 3.8, `Hinter dem Wehr ${hoch(2.4).toFixed(2)} und ${hoch(5).toFixed(2)} m hoch`); assert(hoch(9) < hoch(5) * .6, 'Er verjüngt sich nicht');
});
