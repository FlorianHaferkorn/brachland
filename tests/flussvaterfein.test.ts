/**
 * D1020–D1022: Der Flussvater in der feinen Fassung (`?tierfein=1`): Grundform, Atmung, Trägheit und Wasser am Körper.
 * Ein anderes Modell prüfen: `env flussvater-fein=<pfad.glb> npx tsx --test tests/flussvaterfein.test.ts`. Am Stand D843 scheitert die Datei.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Group, MeshStandardMaterial, Quaternion, ShaderLib, Vector3, type WebGLRenderer, type WebGLProgramParametersWithUniforms, type AnimationClip, type Object3D, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';

const { armzug, WEHRCLIP, ZEITMASS } = await import('../src/scenes/Flussvater.js'), { nasserGlanz, welswasser, WELSKUGEL } = await import('../src/world/welswasser.js');
const modell = await lade('flussvater-fein'), { scene, animations } = modell, netz = (n: string) => scene.getObjectByName(n) as SkinnedMesh, haut = netz('Haut');
const alle = ['Haut', 'Augen', 'Befall'].map(netz), LAGEN = Object.values(WEHRCLIP);
function stelle(s: Object3D, clips: AnimationClip[], name: string) {
  const mixer = new AnimationMixer(s), clip = clips.find(c => c.name === name)!; mixer.clipAction(clip).play();
  return { dauer: clip.duration, bei(t: number) { mixer.setTime(t); s.updateMatrixWorld(true); haut.skeleton.update(); }, ende() { mixer.stopAllAction(); } };
}
/** Stärkstes Gelenk je Ecke. */
const gelenk = (n: SkinnedMesh, i: number) => { const { skinIndex: j, skinWeight: w } = n.geometry.attributes; let b = 0; for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > w.getComponent(i, b)) b = k; return n.skeleton.bones[j.getComponent(i, b)].name; };

test('D1020 Barteln: so lang wie zwei Köpfe breit, an der Wurzel armdick, über dem Wasser getragen', () => {
  const p = stelle(scene, animations, 'Stauen'); p.bei(0); const v = new Vector3(), kopf = [9, -9];
  for (let i = 0; i < haut.geometry.attributes.position.count; i++) { if (gelenk(haut, i) !== 'Kopf') continue; haut.getVertexPosition(i, v).applyMatrix4(haut.matrixWorld); if (v.z < -3.4 && Math.abs(v.x) < .75) { kopf[0] = Math.min(kopf[0], v.x); kopf[1] = Math.max(kopf[1], v.x); } }
  for (const L of ['L', 'R']) {
    const punkte: Vector3[] = []; for (let i = 0; i < haut.geometry.attributes.position.count; i++) if (gelenk(haut, i).startsWith('Bartel') && gelenk(haut, i).endsWith('_' + L)) punkte.push(haut.getVertexPosition(i, v).clone().applyMatrix4(haut.matrixWorld));
    // Weg über die Mitten: von der Wurzel zum jeweils nächsten ungesehenen Ring.
    const wurzel = scene.getObjectByName('Bartel_' + L)!.getWorldPosition(new Vector3()); let ort = wurzel.clone(), lang = 0; const rest = new Set(punkte);
    while (rest.size) { let naechster: Vector3 | null = null, d = .32; for (const q of rest) { const w = q.distanceTo(ort); if (w < .09) rest.delete(q); else if (w < d) { d = w; naechster = q; } } if (!naechster) break; const ring = punkte.filter(q => q.distanceTo(naechster!) < .10), m = ring.reduce((s, q) => s.add(q), new Vector3()).divideScalar(ring.length); lang += m.distanceTo(ort); ort = m; }
    assert(lang > 1.7 * (kopf[1] - kopf[0]), `Bartel ${L}: ${lang.toFixed(2)} m, Kopf ${(kopf[1] - kopf[0]).toFixed(2)} m breit`);
    const nah = punkte.filter(q => q.distanceTo(wurzel) < .16); let dick = 0; for (const a of nah) for (const b of nah) if (Math.abs(a.y - b.y) > dick && Math.hypot(a.x - b.x, a.z - b.z) < .05) dick = Math.abs(a.y - b.y); assert(dick > .10, `Bartel ${L} an der Wurzel ${(dick * 100).toFixed(1)} cm dick`);
    assert(Math.max(...punkte.map(q => q.y)) > .1, 'über dem Wasserspiegel');
  }
  p.ende();
});

test('D1020 Atmung: erst öffnet das Maul, dann hebt sich der Kiemendeckel, neun- bis zwölfmal in der Minute', () => {
  for (const [lage, name] of Object.entries(WEHRCLIP)) {
    const p = stelle(scene, animations, name), n = 40, lagen: Record<string, Quaternion[]> = { Kiefer: [], Kiemendeckel_L: [], Kiemendeckel_R: [] };
    for (let i = 0; i < n; i++) { p.bei(p.dauer * i / n); for (const g of Object.keys(lagen)) lagen[g].push(scene.getObjectByName(g)!.quaternion.clone()); }
    // Ruhe ist die Mitte des längsten Stillstands; von dort zählt der Ausschlag.
    const weg = Object.fromEntries(Object.entries(lagen).map(([g, l]) => { const still = l.map((q, i) => l[(i + 1) % n].angleTo(q) + q.angleTo(l[(i + n - 1) % n])), ruhe = l[still.indexOf(Math.min(...still))], a = l.map(q => ruhe.angleTo(q) * 57.3); return [g, a]; }));
    const spitze = (l: number[]) => l.indexOf(Math.max(...l)) / n, spanne = (g: string) => Math.max(...weg[g]);
    assert(spanne('Kiefer') > 1.5 && spanne('Kiefer') < 6, `${name}: Kiefer ${spanne('Kiefer').toFixed(1)}°`);
    for (const g of ['Kiemendeckel_L', 'Kiemendeckel_R']) { assert(spanne(g) > 3 && spanne(g) < 10, `${name}: ${g} ${spanne(g).toFixed(1)}°`); const nach = (spitze(weg[g]) - spitze(weg.Kiefer) + 1) % 1; assert(nach > .15 && nach < .45, `${name}: ${g} folgt dem Maul um ${nach.toFixed(2)} Züge`); }
    const takt = 60 / (p.dauer / ZEITMASS[lage as keyof typeof ZEITMASS]); assert(takt > 8.5 && takt < 12.5, `${name}: ${takt.toFixed(1)} Züge je Minute`);
    p.ende();
  }
});

test('D1021 Befall: Die Signalfarbe steht nur in kleinen Köpfen von Fruchtkörpern, einige Dutzend, nie als Fläche', () => {
  const { color, position } = netz('Befall').geometry.attributes, v = new Vector3(), koepfe: { m: Vector3; r: number; n: number }[] = [];
  for (let i = 0; i < color.count; i++) { if (color.getZ(i) - color.getX(i) < .12) continue; v.fromBufferAttribute(position, i); const k = koepfe.find(k => k.m.distanceTo(v) < .05 && k.n < 24); if (k) { k.r = Math.max(k.r, k.m.distanceTo(v)); k.n++; } else koepfe.push({ m: v.clone(), r: 0, n: 1 }); }
  assert(koepfe.length >= 24 && koepfe.length <= 72, `${koepfe.length} Köpfe`); assert(koepfe.every(k => k.r < .05), 'Kopf zu gross');
  for (let i = 0; i < haut.geometry.attributes.color.count; i++) assert(haut.geometry.attributes.color.getZ(i) - haut.geometry.attributes.color.getX(i) < .05, 'Signalfarbe auf der Haut');
});

test('D1021 Nasse Haut: Beide Zusätze greifen im Programm dieser three-Fassung', () => {
  const m = nasserGlanz(new MeshStandardMaterial()), sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(sh, null as unknown as WebGLRenderer); assert(sh.fragmentShader.includes('radiance *= mix('), 'Spiegelung nicht verdeckt'); assert(sh.fragmentShader.includes('totalEmissiveRadiance += vColor.rgb'), 'Köpfe leuchten nicht');
  assert(sh.fragmentShader.indexOf('radiance *= mix(') < sh.fragmentShader.indexOf('#include <lights_fragment_end>'), 'Zusatz steht hinter der Beleuchtung'); assert.equal(nasserGlanz(m), m);
});

test('D1022 Arme und Kopf fahren aus der Ruhe an, schwingen nicht nach, die Anteile der Lagen bleiben zusammen 1', () => {
  const z = { auf: 0, tempo: 0 }, ab = { auf: 1, tempo: 0 }, dt = 1 / 60; let t90 = 0, hoechst = 0, erst = 0;
  for (let i = 1; i <= 600; i++) { armzug(z, 1, dt); armzug(ab, 0, dt); if (i === 1) erst = z.auf / dt; if (!t90 && z.auf > .9) t90 = i * dt; hoechst = Math.max(hoechst, z.auf); assert(Math.abs(z.auf + ab.auf - 1) < 1e-9); }
  // 1,15 rad Neigung: Im ersten Bild höchstens 5° je Sekunde, vorher 46.
  assert(erst * 1.15 * 57.3 < 5, `Anfahrt ${(erst * 65.9).toFixed(1)}° je Sekunde`); assert(hoechst < 1.001, 'schwingt über'); assert(t90 > 2 && t90 < 4, `90 % nach ${t90.toFixed(1)} s`);
});

test('D1022 Hülle für die Sichtprüfung fasst das ganze Tier in jeder Lage, auch mit angelegten Armen', () => {
  const v = new Vector3(), c = WELSKUGEL.center, arme = ['Filterbogen_L', 'Filterbogen_R'].map(n => scene.getObjectByName(n)!);
  for (const name of LAGEN) for (const an of [0, 1.15]) { const p = stelle(scene, animations, name); p.bei(p.dauer * .4);
    for (const a of arme) { const q = new Quaternion(); for (let e = a.parent; e && e !== scene; e = e.parent) q.premultiply(e.quaternion); a.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0).applyQuaternion(q.invert()), an)); } scene.updateMatrixWorld(true); haut.skeleton.update();
    for (const n of alle) { n.skeleton.update(); const m = c.clone().applyMatrix4(n.matrixWorld); for (let i = 0; i < n.geometry.attributes.position.count; i += 3) { const w = n.getVertexPosition(i, v).applyMatrix4(n.matrixWorld).distanceTo(m); assert(w < WELSKUGEL.radius, `${name}: ${n.name} ${w.toFixed(2)} m vor der Mitte`); } } p.ende(); }
});

test('D1022 Wassersaum liegt an der Haut, wo der Spiegel sie schneidet; Fäden enden auf Rücken oder Wasser', () => {
  assert(haut.userData.wasser, 'Datei ohne Spanten'); const traeger = new Group(); traeger.add(scene); traeger.updateMatrixWorld(true); const w = welswasser(haut, haut.userData.wasser), v = new Vector3(), P = haut.geometry.attributes.position;
  for (const [name, pegel] of [['Stauen', -.1], ['Wehrhaltung', -.1], ['Geheilt', -.45]] as const) {
    const p = stelle(scene, animations, name); p.bei(p.dauer * .3); w.schritt(1 / 60, traeger, [pegel, pegel], 1, 1);
    const rumpf: [number, number][] = []; for (let i = 0; i < P.count; i++) { if (/Bartel|flosse/.test(gelenk(haut, i))) continue; haut.getVertexPosition(i, v).applyMatrix4(haut.matrixWorld); if (Math.abs(v.y - pegel) < .035) rumpf.push([Math.abs(v.x), v.z]); }
    const ort = w.saum.geometry.attributes.position, kraft = w.saum.geometry.attributes.kraft; let zahl = 0, mittel = 0, schlimm = 0, wo = '';
    // Abstand in der Wasserebene zur nächsten Hautecke auf Spiegelhöhe; die Ecken liegen rund drei Zentimeter auseinander.
    for (let e = 1; e < ort.count; e += 4) { if (kraft.getX(e) < .5) continue; const x = Math.abs(ort.getX(e)) - .04, z = ort.getZ(e), d = Math.min(...rumpf.map(r => Math.hypot(r[0] - x, r[1] - z))); zahl++; mittel += d; if (d > schlimm) { schlimm = d; wo = `z ${z.toFixed(2)}`; } }
    assert(zahl > 12, `${name}: nur ${zahl} Stellen am Wasser`); assert(mittel / zahl < .05 && schlimm < .14, `${name}: Saum im Mittel ${(mittel / zahl * 100).toFixed(1)} cm neben der Haut, höchstens ${(schlimm * 100).toFixed(1)} cm (${wo})`);
    const ab = w.strom.geometry.attributes.ab; for (let i = 0; i < ab.count; i++) assert(ab.getY(i) - ab.getW(i) > pegel - .01, 'Faden unter dem Wasser'); p.ende();
  }
  // Hebt er den Kopf aus dem Wasser, bleibt dort kein Schaum in der Luft stehen.
  const p = stelle(scene, animations, 'Wehrhaltung'); p.bei(1); w.schritt(1 / 60, traeger, [-.9, -.9], 1, 1); const k = w.saum.geometry.attributes.kraft; let vorn = 0; for (let e = 0; e < 4 * 6; e++) vorn = Math.max(vorn, k.getX(e)); assert(vorn < .05, 'Schaum vor dem gehobenen Kopf'); p.ende(); w.loese();
});
