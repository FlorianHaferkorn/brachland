/** D1646–D1655. Projektions- und Auflageprüfung ohne Browser oder Grafikkontext. */
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { NodeIO } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/functions';
import { baueStubenbild, festeStellplaetze, stelleStubenkamera, stellplaetze } from '../src/world/stubenbild.js';
import { baueStube, feilenteile } from '../src/world/stube.js';
import { feldbett } from '../src/world/hausrat.js';
import { MONDSPALT } from '../src/world/stadellager.js';
import { Stubenbau } from '../src/world/stubenbau.js';
import { ladeTalaufnahme, stubenlicht, talbild } from '../src/world/stubental.js';
import { weltablauf } from '../src/scenes/spielbild.js';
import { FELDBETT, hatStubenbild, STUBENMODELLE } from '../src/ui/oberflaeche.js';
import PLAN from '../content/lebendig.json';

const orte = ['dorf-wirt', 'dorf-schmied', 'torfstadel'];
test('Vorgabe aus, nur das Raumfenster unterbricht einen laufenden Aufbau', () => {
  for (const id of orte) assert.equal(hatStubenbild(id), false);
  assert.equal(STUBENMODELLE, false);
  assert.equal(weltablauf(true, true, true), 'never');
  assert.equal(weltablauf(true, false, true), 'never');
  assert.equal(weltablauf(true, true, false), 'always');
  assert.equal(weltablauf(false, true, false), 'always');
});

test('Neun Modelle mit eigenem WebP und Auflage bei y = 0, Paket unter 8 MB', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const ordner = 'public/stuben/';
  assert.ok(readdirSync(ordner).reduce((n, name) => n + statSync(ordner + name).size, 0) <= 8_000_000);
  // Auch das weiterhin ausgelieferte Kistenmodell prüfen. Im Rastbild
  // übernimmt jetzt die eigene Brettkiste seine Auflage auf 40 cm Höhe.
  const plaetze = new Map(orte.flatMap(stellplaetze).map(([name, , y]) => [name, y]));
  assert.ok(!plaetze.has('kiste'));
  assert.equal(plaetze.size, 8);
  const modelle = readdirSync(ordner).filter(name => name.endsWith('.glb')).map(name => name.slice(0, -4));
  assert.deepEqual(modelle.sort(), [...plaetze.keys(), 'kiste'].sort());
  for (const name of modelle) {
    const d = await io.read(ordner + name + '.glb');
    const { min, max } = getBounds(d.getRoot().listScenes()[0]);
    assert.ok(Math.abs(min[1]) < 1e-6 && max[1] > 0, name);
    const karten = d.getRoot().listTextures();
    assert.ok(karten.length && karten.every(t => t.getMimeType() === 'image/webp' && t.getImage()?.length));
    if (name === 'kiste') {
      // Ebene der Deckelbretter laut GLB, die Beschläge liegen etwas höher.
      assert.ok(max[1] >= .33694);
    } else assert.equal(plaetze.get(name), ['hammer', 'schluessel', 'saege', 'werkzeugkasten'].includes(name) ? .98 : 0);
  }
});

test('Tageslicht hängt von Bewölkung, Heilung und Uhr ab', () => {
  const bedeckt = stubenlicht(.39, 0, false);
  const klar = stubenlicht(.39, 0, true);
  assert.ok(bedeckt.wolken > klar.wolken && bedeckt.licht < klar.licht);
  assert.ok(stubenlicht(0, 0, false).licht < bedeckt.licht);
});

test('D1711 · Kein zweites Werkzeug auf der Werkbank der Schmiedin', () => {
  const id = 'dorf-schmied';
  assert.deepEqual(festeStellplaetze(id, true).map(([name]) => name), ['schluessel', 'werkzeugkasten', 'eimer']);
  assert.deepEqual(festeStellplaetze(id, false), stellplaetze(id));
  const b = baueStubenbild(id, .39, 0, false, true);
  for (const f of feilenteile) assert.equal(b.gruppe.getObjectByName(f.name), undefined);
  assert.ok(b.gruppe.getObjectByName('Werkbank'));
  b.loese();
  // Im alten Raum entfallen nur die beiden Quader von Heft und Blatt.
  const mit = baueStube('werkstatt', id, undefined, true);
  const ohne = baueStube('werkstatt', id, undefined, true, false);
  assert.deepEqual(mit.figur, ohne.figur);
  assert.equal(mit.geometrie.attributes.position.count - ohne.geometrie.attributes.position.count, 36 * feilenteile.length);
  mit.geometrie.dispose();
  ohne.geometrie.dispose();
});

test('D1737 · Graues Tuch bleibt mit den Aufnahmen am Tag grau, ohne Schalter unverändert', () => {
  const verhaeltnis = (c: THREE.Color) => c.r / c.b;
  const lichter = (lebendig: boolean) => {
    const { gruppe } = baueStubenbild('dorf-wirt', .39, 0, false, lebendig);
    return [gruppe.children.find(o => o instanceof THREE.SpotLight && o.castShadow), gruppe.children.find(o => o instanceof THREE.HemisphereLight)] as [THREE.SpotLight, THREE.HemisphereLight];
  };
  const [fenster, streu] = lichter(true), [altesFenster, alteStreu] = lichter(false);
  assert.ok(verhaeltnis(fenster.color) > .75, 'Fenster ' + verhaeltnis(fenster.color));
  // Einmal am Kalkputz zurückgeworfen ist das Licht wärmer als am Fenster, nicht blauer.
  assert.ok(verhaeltnis(streu.color) > verhaeltnis(fenster.color));
  assert.ok(verhaeltnis(altesFenster.color) < verhaeltnis(fenster.color) - .08);
  assert.equal(alteStreu.color.getHex(), 0xe4eeff);
});

test('D1711 · Vorderes Fenster erreicht Wange und Arbeitshände, Rückwurf folgt dem Tageslicht', () => {
  for (const id of ['dorf-wirt', 'dorf-schmied']) for (const zeit of [.39, 0]) {
    const b = baueStubenbild(id, zeit, 0, false, true);
    b.gruppe.updateMatrixWorld(true);
    const fenster = b.gruppe.children.find(o => o instanceof THREE.SpotLight && o.castShadow);
    const streu = b.gruppe.children.find(o => o instanceof THREE.HemisphereLight);
    assert.ok(fenster instanceof THREE.SpotLight && streu);
    assert.equal(fenster.decay, 2);
    assert.equal(fenster.distance, 0);
    assert.ok(fenster.position.z > 1.09 && fenster.position.z < 1.98);
    const achse = fenster.target.position.clone().sub(fenster.position);
    const cd = PLAN.licht.fensterCd * stubenlicht(zeit, 0, false).licht;
    assert.equal(fenster.intensity, cd);
    assert.ok(Math.abs(streu.intensity - PLAN.licht.rueckwurf * cd / achse.lengthSq()) < 1e-8);
    // Setzungen in m für Wange und beide Hände über dem jeweiligen Tisch.
    for (const p of [[0, 1.62, .09], [-.16, 1.12, .32], [.16, 1.12, .32]]) {
      const punkt = new THREE.Vector3().fromArray(p);
      const weg = punkt.clone().sub(fenster.position);
      // Im inneren Kegel gilt die volle Lichtstärke. Den Weg vom Ziel
      // durch die Ersatzquelle bis zum tatsächlichen Glas weiterverfolgen.
      assert.ok(weg.angleTo(achse) < fenster.angle * (1 - fenster.penumbra));
      const strahl = new THREE.Raycaster(punkt, weg.negate().normalize());
      const treffer = strahl.intersectObject(b.gruppe).find(t =>
        t.object.castShadow || (t.object instanceof THREE.Mesh && t.object.material === b.glas));
      assert.ok(treffer?.object instanceof THREE.Mesh && treffer.object.material === b.glas);
      assert.ok(treffer.point.z > 1.09);
    }
    b.loese();
  }
});

for (const [i, id] of orte.entries()) {
  test(id + ' · Bildausschnitt, Lichtweg, tragende Flächen und Freigabe', () => {
    const b = baueStubenbild(id, .39, 0, false);
    const cam = new THREE.PerspectiveCamera();
    const teil = (name: string) => {
      const o = b.gruppe.getObjectByName(name);
      assert.ok(o, name);
      return new THREE.Box3().setFromObject(o);
    };
    const glas = i === 2 ? MONDSPALT : teil('Fensterglas').getCenter(new THREE.Vector3());
    for (const [w, h] of [[1280, 720], [1536, 864], [1920, 1080]]) {
      stelleStubenkamera(cam, id, w / h);
      const pruefe = (p: THREE.Vector3) => {
        const { x, y } = p.clone().project(cam);
        assert.ok(x > -1 && x < .20 && Math.abs(y) < 1, p.toArray().join(','));
      };
      pruefe(glas);
      if (i < 2) {
        // Scheitel aus m-wirt-fein bzw. w-schmiedin-fein, dazu Hüfte als Setzung.
        for (const y of [.94, i === 0 ? 1.802 : 1.751]) {
          const p = new THREE.Vector3(0, y, 0);
          pruefe(p);
          assert.ok(Math.abs((p.project(cam).x + 1) / 2 - .31) < 1e-6);
        }
        for (const name of i ? ['Amboss', 'Feuerplatte', 'Schraubstock'] : ['Kanne', 'Zapfsäule']) {
          pruefe(teil(name).getCenter(new THREE.Vector3()));
        }
      } else {
        for (const name of ['Laterne', 'Rucksack', 'Bett']) pruefe(teil(name).getCenter(new THREE.Vector3()));
      }
    }
    const lampen = b.gruppe.children.filter(o => o instanceof THREE.PointLight || o instanceof THREE.SpotLight);
    assert.ok(lampen.every(l => l.decay === 2));
    const streu = b.gruppe.children.find(o => o instanceof THREE.HemisphereLight);
    assert.ok(streu);
    const tag = stubenlicht(.39, 0, false).licht;
    if (i < 2) {
      // Nur die beiden Fenster. Insbesondere keine Glut an der kalten Esse.
      assert.equal(lampen.length, 2);
      assert.ok(lampen.every(l => l instanceof THREE.SpotLight && l.color.b > l.color.r));
      assert.equal(lampen[1].intensity / 2 ** lampen[1].decay, 16 * tag / 4);
      assert.equal(streu.intensity, (1.24 + tag) / 2);
      assert.equal(lampen[0].intensity / 2 ** lampen[0].decay, 26 * tag / 4);
    }
    if (i === 2) {
      assert.equal(streu.intensity, 14);
      const mond = b.gruppe.children.find(o => o instanceof THREE.DirectionalLight);
      assert.ok(mond?.castShadow && mond.intensity === 3);
      const richtung = MONDSPALT.clone().sub(cam.position).normalize();
      assert.ok(richtung.distanceTo(mond.position.clone().normalize()) < 1e-6);
      b.gruppe.updateMatrixWorld(true);
      // Beide Ränder der 0,52° breiten Scheibe passen durch den Brettspalt.
      for (const winkel of [-.26, 0, .26]) {
        const weg = richtung.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(winkel));
        assert.equal(new THREE.Raycaster(cam.position, weg, 0, 12).intersectObject(b.gruppe).length, 0);
      }
      const deckel = b.gruppe.children.filter(o => o.name === 'Deckel');
      assert.equal(deckel.length, 3);
      assert.ok(deckel.every(o => Math.abs(new THREE.Box3().setFromObject(o).max.y - .4) < 1e-6));
      const mitte = new THREE.Box3().setFromObject(deckel[1]);
      for (const name of ['Laterne', 'Becher']) {
        const stand = teil(name);
        assert.ok(Math.abs(stand.min.y - mitte.max.y) < 1e-6);
        assert.ok(stand.min.x >= mitte.min.x && stand.max.x <= mitte.max.x);
        assert.ok(stand.min.z >= mitte.min.z && stand.max.z <= mitte.max.z);
      }
      const boden = teil('Stroh');
      assert.ok(Math.abs(boden.min.y) < 1e-6 && boden.max.y <= .005);
      assert.ok(teil('Fransen').min.y > 0);
      const torf = b.gruppe.getObjectByName('Torf');
      assert.ok(torf instanceof THREE.InstancedMesh && torf.count >= 1000);
      const lage = new THREE.Matrix4();
      const schichten = new Map<string, number>();
      for (let j = 0; j < torf.count; j++) {
        torf.getMatrixAt(j, lage);
        const [x, y, z] = new THREE.Vector3().setFromMatrixPosition(lage).toArray();
        const k = Math.round(y / .108 - .5);
        assert.ok(Math.abs((k + .5) * .108 - y) < 1e-6);
        // Jede 30-cm-Zelle trägt zwei gekreuzte Soden je Lage.
        const feld = Math.floor((x + 1.85) / .30) + '/' + Math.floor((z + 1.92) / .30);
        if (k) assert.equal(schichten.get(feld + '/' + (k - 1)), 2);
        const schicht = feld + '/' + k;
        schichten.set(schicht, (schichten.get(schicht) ?? 0) + 1);
      }
      const lampe = lampen.find(l => l instanceof THREE.PointLight);
      assert.ok(lampe);
      // E = I / r² bei senkrechtem Einfall. Bei 2 m Abstand liefert der 10-cd-Brenner 2,5 lx.
      assert.equal(lampe.intensity / 2 ** lampe.decay, 2.5);
      assert.equal(lampe.distance, 0);
      assert.ok(Math.abs(teil('Laterne').min.y - .4) < 1e-6);
      for (const name of ['Torf', 'Rucksack']) assert.ok(Math.abs(teil(name).min.y) < 1e-6);
    } else {
      const quelle = lampen.find(l => l instanceof THREE.SpotLight);
      assert.ok(quelle && quelle.position.x < -1 && quelle.position.z > 0);
      const hinten = lampen[1];
      assert.ok(hinten instanceof THREE.SpotLight && hinten.position.z < 0);
      b.gruppe.updateMatrixWorld(true);
      // Setzungen in m für Wange, Unterarm und Schulter. Den Kegel und
      // den freien Weg im Raum prüfen, ohne die Helligkeit des Bilds vorwegzunehmen.
      function frei(licht: THREE.SpotLight, p: THREE.Vector3) {
        const weg = licht.position.clone().sub(p);
        const achse = licht.position.clone().sub(licht.target.position);
        assert.ok(weg.angleTo(achse) < licht.angle);
        const strahl = new THREE.Raycaster(p, weg.clone().normalize(), 0, weg.length());
        assert.equal(strahl.intersectObject(b.gruppe).filter(t => t.object.castShadow).length, 0);
      }
      frei(quelle, new THREE.Vector3(0, 1.62, .09));
      frei(quelle, new THREE.Vector3(-.14, 1.28, .23));
      frei(hinten, new THREE.Vector3(-.19, 1.45, 0));
      const regal = new THREE.Vector3(.45, 1.5, -1.69);
      assert.ok(regal.sub(quelle.position).angleTo(quelle.target.position.clone().sub(quelle.position)) > quelle.angle);
      assert.ok(Math.abs(teil(i ? 'Werkbank' : 'Tresen').max.y - (i ? .98 : 1.07)) < 1e-6);
    }
    b.buendeln();
    let geometrien = 0, geloest = 0;
    b.gruppe.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return;
      geometrien++;
      m.geometry.addEventListener('dispose', () => geloest++);
      for (const a of Object.values(m.geometry.attributes) as THREE.BufferAttribute[]) {
        assert.ok(a.array.every(Number.isFinite));
      }
    });
    assert.ok(geometrien > 0 && geometrien < 30);
    b.loese();
    assert.equal(geloest, geometrien);
    assert.equal(b.gruppe.children.length, 0);
  });
}

test('D1747 · Feldbett: Mit dem Schalter liegt die Decke überall über der Unterlage', () => {
  /** Tiefste Stelle der liegenden Decke über der Oberseite der Unterlage, in m. */
  const luft = (tief: boolean) => {
    const b = new Stubenbau(1);
    feldbett(b, tief);
    const decke = b.gruppe.getObjectByName('Decke') as THREE.Mesh, unterlage = b.gruppe.getObjectByName('Unterlage')!;
    b.gruppe.updateMatrixWorld(true);
    const p = decke.geometry.attributes.position, strahl = new THREE.Raycaster(), ab = new THREE.Vector3(0, -1, 0);
    let wenig = Infinity;
    for (let i = 0; i < p.count; i += 7) {
      if (Math.abs(p.getZ(i)) > .3) continue;
      strahl.set(new THREE.Vector3(p.getX(i), 1, p.getZ(i)), ab);
      const treffer = strahl.intersectObject(unterlage)[0];
      if (treffer) wenig = Math.min(wenig, p.getY(i) - treffer.point.y);
    }
    b.loese();
    return wenig;
  };
  assert.equal(FELDBETT, false);
  assert.ok(luft(false) < 0, 'ohne Schalter unverändert');
  const mit = luft(true);
  assert.ok(mit > 0 && mit < .03, String(mit));
});

test('Ohne Talaufnahme bleibt die vorhandene Textur unverändert', async t => {
  const hole = globalThis.fetch;
  t.after(() => { globalThis.fetch = hole; });
  globalThis.fetch = async () => new Response(null, { status: 404 });
  const ersatz = new THREE.CanvasTexture();
  const stand = ersatz.version;
  await ladeTalaufnahme(ersatz, 0, new AbortController().signal);
  assert.equal(ersatz.version, stand);
  ersatz.dispose();
});

test('Die aufgeschobene Ersatzkulisse malt erst, wenn die Aufnahme ausbleibt, dann in Schritten', async t => {
  const hole = globalThis.fetch, dok = Object.getOwnPropertyDescriptor(globalThis, 'document'), bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  t.after(() => { globalThis.fetch = hole; for (const [name, alt] of [['document', dok], ['createImageBitmap', bitmap]] as const) if (alt) Object.defineProperty(globalThis, name, alt); else Reflect.deleteProperty(globalThis, name); });
  let striche = 0; const verlauf = { addColorStop() {} };
  const ctx = new Proxy({ createLinearGradient: () => verlauf, createRadialGradient: () => verlauf } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (() => { striche++; }), set: () => true });
  Object.defineProperty(globalThis, 'document', { value: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }, configurable: true });
  const licht = stubenlicht(.5, 0, false), frei = () => new AbortController().signal, zaehle = (tu: () => void) => { const v = striche; tu(); return striche - v; };
  let ganz!: THREE.CanvasTexture, spaet!: THREE.CanvasTexture; const alles = zaehle(() => { ganz = talbild(licht, false); }), jetzt = zaehle(() => { spaet = talbild(licht, false, undefined, true); });
  assert.ok(alles > 5000 && jetzt < 5, `${alles} Striche am Stück, ${jetzt} im Aufschub`);
  globalThis.fetch = async () => new Response(null, { status: 404 });
  let v = striche; const stand = spaet.version; await ladeTalaufnahme(spaet, 0, frei()); assert.equal(striche - v + jetzt, alles, 'dieselbe Kulisse, nur später'); assert.ok(spaet.version > stand);
  v = striche; await ladeTalaufnahme(spaet, 0, frei()); assert.equal(striche, v, 'nur einmal');
  // Mit Aufnahme bleibt die Malerei aus, abgebrochen auch.
  const zu = new AbortController(); const drittes = talbild(licht, false, undefined, true); zu.abort(); v = striche; await ladeTalaufnahme(drittes, 0, zu.signal); assert.ok(striche - v < alles / 4, 'nach dem Schließen malt nichts weiter');
  globalThis.fetch = async () => new Response(new Blob([new Uint8Array(4)])); Object.defineProperty(globalThis, 'createImageBitmap', { value: async () => ({ width: 8, height: 4, close() {} }), configurable: true });
  const viertes = talbild(licht, false, undefined, true); v = striche; await ladeTalaufnahme(viertes, 0, frei()); assert.equal(striche - v, 1, 'nur die Aufnahme');
  for (const k of [ganz, spaet, drittes, viertes]) k.dispose();
});

test('Nur örtliche Modelle laden, Abbruch beim Schließen und Freigabe der entpackten Bilder', async t => {
  // Der echte GLTFLoader liest die lokalen GLBs. Nur Zeichenfläche und Bilddekoder
  // sind Attrappen. Auch ein später fertiges Bild muss genau einmal geschlossen werden.
  class Probebild {
    width = 8;
    height = 8;
    geschlossen = 0;
    close() { this.geschlossen++; }
  }
  const bilder: Probebild[] = [];
  const pfade: string[] = [];
  let aufnahmen = 0;
  const kontext = new Proxy({}, { get: (_, name) => name === 'drawImage'
    ? (bild: unknown) => { if (bild instanceof Probebild) aufnahmen++; }
    : () => ({ addColorStop() {} }) });
  function ersetze(name: string, value: unknown) {
    const vorher = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (vorher) Object.defineProperty(globalThis, name, vorher);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  ersetze('self', globalThis);
  ersetze('ImageBitmap', Probebild);
  ersetze('createImageBitmap', async (quelle: Blob) => {
    const bild = new Probebild();
    if (quelle.type === 'image/webp' && quelle.size === 1) bild.width = 16;
    bilder.push(bild);
    return bild;
  });
  ersetze('document', { createElement: () => ({ getContext: () => kontext }) });
  const { readFileSync } = await import('node:fs');
  const hole = fetch;
  ersetze('fetch', async (url: string | Request) => {
    const pfad = typeof url === 'string' ? url : url.url;
    if (pfad.startsWith('blob:')) return hole(url);
    assert.match(pfad, /^\/(stuben|material)\//);
    pfade.push(pfad);
    if (pfad === '/material/dorf-menueausblick.webp') return new Response('x', { headers: { 'Content-Type': 'image/webp' } });
    return new Response(new Uint8Array(readFileSync('public' + pfad)));
  });
  const { ladeModell, richteEin } = await import('../src/world/stubenbild.js');
  for (const id of orte) {
    for (const sofort of [false, true]) {
      const bau = baueStubenbild(id, .39, 0, false);
      const laden = new AbortController();
      let neu = 0;
      aufnahmen = 0;
      const bereit = richteEin(bau, id, .39, 0, false, laden.signal, () => neu++);
      if (sofort) { laden.abort(); bau.loese(); }
      await bereit;
      const soll = stellplaetze(id).map(([name]) => '/stuben/' + name + '.glb').sort();
      assert.equal(pfade.includes('/material/dorf-menueausblick.webp'), id !== 'torfstadel');
      assert.equal(aufnahmen, !sofort && id !== 'torfstadel' ? 1 : 0);
      assert.deepEqual(pfade.splice(0).filter(p => p.endsWith('.glb')).sort(), soll);
      if (sofort) assert.equal(neu, 0);
      else {
        assert.equal(bau.gruppe.children.filter(o => o instanceof THREE.Group).length, soll.length);
        assert.equal(bau.holz.defines?.USE_PACKED_NORMALMAP, 1);
        assert.ok(bau.holz.map && bau.holz.normalMap);
        laden.abort();
        bau.loese();
      }
      assert.equal(bau.gruppe.children.length, 0);
      assert.ok(bilder.length && bilder.every(b => b.geschlossen === 1));
    }
  }
  // D1746: So liegt jedes Modell im fertigen Bau. `packe` ist der Schritt aus `vite.config.ts`.
  const { packe } = await import('../tools/modellpacken.js');
  ersetze('fetch', async (url: string | Request) => typeof url !== 'string' || url.startsWith('blob:') ? hole(url)
    : new Response(Uint8Array.from(await packe(readFileSync('public' + url)))));
  for (const name of new Set(orte.flatMap(stellplaetze).map(([n]) => n))) {
    const bau = new Stubenbau(1), signal = new AbortController().signal;
    await assert.rejects(ladeModell(bau, [name, 0, 0, 0], signal, false), /setMeshoptDecoder/, name + ' kommt gepackt an');
    assert.equal(bau.gruppe.children.length, 0);
    await ladeModell(bau, [name, 0, 0, 0], signal, true);
    let ecken = 0;
    bau.gruppe.traverse(o => { if (o instanceof THREE.Mesh) ecken += o.geometry.attributes.position.count; });
    assert.ok(ecken > 0, name);
    bau.loese();
  }
});

test('Hinter Bildräumen und eingerichteten Räumen steht die Welt, im alten Raum baut sie weiter', async () => {
  // Die Schalter werden beim Laden gelesen, darum je Adresse eine frische Fassung des Moduls.
  const mit = async (suche: string) => {
    Object.defineProperty(globalThis, 'location', { value: { search: suche }, configurable: true });
    try { return (await import('../src/ui/oberflaeche.js' + suche) as typeof import('../src/ui/oberflaeche.js')).verdecktWelt; } finally { Reflect.deleteProperty(globalThis, 'location'); }
  };
  const saal = 'terrasse-saal', remise = 'remise-am-steig';
  const an = await mit('?einrichtung=remise-am-steig'), aus = await mit('?einrichtung=0'), weiter = await mit('?einrichtung=1&weltruht=0'), alt = await mit('?einrichtung=1&oberflaeche=0');
  assert.deepEqual([an('dorf-wirt'), an(remise), an(saal), an(undefined)], [true, true, true, false]);
  assert.deepEqual([aus('dorf-wirt'), aus(remise)], [true, false]);
  assert.deepEqual([weiter('dorf-wirt'), weiter(remise)], [true, false]);
  assert.deepEqual([alt('dorf-wirt'), alt(remise)], [false, false]);
  // D1801: Der lange Saal hat eine eigene Ansicht und hängt nicht an `oberflaeche`. Mit `saal=0` bleibt alles beim Alten.
  const lang = await mit('?saal=1&einrichtung=0'), langAlt = await mit('?saal=1&oberflaeche=0'), ohne = await mit('?saal=0&einrichtung=0');
  assert.deepEqual([lang(saal), lang(remise), langAlt(saal), ohne(saal)], [true, false, true, false]);
});
