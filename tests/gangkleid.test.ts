/** D1818 · Neu geschneiderte Brachgängerin (`?gangkleid=1`): Ärmel und Hosenbein haben die Umfänge der Studie, auch in Bewegung bleibt das Bein ein Bein. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { gangkleidGewaehlt, gestaltPfad } from '../src/spieler/held.js';
import { griffgestalt } from '../src/kampf/griff.js';
import { heldGrenze } from '../tools/figurentor.js';
import { GLIEDER, inStudienhaltung, missGlieder } from '../tools/mess/gliedmass.js';
import { GRENZE } from '../tools/mess/koerperbild.js';
import { ladeHeld } from '../tools/mess/standmasse.js';

const WAHL = { koerper: 'w', kleid: 'waldlaeufer' } as const, NEU = process.env.GANGKLEID ?? 'public' + gestaltPfad(WAHL, true), { id, stellen } = GLIEDER.brachgaengerin!;
/** Umfang je Stelle: Falten wandern um einige Prozent, die Kante im Bild bleibt trotzdem unter 1,5 % der Körpergrösse. */
const UMFANG = .06;

test('D1818: eigener Schalter, gleiche Griffe, gleicher Deckel', () => {
  assert(gangkleidGewaehlt('?gangkleid=1')); assert(!gangkleidGewaehlt('')); assert(!gangkleidGewaehlt('?gangkleid=0'));
  const alt = gestaltPfad(WAHL, false), neu = gestaltPfad(WAHL, true);
  assert.equal(alt, '/figuren/held/w-waldlaeufer-fein.glb'); assert.notEqual(neu, alt); assert.equal(griffgestalt(neu), griffgestalt(alt));
  assert.equal(gestaltPfad({ koerper: 'm', kleid: 'waldlaeufer' }, true), gestaltPfad({ koerper: 'm', kleid: 'waldlaeufer' }, false), 'Der Mann bleibt unberührt');
  assert.equal(gestaltPfad({ koerper: 'w', kleid: 'bauer' }, true), gestaltPfad({ koerper: 'w', kleid: 'bauer' }, false));
  assert(existsSync(NEU)); assert(statSync(NEU).size / 1024 <= heldGrenze('gangkleid/w-waldlaeufer-fein.glb'));
  assert.match(readFileSync('vite.config.ts', 'utf8'), /held\/gangkleid\/\*\.glb/, 'nicht im Vorabspeicher');
});

test('D1818: Ärmel und Hosenbein messen wie in der Studie', async () => {
  for (const e of missGlieder(await inStudienhaltung(id, NEU), stellen)) {
    assert(e.kante <= GRENZE, `${e.name} ${e.seite}: Kante ${(100 * e.kante).toFixed(2)} % der Körpergrösse daneben`);
    assert(Math.abs(e.umfang) <= UMFANG, `${e.name} ${e.seite}: Umfang ${(100 * e.umfang).toFixed(1)} % daneben`);
  }
});

test('D1818: Gegenprobe, die bisherige Kleidung fällt durch', async () => {
  const f = missGlieder(await inStudienhaltung(id, 'public' + gestaltPfad(WAHL, false)), stellen).filter(e => Math.abs(e.umfang) > UMFANG).map(e => e.name);
  for (const n of ['Ellenbogen', 'Schenkel', 'über dem Knie']) assert(f.includes(n), n);
});

/** D1825: Von hinten war der Ärmel bis zu 42 % zu breit, obwohl Umfang und Kante passten: Er war dafür zu flach. Deshalb zählt die Breite für sich. */
const BREITE = .12, AERMEL = /^(Oberarm|Ellenbogen|Unterarm|Ärmel)/;
test('D1825: Die Ärmel liegen von hinten so schmal an wie in der Studie', async () => {
  const breit = async (datei: string) => missGlieder(await inStudienhaltung(id, datei), stellen).filter(e => AERMEL.test(e.name) && e.soll.breite).map(e => ({ wo: `${e.name} ${e.seite}`, ab: e.ist.breite / e.soll.breite! - 1 }));
  const neu = await breit(NEU); assert(neu.length >= 8, 'nur ' + neu.length + ' Stellen');
  for (const { wo, ab } of neu) assert(Math.abs(ab) <= BREITE, `${wo}: ${(100 * ab).toFixed(0)} % neben der Studie`);
  assert((await breit('public' + gestaltPfad(WAHL, false))).filter(e => Math.abs(e.ab) > BREITE).length >= 2, 'Gegenprobe: bisherige Kleidung');
});

/** Ärmelecken, die tiefer als 12 mm hinter der Jacke am Rumpf liegen, als Anteil aller Ärmelecken. Die Achsel bleibt außen vor, dort läuft der Ärmel in den Rumpf. Geprüft wird, wo der Arm selbst frei liegt: Zu Beginn der Axthiebe führt die Bewegung das linke Ellenbogengelenk bis zu 12 cm in den Rumpf (`Axt_Quer` .45), auch in der bisherigen Kleidung. Das kann kein Schnitt beheben. */
test('D1825: Beim Ausholen, Gehen und Laufen steckt der Ärmel nicht in der Jacke', async () => {
  const { scene, clips } = await ladeHeld('w', false, NEU), mixer = new T.AnimationMixer(scene), v = new T.Vector3(); let m: T.SkinnedMesh | undefined;
  scene.traverse(o => { const s = o as T.SkinnedMesh; if (s.isSkinnedMesh && s.geometry.attributes._lage && !s.name.startsWith('Schattenhuelle')) m = s; }); assert(m);
  const g = m.geometry, L = g.attributes._lage!, I = g.index!, J = g.attributes.skinIndex!, W = g.attributes.skinWeight!, n = L.count, namen = m.skeleton.bones.map(b => b.name), anteil = (i: number, r: RegExp) => [0, 1, 2, 3].reduce((w, c) => w + (r.test(namen[J.getComponent(i, c)]!) ? W.getComponent(i, c) : 0), 0);
  const rumpf: number[] = [], arm = new Set<number>(); for (let i = 0; i < I.count; i += 3) { const q = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!q.every(k => Math.floor(L.getX(k)) === 0)) continue; if (q.every(k => anteil(k, /spine|pelvis/) > .9)) rumpf.push(...q); if (q.every(k => anteil(k, /^(lowerarm|hand)/) > .5)) q.forEach(k => arm.add(k)); }
  assert(arm.size > 300 && rumpf.length > 3000, `${arm.size} Ecken am Unterarm, ${rumpf.length / 3} Dreiecke am Rumpf`);
  const steckt = (name: string, t: number, schub = 0) => {
    const c = clips.find(c => c.name === name)!; assert(c, name); mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(t * c.duration); scene.updateMatrixWorld(true); m!.skeleton.update();
    const P = Array.from({ length: n }, (_, i) => m!.getVertexPosition(i, v).applyMatrix4(m!.matrixWorld).toArray()), D: { o: T.Vector3; n: T.Vector3 }[] = [];
    for (let i = 0; i < rumpf.length; i += 3) { const [a, b, q] = [0, 1, 2].map(k => new T.Vector3(...P[rumpf[i + k]!]!)) as [T.Vector3, T.Vector3, T.Vector3]; const no = b.clone().sub(a).cross(q.clone().sub(a)).normalize(); D.push({ o: a.add(b).add(q).divideScalar(3), n: no }); }
    let drin = 0; for (const i of arm) { const p = new T.Vector3(...P[i]!); p.x -= Math.sign(p.x) * schub; let nah = D[0]!, d = 9; for (const e of D) { const w = e.o.distanceToSquared(p); if (w < d) { d = w; nah = e; } } if (d < .0064 && p.sub(nah.o).dot(nah.n) < -.012) drin++; } return drin / arm.size;
  };
  for (const [name, t] of [['Koerper_Gang', .1], ['Koerper_Gang', .6], ['Koerper_Laufschritt', .3], ['Koerper_Laufschritt', .8], ['Koerper_Rolle', .4], ['Koerper_Sprint', .7], ['Axt_Hieb', .3], ['Axt_Hieb', .6], ['Axt_Quer', .3], ['Axt_Schwer', .45], ['Axt_Schwer', .6]] as const) { const a = steckt(name, t); if (process.env.ZEIG) console.log(name, t, (100 * a).toFixed(1)); assert(a < STECKT, `${name} ${t}: ${(100 * a).toFixed(1)} % der Ärmelecken in der Jacke`); }
  const tief = steckt('Koerper_Gang', .1, .1); assert(tief > STECKT, `Gegenprobe, zehn Zentimeter weiter innen: ${(100 * tief).toFixed(1)} %`);
});
const STECKT = .05;

/** Aussenkante und Mitte beider Beine von vorn, Haltung der Studie. Die erste Fassung traf den Umfang, war aber auf 33 cm Höhe 21 mm eingeschnürt und sah x-beinig aus. */
test('D1818: Die Beine laufen wie in der Studie gleichmässig zum Knöchel', async () => {
  const f = await inStudienhaltung(id, NEU), netze = f.netze(), sohle = Math.min(...netze.flatMap(n => Array.from({ length: n.P.length / 3 }, (_, i) => n.P[3 * i + 1]!)));
  const neben = (JSON.parse(readFileSync('tools/schneiderei/schnittmasse.json', 'utf8')) as { brachgaengerin: { umfang: { mitte: [number, number][] } } }).brachgaengerin.umfang.mitte;
  for (const [s, z] of [['r', 1], ['l', -1]] as const) {
    const [h, k, a] = ['thigh', 'calf', 'foot'].map(b => f.ort(b + '_' + s)), kante = (y: number) => { // Schnitt durch die Dreiecke: Am glatten Oberschenkel liegen die Ecken zu weit auseinander, um die Kante zu treffen.
      const q: number[] = []; for (const n of netze) for (let i = 0; i < n.I.length; i++) { const a = n.I[i]!, b = n.I[i % 3 === 2 ? i - 2 : i + 1]!; if (n.teil[a] !== 3 || n.teil[b] !== 3) continue; const [ya, yb] = [n.P[3 * a + 1]! - sohle - y, n.P[3 * b + 1]! - sohle - y], x = n.P[3 * a]! + (n.P[3 * b]! - n.P[3 * a]!) * ya / (ya - yb); if (ya * yb < 0 && Math.sign(x) === z && Math.abs(x) < .3) q.push(z * x); }
      assert(q.length > 8, 'Kein Bein bei ' + y); return [Math.min(...q), Math.max(...q)] as const; };
    for (let y = .26; y < .64; y += .03) { const ein = (kante(y - .08)[1] + kante(y + .08)[1]) / 2 - kante(y)[1]; assert(ein < .012, `${s} ${y.toFixed(2)}: Aussenkante ${(1000 * ein).toFixed(0)} mm eingeschnürt`); }
    for (const [y, soll] of neben.filter(([y]) => y > .2 && y < .65)) { const w = y + sohle, [o, u] = w > k!.y ? [h!, k!] : [k!, a!], linie = z * (o.x + (u.x - o.x) * (o.y - w) / (o.y - u.y)), [innen, aussen] = kante(y), ist = (innen + aussen) / 2 - linie; assert(Math.abs(ist - soll) < .012, `${s} ${y}: Beinmitte ${(1000 * ist).toFixed(0)} mm neben der Knochenlinie, in der Studie ${(1000 * soll).toFixed(0)}`); }
  }
});

/** Hose (Lage 4, unter dem Saum der Jacke) in den Spielclips: keine gerissenen Dreiecke, kein Bein durch das andere. */
test('D1818: In Bewegung reisst die Hose nicht und das Knie fällt nicht zusammen', async () => {
  const { scene, clips } = await ladeHeld('w', false, NEU), mixer = new T.AnimationMixer(scene), p = new T.Vector3(); let m: T.SkinnedMesh | undefined;
  scene.traverse(o => { const s = o as T.SkinnedMesh; if (s.isSkinnedMesh && s.geometry.attributes._lage && !s.name.startsWith('Schattenhuelle')) m = s; });
  assert(m, 'Kleidernetz fehlt'); const g = m.geometry, L = g.attributes._lage!, I = g.index!, ort = g.attributes.position!, e: number[] = [];
  for (let i = 0; i < I.count; i += 3) { const q = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (q.every(k => Math.floor(L.getX(k)) === 4 && ort.getY(k) < .8)) e.push(...q); }
  assert(e.length / 3 > 4000, 'Hose hat nur ' + e.length / 3 + ' Dreiecke');
  const ecken = [...new Set(e)], P = new Map<number, T.Vector3>(), stelle = (name: string, t: number) => { const c = clips.find(c => c.name === name)!; assert(c, name); mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(t * c.duration); scene.updateMatrixWorld(true); for (const i of ecken) P.set(i, m!.getVertexPosition(i, new T.Vector3()).applyMatrix4(m!.matrixWorld)); };
  const kanten = () => e.map((a, i) => P.get(a)!.distanceTo(P.get(e[i % 3 === 2 ? i - 2 : i + 1]!)!)); stelle('Idle', 0); const ruhe = kanten();
  const knie = (b: string, s: string) => scene.getObjectByName(b + '_' + s)!.getWorldPosition(new T.Vector3()), ring = { l: [] as number[], r: [] as number[] };
  for (const s of ['l', 'r'] as const) { const k = knie('calf', s); for (const i of ecken) { const q = P.get(i)!; if (Math.abs(q.y - k.y) < .012 && Math.sign(q.x) === Math.sign(k.x)) ring[s].push(i); } assert(ring[s].length > 30, 'Knie ' + s + ' nicht gefunden'); }
  /** Abstand des Stoffrings vor und hinter dem Kniegelenk, entlang der Halbierenden. */
  const weite = (s: 'l' | 'r') => { const k = knie('calf', s), a = knie('thigh', s).sub(k).normalize(), b = knie('foot', s).sub(k).normalize(), q = a.add(b).normalize(); let lo = 9, hi = -9; for (const i of ring[s]) { const w = p.copy(P.get(i)!).sub(k).dot(q); lo = Math.min(lo, w); hi = Math.max(hi, w); } return [-lo, hi] as const; };
  /** Haut vor dem Gelenk: Das Knie des Körpers ist 112 mm tief. Loser Stoff legt sich beim Beugen an, aber nicht dahinter. Die Haut selbst rückt im Skelett um den Kosinus der halben Beugung heran. */
  const KNIESCHEIBE = .055;
  const beuge = (s: 'l' | 'r') => { const k = knie('calf', s); return Math.PI - knie('thigh', s).sub(k).angleTo(knie('foot', s).sub(k)); };
  const stand = { l: weite('l'), r: weite('r') };
  for (const [name, zeiten] of [['Koerper_Gang', [.1, .35, .6, .85]], ['Koerper_Laufschritt', [.1, .3, .55, .8]], ['Koerper_Sprint', [.2, .7]], ['Koerper_Rolle', [.2, .35, .55, .75]], ['Axt_Hieb', [.35, .6]], ['Axt_Schwer', [.5]], ['Koerper_Landung_Hart', [.3]]] as [string, number[]][]) for (const t of zeiten) {
    stelle(name, t); const jetzt = kanten(); let lang = 0; jetzt.forEach((l, i) => { if (l - ruhe[i]! > .035) lang++; });
    assert(lang / jetzt.length < .004, `${name} ${t}: ${lang} Kanten über 35 mm gezogen`);
    for (const s of ['l', 'r'] as const) { // Stoffring, der im Stand am Knie sitzt. Ein Schnitt durch das gebeugte Knie träfe ab 90 Grad den Oberschenkel.
      const [lo, hi] = weite(s), [lo0, hi0] = stand[s];
      assert(lo > KNIESCHEIBE * Math.cos(beuge(s) / 2), `${name} ${t} ${s}: Kniescheibe nur noch ${(1000 * lo).toFixed(0)} mm vor dem Gelenk, im Stand ${(1000 * lo0).toFixed(0)}`);
      assert(lo + hi < 1.2 * (lo0 + hi0), `${name} ${t} ${s}: Knie bläht auf ${(1000 * lo).toFixed(0)} und ${(1000 * hi).toFixed(0)} mm, im Stand ${(1000 * lo0).toFixed(0)} und ${(1000 * hi0).toFixed(0)}`);
    }
  }
  // Gegenprobe: Hinge der Stoff am Knie zu einem Drittel an der Hüfte, liefe das gebeugte Knie aus der Hose.
  const G = g.attributes.skinIndex!, W = g.attributes.skinWeight!, huefte = m.skeleton.bones.findIndex(b => b.name === 'pelvis');
  for (const i of [...ring.l, ...ring.r]) { const c = [0, 1, 2, 3].reduce((a, b) => W.getComponent(i, b) < W.getComponent(i, a) ? b : a), rest = 1 - W.getComponent(i, c); for (let b = 0; b < 4; b++) W.setComponent(i, b, b === c ? 1 / 3 : W.getComponent(i, b) / rest * 2 / 3); G.setComponent(i, c, huefte); }
  stelle('Koerper_Rolle', .35); assert((['l', 'r'] as const).every(s => weite(s)[0] < KNIESCHEIBE * Math.cos(beuge(s) / 2)), `Gegenprobe: ${(['l', 'r'] as const).map(s => (1000 * weite(s)[0]).toFixed(0)).join(' und ')} mm`);
});

/** In der Studie hängt das Hemd 50 bis 85 mm unter der Jacke hervor. In der bisherigen Kleidung endet es vorn und seitlich darüber. */
test('D1818: Der Hemdsaum schaut rundum unter der Jacke hervor', async () => {
  const miss = async (datei: string) => {
    const { scene, clips } = await ladeHeld('w', false, datei), mixer = new T.AnimationMixer(scene); mixer.clipAction(clips.find(c => c.name === 'Idle')!).play(); mixer.setTime(0); scene.updateMatrixWorld(true); let m: T.SkinnedMesh | undefined;
    scene.traverse(o => { const s = o as T.SkinnedMesh; if (s.isSkinnedMesh && s.geometry.attributes._lage && !s.name.startsWith('Schattenhuelle')) m = s; }); assert(m); m.skeleton.update();
    const L = m.geometry.attributes._lage!, p = new T.Vector3(), jacke = new Array<number>(8).fill(9), hemd = new Array<number>(8).fill(9);
    for (let i = 0; i < L.count; i++) { const l = Math.floor(L.getX(i)); if (l !== 0 && l !== 3) continue; m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld); if (p.y > 1.05 || l === 0 && Math.abs(p.x) > .24) continue; const k = (Math.round(Math.atan2(p.x, .02 - p.z) / (Math.PI / 4)) + 8) % 8, r = l ? hemd : jacke; r[k] = Math.min(r[k]!, p.y); }
    return jacke.map((y, k) => 1000 * (y - hemd[k]!));
  };
  for (const [k, mm] of (await miss(NEU)).entries()) assert(mm > 40 && mm < 95, `${45 * k} Grad: Hemd ${mm.toFixed(0)} mm unter der Jacke`);
  assert((await miss('public' + gestaltPfad(WAHL, false))).filter(mm => mm < 10).length >= 6, 'Gegenprobe');
});
