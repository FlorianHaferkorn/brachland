import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { Color, PerspectiveCamera, Raycaster, Triangle, Vector3 } from 'three';
import { baueBrutgelege } from '../src/world/brutgelege.js';
import regent from '../content/regenten/brutmutter.json';
import region from '../content/regions/fahlmoos.json';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=fahlmoos&weltlook=1'), configurable: true,
});
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelraster, baueKachelGeometrie, hoeheAufFlaeche, KACHEL } = await import('../src/world/lod.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { baueTerrain } = await import('../src/world/terrain.js');
const { baueWasserlot } = await import('../src/world/trittflaeche.js');
const { propsWieSzene } = await import('../src/world/szenenprops.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { wegTest } = await import('../src/world/props.js');
const { baueBrutmutterSilhouette } = await import('../src/world/kreaturgestalt.js');

type Punkt = readonly [x: number, z: number];
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt);
const roh = baueHoehenfeld(welt);
const feld = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh, new Set(), true) };
const [sued, west, nord, ost] = welt.bbox;
const [lat, lon] = regent.ort;
const anker: Punkt = [
  ((lon - west) / (ost - west) - .5) * feld.breiteMeter,
  ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter,
];
const nachWelt = (dx: number, dz: number): Punkt => [anker[0] + dx, anker[1] + dz];
const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const brut = baueBrutgelege(region.id, regent.id, anker, false, boden);
const geheilt = baueBrutgelege(region.id, regent.id, anker, true, boden);
assert(brut && geheilt);
brut.gruppe.updateMatrixWorld(true);
geheilt.gruppe.updateMatrixWorld(true);
const nestmitten = [nachWelt(-7.65, -6.35), nachWelt(-5.08, -5.45), nachWelt(-7.02, -3.18)];
const bodenNetze = baueKachelraster(feld)
  .filter(({ mitte: [x,z] }) => nestmitten.some(([a,b]) => Math.abs(a - x) <= KACHEL / 2 + 3 && Math.abs(b - z) <= KACHEL / 2 + 3))
  .map(kachel => baueKachelGeometrie(feld, kachel, 0, undefined, true));
const zeichensohle = baueWasserlot(bodenNetze, () => -1000);

after(() => {
  brut.entsorge();
  geheilt.entsorge();
  bodenNetze.forEach(g => g.dispose());
});

test('Drei Torfnester liegen auf der echten trockenen Moorschulter', () => {
  assert.equal(region.regent, regent.id);
  assert.match(regent.ortstexte.begegnung, /Torf.*Gelege/);
  const props = propsWieSzene(welt, baueTerrain(welt), feld);
  const kollision = baueKollision(props, welt, feld.breiteMeter, feld.tiefeMeter);
  const aufWeg = wegTest(welt, feld, false);
  function freierBoden(x: number, z: number) {
    assert.equal(feld.biom(x, z), 'moor');
    assert(feld.wasserTiefe(x, z) < .02);
    assert.equal(aufWeg(x, z), false);
    const [a, b] = kollision.schiebeRaus(x, z);
    assert(Math.hypot(a - x, b - z) < .005);
  }
  for (const [x, z] of nestmitten) freierBoden(x, z);

  const pos = brut.torfnetz.geometry.getAttribute('position');
  let niedrig = Infinity, hoch = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const p: Vector3 = brut.torfnetz.localToWorld(new Vector3().fromBufferAttribute(pos, i));
    const grund: number | undefined = zeichensohle(p.x, p.z)?.pegelY;
    assert(grund !== undefined);
    const h = p.y - grund;
    niedrig = Math.min(niedrig, h);
    hoch = Math.max(hoch, h);
  }
  assert(niedrig < -.04 && niedrig > -.12);
  assert(hoch > .36 && hoch < .51);

  // Die nordwärtige Annäherung zum unveränderten Regentenpunkt bleibt neben dem Gelege.
  for (let dz = -18; dz <= 0; dz += .25) for (const dx of [-.65, 0, .65]) {
    const [x, z] = nachWelt(dx, dz);
    freierBoden(x, z);
  }
  assert(pos.count > 500);
  console.log('Fußpunkte und Gelegehöhe', { anker, nestmitten, niedrig, hoch });
});

test('Das Gelege hält Abstand zum bestehenden Körper und seiner Drehung', () => {
  const silhouette = baueBrutmutterSilhouette(), pos = silhouette.getAttribute('position');
  let koerperradius = 0;
  try {
    for (let i = 0; i < pos.count; i++) koerperradius = Math.max(koerperradius, Math.hypot(pos.getX(i), pos.getZ(i)) * 4.2);
  } finally {
    silhouette.dispose();
  }
  const geometrie = brut.torfnetz.geometry.getAttribute('position');
  let abstand = Infinity;
  for (let i = 0; i < geometrie.count; i++) abstand = Math.min(abstand, Math.hypot(geometrie.getX(i), geometrie.getZ(i)));
  assert(abstand > koerperradius + .5);
  console.log('Körperradius und kleinster Gelegeabstand', { koerperradius, abstand });
});

function vonOben(netz: NonNullable<typeof brut>['eiernetz'], x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, boden(x, z) + 2, z), new Vector3(0, -1, 0), 0, 3);
  const hit = ray.intersectObject(netz)[0];
  assert(hit?.face);
  return hit;
}

test('Bei bestätigter Heilung wird genau das mittlere Ei zur leeren weißen Innenschale', () => {
  assert.match(regent.ortstexte.rueckkehr, /Zwischen den Eiern.*leere Schale.*Innen.*weiß/);
  const stelle = nachWelt(-7.65, -6.54);
  const geschlossen = vonOben(brut.eiernetz, stelle[0] + .04, stelle[1]);
  // Die Schale liegt geneigt. Das Lot durch ihre Öffnung folgt der Schalenachse.
  const achse = new Vector3(0, Math.cos(.63), -Math.sin(.63));
  const fuss = new Vector3(stelle[0] + .017, boden(...stelle) + .093, stelle[1]);
  const ray = new Raycaster(fuss.clone().add(achse), achse.clone().negate(), 0, 2);
  const offen = ray.intersectObject(geheilt.eiernetz)[0];
  assert(offen?.face && geschlossen.point.y - offen.point.y > .35);
  assert(offen.face!.normal.y > .28);
  const farbe = new Color().fromBufferAttribute(geheilt.eiernetz.geometry.getAttribute('color'), offen.face!.a);
  assert(farbe.r > .64 && farbe.g > .57 && farbe.b > .39, farbe.getHexString());
  const anderesEi = nachWelt(-5.08 + .25, -5.54);
  const a = vonOben(brut.eiernetz, ...anderesEi);
  const b = vonOben(geheilt.eiernetz, ...anderesEi);
  assert.equal(a.point.y, b.point.y);
  assert.deepEqual(brut.torfnetz.geometry.getAttribute('position').array, geheilt.torfnetz.geometry.getAttribute('position').array);

  const torflot = baueWasserlot([brut.torfnetz.geometry], () => -1000);
  const mantel = torflot(offen.point.x - anker[0], offen.point.z - anker[1])?.pegelY;
  assert(mantel !== undefined && offen.point.y > brut.gruppe.position.y + mantel + .02);
  console.log('Geschlossenes Ei und Boden der offenen Schale', { vor: geschlossen.point.y, nach: offen.point.y, innen: farbe.getHexString() });
});

test('Die geöffnete Schale bleibt in der Nahansicht vor dem Torfrand lesbar', () => {
  const stelle = nachWelt(-7.65 + .024, -6.54 - .043);
  const schale = vonOben(geheilt.eiernetz, ...stelle).point;
  const stand: Punkt = [1.1847, -2.6798];
  const camera = new PerspectiveCamera(55, 960 / 540, .2, 150);
  camera.position.set(stand[0], boden(...stand) + 2.8, stand[1]);
  camera.lookAt(schale.x + .64, schale.y + .16, schale.z + .55);
  camera.updateMatrixWorld(true);
  for (const [x,z] of nestmitten) {
    const bild = new Vector3(x, boden(x,z) + .42, z).project(camera);
    assert(Math.abs(bild.x) < .83 && Math.abs(bild.y) < .9);
  }
  const ray = new Raycaster();
  let weisseSichtpunkte = 0;
  let beispiel: Vector3 | undefined;
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    // Richtungen durch die projizierte Öffnung, vom realen Nahhalt aus.
    const ziel = schale.clone().add(new Vector3(i * .025, (j + 4) * .025, -.04));
    ray.set(camera.position, ziel.sub(camera.position).normalize());
    const hit = ray.intersectObjects([geheilt.torfnetz, geheilt.eiernetz])[0];
    if (hit?.object !== geheilt.eiernetz || !hit.face || hit.point.distanceTo(schale) > .3) continue;
    const farbe = new Color().fromBufferAttribute(geheilt.eiernetz.geometry.getAttribute('color'), hit.face.a);
    if (farbe.r > .64 && farbe.g > .57) {
      weisseSichtpunkte++;
      beispiel ??= hit.point;
    }
  }
  assert(beispiel && weisseSichtpunkte >= 16, `Sichtbare weiße Innenpunkte: ${weisseSichtpunkte}`);
  const proj = beispiel.project(camera);
  console.log('Nahansicht der hellen Innenseite bei 960 × 540', {
    kamera: camera.position.toArray(), weisseSichtpunkte,
    pixel: [Math.round((proj.x + 1) * 480), Math.round((1 - proj.y) * 270)],
  });
});

test('Beide Stufen erzeugen je zwei statische Netze innerhalb des Dreiecksbudgets', () => {
  for (const modell of [brut, geheilt]) {
    assert.equal(modell.gruppe.children.length, 2);
    let anzahl = 0;
    for (const mesh of [modell.torfnetz, modell.eiernetz]) {
      const geo = mesh.geometry, ind = geo.index, xyz = geo.getAttribute('position');
      assert(ind);
      anzahl += ind.count / 3;
      const flaeche = new Triangle();
      for (let i = 0; i < ind.count; i += 3) {
        flaeche.a.fromBufferAttribute(xyz, ind.getX(i));
        flaeche.b.fromBufferAttribute(xyz, ind.getX(i + 1));
        flaeche.c.fromBufferAttribute(xyz, ind.getX(i + 2));
        assert(flaeche.getArea() > 1e-8);
      }
    }
    assert(anzahl >= 3000 && anzahl <= 3900);
    console.log(modell.eiernetz.name, { dreiecke: anzahl });
  }
  const kopie = baueBrutgelege(region.id, regent.id, anker, false, boden);
  assert(kopie);
  try {
    assert.deepEqual(brut.eiernetz.geometry.getAttribute('position').array, kopie.eiernetz.geometry.getAttribute('position').array);
  } finally {
    kopie.entsorge();
  }
});

test('Das Ortsmotiv ist auf Fahlmoos und Brutmutter begrenzt und braucht gültigen Boden', () => {
  assert.equal(baueBrutgelege('oental', regent.id, anker, false, boden), undefined);
  assert.equal(baueBrutgelege(region.id, 'flussvater', anker, false, boden), undefined);
  assert.equal(baueBrutgelege(region.id, regent.id, undefined, false, boden), undefined);
  assert.equal(baueBrutgelege(region.id, regent.id, anker, false, () => NaN), undefined);
});
