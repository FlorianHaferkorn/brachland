/** D1646–D1655. Nur durch das geöffnete Ortsfenster geladen. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LATERNE } from './torfstadel.js';
import { baueLager, FLAMME } from './stadellager.js';
import { entsorgeRaum, Stubenbau } from './stubenbau.js';
import { rohbau, schenke, schmiede } from './stubenausstattung.js';
import { ladeTalaufnahme, stubenlicht, talbild } from './stubental.js';

/** Höhe der Bildebene in m (Setzung nach D1609). Kamera waagerecht versetzt
 * per Objektiv, damit alle drei Fluchten beim Wechsel der Fenstergröße bleiben. */
export function stelleStubenkamera(cam: THREE.PerspectiveCamera, id: string, format: number) {
  const stadel = id === 'torfstadel', wirt = id === 'dorf-wirt';
  const mitte = stadel ? .79 : wirt ? 1.36 : 1.3;
  const hoch = stadel ? 2.15 : wirt ? 1.06 : 1.09;
  cam.position.set(0, stadel ? 1.12 : 1.48, stadel ? 3.8 : 2.65);
  cam.aspect = format;
  const ziel = new THREE.Vector3(0, mitte, 0);
  cam.lookAt(ziel);
  const tangens = hoch / (2 * cam.position.distanceTo(ziel));
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangens));
  cam.filmOffset = (.5 - (format <= 4 / 3 ? .22 : stadel ? .368 : .31)) * 2 * tangens * format * cam.getFilmWidth();
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

type Stellplatz = [name: string, x: number, y: number, z: number, winkel?: number];
// Vom Packer geprüfte Deckelhöhe in m, Unterleghölzer bis auf 40 cm Stellhöhe.
const unterlage = .4 - .33694;
export function stellplaetze(id: string): Stellplatz[] {
  switch (id) {
    case 'torfstadel': return [['kiste', -.82, unterlage, .85], ['leiter', 1.33, 0, -1.26]];
    case 'dorf-wirt': return [['regal', .45, 0, -1.69], ['fass', -.76, 0, -1.46]];
    default: return [
      ['hammer', -.065, .98, .562, 1.3], ['schluessel', .13, .98, .698, 1.52],
      ['saege', -.471, .98, .414], ['werkzeugkasten', .421, .98, .476],
      ['eimer', -.78, 0, -1.36],
    ];
  }
}

export function baueStubenbild(id: string, zeit: number, tag: number, geheilt: boolean) {
  const stadel = id === 'torfstadel', wirt = id === 'dorf-wirt';
  const b = new Stubenbau(stadel ? 1649 : wirt ? 1647 : 1648);
  const licht = stubenlicht(zeit, tag, geheilt);
  rohbau(b, stadel, wirt);
  if (stadel) {
    for (const x of [-1.12, -.52]) b.kasten(b.holz, x, unterlage / 2, .85, .075, unterlage, .39);
    baueLager(b);
    // Statisches Licht der Innenlaterne. Dieselbe Lichtstärke wie D1430, quadratischer Abfall.
    const lampe = new THREE.PointLight(0xffaf61, LATERNE.candela, 0, 2);
    lampe.position.set(...FLAMME);
    lampe.castShadow = true;
    lampe.shadow.camera.near = .018;
    lampe.shadow.camera.far = 9;
    lampe.shadow.normalBias = .002;
    lampe.shadow.radius = 2.4;
    lampe.shadow.mapSize.set(512, 512);
    b.gruppe.add(lampe);
  } else if (wirt) schenke(b);
  else schmiede(b);

  // Fenster als ausgedehnte Quelle angenähert durch einen weichen Kegel am Glas.
  // cd und indirektes Licht sind auf die Innenbelichtung normierte Setzungen.
  const farbe = wirt ? licht.farbe.clone().lerp(new THREE.Color(0xc3d7ee), .58) : licht.farbe;
  const fenster = new THREE.SpotLight(farbe, (stadel ? 7 : 26) * licht.licht, 0, 1.07, .74, 2);
  if (stadel) fenster.position.set(1.12, 1.91, -2.41);
  else fenster.position.set(-1.17, 2.08, 1.06);
  fenster.target.position.set(0, stadel ? .4 : 1.42, 0);
  fenster.castShadow = !stadel;
  fenster.shadow.mapSize.set(1024, 1024);
  fenster.shadow.camera.near = .09;
  fenster.shadow.camera.far = 7;
  fenster.shadow.normalBias = .003;
  fenster.shadow.radius = 3.4;
  b.gruppe.add(fenster, fenster.target);
  // Einzige direkte Quelle beim Wirt ist das linke Fenster. Halber diffuser
  // Rückwurf an der Regalwand als Setzung nach D1609, keine zweite Türquelle.
  // Im Stadel kommt zum Himmelslicht der Rückwurf der ständig brennenden
  // Laterne hinzu. Die Halbkugel nähert Mehrfachstreuung an (Setzung).
  const streu = stadel
    ? new THREE.HemisphereLight(0xcbdcff, 0xc49978, 1.1 + licht.licht)
    : new THREE.HemisphereLight(0xe4eeff, wirt ? 0x94897c : 0xb08561, (1.24 + licht.licht) * (wirt ? .5 : 1));
  b.gruppe.add(streu);
  if (!stadel && !wirt) {
    const saum = new THREE.PointLight(licht.farbe, 4.2 * licht.licht, 0, 2);
    saum.position.set(-.67, 1.84, -1.82);
    // Rückwurf aus der offenen Tür. Nachtanpassung der Augen für das Gespräch.
    const tuer = new THREE.PointLight(0xffe6cf, 5 + 6 * licht.nacht, 0, 2);
    tuer.position.set(.84, 1.86, 2.22);
    b.gruppe.add(saum, tuer);
  }
  return b;
}

async function datei(pfad: string, signal: AbortSignal) {
  const antwort = await fetch(pfad, { signal });
  if (!antwort.ok) throw new Error(pfad + ' ' + antwort.status);
  return antwort;
}

async function ladeModell(b: Stubenbau, [name, x, y, z, winkel = 0]: Stellplatz, signal: AbortSignal) {
  const daten = await (await datei('/stuben/' + name + '.glb', signal)).arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(daten, '');
  if (signal.aborted) { entsorgeRaum(scene); return; }
  scene.position.set(x, y, z);
  scene.rotation.y = winkel;
  scene.traverse(o => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  b.gruppe.add(scene);
}

/** Die drei Dorfbilder sind Bestand. Das Höhenfeld steckt im Blaukanal der Reliefkarte. */
async function beziehe(materialien: THREE.MeshStandardMaterial[], pfad: string, kanal: 'map' | 'normalMap',
  signal: AbortSignal) {
  const blob = await (await datei(pfad, signal)).blob();
  const bild = await createImageBitmap(blob, { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
  if (signal.aborted) { bild.close(); return; }
  const karte = new THREE.Texture(bild);
  karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
  if (kanal === 'map') karte.colorSpace = THREE.SRGBColorSpace;
  karte.needsUpdate = true;
  for (const m of materialien) {
    m[kanal] = karte;
    if (kanal === 'normalMap') {
      m.normalScale.setScalar(.42);
      // D1410 speichert nur x und y der Normale. three rekonstruiert z aus ihrer Einheitslänge.
      if (pfad.endsWith('-relief.webp')) m.defines = { ...m.defines, USE_PACKED_NORMALMAP: 1 };
    }
    m.needsUpdate = true;
  }
}

/** Laden ist abbrechbar, auch nach dem Netzabruf während der Bilddekodierung.
 * Bei fehlendem CC0-Modell bleibt die Auflage für Lampe und Flaschen bestehen. */
export function richteEin(b: Stubenbau, id: string, zeit: number, tag: number, geheilt: boolean, signal: AbortSignal,
  zeichne: () => void) {
  const stadel = id === 'torfstadel';
  const licht = stubenlicht(zeit, tag, geheilt);
  const karte = talbild(licht, stadel);
  const ausblick = new THREE.MeshBasicMaterial({ map: karte, toneMapped: false });
  // Sichtachse durch die Fenstermitte x = −0,81 m bei z = −1,95 m,
  // vom Auge bei z = 2,65 m auf die Leinwand verlängert.
  const mitte = stadel ? 0 : -.81 * (2.65 + 8) / (2.65 + 1.95);
  b.teil(ausblick, new THREE.PlaneGeometry(12, 6), mitte, 1.66, -8).castShadow = false;
  b.buendeln();
  const auftraege: Promise<void>[] = [];
  const warten = (p: Promise<void>) => {
    auftraege.push(p.catch(fehler => {
      if (!signal.aborted) console.warn('Stube ohne Ausstattungsdetail', fehler);
    }).finally(() => { if (!signal.aborted) zeichne(); }));
  };
  warten(beziehe([b.holz], '/material/dorf-holz.webp', 'map', signal));
  warten(beziehe([b.holz], '/material/dorf-holz-relief.webp', 'normalMap', signal));
  if (stadel) warten(beziehe([b.torf, b.leder], '/material/dorf-erde.webp', 'map', signal));
  else {
    warten(ladeTalaufnahme(karte, licht.nacht, signal));
    warten(beziehe([b.putz], '/stuben/putz.webp', 'map', signal));
    warten(beziehe([b.putz], '/stuben/putz-normal.webp', 'normalMap', signal));
  }
  for (const platz of stellplaetze(id)) {
    const [name, x, y, z] = platz;
    const ersatz: THREE.Mesh[] = [];
    if (name === 'kiste') ersatz.push(b.kasten(b.holz, x, y + .33694 / 2, z, .825, .33694, .409, .005));
    if (name === 'regal') {
      for (const h of [1.22371, 1.50517, 1.78662]) ersatz.push(b.kasten(b.holz, x, h - .015, z, 1, .03, .254));
      for (const s of [-1, 1]) ersatz.push(b.kasten(b.holz, x + .512 * s, 1, z, .024, 2, .254));
    }
    warten(ladeModell(b, platz, signal).then(() => {
      if (signal.aborted) return;
      for (const teil of ersatz) { b.gruppe.remove(teil); teil.geometry.dispose(); }
    }));
  }
  return Promise.all(auftraege);
}
