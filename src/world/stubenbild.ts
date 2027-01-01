/** D1646–D1655. Nur durch das geöffnete Ortsfenster geladen. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LEBENDIG_AN } from '../bewohner/lebendig.js';
import PLAN from '../../content/lebendig.json';
import { STAND_AN } from '../bewohner/standhaltung.js';
import { SCHNEIDER_AN } from '../spieler/schneiderstoff.js';
import { WERKBANK } from './stube.js';
import { LATERNE } from './torfstadel.js';
import { FLAMME } from './hausrat.js';
import { baueLager, MONDSPALT } from './stadellager.js';
import { entsorgeRaum, Stubenbau } from './stubenbau.js';
import { rohbau, schenke, schmiede } from './stubenausstattung.js';
import { datei } from './stubendatei.js';
import { STUBENMODELLE } from '../ui/oberflaeche.js';
import { ladeTalaufnahme, moornacht, stubenlicht, talbild } from './stubental.js';

const STADELAUGE = new THREE.Vector3(0, 1.12, 3.8);

/** D1782: Weiter Blick beim Hereinkommen, `naehe` 0, aus der Raumakte (`raumabgleich.ts dorf-wirt messen`): Auge in m, Blickhöhe über den
 * Füßen des Wirts, Bildhöhe dort in m, Lage der Blickachse als Anteil der Breite. */
export const WIRTSBLICK = { auge: [.37, 1.6, 5.29], mitte: 1.145, hoch: 3.861, achse: .4725 } as const;

/** D1844: Kamera am Tresen wie in `haltung-wirt.jpg`, mit der Haltung zusammen an dessen Bildpunkten gerechnet (Brennweite 1.145 auf 1.024 Bildpunkte).
 * `quer`: Lage des Wirts links der Blickachse als Anteil der Bildhöhe. In schmalen Fenstern bleibt er bei einem Viertel der Breite. */
export const TRESENBLICK = { auge: [0.38805, 1.225133, 1.139274], mitte: 1.150447, hoch: 1.020963, quer: .33 } as const;
const ALTBLICK = { auge: [0, 1.48, 2.65], mitte: 1.36, hoch: 1.06 } as const;

/** Höhe der Bildebene in m (Setzung nach D1609). Kamera waagerecht versetzt
 * per Objektiv, damit alle drei Fluchten beim Wechsel der Fenstergröße bleiben. */
export function stelleStubenkamera(cam: THREE.PerspectiveCamera, id: string, format: number, naehe = 1, neuerWirt = SCHNEIDER_AN) {
  const stadel = id === 'torfstadel', wirt = id === 'dorf-wirt';
  const am = neuerWirt ? TRESENBLICK : ALTBLICK;
  const weg = (weit: number, nah: number) => naehe === 1 ? nah : THREE.MathUtils.lerp(weit, nah, naehe);
  const mitte = stadel ? .79 : wirt ? weg(WIRTSBLICK.mitte, am.mitte) : 1.3;
  const hoch = stadel ? 2.15 : wirt ? weg(WIRTSBLICK.hoch, am.hoch) : 1.09;
  if (stadel) cam.position.copy(STADELAUGE);
  else if (wirt) cam.position.set(weg(WIRTSBLICK.auge[0], am.auge[0]), weg(WIRTSBLICK.auge[1], am.auge[1]), weg(WIRTSBLICK.auge[2], am.auge[2]));
  else cam.position.set(0, 1.48, 2.65);
  cam.aspect = format;
  const ziel = new THREE.Vector3(cam.position.x, mitte, 0);
  cam.lookAt(ziel);
  const tangens = hoch / (2 * cam.position.distanceTo(ziel));
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangens));
  const achse = wirt && neuerWirt ? Math.max(.25, .5 - TRESENBLICK.quer / format) + TRESENBLICK.quer / format : format <= 4 / 3 ? .22 : stadel ? .368 : .31;
  cam.filmOffset = (.5 - (wirt ? weg(WIRTSBLICK.achse, achse) : achse)) * 2 * tangens * format * cam.getFilmWidth();
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

export type Stellplatz = [name: string, x: number, y: number, z: number, winkel?: number];
const anDerWerkbank = (id: string) => STAND_AN && id === 'dorf-schmied';
export function stellplaetze(id: string): Stellplatz[] {
  const y = WERKBANK.hoehe, frei = anDerWerkbank(id) || (LEBENDIG_AN && id === 'dorf-schmied');
  switch (id) {
    case 'torfstadel': return [['leiter', 1.33, 0, -1.26]];
    case 'dorf-wirt': return [['regal', .45, 0, -1.69], ['fass', -.76, 0, -1.46]];
    // D1709 · Die Hüllkästen der vier Modelle lassen zwischen Säge und
    // Werkzeugkasten ±32 cm für Hände und Feile frei, bis z = 64 cm.
    default: return [
      ['hammer', frei ? -.52 : -.065, y, frei ? .594 : .562, 1.3],
      ['schluessel', frei ? .025 : .13, y, frei ? .772 : .698, 1.52],
      ['saege', frei ? -.655 : -.471, y, .414],
      ['werkzeugkasten', frei ? .572 : .421, y, .476],
      ['eimer', -.78, 0, -1.36],
    ];
  }
}

/** D1711 · Die Aufnahme führt das Werkzeug selbst und kennt seine Ablage. */
export function festeStellplaetze(id: string, lebendig = LEBENDIG_AN): Stellplatz[] {
  const plaetze = stellplaetze(id);
  return lebendig && id === 'dorf-schmied'
    ? plaetze.filter(([name]) => name !== 'hammer' && name !== 'saege') : plaetze;
}

export function baueStubenbild(id: string, zeit: number, tag: number, geheilt: boolean, lebendig = LEBENDIG_AN) {
  const stadel = id === 'torfstadel', wirt = id === 'dorf-wirt';
  const b = new Stubenbau(stadel ? 1649 : wirt ? 1647 : 1648);
  rohbau(b, stadel, wirt);
  if (stadel) {
    b.holz.color.set(0x837f7b);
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
    // Festes Nachtmotiv für die Rast, ohne Eingriff in Spieluhr oder Kalender.
    // Dunkeladaptiertes Auge statt echter Beleuchtungsstärke: 3 für den Mond
    // senkrecht zur Strahlrichtung und 14 für diffusen Rückwurf
    // der Laterne und des Himmels im Innenraum sind Setzungen.
    // Parallelstrahlen aus derselben Richtung wie die Scheibe hinter den Brettern.
    const mond = new THREE.DirectionalLight(0xb9d1ff, 3);
    mond.position.copy(MONDSPALT).sub(STADELAUGE).normalize().multiplyScalar(9);
    mond.castShadow = true;
    Object.assign(mond.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .1, far: 15 });
    mond.shadow.camera.updateProjectionMatrix();
    mond.shadow.normalBias = .002;
    mond.shadow.mapSize.set(1024, 1024);
    // Rückwurf der Laterne von Boden, Kiste und Torfwand, ohne eigenen Schatten.
    const rueckwurf = new THREE.PointLight(0xffb070, 8, 0, 2);
    rueckwurf.position.set(...FLAMME).add(new THREE.Vector3(.75, .35, 1.1));
    b.gruppe.add(mond, mond.target, rueckwurf, new THREE.HemisphereLight(0x92b7ef, 0xb47c55, 14));
  } else {
    if (wirt) schenke(b);
    else schmiede(b, !lebendig && anDerWerkbank(id));
    const licht = stubenlicht(zeit, tag, geheilt);
    const nahlicht = lebendig && (wirt || id === 'dorf-schmied') ? PLAN.licht : undefined;
    // D1737: Durch das Fenster kommt bedeckter Himmel, bei Rot zu Blau rund 0,93 fast neutral. Mit dem Blau der
    // Vorgabe (0,72) und dem zweiten Mal im Rückwurf stand graues Tuch bei 0,55.
    const farbe = nahlicht ? licht.farbe.clone().lerp(new THREE.Color(0xdce9f5), .5) : licht.farbe.clone().lerp(new THREE.Color(0xc3d7ee), .8);
    // Setzungen nach D1609 in m, cd und rad. Das Seitenfenster streift die
    // linke Wange und erreicht noch den Unterarm. Die ausgedehnte Scheibe
    // bleibt im Halbschatten teilweise sichtbar, angenähert mit 32 % Restlicht.
    const fenster = new THREE.SpotLight(farbe, (nahlicht?.fensterCd ?? 26) * licht.licht,
      0, nahlicht?.halbwinkelRad ?? .41, .61, 2);
    if (nahlicht) {
      // D1711 · Mitte der vorderen Hälfte des Seitenfensters (Rohbau,
      // z = 0,18 bis 2 m). Den breiten Kegel zwischen Wange und Arbeitshand
      // richten. Eine schattenwerfende Ersatzquelle für die ganze Scheibe.
      fenster.position.set(-1.17, 1.89, 1.09 + 1.82 / 4);
      fenster.target.position.set(0, 1.36, .17);
    } else {
      fenster.position.set(-1.17, 1.89, .84);
      fenster.target.position.set(0, 1.49, .09);
    }
    fenster.castShadow = true;
    fenster.shadow.intensity = .68;
    fenster.shadow.mapSize.set(1024, 1024);
    fenster.shadow.camera.near = .09;
    fenster.shadow.camera.far = 7;
    fenster.shadow.normalBias = .003;
    fenster.shadow.radius = 4;
    // Schräg durch das hintere Fenster auf die Schulter. Kein Tür- oder Feuerlicht.
    const saum = new THREE.SpotLight(farbe, 16 * licht.licht, 0, .22, .82, 2);
    saum.position.set(-1.08, 2.08, -1.84);
    saum.target.position.set(-.19, 1.45, 0);
    const streu = new THREE.HemisphereLight(0xe4eeff, 0x94897c, (1.24 + licht.licht) / 2);
    if (nahlicht) {
      // E = I / r² in lx senkrecht zur Kegelachse. Diffuser Rückwurf
      // von Decke, Wänden und Boden als Anteil davon (Setzung, kein
      // Strahlentransport). Auch das Fülllicht folgt Wetter und Nacht.
      streu.intensity = nahlicht.rueckwurf * fenster.intensity / fenster.position.distanceToSquared(fenster.target.position);
      // Der Rückwurf trägt die Farbe von Kalkputz und Decke, nicht ein zweites Mal die des Himmels (D1737).
      streu.color.set(nahlicht.wandfarbe).multiply(farbe);
      streu.groundColor.multiply(farbe);
    }
    b.gruppe.add(fenster, fenster.target, saum, saum.target, streu);
  }
  return b;
}

/** D1729. Was `richteEin` für diesen Raum holt; `tests/stubenstart.test.ts` hält beides gleich. */
export function raumdateien(id: string): string[] {
  const bilder = id === 'torfstadel' ? ['/material/dorf-erde.webp']
    : ['/material/dorf-menueausblick.webp', '/stuben/putz.webp', '/stuben/putz-normal.webp'];
  return ['/material/dorf-holz.webp', '/material/dorf-holz-relief.webp', ...bilder,
    ...stellplaetze(id).map(([name]) => '/stuben/' + name + '.glb')];
}

/** Der Bau packt jedes GLB mit Meshopt (D895). Ohne Entpacker fehlten im fertigen Spiel alle Modelle dieser Räume (D1746). */
export async function ladeModell(b: Stubenbau, [name, x, y, z, winkel = 0]: Stellplatz, signal: AbortSignal,
  entpacken = STUBENMODELLE) {
  const daten = await (await datei('/stuben/' + name + '.glb', signal)).arrayBuffer();
  const lader = new GLTFLoader();
  if (entpacken) lader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await lader.parseAsync(daten, '');
  if (signal.aborted) { entsorgeRaum(scene); return null; }
  scene.position.set(x, y, z);
  scene.rotation.y = winkel;
  scene.traverse(o => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  b.gruppe.add(scene);
  return scene;
}

/** Karten mit eigener Größe im Deckungskanal: unverrechnet lesen, sonst färbt die Deckung auf die anderen Kanäle ab. */
export async function ladeKarte(pfad: string, farbe: boolean, signal: AbortSignal): Promise<THREE.Texture> {
  const roh = await createImageBitmap(await (await datei(pfad, signal)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (signal.aborted) { roh.close(); signal.throwIfAborted(); }
  const k = new THREE.Texture(roh); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.anisotropy = 8; if (farbe) k.colorSpace = THREE.SRGBColorSpace; k.needsUpdate = true; return k;
}
/** Die drei Dorfbilder sind Bestand. Das Höhenfeld steckt im Blaukanal der Reliefkarte. */
export async function beziehe(materialien: THREE.MeshStandardMaterial[], pfad: string, kanal: 'map' | 'normalMap',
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
 * Bei fehlendem CC0-Modell bleibt die Auflage für die Flaschen bestehen. */
export function richteEin(b: Stubenbau, id: string, zeit: number, tag: number, geheilt: boolean, signal: AbortSignal,
  zeichne: () => void) {
  const stadel = id === 'torfstadel';
  const licht = stubenlicht(zeit, tag, geheilt);
  const karte = stadel ? moornacht(STADELAUGE, MONDSPALT) : talbild(licht, false);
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
  for (const platz of festeStellplaetze(id)) {
    const [name, x, , z] = platz;
    const ersatz: THREE.Mesh[] = [];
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
