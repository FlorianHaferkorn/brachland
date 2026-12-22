/** G-155. Reale Blickstrahlen im Œntal und flächige Kontrolle in beiden Regionen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { baueZwischenland } from '../src/world/zwischenland.js';
import { baueFernland, baueFernlandMaterial } from '../src/world/fernland.js';
import { baueHoehenfeld, baueKachelGeometrie, baueKachelraster, hoeheAufFlaeche, lodFuerAbstand, KACHEL } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { TERRAIN_SICHT } from '../src/scenes/sichtweiten.js';

const lies = (n: string) => JSON.parse(readFileSync(n + '.json', 'utf8'));
const licht = { dunst: '#aaaabb', sonne: '#ffffff', sonneStaerke: 1, umgebung: '#888888', umgebungStaerke: 1, sonnenstand: [1,1,1] as const };
const material = baueFernlandMaterial(false, true, true);
assert.ok(material.depthTest && material.depthWrite && !material.transparent && material.fog);
for (const region of ['oental', 'fahlmoos']) {
  const welt = entpackeWelt(lies('public/world/' + region).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, lies('content/regions/' + region).nahhoehen);
  const kacheln = baueKachelraster(feld);
  const daten = { ...lies('public/world/' + region + '-fern'), detail: lies('public/world/' + region + '-fern-ring') };
  const start = performance.now();
  const mitte = baueZwischenland(feld, welt.hoeheMin);
  const geo = mitte.geo, ort = geo.getAttribute('position'), index = geo.getIndex()!;
  const block = index.count / kacheln.length;
  console.log(region, ort.count, 'Knoten', index.count / 3, 'Dreiecke inkl. Nullflächen', Math.round(performance.now()-start), 'ms Aufbau');
  const rand = new THREE.Mesh(baueFernland(daten, welt, licht, 1000, mitte)!, material);
  const ring = rand.geometry.getAttribute('position');
  let naht = 0, abweichung = 0;
  const b = feld.breiteMeter / 2, t = feld.tiefeMeter / 2;
  for (let i = 0; i < ring.count; i++) {
    const x = ring.getX(i), z = ring.getZ(i);
    if (Math.abs(x) > b + .001 || Math.abs(z) > t + .001) continue;
    if (Math.abs(Math.abs(x)-b) > .001 && Math.abs(Math.abs(z)-t) > .001) continue;
    abweichung = Math.max(abweichung, Math.abs(mitte.randhoehe(x,z) - ring.getY(i)));
    naht++;
  }
  console.log('Randknoten', naht, 'max. Abweichung in m', abweichung);
  assert.ok(naht > 100 && abweichung < .001);
  const innen = new THREE.Mesh(geo, material);
  const alt = region === 'oental' ? new THREE.Mesh(baueFernland(daten, welt, licht, 1000)!, material) : null;
  for (const [x,y,z,grad,steigung] of [[-6.738509,207.217002,86.8296,231,.15],[1045,45.779592,885,177,.261]]) {
    const winkel = grad * Math.PI / 180, dx = Math.cos(winkel), dz = Math.sin(winkel);
    const strahl = (s: number) => new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,s,dz).normalize(),.2,12000);
    const vorher = index.array.slice();
    const abstand = (k: typeof kacheln[number], weg: number) =>
      Math.max(0, Math.hypot(k.mitte[0]-x-weg*dx, k.mitte[1]-z-weg*dz)-k.radius);
    const nah = kacheln.filter(k => abstand(k,0) <= TERRAIN_SICHT).sort((a,b) => abstand(a,0)-abstand(b,0));
    // Erstes Teilbild, fertiger Stand, zwei Neuanker, Rückweg.
    for (const weg of [-1,0,33,66,33,0]) {
      const auswahl = weg < 0 ? nah.slice(0,12) : kacheln.filter(k => abstand(k,weg) <= TERRAIN_SICHT);
      mitte.uebernehme(auswahl);
      const version = index.version;
      mitte.uebernehme(auswahl);
      assert.equal(index.version, version);
      const maske = new Set(auswahl);
      const soll = vorher.slice();
      for (let i = 0; i < kacheln.length; i++) if (maske.has(kacheln[i])) soll.fill(0,i*block,(i+1)*block);
      assert.deepEqual(index.array, soll, 'Lücke oder doppelte Fläche beim Kachelwechsel');
      if (weg >= 0) {
        // Jede gemeinsame Innenkante abtasten. Bei 500 m Sicht hat auch die
        // letzte sichtbare Kachel 16-m-Schritte. Ein anderer LOD bräuchte eine Naht.
        const nx = Math.ceil(2*b/KACHEL);
        const spalten = Math.ceil(2*b/mitte.schritt)+1;
        for (const k of auswahl) for (const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]) {
          const i = k.ix+di, j = k.iz+dj;
          if (i<0 || j<0 || i>=nx || j*nx>=kacheln.length || maske.has(kacheln[j*nx+i])) continue;
          assert.equal(lodFuerAbstand(abstand(k,weg)),3);
          for (let q = 0; q <= KACHEL; q += mitte.schritt) {
            const u = k.ix*KACHEL + (di===0 ? q : di>0 ? KACHEL : 0);
            const v = k.iz*KACHEL + (dj===0 ? q : dj>0 ? KACHEL : 0);
            if (u>2*b || v>2*t) continue;
            const y = ort.getY((v*spalten+u)/mitte.schritt);
            assert.ok(Math.abs(y-feld.hoehe(u-b,v-t))<.001);
          }
        }
      }
      if (alt) {
        const d = strahl(steigung).intersectObject(innen)[0]?.distance;
        assert.ok(d > 650 && d < 2500, 'Regionaler Bergrücken fehlt');
        if (weg >= 0) {
          const u = x+weg*dx, v = z+weg*dz;
          const kamera = new THREE.PerspectiveCamera(47, 16/9, .2, 12000);
          kamera.position.set(u,hoeheAufFlaeche(feld,u,v)+2.7,v);
          kamera.lookAt(kamera.position.clone().add(new THREE.Vector3(dx,steigung,dz)));
          kamera.updateMatrixWorld();
          const mitteStrahl = new THREE.Raycaster();
          mitteStrahl.setFromCamera(new THREE.Vector2(),kamera);
          const treffer = mitteStrahl.intersectObject(innen)[0];
          assert.ok(treffer && treffer.distance>650 && treffer.distance<2500);
          const bild = treffer.point.clone().project(kamera);
          assert.ok(Math.abs(bild.x)<1e-6 && Math.abs(bild.y)<1e-6 && Math.abs(bild.z)<1);
          if (weg>0) console.log(grad,'Grad nach',weg,'m',treffer.distance,'m');
        }
      }
    }
    if (alt) {
      // Nur Nahkacheln aufbauen, die den Prüfstrahl im Grundriss schneiden können.
      const netze = nah.filter(k => Math.abs((k.mitte[0]-x)*dz-(k.mitte[1]-z)*dx) <= k.radius &&
        (k.mitte[0]-x)*dx+(k.mitte[1]-z)*dz >= -k.radius)
        .map(k => new THREE.Mesh(baueKachelGeometrie(feld,k,lodFuerAbstand(abstand(k,0)),undefined,true), material));
      const probe = strahl(steigung);
      const a = probe.intersectObjects([...netze,alt])[0];
      const neu = probe.intersectObjects([...netze,innen,rand])[0];
      console.log(grad, 'Grad', a?.distance ?? 'Himmel', '->', neu?.distance, 'm');
      assert.ok(grad === 231 ? !a : a?.object === alt && a.distance > 3900);
      assert.ok(neu?.object === innen);
      assert.equal(strahl(1.5).intersectObjects([...netze,innen,rand]).length,0,'Freier Himmel verdeckt');
      assert.ok(strahl(-1).intersectObjects([...netze,innen,rand])[0]?.distance < KACHEL, 'Nahboden fehlt');
      for (const m of netze) m.geometry.dispose();
    }
    mitte.uebernehme([]);
    assert.deepEqual(index.array, vorher);
  }
  alt?.geometry.dispose(); geo.dispose(); rand.geometry.dispose();
}
material.dispose();
