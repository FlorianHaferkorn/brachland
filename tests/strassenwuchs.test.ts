/** Dieselbe OSM-Achse, derselbe Belag, zwei Nutzungszustände. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Strassenkulisse } from '../src/data/schema.js';
import type { Weltdaten } from '../src/world/osm.js';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?dorfheute=0&weltlook=1') });
const { baueStrassenwuchsfeld, liesStrassenprobe } = await import('../src/world/strassenwuchs.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelraster, KACHEL, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWegKachel } = await import('../src/world/baender.js');

const ort = (x: number, z: number): [number, number] => [-z / 111320, x / 111320];
const strasse = (id: number, z: number): Weltdaten['wege'][number] => ({
  art: 'residential', breite: 6, punkte: [ort(-90, z),ort(90, z)], quelle: { osmId: id, oberflaeche: 'asphalt' },
});
const welt: Weltdaten = {
  bbox: [-.001,-.001,.001,.001], aufloesung: 2, hoehen: [[0,0],[0,0]], hoeheMin: 0, hoeheMax: 0,
  biome: [['wiese','wiese'],['wiese','wiese']], flaechen: [], linien: [], gebaeude: [], marker: [], attribution: '',
  wege: [strasse(17, 0), strasse(18, 19), { art: 'footway', breite: 1.4, punkte: [ort(5,-11),ort(5,11)] }],
};
const auswahl = (wert: string) => liesStrassenprobe(new URLSearchParams(wert));
assert.equal(auswahl('strassenprobe=genutzt'), undefined);
assert.equal(auswahl('probenweg=17'), undefined);
assert.equal(auswahl('strassenprobe=genutzt&probenweg=1e2'), undefined);
assert.equal(auswahl('strassenprobe=genutzt&probenweg=0'), undefined);
const probe = auswahl('strassenprobe=aufgegeben&probenweg=17')!;
const auf = baueStrassenwuchsfeld(welt, [], [[0,0]], probe);
const zu = baueStrassenwuchsfeld(welt, [], [[0,0]], { ...probe, zustand: 'genutzt' });
let innen = 0, straeucher = 0, baeume = 0;
for (let x = -48; x <= 48; x += .5) {
  assert.equal(auf.probe(x,0)!.gras, 0);
  assert.equal(auf.probe(x,0)!.jungbaum, 0);
  assert.equal(zu.probe(x,3.4)!.gras, 0);
  assert.equal(zu.probe(x,5)!.strauch, 0);
  assert.deepEqual(zu.probe(x,22), auf.probe(x,22), 'anderer OSM-Weg bleibt bei beiden Proben identisch');
  const rand = auf.probe(x,-2.7)!;
  assert.equal(rand.osmWeg,17);
  assert.ok(Math.abs(rand.rand + .3) < 1e-8 && rand.nz === -1);
  if (rand.gras > 0) innen++;
  if (auf.probe(x,3.5)!.strauch > .1) straeucher++;
  if (auf.probe(x,5)!.jungbaum > .1) baeume++;
}
assert.ok(innen > 0 && straeucher > 0 && baeume > 0);
assert.deepEqual([auf.probe(5,2.7)!.gras, auf.probe(5,4)!.strauch, auf.probe(5,5)!.jungbaum], [0,0,0], 'querender Fußweg bleibt frei');
assert.equal(auf.probe(20,9), undefined);
assert.equal(auf.aufgabeFuer(18,0,0), 0);
assert.equal(auf.aufgabeFuer(18,85,0), 1);

// Feldrain nur für die Gehölzplatzierung: Der Grastest nutzt seine eigene Spurauflösung.
const feldstrecke = { ...welt, wege: [{ ...strasse(17,0), art: 'track', breite: 3.5,
  quelle: { osmId: 17, oberflaeche: 'ground' } }, welt.wege[2]] };
const feldsaum = baueStrassenwuchsfeld(feldstrecke);
const feldpflege = baueStrassenwuchsfeld(feldstrecke, [], [[0,0]]);
let triebgruppen = 0, luecken = 0;
for (let x = -48; x <= 48; x++) {
  const rand = feldsaum.probe(x,2.7,true)!;
  assert.ok(rand.feldrain);
  assert.equal(feldsaum.probe(x,2.7), undefined);
  assert.equal(feldpflege.probe(x,2.7,true)!.strauch,0);
  if (rand.strauch > .5) triebgruppen++;
  if (rand.strauch < .1) luecken++;
}
assert.ok(triebgruppen > 5 && luecken > 5);
assert.equal(feldsaum.probe(5,2.7,true)!.strauch, 0, 'querender Fußweg bleibt auch für Feldgehölz frei');
assert.equal(auf.probe(-25,4,true)?.feldrain, undefined, 'auf Asphalt gilt der bisherige Bankettsaum');

// Je drei Meter kartiert, sechs Meter Klassenwert. Straßenband, Sperre und Wuchs müssen
// im selben Querschnitt landen. Ein schmaler Asphaltweg kann ebenso am Rand aufbrechen.
const { wegTest } = await import('../src/world/props.js');
const schmal = { ...welt, wege: [{ ...strasse(17, 0), quelle: { ...welt.wege[0].quelle!, gemesseneBreite: 3 } }] };
const schmalBoden = baueHoehenfeld(schmal);
const stuecke = [...zerlegeBaender(schmal, schmalBoden).wege.values()].flat();
assert.ok(stuecke.length > 0 && stuecke.every(s => Math.abs(Math.hypot(s.nx, s.nz) - 1.5) < 1e-6));
assert.ok(Math.abs(baueStrassenwuchsfeld(schmal).probe(0, 1.5)!.rand) < 1e-6);
const sperre = wegTest(schmal, schmalBoden, false);
assert.ok(sperre(0, 2.0) && !sperre(0, 2.2), 'Fahrbahn und 60 cm Sicherheitsrand');
const horst = wegTest(schmal, schmalBoden, false, undefined, (_x, _z, quer) => quer > .8);
assert.ok(horst(0, 0) && !horst(0, 1.4));

const daten: Strassenkulisse[] = [{ objekte: [], wege: [{
  osmWeg: 17, verfall: .82, profil: { breite: 8, versatz: 2 },
  querschnitt: { stationen: [[40,-3,1],[60,-3,1]], gehwege: [],
    zufahrten: [{ von: 45,bis: 55,seite: -1,tiefe: 4 }] },
}] }];
const profil = baueStrassenwuchsfeld(welt,daten);
assert.ok(Math.abs(profil.probe(61,6)!.rand) < 1e-8, 'gezeichnete Breite und Versatz in Spielmetern');
assert.ok(Math.abs(profil.probe(-40,1)!.rand) < 1e-8, 'gemessene, asymmetrische Fahrbahnkante');
assert.equal(profil.probe(-40,-5.7)!.jungbaum, 0, 'vermessene Grundstückszufahrt');
assert.equal(profil.probe(61,6)!.aufgabe, .82, 'lokal beschriebener Zustand');

const hoehenfeld = baueHoehenfeld(welt);
const band = zerlegeBaender(welt, hoehenfeld);
let auswahlEcken = 0, nachbarEcken = 0;
for (const kachel of baueKachelraster(hoehenfeld)) {
  const netz = baueWegKachel(hoehenfeld,band,kachel,0,true,auf.aufgabeFuer);
  if (!netz) continue;
  const position = netz.getAttribute('position'), aufgabe = netz.getAttribute('aufgabe');
  assert.equal(aufgabe.count, position.count);
  for (let i=0; i<position.count; i++) {
    if (Math.abs(position.getX(i)) > 40 || Math.abs(position.getX(i)-5) < 1) continue;
    const z = position.getZ(i);
    if (Math.abs(z) <= 3.01) { assert.equal(aufgabe.getX(i),1); auswahlEcken++; }
    if (z > 15.9 && z < 22.1) { assert.equal(aufgabe.getX(i),0); nachbarEcken++; }
  }
  netz.dispose();
}
assert.ok(auswahlEcken && nachbarEcken);
for (const region of ['oental','fahlmoos']) {
  const daten = entpackeWelt(JSON.parse(readFileSync('public/world/' + region + '.json','utf8')).welt);
  const feld = baueStrassenwuchsfeld(daten);
  const feld2 = baueStrassenwuchsfeld(daten);
  const [s,w,n,o] = daten.bbox, m = (n+s)/2;
  const breite = 111320*Math.cos(m*Math.PI/180);
  let genutzte = 0;
  const linien = new Set<number>();
  for (const weg of daten.wege.filter(w => w.art === 'residential' || w.art === 'secondary')) {
    if (weg.punkte.length < 2) continue;
    const [a,b] = weg.punkte;
    const x = ((a[1]+b[1])/2 - (w+o)/2)*breite, z = (m-(a[0]+b[0])/2)*111320;
    const treffer = feld.probe(x,z);
    if (!treffer) continue;
    linien.add(treffer.wegIndex);
    assert.equal(treffer.gras,0);
    assert.deepEqual(treffer, feld2.probe(x,z));
    genutzte++;
  }
  assert.ok(linien.size > 5, region + ' unterscheidet auch nahe Linien ohne OSM-ID');
  assert.ok(genutzte > 5, region + ' benötigt auch bei historischen Wegen ein deterministisches Feld');
}
console.log('✓ Straßenwuchs folgt Belag, Profil, Nutzung und realen Achsen beider Regionen; Kern, Kreuzung und Zufahrt bleiben frei');

// Ein echter Ausbruch ersetzt einen Teil des geschlossenen Belags. Nur die
// tiefste gezeichnete Schicht darf unter der Sohle liegen, auch in der Mitte.
const { trittflaeche } = await import('../src/world/trittflaeche.js');
const { wegoberflaeche, WEG_UEBER_GRUND } = await import('../src/world/baender.js');
for (const oberflaeche of ['asphalt', 'concrete', 'wood', 'paving_stones', 'sett', 'compacted', 'unpaved']) {
  const weg = strasse(17, 0);
  assert.equal(wegoberflaeche({...weg, quelle: {...weg.quelle!, oberflaeche}}).asphalt, oberflaeche === 'asphalt');
}
const testweg = { ...welt, wege: [strasse(17, 0)] };
const unterbau = { ...baueHoehenfeld(testweg), hoehe: (x: number,z: number) => 12 + .06*x - .02*z };
const tragwerk = zerlegeBaender(testweg, unterbau);
const sohle = trittflaeche(unterbau);
let tiefsteMulde = 0, flanken = 0, betten = 0;
for (const kachel of baueKachelraster(unterbau)) {
  const offen = baueWegKachel(unterbau, tragwerk, kachel, 0, true, () => 1);
  if (!offen) continue;
  const intakt = baueWegKachel(unterbau, tragwerk, kachel, 0, true, () => 0)!;
  const abmelden = sohle.anmelden([offen]);
  const projektion = (netz: typeof offen) => {
    const p = netz.attributes.position, schicht = netz.attributes.bruchschicht;
    assert.equal(schicht.count,p.count);
    let summe = 0;
    for (let i=0; i<p.count; i+=3) {
      const [a,b,c] = [i,i+1,i+2];
      const doppelflaeche = (p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))
        - (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
      assert.ok(doppelflaeche >= -1e-8, 'keine rückseitigen Fahrbahndreiecke');
      summe += doppelflaeche / 2;
      if (netz === intakt) { assert.equal(schicht.getX(i), 0); continue; }
      if (schicht.getX(i) === 1) flanken++;
      if (schicht.getX(i) !== 2) continue;
      const x = (p.getX(a)+p.getX(b)+p.getX(c))/3, z = (p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
      const y = (p.getY(a)+p.getY(b)+p.getY(c))/3, trag = unterbau.hoehe(x,z);
      assert.ok(y > trag + .01, 'Schotter bleibt vor dem Terrain');
      assert.ok(Math.abs(sohle.hoehe(x,z)-y)<1e-4, 'keine durchgehende Platte über dem Loch');
      tiefsteMulde = Math.max(tiefsteMulde, trag + WEG_UEBER_GRUND - y);
      betten++;
    }
    return summe;
  };
  assert.ok(Math.abs(projektion(offen)-projektion(intakt)) < .001, 'geschlossene Deckfläche ohne doppelte Lage');
  abmelden();
  intakt.dispose(); offen.dispose();
}
assert.ok(flanken && betten && tiefsteMulde > .05 && tiefsteMulde < .092);
console.log('✓ Echte Bruchflanken, vollständig belegtes Straßenband und Sohlenkontakt im Schotterbett geprüft');

// Die Straßenachse verläuft unmittelbar neben der Kachelgrenze bei 16,68 m.
// Unter dem überhängenden Bandteil kann der Nachbar eine gröbere LOD zeichnen.
const testRand = {...testweg, wege: [strasse(17, 17.2), {
  ...strasse(18, -14), quelle: {osmId:18, oberflaeche:'concrete'},
}]};
const randBand = zerlegeBaender(testRand, unterbau);
let randLoecher = 0, betonEcken = 0;
for (const kachel of baueKachelraster(unterbau)) for (const lod of [0,1]) {
  const netz = baueWegKachel(unterbau, randBand, kachel, lod, true, () => 1);
  if (!netz) continue;
  const { position, bruchschicht } = netz.attributes;
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    if (z < -10) { assert.equal(bruchschicht.getX(i), -1); betonEcken++; }
    if (bruchschicht.getX(i) <= 0) continue;
    assert.equal(Math.floor((x+unterbau.breiteMeter/2)/KACHEL),kachel.ix);
    assert.equal(Math.floor((z+unterbau.tiefeMeter/2)/KACHEL),kachel.iz);
    randLoecher++;
  }
  netz.dispose();
}
assert.ok(randLoecher && betonEcken);
console.log('✓ Belag und Flanken bleiben beim LOD-Wechsel auf eigenem Terrain, Beton bleibt ohne Asphaltbruch');

// Kartierter Graben am Moorweg. Seine Seggen wurzeln ausschließlich außerhalb
// des Wassers; am kreuzenden Fahrweg bleiben beide Ufer offen.
const { moorgrabenLagen } = await import('../src/world/moorgraben.js');
const grabenWelt: Weltdaten = { ...welt, linien: [
  { art: 'ditch', breite: 1.5, punkte: [ort(0,-90), ort(0,90)] },
  { art: 'stream', breite: 4, punkte: [ort(25,-90), ort(25,90)] },
] };
const grabenFeld = baueHoehenfeld(grabenWelt), graeben = zerlegeBaender(grabenWelt, grabenFeld, undefined, undefined, true).baeche;
assert.ok([...graeben.values()].flat().every(s => (s.wasserlauf?.[3] === 2) === !!s.graben));
const wegrand = baueStrassenwuchsfeld(grabenWelt);
const wegFrei = (x: number,z: number) => (wegrand.probe(x,z)?.rand ?? Infinity) > .67;
const horste = [...moorgrabenLagen(graeben,grabenFeld,wegFrei).values()].flat();
assert.ok(horste.length > 10 && horste.some(s => s.x < 0) && horste.some(s => s.x > 0));
for (const h of horste) {
  assert.ok(Math.abs(h.x) > .75 && Math.abs(h.x) < 2.26 && wegFrei(h.x,h.z));
  assert.ok(grabenFeld.wasserTiefe(h.x,h.z) <= .01);
  assert.equal(h.y, hoeheAufFlaeche(grabenFeld,h.x,h.z));
}
assert.deepEqual([...moorgrabenLagen(graeben,grabenFeld,wegFrei).values()].flat(), horste);
console.log('✓ Seggen beidseits des Grabens am Boden, kreuzende Moorwege und Bach frei');

// Derselbe schräge Wiesenweg wie in der Feldwegkamera. Das Dreiecksraster
// darf entlang der beiden Radspuren keine zusätzlichen Sägezähne bilden.
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const oental = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const wiesenweg = oental.wege.find(weg => weg.quelle?.osmId === 132848372);
assert.ok(wiesenweg && wiesenweg.art === 'track' && wiesenweg.quelle?.oberflaeche === 'ground');
const grund = baueHoehenfeld(oental);
const fahrrelief = baueFeldwegrelief(oental, grund);
const fahrgrund = { ...grund, feldwegrelief: fahrrelief };
const [sued, west, nord, ost] = oental.bbox;
const [anfang, ende] = wiesenweg.punkte;
const meterLon = grund.breiteMeter / (ost - west), meterLat = grund.tiefeMeter / (nord - sued);
const mitteX = (anfang[1] + ende[1] - west - ost) * meterLon / 2;
const mitteZ = (nord + sued - anfang[0] - ende[0]) * meterLat / 2;
const dx = (ende[1] - anfang[1]) * meterLon, dz = (anfang[0] - ende[0]) * meterLat;
const laenge = Math.hypot(dx, dz), tx = dx / laenge, tz = dz / laenge;
const hoehenfehler: number[] = [], steigungsfehler: number[] = [];
let tiefsteSpur = 0;
const schritt = .10;
for (let quer = -14; quer <= 14; quer++) {
  let letzterFehler = 0;
  for (let laengs = -120; laengs <= 121; laengs++) {
    const x = mitteX + (laengs * tx - quer * tz) * schritt;
    const z = mitteZ + (laengs * tz + quer * tx) * schritt;
    const abtrag = hoeheAufFlaeche(fahrgrund, x, z) - hoeheAufFlaeche(grund, x, z);
    const fehler = abtrag - fahrrelief.versatz(x, z);
    if (laengs <= 120) hoehenfehler.push(Math.abs(fehler));
    if (laengs > -120) steigungsfehler.push(Math.abs(fehler - letzterFehler) / schritt);
    tiefsteSpur = Math.min(tiefsteSpur, abtrag);
    letzterFehler = fehler;
  }
}
assert.ok(tiefsteSpur < -.10, 'auf dem Prüfabschnitt muss mindestens eine ausgefahrene Radspur vorhanden sein');
const p95 = (werte: number[]) => werte.sort((a, b) => a - b)[Math.floor(.95 * werte.length)];
const hoehe95 = p95(hoehenfehler), steigung95 = p95(steigungsfehler);
// Über 24 × 2,8 m höchstens 2,5 cm vertikaler Fehler bzw. 8 mm künstliche
// Höhendifferenz je 10 cm Schritt an 95 % der Proben. Der sichtbar facettierte
// Vorläufer erzeugte hier 7,25 cm Höhenfehler und 19,4 % zusätzliche Neigung.
assert.ok(hoehe95 < .025, `Rasterfehler Wiesenweg p95 ${(hoehe95 * 100).toFixed(2)} cm`);
assert.ok(steigung95 < .08, `zusätzliche Längsneigung p95 ${(steigung95 * 100).toFixed(1)} Prozentpunkte`);
console.log(`✓ OSM-Wiesenweg: Rasterfehler p95 ${(hoehe95 * 100).toFixed(2)} cm, zusätzliche Längsneigung ${(steigung95 * 100).toFixed(1)} Prozentpunkte`);

// Unter den Schuhen muss die gezeichnete Kachel dieselben Rücken und Mulden
// tragen wie der Laufboden. Eine gleichmäßige Hangneigung zählt dabei nicht.
{
  const { Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const { baueKachelGeometrie } = await import('../src/world/lod.js');
  const vorher = baueHoehenfeld(oental, undefined, undefined, undefined, false);
  const x = 753, z = -1484;
  const kachel = baueKachelraster(grund).find(k =>
    Math.abs(k.mitte[0] - x) <= KACHEL / 2 && Math.abs(k.mitte[1] - z) <= KACHEL / 2)!;
  const material = new MeshBasicMaterial(), netz = new Mesh(baueKachelGeometrie(grund, kachel, 0, undefined, true), material);
  const sohle = trittflaeche(grund), strahl = new Raycaster(undefined, new Vector3(0, -1, 0));
  const huebe: number[] = [];
  let bodenfehler = 0;
  for (let dz = -14; dz <= 14; dz += 1.5) for (let dx = -14; dx <= 14; dx += 1.5) {
    const px = x + dx, pz = z + dz;
    if (Math.abs(kachel.mitte[0] - px) >= KACHEL / 2 || Math.abs(kachel.mitte[1] - pz) >= KACHEL / 2) continue;
    const h = sohle.hoehe(px, pz);
    huebe.push(h - hoeheAufFlaeche(vorher, px, pz));
    strahl.ray.origin.set(px, h + 1, pz);
    const treffer = strahl.intersectObject(netz)[0];
    assert.ok(treffer, 'Die Wiese unter jedem Sohlenpunkt besitzt ein sichtbares Dreieck');
    bodenfehler = Math.max(bodenfehler, Math.abs(treffer.point.y - h));
  }
  assert.ok(huebe.length > 100 && Math.min(...huebe) < -.05 && Math.max(...huebe) > .05,
    'Auf der freien Talwiese entstehen echte Mulden und erhöhte Stellen');
  assert.ok(bodenfehler < .001, 'Der Standkontakt stimmt bis auf einen Millimeter mit dem gezeichneten Netz überein');
  netz.geometry.dispose();
  material.dispose();
  console.log(`✓ Wiesenrelief auf ${huebe.length} Laufpunkten, maximale Abweichung zur Kachel ${(bodenfehler * 1000).toFixed(3)} mm`);
}

// Wiesenbiom trotz schmaler Bauwerke auf der OSM-Karte: Das grobe Biomraster
// allein darf weder unter den Asphalt noch ins Bachbett oder Gebäude wölben.
{
  const ring = (x: number, z: number) => [ort(x-6,z-6), ort(x+6,z-6), ort(x+6,z+6), ort(x-6,z+6), ort(x-6,z-6)];
  const schutzwelt: Weltdaten = {
    ...welt,
    gebaeude: [{art: 'house', ebenen: 1, punkte: ring(44,-48)}],
    linien: [{art: 'stream', breite: 4, punkte: [ort(-88,-70),ort(-30,-70)]}],
    flaechen: [{biom: 'wasser', punkte: ring(65,65)}],
  };
  const vorher = baueHoehenfeld(schutzwelt, undefined, [], undefined, false), nachher = baueHoehenfeld(schutzwelt, undefined, []);
  for (let d = -4; d <= 4; d += .5) {
    for (const [px,pz] of [[44+d,-48+d], [25+d,0], [65+d,65+d], [-52+d,-70]]) {
      assert.ok(Math.abs(hoeheAufFlaeche(vorher,px,pz)-hoeheAufFlaeche(nachher,px,pz)) < .001,
        `Hausgrund, Asphalt und Gewässerbett behalten ihre Höhe bei ${px}, ${pz}`);
    }
  }
}

// Ein kleiner Hang an der 32°-Wuchsgrenze: rund 22 cm zusätzliche Höhe
// reichen am Rand, um mit der neuen Hangneigung den gesamten Baumwurf zu verwerfen.
{
  const { baueTerrain } = await import('../src/world/terrain.js');
  const { propsWieSzene } = await import('../src/world/szenenprops.js');
  const hangkarte = { ...welt, wege: [] };
  const terrain = baueTerrain(hangkarte);
  const geerbt = { ...baueHoehenfeld(hangkarte, 0, []), hoehe: (x: number) => .624*x };
  const relief = { ...geerbt, bestandshoehe: geerbt.hoehe, hoehe: (x: number) => .626*x };
  const alt = propsWieSzene(hangkarte, terrain, geerbt).filter(p => p.art === 'laubbaum');
  const neu = propsWieSzene(hangkarte, terrain, relief).filter(p => p.art === 'laubbaum');
  assert.ok(alt.length > 1, 'Mehrere Standorte am alten Wuchshang');
  assert.deepEqual(neu.map(b => [b.position[0], b.position[2], b.variante, b.skalierung]),
    alt.map(b => [b.position[0], b.position[2], b.variante, b.skalierung]));
  assert.ok(neu.some((b, i) => Math.abs(b.position[1] - alt[i].position[1]) > .05));
  for (const baum of neu) assert.equal(baum.position[1], relief.hoehe(baum.position[0]));
  terrain.geometrie.dispose();
}
