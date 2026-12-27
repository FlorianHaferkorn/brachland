/** D1601. Ein stehender Mensch im Stadel. Die Kamera geht um ihn herum. */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as T from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { DepthOfFieldEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { RIG_MENSCH } from '../figur/ebenen.js';
import { FORM, GELENKE_AN } from '../figur/gelenke.js';
import { Koerperfein, PosenTraegheit, sammleKnochen, type FeinEingabe } from '../figur/laufzeit.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { massstab } from '../spieler/figurenwahl.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { HELD_CLIPS, bereiteSkelett, gestaltPfad, legeGestaltAn, type HeldWahl } from '../spieler/held.js';
import { haltungFuer } from '../spieler/koerpermass.js';
import { baueLidschlag } from '../spieler/lidschlag.js';
import { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { ladeBild } from '../world/bildspeicher.js';
import { PALETTE } from '../world/palette.js';
import { STIMMUNG } from '../world/stimmung.js';
import { baueStube, RAUM } from '../world/stube.js';
import { groesse } from '../../content/figurenwahl.json';
import { loeseVorschau } from './Figurenbilder.js';
import { ausschnitt, kamerafahrt, type Blick } from './buehnenkamera.js';

type Licht = 'Tag' | 'Dämmerung' | 'Innenraum';
type Vorgabe = { wahl: HeldWahl; gruppe: string; licht: Licht; blick: RefObject<Blick> };
const boden = () => 0;
// D1485. Die Nahfassung hat eigene Gelenkgewichte, teilt aber die übrigen
// Attribute. Immer die Grundgeometrie verformen, nie eine bereits verformte Kopie.
const fern = new T.Vector3(0, 0, FORM.nah + 1);

function Figur({ wahl }: Pick<Vorgabe, 'wahl'>) {
  const { scene } = useGLTF(gestaltPfad(wahl));
  useBilderBereit(scene);
  const bank = useGLTF(HELD_CLIPS).animations;
  const figur = useMemo(() => bereiteSkelett(klonSkelett(scene), wahl.koerper), [scene, wahl.koerper]);
  const spiel = useMemo(() => {
    // D1400. Idle trägt die seitliche Beckenverlagerung mit gesetzten Knöcheln.
    const stand = haltungFuer(bank, figur, wahl.koerper).find(c => c.name === 'Idle')!;
    const mixer = new T.AnimationMixer(figur);
    const eingabe: FeinEingabe = { steht: true, gier: 0, tempo: 0, rennen: 0, straff: 0,
      fokus: null, fuesse: true, halten: true, staerke: 1, weite: 1 };
    return {
      mixer, stand, eingabe, lid: baueLidschlag(figur), sohle: baueSohlenkontakt(figur),
      fein: new Koerperfein(figur, RIG_MENSCH), pose: new PosenTraegheit(sammleKnochen(figur)),
    };
  }, [bank, figur, wahl.koerper]);

  useLayoutEffect(() => {
    if (GELENKE_AN) stelleGelenke(figur, fern);
    legeGestaltAn(figur, wahl, wahl.kleid === 'waldlaeufer' ? 'oberflaeche' : false);
    if (GELENKE_AN) bereiteGelenke(figur);
  }, [figur, wahl]);
  useLayoutEffect(() => {
    spiel.mixer.clipAction(spiel.stand).play();
    spiel.mixer.update(0);
    return () => {
      spiel.mixer.stopAllAction();
      if (GELENKE_AN) stelleGelenke(figur, fern);
      loeseVorschau(figur);
    };
  }, [figur, spiel]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, .1);
    const { mixer, eingabe, fein, pose, sohle, lid } = spiel;
    mixer.update(dt);
    pose.nachMixer(dt);
    // Ein kurzer Blick etwa alle acht Sekunden (Setzung). Hinter der Schulter
    // löst sich der Blick wie in der Welt. Die Augen bewegen sich auch unabhängig.
    eingabe.fokus = mixer.time % 8 < 1.8 ? camera.position : null;
    fein.schritt(dt, eingabe);
    fein.knochen(dt, eingabe);
    lid?.schritt(dt);
    sohle?.liesSchritt();
    sohle?.setze(boden, dt, true);
    if (GELENKE_AN) stelleGelenke(figur, camera.position);
    pose.ende();
  });
  return <primitive object={figur} />;
}

function Kamera({ wahl, gruppe, blick }: Omit<Vorgabe, 'licht'>) {
  const { camera, gl, scene, size } = useThree();
  const fahre = useMemo(() => kamerafahrt(), []);
  const ziel = useMemo(() => {
    const faktor = massstab(wahl);
    return ausschnitt(gruppe, groesse[wahl.koerper] * faktor / 100, faktor, size.width / size.height);
  }, [wahl, gruppe, size]);
  const bild = useRef<{ folge: EffectComposer; tiefe: DepthOfFieldEffect } | null>(null);
  useLayoutEffect(() => {
    const folge = new EffectComposer(gl, { multisampling: 4, frameBufferType: T.HalfFloatType });
    const tiefe = new DepthOfFieldEffect(camera, { focusRange: 1.55, bokehScale: 1.4 });
    folge.addPass(new RenderPass(scene, camera));
    folge.addPass(new EffectPass(camera, tiefe, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
    bild.current = { folge, tiefe };
    return () => { bild.current = null; folge.dispose(); };
  }, [gl, camera, scene]);
  useLayoutEffect(() => {
    bild.current?.folge.setSize(size.width, size.height, false);
  }, [size, camera, gl, scene]);
  useFrame((_, dt) => {
    if (!(camera instanceof T.PerspectiveCamera)) return;
    const k = fahre(ziel, blick.current, Math.min(.1, dt));
    camera.position.set(k.x, k.y, k.z);
    camera.lookAt(0, k.ziel, 0);
    camera.fov = k.fov;
    // Schnitt durch die kameraseitige Wand, auch beim Rundgang. Die echten
    // Wände bleiben für Licht und Schatten stehen. Keine Figurteile im Schnitt.
    camera.near = k.abstand * .54;
    camera.updateProjectionMatrix();
    if (bild.current) {
      bild.current.tiefe.mainCamera = camera;
      bild.current.tiefe.cocMaterial.focusDistance = k.abstand;
    }
  }, -1);
  useFrame((_, dt) => { bild.current?.folge.render(dt); }, 1);
  return null;
}

const { b, t, h } = RAUM.stadel;
const S = PALETTE.stube;

/** Die Stuben haben zur Kamera hin keine vierte Wand. Gegenüber dem Fenster
 * schließen Bretter den Stadel bis auf ein 1,12 × 2,55 m großes Tor (Setzung). */
function torwand() {
  const teile: T.BufferGeometry[] = [];
  const brett = (x: number, y: number, breite: number, hoch: number, z: number, tief: number) => {
    const g = new T.BoxGeometry(breite, hoch, tief);
    g.translate(x, y + hoch / 2, z);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * breite, (y + uv.getY(i) * hoch) / 2.4);
    teile.push(g);
  };
  const links = .68, rechts = 1.8, oben = 2.55;
  for (const [von, bis, unten] of [[-b/2, links, 0], [rechts, b/2, 0], [links, rechts, oben]]) {
    const zahl = Math.ceil((bis - von) / .2), schritt = (bis - von) / zahl;
    for (let i = 0; i < zahl; i++) brett(von + (i + .5) * schritt, unten, schritt - .004, h - unten, t/2, .045);
  }
  for (const x of [links - .08, rechts + .08]) brett(x, 0, .16, h, t/2 - .1, .16);
  brett((links + rechts) / 2, oben, rechts - links, .18, t/2 - .1, .16);
  const wand = mergeGeometries(teile);
  for (const g of teile) g.dispose();
  return wand;
}

function werkstoff(art: 'holz' | 'erde') {
  const map = ladeBild('/material/dorf-' + art + '.webp');
  const normalMap = ladeBild('/material/dorf-' + art + '-relief.webp');
  if (art === 'erde') map.colorSpace = T.SRGBColorSpace;
  for (const bild of [map, normalMap]) {
    bild.wrapS = bild.wrapT = T.RepeatWrapping;
    bild.anisotropy = 4;
    if (art === 'erde') bild.repeat.set(b / 2, t / 2);
  }
  return new T.MeshStandardMaterial({ map, normalMap, roughness: .94, color: art === 'holz' ? S.holzHell : '#ffffff' });
}

function Stadel({ licht }: Pick<Vorgabe, 'licht'>) {
  const { scene, gl } = useThree();
  const { raum, tor, holz, erde } = useMemo(() => ({
    raum: baueStube('stadel', 'figureneditor'), tor: torwand(), holz: werkstoff('holz'), erde: werkstoff('erde'),
  }), []);
  useEffect(() => () => {
    raum.geometrie.dispose();
    tor.dispose();
    for (const m of [holz, erde]) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
  }, [raum, tor, holz, erde]);

  const innen = licht === 'Innenraum', tag = licht === 'Tag';
  const zeit = tag ? STIMMUNG.mittag : innen ? STIMMUNG.nacht : STIMMUNG.daemmerung;
  const fenster = tag ? S.fensterTag : innen ? S.fensterNacht : S.fensterAbend;
  const [x, y, z] = raum.fenster.mitte;
  useLayoutEffect(() => {
    gl.toneMappingExposure = zeit.belichtung;
    scene.backgroundIntensity = tag ? .55 : innen ? .035 : .16;
    if (!scene.background || scene.background instanceof T.Color) scene.background = new T.Color(zeit.horizont);
  }, [gl, scene, tag, innen, zeit]);
  useEffect(() => {
    // Das vorhandene Alpenpanorama ist optional und fehlt im Offline-Cache.
    let aktiv = true;
    const alpen = new HDRLoader().load('/himmel/alps_field_1k.hdr', bild => {
      if (!aktiv) return;
      bild.mapping = T.EquirectangularReflectionMapping;
      scene.background = bild;
    }, undefined, () => { /* Die Horizontfarbe bleibt. */ });
    return () => { aktiv = false; if (scene.background === alpen) scene.background = null; alpen.dispose(); };
  }, [scene]);

  return <>
    {/* Erde bündig über den 3 cm hohen Dielen. Der Stand ist eben. */}
    <mesh geometry={raum.geometrie} position-y={-.031} castShadow receiveShadow>
      <meshStandardMaterial vertexColors flatShading roughness={.95} />
    </mesh>
    <mesh geometry={tor} material={holz} castShadow receiveShadow />
    <mesh rotation-x={-Math.PI/2} material={erde} receiveShadow>
      <planeGeometry args={[b, t]} />
    </mesh>
    {/* Streulicht im Stadel, flache Sonne durchs Tor. Einfallsrichtung lokal
        am Tor ausgerichtet. Helligkeit und Farbe aus den Tagesstimmungen. */}
    <hemisphereLight args={[zeit.umgebung, S.erde, zeit.umgebungStaerke * .52]} />
    <directionalLight position={[1.24, .72, t/2]} color={zeit.sonne} intensity={zeit.sonneStaerke}
      castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3}
      shadow-camera-near={.05} shadow-camera-far={10} shadow-normalBias={.004} />
    {/* Fenster und Laterne wie in Stube.tsx, quadratischer Lichtabfall.
        Die Fensterfläche wird durch eine Quelle knapp innen angenähert.
        26/22 cd am Fenster, 2,4 cd an der Glut, 12 cd als Innenlicht gesetzt. */}
    <pointLight position={[x, y + .3, z + .18]} color={fenster} intensity={tag ? 26 : innen ? 3.5 : 22} decay={2} />
    <pointLight position={raum.glut} color={S.glut} intensity={innen ? 12 : 2.4} decay={2} />
  </>;
}

export function Figurenbuehne({ wahl, gruppe, licht, blick }: Vorgabe) {
  return <Canvas flat shadows dpr={[1, 2]} gl={{ antialias: false }}>
    <Kamera wahl={wahl} gruppe={gruppe} blick={blick} />
    <Stadel licht={licht} />
    <Suspense fallback={null}><Figur wahl={wahl} /></Suspense>
  </Canvas>;
}
