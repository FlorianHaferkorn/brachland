/** D1475–D1477. Flächen im Kartenraum, ohne Kamera, Instanzhäufigkeit oder Bildzeit. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { kronenBreite, kronenHoehe, kronenVersatz, weltKronenform, type Kronenform } from '../src/world/baum.js';
import { BAUM_UEBERBLEND, FILTER_RAENDER, impostorGeometrie, impostorMaterial, impostorUmrisse, type ImpostorRahmen } from '../src/world/impostor.js';
import { kartenUmriss, kartenZeilen, rechteck, zeilenEcken, type Ausschnitt, type Ecke, type Karte } from '../src/world/kartenumriss.js';
import { BLENDER_BAEUME } from '../src/world/props.js';

async function lade(datei: string | Buffer) {
  const { data, info } = await sharp(datei).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  return { rgba: data, breite: info.width, hoehe: info.height };
}

// Dieselbe Rundung wie im Uniform. Alle Kanten müssen gegen den Uhrzeigersinn laufen.
function pruefeHuelle(punkte: Ecke[]) {
  assert.ok(punkte.length >= 3 && punkte.length <= 8);
  const ecken = punkte.map(([x, y]) => [Math.fround(x), Math.fround(y)] as Ecke);
  let flaeche = 0;
  ecken.forEach(([x, y], i) => {
    assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1);
    const [u, v] = ecken[(i + 1) % ecken.length];
    flaeche += (x * v - y * u) / 2;
  });
  assert.ok(flaeche > 0 && flaeche <= 1 + 1e-7);
  function enthaelt(x: number, y: number) {
    let a = ecken[ecken.length - 1];
    for (const b of ecken) {
      if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-7)
        assert.fail(`Punkt (${x}, ${y}) außerhalb von ${JSON.stringify(ecken)}`);
      a = b;
    }
  }
  for (const [x, y] of ecken) enthaelt(x, y);
  return { enthaelt, gespart: 100 * (1 - flaeche) };
}

assert.deepEqual(kartenUmriss([]), rechteck());
const probe = { rgba: new Uint8Array(4 * 3 * 2), breite: 3 };
probe.rgba[3] = 1;
probe.rgba[23] = 255;
const randprobe = kartenZeilen(probe, { x: 0, y: 0, b: 2, h: 2 });
assert.deepEqual(randprobe[1], [0, .5], 'Alpha 1 und obere Bildzeile');
assert.deepEqual(kartenZeilen(probe, { x: 0, y: 0, b: 2, h: 2 }, 1)[0], [0, 1], 'Nachbarkachel im Filterrand');

// Shader-Hooks mit dem echten Standardprogramm, nur den Bildlader ersetzen.
const laden = THREE.TextureLoader.prototype.load;
try {
  THREE.TextureLoader.prototype.load = () => new THREE.Texture();
  const baum = BLENDER_BAEUME.find(b => b.impostor)!;
  const r = baum.impostor!;
  const form = weltKronenform(baum.art, baum.hoehe, baum.variante);
  function programm(zuschnitt: boolean) {
    const m = impostorMaterial(baum.datei, r, BAUM_UEBERBLEND, form, zuschnitt);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return { ...shader, kennung: m.customProgramCacheKey() };
  }
  const aus = programm(false), an = programm(true);
  assert.notEqual(aus.kennung, an.kennung);
  assert.doesNotMatch(aus.vertexShader, /uImpEcken|gl_VertexID/);
  assert.equal(aus.uniforms.uImpEcken, undefined);
  assert.equal(an.uniforms.uImpEcken.value.length, 4 * 8 * r.ansichten);
  assert.match(an.vertexShader, /uImpEcken\[int\(ia\) \* 8 \+ gl_VertexID\]/);
  assert.match(an.vertexShader, /vImpUV = impUV/);
  assert.equal(an.fragmentShader, aus.fragmentShader);
} finally {
  THREE.TextureLoader.prototype.load = laden;
}

function pruefeBaum(bild: Karte, r: ImpostorRahmen, form: Kronenform | undefined, rand: number) {
  const [b, h] = r.zelle;
  const huellen = impostorUmrisse(bild, r, form, rand).map(pruefeHuelle);
  assert.equal(huellen.length, r.ansichten);
  const geo = impostorGeometrie(r, form, true);
  assert.equal(geo.getAttribute('position').count, 8);
  assert.deepEqual(Array.from(geo.index!.array), [0,1,2, 0,2,3, 0,3,4, 0,4,5, 0,5,6, 0,6,7]);
  geo.computeBoundingBox();
  const rahmen = geo.boundingBox!;
  geo.dispose();
  for (let i = 0; i < r.ansichten; i++) {
    // Jede Ansicht muss sowohl in ihrem eigenen als auch im vorigen Sektor Platz haben.
    const a = huellen[i], z = huellen[(i + r.ansichten - 1) % r.ansichten];
    for (let j = 0; j < h; j++) {
      let links = b, rechts = 0;
      for (let x = 0; x < b; x++) {
        if (!bild.rgba[4 * (j * bild.breite + i * b + x) + 3]) continue;
        links = Math.min(links, x);
        rechts = x + 1;
      }
      if (links === b) continue;
      // Konvexität: Die äußersten Kanten schließen alle Pixel der Zeile ein.
      for (const zeile of [j, j + .5, j + 1]) {
        const y = r.unten + (1 - zeile / h) * r.hoehe;
        const v = form ? (kronenHoehe(y, form) - rahmen.min.y) / (rahmen.max.y - rahmen.min.y) : 1 - zeile / h;
        const drift = form ? Math.hypot(...form.licht) * Math.abs(kronenVersatz(y, form)) : 0;
        for (const k of [links, rechts]) {
          const x = (k / b - .5) * r.breite;
          const u = form ? .5 + (x * kronenBreite(y, form) + (k === links ? -drift : drift)) / (2 * rahmen.max.x) : k / b;
          a.enthaelt(u, v); z.enthaelt(u, v);
        }
      }
    }
  }
  return huellen.map(h => h.gespart);
}

const mittel = (werte: number[]) => werte.reduce((a, b) => a + b, 0) / werte.length;
const prozent = (werte: number[]) => mittel(werte).toFixed(2).replace('.', ',') + ' %';
const arten = new Map<string, number[][]>();
for (const baum of BLENDER_BAEUME.filter(b => b.stufe === 'fern')) {
  const r = baum.impostor!;
  const bild = await lade(`public/material/${baum.datei}-farbe.webp`);
  assert.equal(bild.breite, r.ansichten * r.zelle[0]);
  assert.equal(bild.hoehe, r.zelle[1]);
  const art = baum.datei.split('-')[1];
  const werte = arten.get(art) ?? [[], [], [], []];
  const form = weltKronenform(baum.art, baum.hoehe, baum.variante);
  for (const [i, rand] of FILTER_RAENDER.entries()) {
    werte[2*i].push(...pruefeBaum(bild, r, undefined, rand));
    werte[2*i+1].push(...pruefeBaum(bild, r, form, rand));
  }
  arten.set(art, werte);
}
assert.equal(arten.size, 8);
console.log('Fernbäume, gesparte Fläche je Ansichtspaar und Variante gleich gewichtet');
console.log(FILTER_RAENDER.map(r => `${r} Texel Rand (unverformt / Weltkrone)`).join(' | '));
for (const [art, werte] of arten) {
  assert.ok(werte.every(w => mittel(w) > 0), art);
  console.log(art, werte.map(prozent).join(' / '));
}

// D1476/77. Nur geometrisches Potenzial einzelner Kacheln der Grundstufe.
// Weder Wind und Schatten noch mipbedingte Sicherheitsränder sind eingerechnet.
console.log('Büschel und Laub, Kartenmittel der Grundstufe ohne Filterrand');
function potenzial(name: string, bild: Karte, kacheln: Ausschnitt[]) {
  const werte = kacheln.map(k => {
    const punkte = zeilenEcken(kartenZeilen(bild, k));
    const huelle = pruefeHuelle(kartenUmriss(punkte));
    for (const [x, y] of punkte) huelle.enthaelt(x, y);
    return huelle.gespart;
  });
  console.log(name, kacheln.length, prozent(werte));
}

async function atlas(datei: string | Buffer, name: string, spalten: number, zeilen: number, zahl = spalten * zeilen, rand = 0) {
  const bild = await lade(datei);
  const w = bild.breite / spalten, h = bild.hoehe / zeilen;
  assert.ok(Number.isInteger(w) && Number.isInteger(h));
  potenzial(name, bild, Array.from({ length: zahl }, (_, i) => ({
    x: (i % spalten) * w + rand, y: Math.floor(i / spalten) * h + rand, b: w - 2*rand, h: h - 2*rand,
  })));
}

// Raster aus laubkarten.ts, hofstrauch.ts und bodenpflanzen.ts.
for (const name of ['laub-bueschel', 'nadel-bueschel', 'wald-fichtentrieb', 'strauchzweige'])
  await atlas(`public/material/${name}.webp`, name, 4, 4);
await atlas('public/material/weide-bueschel.webp', 'Weide', 8, 2);
await atlas('public/material/bodenbusch-karten-farbe.webp', 'Bodenbüschel', 2, 2);
const horste = JSON.parse(readFileSync('public/material/gras-horste.json', 'utf8'));
await atlas('public/material/gras-horste.webp', 'Grashorste', horste.breite / horste.kachel,
  horste.hoehe / horste.kachel, horste.kacheln.length);
// Ganze Quellkacheln vor dem UV-Innenrand aus grasteppich.ts.
const wiese = await lade('public/material/wiesengras.webp');
potenzial('Wiesenhorste', wiese, [0,1,2,3].map(i => ({ x: i%2*512, y: Math.floor(i/2)*512, b: 512, h: 512 })));
potenzial('Wiesentriebe', wiese, [0,1,2,3].map(i => ({ x: 1024, y: i*256, b: 256, h: 256 })));

// Die Scan-Büschel der Felsmulde sind direkt im GLB. Wie scanbacken.mjs nur
// belegte Plätze (ein Quad je sechs Indizes) und die inneren 124² Texel zählen.
for (const art of ['bueschel', 'zweige']) {
  const glb = readFileSync(`public/bauten-ziel/felsmulde-${art}.glb`);
  const ende = 20 + glb.readUInt32LE(12);
  const json = JSON.parse(glb.toString('utf8', 20, ende));
  const geprueft = new Set<string>();
  for (const mesh of json.meshes) for (const teil of mesh.primitives) {
    const tex = json.textures[json.materials[teil.material].pbrMetallicRoughness.baseColorTexture.index];
    const bild = json.images[tex.source ?? tex.extensions.EXT_texture_webp.source];
    if (!/Büschel$|^Zweige$/.test(bild.name) || geprueft.has(bild.name)) continue;
    geprueft.add(bild.name);
    const block = json.bufferViews[bild.bufferView], start = ende + 8 + (block.byteOffset ?? 0);
    const daten = glb.subarray(start, start + block.byteLength);
    if (art === 'bueschel') await atlas(daten, bild.name, 16, 16, json.accessors[teil.indices].count / 6, 2);
    else await atlas(daten, bild.name, 4, 4);
  }
  assert.equal(geprueft.size, art === 'bueschel' ? 2 : 1);
}
