/** D1690 · Pfade, Standardmaterial und optionale Stoffkarten ohne Browser oder Grafikkarte. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { bewohnerNahPfad, bewohnerPfad, bewohnerWahl } from '../src/spieler/held.js';
import { baueStoffkarten, SCHNEIDER_SCANS, schneiderBild, schneiderGewaehlt, schneiderShader } from '../src/spieler/schneiderstoff.js';
import { gibBilderFrei } from '../src/scenes/nahfigur.js';
import { agxMitLook } from '../src/scenes/tonwert.js';

const foerster = bewohnerWahl('foerster', 0, undefined, 'dorf-foerster')!;
const wirt = bewohnerWahl('wirt', 0, undefined, 'dorf-wirt')!;
for (const suche of ['', '?schneider=0', '?schneider=2', '?schneider=true', '?foersterstoff=5']) {
  assert.equal(schneiderGewaehlt(suche), false);
}
const an = schneiderGewaehlt('?stube=dorf-foerster&schneider=1');
assert(an);
assert.equal(bewohnerPfad(foerster), '/figuren/held/m-foerster-fern.glb');
assert.equal(bewohnerNahPfad(foerster), '/figuren/held/m-foerster-fein.glb');
assert.equal(bewohnerNahPfad(foerster, 5), '/.cache/d1575-foerster-5.glb');
assert.equal(bewohnerPfad(foerster, an), '/figuren/held/m-foerster-schneider-fern.glb');
assert.equal(bewohnerNahPfad(foerster, false, an), '/figuren/held/m-foerster-schneider.glb');
// D1735: Der Wirt hat einen eigenen Schnitt (wirtschneider.test.ts), alle übrigen bleiben.
const bursche = { ...wirt, eigen: 'm-bursche' };
assert.equal(bewohnerPfad(bursche, an), bewohnerPfad(bursche));
assert.equal(bewohnerNahPfad(bursche, false, an), bewohnerNahPfad(bursche));

function programm(mat: T.MeshStandardMaterial) {
  const sh = {
    vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {},
  } as Parameters<T.Material['onBeforeCompile']>[0];
  mat.onBeforeCompile(sh, {} as T.WebGLRenderer);
  for (const quelle of [sh.vertexShader, sh.fragmentShader]) {
    assert.doesNotMatch(quelle, /\S[^\n]*#(?:define|include|if|endif)\b/, 'Präprozessor am Zeilenanfang');
  }
  return sh;
}

const maske = new T.Texture(), orm = new T.Texture();
maske.colorSpace = T.SRGBColorSpace;
const mat = new T.MeshStandardMaterial({ map: new T.Texture(), normalMap: new T.Texture(),
  aoMap: orm, roughnessMap: orm, metalnessMap: orm, emissiveMap: maske, vertexColors: true });
mat.name = 'Schneider';
const netz = new T.Mesh(new T.PlaneGeometry(), mat);
schneiderShader(mat, () => assert.fail('Ohne Konfiguration kein Scanabruf'));
const version = mat.version;
schneiderShader(mat);
assert.equal(mat.version, version);
assert.equal(netz.material, mat);
assert.equal(netz.geometry.groups.length, 0);
assert.equal(maske.colorSpace, T.NoColorSpace);
assert.equal(maske.minFilter, T.NearestFilter);
assert.equal(maske.generateMipmaps, false);
const atlas = programm(mat);
assert.equal(schneiderBild(mat), null);
assert.match(atlas.vertexShader, /normalize\(kreuz\), morphTargetInfluences\[24\]/);
assert.match(atlas.fragmentShader, /vFaden.y - \.0075/, 'Steppnaht auch ohne Scan');
assert.match(atlas.fragmentShader, /innen \|\| stoff != 0/, 'Keine Fremdklasse am Leinen');
assert.doesNotMatch(atlas.fragmentShader, /uScan|emissivemap_fragment/);
assert.match(atlas.fragmentShader, /clamp\(roughnessFactor, \.85, \.95\)/);
assert.match(atlas.fragmentShader, /stoff == 6 \? 1\. : 0\./);
assert.match(atlas.fragmentShader, /stoff == 1 \|\| stoff == 2/);
assert.doesNotMatch(atlas.vertexShader + atlas.fragmentShader, /stiefel/i, 'Die Schuhe behalten ihr bisheriges Material');
assert.doesNotMatch(atlas.fragmentShader, /#include <color_fragment>/, 'Innenstoff färbt die Außenseite nicht mit');
assert.match(atlas.fragmentShader, /innen = !gl_FrontFacing && vColor.r < .99/);
assert(atlas.fragmentShader.includes('innen = innen || abs(vColor.r - .060) < .001;'));
assert(atlas.fragmentShader.includes('aoMapIntensity * (innen ? 0. : gl_FrontFacing'));
assert.match(atlas.fragmentShader, /if \(innen\) \{\s+diffuseColor.rgb = vColor.rgb/);
assert.match(atlas.fragmentShader, /if \(innen\) \{\s+normal = nonPerturbedNormal/);
assert.match(atlas.fragmentShader, /gl_FrontFacing \? \(stoff == 0 \? .30 : 1.\) : 0./);
assert.equal(atlas.fragmentShader.match(/indirectDiffuse \*= ambientOcclusion/g)?.length, 1);
assert.doesNotMatch(atlas.fragmentShader, /#include <aomap_fragment>/);
const loden: T.Vector2 = atlas.uniforms.uLoden.value;
assert(loden.x > 1 && loden.x < 2 && loden.y === 1.55);
const mitte: T.Vector3 = atlas.uniforms.uLodenMitte.value;
const faerbung: T.Vector3 = atlas.uniforms.uLodenTon.value;
assert.deepEqual(mitte.toArray(), [.01641, .01967, .01253]);
const abgleich = mitte.clone().multiply(faerbung);
const y = new T.Vector3(.2126, .7152, .0722);
assert(abgleich.dot(y) < mitte.dot(y), 'Weste mit weniger mittlerem Rückwurf als in R4');
assert(abgleich.y > abgleich.x && abgleich.x > abgleich.z && abgleich.z > mitte.z, 'Tannengrün mit weniger Gelb');
assert.match(atlas.fragmentShader, /mix\(uLodenMitte, diffuseColor.rgb, uMelierung\.x\) \* uLodenTon/); assert.deepEqual(atlas.uniforms.uMelierung.value.toArray(), [.5, 1, 1]);

// Näherung am frontalen Lambertstrahler ohne Glanz, Falten, Scan und
// Verdeckung. Lampen, Zielpunkt und Belichtung aus heldbild mit LICHT=foto,
// lineare Mittelwerte des Leinens laut Backprotokoll R3.
const himmel = new T.Color('#8c8a88').toArray();
const direkt = [[.9,3.3,-3.4,.62], [1.9,2.9,-2.9,.62], [-.2,3.6,-3.2,.5], [-2.6,2,-2.6,.4]]
  .reduce((summe, [x, y, z, staerke]) => summe - staerke * z / Math.hypot(x, y - .92, z), 0);
const leinen: T.Vector3 = atlas.uniforms.uLeinen.value;
const licht = [.50591, .43287, .34157].map((a, k) =>
  a * leinen.getComponent(k) * (direkt + .5 * 1.55 * (1 + himmel[k])) / Math.PI);
const foto = agxMitLook([licht[0], licht[1], licht[2]], 2 ** .55);
const ton = new T.Color(...foto).convertLinearToSRGB().toArray();
for (const [k, soll] of [160, 152, 140].entries()) assert(Math.abs(ton[k] * 255 - soll) < 3);
let frei = 0;
for (const t of [orm, maske]) t.addEventListener('dispose', () => frei++);
gibBilderFrei(mat);
assert.equal(frei, 2, 'Maske und gemeinsame ORM-Karte je einmal freigeben');

// Kosinusgewichtetes Mittel des Wollsaums, unabhängige numerische Integration.
let mittel = 0;
for (let i = 0; i < 1000; i++) {
  const x = (i + .5) / 1000;
  mittel += 2 * x * (1 + 1.1 * (1 - x) ** 3) / 1.11 / 1000;
}
assert(Math.abs(mittel - 1) < 1e-6);

// Ein Bildpunkt je Schicht. Unvollständige Kacheln beeinflussen keine andere Stoffart.
const lies = async (pfad: string) => {
  if (pfad === 'fehlt') throw new Error('Nicht vorhanden');
  if (pfad === 'defekt') return new Uint8ClampedArray(3);
  return new Uint8ClampedArray([122, 128, 132, 210]);
};
assert.equal(await baueStoffkarten({ leinen: 'fehlt', leder: 'defekt' }, lies, 1), null);
const scans = { ...SCHNEIDER_SCANS, loden: 'fehlt' };
const karten = await baueStoffkarten(scans, lies, 1);
assert(karten);
assert.deepEqual(karten.jeMeterX.toArray(), [100 / 27.1, 0, 100 / 27, 2.5]);
assert.deepEqual(karten.jeMeterY.toArray(), [100 / 27.1, 0, 100 / 27.6, 2.5]);
assert.equal(karten.stoff.colorSpace, T.NoColorSpace);
assert.equal(karten.stoff.image.depth, 4);
assert.equal(karten.stoff.wrapS, T.RepeatWrapping);
assert.equal(karten.stoff.wrapT, T.RepeatWrapping);
assert.equal(karten.stoff.minFilter, T.LinearMipmapLinearFilter);
assert(karten.stoff.generateMipmaps && karten.stoff.anisotropy >= 4);
assert.deepEqual(Array.from(karten.stoff.image.data as Uint8Array), [
  122, 128, 132, 210, 0, 0, 0, 0, 122, 128, 132, 210, 122, 128, 132, 210,
]);
const mit = mat.clone();
mit.userData.scans = scans;
schneiderShader(mit, async () => karten);
assert.equal(await schneiderBild(mit), karten.stoff);
assert.equal(schneiderBild(mat), null, 'Klon ändert den Atlas des ursprünglichen Materials nicht');
const stoff = programm(mit);
assert.notEqual(mit.customProgramCacheKey(), mat.customProgramCacheKey());
assert.equal(stoff.uniforms.uJeMeterX.value, karten.jeMeterX);
assert.equal(stoff.uniforms.uJeMeterY.value, karten.jeMeterY);
assert.equal(stoff.uniforms.uLichtmass.value, karten.lichtmass);
assert.deepEqual(karten.lichtmass.toArray(), [0, 0, 0, 0], 'Konstante Karte erzeugt keinen Farbkontrast');
assert.equal(stoff.uniforms.uScan.value, karten.stoff);
assert.match(stoff.vertexShader, /vFaden = vec2\(uv1.x, 1. - uv1.y\)/);
assert.equal(stoff.fragmentShader.match(/uniform sampler2DArray/g)?.length, 1);
assert.equal(stoff.fragmentShader.match(/textureGrad\(uScan/g)?.length, 2);
assert.match(stoff.fragmentShader, /sin\(dot\(vFaden/);
assert.match(stoff.fragmentShader, /2\. \* r\.gb - 1\./);
assert.match(stoff.fragmentShader, /pow\(max\(\.2, relativ\), 2\.4\)/);
assert.match(stoff.fragmentShader, /uLichtmass\[lage\]/);
assert.deepEqual(stoff.uniforms.uFaserausgleich.value.toArray(), [1.85, 1, 1, 1.50]);
assert.match(stoff.fragmentShader, /uLichtmass\[lage\] \* uFaserausgleich\[lage\]/);
assert(stoff.fragmentShader.indexOf('normal = nonPerturbedNormal') < stoff.fragmentShader.indexOf('textureGrad(uScan'));
assert(stoff.fragmentShader.indexOf('mix(uLodenMitte') < stoff.fragmentShader.indexOf('textureGrad(uScan'));

// 27,4 cm Kantenlänge bei zwei Pixeln pro mm. Zwei Wolken längs und
// quer zum Fadenlauf und ein feiner Faden gemeinsam auf derselben Probe.
const breite = 548;
const wellen = new Uint8ClampedArray(breite ** 2 * 4);
const welle = (i: number, perioden: number) => Math.cos(2 * Math.PI * perioden * i / breite);
for (let i = 0; i < breite ** 2; i++) {
  const licht = welle(i % breite, 5) + welle(Math.floor(i / breite), 27) + welle(i % breite, 137);
  wellen.set([128 + 24 * licht, 120, 139, 236], 4 * i);
}
const filz = await baueStoffkarten({ loden: 'probe' }, async () => wellen, breite);
assert(filz);
const daten = (filz.stoff.image.data as Uint8Array).subarray(wellen.length, 2 * wellen.length);
for (let i = 0; i < breite ** 2; i++) {
  assert(daten[4 * i + 1] === 120 && daten[4 * i + 2] === 139 && daten[4 * i + 3] === 236);
}
for (const [perioden, soll] of [[5, 0], [27, .5], [137, 1]]) {
  let vorher = 0, nachher = 0;
  for (let i = 0; i < breite ** 2; i++) {
    const gewicht = welle(perioden === 27 ? Math.floor(i / breite) : i % breite, perioden);
    vorher += gewicht * (wellen[4 * i] - 128);
    nachher += gewicht * (daten[4 * i] - 128);
  }
  assert(Math.abs(nachher / vorher - soll) < .04, 'Faserkontrast bei ' + 274 / perioden + ' mm');
}

// Bei identischer WebP-Aussteuerung sollen die Fasern auf jedem Stoff
// ihre eigene Ausgangsstreuung erreichen, auch auf dem dunklen Loden.
const probe = await baueStoffkarten(SCHNEIDER_SCANS, async () =>
  new Uint8ClampedArray([104, 128, 128, 230, 152, 128, 128, 230, 104, 128, 128, 230, 152, 128, 128, 230]), 2);
assert(probe);
for (const [i, [grund, sigma]] of [[176, 14.23], [36, 13], [55, 14.31], [55, 10.33]].entries()) {
  for (const vorzeichen of [-1, 1]) {
    const relativ: number = 1 + vorzeichen * 24 / 255 * probe.lichtmass.getComponent(i);
    const albedo: number = ((grund / 255 + .055) / 1.055) ** 2.4 * relativ ** 2.4;
    const ton: number = (1.055 * albedo ** (1 / 2.4) - .055) * 255;
    assert(Math.abs(ton - grund - vorzeichen * sigma) < 1e-6);
  }
}

// Die ausgelieferten Karten samt Rauheit im Alphakanal prüfen.
let gesamt = 0, zahl = 0;
for (const [name, url] of Object.entries(SCHNEIDER_SCANS)) {
  assert(url);
  const pfad = 'public' + url;
  assert(existsSync(pfad), pfad);
  const webp = await readFile(pfad);
  const bild = sharp(webp);
  const { width, height, format, channels } = await bild.metadata();
  assert.deepEqual([width, height, format, channels], [1024, 1024, 'webp', 4]);
  const [licht, x, y, rau] = (await bild.stats()).channels;
  assert(Math.abs(licht.mean - 127.5) < 1 && licht.stdev > 10, name);
  assert([x, y].every(a => Math.abs(a.mean - 127.5) < 2 && a.stdev > 3), name);
  assert(rau.stdev > 0 && rau.max < 255, name);
  if (name === 'leinen') assert(rau.min / 255 >= .85 && rau.max / 255 <= .95);
  if (name === 'leder') assert(licht.max > 225 && rau.mean / 255 < .7);
  gesamt += webp.length;
  zahl++;
}
assert(gesamt <= 3_000_000);
console.log('D1690 · Försterpfade, Atlas, Innenstoff, Leinen im Lambertmodell, Wollsaum und Scan-Rückfall geprüft.', zahl, 'lokale Karten,', gesamt, 'Byte.');
