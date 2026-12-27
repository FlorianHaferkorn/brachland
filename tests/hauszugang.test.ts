/** D1500 · Gegenproben an den Hausnetzen, ohne Bildschirm. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Raycaster, Vector2, Vector3, Mesh, MeshBasicMaterial, ShaderLib } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen, pruefeLaibungen } from '../tools/laibungen.js';
import { pruefeHangwiese, pruefeZugaenge } from '../tools/hauszugang.js';
import { vorfeld, PODEST, STEIGUNG } from '../src/world/freitreppe.js';

const spiel = await ladeSpielwelt('oental', 'dorfheute=0&hauszugang=1&bergwiese=1');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { GROESSE } = await import('../src/world/terrain.js');
const { NEIGUNG_START } = await import('../src/spieler/blickneigung.js');
const hoehe = spiel.boden.oberflaeche!;

test('haus-a Mitte: der Strahl links unten trifft die Brüstung von 1103 von innen', async () => {
  const { geo, oeffnungen, zugaenge } = mitOeffnungen(() => spiel.baueHaus(1103));
  assert.ok(geo);
  assert.equal(zugaenge.length, 0);
  assert.equal(pruefeLaibungen(geo, oeffnungen).rueckseitig, 0);
  const { feld, welt } = spiel;
  const [x,z] = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter).schiebeRaus(1486,-702);
  // RegionsSzene: 55° vertikal, 1,3 m Mindestarm. Seitenverhältnis der Bildhälfte 960:600.
  const brust = new Vector3(x, hoehe(x,z)+GROESSE.kameraBlickHoehe, z);
  const kamera = new PerspectiveCamera(55, 960/600, .2, 12000);
  const g = Math.PI/3, n = NEIGUNG_START;
  kamera.position.copy(brust).addScaledVector(new Vector3(Math.sin(g)*Math.cos(n),Math.sin(n),Math.cos(g)*Math.cos(n)),1.3);
  kamera.lookAt(brust);
  kamera.updateMatrixWorld();
  const strahl = new Raycaster();
  strahl.setFromCamera(new Vector2(-.9,-.85),kamera);
  const netz = new Mesh(geo, new MeshBasicMaterial());
  const treffer = strahl.intersectObject(netz)[0];
  assert.ok(treffer?.face && treffer.face.normal.y > .99);
  const p = treffer.point;
  assert.ok(Math.abs(p.y-hoehe(p.x,p.z)-1.13) < .001);
  const ebene = geo.getAttribute('laibung');
  for (const i of [treffer.face.a, treffer.face.b, treffer.face.c]) {
    const sichtbar = (ort: Vector3) => ort.x*ebene.getX(i)+ort.z*ebene.getY(i) >= ebene.getZ(i);
    assert.ok(!sichtbar(kamera.position) && sichtbar(brust));
  }
  const { baueHausMaterial } = await import('../src/world/hausmaterial.js');
  const material = baueHausMaterial();
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1]);
  assert.match(shader.vertexShader, /dot\(cameraPosition.xz, laibung.xy\) < laibung.z/);
  material.dispose(); netz.material.dispose(); geo.dispose();
});

test('Vorfeld prüft 25 cm und 35° getrennt, einschließlich Querneigung und entfernter Böschung', () => {
  const t = { x: 0, z: 0, nx: 0, nz: 1, breite: 1.05, unten: 0, oben: 2.1 };
  assert.equal(vorfeld(t, () => -.25).noetig, false);
  assert.equal(vorfeld(t, () => -.251).noetig, true);
  for (const grad of [35,35.01]) {
    const tangens = Math.tan(grad*Math.PI/180);
    const probe = vorfeld(t, (x,z) => (x*.6+z*.8+1)*tangens);
    assert.ok(Math.abs(probe.grad-grad) < 1e-9);
    assert.equal(probe.noetig, grad > 35);
  }
  assert.ok(vorfeld(t, (_,z) => -Math.max(0,z-2)).noetig);
});

test('haus-a unten: Wiesenbestand neben dem Zugang und Podest mit Bodenanschluss', async () => {
  assert.deepEqual(await pruefeHangwiese(spiel), { gras: 9, blueten: 2 });
  const { geo, oeffnungen, zugaenge } = mitOeffnungen(() => spiel.baueHaus(1871));
  assert.ok(geo && zugaenge.length === 1);
  const pruefe = () => pruefeZugaenge(geo, oeffnungen.tueren, zugaenge, hoehe);
  assert.deepEqual(pruefe(), { verwaist: 0, ohneBoden: 0, ohneStein: 0, zuBreit: 0, ohnePodest: 0 });
  assert.equal(pruefeZugaenge(geo, oeffnungen.tueren, [], hoehe).ohnePodest, 1);
  assert.equal(pruefeZugaenge(geo, [], zugaenge, hoehe).verwaist, 1);
  const { ab, bis } = zugaenge[0], pos = geo.getAttribute('position');
  const t = oeffnungen.tueren[0];
  geo.getAttribute('rolle').setX(ab,4);
  assert.equal(pruefe().ohneStein, 1);
  for (let i=ab; i<bis; i++) {
    const u = (pos.getZ(i)-t.z)*t.nx - (pos.getX(i)-t.x)*t.nz;
    pos.setXYZ(i,pos.getX(i)-u*t.nz,pos.getY(i)+1,pos.getZ(i)+u*t.nx);
  }
  assert.equal(pruefe().ohneBoden, 1);
  assert.equal(pruefe().verwaist, 1);
  for (let i=ab; i<bis; i++) pos.setY(i,pos.getY(i)-1);
  assert.equal(pruefe().zuBreit, 1);
  geo.dispose();
});

test('Steinstufen treffen auf der Gehlinie den Boden mit höchstens 17 cm je Steigung', () => {
  const { geo, oeffnungen, zugaenge } = mitOeffnungen(() => spiel.baueHaus(7));
  assert.ok(geo);
  const t = oeffnungen.tueren.find(q => vorfeld(q,hoehe).luft > 1)!;
  const z = zugaenge.find(q => q.art === 'treppe')!;
  const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal');
  let fern = 0, hoeheVorher = t.unten;
  for (let i=z.ab; i<z.bis; i++) if (normal.getY(i) > .99) {
    const v = (pos.getX(i)-t.x)*t.nx + (pos.getZ(i)-t.z)*t.nz;
    fern = Math.max(fern,v);
    assert.ok(hoeheVorher-pos.getY(i) <= STEIGUNG+.001);
    hoeheVorher = pos.getY(i);
  }
  assert.ok(fern > PODEST);
  const rest = hoeheVorher - vorfeld(t,hoehe).grund(0,fern);
  assert.ok(rest > 0 && rest <= STEIGUNG+.001);
  geo.dispose();
});

test('Die Garagenzufahrt 685 behält einen ebenen Stand und höchstens 1:4 Rampenneigung', () => {
  const { geo, oeffnungen, zugaenge } = mitOeffnungen(() => spiel.baueHaus(685));
  assert.ok(geo && zugaenge.length === 1 && zugaenge[0].art === 'rampe');
  const { ab, bis } = zugaenge[0], pos = geo.getAttribute('position'), normal = geo.getAttribute('normal');
  const pruefe = () => pruefeZugaenge(geo, oeffnungen.tueren, zugaenge, hoehe);
  assert.equal(pruefe().ohnePodest, 0);
  let rampe = false;
  for (let i=ab; i<bis; i++) {
    const y = normal.getY(i);
    if (y <= 0) continue;
    if (y < .99999) {
      rampe = true;
      assert.ok(Math.hypot(normal.getX(i),normal.getZ(i)) / y <= .25 + 1e-6);
    } else pos.setY(i,pos.getY(i)-.1);
  }
  assert.ok(rampe);
  assert.equal(pruefe().ohnePodest, 1);
  geo.dispose();
});
