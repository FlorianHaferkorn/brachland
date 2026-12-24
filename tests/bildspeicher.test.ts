/** D1109: Bilder teilen und nach dem Hochladen freigeben, geprüft an der Texturverwaltung von three.js mit nachgebauter Karte. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// ── Nachbau: Bilder des Browsers ──
let entpackt = 0, offenBilder = 0;
class Bitmap { zu = false; constructor(public width: number, public height: number) { offenBilder++; } close() { if (!this.zu) { this.zu = true; offenBilder--; } } }
const geladen: string[] = [];
class Bild { // `ImageLoader` und die Prüfung auf WebP brauchen nur das.
  hoerer = new Map<string, (e?: unknown) => void>(); onload?: () => void; width = 64; height = 1; complete = true; crossOrigin = '';
  addEventListener(a: string, f: () => void) { this.hoerer.set(a, f); } removeEventListener() { /* leer */ }
  set src(s: string) { geladen.push(s); setTimeout(() => { this.onload?.(); this.hoerer.get(s.includes('fehlt') ? 'error' : 'load')?.call(this, {}); }, 0); }
}
const masse = (b: Buffer): [number, number] => { // WebP: VP8 und VP8X/VP8L
  const art = b.toString('latin1', 12, 16);
  if (art === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (art === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
};
const wahl: unknown[] = [];
Object.assign(globalThis, {
  self: globalThis, ImageBitmap: Bitmap, Image: Bild,
  document: { createElementNS: () => new Bild() },
  createImageBitmap: async (b: Blob, o: unknown) => { entpackt++; wahl.push(o); return new Bitmap(...masse(Buffer.from(await b.arrayBuffer()))); },
});
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('meshoptimizer');
const { holeBilder, ladeBild, mitFreigabe, nurAufDerKarte } = await import('../src/world/bildspeicher.js');
const { leereKarte, setzeAlphaMips } = await import('../src/world/alphamips.js');
// Dieselbe Verwaltung, die `WebGLRenderer` benutzt.
const { WebGLTextures } = await import('three/src/renderers/webgl/WebGLTextures.js');
const { WebGLProperties } = await import('three/src/renderers/webgl/WebGLProperties.js');

/** Eine Karte, die nur mitzählt. `zeige` macht, was three.js je Bild mit einer gebundenen Textur macht. */
function karte() {
  const zahl = { texturen: 0, hochgeladen: 0 };
  const alles = (extra: Record<string, unknown>) => new Proxy(extra, { get: (o, k) => k in o ? o[k as string] : () => undefined });
  const gl = alles({ createTexture: () => { zahl.texturen++; return {}; }, deleteTexture: () => { zahl.texturen--; } });
  const zustand = alles({ texSubImage2D: (_z: number, stufe: number) => { if (!stufe) zahl.hochgeladen++; } });
  const verwaltung = new (WebGLTextures as unknown as new (...a: unknown[]) => { setTexture2D(t: unknown, platz: number): void })(gl, { has: () => false, get: () => null }, zustand, new (WebGLProperties as unknown as new () => object)(),
    { maxTextureSize: 16384, getMaxAnisotropy: () => 16 }, { convert: () => 1 }, { memory: { textures: 0 }, render: { frame: 0 } });
  return { zahl, zeige: (t: unknown) => verwaltung.setTexture2D(t, 0) };
}
const warte = (ms = 5) => new Promise(r => setTimeout(r, ms));
const still = async <T>(f: () => T | Promise<T>) => { const w = console.warn; console.warn = () => undefined; try { return await f(); } finally { console.warn = w; } };

test('Dieselbe Datei liegt bei gleichen Einstellungen einmal auf der Karte', async () => {
  const k = karte(), n = geladen.length;
  const fertig: unknown[] = [];
  const [a, b, c] = [ladeBild('/x.webp', t => fertig.push(t)), ladeBild('/x.webp'), ladeBild('/x.webp')];
  c.colorSpace = THREE.SRGBColorSpace;
  assert.equal(a.version, 0, 'vor der Ankunft zeichnet three.js ohne Bild');
  await warte();
  assert.equal(geladen.length - n, 1); assert.deepEqual(fertig, [a]);
  for (const t of [a, b, c]) k.zeige(t);
  assert.deepEqual(k.zahl, { texturen: 2, hochgeladen: 2 }, 'a und b gemeinsam, c mit anderem Farbraum allein');
  const spaet = ladeBild('/x.webp', t => fertig.push(t)); await warte();
  assert.equal(fertig[1], spaet);
  k.zeige(spaet); k.zeige(a);
  assert.deepEqual(k.zahl, { texturen: 2, hochgeladen: 2 }, 'wer später kommt, lädt nichts noch einmal hoch');
  a.dispose(); b.dispose(); k.zeige(spaet);
  assert.equal(k.zahl.texturen, 2, 'solange einer sie braucht, bleibt sie');
  spaet.dispose(); assert.equal(k.zahl.texturen, 1);
  k.zeige(ladeBild('/x.webp')); assert.deepEqual(k.zahl, { texturen: 2, hochgeladen: 3 }, 'danach kommt sie wieder');
});

test('Eine fehlende Datei wird gemeldet und beim nächsten Mal neu versucht', async () => {
  const n = geladen.length; let fehler = 0;
  ladeBild('/fehlt.webp', undefined, () => fehler++); ladeBild('/fehlt.webp', undefined, () => fehler++);
  await warte(); assert.equal(fehler, 2); assert.equal(geladen.length - n, 1);
  ladeBild('/fehlt.webp'); await warte(); assert.equal(geladen.length - n, 2);
});

const GLB = 'public/bauten/hof-708.glb';
const lade = (datei = GLB, frei = true, pfad = '') => {
  const l = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (frei ? mitFreigabe(l) : l).parseAsync(Uint8Array.from(readFileSync(datei)).buffer, pfad);
};
const texturenVon = (o: InstanceType<typeof THREE.Object3D>) => {
  const s = new Set<InstanceType<typeof THREE.Texture>>();
  o.traverse(n => { if (n instanceof THREE.Mesh) for (const m of [n.material].flat()) for (const t of Object.values(m)) if (t instanceof THREE.Texture) s.add(t); });
  return [...s];
};

test('GLB-Bilder sind nach dem Hochladen frei und kommen nach verlorenem Kontext wieder', async () => {
  const erste = wahl.length, davor = offenBilder, { scene } = await lade(), ts = texturenVon(scene);
  assert.ok(ts.length >= 4, `${ts.length} Texturen`);
  assert.equal(offenBilder - davor, new Set(ts.map(t => t.source)).size);
  const k = karte();
  for (const t of ts) k.zeige(t);
  assert.equal(offenBilder, davor, 'alles frei');
  const n = entpackt;
  for (let i = 0; i < 5; i++) for (const t of ts) k.zeige(t);
  await warte(); assert.equal(entpackt, n, 'weiter zeichnen entpackt nichts');

  const neu = karte(); // Nach `webglcontextrestored` weiß three.js nichts mehr von seinen Texturen.
  await still(async () => { for (let i = 0; i < 40 && neu.zahl.hochgeladen < k.zahl.hochgeladen; i++) { for (const t of ts) neu.zeige(t); await warte(); } });
  assert.deepEqual(neu.zahl, k.zahl);
  assert.equal(entpackt - n, k.zahl.hochgeladen, 'jedes Bild einmal neu entpackt');
  assert.deepEqual(wahl.at(-1), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  assert.deepEqual(wahl.at(-1), wahl[erste], 'dieselben Angaben wie der Lader von three.js');
  assert.equal(offenBilder, davor, 'danach wieder frei');

  await holeBilder(scene); // Zweite Leinwand: Alle Bilder sind da, bevor sie das erste Mal zeichnet.
  const stube = karte(), w = console.warn; let gewarnt = 0; console.warn = () => { gewarnt++; };
  assert.equal(holeBilder(scene), null);
  for (const t of ts) stube.zeige(t);
  console.warn = w; assert.equal(gewarnt, 0); assert.deepEqual(stube.zahl, k.zahl); assert.equal(offenBilder, davor);
});

test('Nach dem Laden hält der Zerleger weder Datei noch Zwischenstände, nur das Wehr behält die Datei für seine Prüfsumme', async () => {
  const innen = (g: unknown) => (g as { parser: { extensions: Record<string, { body: ArrayBuffer | null }>; cache: { objects?: object } } }).parser;
  for (const [frei, pfad, da] of [[false, '/bauten-ziel/', true], [true, '/bauten-ziel/', false], [true, '/bauten/', true]] as const) {
    const g = await lade(GLB, frei, pfad), p = innen(g);
    assert.equal(!!p.extensions.KHR_binary_glTF!.body, da, `${frei} ${pfad}`);
    if (frei) assert.equal((p.cache as unknown as { get(k: string): unknown }).get('bufferView:0'), undefined);
    let ecken = 0; g.scene.traverse(n => { if (n instanceof THREE.Mesh) ecken += n.geometry.getAttribute('position').array.length; }); assert.ok(ecken > 0);
  }
  const wehr = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), { passendeStauwehrfelder } = await import('../src/world/stauwehrfelder.js');
  const gruen = await mitFreigabe(wehr).parseAsync(Uint8Array.from(readFileSync('public/bauten/stauwehr-gruen.glb')).buffer, '/bauten/');
  assert.equal(await passendeStauwehrfelder(gruen.parser as never), true);
});

test('Teilen sich zwei Texturen ein Bild, wartet die Freigabe auf beide', async () => {
  const { scene, parser } = await lade(GLB, false), [t] = texturenVon(scene), davor = offenBilder, k = karte();
  const zweite = new THREE.Texture(); zweite.copy(t!); zweite.colorSpace = t!.colorSpace === '' ? THREE.SRGBColorSpace : '';
  parser.associations.set(zweite as never, parser.associations.get(t as never)!);
  const { gibGlbBilderFrei } = await import('../src/world/bildspeicher.js');
  const netz = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: t!, normalMap: zweite }));
  assert.deepEqual(await gibGlbBilderFrei([netz], parser as never), { neu: 0, vorhanden: 1 }, 'das Haus lag schon im vorigen Test');
  k.zeige(t); assert.equal(offenBilder, davor); k.zeige(zweite); assert.equal(offenBilder, davor - 1);
});

test('Dasselbe Bild aus zwei Dateien liegt einmal auf der Karte', async () => {
  const dateien = ['m-bauer-leicht', 'm-waldlaeufer-leicht'].map(n => `public/figuren/held/${n}.glb`);
  const zaehle = async (frei: boolean) => {
    const davor = offenBilder, k = karte(), namen: string[] = [], bilder = new Set<string>(); let texturen = 0;
    for (const d of dateien) {
      const { scene, parser } = await lade(d, frei);
      for (const t of texturenVon(scene)) {
        texturen++; k.zeige(t);
        const def = parser.json.textures[parser.associations.get(t)?.textures ?? -1];
        if (def && !frei) bilder.add(createHash('sha1').update(Buffer.from(await parser.getDependency('bufferView', parser.json.images[def.extensions.EXT_texture_webp.source].bufferView))).digest('hex') + t.colorSpace);
      }
      scene.traverse(n => { if (n instanceof THREE.Mesh) namen.push(...[n.material].flat().map(m => [m.name, m.map?.name, m.normalMap?.name, m.roughnessMap?.name].join())); });
    }
    return { ...k.zahl, benutzt: texturen, verschieden: bilder.size, namen, offen: offenBilder - davor };
  };
  const gewarnt: unknown[] = [], w = console.warn; console.warn = (...a) => gewarnt.push(a);
  const ohne = await zaehle(false), mit = await zaehle(true); console.warn = w;
  assert.deepEqual(gewarnt, [], 'keine Textur ohne Bildpunkte gezeigt');
  assert.deepEqual(mit.namen, ohne.namen, 'jedes Material zeigt dieselben Bilder');
  assert.equal(ohne.texturen, ohne.benutzt); assert.ok(ohne.verschieden < ohne.texturen);
  assert.equal(mit.texturen, ohne.verschieden, `${ohne.texturen} → ${mit.texturen} Texturen`);
  assert.ok(ohne.offen > 0); assert.equal(mit.offen, 0);
});

test('Eine zweite Datei mit anderen Einstellungen behält ihr Bild über die Frist, bis sie gezeigt wurde', async t => {
  const { gibGlbBilderFrei } = await import('../src/world/bildspeicher.js');
  const gepackt = new Uint8Array(readFileSync('public/material/ast-farbe.webp')).buffer;
  const teil = (farbraum: string) => { const tex = new THREE.Texture(new Bitmap(8, 8) as never); tex.colorSpace = farbraum as never; tex.needsUpdate = true;
    return { tex, n: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: tex })),
      p: { json: { textures: [{ source: 0 }], images: [{ bufferView: 0, mimeType: 'image/webp' }] }, associations: new Map([[tex, { textures: 0 }]]), getDependency: async () => gepackt } }; };
  const davor = offenBilder, k = karte(), a = teil(''), b = teil(THREE.SRGBColorSpace);
  await gibGlbBilderFrei([a.n], a.p as never); k.zeige(a.tex); assert.equal(offenBilder - davor, 1, 'nur noch das Bild von b');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await gibGlbBilderFrei([b.n], b.p as never);
  t.mock.timers.tick(60_000); assert.equal(offenBilder - davor, 1, 'nie gezeigt, also nicht verfallen');
  k.zeige(b.tex); assert.equal(offenBilder, davor); assert.equal(k.zahl.hochgeladen, 2);
});

test('Bildstapel der Kleidung und Bilder ohne gepackte Fassung bleiben', async () => {
  const { gibGlbBilderFrei } = await import('../src/world/bildspeicher.js');
  const zerleger = { json: { textures: [{ source: 0 }], images: [{ bufferView: 0 }] }, associations: new Map(), getDependency: async () => null };
  const netz = (b: number, h: number) => { const t = new THREE.Texture(new Bitmap(b, h) as never); return { t, n: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: t })) }; };
  const stapel = netz(512, 2048), ohne = netz(512, 512);
  zerleger.associations.set(stapel.t, { textures: 0 });
  assert.deepEqual(await gibGlbBilderFrei([stapel.n, ohne.n], zerleger as never), { neu: 0, vorhanden: 0 });
});

test('Gerechnete Mip-Ketten liegen nur auf der Karte und werden bei Bedarf neu gerechnet', async () => {
  const t = leereKarte(), k = karte(); let gerechnet = 0;
  const rechne = async () => { gerechnet++; setzeAlphaMips(t, new Uint8Array(64 * 64 * 4).fill(200), 64, 64, { schwelle: .5 }); };
  nurAufDerKarte(t, rechne);
  k.zeige(t); assert.equal(gerechnet, 0, 'der Platzhalter löst nichts aus');
  await rechne(); k.zeige(t);
  assert.equal(t.mipmaps!.length, 0); assert.equal(gerechnet, 1);
  for (let i = 0; i < 3; i++) k.zeige(t); await warte(); assert.equal(gerechnet, 1);
  t.dispose();
  await still(async () => { k.zeige(t); k.zeige(t); await warte(); k.zeige(t); });
  assert.equal(gerechnet, 2); assert.equal(k.zahl.hochgeladen, 3); assert.equal(t.mipmaps!.length, 0);
});

test('Das Spiel baut das volle Geländenetz nicht, das nur Werkzeuge lesen', async () => {
  const { entpackeWelt } = await import('../src/world/osm.js'), { baueTerrain } = await import('../src/world/terrain.js');
  const { baueHoehenfeld } = await import('../src/world/lod.js'), { propsWieSzene } = await import('../src/world/szenenprops.js');
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt);
  const t = baueTerrain(welt), lies = Object.getOwnPropertyDescriptor(t, 'geometrie')!.get!; let gebaut = 0;
  Object.defineProperty(t, 'geometrie', { enumerable: true, get() { gebaut++; return lies.call(t); } });
  assert.ok(propsWieSzene(welt, t, baueHoehenfeld(welt)).length > 1000); assert.equal(gebaut, 0);
  assert.equal(t.geometrie.getAttribute('position').count, 6 * (welt.aufloesung - 1) ** 2); assert.equal(t.geometrie, t.geometrie);
});

test('Verlassene Bauwerke gehen von der Karte und erscheinen erst wieder, wenn ihre Bilder da sind', async t => {
  const { gibGlbBilderFrei } = await import('../src/world/bildspeicher.js'), { Ortsfreigabe } = await import('../src/world/ortsfreigabe.js');
  const glb = async (datei: string, path: string) => {
    const gepackt = new Uint8Array(readFileSync(`public/material/${datei}.webp`)).buffer, tex = new THREE.Texture(new Bitmap(8, 8) as never); tex.needsUpdate = true;
    const n = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: tex })); let weg = 0; n.geometry.addEventListener('dispose', () => weg++);
    await gibGlbBilderFrei([n], { json: { textures: [{ source: 0 }], images: [{ bufferView: 0, mimeType: 'image/webp' }] }, associations: new Map([[tex, { textures: 0 }]]), getDependency: async () => gepackt, options: { path } } as never);
    return { n, tex: () => (n.material as InstanceType<typeof THREE.MeshStandardMaterial>).map!, weg: () => weg };
  };
  // Dieselbe Datei steckt auch in einer Figur: Die Textur ist gemeinsam und muss liegen bleiben, auch wenn die Figur gerade nicht dasteht.
  const mauer = await glb('rinde-farbe', '/bauten-ziel/'), figur = await glb('ast-normal', '/figuren/'), hemd = await glb('ast-normal', '/bauten-ziel/');
  assert.equal(figur.tex(), hemd.tex());
  const k = karte(), davor = offenBilder; k.zeige(mauer.tex()); k.zeige(hemd.tex()); assert.deepEqual(k.zahl, { texturen: 2, hochgeladen: 2 });
  const szene = new THREE.Scene(), ort = { name: 'mulde', ursprung: { x: 0, z: 0 } }, gruppe = new THREE.Group(); gruppe.userData.bauwerk = 'mulde'; gruppe.add(mauer.n, hemd.n);
  let gezeigt: unknown[] = [];
  const f = new Ortsfreigabe(szene, 650, nah => { gezeigt = nah; if (nah.length) szene.add(gruppe); else szene.remove(gruppe); });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  f.wechsle([ort], 0, 0); f.wechsle([], 700, 0); t.mock.timers.tick(6000);
  assert.equal(k.zahl.texturen, 2, 'knapp außerhalb bleibt alles liegen');
  f.wechsle([], 1000, 0); t.mock.timers.tick(6000);
  assert.equal(k.zahl.texturen, 1); assert.deepEqual([mauer.weg(), hemd.weg()], [1, 1]);
  t.mock.timers.reset();
  f.wechsle([ort], 600, 0); assert.deepEqual(gezeigt, [], 'erst entpacken'); await warte(); assert.deepEqual(gezeigt, [ort]);
  await warte(); assert.ok(mauer.tex().source.data, 'das Bild wartet auf das Hochladen');
  k.zeige(mauer.tex()); assert.deepEqual(k.zahl, { texturen: 2, hochgeladen: 3 });
  assert.equal(offenBilder, davor - 2, 'danach ist es wieder frei');
});
