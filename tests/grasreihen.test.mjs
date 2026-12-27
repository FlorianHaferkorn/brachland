/** Der Renderer darf im Grasring nur Reihen außerhalb der sichtbaren Ringfläche kürzen. */
import assert from 'node:assert/strict';
import { Box3, Frustum, InstancedMesh, Matrix4, PerspectiveCamera, Plane, Vector3 } from 'three';
const ort = process.argv[2] ?? 'milbinger';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?dorfheute=0&ziel=' + ort) });
const { baueGrasteppich } = await import('../src/world/grasteppich.ts');

if (ort === 'stauwehr') {
  // Die rechte Atlas-Spalte enthält die tatsächlich gezeichneten Jungtriebe.
  // Ihre Wurzeln bleiben erkennbar, mit freier Erde zwischen den Einzelpflanzen.
  const { default: sharp } = await import('sharp');
  const { data: deckung, info } = await sharp('public/material/wiesengras.webp')
    .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1280, 1024]);
  function deckungAmFuss(x0, y0, kante) {
    let summe = 0;
    for (let y = y0 + kante * .75; y < y0 + kante; y++) {
      for (let x = x0; x < x0 + kante; x++) summe += deckung[y * info.width + x];
    }
    return summe / (255 * kante * kante * .25);
  }
  for (let art = 0; art < 4; art++) {
    const alt = deckungAmFuss(art % 2 * 512, Math.floor(art / 2) * 512, 512);
    const jung = deckungAmFuss(1024, 256 * art, 256);
    assert.ok(jung > .05 && jung < .70 * alt, `Offener Wurzelstock bei Wiesenform ${art}`);
  }
  // D534 prüft einzelne Halme im alten Zellmaß; die heutigen Horste folgen unten separat.
  location.searchParams.set('uferhalme', '3');
  location.searchParams.set('halmfenster', '0');
}
// D567. Die Reihenprüfung braucht die expliziten Zellkoordinaten.
// Den neuen Standard vergleichen wir unten zusätzlich mit den beiden Varianten.
location.searchParams.set('grasfensterweit','0');
const wiese = { hoehe: () => 0, biom: () => 'wiese', wasserTiefe: () => 0,
  bodenfarbe: (_x, _z, farbe) => farbe.setScalar(0.3) };
for (const [halb, zelle, innen] of [[8, 0.045, 0], [30, 0.15, 0], [72, 0.45, 30]]) {
  const gras = baueGrasteppich(wiese, () => false, 1, halb, zelle, innen);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  gras.mesh.children[0].material.onBeforeCompile(shader, {});
  let gekuerzt = 0;
  for (const [x, z] of [[1392.38, 411.5], [1392.81, 411.09], [-6.2, -3.7], [1392.38, 411.5]]) {
    gras.ziehNach(x, z);
    const raster = shader.uniforms.uRaster.value;
    for (const teil of gras.mesh.children) {
      if (!teil.visible) continue;
      const geo = teil.geometry;
      const zellen = geo.getAttribute('aZelle');
      const ende = geo.instanceCount;
      if (ende === zellen.count) continue;
      gekuerzt++;
      // Alle Jitterpositionen der entfernten Reihen liegen in diesem Rechteck.
      const x0 = (raster.x + zellen.getX(0)) * zelle - x;
      const z0 = (raster.y + zellen.getY(ende)) * zelle - z;
      const x1 = (raster.x + zellen.getX(zellen.count - 1) + 1) * zelle - x;
      const z1 = (raster.y + zellen.getY(zellen.count - 1) + 1) * zelle - z;
      const nah = Math.hypot(Math.max(0, x0, -x1), Math.max(0, z0, -z1));
      const fern = Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(z0), Math.abs(z1)));
      assert.ok(nah >= Number((halb * 0.98).toFixed(1)) || fern <= Number((innen * 0.45).toFixed(1)),
        'Entfernte Grasreihe schneidet den sichtbaren Ring');
    }
  }
  assert.ok(gekuerzt > 0, 'Auf der Testwiese muss der Ring tatsächlich Reihen kürzen');
  gras.dispose();
}

location.searchParams.delete('grasfensterweit');

// Beim Verschieben dürfen sich wiederverwendete Texel weder an negativen Koordinaten
// noch beim Sprung über die Feldbreite von einer vollständigen Neuberechnung unterscheiden.
if (ort === 'stauwehr') {
  location.searchParams.delete('halmfenster');
  let proben = 0;
  const feld = {
    hoehe: (x, z) => x * .07 + Math.cos(z * .03),
    biom: (x, z) => { proben++; return x + z > 1 ? 'wiese' : 'wald'; },
    wasserTiefe: (x, z) => Math.sin(x + z) * .04,
    bodenfarbe: (x, z, farbe) => farbe.setRGB(Math.sin(x), Math.cos(z), Math.sin(x + z)),
  };
  const baue = () => {
    const gras = baueGrasteppich(feld, (x, z) => Math.abs(z - x) < 2, 1, 30, .2);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    gras.mesh.children[0].material.onBeforeCompile(shader, {});
    return { gras, texturen: shader.uniforms };
  };
  const lauf = baue();
  lauf.gras.ziehNach(0, 0);
  for (const [x, z] of [[4, 0], [-4, 5], [-12, -3], [150, 50]]) {
    proben = 0;
    lauf.gras.ziehNach(x, z);
    const neueTexel = proben;
    const referenz = baue();
    proben = 0;
    referenz.gras.ziehNach(x, z);
    if (x === 4) assert.equal(neueTexel, 4 * Math.sqrt(proben), 'Nur den neuen Randstreifen abtasten');
    for (const name of ['uFeld', 'uTon']) {
      assert.deepEqual(lauf.texturen[name].value.image.data, referenz.texturen[name].value.image.data);
    }
    referenz.gras.dispose();
  }
  lauf.gras.dispose();
}

if (ort === 'stauwehr') {
  const { GRAS_ECHT, PINSEL_AN } = await import('../src/world/echt.ts');
  const schritt = .045, halb = 8;
  location.searchParams.set('halmfenster', '0');
  const alt = baueGrasteppich(wiese, () => false, 1, halb, schritt);
  location.searchParams.delete('halmfenster');
  const neu = baueGrasteppich(wiese, () => false, 1, halb, schritt);
  assert.ok(neu.mesh.children.every(t => t.receiveShadow && !t.castShadow));
  location.searchParams.set('schattenart', 'variance');
  const vsm = baueGrasteppich(wiese, () => false, 1, halb, schritt);
  assert.ok(vsm.mesh.children.every(t => t.geometry.hasAttribute('aZelle')));
  vsm.dispose();
  location.searchParams.delete('schattenart');
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  neu.mesh.children[0].material.onBeforeCompile(shader, {});
  const kamera = new PerspectiveCamera(52, 1.6, .1, 800);
  const sicht = new Frustum(), matrix = new Matrix4(), box = new Box3();
  const h = .55 * 1.45 * (GRAS_ECHT ? 1.55 : 1);
  const rand = 1.41 * h + .024 * (PINSEL_AN ? 1.9 : 1);
  let altSumme = 0, neuSumme = 0;
  for (const [mx, mz] of [[1140.18, 857.12], [-5.47, -4.32]]) {
    alt.ziehNach(mx, mz);
    neu.ziehNach(mx, mz);
    const raster = shader.uniforms.uRaster.value;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.65, -.76]]) {
      kamera.position.set(mx, 1.6, mz);
      kamera.lookAt(mx + dx * 8, .8, mz + dz * 8);
      kamera.updateMatrixWorld();
      sicht.setFromProjectionMatrix(matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
      for (let i = 0; i < alt.mesh.children.length; i++) {
        const a = alt.mesh.children[i], b = neu.mesh.children[i];
        if (!a.visible || !a.intersectsFrustum(sicht)) continue;
        altSumme += a.geometry.instanceCount;
        const zeichnet = b.visible && b.intersectsFrustum(sicht);
        const fenster = b.geometry.getAttribute('aFenster');
        assert.ok(fenster);
        const fx = fenster.getX(0), fz = fenster.getY(0), breite = fenster.getZ(0);
        const tiefe = zeichnet ? b.geometry.instanceCount / breite : 0;
        neuSumme += breite * tiefe;
        const zellen = a.geometry.getAttribute('aZelle');
        for (let j = 0; j < a.geometry.instanceCount; j++) {
          const x = zellen.getX(j), z = zellen.getY(j);
          if (zeichnet && x >= fx && x < fx + breite && z >= fz && z < fz + tiefe) continue;
          const x0 = (raster.x + x) * schritt, z0 = (raster.y + z) * schritt;
          const abstand = Math.hypot(Math.max(0, x0 - mx, mx - x0 - schritt), Math.max(0, z0 - mz, mz - z0 - schritt));
          if (abstand >= Number((halb * .98).toFixed(1))) continue;
          box.min.set(x0 - rand, 0, z0 - rand);
          box.max.set(x0 + schritt + rand, h, z0 + schritt + rand);
          assert.ok(!sicht.intersectsBox(box), 'Ausgelassene Zelle kann einen sichtbaren Halm tragen');
        }
      }
    }
  }
  assert.ok(neuSumme < altSumme * .75, 'Die wechselnden Kameras müssen tatsächlich Instanzen sparen');
  console.log('Stauwehr-Nahgras, zehn Kamerablicke: %d → %d Instanzen', altSumme, neuSumme);
  alt.dispose();
  neu.dispose();
}

if (ort === 'stauwehr') {
  // Die Messvariante soll beim selben Blick weniger Instanzen einreichen.
  const kamera = new PerspectiveCamera(52, 1.6, .1, 800);
  kamera.position.set(0, 3, 0);
  kamera.lookAt(0, 1, -30);
  kamera.updateMatrixWorld();
  const sicht = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
  const messen = rand => {
    location.searchParams.set('grasrand', rand);
    const gras = baueGrasteppich(wiese, () => false, 1, 30, .15);
    gras.ziehNach(0, 0);
    let instanzen = 0;
    for (const t of gras.mesh.children) {
      if (t.visible && t.intersectsFrustum(sicht)) instanzen += t.geometry.instanceCount;
    }
    gras.dispose();
    return instanzen;
  };
  const alt = messen('0'), probe = messen('1');
  assert.ok(probe > 0 && probe < alt);
  console.log('Grasrand auf ebener Testwiese: %d → %d Instanzen', alt, probe);
}

for (const stufe of ort === 'stauwehr' ? ['1', '4', '5'] : []) {
  // Das gröbere Halmraster und die Horste bleiben beim Verschieben am Weltort.
  location.searchParams.delete('grasrand');
  location.searchParams.set('wiesenbild', stufe);
  const feld = {
    ...wiese,
    hoehe: x => Math.max(0, x - 6) * 1.3,
    nass: (_x, z) => z >= 0 ? .9 : 0,
    wasserTiefe: (_x, z) => z >= 4 ? .8 : 0,
  };
  const bild = (halb, zelle, mitte = 0) => {
    const gras = baueGrasteppich(feld, x => x > -3.1 && x < -1.5, 1, halb, zelle);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    gras.mesh.children[0].material.onBeforeCompile(shader, {});
    gras.ziehNach(mitte, 0);
    return { gras, u: shader.uniforms };
  };
  const nah = bild(8, .045), mitte = bild(30, .15);
  if (stufe === '5') {
    // Die Bodenfarbe wird nach dem Laden am gemeinsamen Uniform ersetzt.
    // Eine Kopie würde am Grashals die Farbe der Starttextur behalten.
    const { baueBodenMaterial } = await import('../src/world/bodenmaterial.ts');
    const material = baueBodenMaterial();
    const boden = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    material.onBeforeCompile(boden, {});
    assert.ok(boden.uniforms.uWieseFarbe);
    for (const ring of [nah, mitte]) assert.equal(ring.u.uGrasnarbenAlbedo, boden.uniforms.uWieseFarbe);
    material.dispose();
    assert.equal(nah.u.uKarte.value, mitte.u.uKarte.value, 'Ein geteilter Blattatlas für beide Ringe');
    assert.ok(nah.u.uKarte.value?.isTexture);
    assert.ok(nah.gras.mesh.children[0].material.alphaTest > 0, 'Zwischen den Halmen ist Durchsicht erforderlich');
  }
  const texel = ({ u }, name, x, z) => {
    const ursprung = u.uFeldUrsprung.value, textur = u[name].value.image;
    const k = 4 * (Math.floor(z - ursprung.y) * textur.width + Math.floor(x - ursprung.x));
    return textur.data.slice(k, k + 4);
  };
  assert.ok(nah.u.uRaster.value.z > .045 && mitte.u.uRaster.value.z > .15);
  for (const [x, z] of [[0, 0], [1, -3], [-3, 0], [3, 5], [2, -5]]) {
    for (const name of ['uFeld', 'uTon']) assert.deepEqual(texel(nah, name, x, z), texel(mitte, name, x, z));
  }
  for (const [x, z] of [[-3, 0], [3, 5]]) {
    const [, dicht, , maskenwert] = texel(nah, 'uFeld', x, z);
    assert.equal(dicht, 0);
    assert.ok(maskenwert < 0);
  }
  assert.equal(texel(mitte, 'uFeld', 9, -3)[1], 0);
  nah.gras.ziehNach(4, 0);
  const frisch = bild(8, .045, 4);
  for (const name of ['uFeld', 'uTon']) assert.deepEqual(nah.u[name].value.image.data, frisch.u[name].value.image.data);
  for (const ring of [nah, mitte, frisch]) ring.gras.dispose();
  location.searchParams.delete('wiesenbild');
  console.log('Wiesenbild %s: Ringe treffen dieselben Welttexel, Wasser, Weg und steiler Hang bleiben frei.', stufe);
}

// Lichter Waldhang neben einem fünf Meter breiten Weg. Fahrkern, Wasser und
// geschlossener Wald liefern die Kontrollflächen für den neuen Aufwuchs.
if (ort === 'stauwehr') {
  location.searchParams.set('wiesenbild', '5');
  const feld = { ...wiese, hoehe: x => .45 * x, biom: () => 'wald',
    nass: () => 0, wasserTiefe: (_x, z) => z > 8 ? .5 : 0 };
  const sperre = x => Math.abs(x) < 2.5;
  const saum = Object.assign(x => sperre(x), { zurWegkante: x => Math.abs(x) - 2.5 });
  const dichte = weg => {
    const gras = baueGrasteppich(feld, weg, 1, 30, .2);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    gras.mesh.children[0].material.onBeforeCompile(shader, {});
    gras.ziehNach(0, 0);
    const { width, data } = shader.uniforms.uFeld.value.image;
    const ursprung = shader.uniforms.uFeldUrsprung.value;
    const werte = [[0, 0], [5, 0], [24, 0], [5, 10]].map(([x, z]) =>
      data[(Math.floor(z - ursprung.y) * width + Math.floor(x - ursprung.x)) * 4 + 1]);
    gras.dispose();
    return werte;
  };
  const vorher = dichte(sperre), nachher = dichte(saum);
  assert.equal(nachher[0], 0);
  assert.ok(nachher[1] > vorher[1] * 2);
  assert.equal(nachher[2], vorher[2]);
  assert.equal(nachher[3], 0);
  location.searchParams.delete('wiesenbild');
}

// Dieselben Grasringe folgen dem freigelegten Straßenrand über mehrere Meter.
if (ort === 'stauwehr') {
  location.searchParams.set('wiesenbild', '5');
  const feld = { ...wiese, biom: () => 'siedlung', nass: () => 0, wasserTiefe: (_x, z) => z > 7 ? .4 : 0 };
  const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.ts');
  const welt = { bbox: [-.001, -.001, .001, .001], wege: [{ art: 'residential', breite: 6,
    quelle: { osmId: 42, oberflaeche: 'asphalt' }, punkte: [[-.001, 0], [.001, 0]] }] };
  const test = zustand => {
    const strassenwuchs = baueStrassenwuchsfeld(welt, [], [], { osmWeg: 42, zustand });
    // Eine querende Fußwegspur bleibt auch auf dem brachliegenden Rand gesperrt.
    const gras = baueGrasteppich(feld, (_x, z) => z > 5 && z < 6, 1, 12, .2, 0, 1,
      undefined, undefined, false, false, strassenwuchs);
    const etat = gras.mesh.children.map(k => k.geometry.instanceCount);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    gras.mesh.children[0].material.onBeforeCompile(shader, {});
    gras.ziehNach(0, 0);
    const { width, data } = shader.uniforms.uFeld.value.image;
    const ursprung = shader.uniforms.uFeldUrsprung.value;
    const texel = (x, z) => {
      const i = (Math.floor(z - ursprung.y) * width + Math.floor(x - ursprung.x)) * 4;
      return data.slice(i + 1, i + 4);
    };
    gras.dispose();
    return { texel, etat, strassenwuchs };
  };
  const genutzt = test('genutzt'), aufgegeben = test('aufgegeben');
  assert.deepEqual(genutzt.etat, aufgegeben.etat);
  let imAufbruch = 0, aufIntakterDecke = 0;
  for (let z = -4; z <= 3; z++) {
    // Das innere Randtexel kann je nach ortsfester Bruchkante noch intakt sein.
    const offen = aufgegeben.strassenwuchs.probe(2.5, z + .5).gras > 0;
    assert.equal(aufgegeben.texel(2, z)[0] > 0, offen);
    if (offen) imAufbruch++;
    else aufIntakterDecke++;
    assert.equal(genutzt.texel(2, z)[0], 0);
    // Acht zusammenhängende Meter direkt am äußeren Asphaltabschluss.
    assert.equal(genutzt.texel(3, z)[0], 0);
    assert.ok(aufgegeben.texel(3, z)[0] > 0);
    assert.ok(aufgegeben.texel(4, z)[1] > genutzt.texel(4, z)[1]);
    assert.equal(aufgegeben.texel(0, z)[0], 0);
    assert.deepEqual(aufgegeben.texel(9, z), genutzt.texel(9, z));
  }
  assert.ok(imAufbruch > 0 && aufIntakterDecke > 0);
  assert.equal(aufgegeben.texel(3, 5)[0], 0);
  assert.equal(aufgegeben.texel(3, 8)[0], 0);
  location.searchParams.delete('wiesenbild');
}

// Eine Mischkachel darf keine ganze Instanzreihe ohne Dichteprüfung verlieren.
// In der Wehrprobe liegt der schmale Wuchsstreifen mitten im Uferbüschelfeld.
if (ort === 'stauwehr' || ort === 'milbinger' || ort === 'felsmulde') {
  const ufer = ort === 'stauwehr';
  const mx = ufer ? 1072.23 : -6.31, mz = ufer ? 879.35 : -11.71;
  const sicht = new Frustum(...[
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ].map(n => new Plane(new Vector3(...n), 10000)));
  const feld = {
    ...wiese,
    biom: (x, z) => Math.abs(x - mx - 1.21) < .64 || Math.abs(z - mz - 7.5) < .52 ? 'wiese' : 'wasser',
  };
  const auswahl = (an, texel, versatz) => {
    if (an === undefined) location.searchParams.delete('grasfensterweit');
    else location.searchParams.set('grasfensterweit', an ? '1' : '0');
    const teppich = baueGrasteppich(feld, () => false, 1, 8, .085, 0, texel);
    teppich.ziehNach(mx, mz);
    teppich.ziehNach(mx + versatz, mz);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    teppich.mesh.children[0].material.onBeforeCompile(shader, {});
    const zellen = new Set();
    for (const teil of teppich.mesh.children) {
      if (!teil.visible || !teil.intersectsFrustum(sicht)) continue;
      const {geometry} = teil;
      const fenster = geometry.getAttribute('aFenster'), direkt = geometry.getAttribute('aZelle');
      if (an) assert.ok(fenster, 'Die Mischkachel braucht ein Zellfenster');
      const spalten = fenster?.getZ(0);
      for (let i = 0; i < geometry.instanceCount; i++) {
        const x = direkt ? direkt.getX(i) : fenster.getX(0) + i % spalten;
        const z = direkt ? direkt.getY(i) : fenster.getY(0) + Math.floor(i / spalten);
        zellen.add(`${x}:${z}`);
      }
    }
    const bild = shader.uniforms.uFeld.value.image;
    const raster = shader.uniforms.uRaster.value.toArray();
    const ursprung = shader.uniforms.uFeldUrsprung.value.toArray();
    teppich.dispose();
    return { zellen, bild, raster, ursprung };
  };
  const bilinearBelegt = (x, z, texel, {bild, raster, ursprung}) => {
    const [rx, rz, schritt] = raster;
    const wx = (x + rx) * schritt, wz = (z + rz) * schritt;
    // Zufällige Halmlage innerhalb der ganzen Zelle, ggf. danach vom Horst angezogen.
    const rand = ufer ? .45 : 0;
    const index = (w, start) => Math.floor((w - start) / texel - .5);
    const clamp = i => Math.max(0, Math.min(bild.width - 1, i));
    const x0 = clamp(index(wx - rand, ursprung[0])), x1 = clamp(index(wx + schritt + rand, ursprung[0]) + 1);
    const z0 = clamp(index(wz - rand, ursprung[1])), z1 = clamp(index(wz + schritt + rand, ursprung[1]) + 1);
    for (let i = z0; i <= z1; i++) for (let j = x0; j <= x1; j++) {
      if (bild.data[(i * bild.width + j) * 4 + 1] > 0) return true;
    }
    return false;
  };
  let alt = 0, neu = 0;
  for (const [texel, versatz] of [[1, 0], [1, 4.5], [3, 0], [3, -4.5]]) {
    const basis = auswahl(false, texel, versatz), probe = auswahl(true, texel, versatz);
    const standard = auswahl(undefined, texel, versatz);
    assert.deepEqual(standard.zellen, probe.zellen, 'Spielvorgabe enthält die geprüften Halmzellen');
    assert.deepEqual(standard.bild.data, probe.bild.data);
    assert.deepEqual(probe.bild.data, basis.bild.data, 'Die Feldtextur ändert sich durch die Begrenzung nicht');
    assert.deepEqual(probe.raster, basis.raster, 'Halmwurzeln bleiben in derselben Weltzelle');
    for (const id of basis.zellen) {
      if (probe.zellen.has(id)) continue;
      const [x, z] = id.split(':').map(Number);
      const hell = (x + basis.raster[0]) * basis.raster[2] - mx - versatz;
      const tief = (z + basis.raster[1]) * basis.raster[2] - mz;
      const d = Math.hypot(Math.max(0, hell, -hell - basis.raster[2]), Math.max(0, tief, -tief - basis.raster[2]));
      if (d >= 7.8) continue; // Der Rundbereich von 8 m fällt schon im Shader auf null ab.
      assert.equal(bilinearBelegt(x, z, texel, basis), false, 'Ausgelassene Zelle liest einen positiven Dichtetexel');
    }
    alt += basis.zellen.size;
    neu += probe.zellen.size;
  }
  location.searchParams.delete('grasfensterweit');
  assert.ok(neu < alt, 'Der Wuchsstreifen muss leere Halmzellen einsparen');
  console.log('Grasfenster %s, vier Mischfelder: %d → %d Instanzen', ort, alt, neu);
}

// An der Hochrunst ist der Weg flach und als Wald kartiert. Der Moorgraben
// enthält trockenes Hochmoor und offenes Wasser innerhalb desselben Grasrings.
if (ort === 'stauwehr') {
  const { readFileSync } = await import('node:fs');
  const { entpackeWelt } = await import('../src/world/osm.ts');
  const { baueHoehenfeld } = await import('../src/world/lod.ts');
  const { wegTest } = await import('../src/world/props.ts');
  const { mitTorfhuettenGrundrissen } = await import('../src/world/torfhuette.ts');
  const { mitMoorhuettenboden } = await import('../src/world/grasteppich.ts');
  const welt = mitTorfhuettenGrundrissen(entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt));
  const feld = baueHoehenfeld(welt);
  const weg = mitMoorhuettenboden(wegTest(welt, feld, false, undefined, undefined, true), welt, feld);
  assert.ok(weg(89.06, -1082.75), 'Auf dem begehbaren Hochrunst-Dielenboden wächst kein Gras');
  location.searchParams.set('wiesenbild', '5');
  for (const [mx, mz, biom] of [[76, -1093, 'wald'], [75, -974, 'moor']]) {
    const probe = an => {
      location.searchParams.set('moorsaum', an ? '1' : '0');
      const ring = baueGrasteppich(feld, weg, 1, 30, .2, 0, 1, undefined, undefined, false, true);
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
      ring.mesh.children[0].material.onBeforeCompile(shader, {});
      ring.ziehNach(mx, mz);
      const { width, data } = shader.uniforms.uFeld.value.image;
      const ursprung = shader.uniforms.uFeldUrsprung.value;
      let deckung = 0, geschuetzt = 0;
      for (let z = mz - 16.5; z <= mz + 16.5; z++) for (let x = mx - 16.5; x <= mx + 16.5; x++) {
        const d = data[(Math.floor(z - ursprung.y) * width + Math.floor(x - ursprung.x)) * 4 + 1];
        if (weg(x, z) || feld.wasserTiefe(x, z) > .02) {
          assert.equal(d, 0, 'Wegkern und Wasser bleiben frei');
          geschuetzt++;
        } else if (feld.biom(x, z) === biom) deckung += d;
      }
      ring.dispose();
      assert.ok(geschuetzt > 10);
      return deckung;
    };
    assert.ok(probe(true) > 1.35 * probe(false), 'Mehr zusammenhängender Bewuchs bei Hochrunst auf ' + biom);
  }
  const { istLoserFeldweg } = await import('../src/world/feldwegrelief.ts');
  const feldwege = wegTest(welt, feld, false, undefined, undefined, true, undefined, w => istLoserFeldweg(w));
  const huettenschutz = mitMoorhuettenboden(feldwege, welt, feld);
  assert.deepEqual(huettenschutz.zumFeldrain(-509.26, -1413), feldwege.zumFeldrain(-509.26, -1413));
  assert.ok(huettenschutz.zumFeldrain(-509.26, -1413), 'Die Feldwegregel erreicht den Fahlmooser Grasteppich');
  const amHaus = Object.assign(() => false, { zumFeldrain: () => ({ rand: 0, radabstand: .1, kies: false }) });
  assert.equal(mitMoorhuettenboden(amHaus, welt, feld).zumFeldrain(89.06, -1082.75), undefined, 'Auch eine nahe Feldspur gibt keinen Halm im Dielenboden frei');
  location.searchParams.delete('moorsaum');
  location.searchParams.delete('wiesenbild');
}

// Dieselbe Regel folgt im Œntal dem Standort. Der flache Waldweg, die
// Offenwiese und das Weiherufer stammen aus den echten Kartendaten.
if (ort === 'stauwehr') {
  const { readFileSync } = await import('node:fs');
  const { entpackeWelt } = await import('../src/world/osm.ts');
  const { baueHoehenfeld } = await import('../src/world/lod.ts');
  const { wegTest } = await import('../src/world/props.ts');
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt), weg = wegTest(welt, feld, false, undefined, undefined, true);
  location.searchParams.set('wiesenbild', '5');
  const lage = (x, z, boden, spur, talflur, aufgabe = 1, moor = false) => {
    const pflege = { probe: () => undefined, aufgabeFuer: () => aufgabe };
    const ring = baueGrasteppich(boden, spur, 1, 24, .2, 0, 1, undefined, undefined, false, moor, pflege, talflur);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    ring.mesh.children[0].material.onBeforeCompile(shader, {});
    ring.ziehNach(x, z);
    const { width, data } = shader.uniforms.uFeld.value.image;
    const anfang = shader.uniforms.uFeldUrsprung.value;
    const proben = [];
    for (let zz = z - 15.5; zz <= z + 16.5; zz++) for (let xx = x - 15.5; xx <= x + 16.5; xx++) {
      const i = 4 * (Math.floor(zz - anfang.y) * width + Math.floor(xx - anfang.x));
      proben.push({ x: xx, z: zz, deckung: data[i + 1], hoehe: data[i + 2] });
    }
    ring.dispose();
    return proben;
  };
  const mittel = (werte, kanal) => {
    assert.ok(werte.length >= 16, 'Die Stichprobe muss eine Fläche erfassen');
    return werte.reduce((summe, probe) => summe + probe[kanal], 0) / werte.length;
  };
  const nah = p => !weg(p.x, p.z) && weg.zurWegkante(p.x, p.z) < 4;
  const alt = lage(-1578, 502, feld, weg, false), neu = lage(-1578, 502, feld, weg, true);
  assert.ok(mittel(neu.filter(nah), 'deckung') > 2 * mittel(alt.filter(nah), 'deckung'));
  const fern = p => weg.zurWegkante(p.x, p.z) > 10;
  assert.deepEqual(neu.filter(fern), alt.filter(fern), 'Geschlossener Wald hinter dem Saum');
  const kurz = lage(1103, -1127, feld, weg, true, 0), lang = lage(1103, -1127, feld, weg, true);
  const wiesenhalm = p => p.deckung > 0 && feld.biom(p.x, p.z) === 'wiese';
  assert.ok(mittel(kurz.filter(wiesenhalm), 'hoehe') < .65 * mittel(lang.filter(wiesenhalm), 'hoehe'));
  const torfland = entpackeWelt(JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt);
  const torffeld = baueHoehenfeld(torfland);
  for (const [boden, wege, x, z, moor] of [
    [feld, weg, 1103, -1127, false],
    [torffeld, wegTest(torfland, torffeld, false, undefined, undefined, true), 75, -974, true],
  ]) {
    const lageOhneHub = lage(x, z, { ...boden, bestandshoehe: undefined }, wege, !moor, 1, moor);
    const lageMitHub = lage(x, z, boden, wege, !moor, 1, moor);
    for (const hoch of [false, true]) {
      const standort = p => p.deckung > 0 && boden.biom(p.x,p.z) === (moor ? 'moor' : 'wiese')
        && (hoch ? 1 : -1) * (boden.hoehe(p.x,p.z) - boden.bestandshoehe(p.x,p.z)) > .10;
      const vorher = lageOhneHub.filter(standort), nachher = lageMitHub.filter(standort);
      const h0 = mittel(vorher,'hoehe'), h1 = mittel(nachher,'hoehe');
      const d0 = mittel(vorher,'deckung'), d1 = mittel(nachher,'deckung');
      console.log('%s %s (%d Zellen): Höhe %s → %s m, Deckung %s → %s',
        moor ? 'Fahlmoos' : 'Œntal', hoch ? 'Rücken' : 'Senke', nachher.length,
        h0.toFixed(3), h1.toFixed(3), d0.toFixed(3), d1.toFixed(3));
      const richtung = hoch === moor ? 1 : -1;
      assert.ok(richtung * (h1-h0) > .035 && richtung * (d1-d0) > .02,
        'Sichtbare Änderung von Halmhöhe und Deckung durch die örtliche Wasserverteilung');
    }
  }
  for (const [x, z] of [[140, -1550], [732, -1494]]) {
    const frei = lage(x, z, feld, weg, true).filter(p => feld.wasserTiefe(p.x, p.z) > .02 || weg(p.x, p.z));
    assert.ok(frei.length > 100 && frei.every(p => p.deckung === 0), 'Weiher und Feldweg bleiben frei');
  }
  // Am kartierten, 3,50 m breiten Erdweg in der Talwiese standen vorher
  // die ersten Büschel erst außerhalb des 2,35-m-Sperradius für Bäume.
  const spur = wegTest(welt, feld, false, undefined, undefined, true, undefined,
    w => w.quelle?.osmId === 132848372);
  const feldalt = lage(732, -1494, feld, weg, true), feldrain = lage(732, -1494, feld, spur, true);
  const imRain = p => { const r = spur.zumFeldrain(p.x, p.z)?.rand; return r > .55 && r < 1.15; };
  assert.equal(mittel(feldalt.filter(imRain), 'deckung'), 0);
  assert.ok(mittel(feldrain.filter(imRain), 'deckung') > .34);
  // Bei Aufgabe besiedeln Horste auch den alten Fahrbereich. Zwischen offenen
  // Stellen reicht eine lebende Grasnarbe mit Halmen in beide Radläufe hinein.
  const paare = feldrain.map(p => ({ ...p, rain: spur.zumFeldrain(p.x, p.z) }));
  const rinnen = paare.filter(p => p.rain?.radabstand < .24);
  const ruecken = paare.filter(p => p.rain?.rand < -.75);
  assert.ok(rinnen.length >= 16 && ruecken.length >= 16);
  assert.ok(mittel(ruecken, 'deckung') > mittel(rinnen, 'deckung'));
  assert.ok(rinnen.some(p => p.deckung > .40 && p.hoehe > .27), 'Hohe Wuchsinsel in der Radspur');
  assert.ok(rinnen.some(p => p.deckung < .16 && p.hoehe < .20), 'Verdichtete Erde zwischen den Wuchsinseln');
  // Das nachgezogene Halmraster und die Auskunft für den Belag sind ortsfest.
  const versetzt = lage(735, -1491, feld, spur, true);
  const gemeinsame = versetzt.filter(p => p.x <= 748.5 && p.z <= -1477.5);
  for (const p of gemeinsame) assert.deepEqual(p, feldrain.find(alt => alt.x === p.x && alt.z === p.z));
  const unterPflege = lage(732, -1494, feld, spur, true, 0);
  assert.deepEqual(unterPflege, lage(732, -1494, feld, weg, true, 0));
  const gekreuzt = { ...welt, wege: [{ ...welt.wege.find(w => w.quelle?.osmId === 132848372),
    art: 'bridleway', quelle: undefined }, ...welt.wege] };
  const reitweg = wegTest(gekreuzt, feld, false, undefined, undefined, true, undefined,
    w => w.quelle?.osmId === 132848372);
  assert.ok(feldrain.filter(imRain).every(p => reitweg.zumFeldrain(p.x, p.z) === undefined));
  // Halmkarten können bis zu 60 cm seitlich über die Rinne reichen. Prüfe
  // ihre gezeichneten Fußpunkte auf beiden Dreieckshälften bei 14-cm-Abstand.
  const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.ts');
  const { hoeheAufFlaeche, FELDWEG_TEILE, LOD_STUFEN } = await import('../src/world/lod.ts');
  const tieferWeg = { ...feld, feldwegrelief: baueFeldwegrelief(welt, feld) };
  // Der einzelne Kiesel neben der lückigen Fahrspur blieb früher auf der DEM-Höhe stehen.
  const { baueKleinzeugGeometrie, streueKleinzeug, KLEIN_MAX } = await import('../src/world/streuung.ts');
  const kleingeo = baueKleinzeugGeometrie();
  const steine = new InstancedMesh(kleingeo, undefined, KLEIN_MAX);
  const anzahl = streueKleinzeug(tieferWeg, 730.51, -1490.59, steine);
  const steinmatrix = new Matrix4(), ecke = new Vector3(), abstaende = [];
  for (let i=0; i<anzahl; i++) {
    steine.getMatrixAt(i,steinmatrix);
    ecke.setFromMatrixPosition(steinmatrix);
    if (Math.hypot(ecke.x-733.108,ecke.z+1499.463) > .02) continue;
    for (let j=0; j<kleingeo.attributes.position.count; j++) {
      ecke.fromBufferAttribute(kleingeo.attributes.position,j).applyMatrix4(steinmatrix);
      abstaende.push(ecke.y-hoeheAufFlaeche(tieferWeg,ecke.x,ecke.z));
    }
  }
  assert.ok(abstaende.length > 0, 'Der Kiesel am lückigen linken Radlauf liegt weiterhin an seinem Weltort');
  assert.ok(Math.min(...abstaende) < -.025 && Math.max(...abstaende) > .025 && Math.max(...abstaende) < .115,
    'Die sichtbare Kieselkuppe sitzt im schrägen Erdreich');
  steine.dispose(); steine.material.dispose(); kleingeo.dispose();
  const halmring = baueGrasteppich(tieferWeg, spur, 1, 24, .2, 0, 1, undefined, undefined, false, false, undefined, true);
  const halmshader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  halmring.mesh.children[0].material.onBeforeCompile(halmshader, {});
  const fein = LOD_STUFEN[0].schritt / FELDWEG_TEILE;
  let groberFehler = 0, schlimmsterAbstand = 0, proben = 0, offeneWiese = 0, vorherAufWiese = 0;
  // Die Talwiese prüft auch den unbefahrenen Boden. Nach dem Ortswechsel
  // müssen die wiederverwendeten Texturplätze die alte Wegsohle erneut treffen.
  for (const [mx, mz] of [[732,-1494],[-406,280],[753,-1484],[732,-1494]]) {
    halmring.ziehNach(mx,mz);
    const u = halmshader.uniforms;
    const karte = u.uHalmsohle.value.image, ursprung = u.uSohlenUrsprung.value;
    const grobraster = u.uFeldUrsprung.value;
    const hoehen = new Map();
    const meterprobe = (i,j) => {
      const key=i+128*j;
      if (!hoehen.has(key)) hoehen.set(key, hoeheAufFlaeche(tieferWeg, grobraster.x+i+.5, grobraster.y+j+.5));
      return hoehen.get(key);
    };
    for (let z = mz - 13.93; z < mz + 14; z += .14) for (let x = mx - 13.93; x < mx + 14; x += .14) {
      const imFeldrain = !!spur.zumFeldrain(x,z);
      if (!imFeldrain && mx !== 753) continue;
      if (!imFeldrain) offeneWiese++;
      const uv = [(x-ursprung.x)/fein,(z-ursprung.y)/fein], [ix,iz]=uv.map(Math.floor);
      const fx=uv[0]-ix, fz=uv[1]-iz, mod=i=>(i%karte.width+karte.width)%karte.width;
      const i = 4*(mod(iz)*karte.width + mod(ix)), h=karte.data;
      assert.ok(h[i+3] > 1, 'Halmfuß auf Feldweg und offener Talwiese hat eine gültige Höhenzelle');
      const y = h[i] + fx*h[i+1] + fz*h[i+2] + (h[i+3]-128)*Math.max(0,fx+fz-1);
      const gx=x-grobraster.x-.5, gz=z-grobraster.y-.5, dx=gx-Math.floor(gx), dz=gz-Math.floor(gz);
      const i0=Math.floor(gx), j0=Math.floor(gz);
      const vor=(meterprobe(i0,j0)*(1-dx)+meterprobe(i0+1,j0)*dx)*(1-dz)
        +(meterprobe(i0,j0+1)*(1-dx)+meterprobe(i0+1,j0+1)*dx)*dz;
      const soll=hoeheAufFlaeche(tieferWeg,x,z);
      if (!imFeldrain) vorherAufWiese = Math.max(vorherAufWiese, Math.abs(vor-soll));
      groberFehler=Math.max(groberFehler,Math.abs(vor-soll));
      schlimmsterAbstand=Math.max(schlimmsterAbstand,Math.abs(y-soll));
      proben++;
    }
  }
  assert.ok(proben > 5000 && offeneWiese > 5000 && vorherAufWiese > .015 && groberFehler > .05 && schlimmsterAbstand < .001);
  console.log(`Feldweg und Wiese, ${proben} Halmfußproben (davon ${offeneWiese} abseits der Spur, grober Fehler dort ${(vorherAufWiese*100).toFixed(1)} cm): größter Abstand vor/nach Dreieckskontakt ${(groberFehler*100).toFixed(1)} / ${(schlimmsterAbstand*100).toFixed(3)} cm.`);
  halmring.dispose();
  // Unter gleicher Lage isolieren Nord-/Südexposition und Nässe den Einfluss
  // des Standorts von den am Weltort festliegenden Horsten.
  const hang = (gz, nass, biom = 'wiese') => ({ ...wiese, hoehe: (_x, z) => gz * z, nass: () => nass, biom: () => biom });
  const ungenutzt = () => false;
  const trocken = lage(0, 0, hang(-.4, 0), ungenutzt, true);
  const schattig = lage(0, 0, hang(.4, 0), ungenutzt, true);
  const ufer = lage(0, 0, hang(-.4, .8), ungenutzt, true);
  assert.ok(mittel(trocken, 'deckung') < .95 * mittel(schattig, 'deckung'));
  assert.ok(mittel(ufer, 'hoehe') > mittel(trocken, 'hoehe') + .15);
  const fels = hang(.4, 0, 'fels');
  assert.deepEqual(lage(0, 0, fels, ungenutzt, true), lage(0, 0, fels, ungenutzt, false));
  location.searchParams.delete('wiesenbild');
}
