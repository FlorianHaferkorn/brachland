/** D1818 · Neu geschneiderte Brachgängerin (`?gangkleid=1`): Ärmel und Hosenbein haben die Umfänge der Studie, auch in Bewegung bleibt das Bein ein Bein. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { gangkleidGewaehlt, gestaltPfad } from '../src/spieler/held.js';
import { Klingenarm } from '../src/figur/laufzeit.js';
import { MIT_MASS } from '../src/spieler/koerpermass.js';
import { legeAnHeldHand } from '../src/kampf/waffenhand.js';
import { baueGriff, griffgestalt } from '../src/kampf/griff.js';
import { heldGrenze } from '../tools/figurentor.js';
import { GLIEDER, GROESSE, gangstand, inStudienhaltung, missAermelkontakt, missGlieder, missSchulter, missStandbreiten, stelleGangarme } from '../tools/mess/gliedmass.js';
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

test('D1839: Die freien Arme treffen die Vorder- und Rückansicht der Studie im echten Standclip', async () => {
  const fehler: string[] = [];
  for (const clip of ['Auf_Stand', 'Idle']) {
    const { scene } = await gangstand(NEU, clip);
    const breiten = missStandbreiten(scene);
    assert.deepEqual(breiten.map(m => m.zeile), [130, 160, 190, 220, 250, 280, 300]);
    for (const { zeile, ist, vorn, hinten } of breiten) {
      for (const soll of [vorn, hinten]) if (soll !== undefined && !(Math.abs(ist - soll) <= 20)) {
        fehler.push(`${clip} Z. ${zeile}: ${ist.toFixed(1)} statt ${soll} mm`);
      }
    }
    if (clip === 'Auf_Stand') {
      const rumpf = missStandbreiten(scene, true);
      assert.deepEqual(rumpf.map(m => m.zeile), [155,180,200,220,250]);
      // Vom Arm und der Umhängetasche verdeckte Kanten sind nur
      // angenähert. Den sichtbar eingeschnürten Schnitt von D1839
      // an der freien Taille gegen beide Ansichten absichern.
      for (const { zeile, ist, vorn, hinten } of rumpf) {
        if (process.env.ZEIG) console.log('Rumpf', zeile, ist, vorn, hinten);
        assert(Number.isFinite(ist));
        if (zeile === 200) for (const soll of [vorn, hinten!]) assert(Math.abs(ist-soll) <= 20, 'Taille ' + ist);
      }
    }
    const belegt = await gangstand(NEU, clip, false);
    assert(missStandbreiten(belegt.scene).find(m => m.zeile === 280)!.ist < 599 - 20, 'Gegenprobe ohne Zusatzhaltung');
  }
  assert(!fehler.length, fehler.join('\n'));
});

test('D1841: Der Zwickel hält beide Ärmel im freien Stand aus der Seitenbahn', async () => {
  for (const clip of ['Auf_Stand','Idle']) {
    const { scene } = await gangstand(NEU,clip);
    const { links, rechts } = missAermelkontakt(scene);
    assert(Math.max(links,rechts)<=1, clip+' Durchtritt in mm '+links+' / '+rechts);
  }
});

test('D1845: Freier Stand mit Klinge behält Armweite und Griff, Kampfpose bleibt beim Clip', async () => {
  const { scene, clips } = await ladeHeld('w', false, NEU, true);
  const mixer = new T.AnimationMixer(scene), klinge = new T.Group(), hand = scene.getObjectByName('hand_r')!;
  hand.add(klinge); legeAnHeldHand(klinge);
  const griff = baueGriff(scene, klinge, 'klinge', griffgestalt(gestaltPfad(WAHL, true)) + MIT_MASS);
  assert(griff);
  const arm = new Klingenarm(scene);
  for (const clip of ['Auf_Stand', 'Idle', 'Klinge_Stand']) {
    mixer.stopAllAction(); mixer.clipAction(clips.find(c => c.name === clip)!).play(); mixer.setTime(0);
    const roh = scene.getObjectByName('upperarm_r')!.quaternion.clone();
    arm.vorPose(); stelleGangarme(scene, clip);
    if (clip === 'Klinge_Stand') {
      assert(roh.equals(scene.getObjectByName('upperarm_r')!.quaternion));
      continue;
    }
    arm.vorGriff(); griff.schritt();
    const griffpose = () => [klinge.position.toArray(), klinge.quaternion.toArray(), ...hand.children.map(k => k.quaternion.toArray())];
    const sitz = griffpose(), gelenk = hand.quaternion.clone();
    arm.nachGriff(); scene.updateMatrixWorld(true);
    assert.deepEqual(griffpose(), sitz, 'Klinge oder Finger verrutscht');
    const mitKlinge = missStandbreiten(scene);
    if (process.env.ZEIG) console.log(clip, 'Klinge', mitKlinge.map(m => Math.round(m.ist)).join('/'));
    for (const { zeile, ist, vorn, hinten } of mitKlinge) {
      for (const ziel of [vorn, hinten]) if (ziel !== undefined) assert(Math.abs(ist - ziel) <= 20, clip + ' mit Klinge Z. ' + zeile + ': ' + ist);
    }
    arm.loese(); assert(hand.quaternion.equals(gelenk)); griff.loese();
    assert(scene.getObjectByName('upperarm_r')!.quaternion.equals(roh), 'Armkorrektur ins nächste Bild verschleppt');
  }
});

test('D1839: Gang und Lauf lassen die Füße auf dem Clip, der Oberarm öffnet im Lauf nach D1337', async () => {
  const { scene, clips } = await gangstand(NEU, 'Auf_Stand'), mixer = new T.AnimationMixer(scene);
  const ort = (k: string) => scene.getObjectByName(k)!.getWorldPosition(new T.Vector3());
  for (const name of ['Auf_Gang', 'Auf_Lauf', 'Koerper_Gang', 'Koerper_Laufschritt']) {
    const clip = clips.find(c => c.name === name)!;
    let winkel = 0;
    // Zwölf Phasen decken die zwei Lauf- und drei Gangzyklen gleichmäßig ab.
    const phasen = 12;
    for (let i = 0; i < phasen; i++) {
      mixer.stopAllAction(); mixer.clipAction(clip).play(); mixer.setTime(clip.duration * i / phasen);
      const links = ort('foot_l'), rechts = ort('foot_r');
      stelleGangarme(scene, name);
      assert(links.equals(ort('foot_l')) && rechts.equals(ort('foot_r')), name + ' verändert die Fußbahn');
      for (const [seite, vorzeichen] of [['l', -1], ['r', 1]] as const) {
        const richtung = ort('lowerarm_' + seite).sub(ort('upperarm_' + seite)).normalize();
        winkel += T.MathUtils.radToDeg(Math.asin(vorzeichen * richtung.x)) / (2 * phasen);
      }
    }
    if (name.includes('Lauf')) assert(Math.abs(winkel - 22) <= 5, name + ' öffnet um ' + winkel.toFixed(1) + '°');
  }
});

test('D1818: Ärmel und Hosenbein messen wie in der Studie', async () => {
  for (const e of missGlieder(await inStudienhaltung(id, NEU), stellen)) {
    assert(e.kante <= GRENZE, `${e.name} ${e.seite}: Kante ${(100 * e.kante).toFixed(2)} % der Körpergrösse daneben`);
    assert(Math.abs(e.umfang) <= UMFANG, `${e.name} ${e.seite}: Umfang ${(100 * e.umfang).toFixed(1)} % daneben`);
  }
});

const SCHULTER = GLIEDER.brachgaengerin!.schulter!;
test('D1836: Kragen, Kapuze, Mittelnaht und Tuch treffen die Studie von vorn, seitlich und hinten', async () => {
  const f = await inStudienhaltung(id, NEU), rand = missSchulter(f, SCHULTER);
  const quer = SCHULTER.kapuze.querschnitte.map(([zeile]) => 'Kapuze Z. ' + zeile);
  assert(new Set(quer).size >= 4, 'Mindestens vier Schnitte vom Umschlag bis zur Spitze');
  assert.equal(rand.length, 26 + 2 * quer.length + SCHULTER.profil.kragen.length, 'Umriss, Naht, Profil und Querschnitte');
  assert(Math.abs(f.ort('upperarm_r').distanceTo(f.ort('upperarm_l')) - .306) < .001, 'Schulterachse verändert');
  const daneben = rand.filter(e => !(e.anteil <= GRENZE));
  assert(!daneben.length, daneben.map(e => `${e.name} bei ${e.ist.map(Math.round)}, Studie ${e.soll.map(Math.round)} – ${e.mm.toFixed(1)} mm daneben`).join('\n'));
  for (const name of ['Kragen', 'Tuch vorn', 'Kapuze', 'Tuch hinten', ...quer]) {
    const breite = (feld: 'ist' | 'soll') => SCHULTER.mm * (rand.find(e => e.name === name + ' rechts')![feld][0] - rand.find(e => e.name === name + ' links')![feld][0]);
    assert(Math.abs(breite('ist') - breite('soll')) <= GROESSE * GRENZE, `${name} ist ${breite('ist').toFixed(0)} mm breit, Studie ${breite('soll').toFixed(0)} mm`);
  }
});

test('D1836: Gegenprobe mit Kragen, Tuchbogen und Kapuzenspitze aus D1825', async () => {
  // Gepacktes gangkleid aus 59771ed9. In CI ohne historischen Checkout gelten
  // die auf Bildpunkte gerundeten Messwerte. GANGKLEID_ALT misst die Datei neu.
  const alt = process.env.GANGKLEID_ALT, rand = alt && missSchulter(await inStudienhaltung(id, alt), SCHULTER);
  for (const [name, vorher, soll] of [
    ['Halsausschnitt', [240, 104], SCHULTER.kragen.offen],
    ['Tuch innen rechts', [268, 152], SCHULTER.tuchVorn.innenRechts],
    ['Kapuze Spitze', [927, 170], SCHULTER.kapuze.spitze],
  ] as const) {
    if (rand) assert.deepEqual(rand.find(e => e.name === name)?.ist.map(Math.round), vorher, name);
    assert(Math.hypot(vorher[0] - soll[0], vorher[1] - soll[1]) * SCHULTER.mm > GROESSE * GRENZE, name);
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
  // D1836 · Das Gelenk allein trifft die Ausbuchtung nicht. 45 mm
  // weiter am Unterarm bei gleicher Beugung quer zur Winkelhalbierenden
  // schneiden. Die beiden Schritte des Gangclips liegen eine halbe Periode
  // auseinander. Vorher standen links bis 11 mm mehr Stoff nach außen.
  const gang = clips.find(c => c.name === 'Koerper_Gang')!;
  const rand = (s: 'l' | 'r', t: number) => {
    mixer.stopAllAction(); mixer.clipAction(gang).play(); mixer.setTime(gang.duration * t);
    scene.updateMatrixWorld(true); m!.skeleton.update();
    const ort = (k: string) => scene.getObjectByName(k + '_' + s)!.getWorldPosition(new T.Vector3());
    const ell = ort('lowerarm'), a = ell.clone().sub(ort('upperarm')).normalize(), b = ort('hand').sub(ell).normalize();
    const achse = a.clone().add(b).normalize(), quer = new T.Vector3(0, 0, 1).cross(achse).normalize().multiplyScalar(s === 'r' ? 1 : -1);
    const p = Array.from({ length: n }, (_, i) => g.attributes._saum!.getX(i) > .99 && namen[J.getX(i)]!.endsWith('arm_' + s)
      ? m!.getVertexPosition(i, new T.Vector3()).applyMatrix4(m!.matrixWorld).sub(ell) : null);
    let weit = -Infinity;
    for (let i = 0; i < I.count; i++) {
      const u = p[I.getX(i)], w = p[I.getX(i % 3 === 2 ? i - 2 : i + 1)];
      if (!u || !w) continue;
      const x = u.dot(achse) - .045, y = w.dot(achse) - .045;
      if (x*y < 0) weit = Math.max(weit, u.clone().lerp(w, x/(x-y)).dot(quer));
    }
    return { mm: 1000*weit, grad: T.MathUtils.radToDeg(a.angleTo(b)) };
  };
  for (const t of [.25, .30, .75, .80]) {
    const l = rand('l', t), r = rand('r', (t + .5) % 1);
    assert(Math.abs(l.grad - r.grad) < 1, 'Beugung ungleich');
    assert(Math.abs(l.mm - r.mm) <= 2 * SCHULTER.mm, `Außenrand im Gang ${t}: links ${l.mm.toFixed(1)}, rechts ${r.mm.toFixed(1)} mm`);
  }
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

/** D1836 · Das gemeinsame Blatt muss auch nach dem Packen durchgehend
 * verbunden sein. Die Kappnaht ist ein eigenes Band auf der Außenseite. */
test('D1836: Umschlag und Sack bleiben in den acht Bewegungen ein Stück', async () => {
  const { scene, clips } = await ladeHeld('w', false, NEU), mixer = new T.AnimationMixer(scene);
  let m: T.SkinnedMesh | undefined;
  scene.traverse(o => { const s = o as T.SkinnedMesh; if (s.isSkinnedMesh && s.geometry.attributes._saum) m = s; });
  assert(m);
  const { uv, _lage } = m.geometry.attributes, I = m.geometry.index!;
  const blatt = (i: number) => !_lage.getX(i) && uv.getX(i) * .15 > 4 && uv.getX(i) * .15 < 5;
  const nachbarn = new Map<number, Set<number>>();
  // Beim Umlegen beginnt die UV-Karte an einigen Stellen neu. Die
  // geometrische Naht zählt als verbunden, wenn der Ort in jeder Pose hält.
  const orte = new Map<string, number>(), pos = m.geometry.attributes.position;
  const verbinde = (a: number, b: number) => {
    if (!nachbarn.has(a)) nachbarn.set(a, new Set());
    nachbarn.get(a)!.add(b);
  };
  for (let j = 0; j < I.count; j++) {
    const a = I.getX(j), b = I.getX(j % 3 === 2 ? j - 2 : j + 1);
    if (!blatt(a) || !blatt(b)) continue;
    verbinde(a, b); verbinde(b, a);
    const k = [pos.getX(a), pos.getY(a), pos.getZ(a)].join(',');
    const gleich = orte.get(k);
    if (gleich === undefined) orte.set(k, a);
    else if (gleich !== a) { verbinde(a, gleich); verbinde(gleich, a); }
  }
  const start = [...nachbarn.keys()].find(i => uv.getX(i) * .15 > 4.81);
  assert(start !== undefined, 'Vordere Öffnung fehlt');
  const verbunden = new Set([start]);
  for (const i of verbunden) for (const j of nachbarn.get(i)!) verbunden.add(j);
  assert.equal(verbunden.size, nachbarn.size);
  assert([...verbunden].some(i => Math.abs(uv.getX(i) * .15 - 4.5) < .02 && uv.getY(i) * .15 > .18), 'Spitze fehlt');
  const ort = new Map([...verbunden].map(i => [i, new T.Vector3()]));
  const laengen = (name: string, t: number) => {
    const c = clips.find(c => c.name === name)!;
    mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(t * c.duration); scene.updateMatrixWorld(true);
    for (const [i, p] of ort) m!.getVertexPosition(i, p).applyMatrix4(m!.matrixWorld);
    const l: number[] = [];
    for (const [i, ring] of nachbarn) for (const j of ring) l.push(ort.get(i)!.distanceTo(ort.get(j)!));
    return l;
  };
  const vorher = laengen('Idle', 0);
  // Die Kapuze ist am Rumpf befestigt. Die 1-mm-Grenze lässt Rundung beim Packen zu.
  for (const name of ['Koerper_Gang', 'Koerper_Laufschritt', 'Koerper_Sprint', 'Koerper_Rolle', 'Koerper_Landung_Hart', 'Axt_Hieb', 'Axt_Quer', 'Axt_Schwer']) {
    for (let i = 0; i <= 10; i++) assert(laengen(name, i / 10).every((l, j) => Math.abs(l - vorher[j]) < .001), name + ' bei ' + i / 10);
  }
});
