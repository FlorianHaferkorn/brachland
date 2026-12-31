/**
 * D1020–D1024, D1317, D1319: Der Flussvater in der feinen Fassung (`?tierfein=1`): Grundform, Atmung, Trägheit, Wasser am Körper und Bewegungen im Echtzeitkampf.
 * Ein anderes Modell prüfen: `env flussvater-fein=<pfad.glb> npx tsx --test tests/flussvaterfein.test.ts`. Am Stand D843 scheitert die Datei.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { AnimationMixer, Group, MeshStandardMaterial, Quaternion, Ray, ShaderLib, Vector3, type WebGLRenderer, type WebGLProgramParametersWithUniforms, type AnimationClip, type Object3D, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';
import { blickAuf, SCHRITT } from '../src/kampf/echtzeit.js';
import { baueRegentenkampf, grosseFassung, regentenbild, simuliereRegent } from '../src/spiel/regentenkampf.js';
import { ladeRegent } from '../tools/regentsim.js';

const { armzug, drehe, fallmass, kampfclip, kampfzusatz, mischerstand, WEHRCLIP, ZEITMASS, zielzug } = await import('../src/scenes/Flussvater.js'), { FELD, GISCHT, nasserGlanz, welswasser, WELLENFELD, WELSKUGEL } = await import('../src/world/welswasser.js');
const modell = await lade('flussvater-fein'), { scene, animations } = modell, netz = (n: string) => scene.getObjectByName(n) as SkinnedMesh, haut = netz('Haut');
const KIEFER = scene.getObjectByName('Kiefer')!.quaternion.clone(), alle = ['Haut', 'Augen', 'Befall'].map(netz), LAGEN = Object.values(WEHRCLIP);
function stelle(s: Object3D, clips: AnimationClip[], name: string) {
  const mixer = new AnimationMixer(s), clip = clips.find(c => c.name === name)!; mixer.clipAction(clip).play();
  return { dauer: clip.duration, bei(t: number) { mixer.setTime(t); s.updateMatrixWorld(true); haut.skeleton.update(); }, ende() { mixer.stopAllAction(); } };
}
const misch = (a: number, b: number, t: number) => a + (b - a) * t;
/** Stärkstes Gelenk je Ecke. */
const gelenk = (n: SkinnedMesh, i: number) => { const { skinIndex: j, skinWeight: w } = n.geometry.attributes; let b = 0; for (let k = 1; k < 4; k++) if (w.getComponent(i, k) > w.getComponent(i, b)) b = k; return n.skeleton.bones[j.getComponent(i, b)].name; };

/** Mittellinie einer Bartel von der Wurzel zur Spitze in der laufenden Haltung: Orte, Weg bis dorthin und Dicke. */
function bartel(L: string) {
  const v = new Vector3(), punkte: Vector3[] = [], P = haut.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const g = gelenk(haut, i); if (g.startsWith('Bartel') && g.endsWith('_' + L)) punkte.push(haut.getVertexPosition(i, v).clone().applyMatrix4(haut.matrixWorld)); }
  // Über die Mitten: zum jeweils nächsten ungesehenen Ring.
  const m = [scene.getObjectByName('Bartel_' + L)!.getWorldPosition(new Vector3())], weg = [0], rest = new Set(punkte);
  while (rest.size) { const ort = m[m.length - 1]; let naechster: Vector3 | null = null, d = .32; for (const q of rest) { const w = q.distanceTo(ort); if (w < .075) rest.delete(q); else if (w < d) { d = w; naechster = q; } } if (!naechster) break; const ring = punkte.filter(q => q.distanceTo(naechster!) < .085), o = ring.reduce((s, q) => s.add(q), new Vector3()).divideScalar(ring.length); weg.push(weg[weg.length - 1] + o.distanceTo(ort)); m.push(o); }
  const lang = weg[weg.length - 1], quer: number[][] = Array.from({ length: 10 }, () => []);
  // Dicke: grösster Abstand zweier Ecken desselben Rings, quer zur Bahn.
  for (const q of punkte) { let nah = 9, s = 0, r0 = new Vector3(); for (let i = 1; i < m.length; i++) { const r = m[i].clone().sub(m[i - 1]), t = Math.min(1, Math.max(0, q.clone().sub(m[i - 1]).dot(r) / r.lengthSq())), w = q.distanceTo(m[i - 1].clone().addScaledVector(r, t)); if (w < nah) { nah = w; r0 = r.normalize(); s = (weg[i - 1] + t * (weg[i] - weg[i - 1])) / lang; } } let breit = 0; for (const o of punkte) { const w = o.distanceTo(q); if (w < .16 && w > breit && Math.abs(o.clone().sub(q).dot(r0)) < .3 * w) breit = w; } quer[Math.min(9, Math.floor(s * 10))].push(breit); }
  return { m, weg, lang, dick: quer.map(l => l.sort((a, b) => a - b)[l.length >> 1] ?? 0) };
}

test('D1023 Barteln wie in Studie 02: an der Wurzel ein Zwölftel der Maulbreite, stark verjüngt, die rechte hängt bis ans Wasser, die linke steigt, beide Spitzen rollen ein', () => {
  const p = stelle(scene, animations, 'Wehrhaltung'); p.bei(0); const v = new Vector3(), P = haut.geometry.attributes.position; let maul = 0; for (let i = 0; i < P.count; i++) if (gelenk(haut, i) === 'Kiefer') maul = Math.max(maul, 2 * Math.abs(haut.getVertexPosition(i, v).applyMatrix4(haut.matrixWorld).x));
  // Am Zielbild gemessen, in Maulbreiten: Wurzel .08, nach einem Zehntel der Länge .06, Mitte .045 bis .049 (also rund .78 davon), Spitze .02.
  const mist: string[] = [], masse: string[] = [`Maul ${maul.toFixed(2)} m`];
  for (const L of ['R', 'L']) { const b = bartel(L), y = b.m.map(q => q.y), tief = Math.min(...y), hoch = Math.max(...y), wo = b.weg[y.indexOf(L === 'R' ? tief : hoch)] / b.lang, spitze = y[y.length - 1];
    masse.push(`${L}: ${b.lang.toFixed(2)} m lang, dick ${b.dick.map(d => (d * 100).toFixed(1)).join('/')} cm, Wurzel ${y[0].toFixed(2)}, tiefster ${tief.toFixed(2)}, höchster ${hoch.toFixed(2)}, Wende bei ${(wo * 100).toFixed(0)} %, Spitze ${spitze.toFixed(2)}`);
    if (b.lang < 1.4 * maul) mist.push(`${L} zu kurz`); if (b.dick[1] / maul > .085 || b.dick[1] / maul < .04) mist.push(`${L} Wurzel ${(b.dick[1] / maul).toFixed(3)} der Maulbreite`); if (b.dick[5] > .82 * b.dick[1] || b.dick[9] > .35 * b.dick[1]) mist.push(`${L} verjüngt sich zu wenig`);
    if (L === 'R' && (tief < -.25 || tief > .12 || wo < .3 || wo > .75 || spitze < tief + .2)) mist.push('R hängt nicht bis ans Wasser und rollt ein'); if (L === 'L' && (hoch < y[0] + .3 || wo < .35 || wo > .85 || spitze > hoch - .25)) mist.push('L steigt nicht und rollt ein'); }
  // Kinnbarteln: weiche Fäden, unregelmässig lang. Jeder ist ein eigenes kleines, langes Teil, das ganz am Kiefer hängt (kurze breite Teile sind Stücke der Hautabwicklung).
  const I = haut.geometry.index!, zu = Array.from({ length: P.count }, (_, i) => i), kopf = (i: number): number => { while (zu[i] !== i) i = zu[i] = zu[zu[i]]; return i; }; for (let t = 0; t < I.count; t += 3) for (const k of [1, 2]) zu[kopf(I.getX(t + k))] = kopf(I.getX(t));
  const teile = new Map<number, number[]>(); for (let i = 0; i < P.count; i++) { const k = kopf(i); if (!teile.has(k)) teile.set(k, []); teile.get(k)!.push(i); }
  const faeden = [...teile.values()].filter(l => l.length > 40 && l.length < 160 && l.every(i => gelenk(haut, i) === 'Kiefer')).map(l => { const q = l.map(i => new Vector3().fromBufferAttribute(P, i)), y = q.map(e => e.y), oben = Math.max(...y), unten = Math.min(...y), mitte = q.filter(e => Math.abs(e.y - misch(oben, unten, .55)) < (oben - unten) * .07); return { lang: oben - unten, dick: Math.max(...mitte.map(a => Math.max(...mitte.map(b => Math.abs(a.x - b.x))))) }; }).filter(f => f.lang > 2.2 * f.dick);
  masse.push(`Kinn: ${faeden.map(f => `${(f.lang * 100).toFixed(0)}/${(f.dick * 100).toFixed(1)}`).join(', ')} cm lang/dick`); console.log(masse.join('\n'));
  if (faeden.length < 4) mist.push(`nur ${faeden.length} Kinnbarteln`); else { const l = faeden.map(f => f.lang); if (Math.max(...l) < 1.5 * Math.min(...l)) mist.push('Kinnbarteln gleich lang'); if (faeden.some(f => f.dick > .055)) mist.push('Kinnbarteln zu dick'); }
  p.ende(); assert.equal(mist.length, 0, mist.join('; '));
});

test('D1023 Wurzelvorhang: Aussen an beiden Armen hängen dichte Strähnen bis auf Wasser oder Ufer, keine Stäbe in der Luft', () => {
  const p = stelle(scene, animations, 'Wehrhaltung'); p.bei(0); const B = netz('Befall'), v = new Vector3(); B.skeleton.update(); const P = B.geometry.attributes.position, I = B.geometry.index!, W = Array.from({ length: P.count }, (_, i) => B.getVertexPosition(i, v).applyMatrix4(B.matrixWorld).clone());
  // Von vorn gesehen: Welcher Teil der Fläche aussen am Arm, vom Wasser bis einen Meter darüber, ist bedeckt?
  for (const [seite, x0, x1] of [['rechts', 1.05, 1.75], ['links', -1.55, -.95]] as const) { const S = 28, H = 24, voll = new Uint8Array(S * H);
    for (let t = 0; t < I.count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => W[I.getX(t + k)]), n = 6; if (Math.max(a.x, b.x, c.x) < x0 || Math.min(a.x, b.x, c.x) > x1 || Math.min(a.y, b.y, c.y) > .9) continue; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, x = a.x * (1 - u - w) + b.x * u + c.x * w, y = a.y * (1 - u - w) + b.y * u + c.y * w, s = Math.floor((x - x0) / (x1 - x0) * S), h = Math.floor((y + .05) / .95 * H); if (s >= 0 && s < S && h >= 0 && h < H) voll[h * S + s] = 1; } }
    const anteil = (h0: number, h1: number) => { let z = 0; for (let h = h0; h < h1; h++) for (let s = 0; s < S; s++) z += voll[h * S + s]; return z / S / (h1 - h0); }, unten = anteil(0, H / 3), oben = anteil(H / 3 * 2, H); console.log(`Vorhang ${seite}: ${(oben * 100).toFixed(0)} % oben, ${(unten * 100).toFixed(0)} % am Wasser`);
    assert(oben > .9 && unten > .8, `${seite}: ${(oben * 100).toFixed(0)} % oben, ${(unten * 100).toFixed(0)} % am Wasser bedeckt`); }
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
  const w = nasserGlanz(new MeshStandardMaterial(), true), sw = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
  w.onBeforeCompile(sw, null as unknown as WebGLRenderer); assert(sw.fragmentShader.includes('material.specularColorBlended = vec3(.02)'), 'D1370: Wasserfilm fehlt'); assert(!sh.fragmentShader.includes('vec3(.02)'), 'Vorgabe verändert'); assert.notEqual(w.customProgramCacheKey(), m.customProgramCacheKey());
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
    // Abstand in der Wasserebene zur nächsten Hautecke auf Spiegelhöhe; die Ecken liegen rund drei Zentimeter auseinander. Geheilt liegt der Spiegel tiefer, dort zieht der Saum vor der offenen Kiemenkammer vorbei.
    for (let e = 1; e < ort.count; e += 4) { if (kraft.getX(e) < .5) continue; const x = Math.abs(ort.getX(e)) - .04, z = ort.getZ(e), d = Math.min(...rumpf.map(r => Math.hypot(r[0] - x, r[1] - z))); zahl++; mittel += d; if (d > schlimm) { schlimm = d; wo = `z ${z.toFixed(2)}`; } }
    assert(zahl > 12, `${name}: nur ${zahl} Stellen am Wasser`); assert(mittel / zahl < .05 && schlimm < (name === 'Geheilt' ? .17 : .14), `${name}: Saum im Mittel ${(mittel / zahl * 100).toFixed(1)} cm neben der Haut, höchstens ${(schlimm * 100).toFixed(1)} cm (${wo})`);
    const ab = w.strom.geometry.attributes.ab; for (let i = 0; i < ab.count; i++) assert(ab.getY(i) - ab.getW(i) > pegel - .01, 'Faden unter dem Wasser'); p.ende();
  }
  // Hebt er den Kopf aus dem Wasser, bleibt dort kein Schaum in der Luft stehen.
  const p = stelle(scene, animations, 'Wehrhaltung'); p.bei(1); w.schritt(1 / 60, traeger, [-.9, -.9], 1, 1); const k = w.saum.geometry.attributes.kraft; let vorn = 0; for (let e = 0; e < 4 * 6; e++) vorn = Math.max(vorn, k.getX(e)); assert(vorn < .05, 'Schaum vor dem gehobenen Kopf'); p.ende(); w.loese();
});

test('D1312 Schaumfeld und Gischt: flach auf dem Spiegel, dem Licht zugewandt, ohne Rand; geheilt wirft er kein Wasser auf', () => {
  const traeger = new Group(); traeger.add(scene); traeger.updateMatrixWorld(true); const w = welswasser(haut, haut.userData.wasser), R = FELD.length, ort = w.feld.geometry.attributes.position, kraft = w.feld.geometry.attributes.kraft, ix = w.feld.geometry.index!, v = new Vector3();
  for (const [name, pegel, unruh] of [['Wehrhaltung', -.1, 1], ['Stauen', -.1, .75], ['Geheilt', -.45, .45]] as const) {
    const p = stelle(scene, animations, name); p.bei(p.dauer * .3); w.schritt(1 / 60, traeger, [pegel, pegel], 1, unruh);
    let auf = 0, ab = 0; for (let t = 0; t < ix.count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => ix.getX(t + k)), f = (ort.getZ(b) - ort.getZ(a)) * (ort.getX(c) - ort.getX(a)) - (ort.getX(b) - ort.getX(a)) * (ort.getZ(c) - ort.getZ(a)); if (f > 0) auf += f; else ab -= f; }
    assert(auf > 20 && ab < auf * .03, `${name}: ${(auf / 2).toFixed(1)} m² nach oben, ${(ab / 2).toFixed(1)} m² nach unten`);
    for (let e = 0; e < ort.count; e++) { assert(Math.abs(ort.getY(e) - pegel - .008) < 1e-5); assert(v.fromBufferAttribute(ort, e).distanceTo(WELSKUGEL.center) < WELSKUGEL.radius + .6, `${name}: Schaum ${v.toArray().map(k => k.toFixed(1))}`); if (e % R === R - 1) assert.equal(kraft.getX(e), 0, 'Schaum endet mit einer Kante'); }
    assert.equal(w.gischt.visible, unruh > .52, name); const fuss = w.gischt.geometry.attributes.fuss; for (let i = 0; i < fuss.count; i++) assert(Math.abs(fuss.getY(i) - pegel) < .05 && fuss.getW(i) <= 1); p.ende();
  }
  assert(GISCHT.tempo[1] ** 2 / 2 / 9.81 < .5, 'Kronen über einem halben Meter'); w.loese();
});

test('D1319 Wasser im Staubecken: breite Abläufe aus beiden Bögen, Bugwelle vor dem Kopf, der Schlag schickt eine Welle hinaus, jede Regung wirft Gischt; im Bach bleibt alles wie es war', () => {
  const traeger = new Group(); traeger.add(scene); traeger.updateMatrixWorld(true); const daten = haut.userData.wasser, bach = welswasser(haut, daten), w = welswasser(haut, daten, 1.7), p = stelle(scene, animations, 'Wehrhaltung'), S = -.012, schritte = (t: number, unruh: number) => { for (let i = 0; i < t * 30; i++) w.schritt(1 / 30, traeger, [S, S], 1, unruh); };
  assert.equal(bach.strom.geometry.attributes.ab.count, daten.faeden.length); assert(!bach.feld.geometry.attributes.welle, 'Bugwelle im Bach'); assert.equal(bach.feld.geometry.attributes.position.count % FELD.length, 0);
  // Noch vor dem ersten Bild sind die Gelenkmatrizen leer; daraus darf keine Regung werden, die nie mehr verschwindet.
  p.bei(0); haut.skeleton.boneMatrices!.fill(0); w.schritt(1 / 30, traeger, [S, S], 1, .4); p.bei(0);
  const ab = w.strom.geometry.attributes.ab, art = w.strom.geometry.attributes.art, breit = { L: 0, R: 0 }; schritte(6, .4); assert.equal(w.gischt.visible, false, 'Gischt, obwohl er ruhig liegt');
  daten.stroeme.forEach(([g, , , , , b]: [string, number, number, number, number, number], i: number) => { const e = daten.faeden.length + i; assert(ab.getY(e) > S + .3 && ab.getY(e) - ab.getW(e) > S - .01, `Ablauf ${i} setzt nicht am Bogen an oder endet unter Wasser`); assert(Math.abs(art.getZ(e) - b) < 1e-6); if (b > .015) breit[g.slice(-1) as 'L' | 'R'] += 2 * b; });
  assert(breit.L > .8 && breit.R > 1, `Abläufe zusammen ${breit.L.toFixed(2)} und ${breit.R.toFixed(2)} m breit`);
  const welle = w.feld.geometry.attributes.welle, ort = w.feld.geometry.attributes.position, R = WELLENFELD.length, K = welle.count / R; let vorn = 0, hinten = 9; for (let j = 0; j < K; j++) { vorn = Math.max(vorn, welle.getY(j * R)); hinten = Math.min(hinten, welle.getY(j * R)); } assert(vorn > 4 * hinten, 'Bugwelle ringsum gleich hoch');
  const quelle = { ort: [1.4, S, -1.5], richtung: 0, faecher: 1, tempo: [2, 4], anteil: 1, schlamm: 0 }; w.wirf([quelle as never]); let nah = 0, fern = 9; for (let j = 0; j < K; j++) { const d = Math.hypot(ort.getX(j * R + 1) - 1.4, ort.getZ(j * R + 1) + 1.5); if (d < 1.2) nah = Math.max(nah, welle.getZ(j * R)); if (d > 5) fern = Math.min(fern, welle.getZ(j * R)); } assert(nah > .6 && fern < .1, `Welle ${nah.toFixed(2)} am Einschlag, ${fern.toFixed(2)} am anderen Ende`);
  const sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader } as unknown as WebGLProgramParametersWithUniforms; (w.feld.material as MeshStandardMaterial).onBeforeCompile(sh, null as unknown as WebGLRenderer); assert(/transformed\.y \+= vHoch/.test(sh.vertexShader) && /steigung/.test(sh.vertexShader) && /float wand/.test(sh.fragmentShader) && /mix\(\.14, roughnessFactor/.test(sh.fragmentShader), 'Welle greift nicht im Programm dieser three-Fassung'); p.ende();
  // Der Kopfstoss der Stauwelle: Die Gischt kommt aus der Bewegung selbst und legt sich wieder.
  const s = kampflage('Stauwelle'); let da = false; for (let t = 0; t < s.dauer; t += 1 / 30) { s.bei(t); w.schritt(1 / 30, traeger, [S, S], 1, .4); da ||= w.gischt.visible; } assert(da, 'keine Gischt beim Stoss'); s.ende(); p.bei(0); schritte(6, .4); assert.equal(w.gischt.visible, false, 'Gischt legt sich nicht'); p.ende(); bach.loese(); w.loese();
});

test('D1317 Bögen: Von vorn gesehen stehen die Rippen frei vor der Höhlung, kein Strang liegt über ihnen', () => {
  const p = stelle(scene, animations, 'Wehrhaltung'); p.bei(0); const B = netz('Befall'), v = new Vector3(), [b0, b1] = haut.userData.bein ?? [0.799, 0.842]; B.skeleton.update(); const P = B.geometry.attributes.position, U = B.geometry.attributes.uv, I = B.geometry.index!, W = Array.from({ length: P.count }, (_, i) => B.getVertexPosition(i, v).applyMatrix4(B.matrixWorld).clone());
  // Aufriss mit Bildtiefe, 2 cm je Punkt, Blick von vorn auf Höhe der Bögen; `knochen` ohne, `frei` mit Verdeckung.
  const S = 300, H = 160, tief = new Float32Array(S * H).fill(9), was = new Uint8Array(S * H), knochen = new Uint8Array(S * H);
  for (let t = 0; t < I.count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => W[I.getX(t + k)]), uv = (U.getY(I.getX(t)) + U.getY(I.getX(t + 1)) + U.getY(I.getX(t + 2))) / 3, bein = uv > b0 - .002 && uv < b1 + .002, n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .015); if (Math.max(a.y, b.y, c.y) < .9) continue;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, x = Math.floor((a.x * (1 - u - w) + b.x * u + c.x * w + 3) / .02), y = Math.floor((a.y * (1 - u - w) + b.y * u + c.y * w - .9) / .02), z = a.z * (1 - u - w) + b.z * u + c.z * w; if (x < 0 || x >= S || y < 0 || y >= H) continue; const o = y * S + x; if (bein) knochen[o] = 1; if (z < tief[o]) { tief[o] = z; was[o] = bein ? 2 : 1; } } }
  p.ende(); for (const [seite, x0, x1] of [['links', 0, S / 2], ['rechts', S / 2, S]] as const) { let flaeche = 0, frei = 0, alle = 0; for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) { const o = y * S + x; if (was[o]) flaeche++; if (was[o] === 2) frei++; if (knochen[o]) alle++; } console.log(`Rippen ${seite}: ${(frei / flaeche * 100).toFixed(0)} % der Bogenfläche, ${(frei / alle * 100).toFixed(0)} % davon frei`);
    assert(frei / flaeche > .2 && frei / alle > .8, `${seite}: ${(frei / flaeche * 100).toFixed(0)} % der Fläche, ${(frei / alle * 100).toFixed(0)} % frei`); }
});

test('D1023 Haltung: Im Stand steht das Maul nur einen Spalt offen, der linke Bogen liegt deutlich unter dem rechten', () => {
  const p = stelle(scene, animations, 'Wehrhaltung'), n = 32, v = new Vector3(), B = netz('Befall'); let offen = 0; for (let i = 0; i < n; i++) { p.bei(p.dauer * i / n); offen += scene.getObjectByName('Kiefer')!.quaternion.angleTo(KIEFER) * 57.3 / n; }
  p.bei(0); B.skeleton.update(); const hoch = { L: -9, R: -9 }; for (let i = 0; i < B.geometry.attributes.position.count; i++) { const g = gelenk(B, i); if (!g.startsWith('Filterbogen')) continue; const s = g.slice(-1) as 'L' | 'R'; hoch[s] = Math.max(hoch[s], B.getVertexPosition(i, v).applyMatrix4(B.matrixWorld).y); } p.ende();
  assert(offen < 3, `Kiefer im Mittel ${offen.toFixed(1)}° offen`); assert(hoch.R - hoch.L > .75, `Bögen ${hoch.R.toFixed(2)} und ${hoch.L.toFixed(2)} m hoch`);
});

test('D1023 Arme: Beide Bögen sind Schalen, zur Mitte und nach vorn ausgehöhlt, hinten dick', () => {
  const g = netz('Befall').geometry, I = g.index!, P = g.attributes.position, zu = Array.from({ length: P.count }, (_, i) => i), kopf = (i: number): number => { while (zu[i] !== i) i = zu[i] = zu[zu[i]]; return i; };
  for (let t = 0; t < I.count; t += 3) for (const k of [1, 2]) zu[kopf(I.getX(t + k))] = kopf(I.getX(t));
  // Die Arme selbst sind die beiden grössten Teile (oder eines); Ecken an Kartennähten zählen über ihren Ort zusammen.
  const ort = new Map<string, number>(); for (let i = 0; i < P.count; i++) { const s = [0, 1, 2].map(k => Math.round(P.getComponent(i, k) * 2e3)).join(); const o = ort.get(s); if (o === undefined) ort.set(s, i); else zu[kopf(i)] = kopf(o); }
  const menge = new Map<number, number>(); for (let t = 0; t < I.count; t += 3) { const k = kopf(I.getX(t)); menge.set(k, (menge.get(k) ?? 0) + 1); } const kern = new Set([...menge].filter(([, n]) => n > 1500).map(([k]) => k)); assert(kern.size, 'kein Armkern');
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), H = new Vector3(), weite = (o: Vector3, r: Vector3) => { const s = new Ray(o, r.clone().normalize()); let d = 9; for (let t = 0; t < I.count; t += 3) { if (!kern.has(kopf(I.getX(t)))) continue; if (s.intersectTriangle(A.fromBufferAttribute(P, I.getX(t)), B.fromBufferAttribute(P, I.getX(t + 1)), C.fromBufferAttribute(P, I.getX(t + 2)), false, H)) d = Math.min(d, H.distanceTo(o)); } return d; };
  for (const [seite, achse, r] of [['rechts', new Vector3(2.25, 1.46, -1.53), new Vector3(-.54, 0, -.84)], ['links', new Vector3(-2.2, 1.07, -1.84), new Vector3(.52, -.12, -.84)]] as const) { const vorn = weite(achse, r), hinten = weite(achse, r.clone().negate()); assert(vorn < .55 * hinten && hinten > .3 && hinten < 1, `${seite}: Achse bis Höhle ${(vorn * 100).toFixed(0)} cm, bis Rücken ${(hinten * 100).toFixed(0)} cm`); }
});

/** Schlagdaten des Echtzeitkampfs (D905). Die Datei kommt mit dem gemeinsamen Stand; bis dahin: `env regentenkampf=<pfad.json>`. */
const KAMPFDATEI = process.env.regentenkampf ?? 'content/regentenkampf/flussvater.json', kampfda = existsSync(KAMPFDATEI), zeiten = (haut.userData.kampf ?? {}) as Record<string, number[]>, trage = () => assert(Object.keys(zeiten).length, 'Datei ohne Kampfbewegungen');
/** Haltung im Kampf wie im Spiel: Bewegung als Zusatz auf die Wehrhaltung, ohne Atmung (Stelle 0). */
function kampflage(name: string) {
  const mixer = new AnimationMixer(scene), zusatz = kampfzusatz(animations, zeiten).get(name)!, g = mixer.clipAction(animations.find(c => c.name === 'Wehrhaltung')!).play(), a = mixer.clipAction(zusatz).play(); g.paused = a.paused = true;
  const dauer = zeiten[name].reduce((s, v) => s + v, 0); return { dauer, clip: zusatz, bei(t: number) { a.time = t; mixer.update(0); scene.updateMatrixWorld(true); haut.skeleton.update(); }, ende() { mixer.stopAllAction(); } };
}
/** Ort einer Bindelage-Stelle am Gelenk. */
const an = (n: string, p: Vector3) => { const i = haut.skeleton.bones.findIndex(b => b.name === n); return p.clone().applyMatrix4(haut.skeleton.boneInverses[i]).applyMatrix4(haut.skeleton.bones[i].matrixWorld); };
/** Messstellen: Aussenbug und Scheitel der Arme, Schnauze, Schwanzende. */
const STELLE = { armR: ['Filterbogen_R', new Vector3(2.55, 1.45, -1.55)], armL: ['Filterbogen_L', new Vector3(-2.45, 1.05, -1.85)], kopf: ['Kopf', new Vector3(0, -.45, -4.5)], bugR: ['Filterbogen_R', new Vector3(.52, 2.65, -2.39)], bugL: ['Filterbogen_L', new Vector3(-.65, 1.54, -2.49)], schwanz: ['Schwanzflosse', new Vector3(0, -.5, 3.6)] } as const satisfies Record<string, readonly [string, Vector3]>;
const hoehe = (k: keyof typeof STELLE) => an(STELLE[k][0], STELLE[k][1]).y;
const TRIFFT: Record<string, (keyof typeof STELLE)[]> = { Wehrschlag_R: ['armR'], Wehrschlag_L: ['armL'], Wehrschlag_S: ['schwanz'], Stauwelle: ['kopf', 'bugR', 'bugL'], Schlickgriff: ['armR', 'armL'] };
const zumMove = (move: string) => Object.keys(zeiten).filter(n => n.split('_')[0].toLowerCase() === move);

test('D1024 Kampf: Jede Bewegung dauert so lange wie ihre Kampfdaten, für jeden Schlag gibt es mindestens eine', { skip: !kampfda && 'content/regentenkampf fehlt in diesem Zweig' }, () => {
  trage(); const k = JSON.parse(readFileSync(KAMPFDATEI, 'utf8'));
  for (const s of k.schlaege) { const n = zumMove(s.move); assert(n.length, `${s.move} ohne Bewegung`); for (const c of n) { assert.deepEqual(zeiten[c], [s.vorlauf, s.aktiv, s.erholung], c); assert(Math.abs(animations.find(a => a.name === c)!.duration - s.vorlauf - s.aktiv - s.erholung) < .002, `${c}: Länge`); } }
  for (const [c, soll] of [['Betaeubt', k.betaeubt], ['Umschalten', k.umschalten]] as const) { assert.deepEqual(zeiten[c], [soll]); assert(Math.abs(animations.find(a => a.name === c)!.duration - soll) < .002, `${c}: Länge`); }
});

test('D1024 Kampf: Der Aufschlag liegt auf dem Ende der Ansage, vorher steht nichts unten', () => {
  trage();
  const mist: string[] = [];
  for (const [name, teile] of Object.entries(TRIFFT)) { const p = kampflage(name), v: number = zeiten[name][0];
    for (const teil of teile) { const lauf: number[] = []; for (let i = 0; i <= (v + .12) * 240; i++) { p.bei(i / 240); lauf.push(hoehe(teil)); }
      // Aufschlag: nach dem höchsten Stand zum ersten Mal ganz unten.
      const unten = Math.min(...lauf), oben = Math.max(...lauf), gipfel = lauf.indexOf(oben), wann = lauf.findIndex((y, i) => i > gipfel && y < unten + .03) / 240;
      if (Math.abs(wann - v) > .025) mist.push(`${name}, ${teil}: unten bei ${wann.toFixed(3)} s statt ${v}`); if (oben - unten < .6) mist.push(`${name}, ${teil}: nur ${(oben - unten).toFixed(2)} m Fallhöhe`); if (teil === 'schwanz' && oben - lauf[0] < .5) mist.push(`Schwanz hebt sich nur ${(oben - lauf[0]).toFixed(2)} m`); }
    p.ende(); }
  assert.equal(mist.length, 0, mist.join('; '));
  // Klärstrom: Kein Schlag, die Kiemen gehen am Ende der Ansage auf und das Maul zu.
  const p = kampflage('Klaerstrom'), v: number = zeiten.Klaerstrom[0], offen = (n: string, t: number) => { p.bei(0); const q = scene.getObjectByName(n)!.quaternion.clone(); p.bei(t); return q.angleTo(scene.getObjectByName(n)!.quaternion) * 57.3; };
  assert(offen('Kiefer', v * .6) > 12 && offen('Kiefer', v) < 2, 'Maul'); for (const n of ['Kiemendeckel_L', 'Kiemendeckel_R']) assert(offen(n, v * .9) < 4 && offen(n, v) > 20, n); p.ende();
});

test('D1024 Kampf: Schon in der Mitte der Ansage sind die Bewegungen auseinanderzuhalten', () => {
  trage(); const bild = Object.fromEntries(Object.keys(zeiten).map(n => { const p = kampflage(n); p.bei(zeiten[n].length > 1 ? zeiten[n][0] * .55 : .5); const o = (Object.keys(STELLE) as (keyof typeof STELLE)[]).map(k => an(STELLE[k][0], STELLE[k][1])); o.push(an('Kiefer', new Vector3(0, -.75, -4.4))); p.ende(); return [n, o]; }));
  const p = kampflage('Stauwelle'); p.bei(0); bild.Ruhe = (Object.keys(STELLE) as (keyof typeof STELLE)[]).map(k => an(STELLE[k][0], STELLE[k][1])); bild.Ruhe.push(an('Kiefer', new Vector3(0, -.75, -4.4))); p.ende();
  const namen = Object.keys(bild), nah: string[] = []; for (let i = 0; i < namen.length; i++) for (let j = i + 1; j < namen.length; j++) { const weit = Math.max(...bild[namen[i]].map((v, k) => v.distanceTo(bild[namen[j]][k]))); if (weit < .3) nah.push(`${namen[i]} und ${namen[j]}: ${weit.toFixed(2)} m`); }
  assert.equal(nah.length, 0, nah.join('; '));
});

test('D1024 Kampf: Beschleunigungen passen zur Masse, nichts taucht unter das Bett, Anfang und Ende sind die Wehrhaltung', () => {
  trage(); const v = new Vector3(), mist = new Map<string, string>();
  for (const name of Object.keys(zeiten)) { const p = kampflage(name), T = p.dauer, dt = 1 / 60, hin: number = zeiten[name].length > 1 ? zeiten[name][0] : 0;
    for (const s of p.clip.tracks) for (const e of [0, s.times.length - 1]) { const w = Math.hypot(...[0, 1, 2].map(k => s.values[e * 4 + k])) * 114.6; if (w > .3) mist.set(name + s.name, `${name}: ${s.name} ${e ? 'endet' : 'beginnt'} ${w.toFixed(1)}° neben der Wehrhaltung`); }
    // Tempozuwachs entlang der Bahn. Freier Fall eines Stabs um sein Ende gibt an der Spitze 14,7 m/s²; die Arme dürfen mit Kraft gut das Doppelte.
    for (const [k, grenze] of [['armR', 34], ['armL', 34], ['bugR', 36], ['bugL', 36], ['kopf', 18], ['schwanz', 22]] as const) { const o: Vector3[] = [], w: number[] = []; for (let i = 0; i <= T / dt; i++) { p.bei(i * dt); o.push(an(STELLE[k][0], STELLE[k][1])); } for (let i = 2; i < o.length - 2; i++) w[i] = o[i + 2].distanceTo(o[i - 2]) / (4 * dt);
      // Aufprall und Rückprall ausgenommen: Dort bremst das Ufer, nicht der Muskel. Das Beben im Phasenwechsel ist kleiner als die Messlücke.
      for (let i = 6; i < o.length - 6; i++) { const t = i * dt; if (hin ? t > hin - .11 && t < hin + zeiten[name][1] + .14 : t > .38 && t < .95) continue; const b = Math.abs(w[i + 4] - w[i - 4]) / (8 * dt); if (b > grenze) { const s = name + k, zuvor = +(mist.get(s)?.match(/([\d.]+) m\/s/)?.[1] ?? 0); if (b > zuvor) mist.set(s, `${name}, ${k} bei ${t.toFixed(2)} s: ${b.toFixed(1)} m/s²`); } } }
    for (const t of hin ? [hin * .5, hin, hin + zeiten[name][1], hin + zeiten[name][1] + .4] : [.5, .7, 1.2, 1.7]) { p.bei(t); let tief = 9; for (let i = 0; i < haut.geometry.attributes.position.count; i += 2) tief = Math.min(tief, haut.getVertexPosition(i, v).applyMatrix4(haut.matrixWorld).y); if (tief < -1.3) mist.set(name + t, `${name} bei ${t.toFixed(2)} s: ${tief.toFixed(2)} m, unter dem Bett`);
      for (const n of alle) for (let i = 0; i < n.geometry.attributes.position.count; i += 5) { const w = n.getVertexPosition(i, v).applyMatrix4(n.matrixWorld).distanceTo(WELSKUGEL.center); if (w > WELSKUGEL.radius) mist.set(name + n.name, `${name}: ${n.name} ${w.toFixed(2)} m vor der Mitte, ausserhalb der Sichthülle`); } }
    p.ende(); }
  assert.equal(mist.size, 0, [...mist.values()].join('; '));
});

test('D1024 Kampf: Rechts und links schlägt der Arm, der dort liegt, nach hinten der Schwanz; der Aufschlag liegt im Trefferwinkel', () => {
  trage(); const k = (grad: number, phase = 'vorlauf', zeit = 0) => ({ move: 'wehrschlag', phase, zeit, achse: .4, ziel: .4 + grad / 57.296 });
  assert.equal(kampfclip(k(60), zeiten)!.name, 'Wehrschlag_L'); assert.equal(kampfclip(k(-60), zeiten)!.name, 'Wehrschlag_R'); assert.equal(kampfclip(k(170), zeiten)!.name, 'Wehrschlag_S'); assert.equal(kampfclip(k(60, 'aktiv', .05), zeiten, 'Wehrschlag_R')!.name, 'Wehrschlag_R', 'Seite wechselt im Schlag');
  assert(Math.abs(kampfclip(k(0, 'erholung', .3), zeiten, 'Wehrschlag_R')!.t - zeiten.Wehrschlag_R[0] - zeiten.Wehrschlag_R[1] - .3) < 1e-6); assert.equal(kampfclip({ ...k(0), phase: 'bereit' }, zeiten), null);
  assert.equal(kampfclip({ ...k(0), phase: 'betaeubt', dauer: 2.6 }, zeiten)!.name, 'Umschalten'); assert.equal(kampfclip({ ...k(0), phase: 'betaeubt', dauer: 2.4 }, zeiten)!.name, 'Betaeubt');
  // Wie weit der Arm fällt, bis er aufschlägt, folgt dem Ufer in der Zielrichtung; gebaut ist der Schlag für 70°.
  const fall = haut.userData.fall; for (const L of ['L', 'R']) { assert(Math.abs(fallmass(fall, 'Wehrschlag_' + L, 70 / 57.296) - 1) < .25, 'gebaute Richtung'); for (const g of [25, 60, 95, 125]) { const w = fallmass(fall, 'Wehrschlag_' + L, g / 57.296) * fall[L].w * 57.296; assert(w > 15 && w < 100, `Arm ${L} fällt bei ${g}° um ${w.toFixed(0)}°`); } } assert.equal(fallmass(fall, 'Stauwelle', 1), 1);
  // Der Arm fällt gegenüber dem Rumpf in der Ebene, die durch die Zielrichtung geht, höchstens 14° daneben, und kommt auf der Seite des Ziels auf.
  // Wo genau er aufkommt, steht nur in der Ausgabe: noch immer quer zum Leib, gleich wohin gezielt wird (Paket Reichweite).
  const B = netz('Befall'), P = B.geometry.attributes.position, v = new Vector3(), orte: string[] = [], daneben: string[] = [];
  for (const grad of [-120, -90, -60, -35, 35, 60, 90, 120]) { const name: string = kampfclip(k(grad), zeiten)!.name, L: string = name.slice(-1), arm = 'Filterbogen_' + L, g = scene.getObjectByName(arm)!, p = kampflage(name), hoch = new Vector3(0, 1, 0), q = new Quaternion(); p.bei(0); const ruhe = g.quaternion.clone(), mitte = new Vector3(...(L === 'R' ? [1.95, 1.8, -1.9] : [-1.85, 1.35, -2.0]));
    for (let e = g.parent; e && e !== scene; e = e.parent) q.premultiply(e.quaternion); hoch.applyQuaternion(q.invert()); p.bei(zeiten[name][0]); drehe(g, ruhe, hoch, zielzug(name, grad / 57.296, 0).arme); const liegt = g.quaternion.clone(); g.quaternion.copy(ruhe); scene.updateMatrixWorld(true); const vor = an(arm, mitte); g.quaternion.copy(liegt); scene.updateMatrixWorld(true); B.skeleton.update();
    const weg: Vector3 = an(arm, mitte).sub(vor), r = grad / 57.296, laengs = -weg.x * Math.sin(r) - weg.z * Math.cos(r), quer = Math.abs(-weg.x * Math.cos(r) + weg.z * Math.sin(r));
    const unten: Vector3[] = []; for (let i = 0; i < P.count; i += 2) if (gelenk(B, i) === arm) unten.push(B.getVertexPosition(i, v).applyMatrix4(B.matrixWorld).clone()); const schulter = g.getWorldPosition(new Vector3()), ort = unten.filter(e => Math.hypot(e.x - schulter.x, e.z - schulter.z) > .8).sort((a, b) => a.y - b.y).slice(0, 60).reduce((s, e) => s.add(e), new Vector3()).divideScalar(60).sub(schulter), wo = Math.atan2(-ort.x, -ort.z) * 57.296;
    orte.push(`${grad}°: fällt ${(laengs * 100).toFixed(0)} cm hin, ${(quer * 100).toFixed(0)} cm quer, kommt bei ${wo.toFixed(0)}° auf`); if (quer > .24 * weg.length() || laengs < 0) daneben.push(`${grad}° Fall ${(quer / weg.length()).toFixed(2)}`); if (Math.sign(wo) !== Math.sign(grad)) daneben.push(`${grad}° Ort ${wo.toFixed(0)}°`); p.ende(); }
  console.log(orte.join('\n')); assert.equal(daneben.length, 0, daneben.join('; '));
});

test('Regententakt: beim Nachdrehen über die Mitte bleibt der angekündigte Arm bis zur Erholung im selben Clip', () => {
  const { regent, daten } = ladeRegent('flussvater'), gross = grosseFassung(daten);
  for (const seite of [-1, 1]) {
    const { welt, lauf } = baueRegentenkampf(gross, regent, { x: 0, z: 0, achse: 0 }, { x: seite * .005, z: -5.7, blick: 0 });
    lauf.bildtakt = { schritte: 0 }; lauf.pause = 0;
    const g = welt.gegner[0], bild = () => regentenbild(lauf, g);
    simuliereRegent(welt, lauf, SCHRITT);
    const name = seite < 0 ? 'Wehrschlag_L' : 'Wehrschlag_R';
    assert.equal(kampfclip(bild(), zeiten)?.name, name);
    welt.spielerin.x *= -1;
    simuliereRegent(welt, lauf, SCHRITT);
    const b = bild();
    assert.equal(b.achse, 0);
    assert(b.ansageziel! * b.ziel < 0);
    assert.notEqual(kampfclip({ ...b, ansageziel: undefined }, zeiten, name)?.name, name);
    const [vorlauf, aktiv, erholung] = zeiten[name];
    let treffer = 0, ende = 0;
    for (let i = 0; i < 5 / SCHRITT && g.phase !== 'bereit'; i++) {
      const jetzt = bild(), clip = kampfclip(jetzt, zeiten, name)!;
      assert.equal(clip.name, name);
      const ab = jetzt.phase === 'vorlauf' ? 0 : jetzt.phase === 'aktiv' ? vorlauf : vorlauf + aktiv;
      assert.equal(clip.t, ab + g.zeit / gross.takt!);
      ende = clip.t;
      if (simuliereRegent(welt, lauf, SCHRITT).treffer.length) {
        treffer++;
        const t = kampfclip(bild(), zeiten, name)!.t;
        assert(t >= vorlauf && t < vorlauf + SCHRITT / gross.takt!);
      }
    }
    assert.equal(treffer, 1);
    assert(Math.abs(ende - vorlauf - aktiv - erholung) <= SCHRITT / gross.takt!);
    assert.equal(kampfclip(bild(), zeiten, name), null);
  }
});

test('D1311 Im laufenden Kampf: Jeder Schlag des Regenten bewegt ihn, und der Aufschlag fällt auf den ersten Augenblick, in dem er trifft', () => {
  trage(); const { regent, daten } = ladeRegent('flussvater'), gesehen = new Set<string>(), mist: string[] = [];
  for (const [saat, phase, x, z] of [[1, 0, 2.6, -2.5], [2, 1, -2.6, -2.5], [3, 2, 2.4, 3], [4, 2, 0, -6.5]] as const) {
    const { welt, lauf } = baueRegentenkampf(daten, regent, { x: 0, z: 0, achse: 0 }, { x, z, blick: blickAuf(x, z, 0, 0) }, saat); lauf.phase = phase;
    let name = '', t = 0, vorher = '';
    for (let i = 0; i < 40 * 60; i++) {
      welt.spielerin.leben = 100; simuliereRegent(welt, lauf, 1 / 60, { imWasser: () => true }); const g = welt.gegner[0], b = regentenbild(lauf, g, 0), c = kampfclip(b, zeiten, name);
      if (['vorlauf', 'aktiv', 'erholung', 'betaeubt'].includes(g.phase) && !c) mist.push(`${b.move} in ${g.phase} ohne Bewegung`);
      if (c) { gesehen.add(c.name); if (c.name === name && c.t < t - 1e-6 && g.phase !== 'vorlauf') mist.push(`${c.name} springt zurück: ${t.toFixed(2)} → ${c.t.toFixed(2)}`);
        if (c.name === name && c.t > t + .035) mist.push(`${c.name} springt vor: ${t.toFixed(2)} → ${c.t.toFixed(2)}`);
        if (g.phase === 'aktiv' && vorher === 'vorlauf' && Math.abs(c.t - zeiten[c.name][0]) > 1 / 60 + 1e-6) mist.push(`${c.name} trifft bei ${c.t.toFixed(3)} statt ${zeiten[c.name][0]}`); }
      name = c?.name ?? ''; t = c?.t ?? 0; vorher = g.phase; } }
  assert.equal(mist.length, 0, [...new Set(mist)].slice(0, 6).join('; ')); for (const h of daten.schlaege) assert(zumMove(h.move).some(n => gesehen.has(n)), `${h.move} kam im Kampf nicht vor`);
});

test('D1311 Steht die Zeit, steht auch er: Nachgedrehte Gelenke bleiben in Pause und Trefferstopp, wo sie sind', () => {
  trage(); const mixer = new AnimationMixer(scene), wehr = mixer.clipAction(animations.find(c => c.name === 'Wehrhaltung')!).play(), schlag = mixer.clipAction(kampfzusatz(animations, zeiten).get('Wehrschlag_R')!).play(); schlag.paused = true; schlag.time = .6;
  const g = ['Filterbogen_R', 'Kopf'].map(n => scene.getObjectByName(n)!), stand = mischerstand(g), dreh = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), .3), bild = (dt: number) => { stand.vor(); mixer.update(dt); stand.nach(); for (const o of g) o.quaternion.premultiply(dreh); return g.map(o => o.quaternion.clone()); };
  bild(.02); const vorher = bild(.02); for (let i = 0; i < 5; i++) bild(0).forEach((q, k) => assert(q.angleTo(vorher[k]) < 1e-6, `${g[k].name} springt um ${(q.angleTo(vorher[k]) * 57.3).toFixed(1)}°`)); wehr.stop(); mixer.stopAllAction();
});

test('D1370: Die zweite Hautkarte passt auf dasselbe Netz, ist Vorgabe und liegt im Vorrat', async () => {
  const { default: sharp } = await import('sharp'), { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions'), { MeshoptDecoder } = await import('meshoptimizer');
  const { vorgabeAn } = await import('../src/spiel/region.js'); assert(vorgabeAn('welshaut', '')); assert(!vorgabeAn('welshaut', '?welshaut=0')); assert.match(readFileSync('src/scenes/Flussvater.tsx', 'utf8'), /WELSHAUT = WELSFEIN && vorgabeAn\('welshaut'\)/); assert(!readFileSync('vite.config.ts', 'utf8').includes('flussvater-haut'), 'Vorgabe gehört in den Vorratsspeicher');
  const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/creatures/flussvater-fein.glb');
  const alt = d.getRoot().listNodes().find(n => n.getName() === 'Haut')!.getMesh()!.listPrimitives()[0].getMaterial()!.getBaseColorTexture()!.getImage()!;
  const neu = readFileSync('public/creatures/flussvater-haut.webp'), a = await sharp(alt).metadata(), b = await sharp(neu).metadata();
  assert.deepEqual([b.width, b.height], [a.width, a.height]); assert(neu.length < 200 * 1024, `${neu.length} Byte`);
});
