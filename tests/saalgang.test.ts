import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// Der Saalbau malt auf eine Zeichenfläche; in Node genügt eine, die alles schluckt.
const s: any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : s, set: () => true, apply: () => s });
(globalThis as any).document ??= { createElement: () => ({ getContext: () => s }) };
const THREE = await import('three');
const { raumteile, LANGSAAL } = await import('../tools/mess/stubenstuecke.js'), { baueLangenSaal } = await import('../src/world/saal.js');
const { gehSchritt, schiebe, HINDERNISSE, KAMERAFELD, neuerGang, RADIUS, saalgangAn, saalprobeAn, START, bildzeiten, BODEN, lenkeSaalweg, neuerSaalweg, saalwegAn, TEMPO, WEG, KAMERA, freierArm, kameraSchritt } = await import('../src/world/saalgang.js');
const { BALKEN, LATERNE, LATERNEN, SAAL } = await import('../src/world/saalmass.js');
const { SPIELER_RADIUS: R } = await import('../src/spieler/kollision.js'), { GEHEN } = await import('../src/spieler/tempo.js'), { Bewegung } = await import('../src/data/schema.js');

const innen = (x: number, z: number) => HINDERNISSE.find(k => Math.hypot(x - Math.min(k.x1, Math.max(k.x0, x)), z - Math.min(k.z1, Math.max(k.z0, z))) < R - 1e-3);
const frei = (x: number, z: number, wo: string) => { assert.equal(innen(x, z)?.name, undefined, `${wo}: ${x.toFixed(2)} / ${z.toFixed(2)}`); assert.ok(Math.abs(x) <= SAAL.b / 2 - R + 1e-6 && Math.abs(z) <= SAAL.t / 2 - R + 1e-6, `${wo}: durch die Wand bei ${x} / ${z}`); };
const gehe = (vor: number, seit: number, gier: number, sekunden: number, dt = 1 / 60, g = neuerGang()) => { for (let t = 0; t < sekunden; t += dt) { gehSchritt(g, vor, seit, gier, dt); frei(g.x, g.z, `Blick ${gier.toFixed(2)}, dt ${dt.toFixed(3)}`); } return g; };

test('Figurradius wie in der Welt, und saalgang.ts kommt ohne three.js aus', async () => {
  assert.equal(RADIUS, R);
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: ['src/world/saalgang.ts'], bundle: true, write: false, metafile: true, format: 'esm', platform: 'node', logLevel: 'silent' });
  assert.deepEqual(Object.keys(r.metafile!.inputs).filter(f => f.includes('node_modules/three/')), []);
});

test('Vorgabe seit D1849, abschaltbar mit saal=0 oder saalgang=0', () => {
  for (const suche of ['', '?saal=1', '?saalgang=1', '?saal=1&saalgang=1']) assert.equal(saalgangAn(suche), true, suche);
  for (const suche of ['?saal=0', '?saalgang=0', '?saal=1&saalgang=0', '?saal=0&saalgang=1']) assert.equal(saalgangAn(suche), false, suche);
});

test('Rasten nur am freien Bett: vom Eingang rechts zurück, am Nachbarbett und im Gang kein Angebot', async () => {
  const { amFreienBett } = await import('../src/world/saalgang.js');
  const { BETT, FREI, REIHEN } = await import('../src/world/saalmass.js');
  const { Ort } = await import('../src/data/schema.js');
  const ort = Ort.parse(JSON.parse(readFileSync('content/orte/terrasse-saal.json', 'utf8')));
  assert.equal(ort.art, 'zuflucht');
  assert.match(ort.betthinweis!, /\bdu\b.*rasten/i);
  assert.deepEqual(FREI, { seite: 'rechts', nummer: 0 });
  const g = neuerGang();
  assert.equal(amFreienBett(g), false);
  gehe(-1, 1, 0, .55, 1 / 60, g);
  gehe(0, 0, 0, .25, 1 / 60, g);
  assert.ok(amFreienBett(g));
  assert.ok(Math.abs(g.z - REIHEN.rechts[0]!) < BETT.breit / 2);
  assert.ok(Math.abs(g.x + R - (BETT.x - BETT.lang / 2)) < .001);
  assert.equal(amFreienBett({ x: 0, z: g.z }), false, 'Gangmitte');
  for (const z of REIHEN.rechts.slice(1)) assert.equal(amFreienBett({ x: g.x, z }), false);
  for (const z of REIHEN.links) assert.equal(amFreienBett({ x: -g.x, z }), false);
  gehe(1, 0, 0, .7, 1 / 60, g);
  assert.equal(amFreienBett(g), false, 'weitergegangen');
});

test('die Hindernisse decken, was im gebauten Saal steht', async () => {
  const e = baueLangenSaal(.79, 0, false); e.bau.gruppe.updateMatrixWorld(true);
  const kaesten: [string, InstanceType<typeof THREE.Box3>][] = [];
  for (const o of e.bau.gruppe.children) if (o.userData.vorn) kaesten.push(['Tisch oder Bank', new THREE.Box3().setFromObject(o)]);
  const v = new THREE.Vector3();
  for (const { name, geo, lage } of await raumteile(LANGSAAL)) { if (!/raum\/(pritsche|stuhl|hocker)/.test(name)) continue; const p = geo.getAttribute('position'), b = new THREE.Box3(); for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(lage)); kaesten.push([name, b]); }
  assert.ok(kaesten.filter(([n]) => n.includes('pritsche')).length >= 20);
  const LUFT = .035;
  for (const [name, b] of kaesten) assert.ok(HINDERNISSE.some(k => b.min.x >= k.x0 - LUFT && b.max.x <= k.x1 + LUFT && b.min.z >= k.z0 - LUFT && b.max.z <= k.z1 + LUFT), `${name} ragt heraus: x ${b.min.x.toFixed(2)}…${b.max.x.toFixed(2)}, z ${b.min.z.toFixed(2)}…${b.max.z.toFixed(2)}`);
  e.bau.loese();
});

test('die Türwand steht nur, wenn man gehen darf; Besen und Eimer sind Hindernisse', () => {
  const ohne = baueLangenSaal(.79, 0, false), mit = baueLangenSaal(.79, 0, false, true);
  assert.equal(ohne.bau.gruppe.children.filter(o => o.userData.steht || o.name === 'Bindevorhang').length, 0);
  assert.equal(mit.bau.gruppe.children.filter(o => o.name === 'Bindevorhang').length, 1);
  assert.ok(mit.bau.gruppe.children.length > ohne.bau.gruppe.children.length + 40);
  mit.bau.gruppe.updateMatrixWorld(true);
  for (const name of ['Besen', 'Eimer']) {
    const b = new THREE.Box3(); for (const o of mit.bau.gruppe.children) if (o.userData.steht === name) b.expandByObject(o, true);
    const k = HINDERNISSE.find(h => h.name === name)!;
    assert.ok(!b.isEmpty() && b.min.x > k.x0 - .035 && b.max.x < k.x1 + .035 && b.min.z > k.z0 - .035 && b.max.z < SAAL.t / 2 + .001, `${name}: x ${b.min.x.toFixed(2)}…${b.max.x.toFixed(2)}, z ${b.min.z.toFixed(2)}…${b.max.z.toFixed(2)}`);
    assert.ok(Math.abs(b.min.y) < .04, `${name} steht auf ${b.min.y.toFixed(3)}`);
  }
  ohne.bau.loese(); mit.bau.loese();
});

test('die Figur steht am Start frei und geht durch den Gang bis nach hinten', () => {
  frei(START.x, START.z, 'Start');
  const g = gehe(1, 0, START.gier, 12);
  assert.ok(g.z < -4.5, `nur bis z ${g.z.toFixed(2)}`);
});

test('in jede Richtung, auch bei langen Bildern: nie in ein Möbel oder durch die Wand', () => {
  for (const dt of [1 / 60, 1 / 10]) for (let i = 0; i < 16; i++) { const g = gehe(1, 0, i * Math.PI / 8, 4, dt); gehe(0, 1, i * Math.PI / 8, 3, dt, g); gehe(-1, -1, i * Math.PI / 8, 3, dt, g); }
});

test('schräg gegen die Betten gleitet die Figur an ihnen entlang', () => {
  const g = neuerGang(); g.x = 0; g.z = 2.5;
  gehe(1, 0, -Math.PI / 5, 2.5, 1 / 60, g); // Blick nach vorn rechts
  assert.ok(g.z < .5, `steckt bei z ${g.z.toFixed(2)}`); assert.ok(g.x <= .6416 - R, `zwischen den Betten bei x ${g.x.toFixed(3)}`);
});

test('Anlaufen und Auslaufen, nur Gehtempo', () => {
  assert.equal(TEMPO, 1.6); assert.ok(TEMPO < GEHEN); assert.equal(BODEN, 'holz'); assert.equal(START.x, 0);
  Bewegung.parse(JSON.parse(readFileSync('content/bewegung.json', 'utf8')));
  const g = neuerGang(); gehSchritt(g, 1, 0, 0, 1 / 60); const erstes = Math.hypot(g.vx, g.vz);
  assert.ok(erstes > 0 && erstes < TEMPO, `${erstes}`);
  gehe(1, 1, 0, .6, 1 / 60, g); assert.ok(Math.hypot(g.vx, g.vz) <= TEMPO + 1e-6);
  gehe(0, 0, 0, 1, 1 / 60, g); assert.ok(Math.hypot(g.vx, g.vz) < 1e-3);
});

test('die Kamera kommt nicht durch Wand, Decke, Balken oder Laterne, darf aber über Betten', () => {
  const r = .2, trifft = (x: number, y: number, z: number) => KAMERAFELD.trifftKugel(x, y, z, r);
  assert.equal(trifft(0, 1.6, 2.6), false, 'Gang');
  assert.equal(trifft(1.6, 1.6, 2.4), false, 'über dem Bett'); assert.equal(trifft(1.6, .8, 3.2), true, 'im Bett');
  for (const [x, y, z, was] of [[2.5, 1.6, 0, 'Wand'], [0, 1.6, 5.9, 'Tür'], [0, 2.7, 2.6, 'Decke']] as const) assert.equal(trifft(x, y, z), true, was);
  assert.equal(trifft(0, SAAL.h - BALKEN.hoch - .1, BALKEN.orte[5]!), true, 'Balken');
  for (const [x, z] of LATERNEN) assert.equal(trifft(x, 2.0, z), true, 'Laterne');
});

test('am Start passt der volle Arm vor die Tür', () => {
  const k = kameraSchritt(null, START.x, START.z, START.gier, KAMERA.neigung, 0);
  assert.equal(START.z, 3.9); assert.ok(Math.abs(k.arm - KAMERA.arm) < 1e-6, `Arm ${k.arm}`); assert.equal(k.h, KAMERA.brust);
});

test('die Kamera weicht nie seitlich aus: im ganzen Gang und in acht Richtungen hinter der Blickrichtung, frei und nur kürzer', () => {
  let orte = 0, kurz = 0;
  for (let x = -2.25; x <= 2.251; x += .25) for (let z = -5.5; z <= 5.501; z += .25) {
    const [sx, sz] = schiebe(x, z); if (Math.hypot(sx - x, sz - z) > 1e-3) continue; orte++;
    for (let i = 0; i < 8; i++) for (const n of [-.3, KAMERA.neigung, 1.05]) {
      const gier = i * Math.PI / 4, k = kameraSchritt(null, x, z, gier, n, 0), wo = `${x} / ${z}, Blick ${i * 45}°, Neigung ${n}`;
      assert.ok(k.arm >= 0 && k.arm <= KAMERA.arm + 1e-9, wo); assert.ok(k.h >= KAMERA.brust && k.h <= KAMERA.hoch, wo);
      const dx = k.x - x, dz = k.z - z, flach = Math.hypot(dx, dz);
      if (flach > 1e-3) { const ab = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - gier), Math.cos(Math.atan2(dx, dz) - gier))); assert.ok(ab < 5 * Math.PI / 180, `${wo}: ${ab}`); }
      if (k.arm > 1e-3) assert.equal(KAMERAFELD.trifftKugel(k.x, k.y, k.z, KAMERA.radius), false, `${wo}: Kamera steckt`);
      if (k.arm < KAMERA.ausblenden) kurz++;
    }
  }
  assert.ok(orte > 200, `${orte} Orte`); assert.ok(kurz < orte * 24 * .25, `${kurz} Lagen ohne sichtbare Figur`);
});

test('die Kamera wird sofort kürzer und nur allmählich wieder länger', () => {
  const lang = kameraSchritt(null, 0, 3.9, 0, KAMERA.neigung, 0), kurz = kameraSchritt(lang, 0, 5.4, 0, KAMERA.neigung, 1 / 60);
  assert.ok(kurz.arm < .5 && Math.abs(kurz.arm - freierArm(0, kurz.h, 5.4, 0, KAMERA.neigung)) < 1e-6, `${kurz.arm}`);
  const wieder = kameraSchritt(kurz, 0, 3.9, 0, KAMERA.neigung, 1 / 60);
  assert.ok(wieder.arm <= kurz.arm + KAMERA.folge / 60 + 1e-9, `${wieder.arm}`);
});

test('der Messweg geht bis z −5, wendet und kommt bis z 5 zurück', () => {
  assert.equal(saalwegAn('?saal=1&saalgang=1&saalweg=1'), true); assert.equal(saalprobeAn('?saal=1&saalgang=1&saalprobe=1'), true); assert.equal(saalprobeAn('?saal=0&saalprobe=1'), false); assert.equal(saalwegAn('?saalgang=0&saalweg=1'), false);
  const w = neuerSaalweg(), g = neuerGang(); let tiefstes = 9, sekunden = 0;
  for (; w.teil !== 'fertig' && sekunden < 40; sekunden += 1 / 60) { const l = lenkeSaalweg(w, g, 1 / 60); gehSchritt(g, l.vor, 0, l.gier, 1 / 60); frei(g.x, g.z, 'Messweg'); tiefstes = Math.min(tiefstes, g.z); }
  assert.equal(w.teil, 'fertig'); assert.ok(Math.abs(tiefstes - WEG.hinten) < .08, `hinten nur z ${tiefstes.toFixed(2)}`);
  for (let i = 0; i < 30; i++) gehSchritt(g, 0, 0, Math.PI, 1 / 60);
  assert.ok(Math.abs(g.z - WEG.vorn) < .08, `zurück nur z ${g.z.toFixed(2)}`); // Seit dem Urteil zu Paket 1 beginnt der Weg bei z 3,9 statt 5,35: 1,45 m und rund 0,9 s kürzer.
  assert.ok(sekunden > 12 && sekunden < 15, `${sekunden.toFixed(1)} s`);
});

test('Bildzeiten: Mittel, p95, längstes', () => {
  const z = bildzeiten([...Array(19).fill(10), 90]);
  assert.deepEqual([z.bilder, z.mittel, z.p95, z.laengstes], [20, 14, 10, 90]);
});

test('Ortstasten: Wer geht, bekommt nur die Gehtasten, und nach dem Schließen hält die Welt nichts mehr', async () => {
  const { OrtsEingabe } = await import('../src/ui/ortsEingabe.js');
  const lauf = (geht: boolean, imRaum?: () => void) => {
    const ziel = new EventTarget(), ein = new OrtsEingabe(), welt: string[] = []; let zu = 0;
    ein.binde(ziel, { fundAktiv: () => false, oeffne: () => {}, kannOeffnen: () => false, schliesse: () => { zu++; ein.schliesst(); }, geht: () => geht, imRaum,
      fokus: { anfang() {}, wechsle() {}, bestaetige() {}, blaettere: () => false } });
    ziel.addEventListener('keydown', e => welt.push('+' + (e as KeyboardEvent).code));
    ziel.addEventListener('keyup', e => welt.push('-' + (e as KeyboardEvent).code));
    const taste = (art: string, code: string, repeat = false) => ziel.dispatchEvent(Object.assign(new Event(art, { cancelable: true }), { code, repeat, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }));
    const bilder: FrameRequestCallback[] = [];
    ein.sichtbar({ requestAnimationFrame: (f: FrameRequestCallback) => bilder.push(f), cancelAnimationFrame: () => {} });
    while (bilder.length) bilder.shift()!(0);
    return { welt, taste, zu: () => zu };
  };
  const ohne = lauf(false);
  for (const code of ['KeyW', 'ArrowUp', 'Space', 'Escape']) ohne.taste('keydown', code);
  assert.deepEqual(ohne.welt, []); assert.equal(ohne.zu(), 1);
  const m = lauf(true);
  for (const code of ['Space', 'ShiftLeft', 'KeyF']) m.taste('keydown', code);
  assert.deepEqual(m.welt, [], 'andere Tasten bleiben beim Ort');
  for (const code of ['KeyW', 'ArrowLeft']) m.taste('keydown', code);
  assert.deepEqual(m.welt, ['+KeyW', '+ArrowLeft']);
  m.taste('keydown', 'Escape'); assert.equal(m.zu(), 1);
  assert.deepEqual(m.welt.slice(2), ['-KeyW', '-ArrowLeft'], 'gehaltene Tasten werden losgelassen');
  m.taste('keydown', 'KeyW', true); m.taste('keydown', 'KeyW', true);
  assert.equal(m.welt.length, 4, 'die noch gehaltene Taste geht die Welt nicht an');
  let rasten = 0;
  for (const geht of [false, true]) {
    const b = lauf(geht, () => { rasten++; });
    b.taste('keydown', 'KeyF', true);
    b.taste('keyup', 'KeyF');
    b.taste('keydown', 'KeyF');
    b.taste('keydown', 'KeyF', true);
    assert.equal(rasten, geht ? 1 : 0, 'nur eine frische Ortstaste im begehbaren Raum');
    assert.deepEqual(b.welt, ['-KeyF'], 'nur das Loslassen wird weitergereicht');
  }
});

test('Zusammenfassen meldet three.js die Eckfarben, und Teile bleiben verborgen, solange der Saal es ist', () => {
  const e = baueLangenSaal(.79, 0, false, true), { gruppe, putz } = e.bau, vorher = putz.version;
  gruppe.userData.verborgen = true; for (const o of gruppe.children) o.visible = false;
  e.bau.buendeln();
  assert.ok(putz.vertexColors);
  assert.ok(putz.version > vorher, 'ohne needsUpdate bleibt ein schon übersetztes Programm ohne Eckfarben');
  for (const o of gruppe.children) { assert.equal(o.visible, false, `sichtbar vor dem Aufdecken: ${o.name || o.type}`); if (o instanceof THREE.Mesh && o.material === putz) assert.ok(o.geometry.attributes.color); }
  e.bau.loese();
});

test('übersetzt werden darf erst nach der Meldung: Dann ist zusammengefasst und gealtert', async () => {
  const { ladeEinrichtung } = await import('../src/world/stubeneinrichtung.js');
  const e = baueLangenSaal(.79, 0, false, true), { putz } = e.bau, halt = new AbortController(); let gemeldet = false;
  // Beim Melden abbrechen: Karten und Modelle braucht der Nachweis nicht.
  await ladeEinrichtung({ ...e, plaetze: [], stand: [] }, halt.signal, () => {
    gemeldet = true; halt.abort();
    assert.ok(putz.vertexColors && putz.userData.gealtert);
    for (const o of e.bau.gruppe.children) if (o instanceof THREE.Mesh && o.material === putz) assert.ok(o.geometry.attributes.color);
  });
  assert.ok(gemeldet);
  e.bau.loese();
});

test('zwei Lichtsätze: bei geschlossener Tür kein Licht ohne Quelle, der Schein der Laternen steht aus jeder Richtung vor dem Glas', () => {
  const lichter = (begehbar: boolean) => { const e = baueLangenSaal(.79, 0, false, begehbar); return { e, punkte: e.bau.gruppe.children.filter((o): o is InstanceType<typeof THREE.PointLight> => o instanceof THREE.PointLight) }; };
  const tuer = lichter(false), gang = lichter(true), name = (l: { name: string }) => l.name;
  assert.equal(tuer.punkte.filter(l => l.name === 'Türlicht').length, 1); assert.equal(tuer.punkte.find(l => l.name === 'Türlicht')!.position.y, 1.45);
  assert.deepEqual(gang.punkte.map(name).filter(Boolean), ['Fensterlicht']);
  assert.equal(gang.punkte.filter(l => !l.name).length, LATERNEN.length);
  // Die vordere Laterne trägt das Türlicht mit.
  const vorn = (e: typeof tuer) => e.punkte.find(l => l.castShadow)!;
  // D1849: Licht im Glas statt 26 cm darunter. Aufhängung und Flamme folgen dem gleichen Balkenverzug.
  assert.ok(Math.abs(vorn(gang).position.y - (LATERNE.unten + .185 * 1.2)) < .05, `${vorn(gang).position.y}`); assert.ok(vorn(gang).intensity > vorn(tuer).intensity);
  // Beim Gehen sitzt der Schein mittig und rückt je Bild zum Auge, sonst bleibt er zur Tür hin versetzt.
  const schein = (e: typeof tuer) => e.e.bau.gruppe.children.filter((o): o is InstanceType<typeof THREE.Sprite> => o instanceof THREE.Sprite);
  const s = schein(gang).at(-1)!, mitte = s.position.clone(), auge = new THREE.PerspectiveCamera();
  assert.equal(schein(gang).length, 2 * LATERNEN.length); assert.ok(schein(tuer).at(-1)!.position.z > tuer.punkte.filter(l => !l.name).at(-1)!.position.z + .05);
  for (const richtung of [1, -1]) { auge.position.set(mitte.x, mitte.y, mitte.z + 3 * richtung); auge.updateMatrixWorld(); s.onBeforeRender(null as never, null as never, auge, null as never, null as never, null as never);
    assert.ok((s.matrixWorld.elements[14]! - mitte.z) * richtung > .05, `Schein steht bei ${s.matrixWorld.elements[14]}, Mitte ${mitte.z}`); }
});

test('D1849: drei aufgehängte Laternen, auch nach Verzug mehr als 2 m Kopffreiheit im Gang', () => {
  const { bau } = baueLangenSaal(.79, 0, false, true);
  const groesse = JSON.parse(readFileSync('content/massstab.json', 'utf8')).referenzen.find((r: { id: string }) => r.id === 'figur').max;
  const fuesse = bau.gruppe.children.filter(o => o.name === 'Laterne');
  const licht = bau.gruppe.children.filter((o): o is InstanceType<typeof THREE.PointLight> => o instanceof THREE.PointLight && !o.name);
  assert.equal(fuesse.length, 3);
  for (const [i, fuss] of fuesse.entries()) {
    const [x, z] = LATERNEN[i]!, kasten = new THREE.Box3().setFromObject(fuss, true);
    assert.equal(x, 0); assert.ok(BALKEN.orte.includes(z));
    assert.ok(Math.abs(fuss.position.x - x) < .05 && Math.abs(fuss.position.z - z) < .05);
    assert.ok(kasten.min.y > 2 && kasten.min.y - groesse > .05, String(kasten.min.y));
    assert.ok(KAMERAFELD.trifftKugel(fuss.position.x, kasten.min.y, fuss.position.z, KAMERA.radius));
    const flamme = licht[i]!;
    assert.ok(flamme.position.distanceTo(fuss.position.clone().add(new THREE.Vector3(0, .185 * 1.2, 0))) < 1e-5);
    assert.equal(flamme.decay, 2);
  }
  // Senkrechte Beleuchtungsstärke auf waagerechten Dielen, nur Direktlicht, E = I cos(theta) / r².
  // Kontrolliert die Verteilung der Brenner, kein Ersatz für die sRGB-Messung am M1.
  const lux = (z: number) => licht.reduce((summe, l) => summe + l.intensity * l.position.y / l.position.distanceTo(new THREE.Vector3(0, 0, z)) ** 3, 0);
  const vorn = lux(LATERNEN[0]![1]), mitte = lux(LATERNEN[1]![1]), hinten = lux(LATERNEN[2]![1]);
  assert.ok(vorn > mitte && Math.abs(hinten / mitte - 1) < .2);
  console.log('Direktlicht unter den Laternen (lx)', [vorn, mitte, hinten].map(x => x.toFixed(2)));
  bau.loese();
});

test('D1849: nur im Vorlauf gelangen auch Rückblick, Instanzen und Lichtscheine an die Grafikkarte', async () => {
  const { zeichneRundum } = await import('../src/ui/Saalbild.js');
  const szene = new THREE.Scene(), gruppe = new THREE.Group(), wand = new THREE.Mesh(), bett = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 1);
  const schein = new THREE.Sprite(), figur = new THREE.Mesh(), licht = new THREE.PointLight();
  figur.frustumCulled = false; licht.castShadow = true;
  gruppe.add(wand, bett, schein, figur, licht); szene.add(gruppe);
  const ende = zeichneRundum(szene);
  for (const o of [wand, bett, schein, figur]) assert.equal(o.frustumCulled, false);
  assert.equal(licht.shadow.needsUpdate, true);
  ende();
  for (const o of [wand, bett, schein]) assert.equal(o.frustumCulled, true);
  assert.equal(figur.frustumCulled, false);
});

test('D1849: Rückwurf und zehn Flächen der M1-Tafel bei blauer Stunde', async () => {
  const { SAALTON: f } = await import('../src/world/saal.js');
  const { bau, laibung } = baueLangenSaal(.79, 0, false, true);
  const kinder = bau.gruppe.children;
  const lampen = kinder.filter((o): o is InstanceType<typeof THREE.PointLight> => o instanceof THREE.PointLight);
  const streu = kinder.find((o): o is InstanceType<typeof THREE.HemisphereLight> => o instanceof THREE.HemisphereLight)!;
  const fenster = lampen.find(o => o.name === 'Fensterlicht')!;
  assert.equal(laibung.emissiveIntensity, 0);
  assert.equal(laibung.userData.art, 'putz');
  assert.equal(lampen.filter(o => o.castShadow).length, 1);
  assert.ok(streu.groundColor.r > streu.color.r);
  for (const o of kinder) if (o instanceof THREE.Mesh && o.material === bau.putz)
    assert.equal(o.geometry.attributes.kalk.count, o.geometry.attributes.position.count);

  // M1-Tafel der Leitung, Ziel und Runde 2 in sRGB. Aufpunkte und Normalen
  // aus den jeweiligen Bildbereichen auf das Raummaß übertragen (Näherung).
  const felder = [
    ['Decke', [63,29,13], [3,0,0], f.decke, [0,2.8,3.8,0,-1,0]],
    ['Wand links', [125,75,47], [46,23,8], f.links, [-2.6,1.8,3,1,0,0]],
    ['Wand rechts', [31,19,16], [29,14,4], f.rechts, [2.6,1.7,-1,-1,0,0]],
    ['Täfer rechts', [26,15,12], [31,12,3], f.taefer, [2.6,.8,-1,-1,0,0]],
    ['Gang', [157,89,46], [69,34,15], f.gang, [0,0,1,0,1,0]],
    ['Bettzeug', [62,32,19], [80,44,23], [1,1,1], [-1.45,.55,2,0,1,0]],
    ['Tür', [114,52,20], [158,83,37], f.tuer, [0,1.25,6,0,0,-1]],
    ['Tür links', [61,34,21], [90,49,21], f.tuerLinks, [1.3,1.6,6,0,0,-1]],
    ['Tür rechts', [90,48,28], [70,37,15], f.tuerRechts, [-1.3,1.6,6,0,0,-1]],
    ['Täfer Tür', [68,29,11], [24,5,0], f.taeferTuer, [1.5,.7,6,0,0,-1]],
  ] as const;
  // Three.js, tonemapping_pars_fragment, ACESFilmicToneMapping und
  // positive Lösung der quadratischen Umkehrung. Bei abgeschnittenen
  // Kanälen ist das nur die Schwelle. Belichtung kürzt sich im Verhältnis.
  const ein = new THREE.Matrix3().fromArray([.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777]);
  const aus = new THREE.Matrix3().fromArray([1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602]);
  const linear = (rgb: readonly number[]) => new THREE.Color().fromArray(rgb).multiplyScalar(1 / 255).convertSRGBToLinear();
  function vorher(rgb: readonly number[]) {
    const v = linear(rgb).applyMatrix3(aus.clone().invert());
    return new THREE.Color().fromArray(v.toArray().map(y => {
      const a = 1 - .983729*y, b = .0245786 - .432951*y, c = -.000090537 - .238081*y;
      return .5 * (Math.sqrt(b*b - 4*a*c) - b) / a;
    })).applyMatrix3(ein.clone().invert());
  }
  type Farbe = InstanceType<typeof THREE.Color>;
  const nachher = (v: Farbe) => new THREE.Color().fromArray(v.applyMatrix3(ein).toArray()
    .map(x => (x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081))).applyMatrix3(aus);
  const rgb = (v: Farbe) => v.clone().convertLinearToSRGB().multiplyScalar(255).toArray().map(Math.round);
  const alt = (ny: number) => {
    const licht = fenster.color.clone().multiplyScalar(fenster.intensity / 1.6 * (.1635 + .0635 * ny));
    const flaeche = 2 * (SAAL.b * SAAL.t + (SAAL.b + SAAL.t) * SAAL.h);
    for (const l of lampen) if (l !== fenster) licht.add(l.color.clone().multiplyScalar(l.power / flaeche * (.18 + .06 * ny)));
    return licht;
  };
  const neu = (ny: number) => streu.groundColor.clone().lerp(streu.color, .5 + .5 * ny).multiplyScalar(streu.intensity);
  const nachmessung: Record<string, readonly [readonly number[], readonly number[]] | undefined> = {
    // D1832/D1849, Farbkorrektur 01.01.2027: am Windows-Laptop nachgemessen, Mittel je Feld. Türtäfer zwischen Besen und Tür,
    // im Zielbild dieselbe Stelle (68/29/11; die frühere 68/40/28 lag weiter links im Schatten).
    Gang: [[164,109,63], [1.6,1.68,1.85]], 'Täfer Tür': [[63,28,11], [1.68,2.66,6.8]],
  };
  let treffer = 0;
  for (const [name, ziel, jetzt, stoff, [x,y,z,nx,ny,nz]] of felder) {
    const a = alt(ny), b = neu(ny);
    for (const l of lampen) {
      const weg = l.position.clone().sub(new THREE.Vector3(x,y,z)), d = weg.length();
      const rand = l.distance ? Math.max(0, 1 - (d/l.distance)**4)**2 : 1;
      const direkt = l.color.clone().multiplyScalar(l.intensity * rand * Math.max(0, weg.dot(new THREE.Vector3(nx,ny,nz))) / d**3);
      b.add(direkt);
      a.add(direkt.multiplyScalar(ny === -1 ? .18 : 1));
    }
    // Diffuse Näherung am selben Aufpunkt. Glanz, Verdeckung und
    // Belichtungsgrenzen lassen sich erst im Spiel überprüfen.
    const anteil = b.toArray().map((v,i) => v / a.toArray()[i]! * stoff[i]!);
    // Runde 3 am M1 nachgemessen: Am Boden und am Türtäfer lag die Rechnung daneben.
    // Dort zählt die neue Aufnahme mal die seither geänderte Stofffarbe.
    const mess = nachmessung[name];
    const wert = nachher(mess ? vorher(mess[0]).multiply(new THREE.Color().fromArray(stoff.map((v,i) => v / mess[1][i]!)))
      : vorher(jetzt).multiply(new THREE.Color().fromArray(anteil)));
    const fehler = Math.max(...wert.toArray().map((v,i) => Math.abs(v / linear(ziel).toArray()[i]! - 1)));
    if (fehler <= .25) treffer++;
    console.log(name, ziel.join('/'), jetzt.join('/'), rgb(wert).join('/'), Math.round(fehler * 100), '%');
  }
  assert.ok(treffer >= 8, treffer + ' von 10');
  // Dielen an zwei Stellen: im Schein der vorderen Laterne und daneben vor der Bank, beide gegen dieselbe Stelle im Zielbild.
  for (const [wo, ziel, jetzt] of [['im Schein', [157,89,46], [164,109,63]], ['daneben', [89,44,21], [77,41,24]]] as const) {
    const hell = (v: Farbe) => .2126 * v.r + .7152 * v.g + .0722 * v.b;
    const wert = nachher(vorher(jetzt).multiply(new THREE.Color().fromArray(f.gang.map((v,i) => v / [1.6,1.68,1.85][i]!))));
    const anteil = hell(wert) / hell(linear(ziel)); console.log('Dielen', wo, rgb(wert).join('/'), anteil.toFixed(2));
    assert.ok(anteil > .7 && anteil < 1.4, `Dielen ${wo}: ${anteil}`);
    assert.ok(rgb(wert)[0]! / rgb(wert)[2]! > 2.5, `Dielen ${wo} zu rosa`);
  }
  // Grenzfälle der Jacke, achromatisch: reiner Rückwurf bzw. direkt
  // unter dem Tank. Keine Aussage über den Median der bewegten Figur.
  const schatten = neu(0).g / alt(0).g;
  const jacke = [6,7,77].map(v => rgb(nachher(vorher([v,v,v]).multiplyScalar(v === 77 ? .18 : schatten)))[1]!);
  console.log('Jacke Rückblick, Tisch, unter dem Tank', jacke);
  assert.ok(jacke.every(v => v >= 14 && v <= 75));
});
