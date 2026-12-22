import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, PerspectiveCamera, Raycaster, Sprite, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { baueBewohnerzeichen, BEWOHNERZEICHEN_ANKER, BEWOHNERZEICHEN_MASS } from '../src/ui/bewohnerzeichen.js';

function kontrast(hell: Uint8Array, dunkel: Uint8Array): number {
  const luminanz = (rgba: Uint8Array) => {
    const linear = (wert: number) => {
      const kanal = wert / 255;
      return kanal <= .04045 ? kanal / 12.92 : ((kanal + .055) / 1.055) ** 2.4;
    };
    return .2126 * linear(rgba[0]) + .7152 * linear(rgba[1]) + .0722 * linear(rgba[2]);
  };
  return (luminanz(hell) + .05) / (luminanz(dunkel) + .05);
}

test('Sprechzipfel und drei getrennte Punkte bleiben durch Form und Helligkeit erkennbar', t => {
  const zeichen = baueBewohnerzeichen();
  t.after(() => zeichen.entsorge());
  assert.ok(zeichen.material.map);
  const bild = zeichen.material.map.image as { data: Uint8Array; width: number; height: number };
  const pixel = (x: number, y: number) => {
    const start = (y * bild.width + x) * 4;
    return bild.data.slice(start, start + 4);
  };

  assert.equal(pixel(0, 0)[3], 0);
  assert.equal(pixel(23, 6)[3], 255, 'sichtbarer Sprechzipfel');
  assert.equal(pixel(35, 6)[3], 0, 'kein breiter rechteckiger Boden');
  const mitte = pixel(32, 27);
  const holz = pixel(26, 27);
  assert.deepEqual(pixel(21, 27), mitte);
  assert.deepEqual(pixel(43, 27), mitte);
  assert.deepEqual(pixel(37, 27), holz, 'die Lichtpunkte laufen nicht zusammen');
  assert.equal(mitte[3], 255);
  assert.ok(kontrast(mitte, holz) >= 5, 'Punkte sind im Grauwert vom Holz abgesetzt');
  assert.ok(kontrast(pixel(32, 38), pixel(32, 41)) >= 4, 'der helle Saum ist vom dunklen Rand getrennt');
  assert.ok(kontrast(mitte, Uint8Array.of(0, 0, 0, 255))
    < .75 * kontrast(Uint8Array.of(207, 233, 242, 255), Uint8Array.of(0, 0, 0, 255)),
  'die hellste Einlage bleibt unter der Helligkeit der bisherigen Vollfläche');
});

test('Kleines Sprite behält die Tiefenmaske und gibt gemeinsame Ressourcen frei', () => {
  const zeichen = baueBewohnerzeichen();
  const mat = zeichen.material;
  assert.ok(mat.map);
  assert.equal(mat.map.colorSpace, SRGBColorSpace);
  assert.equal(mat.map.generateMipmaps, true);
  assert.equal(mat.transparent, false);
  assert.equal(mat.alphaTest, .5);
  assert.equal(mat.depthTest, true);
  assert.equal(mat.depthWrite, true);
  assert.equal(mat.sizeAttenuation, true);
  assert.equal(mat.toneMapped, false);
  assert.ok(Math.max(...BEWOHNERZEICHEN_MASS.slice(0, 2)) <= .30);
  const entsorgt: string[] = [];
  mat.addEventListener('dispose', () => entsorgt.push('material'));
  mat.map.addEventListener('dispose', () => entsorgt.push('textur'));
  zeichen.entsorge();
  assert.deepEqual(entsorgt, ['material', 'textur']);
});

test('Das Zeichen folgt dem Bewohner und zeigt sich unabhängig von seiner Blickrichtung zur Kamera', t => {
  const zeichen = baueBewohnerzeichen();
  t.after(() => zeichen.entsorge());
  const figur = new Group();
  const sprite = new Sprite(zeichen.material);
  figur.add(sprite);
  sprite.position.set(...BEWOHNERZEICHEN_ANKER);
  sprite.scale.set(...BEWOHNERZEICHEN_MASS);
  const kamera = new PerspectiveCamera(55, 16 / 9, .2, 100);
  const ray = new Raycaster();
  for (const [x, z, richtung] of [[4, 9, .3], [14, -2, 2.1], [-7, 0, -1.5]]) {
    figur.position.set(x, 2, z);
    figur.rotation.y = richtung;
    figur.updateMatrixWorld(true);
    const anker = sprite.getWorldPosition(new Vector3());
    assert.deepEqual(anker.toArray(), [x, 3.85, z]);
    kamera.position.set(x + 2, 5, z + 6);
    kamera.lookAt(anker);
    kamera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(), kamera);
    assert.ok(ray.intersectObject(sprite).length > 0);
  }
});
