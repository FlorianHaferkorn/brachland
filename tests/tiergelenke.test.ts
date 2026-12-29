/**
 * D762–D764: Tiere mit Gelenken, die das Spiel ausliefert — Flussvater am Wehr, Myzelmolch und K7-Wolf.
 * Geprüft wird das verformte Netz, nicht das Skelett: Bodenlage, stehende Füsse, geschlossener Kiefer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, Box3, DoubleSide, FrontSide, Ray, Vector3, type AnimationClip, type BufferGeometry, type Material, type MeshStandardMaterial, type Object3D, type SkinnedMesh } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { lade } from './tierlader.js';

const netze = (s: Object3D) => { const l: SkinnedMesh[] = []; s.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh) l.push(o as SkinnedMesh); }); return l; };
function stelle(s: Object3D, clips: AnimationClip[], name: string) {
  const mixer = new AnimationMixer(s), clip = clips.find(c => c.name === name);
  assert(clip, 'Clip fehlt: ' + name);
  mixer.clipAction(clip).play();
  return { dauer: clip.duration, bei(t: number) { mixer.setTime(t); s.updateMatrixWorld(true); }, ende() { mixer.stopAllAction(); } };
}
function huelle(liste: SkinnedMesh[], schritt = 3) {
  const h = new Box3(), v = new Vector3();
  for (const n of liste) for (let i = 0; i < n.geometry.attributes.position.count; i += schritt) h.expandByPoint(n.getVertexPosition(i, v).applyMatrix4(n.matrixWorld));
  return h;
}

for (const fein of [false, true]) test(`Myzelmolch${fein ? ', feine Fassung' : ''}: Füsse stehen im Gang, der Körper bleibt über dem Boden, der Kiefer schliesst`, async () => {
  const { scene, animations, parser } = await lade(fein ? 'myzelmolch-fein' : 'myzelmolch-gelenk');
  const alle = netze(scene), { schrittlaenge } = parser.json.extras ?? parser.json.asset?.extras ?? {};
  assert.deepEqual(alle.map(n => n.name).sort(), ['Augen', 'Befall', 'Befall_fern', 'Koerper', 'Koerper_fern']);
  const dreiecke = (fern: boolean) => alle.filter(n => n.name.endsWith('_fern') === fern).reduce((s, n) => s + n.geometry.index!.count / 3, 0);
  assert(dreiecke(false) < 45000); assert(dreiecke(true) < 6500);
  assert.equal(schrittlaenge, .36);
  const gang = stelle(scene, animations, 'Walk'), tempo = schrittlaenge / gang.dauer, ort = new Vector3();
  const stand = { hl: 0, vr: .06, hr: .5, vl: .56 };
  for (const [bein, start] of Object.entries(stand)) {
    const fuss = scene.getObjectByName('Fuss_' + bein)!, werte: number[] = [];
    for (let i = 0; i <= 20; i++) {
      const anteil = .03 + .64 * i / 20, t = ((start + anteil) % 1) * gang.dauer;
      gang.bei(t); fuss.getWorldPosition(ort);
      werte.push(ort.z - anteil * gang.dauer * tempo);
    }
    assert(Math.max(...werte) - Math.min(...werte) < .012, `${bein} rutscht ${((Math.max(...werte) - Math.min(...werte)) * 1000).toFixed(1)} mm`);
  }
  gang.ende();
  const koerper = alle.filter(n => n.name === 'Koerper');
  for (const c of animations) {
    const p = stelle(scene, animations, c.name);
    for (let i = 0; i <= 8; i++) { p.bei(p.dauer * i / 8 * .999); const u = huelle(koerper).min.y; assert(u > -.03 && u < .03, `${c.name} ${i}: tiefster Punkt ${u.toFixed(3)} m`); }
    p.ende();
  }
});

for (const fein of [false, true]) test(`Myzelmolch im Spiel${fein ? ', feine Fassung' : ''}: Füsse stehen bei jedem Tempo, der Kampf führt die Clips`, async () => {
  const { baueMolch, molchTat, MOLCH_ALT, MOLCH_FEIN } = await import('../src/world/molch-bewegung.js');
  const modell = await lade(fein ? 'myzelmolch-fein' : 'myzelmolch-gelenk');
  for (const tempo of [.5, 1.1]) for (const skala of [1, 1.4]) {
    const molch = baueMolch(modell, x => x * .05, true, fein ? MOLCH_FEIN : MOLCH_ALT), lauf = { x: 0, y: 0, z: 0, kurs: 0 }, dt = 1 / 100, ort = new Vector3();
    const fuesse = ['hl', 'hr', 'vl', 'vr'].map(n => ({ k: molch.objekt.getObjectByName('Fuss_' + n)!, vor: null as Vector3 | null, stand: 0, rutsch: 0 }));
    for (let i = 0; i < 260; i++) {
      lauf.z -= tempo * dt; molch.zeichne(lauf, dt, undefined, 0, skala); molch.objekt.updateMatrixWorld(true);
      if (i < 60) continue;
      const tief = fuesse.map(f => molch.objekt.worldToLocal(f.k.getWorldPosition(ort)).y);
      fuesse.forEach((f, k) => {
        const p = f.k.getWorldPosition(new Vector3());
        if (f.vor && tief[k] < .0455) { f.stand++; f.rutsch += Math.hypot(p.x - f.vor.x, p.z - f.vor.z); }
        f.vor = p;
      });
    }
    for (const f of fuesse) { assert(f.stand > 80); assert(f.rutsch / (f.stand * dt) < tempo * .12, `${tempo} m/s: ${(f.rutsch / (f.stand * dt)).toFixed(3)} m/s Rutschen`); }
    molch.loese();
  }
  const schlag = { vorlauf: .55, aktiv: .12, erholung: 1.05 } as never;
  const bei = (phase: string, zeit: number, ausgang?: string) => molchTat({ phase, zeit, schlag, ausgang } as never, 'Left');
  assert.deepEqual(bei('bereit', 1), [undefined, 0]);
  assert.equal(bei('vorlauf', .55)[1], bei('aktiv', 0)[1]);
  assert.equal(bei('aktiv', .12)[1], bei('erholung', 0)[1]);
  assert.deepEqual(bei('erholung', 9), ['Attack', 1]);
  assert.equal(bei('gefallen', 1)[0], 'Death');
  assert.equal(bei('gefallen', 1, 'gereinigt')[0], undefined);
});

for (const fein of [false, true]) test(`K7-Wolf${fein ? ', feine Fassung' : ''}: Pfoten stehen im Schritt, der Körper bleibt über dem Boden, Befall und Fernstufe schalten`, async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js');
  const { WOLF_K7, WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), art = fein ? WOLF_K7_FEIN : WOLF_K7;
  const modell = await lade(fein ? 'k7-wolf-fein' : 'k7-wolf-gelenk'), alle = netze(modell.scene);
  const dreiecke = (fern: boolean) => alle.filter(n => n.name.endsWith('_fern') === fern).reduce((s, n) => s + n.geometry.index!.count / 3, 0);
  assert(dreiecke(false) < (fein ? 58000 : 40000), String(dreiecke(false))); assert(dreiecke(true) < 5000, String(dreiecke(true)));
  for (const c of modell.animations) {
    const p = stelle(modell.scene, modell.animations, c.name);
    for (let i = 0; i <= 8; i++) { p.bei(p.dauer * i / 8 * .999); const u = huelle(alle.filter(n => n.name === 'Fell'), 5).min.y; assert(u > -.09, `${c.name} ${i}: tiefster Punkt ${u.toFixed(3)} m`); }
    p.ende();
  }
  const dt = 1 / 100, ort = new Vector3();
  for (const tempo of [.6, 1.4, -.8]) {   // negativ: rückwärts, den Blick nach vorn (D844)
    const wolf = baueGelenktier(art, modell, () => 0), lauf = { x: 0, y: 0, z: 0, kurs: 0 };
    const pfoten = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => ({ k: wolf.objekt.getObjectByName(n)!, vor: null as Vector3 | null, stand: 0, rutsch: 0 }));
    for (let i = 0; i < 400; i++) {
      lauf.z -= tempo * dt; wolf.zeichne(lauf, dt); wolf.objekt.updateMatrixWorld(true);
      if (i < 60) continue;
      for (const f of pfoten) { const p = f.k.getWorldPosition(ort).clone(); if (f.vor && p.y < .04) { f.stand++; f.rutsch += Math.hypot(p.x - f.vor.x, p.z - f.vor.z); } f.vor = p; }
    }
    for (const f of pfoten) { assert(f.stand > 120, f.k.name); assert(f.rutsch / (f.stand * dt) < Math.abs(tempo) * .12, `${f.k.name} bei ${tempo} m/s: ${(f.rutsch / (f.stand * dt)).toFixed(3)} m/s Rutschen`); }
    const sichtbar = () => netze(wolf.objekt).filter(n => n.visible && n.name !== 'Befallbruch').map(n => n.name).sort();
    assert.deepEqual(sichtbar(), ['Befall', ...art.koerper].sort());
    wolf.setzeBefall(false); if (fein) for (let i = 0; i < 170; i++) wolf.zeichne(lauf, dt);   // D845: fein fällt der Befall beim Schütteln ab
    assert.deepEqual(sichtbar(), [...art.koerper].sort());
    wolf.setzeAbstand(30); assert.deepEqual(sichtbar(), ['Fell_fern']);
    wolf.setzeBefall(true); assert.deepEqual(sichtbar(), ['Befall_fern', 'Fell_fern']);
    wolf.loese();
  }
  if (!fein) return;
  // D841: Dreiecke gegen ihre Normalen gewickelt werden doppelseitig falsch beleuchtet, einseitig fehlen sie ganz.
  for (const n of alle.filter(x => /^(Haare|Glanz|Befall)$/.test(x.name))) {
    const g = n.geometry, I = g.index!.array, P = (i: number) => new Vector3().fromBufferAttribute(g.attributes.position, i), N = (i: number) => new Vector3().fromBufferAttribute(g.attributes.normal, i); let falsch = 0;
    for (let t = 0; t < I.length; t += 3) { const [p, q, r] = [I[t], I[t + 1], I[t + 2]], A = P(p); if (P(q).sub(A).cross(P(r).sub(A)).dot(N(p).add(N(q)).add(N(r))) < 0) falsch++; }
    assert(falsch < I.length / 3 * .005, `${n.name}: ${falsch} von ${I.length / 3} verkehrt gewickelt`);
  }
  // D841: Krank lauert er mit dem Kopf unter der Rückenlinie, geheilt richtet er sich auf. Die Pfoten stehen dabei still.
  const wolf = baueGelenktier(art, modell, () => 0), steh = { x: 0, y: 0, z: 0, kurs: 0 }, h = (n: string) => wolf.objekt.getObjectByName(n)!.getWorldPosition(new Vector3());
  const warte = (s: number, je?: () => void) => { for (let i = 0; i < s / dt; i++) { wolf.zeichne(steh, dt); wolf.objekt.updateMatrixWorld(true); je?.(); } };
  warte(1); const vor = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(h); let weit = 0, kopf = 0;
  warte(3.4, () => { ['FFL', 'FFR', 'FFBL', 'FFBR'].forEach((n, i) => { weit = Math.max(weit, h(n).distanceTo(vor[i])); }); kopf = Math.max(kopf, h('Head').y); });
  assert(weit < .004, `Pfoten wandern im Lauern ${weit.toFixed(4)} m`); assert(kopf < h('Torso').y - .02, `Kopf ${kopf.toFixed(2)} m`);
  assert(Math.abs(vor[0].x - vor[1].x) > .38, 'vorn breit gestellt');
  // Erst schüttelt er sich, dann steht er auf; dabei schaut er sich um und senkt die Nase, deshalb zählt der höchste Stand.
  wolf.setzeBefall(false); warte(2); let heil = 0; warte(3, () => { heil = Math.max(heil, h('Head').y); }); assert(heil > kopf + .15, `geheilt hebt er den Kopf: ${heil.toFixed(2)} statt ${kopf.toFixed(2)} m`); wolf.loese();
});

for (const fein of [false, true]) test(`Flussvater${fein ? ', feine Fassung' : ''}: alle Lagen bleiben in Metern, Blick nach −Z, Clips bewegen das Netz`, async () => {
  const { WEHRCLIP } = await import('../src/scenes/Flussvater.js');
  const { scene, animations } = await lade(fein ? 'flussvater-fein' : 'flussvater-wehr');
  const alle = netze(scene), v = new Vector3();
  assert(alle.length <= 5);
  assert(alle.reduce((s, n) => s + n.geometry.index!.count / 3, 0) <= 65000);
  const augen = alle.find(n => n.name === 'Augen')!;
  for (const name of Object.values(WEHRCLIP)) {
    const p = stelle(scene, animations, name), spur: Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      p.bei(p.dauer * i / 6 * .999);
      const h = huelle(alle, 9), g = h.getSize(new Vector3());
      // D843: 8,8 m ohne Barteln, so gross wie neben dem Mann in der Studie; die alte Fassung misst rund 6 m.
      // D1313: Die Bögen der feinen Fassung sind höher und breiter, wie in Studie 02.
      assert(fein ? g.z > 8 && g.z < 9.4 && g.y < 4.6 && g.x < 6.6 : g.z > 5 && g.z < 7.5 && g.y < 4.2 && g.x < 5.5, `${name}: ${g.toArray().map(x => x.toFixed(2)).join(' × ')} m`);
      // Der Ursprung liegt 1,1 m über dem Bett (`REGENT_WASSERHOEHE` in der Szene).
      assert(h.min.y > -1.1, `${name}: ${h.min.y.toFixed(2)} m, unter dem Flussbett`);
      // D843: Der Bach ist 0,85 m tief. Ein Wels liegt darin auf, er schwebt nicht darüber.
      if (fein) assert(h.min.y < -1, `${name}: ${h.min.y.toFixed(2)} m, über dem Bett`);
      assert(augen.getVertexPosition(0, v).applyMatrix4(augen.matrixWorld).z < -1.8, name + ': Kopf vorn');
      spur.push(alle.find(n => n.name.startsWith(fein ? 'Befall' : 'Filter'))!.getVertexPosition(900, new Vector3()));
    }
    assert(spur.some(s => s.distanceTo(spur[0]) > .003), name + ' steht still');
    p.ende();
  }
});

test('K7-Wolf, D953: wolfwild übernimmt Schritt und Weite nur am feinen Tier', async () => {
  const { WOLF_K7, WOLF_K7_FEIN, wolfImSpiel } = await import('../src/world/wolf-bewegung.js');
  assert.equal(wolfImSpiel(false, true), WOLF_K7);
  assert.equal(wolfImSpiel(true, false), WOLF_K7_FEIN);
  const g = wolfImSpiel(true, true).gaenge!;
  assert.deepEqual(g.krank[0], { clip: 'Walk', ab: 0, weite: 1.04 });
  assert.equal(WOLF_K7_FEIN.gaenge!.krank[0].clip, 'Wachgang');
  assert.deepEqual(g.krank.slice(1), WOLF_K7_FEIN.gaenge!.krank.slice(1));
  assert.equal(g.rueck, WOLF_K7_FEIN.gaenge!.rueck);
});

test('K7-Wolf, D845: krank eine Maschine, gesund ein Tier, vor der Magd drei kleine Schritte', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), { baueZurueckweichen, WOLF_WEICHT } = await import('../src/world/zurueckweichen.js');
  const modell = await lade('k7-wolf-fein'), dt = 1 / 100, PFOTEN = ['FFL', 'FFR', 'FFBL', 'FFBR'];
  const neu = (krank: boolean) => { const w = baueGelenktier(WOLF_K7_FEIN, modell, () => 0, krank), l = { x: 0, y: 0, z: 0, kurs: 0 }; return { w, l, ort: (n: string) => w.objekt.getObjectByName(n)!.getWorldPosition(new Vector3()), tick() { w.zeichne(l, dt); w.objekt.updateMatrixWorld(true); } }; };
  // Pfoten stehen: im Wachgang, im langsamen und vollen Schritt, im Trab bis 4,2 m/s, rückwärts.
  for (const [krank, tempo] of [[true, 1.4], [false, .5], [false, 1.4], [false, 1.8], [false, 2.6], [false, 4.2], [false, -.5]] as const) {
    const t = neu(krank), p = PFOTEN.map(n => ({ n, vor: null as Vector3 | null, stand: 0, rutsch: 0 }));
    for (let i = 0; i < 500; i++) { t.l.z -= tempo * dt; t.tick(); if (i < 100) continue; for (const f of p) { const q = t.ort(f.n); if (f.vor && q.y < .040 && f.vor.y < .040) { f.stand++; f.rutsch += Math.hypot(q.x - f.vor.x, q.z - f.vor.z); } f.vor = q; } }
    for (const f of p) { assert(f.stand > 90, `${f.n} ${tempo}: ${f.stand}`); const r = f.rutsch / (f.stand * dt); assert(r < Math.abs(tempo) * .15, `${f.n} ${krank ? 'krank' : 'gesund'} ${tempo} m/s: rutscht ${r.toFixed(3)} m/s`); } t.w.loese();
  }
  // Wachgang: Der Kopf liegt fest, jeder Umlauf ist gleich. Gesund schwingt er und schaut sich um, nie zweimal gleich.
  const kopfweg = (krank: boolean) => { const t = neu(krank), hoch: number[] = [], seit: number[] = []; let tief = 9; for (let i = 0; i < 3000; i++) { t.l.z -= 1.4 * dt; t.tick(); if (i < 100) continue; const k = t.ort('Head'); hoch.push(k.y); seit.push(k.x); tief = Math.min(tief, k.y); } t.w.loese(); const spanne = (a: number[]) => Math.max(...a) - Math.min(...a); return { hoch: spanne(hoch), seit: spanne(seit), tief }; };
  const maschine = kopfweg(true), tier = kopfweg(false);
  assert(maschine.hoch < .004 && maschine.seit < .004, JSON.stringify(maschine)); assert(tier.hoch > .35 && tier.seit > .15, JSON.stringify(tier)); assert(tier.tief > .22 && tier.tief < .5, `Kopf ${tier.tief.toFixed(2)} m über dem Boden`);
  // Pfotenhalt: Beim Anhalten, auf dem Wachkreis (4 m) und beim Drehen im Stand bleibt jede stehende Pfote, wo sie ist, und der Lauf reisst nicht ab.
  for (const [name, krank, grenze, tu] of [
    ['Halt aus vollem Schritt', false, .04, (l, i) => { if (i < 400) l.z -= 1.4 * dt; }],
    ['Wachkreis', true, .02, l => { l.kurs += 1.4 * dt / 4; l.x -= Math.sin(l.kurs) * 1.4 * dt; l.z -= Math.cos(l.kurs) * 1.4 * dt; }],
    ['Drehen um 90°', false, .04, (l, i) => { if (i >= 400 && i < 490) l.kurs += Math.PI / 180; }],
  ] as [string, boolean, number, (l: { x: number; z: number; kurs: number }, i: number) => void][]) {
    const t = neu(krank), vor = new Map<string, Vector3>(), weg = new Map<string, number>(); let kurz = 9, lang = 0;
    for (let i = 0; i < 750; i++) { tu(t.l, i); t.tick(); for (const n of PFOTEN) { const q = t.ort(n), a = vor.get(n); assert(q.y > .02, `${name}: ${n} im Boden`); if (i >= 400 && a && a.y < .040 && q.y < .040) weg.set(n, (weg.get(n) ?? 0) + Math.hypot(q.x - a.x, q.z - a.z)); vor.set(n, q); } if (i > 60) { const d = t.ort('FrontLowerLegL').distanceTo(t.ort('IKFrontLegL')); kurz = Math.min(kurz, d); lang = Math.max(lang, d); } }
    for (const [n, w] of weg) assert(w < grenze, `${name}: ${n} gleitet ${(w * 100).toFixed(1)} cm`); assert(lang - kurz < .03, `${name}: Lauf ${kurz.toFixed(3)} bis ${lang.toFixed(3)} m`); t.w.loese();
  }
  // Schnuppern: Die Schnauze kommt dicht an den Boden, aber nicht hinein, im Stehen wie im Schritt.
  for (const tempo of [0, 1.4]) { const t = neu(false), fell = netze(t.w.objekt).find(n => n.name === 'Fell')!, k = fell.skeleton.bones.indexOf(t.w.objekt.getObjectByName('Head') as never), g = fell.geometry.attributes, v = new Vector3(), ecken = Array.from({ length: g.position.count }, (_, i) => i).filter(i => g.skinIndex.getX(i) === k && g.skinWeight.getX(i) > .9); let tief = 9; assert(ecken.length > 200);
    for (let i = 0; i < 4000; i++) { t.l.z -= tempo * dt; if (i % 20) { t.w.zeichne(t.l, dt); continue; } t.tick(); if (t.ort('Head').y < .5) for (const e of ecken) tief = Math.min(tief, fell.getVertexPosition(e, v).applyMatrix4(fell.matrixWorld).y); } assert(tief > -.02 && tief < .12, `${tempo} m/s: Schnauze ${tief.toFixed(3)} m`); t.w.loese(); }
  // Er sieht hin und geht weiter: Der Kopf zeigt auf das Ziel, die Pfoten merken nichts davon.
  { const t = neu(true), o = neu(true), ziel = { x: 4, y: 1.5, z: 0 }; for (let i = 0; i < 200; i++) { ziel.z = t.l.z - 4; t.w.setzeBlick(ziel); for (const q of [t, o]) { q.l.z -= 1.4 * dt; q.tick(); } } const k = t.ort('Neck3'), v = t.ort('Head').sub(k), g = o.ort('Head').sub(o.ort('Neck3')); assert(Math.atan2(v.x, -v.z) - Math.atan2(g.x, -g.z) > .6, `Blick ${Math.atan2(v.x, -v.z)}`); for (const n of PFOTEN) assert(t.ort(n).distanceTo(o.ort(n)) < 1e-6); t.w.loese(); o.w.loese(); }
  // Ansage: Bis 0,5 s sinkt die Schnauze zurück und hält still, dann stösst sie in 0,1 s vor. Der Haken steht, die Vorderläufe des Aufbäumens hängen.
  const tat = (clip: string, zeit: number, wer: string) => { const t = neu(true); for (let i = 0; i < 40; i++) { t.w.zeichne(t.l, dt, clip, zeit); } t.w.objekt.updateMatrixWorld(true); const p = t.ort(wer); t.w.loese(); return p; }, B = 1.3;
  const kopf = [0, .26, .48, .6].map(z => tat('Biss', z / B, 'Head')); assert(kopf[0].y - kopf[1].y > .15 && kopf[1].distanceTo(kopf[2]) < .04 && kopf[2].z - kopf[3].z > .25, kopf.map(k => k.toArray().map(x => x.toFixed(2))).join(' | '));
  assert(tat('Haken', 1 / 2.5, 'FFR').y - tat('Lauern', 0, 'FFR').y > .08); assert(tat('Haken', .8 / 2.5, 'Head').distanceTo(tat('Haken', 1.6 / 2.5, 'Head')) < .02);
  assert(tat('Aufbaeumen', .5 / 1.2, 'FFL').y > .3 && tat('Aufbaeumen', .5 / 1.2, 'FFR').y > .3); assert(tat('Aufbaeumen', .5 / 1.2, 'FFBL').distanceTo(tat('Aufbaeumen', 0, 'FFBL')) < .02);
  // Vor der Magd: drei Schritte, zusammen 0,9 m, zwischen den Schritten stehen alle vier Pfoten, der Kopf bleibt unter der Rückenlinie und auf sie gerichtet.
  { const t = neu(false), r = baueZurueckweichen(WOLF_WEICHT), magd = { x: 0, z: -4 }; let halte = 0, ging = false; for (let i = 0; i < 420; i++) { const z = t.l.z; t.w.setzeScheu(r.rueck(t.l, magd, dt)); t.w.setzeBlick(magd); t.tick(); const geht = t.l.z !== z; if (ging && !geht) halte++; ging = geht; } assert.equal(halte, 3); assert(Math.abs(t.l.z - .9) < .01, String(t.l.z)); assert(t.ort('Head').y < t.ort('Torso').y); for (const n of PFOTEN) assert(t.ort(n).y < .045, n); t.w.loese(); }
  // Reinigung: Der Befall wird beim Schütteln weniger und ist danach weg; die Vorlage der anderen Wölfe bleibt ganz.
  { const t = neu(true), netz = () => netze(t.w.objekt).find(n => n.name === 'Befall')!, voll = netz().geometry.index!.count; t.tick(); t.w.setzeBefall(false); const rest: number[] = []; for (let i = 0; i < 170; i++) { t.tick(); if (netz().visible) rest.push(Math.min(voll, netz().geometry.drawRange.count)); } assert(rest.length > 80 && rest[0] === voll && rest.at(-1)! < voll * .05 && rest.every((x, i) => !i || x <= rest[i - 1]), `${rest.length} ${rest[0]} ${rest.at(-1)}`); assert.equal(netz().visible, false); assert.equal(netze(modell.scene).find(n => n.name === 'Befall')!.geometry.drawRange.count, Infinity); t.w.loese(); }
});

test('K7-Wolf, D846: Hinken ist am Kopf und am kranken Lauf ablesbar, nach dem Zusammenbruch steht er ab 1,25 s', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
  const hinken = stelle(scene, animations, 'Hinken'), N = 60, weite = .6, stand: Record<string, number> = {}, bilder: { kopf: number; krank: boolean; gesund: boolean }[] = [];
  assert(Math.abs(weite / hinken.dauer - .7) < .01, 'Tempo'); let vor: Record<string, Vector3> | null = null; const gleiten: Record<string, number> = {};
  for (let i = 0; i <= N; i++) {
    hinken.bei(hinken.dauer * i / N * .9999); const p = Object.fromEntries(['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => [n, ort(n)])), unten = (n: string) => p[n].y < (n === 'FFL' ? .058 : .044);
    for (const n in p) if (unten(n)) { stand[n] = (stand[n] ?? 0) + 1 / (N + 1); if (vor && vor[n].y < (n === 'FFL' ? .058 : .044)) gleiten[n] = (gleiten[n] ?? 0) + p[n].z - vor[n].z - weite / N; }
    bilder.push({ kopf: ort('Head').y, krank: unten('FFL'), gesund: unten('FFR') }); vor = p;
  }
  assert(stand.FFL < .42 && stand.FFR > .7, `Stand krank ${stand.FFL.toFixed(2)}, gesund ${stand.FFR.toFixed(2)}`); assert(bilder.every(b => b.krank || b.gesund), 'vorn trägt immer ein Lauf');
  for (const n in gleiten) assert(Math.abs(gleiten[n]) < .03, `${n} gleitet ${(gleiten[n] * 1000).toFixed(0)} mm je Schritt`);
  // Stützbeinlahmheit: Der Kopf fällt, wenn der gesunde Lauf allein trägt, und geht hoch, wenn der kranke auftritt.
  const mittel = (l: typeof bilder) => l.reduce((s, b) => s + b.kopf, 0) / l.length, hoch = mittel(bilder.filter(b => b.krank && !b.gesund)), tief = mittel(bilder.filter(b => b.gesund && !b.krank)), hub = Math.max(...bilder.map(b => b.kopf)) - Math.min(...bilder.map(b => b.kopf));
  assert(hoch - tief > .10 && hub > .15 && hub < .26, `hoch ${hoch.toFixed(2)}, tief ${tief.toFixed(2)}, Hub ${hub.toFixed(2)}`); hinken.ende();
  const zus = stelle(scene, animations, 'Zusammenbruch'), schulter = (t: number) => { zus.bei(t); return (ort('FrontUpperLegL').y + ort('FrontUpperLegR').y) / 2; };
  assert(Math.abs(zus.dauer - 1.4) < .01); const steht = schulter(0); assert(steht - schulter(.4) > .25, 'die Brust schlägt auf'); assert(schulter(.70) - schulter(.4) > .05 && schulter(.70) - schulter(.85) > .04, 'der erste Versuch misslingt');
  for (const t of [1.25, 1.3, 1.39]) assert(steht - schulter(t) < .04, `bei ${t} s steht er`); zus.bei(.4); for (const n of netze(scene)) assert(huelle([n], 3).min.y > (/Haare|_fern/.test(n.name) ? -.06 : -.03), n.name + ' steckt im Boden');
});

test('K7-Wolf, D847: beide Augen schauen nach vorn, höchstens 40° zur Seite, und stehen gleich', async () => {
  const { scene } = await lade('k7-wolf-fein'), fell = netze(scene).find(n => n.name === 'Fell')!, { position: P, normal: N } = fell.geometry.attributes, p = new Vector3(), n = new Vector3();
  const winkel = [-1, 1].map(s => {
    const mitte = new Vector3(s * .0555, .916, -.985), summe = new Vector3(); let k = 0;
    for (let i = 0; i < P.count; i++) if (p.fromBufferAttribute(P, i).distanceTo(mitte) < .010) { k++; summe.add(n.fromBufferAttribute(N, i)); }
    assert(k > 40, `Auge ${s}: ${k} Ecken`); return Math.atan2(s * summe.x, -summe.z) * 180 / Math.PI;
  });
  for (const w of winkel) assert(w > 15 && w < 40, `Auge schaut ${w.toFixed(0)}° zur Seite`);
  assert(Math.abs(winkel[0] - winkel[1]) < 8, `schief: ${winkel.map(w => w.toFixed(0)).join('° und ')}°`);
});

test('K7-Wolf, D848: beim Reinigen bricht der Befall ab, fällt mit 9,81 m/s², bleibt liegen, wenn der Wolf geht, und verschwindet dann', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js');
  const boden = (x: number) => 20 + x * .1, wolf = baueGelenktier(WOLF_K7_FEIN, await lade('k7-wolf-fein'), boden), l = { x: 0, y: 20, z: 0, kurs: 0 }, dt = 1 / 100, v = new Vector3(), m = new Vector3();
  const bruch = () => wolf.objekt.getObjectByName('Befallbruch') as SkinnedMesh | undefined, lauf = (s: number, tempo = 0) => { for (let i = 0; i < s / dt; i++) { l.z -= tempo * dt; wolf.zeichne(l, dt); wolf.objekt.updateMatrixWorld(true); } };
  /** Ecken der Brocken in Weltmassen: höchste und tiefste Lage über dem Hang, Mitte, Zahl. */
  const lage = () => { const b = bruch()!, g = b.geometry, I = g.index!; b.skeleton.update(); let tief = 9, hoch = -9, k = 0; m.set(0, 0, 0); for (let i = g.drawRange.start; i < g.drawRange.start + g.drawRange.count; i += 5) { b.getVertexPosition(I.getX(i), v).applyMatrix4(b.matrixWorld); const h = v.y - boden(v.x); tief = Math.min(tief, h); hoch = Math.max(hoch, h); m.add(v); k++; } return { tief, hoch, mitte: m.clone().divideScalar(k || 1), k }; };
  lauf(1); assert(!bruch(), 'krank liegt nichts am Boden'); wolf.setzeBefall(false);
  lauf(.34); let vor = -1, dv: number[] = []; const ein = () => bruch()?.skeleton.bones.findLast(k => k.matrixWorld.elements[0] !== 0)?.matrixWorld.elements[13];
  const erst: number[] = []; for (let i = 0; i < 12; i++) { lauf(dt); const y = ein(); if (y !== undefined) erst.push(y); }
  for (let i = 1; i < erst.length; i++) { const w = (erst[i] - erst[i - 1]) / dt; if (vor !== -1) dv.push((w - vor) / dt); vor = w; }
  assert(dv.length > 5 && dv.every(x => Math.abs(x + 9.81) < .3), `Fallbeschleunigung ${dv.map(x => x.toFixed(1)).join(' ')}`);
  lauf(2.6); const liegt = lage(); assert(liegt.k > 5000, `${liegt.k} Ecken geprüft`);
  /* D1050: Mit den breiten Häuten liegt der Haufen 1 cm höher als mit den Faserbüscheln. */ assert(liegt.tief > -.08 && liegt.hoch < .30, `liegt zwischen ${liegt.tief.toFixed(2)} und ${liegt.hoch.toFixed(2)} m über dem Hang`);
  assert(!netze(wolf.objekt).find(n => n.name === 'Befall')!.visible, 'am Wolf haftet nichts mehr');
  // D970: Jeder Brocken liegt mit seiner tiefsten Ecke auf. Vorher schwebten dicke Klumpen bis 6 cm über dem Hang.
  { const b = bruch()!, g = b.geometry, I = g.index!, fuss = new Map<number, number>(); b.skeleton.update(); for (let i = g.drawRange.start; i < g.drawRange.start + g.drawRange.count; i++) { const e = I.getX(i), k = g.attributes.skinIndex.getX(e); b.getVertexPosition(e, v).applyMatrix4(b.matrixWorld); fuss.set(k, Math.min(fuss.get(k) ?? 9, v.y - boden(v.x))); }
    const f = [...fuss.values()]; assert(f.length > 30 && Math.min(...f) > -.03 && Math.max(...f) < .01, `${f.length} Brocken, tiefste Ecke ${Math.min(...f).toFixed(3)} bis ${Math.max(...f).toFixed(3)} m über dem Hang`); }
  lauf(3, 1.4); const dann = lage(); assert(dann.mitte.distanceTo(liegt.mitte) < .01, `Brocken wandern ${dann.mitte.distanceTo(liegt.mitte).toFixed(3)} m mit`); assert(l.z < -4);
  lauf(14); assert(!bruch(), 'nach dem Einsinken ist das Netz abgeräumt'); wolf.setzeBefall(true); wolf.zeichne(l, dt);
  const g = netze(wolf.objekt).find(n => n.name === 'Befall')!; assert(g.visible && g.geometry.drawRange.count === Infinity, 'neuer Befall ist vollständig'); wolf.loese();
});

test('K7-Wolf, D849: die Haarkarte bleibt beim Verkleinern gleich hell', async () => {
  const { default: sharp } = await import('sharp'), roh = await readFile(new URL('../public/creatures/k7-wolf-fein.glb', import.meta.url)), n = roh.readUInt32LE(12), kopf = JSON.parse(roh.subarray(20, 20 + n).toString('utf8'));
  const bild = kopf.images.find((b: { name?: string }) => b.name === 'Haare_farbe'), sicht = kopf.bufferViews[bild.bufferView], ab = 28 + n + (sicht.byteOffset ?? 0);
  const { data, info } = await sharp(roh.subarray(ab, ab + sicht.byteLength)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Farbe über alle Bildpunkte (so mittelt die Karte) gegen die Farbe der sichtbaren Haare.
  let alle = 0, haar = 0, k = 0; for (let i = 0; i < info.width * info.height; i++) { const v = (data[i * 4] / 255) ** 2.2; alle += v; if (data[i * 4 + 3] >= 102) { haar += v; k++; } }
  const anteil = alle / (info.width * info.height) / (haar / k); assert(anteil > .9 && anteil < 1.15, `Mittel über die Karte ${(anteil * 100).toFixed(0)} % der sichtbaren Haare`);
});

test('K7-Wolf, D850: das kurze Gesichtsfell steht über der Haut, die Augen liegen schmal und schräg', async () => {
  const { scene } = await lade('k7-wolf-fein'), n = (x: string) => scene.getObjectByName(x) as SkinnedMesh, haut = n('Fell').geometry, haar = n('Haare').geometry, P = (g: BufferGeometry, i: number) => new Vector3().fromBufferAttribute(g.attributes.position, i);
  const baum = new MeshBVH(haut.clone()), H = haar.index!.array, treffer = { point: new Vector3(), distance: 0, faceIndex: 0 }; let ganz = 0, frei = 0;
  for (let t = 0; t < H.length; t += 3) {
    const m = P(haar, H[t]).add(P(haar, H[t + 1])).add(P(haar, H[t + 2])).divideScalar(3); if (m.z > -.93 || m.y > 1.03 || m.y < .80) continue;
    baum.closestPointToPoint(m, treffer); const I = baum.geometry.index!.array, f = treffer.faceIndex * 3, A = P(haut, I[f]), N = P(haut, I[f + 1]).sub(A).cross(P(haut, I[f + 2]).sub(A)).normalize(); ganz++; if (m.sub(treffer.point).dot(N) > .0003) frei++;
  }
  assert(ganz > 400 && frei / ganz > .65, `${frei} von ${ganz} Dreiecken des Gesichtsfells über der Haut`);
});

test('K7-Wolf, D960: die Augenöffnung hat das Mass des Zielbilds, und kein Haar liegt davor', async () => {
  const { scene } = await lade('k7-wolf-fein'), baum = (x: string) => new MeshBVH((scene.getObjectByName(x) as SkinnedMesh).geometry.clone()), haut = baum('Fell'), haar = baum('Haare'), KUGEL = .0165;
  for (const s of [-1, 1]) {
    // Augenebene wie in `tools/tiere/wolfauge.mjs`: Strahlen von vorn, gezählt wird, was zuerst auf den Augapfel trifft.
    const o = new Vector3(s * .0525, .914, -.985), w = new Vector3(s * .42, .08, -.90).normalize(), a = new Vector3(s, 0, 0).addScaledVector(w, -w.x * s).normalize(), v = new Vector3().crossVectors(w, a).multiplyScalar(-s), mitte = o.clone().addScaledVector(w, -KUGEL), A: number[] = [], V: number[] = []; let verdeckt = 0;
    for (let x = -.025; x <= .025; x += .0005) for (let y = -.02; y <= .02; y += .0005) {
      const r = new Ray(o.clone().addScaledVector(a, x).addScaledVector(v, y).addScaledVector(w, .06), w.clone().negate()), t = haut.raycastFirst(r, FrontSide); if (!t || Math.abs(t.point.distanceTo(mitte) - KUGEL) > .0004) continue;
      A.push(x); V.push(y); const h = haar.raycastFirst(r, DoubleSide); if (h && h.distance < t.distance) verdeckt++;
    }
    const spanne = (l: number[]) => (Math.max(...l) - Math.min(...l)) * 1000, breit = spanne(A), hoch = spanne(V);
    assert(A.length > 900, `Auge ${s}: nur ${A.length} Treffer`); assert(breit > 26 && breit < 31 && hoch > 17 && hoch < 21, `Auge ${s}: ${breit.toFixed(1)} × ${hoch.toFixed(1)} mm, Zielbild 28 × 20`);
    assert(verdeckt / A.length < .02, `Auge ${s}: ${(verdeckt / A.length * 100).toFixed(1)} % hinter Haaren`);
  }
});

test('K7-Wolf, D964: der Nasenspiegel ist oben breit wie beim Wolf, nicht spitz wie beim Fuchs', async () => {
  const { scene } = await lade('k7-wolf-fein'), baum = new MeshBVH((scene.getObjectByName('Fell') as SkinnedMesh).geometry.clone());
  // Halbe Breite in 2 cm Höhe über der Nasenmitte, von vorn gemessen. Am Fuchs 17 mm, unten sind es 33.
  const breit = (s: number) => { let w = 0; for (let x = 0; x < .06; x += .0005) { const t = baum.raycastFirst(new Ray(new Vector3(x * s, .829, -1.3), new Vector3(0, 0, 1)), DoubleSide); if (!t || t.point.z > -1.112) break; w = x; } return w * 1000; };
  for (const s of [-1, 1]) assert(breit(s) > 22 && breit(s) < 32, `Seite ${s}: ${breit(s).toFixed(1)} mm`);
});

test('K7-Wolf, D967: Die Narbe liegt nach der Reinigung frei und vorher ganz unter dem Befall', async () => {
  const { scene } = await lade('k7-wolf-fein'), baum = (x: string) => new MeshBVH((scene.getObjectByName(x) as SkinnedMesh).geometry.clone()), fell = baum('Fell'), haar = baum('Haare'), befall = baum('Befall');
  // Die Naht läuft von (z −0,58, y 0,640) nach (−0,25, 0,795) und hängt in der Mitte 1,6 cm durch.
  let frei = 0, bedeckt = 0; const N = 40, L = Math.hypot(.33, .155); for (let i = 0; i < N; i++) {
    const t = .04 + .92 * i / (N - 1), h = -.016 * Math.sin(Math.PI * t), strahl = () => new Ray(new Vector3(-1, .640 + .155 * t + h * .33 / L, -.58 + .33 * t - h * .155 / L), new Vector3(1, 0, 0));
    const haut = fell.raycastFirst(strahl(), DoubleSide)!.distance, vorHaar = haar.raycastFirst(strahl(), DoubleSide)?.distance ?? 9, vorBefall = befall.raycastFirst(strahl(), DoubleSide)?.distance ?? 9; if (vorHaar > haut) frei++; if (vorBefall < haut) bedeckt++;
  }
  assert(frei / N > .8, `${frei} von ${N} Stellen der Narbe ohne Haar davor`); assert(bedeckt === N, `${bedeckt} von ${N} Stellen der Narbe unter dem Befall`);
});

test('K7-Wolf, D966: Haarkarten behalten ihre Lücken, wenn die Grafikkarte sie verkleinert', async () => {
  const { default: sharp } = await import('sharp'), roh = await readFile(new URL('../public/creatures/k7-wolf-fein.glb', import.meta.url)), n = roh.readUInt32LE(12), kopf = JSON.parse(roh.subarray(20, 20 + n).toString('utf8'));
  const stoff = kopf.materials.find((m: { name: string }) => m.name === 'Haare'), bild = kopf.textures[stoff.pbrMetallicRoughness.baseColorTexture.index], sicht = kopf.bufferViews[kopf.images[bild.source ?? bild.extensions.EXT_texture_webp.source].bufferView], ab = 28 + n + (sicht.byteOffset ?? 0);
  const { data, info } = await sharp(roh.subarray(ab, ab + sicht.byteLength)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), ST = 4, F = info.width / 4 / ST;
  // Aus 3,5 m bleibt ein Viertel der Auflösung. Ist die Mitte der Karte dann geschlossen, sieht das Fell wie Dachschindeln aus (vor D966: 10 bis 26 % Lücke).
  for (let z = 0; z < 4; z++) for (let s = 0; s < (z === 3 ? 3 : 4); s++) {   // Feld 3/3 sind die Tasthaare
    let ganz = 0, frei = 0;
    for (let y = Math.floor(F * .30); y < F * .9; y++) for (let x = Math.floor(F * .15); x < F * .85; x++) { let a = 0; for (let j = 0; j < ST; j++) for (let i = 0; i < ST; i++) a += data[(((z * F + y) * ST + j) * info.width + (s * F + x) * ST + i) * 4 + 3]; ganz++; if (a / ST / ST < stoff.alphaCutoff * 255) frei++; }
    assert(frei / ganz > .27 && frei / ganz < .60, `Haarfeld ${s}/${z}: ${(frei / ganz * 100).toFixed(0)} % Lücke bei Viertelgrösse`);
  }
});

/** Zusammenhängende Teile eines Netzes: je Teil seine Ecken und Dreiecke. */
function teileVon(g: BufferGeometry) {
  const I = g.index!, zu = Array.from({ length: g.attributes.position.count }, (_, i) => i), kopf = (i: number): number => { while (zu[i] !== i) i = zu[i] = zu[zu[i]]; return i; };
  for (let t = 0; t < I.count; t += 3) for (const k of [1, 2]) zu[kopf(I.getX(t + k))] = kopf(I.getX(t));
  const teile = new Map<number, { ecken: number[]; dreiecke: number }>(); zu.forEach((_, i) => { const k = kopf(i), l = teile.get(k) ?? { ecken: [], dreiecke: 0 }; l.ecken.push(i); teile.set(k, l); });
  for (let t = 0; t < I.count; t += 3) teile.get(kopf(I.getX(t)))!.dreiecke++; return [...teile.values()];
}
const wert = (l: number[], p: number) => [...l].sort((a, b) => a - b)[Math.floor(p * (l.length - 1))];

test('K7-Wolf, D968: Rücken und Hüfte sind gefleckt, die Locken haben dunkle Wurzeln und helle Spitzen', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (scene.getObjectByName('Haare') as SkinnedMesh).geometry, P = g.attributes.position, C = g.attributes.color, hell: number[] = [], verlauf: number[] = [];
  for (const { ecken } of teileVon(g)) {
    const m = [0, 1, 2].map(k => ecken.reduce((s, i) => s + P.getComponent(i, k), 0) / ecken.length); if (m[2] < -.30 || m[2] > .22 || m[1] < .74 || Math.abs(m[0]) < .02) continue;
    const L = ecken.map(i => .3 * C.getX(i) + .5 * C.getY(i) + .2 * C.getZ(i)); hell.push(L.reduce((a, b) => a + b) / L.length); verlauf.push(Math.max(...L) / Math.max(1e-6, Math.min(...L)));
  }
  const flecken = wert(hell, .9) / wert(hell, .1); assert(hell.length > 200 && flecken > 4.5, `hell zu dunkel ${flecken.toFixed(1)} (vorher 3,2)`); assert(wert(verlauf, .5) > 1.35, `Spitze zu Wurzel ${wert(verlauf, .5).toFixed(2)} (vorher 1,08)`);
});

test('K7-Wolf, D969: das Gewebe im Befall ist gespannte Haut, keine eingeschnürten Faserbüschel', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (scene.getObjectByName('Befall') as SkinnedMesh).geometry, P = g.attributes.position, U = g.attributes.uv, taille: number[] = [], a = new Vector3(), b = new Vector3();
  for (const { ecken, dreiecke } of teileVon(g)) {   // Eine Haut ist ein Gitter aus L × Q Feldern, u läuft ihre Länge entlang.
    const [L, Q] = ({ 70: [7, 5], 60: [6, 5], 96: [8, 6] } as Record<number, number[]>)[dreiecke] ?? [0, 0]; if (!L || ecken.length !== (L + 1) * (Q + 1)) continue;
    const u = ecken.map(i => U.getX(i)), von = Math.min(...u), weit = Math.max(...u) - von, breit = Array.from({ length: L + 1 }, (_, s) => { const S = ecken.filter((_, i) => Math.round((u[i] - von) / weit * L) === s); let d = 0; for (const i of S) for (const j of S) d = Math.max(d, a.fromBufferAttribute(P, i).distanceTo(b.fromBufferAttribute(P, j))); return d; });
    taille.push(Math.min(...breit.slice(1, -1)) / Math.max(...breit));
  }
  /* D1050: 14 breite Häute statt 20 schmaler; die Bündel und Öffnungen darin sind gemalt. */ assert(taille.length >= 12, `${taille.length} Häute`); /* Am Ansatz sind sie gerafft und laufen breit aus, deshalb 0,30 statt 0,36. */ assert(wert(taille, .5) > .27, `Taille im Mittel ${wert(taille, .5).toFixed(2)} der Breite (vorher 0,18)`);
});

test('K7-Wolf, D971: Die Rute hängt schräg vom Schenkel weg, und der Boden trägt sie in jedem Clip', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), fell = scene.getObjectByName('Fell') as SkinnedMesh, S = fell.geometry.attributes.skinIndex, W = fell.geometry.attributes.skinWeight, v = new Vector3(), glied = (i: number) => scene.getObjectByName('Tail' + i)!.getWorldPosition(new Vector3());
  const rute: number[] = []; for (let i = 0; i < S.count; i += 3) { let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k; if (/^Tail/.test(fell.skeleton.bones[S.getComponent(i, b)].name)) rute.push(i); } assert(rute.length > 100);
  const steh = stelle(scene, animations, 'Idle'); steh.bei(.5); const w = glied(8).sub(glied(2)), grad = Math.atan2(-w.y, w.z) * 180 / Math.PI; steh.ende(); assert(grad > 56 && grad < 66, `Rute hängt ${grad.toFixed(0)}° unter der Waagerechten (Zielbild rund 63°, vorher 73°)`);
  for (const c of animations) { const s = stelle(scene, animations, c.name); let tief = 9; for (let k = 0; k < 10; k++) { s.bei(s.dauer * k / 10); for (const i of rute) tief = Math.min(tief, fell.getVertexPosition(i, v).applyMatrix4(fell.matrixWorld).y); } s.ende(); assert(tief > -.03, `${c.name}: Rute ${tief.toFixed(3)} m unter dem Boden (vorher bis −0,09)`); }
});

test('K7-Wolf, D972: Haarkarten werden vor allem anderen gezeichnet, auch in Klonen', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), wolf = baueGelenktier(WOLF_K7_FEIN, await lade('k7-wolf-fein'), () => 0), ordnung = Object.fromEntries(netze(wolf.objekt).map(n => [n.name, n.renderOrder]));
  assert.equal(ordnung.Haare, -1); assert.equal(ordnung.Fell, 0); assert.equal(ordnung.Befall, 0);
});

test('K7-Wolf, D973: Hinterlauf mit den Massen des Zielbilds, Knie und Sprunggelenk sitzen tief', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), s = stelle(scene, animations, 'Idle'); s.bei(.5); const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
  for (const seite of ['L', 'R']) {
    const [h, k, f] = ['BackLeg', 'BackUpperLeg', 'BackLowerLeg'].map(n => ort(n + seite)), sprung = f.y / h.y, paar = h.distanceTo(k) / k.distanceTo(f);
    assert(sprung > .30 && sprung < .36, `${seite}: Sprunggelenk auf ${(sprung * 100).toFixed(0)} % der Hüfthöhe (vorher 42 %)`); assert(paar > .78 && paar < 1.05, `${seite}: Oberschenkel zu Unterschenkel ${paar.toFixed(2)} (vorher 0,66)`);
  }
  s.ende();
});

test('K7-Wolf, D974: breite Ohren, im ruhigen Stand zeigt die Nase schräg nach unten', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), P = (scene.getObjectByName('Fell') as SkinnedMesh).geometry.attributes.position; let vorn = 9, hinten = -9, oben = 0;
  for (let i = 0; i < P.count; i++) if (P.getX(i) > .04 && P.getY(i) > 1.075) { vorn = Math.min(vorn, P.getZ(i)); hinten = Math.max(hinten, P.getZ(i)); oben = Math.max(oben, P.getY(i)); }
  assert(hinten - vorn > .09 && oben < 1.16, `Ohr von der Seite ${((hinten - vorn) * 100).toFixed(1)} cm breit, Spitze auf ${oben.toFixed(3)} m (vorher 6,4 cm und 1,122 m)`);
  const s = stelle(scene, animations, 'Idle'); s.bei(.5); const e = scene.getObjectByName('Head')!.matrixWorld.elements, grad = Math.atan2(-e[5], -e[6]) * 180 / Math.PI; s.ende();
  assert(grad > 18 && grad < 27, `Nase ${grad.toFixed(0)}° unter der Waagerechten (vorher 10°)`);
});

test('K7-Wolf, D975: Läufe oben ocker und unten hell, helle Wange unter dunklem Band, kein Schopf aus der Halsfalte', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (scene.getObjectByName('Haare') as SkinnedMesh).geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
  const karten = teileVon(g).map(({ ecken }) => { const m = (A: typeof P) => [0, 1, 2].map(k => ecken.reduce((s, i) => s + A.getComponent(i, k), 0) / ecken.length); return { ort: m(P), ton: m(C), wurzel: ecken[0] }; });
  const mittel = (name: string, wo: (x: number, y: number, z: number) => boolean) => { const t = karten.filter(k => wo(Math.abs(k.ort[0]), k.ort[1], k.ort[2])); assert(t.length > 7, `${name}: nur ${t.length} Karten`); const c = [0, 1, 2].map(i => t.reduce((s, k) => s + k.ton[i], 0) / t.length); return { hell: .2126 * c[0] + .7152 * c[1] + .0722 * c[2], warm: c[0] / c[2] }; };
  const oben = mittel('Schienbein', (_, y, z) => z > .08 && z < .42 && y > .36 && y < .46), unten = mittel('Mittelfuss', (_, y, z) => z > .2 && z < .45 && y > .10 && y < .22);
  const wange = mittel('Wange', (x, y, z) => x > .10 && Math.abs(y - .853) < .03 && Math.abs(z + .915) < .03), band = mittel('Band', (x, y, z) => x > .10 && Math.abs(y - .905) < .025 && Math.abs(z + .90) < .05);
  const innen = karten.filter(({ wurzel: i }) => P.getY(i) > .62 && P.getY(i) < .95 && P.getZ(i) > -.84 && P.getZ(i) < -.58 && Math.abs(P.getX(i)) > .06 && N.getX(i) * Math.sign(P.getX(i)) < 0).length;
  assert(unten.hell > 1.25 * oben.hell, `Mittelfuss zu Schienbein ${(unten.hell / oben.hell).toFixed(2)} (vorher 0,81)`); assert(oben.warm > 1.12 * unten.warm, `Wärme oben ${oben.warm.toFixed(2)}, unten ${unten.warm.toFixed(2)}`);
  assert(wange.hell > 1.5 * band.hell, `Wange zu Band ${(wange.hell / band.hell).toFixed(2)} (vorher 1,18)`); assert(innen < 6, `${innen} Karten zeigen aus der Halsfalte nach innen (vorher 46)`);
});

test('K7-Wolf, D976: kurze, hoch gewölbte Pfoten mit kurzen Krallen', async () => {
  const { scene } = await lade('k7-wolf-fein'), P = (n: string) => (scene.getObjectByName(n) as SkinnedMesh).geometry.attributes.position, fell = P('Fell'), horn = P('Glanz'); let spitze = 9, ruecken = 0, kralle = 9;
  for (let i = 0; i < fell.count; i++) if (fell.getZ(i) < -.60 && fell.getY(i) < .13 && Math.abs(Math.abs(fell.getX(i)) - .147) < .09) { spitze = Math.min(spitze, fell.getZ(i)); if (fell.getZ(i) < -.64 && fell.getZ(i) > -.67) ruecken = Math.max(ruecken, fell.getY(i)); }
  for (let i = 0; i < horn.count; i++) if (horn.getY(i) < .06 && horn.getZ(i) < -.5) kralle = Math.min(kralle, horn.getZ(i));
  const H = P('Haare'), C = (scene.getObjectByName('Haare') as SkinnedMesh).geometry.attributes.color, ende: number[] = []; for (let i = 0; i < H.count; i++) if (H.getZ(i) > .5 && H.getY(i) < .20) ende.push(.2126 * C.getX(i) + .7152 * C.getY(i) + .0722 * C.getZ(i));
  const spitzenton = ende.reduce((a, b) => a + b, 0) / ende.length; assert(ende.length > 50 && spitzenton < .17, `Rutenspitze ${spitzenton.toFixed(2)} hell (vorher 0,21)`);
  const lang = -.592 - spitze, vor = spitze - kralle;
  assert(lang < .105 && ruecken > .090, `Pfote ${(lang * 100).toFixed(1)} cm vor dem Zehengelenk, Rücken ${(ruecken * 100).toFixed(1)} cm hoch (vorher 11,6 und 8,6 cm)`); assert(vor > .004 && vor < .024, `Krallen stehen ${(vor * 100).toFixed(1)} cm vor (vorher 1,4 cm)`);
});

test('K7-Wolf, D977: Gewebe im Befall ist lederbraun mit ockerfarbenen dünnen Stellen, nicht orange', async () => {
  const C = ((await lade('k7-wolf-fein')).scene.getObjectByName('Befall_fern') as SkinnedMesh).geometry.attributes.color, warm: number[] = [];   // Die Fernstufe trägt das gemittelte Bild als Eckenfarbe.
  for (let i = 0; i < C.count; i++) if (C.getZ(i) > .01) warm.push(C.getX(i) / C.getZ(i));
  /* D1050: Die Sonne im Spiel färbt wärmer als das Licht im Zielbild. Mit 1,67 im Stoff stand im Spielbild 4,34 (Zielbild 2,71), mit rund 1,0 sind es 2,93. */ assert(warm.length > 900 && wert(warm, .5) > .85 && wert(warm, .5) < 1.3, `Rot zu Blau ${wert(warm, .5).toFixed(2)} (Stofffarbe, vor D1050 1,67)`); assert(wert(warm, .9) < 3.3, `wärmste Stellen ${wert(warm, .9).toFixed(2)} (vorher 4,33)`); assert(wert(warm, .9) > 1.15 * wert(warm, .5), 'dünne Stellen heben sich ab');
});

test('K7-Wolf, D978: Die Bügel sind kühles Metall, dunkel in der Fläche und blank an den Kanten', async () => {
  const { scene } = await lade('k7-wolf-fein'), ton = (n: string, wo: (y: number, z: number) => boolean) => { const g = (scene.getObjectByName(n) as SkinnedMesh).geometry.attributes, aus: { hell: number; warm: number }[] = []; for (let i = 0; i < g.color.count; i++) if (wo(g.position.getY(i), g.position.getZ(i))) { const c = [0, 1, 2].map(k => g.color.getComponent(i, k)); aus.push({ hell: .2126 * c[0] + .7152 * c[1] + .0722 * c[2], warm: c[0] / c[2] }); } return aus; };
  // D1050: Das Eisen im Zielbild ist dunkel, blank nur an den Kanten; im Spielbild war es doppelt so hell. Klammern am Farbton zu zählen geht nicht mehr, das Gewebe ist jetzt ebenso kühl.
  const buegel = ton('Glanz', (y, z) => y > .8 && z > -.66 && z < -.05), hell = buegel.map(t => t.hell); assert(buegel.length > 500 && wert(hell, .5) > .018 && wert(hell, .5) < .045 && wert(hell, .9) > 3 * wert(hell, .5), `Bügel ${wert(hell, .5).toFixed(3)}, Kanten ${wert(hell, .9).toFixed(3)} (vorher 0,068 und 0,204)`);
  assert(wert(buegel.map(t => t.warm), .5) < 1.3, 'kühl, kein Rost über der ganzen Fläche');
});

test('K7-Wolf, D965: vier Bügel greifen schräg nach hinten über das Rückgrat', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (scene.getObjectByName('Glanz') as SkinnedMesh).geometry, I = g.index!, P = g.attributes.position, zu = Array.from({ length: P.count }, (_, i) => i);
  const kopf = (i: number): number => { while (zu[i] !== i) i = zu[i] = zu[zu[i]]; return i; };
  for (let t = 0; t < I.count; t += 3) for (const k of [1, 2]) zu[kopf(I.getX(t + k))] = kopf(I.getX(t));
  // Harte Kanten haben doppelte Ecken: gleicher Ort heisst verbunden.
  const ort = new Map<string, number>(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 4000)).join(); if (ort.has(k)) zu[kopf(i)] = kopf(ort.get(k)!); else ort.set(k, i); }
  const teile = new Map<number, number[]>(); for (let i = 0; i < P.count; i++) { const k = kopf(i), l = teile.get(k) ?? []; l.push(i); teile.set(k, l); }
  // Ein Bügel ist ein Stück, das oben über dem Rücken steht (die Kopfteile liegen vor z −0,8). Vor D965 stand er quer und war von der Seite 3 cm breit.
  const lang = [...teile.values()].filter(l => l.length > 100 && Math.max(...l.map(i => P.getY(i))) > .95 && Math.min(...l.map(i => P.getZ(i))) > -.8).map(l => { const z = l.map(i => P.getZ(i)); return Math.max(...z) - Math.min(...z); });
  assert(lang.length === 4 && lang.every(l => l > .11 && l < .22), `${lang.length} Bügel, Länge von der Seite ${lang.map(l => l.toFixed(3)).join(', ')} m`);
});

test('K7-Wolf, D961: das Rumpffell deckt gleichmässig, ohne grosse kahle Stellen', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (x: string) => (scene.getObjectByName(x) as SkinnedMesh).geometry, F = g('Fell').attributes, haar = new MeshBVH(g('Haare').clone()), p = new Vector3(), n = new Vector3(); let ganz = 0, kahl = 0;
  for (let i = 0; i < F.position.count; i++) {
    p.fromBufferAttribute(F.position, i); if (p.z < -.70 || p.z > .30 || p.y < .52) continue; n.fromBufferAttribute(F.normal, i); ganz++;
    const h = haar.raycastFirst(new Ray(p.clone().addScaledVector(n, .08), n.clone().negate()), DoubleSide); if (!h || h.distance > .081) kahl++;
  }
  assert(ganz > 1000 && kahl / ganz < .08, `${(kahl / ganz * 100).toFixed(1)} % der ${ganz} Stellen am Rumpf ohne Haar davor (vor D961: 12,7 %)`);
});

test('K7-Wolf, D851: der Befall hängt tief unter der Brust, der kranke Vorderlauf ist dick verwachsen', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), p = stelle(scene, animations, 'Lauern'); p.bei(.5);
  const ecken = (name: string) => { const o = scene.getObjectByName(name) as SkinnedMesh, l: Vector3[] = []; for (let i = 0; i < o.geometry.attributes.position.count; i++) l.push(o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld)); return l; };
  // Zotteln am Lauf zählen nicht zum Rumpf: Was mehr als zur Hälfte an Unterarm oder Pfote hängt, bleibt aussen vor.
  const netz = scene.getObjectByName('Befall') as SkinnedMesh, { skinIndex: J, skinWeight: W } = netz.geometry.attributes, amLauf = (i: number) => [0, 1, 2, 3].reduce((m, k) => m + (/Lower|^FF|IK/.test(netz.skeleton.bones[J.getComponent(i, k)].name) ? W.getComponent(i, k) : 0), 0) > .5;
  const befall = ecken('Befall'), alle = [...ecken('Fell'), ...befall], rumpf = befall.filter((q, i) => q.z > -.42 && q.z < .05 && !amLauf(i)).map(q => q.y).sort((a, b) => a - b), unten = rumpf[Math.floor(rumpf.length * .01)];
  assert(unten > .22 && unten < .32, `tiefster Befall am Rumpf ${unten.toFixed(2)} m über dem Boden`);
  const dicke = (seite: number) => { const l = alle.filter(q => Math.abs(q.y - .25) < .012 && q.x * seite > .10 && q.z < -.30).map(q => q.z); return Math.max(...l) - Math.min(...l); };
  assert(dicke(-1) > .11 && dicke(-1) > dicke(1) * 1.35, `links ${dicke(-1).toFixed(3)} m, rechts ${dicke(1).toFixed(3)} m`); p.ende();
  // Die Masse hängt am Brustkorb: Kein Dreieck wird zu einem Blatt gezogen. Im Galopp greift der Lauf 0,7 m aus, dort spannt sich die Haut hinter ihm weiter.
  const b = scene.getObjectByName('Befall') as SkinnedMesh, I = b.geometry.index!.array, a0 = b.geometry.attributes.position, q = [0, 1, 2].map(() => new Vector3()), lang = (bild: (i: number, v: Vector3) => Vector3, t: number) => { q.forEach((v, k) => bild(I[t + k], v)); return Math.max(q[0].distanceTo(q[1]), q[1].distanceTo(q[2]), q[2].distanceTo(q[0])); };
  for (const c of ['Lauern', 'Wachgang', 'Trab', 'Gallop', 'Jagd', 'Biss']) { const s = stelle(scene, animations, c); for (const u of [.1, .35, .6, .85]) { s.bei(s.dauer * u); let weit = 0; for (let t = 0; t < I.length; t += 3) weit = Math.max(weit, lang((i, v) => b.getVertexPosition(i, v), t) - lang((i, v) => v.fromBufferAttribute(a0, i), t)); assert(weit < (c === 'Gallop' || c === 'Jagd' ? .18 : .13), `${c} bei ${u}: Kante um ${weit.toFixed(2)} m gedehnt`); } s.ende(); }
});

test('K7-Wolf, D854: Die Pilzmasse hängt vorn zwischen den Läufen, der verwachsene Lauf ist fein gezeichnet', async () => {
  const { scene, animations } = await lade('k7-wolf-fein'), b = scene.getObjectByName('Befall') as SkinnedMesh, g = b.geometry, I = g.index!.array, U = g.attributes.uv;
  const s = stelle(scene, animations, 'Lauern'); s.bei(.5); const P = Array.from({ length: g.attributes.position.count }, (_, i) => b.getVertexPosition(i, new Vector3()).applyMatrix4(b.matrixWorld)); s.ende();
  const vorn = P.filter(q => q.x > -.07 && q.x < .06 && q.z > -.52 && q.z < -.30).map(q => q.y).sort((x, y) => x - y), unten = vorn[Math.floor(vorn.length * .02)];
  assert(vorn.length > 100 && unten > .20 && unten < .32, `Masse zwischen den Läufen bis ${unten?.toFixed(2)} m über dem Boden`);
  // Bildpunkte je Zentimeter, am Lauf gegen den ganzen Befall. Bis D853 lag der Lauf im gemeinsamen Atlas mit dem 0,34-Fachen.
  const dichte = (gilt: (q: Vector3) => boolean) => { let flaeche = 0, bild = 0; const u = new Vector3(), v = new Vector3(); for (let t = 0; t < I.length; t += 3) { const [x, y, z] = [I[t], I[t + 1], I[t + 2]]; if (![x, y, z].every(i => gilt(P[i]))) continue;
    flaeche += u.subVectors(P[y], P[x]).cross(v.subVectors(P[z], P[x])).length(); bild += Math.abs((U.getX(y) - U.getX(x)) * (U.getY(z) - U.getY(x)) - (U.getX(z) - U.getX(x)) * (U.getY(y) - U.getY(x))); } return Math.sqrt(bild / flaeche); };
  const lauf = dichte(q => q.y > .14 && q.y < .30 && q.x < -.10 && q.z < -.36) / dichte(() => true); assert(lauf > 1.1, `Lauf nur ${lauf.toFixed(2)}-mal so fein wie der übrige Befall`);

});

test('K7-Wolf, D857: Er setzt sich hin, sitzt mit Schenkeln, Sprunggelenk und Rute am Boden und steht in Ruhe wieder auf', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js');
  const w = baueGelenktier(WOLF_K7_FEIN, await lade('k7-wolf-fein'), () => 0, false), l = { x: 0, y: 0, z: 0, kurs: 0 }, dt = 1 / 60, ort = (n: string) => w.objekt.getObjectByName(n)!.getWorldPosition(new Vector3());
  const tick = (n: number, je?: () => void) => { for (let i = 0; i < n; i++) { w.zeichne(l, dt); w.objekt.updateMatrixWorld(true); je?.(); } };
  tick(30); const vorn = ort('FFL'), stand = ort('Back').y; let ruck = 0, vor = stand; const je = () => { const y = ort('Back').y; ruck = Math.max(ruck, Math.abs(y - vor) / dt); vor = y; };
  w.setzeStand('Sitzen'); tick(120, je); assert(ruck < 1.2, `setzt sich mit ${ruck.toFixed(2)} m/s`);
  // Tiefster Punkt der Haut je Körperteil, zugeordnet nach dem stärksten Gelenk. Schenkel, Sprunggelenk und Rute liegen auf, die Kruppe steht knapp darüber.
  const fell = netze(w.objekt).find(n => n.name === 'Fell')!, v = new Vector3(), knochen = fell.skeleton.bones.map(b => b.name), S = fell.geometry.attributes.skinIndex, W = fell.geometry.attributes.skinWeight, tief = { schenkel: 9, ferse: 9, rute: 9, kruppe: 9 };
  for (let i = 0; i < S.count; i++) { let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k; const n = knochen[S.getComponent(i, b)], k = /^BackLowerLeg/.test(n) ? 'ferse' : /^BackUpperLeg/.test(n) ? 'schenkel' : /^Tail/.test(n) ? 'rute' : /^Back/.test(n) ? 'kruppe' : null; if (k) tief[k] = Math.min(tief[k], fell.getVertexPosition(i, v).applyMatrix4(fell.matrixWorld).y); }
  assert([tief.schenkel, tief.ferse, tief.rute].every(y => Math.abs(y) < .02) && tief.kruppe < .08, JSON.stringify(tief)); assert(stand - ort('Back').y > .6); assert(ort('FFL').distanceTo(vorn) < .02, 'Vorderpfote bleibt stehen'); assert(ort('Head').y > 1.05);
  // Knie auf Höhe der Hüfte und davor: Er sitzt, er hockt nicht.
  { const h = ort('BackLegL'), k = ort('BackUpperLegL'), f = ort('BackLowerLegL'); assert(Math.abs(k.y - h.y) < .05 && h.z - k.z > .15 && k.y - f.y > .08, 'Knie ' + [h, k, f].map(p => p.toArray().map(x => x.toFixed(2)).join('/')).join(' ')); }
  // Danach läuft der Clip im Kreis: Er steht nicht zwischendurch auf.
  let hoch = 0, still = ort('Back').y; tick(900, () => { hoch = Math.max(hoch, ort('Back').y); }); assert(hoch - still < .02, `hebt sich um ${(hoch - still).toFixed(3)} m`);
  ruck = 0; vor = ort('Back').y; w.setzeScheu(true); tick(60, je); assert(ruck < 1.6, `steht mit ${ruck.toFixed(2)} m/s auf`); assert(ort('Back').y > .8); w.loese();
});

test('Gelenktier, D856: Bei langsamen Bildern gilt der Galopp nicht als Ortssprung', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), modell = await lade('k7-wolf-fein');
  for (const fps of [10, 20]) { const w = baueGelenktier(WOLF_K7_FEIN, modell, () => 0, false), l = { x: 0, y: 0, z: 0, kurs: 0 }, lagen = new Set<string>(); for (let i = 0; i < fps * 2; i++) { l.z -= 11 / fps; w.zeichne(l, 1 / fps); w.objekt.updateMatrixWorld(true); if (i > fps) lagen.add(w.objekt.worldToLocal(w.objekt.getObjectByName('FFL')!.getWorldPosition(new Vector3())).z.toFixed(2)); } assert(lagen.size > 4, `${fps} Bilder/s: ${lagen.size} Haltungen`); w.loese(); }
});

test('Gelenktiere, D858: Alle Netze eines Tiers teilen sich ein Skelett', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), modell = await lade('k7-wolf-fein');
  const [a, b] = [0, 1].map(() => baueGelenktier(WOLF_K7_FEIN, modell, () => 0, true)), S = [a, b].map(w => new Set(netze(w.objekt).map(n => n.skeleton))); assert.deepEqual(S.map(s => s.size), [1, 1]); assert.notEqual([...S[0]][0], [...S[1]][0]); a.loese(); b.loese();
});

test('K7-Wolf, D855: Nach der Reinigung ist die kranke Flanke behaart wie die gesunde', async () => {
  const { scene } = await lade('k7-wolf-fein'), P = (scene.getObjectByName('Haare') as SkinnedMesh).geometry.attributes.position; let links = 0, rechts = 0;
  for (let i = 0; i < P.count; i++) { const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)]; if (y < .58 || y > .90 || z < -.55 || z > -.10 || Math.abs(x) < .06) continue; if (x < 0) links++; else rechts++; }
  assert(rechts > 500 && links > rechts * .5, `links ${links}, rechts ${rechts} Ecken`);
});

test('K7-Wolf, D852: Er galoppiert bis 11 m/s mit rund drei Sprüngen je Sekunde, ohne dass die Pfoten rutschen', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), modell = await lade('k7-wolf-fein'), dt = 1 / 240;
  for (const krank of [false, true]) for (const tempo of [3, 5.2, 8, 11]) {
    const w = baueGelenktier(WOLF_K7_FEIN, modell, () => 0, krank), l = { x: 0, y: 0, z: 0, kurs: 0 }, F = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => ({ k: w.objekt.getObjectByName(n)!, vor: null as Vector3 | null, unten: false, auf: 0, stand: 0, rutsch: 0 })); let n = 0;
    for (let i = 0; i < 3.5 / dt; i++) {
      l.z -= tempo * dt; w.zeichne(l, dt); w.objekt.updateMatrixWorld(true); if (i < 1.5 / dt) continue; n++;
      for (const f of F) { const p = f.k.getWorldPosition(new Vector3()), u = p.y < (f.unten ? .055 : .04); if (u && !f.unten) f.auf++; f.unten = u; if (f.vor && u) { f.stand++; f.rutsch += Math.hypot(p.x - f.vor.x, p.z - f.vor.z); } f.vor = p; }
    }
    const takt = F.reduce((s, f) => s + f.auf, 0) / 4 / (n * dt), stand = F.reduce((s, f) => s + f.stand, 0) / 4 / n, rutsch = F.reduce((s, f) => s + f.rutsch, 0) / F.reduce((s, f) => s + f.stand, 0) / dt / tempo;
    assert(takt > 1.7 && takt < 3.6, `${tempo} m/s: ${takt.toFixed(2)} Sprünge je s`); assert(rutsch < .05, `${tempo} m/s: rutscht mit ${(rutsch * 100).toFixed(0)} % des Tempos`); assert(stand > .15, `${tempo} m/s: Pfoten nur ${(stand * 100).toFixed(0)} % am Boden`); w.loese();
  }
});

test('K7-Wolf, D853: Im Kampf wechselt die Stufe ab 14 m mit zwei Metern Spiel und nie während Ansage, Schlag oder Zusammenbruch', async () => {
  const { baueStufen } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), { scene } = await lade('k7-wolf-fein'), stufe = baueStufen(WOLF_K7_FEIN, scene);
  const da = () => netze(scene).filter(n => n.visible).map(n => n.name).sort(), nah = ['Befall', 'Fell', 'Glanz', 'Haare'], fern = ['Befall_fern', 'Fell_fern'];
  stufe(6, false, true); assert.deepEqual(da(), nah); stufe(13.9, false, true); assert.deepEqual(da(), nah); stufe(14.1, true, true); assert.deepEqual(da(), nah, 'hält während der Ansage');
  stufe(14.1, false, true); assert.deepEqual(da(), fern); stufe(12.5, false, true); assert.deepEqual(da(), fern, 'zwei Meter Spiel'); stufe(5, true, true); assert.deepEqual(da(), fern, 'hält auch die Fernstufe');
  stufe(11.9, false, true); assert.deepEqual(da(), nah); stufe(6, false, false); assert.deepEqual(da(), ['Fell', 'Glanz', 'Haare']); stufe(20, false, false); assert.deepEqual(da(), ['Fell_fern'], 'gereinigt trägt er auch fern keinen Befall');
});

test('D859: Haarwurzeln kommen als dieselben Karten aus der Datei zurück, gerechnet wird einmal je Datei', async () => {
  const { packe, ziehKarten, ziehHaare } = await import('../src/world/haarzug.js'), { BufferAttribute, BufferGeometry, Mesh } = await import('three');
  // Zwölf Wurzeln in alle Richtungen: Länge, Strich, Hub und Normale müssen auf ein Hundertstel stimmen.
  const wurzeln = Array.from({ length: 12 }, (_, i) => { const a = i * 2.4, y = 1 - (i + .5) / 6, r = Math.sqrt(1 - y * y), n = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), strich = new Vector3(.3, -.2, .9).addScaledVector(n, -n.dot(new Vector3(.3, -.2, .9))).normalize(); return { p: [i * .1, 1, 0], n: n.toArray(), strich: strich.toArray(), lang: .04 + i * .01, breit: .02 + i * .003, hub: .3, farbe: [.2, .1, .05], feld: [i % 4, 1] as [number, number], klasse: i % 2 }; });
  const g = new BufferGeometry(), b = wurzeln.map(packe), fuell = (w: number[]) => Uint8Array.from(wurzeln.flatMap(() => w));
  g.setAttribute('position', new BufferAttribute(Float32Array.from(wurzeln.flatMap(w => w.p)), 3)); g.setAttribute('_haar', new BufferAttribute(Uint8Array.from(b.flatMap(w => w.haar)), 4)); g.setAttribute('_mass', new BufferAttribute(Uint8Array.from(b.flatMap(w => w.mass)), 4));
  g.setAttribute('color', new BufferAttribute(Uint8Array.from(b.flatMap(w => w.ton)), 3, true)); g.setAttribute('skinIndex', new BufferAttribute(fuell([1, 2, 0, 0]), 4)); g.setAttribute('skinWeight', new BufferAttribute(fuell([170, 85, 0, 0]), 4, true));
  g.userData.klassen = [{ knick: false, fall: 0, unten: 0, spitze: 1, tief: 0 }, { knick: true, fall: 0, unten: 0, spitze: 1, tief: 0 }];
  const k = ziehKarten(g), P = k.attributes.position, W = k.attributes.skinWeight; assert.equal(k.index!.count / 3, 6 * 2 + 6 * 4); let e = 0;
  for (const w of wurzeln) {
    const reihen = w.klasse ? 3 : 2, ecke = (i: number) => new Vector3().fromBufferAttribute(P, e + i), mitte = (r: number) => ecke(r * 2).add(ecke(r * 2 + 1)).multiplyScalar(.5);
    assert(mitte(0).distanceTo(new Vector3(...w.p)) < 1e-6); assert(Math.abs(ecke(0).distanceTo(ecke(1)) - w.breit) < .001);
    const soll = new Vector3(...w.strich).multiplyScalar(w.lang).addScaledVector(new Vector3(...w.n), w.lang * w.hub); assert(mitte(reihen - 1).sub(new Vector3(...w.p)).distanceTo(soll) < .0025, `Spitze ${e}`);
    for (let i = 0; i < reihen * 2; i++) assert(Math.abs(W.getX(e + i) + W.getY(e + i) + W.getZ(e + i) + W.getW(e + i) - 1) < 1e-6); e += reihen * 2;
  }
  const eins = new Mesh(g), zwei = new Mesh(g); ziehHaare(eins); ziehHaare(zwei); assert.equal(eins.geometry, zwei.geometry); const fertig = eins.geometry; ziehHaare(eins); assert.equal(eins.geometry, fertig);
});

test('K7-Wolf, D859: Was der Browser aus der Datei an Haaren baut, bleibt gedeckelt', async () => {
  // Das Figurentor sieht nur die Dateigrösse. Hier zählt, was gezeichnet wird: Deckel höchstens 8 % über dem Messwert, wie dort.
  // D1301: mehr und schmalere Karten nach D716 (Bildqualität vor Bildrate); vorher 19.000 Haardreiecke, 52.000 nah. Im Kampf mit drei Wölfen nicht messbar.
  const { scene } = await lade('k7-wolf-fein'), je = new Map(netze(scene).map(n => [n.name, n.geometry]));
  const mass = (g: BufferGeometry) => ({ dreiecke: g.index!.count / 3, ecken: g.attributes.position.count, bytes: [...new Set(Object.values(g.attributes).map(a => a.array.buffer))].reduce((s, b) => s + b.byteLength, g.index!.array.byteLength) });
  const haare = mass(je.get('Haare')!), nah = [...je].filter(([n]) => !n.endsWith('_fern')).map(([, g]) => mass(g)), summe = (k: 'dreiecke' | 'ecken') => nah.reduce((s, m) => s + m[k], 0);
  for (const [name, wert, deckel] of [['Haardreiecke', haare.dreiecke, 23500], ['Haarecken', haare.ecken, 40000], ['Haarspeicher', haare.bytes, 1_340_000], ['Dreiecke nah', summe('dreiecke'), 58000], ['Ecken nah', summe('ecken'), 67000]] as const) {
    assert(wert <= deckel, `${name}: ${wert} über ${deckel}`); assert(deckel <= wert * 1.08, `${name}: Deckel ${deckel} zu locker für ${wert}`);
  }
});

test('D859: Über mehrere Bilder verteilt entstehen dieselben Haarkarten, und kein Schritt hält das Spiel lange auf', async () => {
  const { ziehHaare, ziehHaareSanft, packe } = await import('../src/world/haarzug.js'), { BufferAttribute, BufferGeometry, Mesh, Group } = await import('three'), zahl = 3000;
  const w = packe({ p: [0, 1, 0], n: [0, 1, 0], strich: [0, 0, 1], lang: .1, breit: .03, hub: .3, farbe: [.2, .1, .05], feld: [1, 1], klasse: 0 }), wurzel = () => {
    const g = new BufferGeometry(), viel = (b: number[]) => Uint8Array.from({ length: zahl * b.length }, (_, i) => b[i % b.length]);
    g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: zahl * 3 }, (_, i) => i % 97 / 97), 3)); g.setAttribute('_haar', new BufferAttribute(viel(w.haar), 4)); g.setAttribute('_mass', new BufferAttribute(viel(w.mass), 4));
    g.setAttribute('color', new BufferAttribute(viel(w.ton), 3, true)); g.setAttribute('skinIndex', new BufferAttribute(viel([1, 2, 0, 0]), 4)); g.setAttribute('skinWeight', new BufferAttribute(viel([170, 85, 0, 0]), 4, true));
    g.userData.klassen = [{ knick: true, fall: 0, unten: 0, spitze: 1, tief: 0 }]; const o = new Group(); o.add(new Mesh(g)); return o;
  };
  const hart = wurzel(), sanft = wurzel(), teil = (o: Object3D) => (o.children[0] as SkinnedMesh).geometry; ziehHaare(hart);
  let pausen = 0, laeuft = true; const zaehle = () => { pausen++; if (laeuft) setTimeout(zaehle, 1); }; setTimeout(zaehle, 1);
  const eins = ziehHaareSanft(sanft, .5); assert(eins); assert.equal(ziehHaareSanft(sanft, .5), eins, 'zweiter Ruf wartet auf denselben Lauf'); assert(teil(sanft).attributes._haar, 'bis zum Schluss bleibt die Wurzel stehen');
  await eins; laeuft = false; assert(pausen > 2, `nur ${pausen} Pausen`); assert.equal(ziehHaareSanft(sanft), null);
  for (const n of ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight']) assert.deepEqual(teil(sanft).attributes[n].array, teil(hart).attributes[n].array, n); assert.deepEqual(teil(sanft).index!.array, teil(hart).index!.array);
});

test('K7-Wolf, D859: Vier Zehen je Pfote mit Furchen dazwischen', async () => {
  const { scene } = await lade('k7-wolf-fein'), fell = scene.getObjectByName('Fell') as SkinnedMesh, baum = new MeshBVH(fell.geometry), { Ray } = await import('three');
  const oben = (x: number, z: number) => { const t = baum.raycastFirst(new Ray(new Vector3(x, .12, z), new Vector3(0, -1, 0)), 2); return t ? t.point.y : 0; };
  for (const s of [-1, 1]) for (const [px, pz] of [[.147, -.592], [.153, .326]]) {
    const hoch = (dx: number) => [.050, .060, .070].reduce((m, dz) => m + oben((px + dx) * s, pz - dz) / 3, 0), zehen = [-.017, .017].map(hoch), furche = hoch(0);
    assert(Math.min(...zehen) - furche > .005, `Pfote ${s * px}/${pz}: Zehen ${zehen.map(z => (z * 1000).toFixed(0)).join('/')} mm, Furche ${(furche * 1000).toFixed(0)} mm`);
  }
});

test('K7-Wolf, D859: Beim Überblenden behält jeder Lauf seine Länge, auch zwischen Schritt, Schnuppern und Stand', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), modell = await lade('k7-wolf-fein'), dt = 1 / 60;
  // Jeder Wolf sieht sich anders um; zwölf decken das Schnuppern im Gehen und im Stehen ab.
  for (let k = 0; k < 12; k++) {
    const w = baueGelenktier(WOLF_K7_FEIN, modell, () => 0, false), l = { x: 0, y: 0, z: 0, kurs: 0 }, ort = (n: string) => w.objekt.getObjectByName(n)!.getWorldPosition(new Vector3()), mass = WOLF_K7_FEIN.laeufe!.map(q => ({ q, kurz: 9, lang: 0 }));
    for (let i = 0; i < 700; i++) { if (i < 400) l.z -= 1.4 * dt; w.zeichne(l, dt); w.objekt.updateMatrixWorld(true); if (i > 30) for (const m of mass) { const d = ort(m.q.gelenke.at(-1)!).distanceTo(ort(m.q.fuss)); m.kurz = Math.min(m.kurz, d); m.lang = Math.max(m.lang, d); } }
    for (const m of mass) assert(m.lang - m.kurz < .008, `Wolf ${k}, ${m.q.pfote}: ${m.kurz.toFixed(3)} bis ${m.lang.toFixed(3)} m`); w.loese();
  }
});

test('D1042: Begleitwolf und frei laufende Tiere stehen auf dem gezeichneten Boden, nicht auf dem Gelände darunter', async () => {
  const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), { trittflaeche, trittnetz } = await import('../src/world/trittflaeche.js'), { BufferGeometry, BufferAttribute, Matrix4 } = await import('three'), { readFileSync } = await import('node:fs');
  // Zielboden wie in der Felsmulde: 20 cm über dem Gelände.
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(Float32Array.from([-9, 0, -9, 9, 0, -9, 9, 0, 9, -9, 0, 9]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const feld = { breiteMeter: 1000, tiefeMeter: 1000, hoehe: () => 0 } as never, ab = trittflaeche(feld).anmelden([trittnetz(g, new Matrix4().makeTranslation(0, .2, 0))], true);
  const w = baueGelenktier(WOLF_K7_FEIN, await lade('k7-wolf-fein'), trittflaeche(feld).hoehe, false), l = { x: 0, y: 0, z: 0, kurs: 0 }; for (let i = 0; i < 90; i++) w.zeichne(l, 1 / 60); w.objekt.updateMatrixWorld(true);
  for (const { pfote } of WOLF_K7_FEIN.laeufe!) { const y = w.objekt.getObjectByName(pfote)!.getWorldPosition(new Vector3()).y; assert(y > .2 && y < .27, `${pfote} bei ${y.toFixed(3)} m, Boden bei 0,2 m`); }
  w.loese(); ab();
  // Die Welt gibt ihren Tieren genau diese Fläche.
  const szene = readFileSync('src/scenes/RegionsSzene.tsx', 'utf8'), ruf = szene.slice(szene.indexOf('<Kreaturen begleiter')); assert.match(ruf.slice(0, ruf.indexOf('/>')), /hoeheAn=\{trittflaeche\(feld\)\.hoehe\}/);
});

/** Mittlerer Ton und Lage der Haarwurzeln in einem Bereich, mit der Farbe des Materials verrechnet. */
async function haarton(wo: (x: number, y: number, z: number) => boolean) {
  const o = (await lade('k7-wolf-fein')).scene.getObjectByName('Haare') as SkinnedMesh, g = o.geometry, f = (o.material as MeshStandardMaterial).color, P = g.attributes.position, C = g.attributes.color, s = [0, 0, 0]; let zahl = 0;
  for (const { ecken: [i] } of teileVon(g)) if (wo(Math.abs(P.getX(i)), P.getY(i), P.getZ(i))) { s[0] += C.getX(i) * f.r; s[1] += C.getY(i) * f.g; s[2] += C.getZ(i) * f.b; zahl++; }
  return { zahl, hell: (.2126 * s[0] + .7152 * s[1] + .0722 * s[2]) / zahl, warm: s[0] / s[2] };
}
test('K7-Wolf, D1040: grauer Rücken und Kragen, ockerfarbener Bauch, dunkel genug für das Tageslicht im Spiel', async () => {
  const ruecken = await haarton((x, y, z) => x < .08 && y > .86 && z > -.4 && z < .15), kragen = await haarton((_, y, z) => y > .75 && z > -.8 && z < -.6), bauch = await haarton((_, y, z) => y > .47 && y < .60 && z > -.25 && z < .05), lauf = await haarton((_, y, z) => y > .13 && y < .22 && z > -.62 && z < -.4), pfote = await haarton((_, y, z) => y < .10 && z > -.72 && z < -.55);
  assert([ruecken, kragen, bauch, lauf, pfote].every(t => t.zahl > 40)); assert(ruecken.warm < 1.4 && kragen.warm < 1.4, `Rot zu Blau: Rücken ${ruecken.warm.toFixed(2)}, Kragen ${kragen.warm.toFixed(2)} (vorher 2,11 und 2,15)`);
  assert(bauch.warm > 1.2 * ruecken.warm, `Bauch ${bauch.warm.toFixed(2)}`); assert(ruecken.hell < .10 && kragen.hell < .11, `Helligkeit Rücken ${ruecken.hell.toFixed(3)}, Kragen ${kragen.hell.toFixed(3)} (vorher 0,122 und 0,182)`);
  assert(pfote.hell < 1.9 * lauf.hell, `Pfote zu Mittelfuss ${(pfote.hell / lauf.hell).toFixed(2)}`);
});
test('K7-Wolf, D979: Die Ferse springt nach hinten vor, darunter fällt der Lauf gerade ab', async () => {
  const P = ((await lade('k7-wolf-fein')).scene.getObjectByName('Fell') as SkinnedMesh).geometry.attributes.position; let ferse = -9, unten = -9;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); if (Math.abs(P.getX(i)) < .09 || z < .30 || z > .47) continue; if (y > .235 && y < .265) ferse = Math.max(ferse, z); if (y > .15 && y < .18) unten = Math.max(unten, z); }
  assert(ferse - unten > .015, `Ferse ${((ferse - unten) * 100).toFixed(1)} cm hinter dem Mittelfuss (vorher 0,8 cm)`);
});
test('K7-Wolf, D1045: Zwischen den Zehen wächst weniger Haar als darauf, die Krallen setzen oben auf der Zehe an', async () => {
  const { scene } = await lade('k7-wolf-fein'), g = (scene.getObjectByName('Haare') as SkinnedMesh).geometry, P = g.attributes.position, horn = (scene.getObjectByName('Glanz') as SkinnedMesh).geometry.attributes.position; let furche = 0, zehen = 0, oben = 0;
  for (const { ecken: [i, j] } of teileVon(g)) { const x = (Math.abs(P.getX(i)) + Math.abs(P.getX(j))) / 2 - .147, y = P.getY(i), z = P.getZ(i); if (y > .08 || z > -.62 || z < -.70 || Math.abs(x) > .06) continue; zehen++; if ([-.0292, 0, .0292].some(q => Math.abs(x - q) < .0022)) furche++; }
  for (let i = 0; i < horn.count; i++) if (horn.getY(i) < .08 && horn.getZ(i) < -.5) oben = Math.max(oben, horn.getY(i));
  /* D1051: Ganz ohne Haar lag nackte Haut frei. Gleichmässig verteilt wären es 13 %. */ assert(zehen > 60 && furche / zehen < .09, `${furche} von ${zehen} Karten wurzeln in den Furchen`); assert(oben > .038, `Krallen reichen ${(oben * 100).toFixed(1)} cm hoch (vorher 3,5 cm)`);
});

test('D1046: Licht im Pelz hängt am Material des Modells, wirkt auch im Klon und lässt andere Stoffe in Ruhe', async () => {
  const { streulicht } = await import('../src/world/haarzug.js'), { MeshStandardMaterial } = await import('three');
  const m = new MeshStandardMaterial(), fest = new MeshStandardMaterial(); m.userData.streulicht = [.6, 2.4]; streulicht(m); streulicht(m); streulicht(fest);
  const text = (s: InstanceType<typeof MeshStandardMaterial>) => { const sh = { fragmentShader: 'a\n#include <lights_fragment_end>\nb' }; s.onBeforeCompile(sh as never, undefined as never); return sh.fragmentShader; };
  for (const s of [m, m.clone(), m.clone().clone()]) { assert.equal(text(s).split('indirectDiffuse *= 2.400').length, 2, 'genau einmal'); assert(text(s).includes('directDiffuse *= 0.600')); assert.equal(s.customProgramCacheKey(), m.customProgramCacheKey()); }
  assert(!text(fest).includes('*=')); assert.notEqual(fest.customProgramCacheKey(), m.customProgramCacheKey());
  const { scene } = await lade('k7-wolf-fein'); for (const n of ['Fell', 'Haare', 'Fell_fern']) assert.deepEqual(((scene.getObjectByName(n) as SkinnedMesh).material as Material).userData.streulicht, [.6, 2.4], n);
  assert.equal(((scene.getObjectByName('Befall') as SkinnedMesh).material as Material).userData.streulicht, undefined);
});
test('K7-Wolf, D1047: Der Saum der Befallplatten ist gekräuselt und eingerissen, ohne die neuen Masse bleibt die Platte die alte', async () => {
  // Der Baustein aus dem Generator, als Pfad in einer Variablen: Er ist reines JavaScript ohne Typen.
  const pfad = '../tools/tiere/befallbau.mjs', { platte } = await import(pfad) as { platte: (...a: unknown[]) => void }, U = 64;
  const saum = (mehr: object) => { const net = { pos: [], nor: [], col: [], jo: [], we: [], uv: [], idx: [] } as Record<string, number[]>; platte(net, [0, 0, 0], [-1, 0, 0], .32, .25, [[0, 0, 0, 0], [1, 0, 0, 0]], 7, { U, lappig: .3, voll: .4, ...mehr }); const zeile = Array.from({ length: U + 1 }, (_, i) => net.pos.slice((5 * (U + 1) + i) * 3, (5 * (U + 1) + i) * 3 + 3)); return { alle: net.pos, zeile }; };
  // Welligkeit: mittlere Abweichung jedes Saumpunkts von der Mitte seiner Nachbarn im Abstand von drei Punkten.
  const rau = (z: number[][], k: number) => { let s = 0; for (let i = 3; i < z.length - 3; i++) s += Math.abs(z[i][k] - (z[i - 3][k] + z[i + 3][k]) / 2); return s / (z.length - 6); };
  const glatt = saum({}), neu = saum({ kraus: .017, riss: .9 }); assert.deepEqual(saum({ kraus: 0, riss: 0 }).alle, glatt.alle);
  assert(rau(neu.zeile, 1) > 1.5 * rau(glatt.zeile, 1), `Wellen ${(rau(neu.zeile, 1) * 1000).toFixed(1)} mm, vorher ${(rau(glatt.zeile, 1) * 1000).toFixed(1)} mm`); assert(rau(neu.zeile, 0) > 1.2 * rau(glatt.zeile, 0), `Kerben ${(rau(neu.zeile, 0) * 1000).toFixed(1)} mm, vorher ${(rau(glatt.zeile, 0) * 1000).toFixed(1)} mm`);
});
test('K7-Wolf, D1052: Das befallene Tier ist unten verdreckt, das gereinigte sauber, jedes Tier für sich', async () => {
  const { beschmutze, schmutzAn } = await import('../src/world/fellschmutz.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), { baueGelenktier } = await import('../src/world/gelenktier.js'), m = WOLF_K7_FEIN.schmutz!;
  assert(schmutzAn(m, .147, .04, -.64) > .85, 'Pfote'); assert(schmutzAn(m, .145, .14, -.5) > .2 && schmutzAn(m, .145, .14, -.5) < .8, 'Fessel im Übergang'); assert.equal(schmutzAn(m, .145, .30, -.5), 0, 'Lauf'); assert(schmutzAn(m, .02, .88, -1.135) > .3, 'Schnauze');
  for (const [x, y, z] of [[0, 1.05, -.95], [.1, .8, -.75], [.14, .75, 0], [.08, .98, -1.05]]) assert.equal(schmutzAn(m, x, y, z), 0, 'Stirn, Kragen, Flanke und Wange tragen keinen Schlamm');
  const quelle = await lade('k7-wolf-fein'); { const { ziehHaare } = await import('../src/world/haarzug.js'); ziehHaare(quelle.scene); }
  for (const n of m.netze) { const g = (quelle.scene.getObjectByName(n) as SkinnedMesh).geometry; g.computeBoundingBox(); const { min, max } = g.boundingBox!; assert(min.y > -.03 && min.y < .03 && max.y > 1.05 && max.y < 1.25 && min.z < -1.10 && min.z > -1.18, `${n}: Die Höhe im Schatter zählt in Metern der Bindehaltung`); }
  type Stoff = Material & { onBeforeCompile(s: unknown, r: unknown): void };
  const regler = (w: Object3D, n: string) => { const s = { uniforms: {} as Record<string, { value: number }>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <lights_fragment_end>' }, st = (w.getObjectByName(n) as SkinnedMesh).material as Stoff; st.onBeforeCompile(s, undefined); return { ...s, schluessel: st.customProgramCacheKey() }; };
  const a = baueGelenktier(WOLF_K7_FEIN, quelle as never, () => 0, true), b = baueGelenktier(WOLF_K7_FEIN, quelle as never, () => 0, false);
  for (const n of m.netze) {
    const x = regler(a.objekt, n), y = regler(b.objekt, n); assert.equal(x.uniforms.uSchmutz.value, 1, n); assert.equal(y.uniforms.uSchmutz.value, 0, n); assert.equal(x.schluessel, y.schluessel, 'ein Programm für alle'); assert(x.schluessel.includes('streulicht') && x.fragmentShader.includes('indirectDiffuse *= 2.400'), 'Licht im Pelz bleibt');
    assert.equal(x.fragmentShader.split('vSchmutz * uSchmutz').length, 2); assert.equal(x.vertexShader.split('vSchmutz = clamp').length, 2); assert.equal(x.vertexShader.split('vNass = ').length, 2); assert.equal(x.fragmentShader.split('vNass * uSchmutz').length, 2, 'Nässe geht mit dem Schlamm');
    for (const [, u, o] of x.vertexShader.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+)/g)) assert(+u < +o, 'GLSL: untere Grenze zuerst');
  }
  for (const n of ['Befall', 'Glanz']) assert(!regler(a.objekt, n).uniforms.uSchmutz, n);
  // Reinigen im Spiel: Der Schlamm geht mit dem Befall, stetig und ganz.
  const lage = { x: 0, y: 0, z: 0, kurs: 0 }, u = regler(a.objekt, 'Haare').uniforms.uSchmutz; a.zeichne(lage as never, 1 / 60); a.setzeBefall(false); assert.equal(u.value, 1); let zuvor = 1, mitte = 0;
  for (let i = 0; i < 600; i++) { a.zeichne(lage as never, 1 / 60); assert(u.value <= zuvor + 1e-9 && zuvor - u.value < .05, 'kein Sprung'); if (u.value > .2 && u.value < .8) mitte++; zuvor = u.value; }
  assert.equal(u.value, 0); assert(mitte > 10); a.setzeBefall(true); assert.equal(u.value, 1); a.loese(); b.loese();
  // Im Kampf hat jedes Tier schon eigenes Material: Es wird nicht noch einmal geklont, das Leuchten der Ansage hängt daran.
  const s0 = (quelle.scene.getObjectByName('Fell') as SkinnedMesh).material; beschmutze(quelle.scene, m, 1, false); assert.equal((quelle.scene.getObjectByName('Fell') as SkinnedMesh).material, s0);
});

test('K7-Wolf, D1056: Nasses Fell nur auf der Wundseite, der Rand läuft ungleich aus', async () => {
  const { naesseAn } = await import('../src/world/fellschmutz.js'), { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js'), m = WOLF_K7_FEIN.schmutz!.nass!;
  assert(naesseAn(m, -.13, .72, -.35) > .95, 'Wunde'); assert(naesseAn(m, -.12, .80, -.62) > .5, 'Hals davor');
  for (const [wo, x, y, z] of [['Stirn', 0, 1.05, -.95], ['Schnauze', -.02, .92, -1.1], ['Lauf', -.14, .30, -.5], ['Keule', -.12, .7, .35], ['gesunde Flanke', .14, .72, -.35]] as [string, number, number, number][]) assert.equal(naesseAn(m, x, y, z), 0, wo);
  // Kein Ring: Rund um die Wunde liegt die Grenze (halb nass) verschieden weit draussen.
  const weit: number[] = []; for (let i = 0; i < 60; i++) { const w = i / 60 * Math.PI * 2, y = Math.sin(w), z = Math.cos(w); let r = .2; for (; r < .6 && naesseAn({ ...m, bauch: [-2, -1] }, -.13, .72 + y * r, -.35 + z * r * m.streck) > .5; r += .004); weit.push(r); }
  const mitte = weit.reduce((a, b) => a + b) / 60, streu = Math.sqrt(weit.reduce((a, b) => a + (b - mitte) ** 2, 0) / 60); assert(streu > .015 && Math.max(...weit) - Math.min(...weit) > .06, `Rand streut ${(streu * 100).toFixed(1)} cm, ${Math.min(...weit).toFixed(2)} bis ${Math.max(...weit).toFixed(2)} m`);
});

test('K7-Wolf, D1049: Die Ohren sind gross wie im Zielbild', async () => {
  const F = ((await lade('k7-wolf-fein')).scene.getObjectByName('Fell') as SkinnedMesh).geometry.attributes.position; let oben = 0;
  for (let i = 0; i < F.count; i++) if (Math.abs(F.getX(i)) > .04) oben = Math.max(oben, F.getY(i));
  assert(oben > 1.135, `Ohrspitze auf ${oben.toFixed(3)} m (vorher 1,125)`);
});

test('K7-Wolf, D1050: Unter der Wunde liegt das Haar kurz an, statt durch das Gewebe zu stechen', async () => {
  const g = ((await lade('k7-wolf-fein')).scene.getObjectByName('Haare') as SkinnedMesh).geometry, P = g.attributes.position, auf: Record<string, number[]> = { krank: [], gesund: [] };
  for (const { ecken } of teileVon(g)) {   // Überstand: So viel weiter aussen als seine Wurzel endet ein Haar, gemessen um die Rumpfmitte.
    const r = (i: number) => Math.hypot(P.getX(i), P.getY(i) - .80), i = ecken[0], x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(x) < .06 || y < .62 || y > .92 || z < -.55 || z > -.12) continue;
    auf[x < 0 ? 'krank' : 'gesund'].push(Math.max(...ecken.map(r)) - r(i));
  }
  const k = wert(auf.krank, .95), ge = wert(auf.gesund, .95); assert(auf.krank.length > 40 && auf.gesund.length > 80, `${auf.krank.length} und ${auf.gesund.length} Karten`); assert(k < .036 && ge > .08, `Die längsten stehen krank ${(k * 100).toFixed(1)} cm ab (vorher 4,8), gesund ${(ge * 100).toFixed(1)} cm`);
});

test('K7-Wolf, D1051: Die Vorderpfote ist schmal', async () => {
  const P = ((await lade('k7-wolf-fein')).scene.getObjectByName('Fell') as SkinnedMesh).geometry.attributes.position; let l = -9, r = 9;
  for (let i = 0; i < P.count; i++) if (P.getZ(i) < -.64 && P.getZ(i) > -.68 && P.getY(i) < .06 && P.getX(i) > .05) { l = Math.max(l, P.getX(i)); r = Math.min(r, P.getX(i)); }
  assert(l - r < .118, `Vorderpfote ${((l - r) * 100).toFixed(1)} cm breit (vorher 12,9)`);
});

test('K7-Wolf, D1301: Das Rumpffell steht in Locken mit eigenem Ton, nicht als gleichmässiger Flaum', async () => {
  const g = ((await lade('k7-wolf-fein')).scene.getObjectByName('Haare') as SkinnedMesh).geometry, P = g.attributes.position, C = g.attributes.color, karten: { m: number[]; l: number }[] = [];
  for (const { ecken } of teileVon(g)) {   // gesunde Flanke
    const m = [0, 1, 2].map(k => ecken.reduce((s, i) => s + P.getComponent(i, k), 0) / ecken.length); if (m[0] < .05 || m[1] < .56 || m[1] > .86 || m[2] < -.60 || m[2] > .18) continue;
    karten.push({ m, l: Math.log(ecken.reduce((s, i) => s + .3 * C.getX(i) + .5 * C.getY(i) + .2 * C.getZ(i), 0) / ecken.length + .003) });
  }
  // Unterschied zweier Karten im Abstand einer Locke gegen den zweier Nachbarn in derselben Locke (Logarithmus der Helligkeit).
  let nah = 0, zahlNah = 0, fern = 0, zahlFern = 0; karten.forEach((a, i) => { for (const b of karten.slice(i + 1)) { const d = Math.hypot(...a.m.map((v, k) => v - b.m[k])); if (d < .018) { nah += (a.l - b.l) ** 2; zahlNah++; } else if (d > .06 && d < .09) { fern += (a.l - b.l) ** 2; zahlFern++; } } });
  const [n, f] = [Math.sqrt(nah / zahlNah), Math.sqrt(fern / zahlFern)]; assert(karten.length > 420, `${karten.length} Karten (vorher 310)`); assert(f > .75, `von Locke zu Locke ${f.toFixed(2)} (vorher 0,58)`); assert(f > 1.25 * n, `innerhalb einer Locke ${n.toFixed(2)}`);
});

test('K7-Wolf, D1302: Die offene Wunde ist im Stoff wärmer als vorher, damit sie sich im Spiellicht vom Fell abhebt', async () => {
  const { default: sharp } = await import('sharp'), roh = await readFile(new URL('../public/creatures/k7-wolf-fein.glb', import.meta.url)), n = roh.readUInt32LE(12), kopf = JSON.parse(roh.subarray(20, 20 + n).toString('utf8'));
  const sicht = kopf.bufferViews[kopf.images.find((b: { name?: string }) => b.name === 'Befall_farbe').bufferView], ab = 28 + n + (sicht.byteOffset ?? 0), { data, info } = await sharp(roh.subarray(ab, ab + sicht.byteLength)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { position: P, uv, color: C } = ((await lade('k7-wolf-fein')).scene.getObjectByName('Befall') as SkinnedMesh).geometry.attributes, linear = (v: number) => (v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4), s = [0, 0, 0]; let zahl = 0;
  for (let i = 0; i < P.count; i++) {
    if (P.getX(i) > -.1 || P.getY(i) < .62 || P.getY(i) > .84 || P.getZ(i) < -.56 || P.getZ(i) > -.27) continue;
    const x = ((Math.round(uv.getX(i) * info.width) % info.width) + info.width) % info.width, y = Math.min(info.height - 1, Math.max(0, Math.round(uv.getY(i) * info.height))), o = (y * info.width + x) * 4; if (data[o + 3] < 128) continue;
    for (let k = 0; k < 3; k++) s[k] += linear(data[o + k]) * C.getComponent(i, k); zahl++;
  }
  assert(zahl > 600); assert(s[0] / s[2] > 1.18 && s[0] / s[2] < 1.45, `Rot zu Blau ${(s[0] / s[2]).toFixed(2)} (vorher 1,08)`);
});

test('K7-Wolf, D1303: Dicke Pilzdächer haben einen weichen Saum ohne Zähne', async () => {
  const pfad = '../tools/tiere/befallbau.mjs', { platte } = await import(pfad) as { platte: (...a: unknown[]) => void }, U = 64;
  const zaehne = (mehr: object) => { const net = { pos: [], nor: [], col: [], jo: [], we: [], uv: [], idx: [] } as Record<string, number[]>; platte(net, [0, 0, 0], [-1, 0, 0], .32, .25, [[0, 0, 0, 0], [1, 0, 0, 0]], 7, { U, voll: .4, ...mehr }); const z = Array.from({ length: U + 1 }, (_, i) => net.pos[(5 * (U + 1) + i) * 3]); let s = 0; for (let i = 3; i < z.length - 3; i++) s += Math.abs(z[i] - (z[i - 3] + z[i + 3]) / 2); return s / (z.length - 6) * 1000; };
  const alt = zaehne({ dicke: .024, lappig: .30, kraus: .017, riss: .9 }), neu = zaehne({ dicke: .036, lappig: .34, kraus: .015, riss: .15 }); assert(neu < .75 * alt, `Zähne ${neu.toFixed(1)} mm, vorher ${alt.toFixed(1)} mm`);
});
