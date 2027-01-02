/** D1824: Nasse Haut des langen Flussvaters, Pilzfäden ohne Kleckse, Barteln auf dem Wasser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, MeshStandardMaterial, ShaderLib, SkinnedMesh, Vector3 } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { nasserGlanz, HAUTPEGEL, WELSHIMMEL } = await import('../src/world/welswasser.js'), { pilzleib, pilzwerte } = await import('../src/world/welspilz.js'), { bartgriff } = await import('../src/scenes/Welslang.js'), { lade } = await import('./tierlader.js');
const { scene, animations } = await lade('flussvater-lang'), haut = scene.getObjectByName('Haut') as SkinnedMesh;
type Programm = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const baue = (m: MeshStandardMaterial) => { const sh = { ...ShaderLib.physical, uniforms: {} } as unknown as Programm; m.onBeforeCompile(sh, null!); return sh; };

test('Nur der lange Leib bekommt Feinhaut, Wolkenspiegelung und Wasserlinie; die übrigen Fassungen behalten ihren Film', () => {
  const hautstoff = nasserGlanz(new MeshStandardMaterial(), true, .9, true);
  const anderer = nasserGlanz(new MeshStandardMaterial(), true);
  const lang = baue(hautstoff), alt = baue(anderer);
  assert(hautstoff.alphaHash && !hautstoff.transparent && !anderer.alphaHash);
  assert.match(lang.fragmentShader, /diffuseColor\.a \*= 1\.0 - hautSaum/);
  for (const wort of ['feinhaut', 'randNass', 'wolkenlicht']) { assert.match(lang.fragmentShader, new RegExp(wort)); assert.doesNotMatch(alt.fragmentShader, new RegExp(wort)); }
  assert.doesNotMatch(lang.fragmentShader, /hautOrt|randSaum|float fleck|float perle/);
  assert.equal(lang.fragmentShader.match(/texture2D\(feinhaut/g)?.length, 2);
  assert.match(lang.fragmentShader, /vFilm \/ 2\.5/);
  assert.match(lang.fragmentShader, /length\(mapN\.xy\)/);
  assert.match(lang.fragmentShader, /max\(kamm,neigung\)/);
  assert.match(lang.fragmentShader, /step\(2304\.0\/2464\.0,vMapUv\.y\)/);
  assert.match(lang.fragmentShader, /material.specularColor = vec3\(\.02\)/);
  assert(Math.abs(((1.33 - 1) / (1.33 + 1)) ** 2 - .02) < .0001);
  assert.equal(lang.uniforms.hautpegel, HAUTPEGEL); assert.equal(alt.uniforms.hautpegel, undefined); assert.match(alt.fragmentShader, /rinnsal/); assert.doesNotMatch(lang.fragmentShader, /rinnsal/);
  assert.match(lang.vertexShader, /vHautHoch = \(modelMatrix/); assert.doesNotMatch(alt.vertexShader, /vHautHoch/);
});

// Helligkeit je Farbkanal für die beiden Uniforms. Die Azimute
// der gemessenen Strahlen hängen jetzt auch von der z-Komponente ab.
function lichtfenster(x: number, y: number, z: number) {
  const { mitte, ost } = WELSHIMMEL;
  const abstand = (d: readonly number[]) => Math.max(0, x*d[0]+y*d[1]+z*d[2])/Math.hypot(...d);
  const a = x-mitte[0], b = z-mitte[2], kern = abstand(mitte);
  const zug = (a+.55*b+1.6*b*b-.135)/.044, saum = (a-.68*b+.16)/.061;
  const durchlass = Math.max(.09, 1-.76*Math.exp(-zug*zug)-.62*Math.exp(-saum*saum));
  return (.095*kern**7+.905*kern**88)*durchlass + .108*abstand(ost)**23;
}

function spiegelwert(y: number, licht: number, kanal: number, horizont: number, zenit: number) {
  const h = WELSHIMMEL;
  const stufe = (a: number, b: number) => {
    const t = Math.max(0, Math.min(1, (y-a)/(b-a)));
    return t*t*(3-2*t);
  };
  const [a,b] = h.hang.map(g => Math.sin(g*Math.PI/180));
  const himmel = stufe(a,b);
  const grau = horizont + (zenit-horizont)*Math.sqrt(y);
  const neu = (1-himmel)*h.wald[kanal]*horizont + himmel*(
    h.wolke*grau + licht*(h.horizont[kanal]*horizont + h.zenit*zenit));
  return { alt: grau*(.1+.9*stufe(-.15,.16)), neu };
}

test('D1850: Wald bis 25°, keine dunkle Mitte im Tal, gleiches Mittel über die Halbkugel', () => {
  const shader = baue(nasserGlanz(new MeshStandardMaterial(), true, .9, true)).fragmentShader;
  assert.match(shader, /dot\(spiegelung, normalize\(mitte\)\)/);
  assert.match(shader, /mix\(vec3\(.*\) \* filmHorizont, wolkenlicht, ueberWald\)/);
  assert.match(shader, /radiance \*= 1\.0 - 0\.94 \* mundschatten/);
  // Gleich breite Streifen in sin(Höhe) haben gleichen Raumwinkel.
  const ringe = Array.from({ length: 2048 }, (_, i) => {
    const y = (i+.5)/2048, r = Math.sqrt(1-y*y);
    let licht = 0;
    for (let j = 0; j < 128; j++) {
      const a = j*Math.PI/64;
      licht += lichtfenster(r*Math.cos(a),y,r*Math.sin(a))/128;
    }
    return { y, licht };
  });
  for (const k of [0,1,2]) {
    const wert = (grad: number, x: number, z: number) => {
      const y = Math.sin(grad*Math.PI/180), r = Math.sqrt(1-y*y)/Math.hypot(x,z);
      return spiegelwert(y,lichtfenster(x*r,y,z*r),k,1,3).neu;
    };
    assert.equal(wert(25,-1,0), WELSHIMMEL.wald[k]);
    assert(wert(76,-.18,.18) > Math.max(wert(54,-.23,.54),wert(59,-.13,-.50)));
    assert(wert(90,-1,0) > wert(40,-1,0));
    for (const horizont of [0,1]) {
      let delta = 0;
      for (const { y, licht } of ringe) {
        const { alt, neu } = spiegelwert(y,licht,k,horizont,1-horizont);
        delta += neu-alt;
      }
      assert(Math.abs(delta/ringe.length) < .00001);
    }
  }
});

test('Pilzfäden sind überall gleich breit, und beim Bruch bleibt die Haut am selben Ort', () => {
  const mass = { vorn: haut.userData.vorn as number, lang: haut.userData.lang as number }, neu = (bruch: boolean) => baue(pilzleib(nasserGlanz(new MeshStandardMaterial(), true, .9, true), pilzwerte(), mass, true, bruch));
  const leib = neu(false), stueck = neu(true); assert.match(leib.fragmentShader, /pilzFaden = clamp\(\.8 \* pilzHaar/); assert.match(leib.fragmentShader, /float pilzHaar\(vec2 p, float breit\) \{/);
  assert.match(leib.vertexShader, /vFilm = position;/); assert.match(stueck.vertexShader, /vFilm = leib\.xyz;/); assert.doesNotMatch(stueck.vertexShader, /vFilm = position;/);
});

test('In Ruhe liegen die Spitzen der Barteln auf dem Wasser, ohne von Bild zu Bild hinauszuwandern', () => {
  const mixer = new AnimationMixer(scene), ruhe = animations.find(a => a.name === 'Ruhe')!, griff = [bartgriff(scene, haut, 'L'), bartgriff(scene, haut, 'R')], ziel = new Vector3(), wurzel = new Vector3(); mixer.clipAction(ruhe).play();
  for (const g of griff) { let kurz = 99, weit = 0;
    for (let i = 0; i < 60; i++) { mixer.update(.4); scene.updateMatrixWorld(true); ziel.copy(g.frisch()); const frei = ziel.distanceTo(wurzel.copy(g.wurzel())); ziel.y = .03; g.greife(ziel, 1); const s = g.spitze(); assert(Math.abs(s.y) < .15, `Die Spitze liegt ${s.y.toFixed(2)} m neben dem Spiegel`);
      const l = Math.hypot(s.x - wurzel.x, s.z - wurzel.z); kurz = Math.min(kurz, l); weit = Math.max(weit, l); assert(l < frei + .15, 'Die Bartel wird gestreckt'); }
    assert(weit - kurz < 1.2, `Die Spitze wandert um ${(weit - kurz).toFixed(2)} m`); }
});
