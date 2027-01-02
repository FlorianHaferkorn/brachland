/** D1789 (`runde/story/szenen.md`, Szene 1): Auftritt mit dem Bartfaden, Tod vom Kopf zum Schwanz, Zerfall, freies Wehr und der alte Wels am Ufer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { AnimationMixer, Mesh, SkinnedMesh, Vector3 } from 'three';
import type { TalwandelStand } from '../src/spiel/talwandel.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { welslager, leibsperren, AUFTRITT, auftrittsstand, zieheAuftritt, BRUCH, FADENTOD, ZERFALL, fadenfront, zerfallen, ALTWELS, altwelsLiegt } = await import('../src/world/welslang.js'), { bartgriff } = await import('../src/scenes/Welslang.js'), { altwelslage } = await import('../src/scenes/Altwels.js'), { baueKollision } = await import('../src/spieler/kollision.js'), { talwandelBeiRast, talIstTrockengefallen } = await import('../src/spiel/talwandel.js');
const { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, ort = welslager(feld)!, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const { scene, animations } = await lade('flussvater-lang'), haut = scene.getObjectByName('Haut') as SkinnedMesh, zeiten = haut.userData.kampf as Record<string, number[]>;
const mixer = new AnimationMixer(scene), v = new Vector3();
/** Ecken der Haut in Metern der Welt; ohne Clip die Ruhelage. */
function ecken(clip = '', t = 0, jede = 3): Vector3[] {
  mixer.stopAllAction(); if (clip) { mixer.clipAction(animations.find(a => a.name === clip)!).play(); mixer.setTime(Math.min(t, animations.find(a => a.name === clip)!.duration - 1e-4)); }
  scene.updateMatrixWorld(true); haut.skeleton.update(); const n = haut.geometry.getAttribute('position').count, l: Vector3[] = [];
  for (let i = 0; i < n; i += jede) l.push(haut.getVertexPosition(i, v).clone().applyMatrix4(haut.matrixWorld)); return l;
}
const ruhe = ecken('', 0, 1);

const kopfhoch = (clip: string, t: number) => { const l = ecken(clip, t, 7).filter((_, i) => ruhe[i * 7].x < -13); return l.reduce((a, p) => a + p.y, 0) / l.length; }, lang = haut.userData.lang as number, dauer = zeiten.Aufbaeumen.reduce((a, b) => a + b, 0);

test('Der Auftritt: warten, tasten, halten, steigen, einmal je Besuch', () => {
  const s = auftrittsstand(), nah = { abstand: 10, beruehrt: true, kaempft: false, tot: false }, lauf = (sek: number, lage: typeof nah) => { for (let t = 0; t < sek; t += .05) zieheAuftritt(s, .05, lage, dauer); return s.phase; };
  assert.equal(lauf(2, { ...nah, abstand: AUFTRITT.ab + 1 }), 'wartet'); assert.equal(lauf(AUFTRITT.sucht + AUFTRITT.klettert + AUFTRITT.haelt - .3, nah), 'tastet'); assert.equal(lauf(.6, nah), 'steigt'); assert.equal(lauf(dauer + .2, nah), 'vorbei'); assert.equal(lauf(20, nah), 'vorbei');
  assert.equal(lauf(.2, { ...nah, abstand: AUFTRITT.weg + 1 }), 'wartet');
  // Ausser Reichweite des Bartfadens wartet er nicht ewig.
  assert.equal(lauf(AUFTRITT.geduld - .5, { ...nah, beruehrt: false }), 'tastet'); assert.equal(lauf(.8, { ...nah, beruehrt: false }), 'steigt');
  // Ein Kampf bricht ihn sofort ab: Es gelten nur noch die Ansagen der Kampfdaten.
  assert.equal(lauf(.05, { ...nah, kaempft: true }), 'vorbei');
});

test('Der Bartfaden reicht vom Maul bis zur Figur auf der Kiesbank und reisst nicht ab', () => {
  ecken('', 0, 9999); const namen = ['Bartel_L', 'Bartelmitte_L', 'Bartelspitze_L', 'Bartel_R', 'Bartelmitte_R', 'Bartelspitze_R'], alt = namen.map(n => scene.getObjectByName(n)!.quaternion.clone()), griff = { L: bartgriff(scene, haut, 'L'), R: bartgriff(scene, haut, 'R') }, ziel = new Vector3();
  for (const [x, z] of [[-11.5, 15.2], [-13, 15], [-10, 14]]) for (const hoch of [.12, AUFTRITT.klammer]) { ziel.set(x, boden(ort[0] + x, ort[2] + z) - ort[1] + hoch, z);
    const g = griff.L.wurzel().distanceTo(ziel) < griff.R.wurzel().distanceTo(ziel) ? griff.L : griff.R, weit = g.wurzel().distanceTo(ziel), rest = g.greife(ziel, 1), soll = Math.max(0, weit - g.laenge * .94); assert(rest < soll + .55, `Bei ${x}/${z} fehlen ${rest.toFixed(2)} m, die Länge erklärt ${soll.toFixed(2)} m`);
    assert(Math.abs(g.wurzel().distanceTo(g.spitze())) <= g.laenge + .01); namen.forEach((n, i) => scene.getObjectByName(n)!.quaternion.copy(alt[i])); scene.updateMatrixWorld(true); }
});

test('Aufbäumen: Der Kopf steigt über das Haus am Wehr und fällt nicht schneller, als die Schwere erlaubt', () => {
  const l = Array.from({ length: 80 }, (_, i) => [i / 79 * dauer, kopfhoch('Aufbaeumen', i / 79 * dauer)]), start = l[0][1], oben = l.reduce((a, b) => (b[1] > a[1] ? b : a)); assert(oben[1] - start > 3.5, `Er hebt den Kopf nur um ${(oben[1] - start).toFixed(2)} m`);
  const unten = l.find(p => p[0] > oben[0] && p[1] < start + .4)!, zeit = unten[0] - oben[0], frei = Math.sqrt(2 * (oben[1] - unten[1]) / 9.81); assert(zeit > frei * .85, `Er fällt in ${zeit.toFixed(2)} s, frei wären es ${frei.toFixed(2)} s`);
  assert(Math.abs(l.at(-1)![1] - start) < .35, 'Er kehrt nicht in die Ruhe zurück');
});

test('Tod: Die Fäden erlöschen vom Kopf zum Schwanz, dann der letzte Aufschlag, erst danach zerfällt der Leib vom Schwanz her', () => {
  const [T, schlag] = zeiten.Sterben; assert(fadenfront(0, lang) < 0 && fadenfront(FADENTOD.bis, lang) > lang); for (let t = 0; t < 9; t += .5) assert(fadenfront(t + .5, lang) >= fadenfront(t, lang));
  assert(FADENTOD.bis < schlag && schlag < T && T < BRUCH.knackt, 'Die Reihenfolge stimmt nicht');
  const vor = kopfhoch('Sterben', schlag - 1.1), nach = kopfhoch('Sterben', schlag + .1); assert(vor - nach > 1.2, `Der letzte Sturz ist nur ${(vor - nach).toFixed(2)} m tief`);
  // Erst die Stille, dann knackt es, dann bricht er im Durchlass; der Vorderleib liegt noch, wenn das Wehr längst frei ist.
  const felder = becken.plan.auslauf!.felder; assert.equal(BRUCH.knackt, felder[1].strahl); assert.equal(BRUCH.bricht, felder[1].bruch); assert(T + 1.5 < BRUCH.knackt && BRUCH.bricht < ZERFALL.ab);
  for (const s of [0, 5, 10, BRUCH.stelle - .1]) { assert.equal(zerfallen(ZERFALL.ab, s), 0); assert.equal(zerfallen(ZERFALL.ab + ZERFALL.dauer, s), 1); } assert(zerfallen(ZERFALL.ab + 6, 13) > .8 && zerfallen(ZERFALL.ab + 6, 2) < .05);
});

test('Nach dem Zerfall ist der Durchlass begehbar', () => {
  const k = baueKollision([]), neu = k.ergaenze(leibsperren(ort)); assert.equal(neu.length, leibsperren(ort).length); const [x, , z] = ort, weg = (h: { x: number }[]) => h.forEach(o => { o.x = 1e9; });
  const weit = () => { const [a, b] = k.schiebeRaus(x, z + .1); return Math.hypot(a - x, b - z - .1); }; assert(weit() > .3, 'Der Leib sperrt nicht'); weg(neu); assert(weit() < 1e-6, 'Der Durchlass bleibt versperrt');
});

test('Der alte Wels: knapp drei Meter, rund 140 kg, er liegt auf und nicht im Leib des Riesen', async () => {
  const alt = (await lade('altwels')).scene, P: Vector3[] = []; let dreiecke = 0, raum = 0; const a = new Vector3(), b = new Vector3(), c = new Vector3();
  alt.updateMatrixWorld(true); alt.traverse(o => { if (!(o instanceof Mesh)) return; const p = o.geometry.getAttribute('position'), ix = o.geometry.index!; dreiecke += ix.count / 3; const e = (i: number, v: Vector3) => v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(o.matrixWorld);
    for (let i = 0; i < ix.count; i += 3) { e(i, a); e(i + 1, b); e(i + 2, c); if (o.name === 'Haut') { raum += a.dot(b.clone().cross(c)) / 6; P.push(a.clone()); } } });
  const zs = P.map(p => p.z), laenge = Math.max(...zs) - Math.min(...zs); assert(laenge > 2.5 && laenge < 3.1, `${laenge.toFixed(2)} m lang`); assert(raum > .11 && raum < .17, `${raum.toFixed(3)} m³`); assert(dreiecke < 15000 && statSync('public/creatures/altwels.glb').size < 200 * 1024);
  const [x, z] = [ort[0] + ALTWELS.ort[0], ort[2] + ALTWELS.ort[1]], l = altwelslage(x, z, ALTWELS.kurs, boden), luft = P.filter(p => p.y < .03).map(p => { const q = p.clone().applyQuaternion(l.dreh); return l.y + q.y - boden(x + q.x, z + q.z); });
  assert(Math.max(...luft) < .15 && Math.min(...luft) > -.08, `Zwischen Bauch und Ufer ${Math.min(...luft).toFixed(2)} bis ${Math.max(...luft).toFixed(2)} m`);
  assert(l.y < becken.spiegel, 'Er läge vor dem Auslauf schon trocken');
  for (const [bx, bz, r] of leibsperren([0, 0, 0])) assert(Math.hypot(bx - ALTWELS.ort[0], bz - ALTWELS.ort[1]) > r + 1.5, 'Er steckt im Riesen');
  assert(ALTWELS.ab > ZERFALL.ab);
});

test('D1812: Der alte Wels liegt auch nach dem Neuladen noch da, bis zur ersten Rast nach dem Sieg', () => {
  const stand: TalwandelStand = { regenten: ['flussvater'], geheilt: [], besiegt: [] }; assert(altwelsLiegt(true, talIstTrockengefallen(stand))); assert(!altwelsLiegt(false, false), 'Er liegt neben dem lebenden Riesen');
  const danach = { ...stand, ...talwandelBeiRast(stand) }; assert(!altwelsLiegt(true, talIstTrockengefallen(danach)), 'Nach der Rast liegt er noch immer da');
});
