/** D1813: Der tote Flussvater bricht im Durchlass, das Wasser reisst die Stücke ins Tal, der Vorderleib bleibt am Ufer; dazu die Wand aus Wasser und die Uferwelle. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, MeshStandardMaterial, Vector3, type Mesh, type SkinnedMesh } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { BRUCH, welslager } = await import('../src/world/welslang.js');
const { STUECKE, rutscht, stueckbei, treibeStuecke, uebernimm, zerlege } = await import('../src/world/welsbruch.js'), { SORTE, gischtwolke, sogschaum, wasserwand } = await import('../src/world/wasserwurf.js'), { WELLE, wellenhoehe, wellentempo } = await import('../src/world/uferwelle.js');
const { anfangsstand, FELDOFFEN, FELDSTROM, FLUTPEGEL, zieheFlutpegel } = await import('../src/world/flutpegel.js'), { AUFPRALL } = await import('../src/scenes/Welslang.js'), { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt), feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), ort = welslager(feld)!, plan = feld.staubecken!.plan;
const boden = (x: number, z: number) => hoeheAufFlaeche(feld, ort[0] + x, ort[2] + z) - ort[1];
const { scene, animations } = await lade('flussvater-lang'), netze = ['Haut', 'Augen', 'Anlage'].map(n => scene.getObjectByName(n) as SkinnedMesh), vorn = netze[0].userData.vorn as number, dreiecke = (m: { geometry: Mesh['geometry'] }) => m.geometry.index!.count / 3;
const mixer = new AnimationMixer(scene), clip = animations.find(a => a.name === 'Sterben')!; mixer.clipAction(clip).play(); mixer.setTime(clip.duration - 1e-3); scene.updateMatrixWorld(true);
const vorher = netze.map(dreiecke), stuecke = zerlege(netze.map((quelle, i) => ({ quelle, stoff: new MeshStandardMaterial(), bricht: !i })), vorn), glatt = stuecke.reduce((n, s) => n + s.teile.reduce((m, t) => m + dreiecke(t.netz), 0), 0);

test('Kein Dreieck geht verloren, und die Haltung des Todes wird genau übernommen', () => {
  assert.equal(glatt, vorher.reduce((a, b) => a + b)); assert.equal(new Set(Array.from({ length: 4000 }, (_, i) => stueckbei((i % 100) * .36, i * .7 - 3))).size, STUECKE);
  let bilder = 0; while (!uebernimm(stuecke, scene, 5000)) assert(++bilder < 20); const p = new Vector3(), q = new Vector3();
  // Jede Ecke zählt. Abseits der Bruchkanten sitzt sie genau; am Rand verschiebt die Glättung gegen Zacken wenige Ecken, höchstens um rund einen Meter (D1837).
  const ort = (P: { getX(i: number): number; getY(i: number): number; getZ(i: number): number }, i: number) => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e3)).join(); let alle = 0, weit = 0;
  for (const s of stuecke) { s.gruppe.updateMatrix(); for (const t of s.teile) { const R = t.netz.geometry.getAttribute('position'), amRand = new Set(t.rand.map(i => ort(R, i)));
    for (let i = 0; i < t.ecken.length; i++) { q.fromBufferAttribute(R, i).applyMatrix4(s.gruppe.matrix); t.quelle.getVertexPosition(t.ecken[i], p).applyMatrix4(t.quelle.matrixWorld); const ab = p.distanceTo(q); alle++; if (ab > .3) weit++; assert(ab < (amRand.has(ort(R, i)) ? 1.2 : 1e-3), `Stück ${s.nr}: ${ab}`); } } }
  assert(weit < alle * .01, `${weit} von ${alle} Ecken sind um mehr als 30 cm verschoben`);
});

test('Jedes Stück der Haut ist an der Bruchfläche geschlossen', () => {
  const offenVon = (g: Mesh['geometry']) => { const P = g.getAttribute('position'), I = g.index!, kanten = new Map<string, number>(), k = (i: number) => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e3)).join();
    for (let i = 0; i < I.count; i += 3) for (let e = 0; e < 3; e++) { const a = k(I.getX(i + e)), b = k(I.getX(i + (e + 1) % 3)); if (a === b) continue; const s = a < b ? `${a}|${b}` : `${b}|${a}`; kanten.set(s, (kanten.get(s) ?? 0) + (a < b ? 1 : -1)); }
    return [...kanten.values()].filter(v => v).length; };
  // Die Haut selbst hat Ränder, wo Lippen, Flossen und Kragen ansetzen; der Bruch darf nur dort Kanten dazutun, wo er auf einen solchen Rand trifft.
  const schon = offenVon(netze[0].geometry), jetzt = stuecke.reduce((n, s) => n + offenVon(s.teile[0].netz.geometry), 0); assert(jetzt <= schon * 1.2, `${jetzt} offene Kanten, vorher ${schon}`);
});

test('Er rutscht, bricht und wird durch das Loch gerissen, nicht durch die Mauer; der Vorderleib bleibt', t => {
  t.after(() => { FLUTPEGEL.fill(0); FELDOFFEN.fill(0); FELDSTROM.fill(0); });
  const stand = anfangsstand(false), wo = stuecke.map(s => s.gruppe.position.clone()), W = plan.wehr!; let zeit = BRUCH.knackt; stand.uhr = zeit; const dt = 1 / 30;
  assert(rutscht(BRUCH.bricht) > .8 && rutscht(BRUCH.knackt) === 0);
  for (; zeit < BRUCH.bricht + BRUCH.fort; zeit += dt) {
    zieheFlutpegel(stand, dt, true, plan.auslauf!, W.weite); treibeStuecke(stuecke, dt, zeit, FELDSTROM[1], boden, -FLUTPEGEL[1]);
    for (const [i, s] of stuecke.entries()) { const p = s.gruppe.position; if (zeit < BRUCH.bricht - dt) assert(p.distanceTo(wo[i]) < 1.7, `Stück ${i} ist vor dem Durchbruch ${p.distanceTo(wo[i]).toFixed(2)} m weit`); if (s.abschnitt && Math.abs(p.x) < .5) assert(Math.abs(p.z) < W.weite / 2, `Stück ${i} geht durch den Pfeiler: z ${p.z.toFixed(2)}`); assert(p.y > boden(p.x, p.z) - .9, `Stück ${i} steckt im Grund`); }
  }
  const weit = stuecke.filter(s => s.abschnitt).map(s => s.gruppe.position.x); t.diagnostic(`Stücke ${Math.min(...weit).toFixed(0)} bis ${Math.max(...weit).toFixed(0)} m unterhalb`); assert(Math.min(...weit) > 8, 'Im Durchlass liegt noch etwas');
  assert(stuecke[0].gruppe.position.distanceTo(wo[0]) < .35, 'Der Vorderleib treibt ab');
});

test('Die Wand aus Wasser steigt mehrere Meter, so hoch das Tempo sie trägt, und die Welle reicht bis zu den Beinen am Ufer', () => {
  let n = 0; const zufall = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647, wand = wasserwand(AUFPRALL.von, AUFPRALL.bis, 0, 1.15, 1.9, zufall), hoch = wand.filter(s => s.sorte !== SORTE.dunst).map(s => s.tempo[1] ** 2 / 19.62).sort((a, b) => a - b), oben = hoch[Math.floor(hoch.length * .98)];
  assert(oben > 4 && oben < 11, `Krone ${oben.toFixed(1)} m`); assert(wand.length > 1500 && wand.length < 3200); assert(new Set(wand.map(s => s.sorte)).size === 3);
  // Standort auf der Kiesbank aus dem Film: Die Welle kommt nach gut zwei Sekunden und steht dort noch kniehoch bis wadenhoch.
  const r = Math.hypot(-11.5 - AUFPRALL.mitte[0], 15.2 - AUFPRALL.mitte[1]), t = (r - 1.5) / wellentempo, h = wellenhoehe(r, t, 1.15); assert(t > 1 && t < 4, `${t.toFixed(1)} s`); assert(h > .2 && h < .7, `${h.toFixed(2)} m`); assert(wellenhoehe(r, 0) < .02 && Math.abs(wellenhoehe(WELLE.weit, 20)) < .05);
});

test('Nach dem Durchbruch zieht der Sog Schaum über den See ins Loch, und hinter dem Wehr steigt Gischt über den Steg', () => {
  let n = 0; const zufall = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647, schaum = sogschaum(300, 50, (x, z) => boden(x, z) < -.12, zufall);
  assert(schaum.length > 150, `nur ${schaum.length} Flocken auf dem Wasser`);
  for (const s of schaum) { assert(s.ort[0] < 0, 'Schaum liegt auf der Talseite'); assert(boden(s.ort[0], s.ort[2]) < -.12, 'Schaum liegt auf dem Ufer'); }
  // Halber Trichter: 5 m vor dem Loch fliessen 50 m³/s bei 3,4 m Tiefe mit knapp 1 m/s.
  const k = schaum[0].tempo[0]; assert(Math.abs(k / (2 * 5) - 50 / (Math.PI * 5 * 3.4)) < 1e-6);
  // Der Dunst bremst mit 1,9 je Sekunde: Start + v / 1,9 ist seine Gipfelhöhe über dem vollen See.
  const hoch = gischtwolke(200, 1, () => 0, zufall).map(s => s.ort[1] + s.tempo[1] / 1.9); assert(Math.max(...hoch) > 3 && Math.max(...hoch) < 6.5, `Gischt bis ${Math.max(...hoch).toFixed(1)} m`);
});
