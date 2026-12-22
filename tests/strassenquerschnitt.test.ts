/** D337: Der Fahrbahnanschluss und die Absenkung müssen auf denselben Stationen liegen wie die Freihaltung. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CustomBlending, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OneMinusSrcAlphaFactor, Raycaster, SrcAlphaFactor, Vector3 } from 'three';
import { leereKarte, setzeHorstMips } from '../src/world/alphamips.js';
import { baueQuerschnittMaterial } from '../src/world/bandmaterial.js';
import { horstRechteckAbWurzel, type HorstKachel } from '../src/world/grashorst.js';
import { Region } from '../src/data/schema.js';
import type { WohnwegQuerschnitt } from '../src/data/schema.js';
import { baueHoehenfeld, hoeheAufFlaeche, KACHEL, LOD_STUFEN } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { MASSSTAB } from '../src/world/terrain.js';
import { baueStrassenbewuchs } from '../src/world/strassenbewuchs.js';
import { strassenaufbruch, strassenpflege, strassenrandWaechst } from '../src/world/strassenbrache.js';
import {
  GEHWEG_RANDABTRAG, baueQuerschnittGrasmaske, baueStrassenquerschnitt, gehwegRandverfall,
  querschnittFreihaltung, querschnittGrenzen, querschnittKanten,
} from '../src/world/strassenquerschnitt.js';

const punkte = [[0, 0], [60, 0]] as const;
{
  const gepflegt = strassenpflege([[0, 0]]);
  assert.equal(gepflegt(55, 0), 1);
  assert.equal(gepflegt(74, 0), 0);
  assert.ok(gepflegt(60, 0) > gepflegt(69, 0));
  const proben = Array.from({ length: 128 }, (_, i) => [1200 + i / 2, 410]);
  assert.ok(proben.every(([x, z]) => !strassenrandWaechst(x, z, .40, 0) && !strassenrandWaechst(x, z, .85, 1)));
  assert.ok(proben.some(([x, z]) => strassenrandWaechst(x, z, .85, 0)));
  assert.ok(proben.some(([x, z]) => strassenaufbruch(x, z, .85) < .80));
}
const profil: WohnwegQuerschnitt = {
  stationen: [[15, -6, -2], [35, -5, -.5]],
  gehwege: [{ von: 15, bis: 35, seite: -1, breite: 1.65 }],
  zufahrten: [{ von: 25, bis: 28, seite: -1, tiefe: 5 }],
};
const kanten = querschnittKanten(profil, 5);
assert.deepEqual(querschnittGrenzen(profil), [7, 43]);
assert.deepEqual(kanten(7), [-2.5, 2.5]);
assert.deepEqual(kanten(25), [-5.5, -1.25]);
assert.deepEqual(kanten(43), [-2.5, 2.5]);

const netz = baueStrassenquerschnitt(punkte, () => 0, profil, 5);
const position = netz.getAttribute('position'), rollen = netz.getAttribute('rolle');
const normal = netz.getAttribute('normal');
const bei = (s: number, rolle: number, hoehe: number) => {
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i) - s) < 1e-5 && rollen.getX(i) === rolle
        && Math.abs(position.getY(i) - hoehe) < 1e-5 && normal.getY(i) > .9) return true;
  }
  return false;
};
assert.ok(bei(15, 1, .23), 'Gehweg 11 cm über der Fahrbahn');
assert.ok(bei(25, 3, .145), 'Gehweg an der Einfahrt auf 2,5 cm abgesenkt');

const maske = baueQuerschnittGrasmaske([querschnittFreihaltung(punkte, profil, 5)])!;
const koordinaten: [number, number, boolean][] = [
  [20, -3, true], [20, -7, true], [20, -9, false], [26, -9, true], [29, -9, false], [45, 0, false],
];
const { data, width, height } = maske.textur.image;
assert.ok(data instanceof Uint8Array, 'Die Grasmaske enthält die gerasterten Daten');
for (const [s, q, frei] of koordinaten) {
  assert.equal(maske.enthaelt(s, q), frei);
  const { x, y, z, w } = maske.rahmen;
  const u = (s - x) * z, v = (q - y) * w;
  const freiImRaster: boolean = u >= 0 && u < 1 && v >= 0 && v < 1
    && data[Math.floor(v * height) * width + Math.floor(u * width)] === 255;
  assert.equal(freiImRaster, frei, 'Grasmaske stimmt mit dem Straßenkörper überein');
}
maske.textur.dispose();
console.log('✓ Querschnitt schließt an das Wegband an, Bordabsenkung und Freihaltung stimmen');

const verwitterung = { staerke: .92, saum: { von: 15, bis: 35 } };
{
  const saum = baueQuerschnittMaterial(false, true, true, { farbreste: [], ausbrueche: [], ablaeufe: [] });
  assert.equal(saum.blending, CustomBlending, 'Saum und Wiese mischen sich auch ohne MSAA');
  assert.equal(saum.blendSrc, SrcAlphaFactor);
  assert.equal(saum.blendDst, OneMinusSrcAlphaFactor);
  assert.equal(saum.alphaToCoverage, false);
  assert.ok(saum.depthTest && saum.depthWrite && !saum.transparent, 'Der Straßenkörper bleibt im Tiefenpuffer');
  saum.dispose();
}
const verwittertesNetz = baueStrassenquerschnitt(punkte, () => 0, profil, 5, verwitterung);
assert.deepEqual(verwittertesNetz.getAttribute('position').array, position.array);
assert.deepEqual(verwittertesNetz.index?.array, netz.index?.array);
const belag = verwittertesNetz.getAttribute('querprofil');
assert.equal(belag.count, position.count);
for (let i = 0; i < belag.count; i++) {
  const [links, rechts] = kanten(belag.getX(i));
  const q = position.getZ(i);
  assert.ok(Math.abs(belag.getY(i) - (q - links)) < 1e-5 && Math.abs(belag.getZ(i) - (q - rechts)) < 1e-5);
}
verwittertesNetz.dispose();
netz.dispose();

const weg = { punkte, breite: 5, saat: 198749032, verfall: 0, querschnitt: querschnittGrenzen(profil) };
const clay = baueStrassenbewuchs([weg], () => 0);
assert.equal(clay.gruppe.userData.strassenbewuchs.wildkraut, 0);
clay.entsorge();
const bepflanzt = baueStrassenbewuchs([{ ...weg, vermessenerSaum: { ...profil, verwitterung } }], () => 0);
{
  const atlas = JSON.parse(readFileSync('public/material/gras-horste.json', 'utf8')) as {
    breite: number; hoehe: number; kachel: number; kacheln: HorstKachel[];
  };
  const spalten = atlas.breite / atlas.kachel;
  atlas.kacheln.forEach((kachel, i) => {
    const [x, wurzel, breite, hub] = horstRechteckAbWurzel(kachel);
    const zeile = Math.floor(i / spalten);
    assert.equal(Math.round(x * atlas.breite), (i % spalten) * atlas.kachel);
    assert.equal(Math.round(breite * atlas.breite), atlas.kachel);
    assert.equal(Math.round(wurzel * atlas.hoehe), (zeile + 1) * atlas.kachel, 'Wurzel liest die untere Bildkante der gewählten Art');
    assert.ok(Math.abs((wurzel + hub) * atlas.hoehe - zeile * atlas.kachel) < 1e-9,
      'Spitze liest die obere Bildkante derselben Art');
  });
}
// Ein weißer Halm vor drei transparenten (beliebig gefärbten) Texeln liefert
// 25 % Licht und 25 % Deckung. Linear 0,25 entspricht sRGB 137.
{
  const textur = leereKarte();
  const bild = new Uint8Array([255,255,255,255, 130,0,30,0, 0,255,0,0, 0,0,255,0]);
  setzeHorstMips(textur, bild, 2, 2, 2);
  const mips = textur.mipmaps as { data: Uint8Array }[];
  assert.deepEqual([...mips[0].data.slice(4)], Array(12).fill(0));
  assert.deepEqual([...mips[1].data], [137,137,137,64]);
  textur.dispose();
}
const horste = bepflanzt.gruppe.children.find((objekt): objekt is InstancedMesh => objekt instanceof InstancedMesh);
assert.ok(horste && horste.count > 0);
const frei = querschnittFreihaltung(punkte, profil, 5).enthaelt;
const stand = new Matrix4();
for (let i = 0; i < horste.count; i++) {
  horste.getMatrixAt(i, stand);
  assert.ok(!frei(stand.elements[12], stand.elements[14]), 'Die Horste wurzeln außerhalb der befestigten Flächen');
}
bepflanzt.entsorge();
console.log(`✓ Abmessungen identisch und ${horste.count} Horste im freigegebenen Saum`);

const variante: WohnwegQuerschnitt = {
  ...profil,
  verwitterung,
  zufahrten: [...profil.zufahrten, { von: 30, bis: 34, seite: -1, tiefe: 6,
    schotterspuren: { spurabstand: 1.54, saumdichte: .86 } }],
};
const alteZufahrten = baueStrassenquerschnitt(punkte, () => 0, variante, 5, verwitterung);
const neueZufahrten = baueStrassenquerschnitt(punkte, () => 0, variante, 5, verwitterung, true);
assert.deepEqual(neueZufahrten.index?.array, alteZufahrten.index?.array);
const spur = neueZufahrten.getAttribute('schotterspur');
const spurPosition = neueZufahrten.getAttribute('position');
assert.deepEqual(spurPosition.array, alteZufahrten.getAttribute('position').array);
let spurEcken = 0;
for (let i = 0; i < spur.count; i++) {
  if (!spur.getZ(i)) continue;
  const s = spurPosition.getX(i);
  assert.ok(s >= 30 && s <= 34 && Math.abs(spur.getX(i) - (s - 32)) < 1e-5);
  assert.ok(Math.abs(spur.getZ(i) - .77) < 1e-5);
  assert.ok(spurPosition.getZ(i) <= kanten(s)[0] - 1.65 + 1e-5, 'Die Spur beginnt hinter dem Gehweg');
  spurEcken++;
}
assert.ok(spurEcken > 0);
alteZufahrten.dispose();
neueZufahrten.dispose();

const randAlt = baueStrassenbewuchs([{ ...weg, vermessenerSaum: variante }], () => 0);
const randNeu = baueStrassenbewuchs([{ ...weg, vermessenerSaum: variante, schotterspuren: true }], () => 0);
const belegt = querschnittFreihaltung(punkte, variante, 5).enthaelt;
assert.ok(randNeu.gruppe.userData.strassenbewuchs.zufahrtshorste > 0);
assert.ok(randNeu.gruppe.userData.strassenbewuchs.auflageDreiecke > randAlt.gruppe.userData.strassenbewuchs.auflageDreiecke);
for (const objekt of randNeu.gruppe.children) if (objekt instanceof InstancedMesh) {
  for (let i = 0; i < objekt.count; i++) {
    objekt.getMatrixAt(i, stand);
    assert.ok(!belegt(stand.elements[12], stand.elements[14]), 'Flankenbewuchs und Steine halten die Zufahrt frei');
  }
}
console.log('✓ Schotterspuren beginnen hinter dem Gehweg, Erdanschluss und Flanken liegen an der zweiten Einfahrt');

// Eine Zufahrt ohne belegtes Belagmaterial erhält Einwuchs, aber keine erfundenen Kiesspuren.
const einfacheZufahrt = { ...variante, zufahrten: profil.zufahrten };
const verwachsen = baueStrassenbewuchs([{ ...weg, vermessenerSaum: einfacheZufahrt,
  schotterspuren: true, hofzufahrt: true, bodenpassend: true }], () => 0);
assert.ok(verwachsen.gruppe.userData.strassenbewuchs.zufahrtshorste > 0);
let flanken = 0, mittelhorste = 0;
for (const objekt of verwachsen.gruppe.children) if (objekt instanceof InstancedMesh) {
  for (let i = 0; i < objekt.count; i++) {
    objekt.getMatrixAt(i, stand);
    const x = stand.elements[12], z = stand.elements[14];
    if (x <= 25 || x >= 28 || !frei(x, z)) continue;
    const quer = Math.abs(x - 26.5);
    if (z < kanten(x)[0] - 5) continue; // Hinter dem Hofende setzt sich der Garten fort.
    assert.ok(Math.abs(quer - .77) >= .35, 'Beide Radspuren der schmalen Einfahrt bleiben frei');
    if (quer < .4) mittelhorste++;
    else flanken++;
  }
}
assert.ok(flanken > 0 && mittelhorste > 0, 'Flanken und Zunge zwischen den Radspuren tragen einzelne Horste');
verwachsen.entsorge();
const unbestimmt = baueStrassenquerschnitt(punkte, () => 0, einfacheZufahrt, 5, verwitterung,
  true, undefined, false, false, true);
const spurwerte = unbestimmt.getAttribute('schotterspur');
assert.ok(Array.from({ length: spurwerte.count }, (_, i) => spurwerte.getZ(i)).includes(-1));
unbestimmt.dispose();

const naht = baueStrassenbewuchs([{ ...weg, vermessenerSaum: variante, schotterspuren: true, nahtbewuchs: true }], () => 0);
const nahtdaten = naht.gruppe.userData.strassenbewuchs;
assert.ok(nahtdaten.nahthorste > 0);
assert.equal(nahtdaten.wildkraut - randNeu.gruppe.userData.strassenbewuchs.wildkraut, nahtdaten.nahthorste);
assert.equal(nahtdaten.auflageDreiecke, randNeu.gruppe.userData.strassenbewuchs.auflageDreiecke);
assert.equal(naht.gruppe.children.length, randNeu.gruppe.children.length, 'Die niedrigen Horste bleiben im bestehenden Instanzbatch');
let gepruefteNahthorste = 0;
for (const objekt of naht.gruppe.children) if (objekt instanceof InstancedMesh && objekt.geometry.hasAttribute('kartenfeld')) {
  for (let i = 0; i < objekt.count; i++) {
    objekt.getMatrixAt(i, stand);
    const [x, , z] = stand.elements.slice(12, 15);
    const breite = Math.hypot(stand.elements[0], stand.elements[2]);
    if (stand.elements[5] >= .10) continue;
    for (const dx of [-breite / 2, breite / 2]) for (const dz of [-breite / 2, breite / 2]) {
      assert.ok(!belegt(x + dx, z + dz), 'Der ganze Nahthorst bleibt außerhalb der befestigten Fläche');
    }
    gepruefteNahthorste++;
  }
}
assert.equal(gepruefteNahthorste, nahtdaten.nahthorste);
randAlt.entsorge();
randNeu.entsorge();
naht.entsorge();
console.log(`✓ ${nahtdaten.nahthorste} niedrige Nahthorste im bestehenden Batch halten den Gehweg und die Zufahrten frei`);

// Winklige Oberfläche auf dem 2-m-Raster. Der Belag darf Kanten und Nebendiagonalen nicht abschneiden.
const grund = (s: number, q: number) => .21 * Math.abs(s - 24) + .19 * Math.abs(q + 4);
const bodennetz = baueStrassenquerschnitt(punkte, grund, variante, 5, verwitterung, true, { ursprung: [0, 0], schritt: 2 });
const material = new MeshBasicMaterial();
const gezeichnet = new Mesh(bodennetz, material);
const strahl = new Raycaster();
const unten = new Vector3(0, -1, 0);
const ueberGrund = (s: number, q: number) => {
  strahl.set(new Vector3(s, grund(s, q) + 3, q), unten);
  const treffer = strahl.intersectObject(gezeichnet)[0];
  assert.ok(treffer, 'Der Rasterzuschnitt lässt keinen fehlenden Belag zurück');
  return treffer.point.y - grund(s, q);
};
for (const s of [15.1, 21.67, 23.97, 24.04, 26.3, 34.83]) {
  const [links, rechts] = kanten(s);
  for (let q = links + .1; q < rechts; q += .27) {
    assert.ok(Math.abs(ueberGrund(s, q) - .018) < .00001, 'Die neue Fahrbahn bleibt auf der nahen Geländeoberfläche');
  }
}
const [links] = kanten(32);
assert.ok(Math.abs(ueberGrund(32, links - 1.6) - .043) < .00001);
assert.ok(Math.abs(ueberGrund(32, links - 5.98) - .009) < .0002);

const randNetz = baueStrassenquerschnitt(punkte, grund, variante, 5, verwitterung, true,
  { ursprung: [0, 0], schritt: 2 }, true);
const abrieb = randNetz.getAttribute('abriebkante'), randPosition = randNetz.getAttribute('position');
assert.equal(abrieb.count, randPosition.count);
let ausbrueche = 0;
for (let i = 0; i < abrieb.count; i++) {
  const s = randPosition.getX(i);
  if (s >= 25 - .30 - 1e-5 && s <= 28 + .30 + 1e-5) assert.ok(abrieb.getY(i) < 1e-7);
  if (Math.abs(abrieb.getX(i)) > .00001 || abrieb.getY(i) < .35) continue;
  const aussen = kanten(s)[0] - variante.gehwege[0].breite;
  assert.ok(Math.abs(randPosition.getZ(i) - aussen - GEHWEG_RANDABTRAG * abrieb.getY(i)) < .00002);
  ausbrueche++;
}
assert.ok(ausbrueche > 10);
assert.equal(gehwegRandverfall(26, -1, variante), 0);
assert.equal(gehwegRandverfall(22, 1, variante), 0);
gezeichnet.geometry = randNetz;
for (const s of [21.67, 23.97, 24.04, 26.3, 34.83]) {
  const [a, b] = kanten(s);
  assert.ok(Math.abs(ueberGrund(s, (a+b)/2) - .018) < .00001);
}
assert.ok(Math.abs(ueberGrund(32, links - 1.6) - .043) < .00001);
assert.ok(Math.abs(ueberGrund(32, links - 5.98) - .009) < .0002);
const randRaster = { ursprung: [0, 0] as const, schritt: 2 };
const rueckfall = baueStrassenquerschnitt(punkte, grund, variante, 5, verwitterung, true, randRaster, true, false);
assert.deepEqual(Object.keys(rueckfall.attributes), Object.keys(randNetz.attributes));
for (const [name, attribut] of Object.entries(randNetz.attributes)) {
  assert.deepEqual(rueckfall.getAttribute(name).array, attribut.array);
}
assert.deepEqual(rueckfall.index?.array, randNetz.index?.array);
rueckfall.dispose();
randNetz.dispose();
console.log(`✓ ${ausbrueche} ausgebrochene Kantenvertices, Fahrbahnhöhe und Zugänge unverändert`);

const finaleNetz = baueStrassenquerschnitt(punkte, grund, variante, 5, verwitterung, true, randRaster, true, true);
gezeichnet.geometry = finaleNetz;
const auslauf = finaleNetz.getAttribute('auslauf');
const finaleP = finaleNetz.getAttribute('position'), finaleR = finaleNetz.getAttribute('rolle');
const spurFinal = finaleNetz.getAttribute('schotterspur');
assert.equal(auslauf.count, finaleP.count);
let kiesrand = 0, fahrbahnrand = 0;
for (let i = 0; i < auslauf.count; i++) {
  const gewicht = auslauf.getX(i);
  assert.ok(Number.isFinite(gewicht) && gewicht >= 0 && gewicht <= 1);
  if (gewicht < .9999) continue;
  const s = finaleP.getX(i), q = finaleP.getZ(i), y = finaleP.getY(i), [l, r] = kanten(s);
  assert.ok(Math.abs(y - grund(s, q) - .0025) < .00003, 'Der Auslauf liegt ohne Z-Fighting auf demselben Geländeraster');
  if (finaleR.getX(i) === 0) {
    assert.ok(Math.min(Math.abs(q - l), Math.abs(q - r)) < .00002);
    fahrbahnrand++;
  } else if (spurFinal.getZ(i) > 0) {
    assert.ok(Math.min(Math.abs(s - 30), Math.abs(s - 34), Math.abs(q - l + 6)) < .00002, 'Die vermessene Außenkante bleibt erhalten');
    kiesrand++;
  }
}
assert.ok(kiesrand > 10 && fahrbahnrand > 10);
assert.ok(Math.abs(ueberGrund(32, links - 1.6) - .043) < .00002, 'Die Zufahrt bleibt bündig an der vorhandenen Bordabsenkung');
assert.ok(Math.abs(ueberGrund(32, links - 5.996) - .0025) < .00023);
assert.ok(ueberGrund(30.01, kanten(30.01)[0] - 4) < .005, 'Auch die seitliche Fläche verliert ihre Aufsatzkante');
assert.ok(Math.abs(ueberGrund(22, kanten(22)[1] - .7) - .018) < .00002, 'Die Fahrbahnmitte behält ihre Höhe');
assert.ok(ueberGrund(22, kanten(22)[1] - .002) < .003, 'Am unbebordeten Asphalt übernimmt das Gelände');
// Zwischen den Radspuren darf sich Humus aufbauen. Beide Radspuren, Bord und Hofanschluss
// müssen in der begehbaren Höhe zum vermessenen D348-Netz passen.
const hofNetz = baueStrassenquerschnitt(punkte, grund, variante, 5, verwitterung, true, randRaster, true, true, true);
const hubGegenD348 = (s: number, tiefe: number) => {
  const q = kanten(s)[0] - tiefe;
  gezeichnet.geometry = finaleNetz;
  const alt = ueberGrund(s, q);
  gezeichnet.geometry = hofNetz;
  return ueberGrund(s, q) - alt;
};
assert.ok(hubGegenD348(32, 2.7) > .032, 'Der durchwurzelte Mittelstreifen trägt echtes Relief');
for (const s of [31.23,32.77]) for (const tiefe of [1.85,2.7,4.8]) {
  assert.ok(Math.abs(hubGegenD348(s, tiefe)) < .0001, 'Spuren bleiben frei');
}
assert.ok(Math.abs(hubGegenD348(32, 1.5)) < .0001, 'Abgesenkter Gehweg bleibt anschlussgleich');
assert.ok(Math.abs(hubGegenD348(32, 5.998)) < .00025, 'Hinterer Anschluss läuft auf das Gelände aus');
hofNetz.dispose();
finaleNetz.dispose();
console.log(`✓ D348: ${kiesrand} bündige Kiesrand- und ${fahrbahnrand} Asphaltrandpunkte auf dem Geländeraster`);

bodennetz.dispose();
material.dispose();

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const region = Region.parse(JSON.parse(readFileSync('content/regions/oental.json', 'utf8')));
const raster = region.nahhoehen!;
const a = baueHoehenfeld(welt), b = baueHoehenfeld(welt, undefined, undefined, raster);
assert.equal(b.hoehe(1000, 1000), a.hoehe(1000, 1000), 'D340 erfasst nur den Straßenraum');
const [x, z] = raster.ursprung;
// D740: Im Raster entstehen keine Bauplätze, ohne Raster schon. Verglichen wird deshalb der gewachsene Hang.
assert.equal(b.hoehe(x, z + 30), (a.hausplanum?.natur ?? a.hoehe)(x, z + 30), 'Die alte Höhe liegt exakt an der Auslaufkante an');
const probe = Buffer.from(raster.zeilen[34], 'base64').readInt16LE(2 * 31) * .01;
const datum = (raster.datum - welt.hoeheMin) * MASSSTAB.ueberhoehung;
assert.ok(Math.abs(b.hoehe(x + 31, z + 34) - datum - probe) < 1e-8, 'DGM1-Relief wird im Kern 1:1 übernommen');
console.log('✓ DGM1-Auslauf und geländegleicher Fahrbahnkontakt geprüft');

{
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const wegbau = (weg: typeof welt.wege[number]) => zerlegeBaender({
    ...welt, gebaeude: [], linien: [], wege: [weg],
  }, b);
  const satz = wegbau(welt.wege[211]);
  const stuecke = [...satz.wege.values()].flat().sort((a,b) => a.v1 - b.v1);
  const index = stuecke.findIndex(s => Math.hypot(s.bx - 1434.284, s.bz - 404.893) < .02);
  assert.ok(index >= 0, 'Rehleitenstraße: realer Knick im Hof');
  const vor = stuecke[index], nach = stuecke[index + 1];
  assert.ok(vor.endQuer && vor.endQuer === nach.anfangsQuer);
  const kachel = { ix: 0, iz: 0, mitte: [0,0] as [number,number], radius: 1 };
  const decke = (teil: typeof vor) => {
    const geo = baueWegKachel(b, {...satz, wege: new Map([['0:0',[teil]]])}, kachel, 0)!;
    const p = geo.getAttribute('position');
    const ecken = Array.from({ length: 6 }, (_,i) => [p.getX(i),p.getY(i),p.getZ(i)]);
    geo.dispose();
    return ecken;
  };
  const links = decke(vor), rechts = decke(nach);
  assert.deepEqual(links[2], rechts[0], 'Wiesenseitige Innenkante schließt in allen drei Dimensionen');
  assert.deepEqual(links[4], rechts[1], 'Gegenüberliegende Außenkante bleibt geschlossen');
  const [x,,z] = links[2], dx = links[4][0]-x, dz = links[4][2]-z;
  const seite = (e: number[]) => Math.sign(dx*(e[2]-z) - dz*(e[0]-x));
  assert.ok([links[0],links[1]].every(e => seite(e) === -seite(rechts[2])) &&
    seite(rechts[2]) === seite(rechts[4]), 'Die beiden Deckflächen liegen auf verschiedenen Seiten der Gehrung');

  // Kurzstück zwischen zwei engen Kehren, doppelte OSM-Koordinate und exakte Umkehr.
  const knicke = [[0,0],[5,0],[5,0],[3,.5],[6,1],[3,.5],[8,3]];
  const [s,w,n,o] = welt.bbox;
  const eng = wegbau({ ...welt.wege[211], punkte: knicke.map(([x,z]) => [
    (n+s)/2-z*(n-s)/b.tiefeMeter, (w+o)/2+x*(o-w)/b.breiteMeter,
  ]) });
  for (const teil of [...eng.wege.values()].flat()) {
    const p = decke(teil);
    for (const i of [0,3]) {
      const [a,m,c] = p.slice(i,i+3);
      const ny = (m[2]-a[2])*(c[0]-a[0])-(m[0]-a[0])*(c[2]-a[2]);
      assert.ok(ny > 0 && Number.isFinite(ny), 'Auch enge Kehren behalten aufrechte endliche Deckendreiecke');
    }
  }
  console.log('✓ Rehleitenstraße: beide Grasränder teilen eine Naht ohne überlappende Wegdecke');
}

// Die geraden Außenkanten müssen auch zwischen den Vertices auf dem gezeichneten
// Geländedreieck bleiben. Ein bloßer Höhenabgleich an den vier Bandenden reicht nicht.
{
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const quelle = welt.wege[211];
  const zustand = region.strassenkulisse!.flatMap(s => s.wege).find(w => w.osmWeg === quelle.quelle?.osmId);
  assert.ok(zustand?.bodensaum);
  const satz = zerlegeBaender({ ...welt, wege: [quelle], gebaeude: [], linien: [] }, b,
    new Map([[zustand.osmWeg, zustand]]));
  for (const lod of [0,1,2,3,4]) {
    let kanten = 0;
    const schritt = LOD_STUFEN[lod].schritt;
    for (const key of satz.wege.keys()) {
      const [ix,iz] = key.split(':').map(Number);
      const g = baueWegKachel(b,satz,{ix,iz,mitte:[0,0],radius:1},lod)!;
      const p = g.getAttribute('position'), uv = g.getAttribute('uv');
      assert.equal(p.count, uv.count);
      assert.equal(p.count, g.getAttribute('belag').count);
      for (let i = 0; i < p.count; i+=3) for (let e = 0; e < 3; e++) {
        const j = i+e, k = i+(e+1)%3;
        if (Math.abs(uv.getX(j)) !== 1 || uv.getX(j) !== uv.getX(k)) continue;
        const x = (p.getX(j)+p.getX(k))*.5, z = (p.getZ(j)+p.getZ(k))*.5;
        const auftrag = (p.getY(j)+p.getY(k))*.5 - hoeheAufFlaeche(b,x,z,schritt);
        assert.ok(Math.abs(auftrag-.009)<.00015, `LOD ${lod} Saum am Gelände: ${auftrag} m`);
        kanten++;
      }
      g.dispose();
    }
    assert.ok(kanten > 30);
  }
  console.log('✓ Rehleitenstraße: beide äußeren Asphaltkanten folgen dem Geländeraster auf allen fünf LOD-Stufen');
}

// Am Hochrunst-Zuweg bilden zwei getrennte OSM-Tracks eine durchgehende Fahrspur.
{
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const karte = entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt);
  const zuweg = karte.wege.filter(w => w.punkte.some(([lat, lon]) => lat === 47.796834 && lon === 12.0545004));
  assert.equal(zuweg.length, 2);
  const ausschnitt = { ...karte, wege: zuweg, linien: [], gebaeude: [] };
  const feld = baueHoehenfeld(karte);
  const satz = zerlegeBaender(ausschnitt, feld, undefined, undefined, true);
  const alt = zerlegeBaender(ausschnitt, feld);
  const stuecke = [...satz.wege.values()].flat();
  const profile = [...new Set(stuecke.map(s => s.weltbelag!.pfadprofil!))];
  assert.equal(profile.length, 2);
  const ende = profile.find(p => p[2] > 0)!;
  assert.ok(ende && ende[0] === 1.75 && ende[1] === -1);
  assert.equal(ende[2], Math.max(...stuecke.filter(s => s.weltbelag?.pfadprofil === ende).map(s => s.v2)));
  assert.deepEqual(profile.find(p => p !== ende), [1.75, 0, -1]);
  for (const key of satz.wege.keys()) {
    const [ix, iz] = key.split(':').map(Number);
    const kachel = { ix, iz, mitte: [0,0] as [number,number], radius: 1 };
    const vor = baueWegKachel(feld, alt, kachel, 0)!;
    const nach = baueWegKachel(feld, satz, kachel, 0)!;
    assert.equal(nach.getAttribute('pfadprofil').count, nach.getAttribute('position').count);
    assert.deepEqual(nach.getAttribute('position').array, vor.getAttribute('position').array);
    assert.ok(!vor.hasAttribute('pfadprofil'));
    vor.dispose(); nach.dispose();
  }
  console.log('✓ Hochrunst: maßstäblicher Moorweg mit durchgehendem Anschluss, freiem Ende und gleichem Dreiecksnetz');
}

// D537/D538: Lose Wege beider Karten liegen über jedem Bodendreieck.
{
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const moor = entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt);
  const kies = welt.wege.find(w => w.art === 'track' && w.quelle?.oberflaeche === 'gravel' && w.punkte.length >= 6);
  assert.ok(kies);
  for (const [karte, quelle, erwarteteFranse] of [[moor, moor.wege[154], 1.2], [welt, kies, .72]] as const) {
    const feld = baueHoehenfeld(karte);
    const satz = zerlegeBaender({ ...karte, wege: [quelle], gebaeude: [], linien: [] }, feld);
    for (const [lod, { schritt }] of LOD_STUFEN.entries()) {
      let dreiecke = 0;
      const zellen = new Set([...satz.wege.keys(), ...satz.erdpfadeUeberhang!.keys()]);
      for (const key of zellen) {
        const [ix, iz] = key.split(':').map(Number);
        const geo = baueWegKachel(feld, satz, { ix, iz, mitte: [0, 0], radius: 1 }, lod);
        if (!geo) continue;  // Bounding Box berührt die Nachbarkachel, der Streifen verfehlt sie.
        const p = geo.getAttribute('position');
        const n = geo.getAttribute('normal');
        assert.equal(p.count, geo.getAttribute('uv').count);
        assert.ok(Math.abs(geo.getAttribute('belag').getY(0) - erwarteteFranse) < 1e-6);
        for (let i = 0; i < p.count; i += 3) {
          const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
          const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
          const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
          const auftrag = y - hoeheAufFlaeche(feld, x, z, schritt);
          assert.ok(Math.abs(auftrag - .015) < .00025, `LOD ${lod}: Pfad liegt ${auftrag} m über dem Boden`);
          assert.ok(n.getY(i) > 0, 'Kein senkrechter oder nach unten gewendeter Wegsaum');
          dreiecke++;
        }
        geo.dispose();
      }
      assert.ok(dreiecke > 20);
    }
  }
  console.log('✓ Œntal und Fahlmoos: lose Wegschicht liegt auf allen fünf LODs 15 mm über dem Boden');
}

// Durchgeschnittener Feldweg. Auf dem geneigten Grund müssen Band, Terrain und
// Sohle dieselben zwei ungleich tiefen Radläufe auch zwischen ihren Ecken treffen.
{
  const { baueFeldwegrelief, istLoserFeldweg } = await import('../src/world/feldwegrelief.js');
  const { baueKachelGeometrie } = await import('../src/world/lod.js');
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const { trittflaeche } = await import('../src/world/trittflaeche.js');
  const grund = { ...b, breiteMeter:128, tiefeMeter:128, hoehe:(x:number,z:number)=>3+x*.09-z*.03 };
  const feldweg = { art:'track', breite:3.5, punkte:[[.75,.41],[.75,.86]] as [number,number][],
    quelle:{osmId:17,oberflaeche:'ground'} };
  const karte = { ...welt, bbox:[0,0,1,1] as typeof welt.bbox, gebaeude:[], linien:[], wege:[feldweg] };
  const relief = baueFeldwegrelief(karte,grund), feld = { ...grund, feldwegrelief:relief };
  const kies = { ...feldweg,quelle:{osmId:17,oberflaeche:'gravel'} };
  const kiesrelief = baueFeldwegrelief({...karte,wege:[kies]},grund);
  assert.ok(istLoserFeldweg(kies) && !istLoserFeldweg(feldweg,new Set([17])));
  const fest = { ...feldweg,quelle:{osmId:11,oberflaeche:'asphalt'},punkte:[[.6,.6],[.9,.6]] as [number,number][] };
  assert.ok(!istLoserFeldweg(fest));
  assert.equal(baueFeldwegrelief({...karte,wege:[feldweg,fest]},grund).versatz(12.8,-32),0,'Asphalt schützt Einmündung');
  const torfboden = { ...grund, teiche:[], biom:()=> 'moor' as const };
  const torf = baueFeldwegrelief(karte,torfboden,undefined,true);
  assert.ok(Math.abs(torf.versatz(20,-32.7))>Math.abs(relief.versatz(20,-32.7)));
  const mitHof = { ...karte, gebaeude:[{art:'cabin',ebenen:1,punkte:[[.751,.6],[.754,.6],[.754,.62],[.751,.6]] as [number,number][]}] };
  assert.equal(baueFeldwegrelief(mitHof,torfboden,undefined,true).versatz(13,-32.7),0,'Schwelle und Hüttenzugang');
  const mitBach = { ...karte, linien:[{ art:'stream',breite:3,punkte:fest.punkte }] };
  assert.equal(baueFeldwegrelief(mitBach,torfboden,undefined,true).versatz(12.8,-32.7),0,'Kein neuer Radlauf im Bachbett');
  const weiher = { ...torfboden, wasserTiefe:()=>.008, teiche:[{
    tiefe:.8, punkte:[[12,-32],[14,-32],[14,-34],[12,-34]] as [number,number][],
  }] };
  assert.equal(baueFeldwegrelief(karte,weiher,undefined,true).versatz(13,-32.7),0,'Auch im flachen Uferwasser keine Fahrspur');
  const mitte = -32, stich = (x:number,d:number) => hoeheAufFlaeche(feld,x,mitte+d)-grund.hoehe(x,mitte+d);
  const tiefe = Array.from({length:42},(_,i)=>stich(i+.15,0)-Math.min(stich(i+.15,-.73),stich(i+.15,.73)));
  assert.ok(Math.min(...tiefe)<.08 && Math.max(...tiefe)>.13 && Math.max(...tiefe)<.30,
    `Verfüllte Abschnitte und einzelne tiefe Radläufe erwartet: ${Math.min(...tiefe)} bis ${Math.max(...tiefe)} m`);
  assert.equal(stich(18,3.8),0);
  assert.ok(Math.abs(kiesrelief.versatz(20,mitte-.7)-.48*relief.versatz(20,mitte-.7))<1e-8);
  const satz = zerlegeBaender(karte,feld,undefined,undefined,false,true);
  const nahtNormalen = new Map<string, number[]>();
  let gemeinsameEcken = 0;
  for (const ix of [0,1]) {
    const kachel = {ix,iz:0,mitte:[-32+ix*64,-32] as [number,number],radius:46};
    const boden = baueKachelGeometrie(feld,kachel,0,undefined,true);
    const band = baueWegKachel(feld,satz,kachel,0,true)!;
    // Eine alte grobe Schürze ragte als Wand quer durch beide Vertiefungen.
    // Jedes senkrechte Randdreieck bleibt nun ganz unter seiner wirklichen Oberfläche.
    const bodenEcken=boden.getAttribute('position'), bodenIndex=boden.index!;
    for(let i=0;i<bodenIndex.count;i+=3) {
      const ids=[0,1,2].map(j=>bodenIndex.getX(i+j));
      if (!ids.every(j=>Math.abs(bodenEcken.getX(j))<1e-6)) continue;
      for(const j of ids) {
        const px=bodenEcken.getX(j), pz=bodenEcken.getZ(j);
        assert.ok(bodenEcken.getY(j)<=hoeheAufFlaeche(feld,px,pz)+.000015,'Schürze ragt aus der Radspur');
      }
    }
    const hub = band.getAttribute('aFeldwegHub');
    const fern = baueWegKachel(feld,satz,kachel,1,true)!;
    assert.ok(fern.getAttribute('aFeldwegHub').array.every(n=>n===0));
    const position=band.getAttribute('position');
    for(let i=0; i<hub.count; i++) {
      const px=position.getX(i), pz=position.getZ(i);
      const normale = band.getAttribute('normal');
      const n = [normale.getX(i),normale.getY(i),normale.getZ(i)];
      assert.ok(Math.abs(1-Math.hypot(...n))<1e-5,'Normale entlang der Rinne ist endlich und normiert');
      const ort=px+':'+pz, nachbar=nahtNormalen.get(ort);
      if (nachbar) {
        assert.ok(Math.hypot(...n.map((v,j)=>v-nachbar[j]))<.00002,'Kein Helligkeitssprung an einer gemeinsamen Ecke');
        gemeinsameEcken++;
      }
      nahtNormalen.set(ort,n);
      assert.ok(Math.abs(position.getY(i)-hub.getX(i)/1000-.015-grund.hoehe(px,pz)) < .00052,
        'Ausgeblendete Radspur trifft das unmodellierte Gelände am LOD-Wechsel');
    }
    fern.dispose();
    const mesh = new Mesh(boden,material), wegmesh = new Mesh(band,material);
    const p = band.getAttribute('position');
    for (let i=0; i<p.count; i+=3) {
      const px=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3, pz=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
      const py=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
      assert.ok(Math.abs(py-hoeheAufFlaeche(feld,px,pz)-.015)<.00015,'Keine flache Brücke über den Spuren');
    }
    const tritt=trittflaeche(feld), wegnehmen=tritt.anmelden([band]);
    for (const px of ix ? [.04,16.3,40.4] : [-.04,-3.3,-10.2]) for (const d of [-.84,-.13,.91]) {
      strahl.set(new Vector3(px,30,mitte+d),unten);
      const gelaufen=tritt.hoehe(px,mitte+d);
      assert.ok(Math.abs(gelaufen-strahl.intersectObject(wegmesh)[0].point.y)<.00002);
      assert.ok(Math.abs(gelaufen-strahl.intersectObject(mesh)[0].point.y-.015)<.00002);
    }
    wegnehmen(); boden.dispose(); band.dispose();
  }
  assert.ok(gemeinsameEcken>100,'Viele gemeinsame Ecken in Rinnen, am Wegsaum und an der Kachelnaht geprüft');
  console.log(`✓ Feldweg auf geneigtem Boden: Radrinnen ${Math.round(Math.min(...tiefe)*100)}–${Math.round(Math.max(...tiefe)*100)} cm unter Mittelrücken, Tritt und Geländedreiecke beidseits der Kachelnaht geprüft`);
}

// D538: Eine einzige Wegeachse reicht in zwei Kacheln mit verschiedenen LODs.
{
  const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const [s, w, n, o] = welt.bbox;
  const latlon = (x: number, z: number): [number, number] => [
    (n + s) / 2 - z * (n - s) / b.tiefeMeter, (w + o) / 2 + x * (o - w) / b.breiteMeter,
  ];
  const naht = -b.breiteMeter / 2 + 20 * KACHEL, z = -b.tiefeMeter / 2 + 20.5 * KACHEL;
  const feld = { ...b, hoehe: (x: number, z: number) => 4 * Math.sin(x / 8) * Math.sin(z / 7) };
  const punkte = [latlon(naht - .4, z - 1), latlon(naht - .4, z + 1)];
  const pfad = { art: 'track', punkte, breite: 2, quelle: { osmId: 1, oberflaeche: 'gravel' } };
  const satz = zerlegeBaender({ ...welt, wege: [pfad], gebaeude: [], linien: [] }, feld);
  assert.ok(satz.wege.has('19:20') && !satz.wege.has('20:20') && satz.erdpfadeUeberhang!.has('20:20'));
  const kachel = (ix: number) => ({ ix, iz: 20, mitte: [0, 0] as [number, number], radius: 1 });
  assert.equal(baueWegKachel(feld, satz, kachel(20), 1, false), null);
  let gesamtflaeche = 0;
  for (const [ix, lod] of [[19,0], [20,1]]) {
    const geo = baueWegKachel(feld, satz, kachel(ix), lod)!;
    const p = geo.getAttribute('position');
    let randpunkte = 0;
    for (let i = 0; i < p.count; i += 3) {
      const ecken = [i, i+1, i+2];
      const [a, b, c] = ecken.map(j => [p.getX(j), p.getZ(j)]);
      gesamtflaeche += Math.abs((b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])) * .5;
      for (const j of ecken) {
        const x = p.getX(j), z = p.getZ(j);
        assert.ok((ix === 19 ? naht - x : x - naht) >= -.00005, 'Die Deckschicht endet an der eigenen Kachelgrenze');
        if (Math.abs(x - naht) < .00005) randpunkte++;
        const auftrag = p.getY(j) - hoeheAufFlaeche(feld, x, z, LOD_STUFEN[lod].schritt);
        assert.ok(Math.abs(auftrag - .015) < .00005);
      }
    }
    assert.ok(randpunkte >= 2, 'Der Pfad reicht auf beiden Seiten bis zur Naht');
    geo.dispose();
  }
  assert.ok(Math.abs(gesamtflaeche - 4) < .0002, 'Kein Spalt und keine doppelt belegte Fläche');
  const fest = zerlegeBaender({ ...welt, wege: [{ ...pfad, quelle: { osmId: 1, oberflaeche: 'asphalt' } }],
    gebaeude: [], linien: [] }, feld);
  assert.equal(fest.erdpfadeUeberhang!.size, 0);
  const asfalt = baueWegKachel(feld, fest, kachel(19), 1)!;
  assert.equal(asfalt.getAttribute('belag').getX(0), 0, 'Kartierter Asphalt erhält keine Erdspurrinnen');
  assert.equal(asfalt.getAttribute('belag').getY(0), .25);
  asfalt.dispose();
  console.log('✓ Gemischter Kachelrand: beide Teilflächen landen auf dem eigenen LOD-Raster; Asphalt bleibt gebunden');
}

// D538: Pflege am belegten Wohnort und offene Parzellen im Umland.
{
  const { baueGartenKachel, zerlegeBaender } = await import('../src/world/baender.js');
  const [s, w, n, o] = welt.bbox;
  const block = (x: number): typeof welt.gebaeude[number] => ({
    art: 'house', ebenen: 1,
    punkte: [[x-5,-4],[x+5,-4],[x+5,4],[x-5,4],[x-5,-4]].map(([x,z]) => [
      (n + s) / 2 - z * (n - s) / b.tiefeMeter, (w + o) / 2 + x * (o - w) / b.breiteMeter,
    ]),
  });
  const karte = { ...welt, wege: [], linien: [], gebaeude: [block(0), block(50), block(80)] };
  const trocken = { ...b, hoehe: () => 0, wasserTiefe: () => 0, teiche: [] };
  const satz = zerlegeBaender(karte, trocken, undefined, [[0,0]]);
  const gaerten = [...satz.gaerten.values()].flat();
  assert.equal(gaerten.length, 3);
  assert.deepEqual(gaerten.map(g => !!g.verwildert), [false, true, true]);
  assert.notEqual(gaerten[1].zerfallssaat, gaerten[2].zerfallssaat);
  assert.equal(zerlegeBaender(karte, { ...trocken, wasserTiefe: () => .04 }, undefined, [[0,0]]).gaerten.size, 0);
  console.log('✓ Bewohnte Gärten gepflegt, übrige ortsfest verwildert; keine Parzelle auf Wasser');

  for (const [schluessel, feld] of satz.gaerten) for (const garten of feld) {
    const [ix, iz] = schluessel.split(':').map(Number);
    const kachel = { ix, iz, mitte: [0, 0] as [number, number], radius: 1 };
    const flaeche = { ...satz, gaerten: new Map([[schluessel, [garten]]]) };
    const [a, b, , d] = garten.ecken;
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - a[0], vz = d[1] - a[1];
    for (const lod of [0, 1, 2, 4]) {
      const vorher = baueGartenKachel(trocken, flaeche, kachel, lod, false)!;
      const nachher = baueGartenKachel(trocken, flaeche, kachel, lod, true)!;
      const alt = vorher.getAttribute('position'), neu = nachher.getAttribute('position');
      assert.ok(neu.array.slice(0, alt.count * 3).every((wert, i) => wert === alt.array[i]));
      assert.equal(neu.count > alt.count, !!garten.verwildert && lod < 3);
      assert.ok(neu.count - alt.count <= 350 * 3);
      for (let i = alt.count; i < neu.count; i++) {
        const x = neu.getX(i) - a[0], z = neu.getZ(i) - a[1];
        const u = (x * ux + z * uz) / (ux * ux + uz * uz);
        const v = (x * vx + z * vz) / (vx * vx + vz * vz);
        assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
        assert.ok(neu.getY(i) >= -.02 && neu.getY(i) < .85);
      }
      vorher.dispose(); nachher.dispose();
    }
  }
  console.log('✓ Gartenverfall bleibt in der Parzelle, auf dem Boden und im selben Kachelbudget');
}

// Der regionale Saum muss auch fern der Vergleichskamera auf dem echten Wegenetz greifen.
{
  const { zerlegeBaender } = await import('../src/world/baender.js');
  const zustand = new Map(region.strassenkulisse!.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
  const satz = zerlegeBaender({ ...welt, gebaeude: [], linien: [] }, baueHoehenfeld(welt), zustand, [], false, true);
  const quellen = new Map(welt.wege.map(w => [w.quelle?.osmId, w]));
  const gesehen = new Set<number>();
  let kies = 0, erde = 0;
  for (const stuecke of satz.wege.values()) for (const st of stuecke) {
    const weg = quellen.get(st.osmWeg)!;
    const oberflaeche = weg.quelle?.oberflaeche;
    const kiesweg = ['gravel', 'fine_gravel', 'compacted'].includes(oberflaeche ?? '');
    const erdweg = ['ground', 'dirt', 'unpaved', 'mud', 'grass'].includes(oberflaeche ?? '')
      || (!oberflaeche && ['track', 'footway', 'path'].includes(weg.art));
    const profil = st.weltbelag?.pfadprofil;
    if (!zustand.has(st.osmWeg!)) assert.equal(!!profil, kiesweg || erdweg);
    if (zustand.get(st.osmWeg!)?.querschnitt) assert.equal(profil, undefined);
    if (!profil) continue;
    assert.ok(kiesweg || erdweg);
    assert.ok(profil[0] > 0);
    gesehen.add(st.osmWeg!);
    const laenge = st.v2 - st.v1;
    if (kiesweg) kies += laenge; else erde += laenge;
  }
  assert.ok(kies > 15000 && erde > 40000);
  console.log(`✓ Œntal: ${gesehen.size} unbefestigte OSM-Wege, ${(kies/1000).toFixed(2)} km Kies und ${(erde/1000).toFixed(2)} km Erd-/Grasweg mit regionalem Saum`);
}
