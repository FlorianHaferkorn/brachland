/**
 * D762–D764: Tiere mit Gelenken, die das Spiel ausliefert — Flussvater am Wehr, Myzelmolch und K7-Wolf.
 * Geprüft wird das verformte Netz, nicht das Skelett: Bodenlage, stehende Füsse, geschlossener Kiefer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Box3, Vector3, type AnimationClip, type Object3D, type SkinnedMesh } from 'three';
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
  assert(dreiecke(false) < (fein ? 52000 : 40000), String(dreiecke(false))); assert(dreiecke(true) < 5000, String(dreiecke(true)));
  for (const c of modell.animations) {
    const p = stelle(modell.scene, modell.animations, c.name);
    for (let i = 0; i <= 8; i++) { p.bei(p.dauer * i / 8 * .999); const u = huelle(alle.filter(n => n.name === 'Fell'), 5).min.y; assert(u > -.09, `${c.name} ${i}: tiefster Punkt ${u.toFixed(3)} m`); }
    p.ende();
  }
  const dt = 1 / 100, ort = new Vector3();
  for (const tempo of [.6, 1.4]) {
    const wolf = baueGelenktier(art, modell, () => 0), lauf = { x: 0, y: 0, z: 0, kurs: 0 };
    const pfoten = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => ({ k: wolf.objekt.getObjectByName(n)!, vor: null as Vector3 | null, stand: 0, rutsch: 0 }));
    for (let i = 0; i < 400; i++) {
      lauf.z -= tempo * dt; wolf.zeichne(lauf, dt); wolf.objekt.updateMatrixWorld(true);
      if (i < 60) continue;
      for (const f of pfoten) { const p = f.k.getWorldPosition(ort).clone(); if (f.vor && p.y < .04) { f.stand++; f.rutsch += Math.hypot(p.x - f.vor.x, p.z - f.vor.z); } f.vor = p; }
    }
    for (const f of pfoten) { assert(f.stand > 120, f.k.name); assert(f.rutsch / (f.stand * dt) < tempo * .12, `${f.k.name} bei ${tempo} m/s: ${(f.rutsch / (f.stand * dt)).toFixed(3)} m/s Rutschen`); }
    const sichtbar = () => netze(wolf.objekt).filter(n => n.visible).map(n => n.name).sort();
    assert.deepEqual(sichtbar(), ['Befall', ...art.koerper].sort());
    wolf.setzeBefall(false); assert.deepEqual(sichtbar(), [...art.koerper].sort());
    wolf.setzeAbstand(30); assert.deepEqual(sichtbar(), ['Fell_fern']);
    wolf.setzeBefall(true); assert.deepEqual(sichtbar(), ['Befall_fern', 'Fell_fern']);
    wolf.loese();
  }
  if (!fein) return;
  // D841: Krank lauert er mit dem Kopf unter der Rückenlinie, geheilt richtet er sich auf. Die Pfoten stehen dabei still.
  const wolf = baueGelenktier(art, modell, () => 0), steh = { x: 0, y: 0, z: 0, kurs: 0 }, h = (n: string) => wolf.objekt.getObjectByName(n)!.getWorldPosition(new Vector3());
  const warte = (s: number, je?: () => void) => { for (let i = 0; i < s / dt; i++) { wolf.zeichne(steh, dt); wolf.objekt.updateMatrixWorld(true); je?.(); } };
  warte(1); const vor = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(h); let weit = 0, kopf = 0;
  warte(3.4, () => { ['FFL', 'FFR', 'FFBL', 'FFBR'].forEach((n, i) => { weit = Math.max(weit, h(n).distanceTo(vor[i])); }); kopf = Math.max(kopf, h('Head').y); });
  assert(weit < .004, `Pfoten wandern im Lauern ${weit.toFixed(4)} m`); assert(kopf < h('Torso').y - .02, `Kopf ${kopf.toFixed(2)} m`);
  assert(Math.abs(vor[0].x - vor[1].x) > .38, 'vorn breit gestellt');
  wolf.setzeBefall(false); warte(1); assert(h('Head').y > kopf + .15, 'geheilt hebt er den Kopf'); wolf.loese();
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
      assert((fein ? g.z > 8 && g.z < 9.4 : g.z > 5 && g.z < 7.5) && g.y < 4.2 && g.x < 5.5, `${name}: ${g.toArray().map(x => x.toFixed(2)).join(' × ')} m`);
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
