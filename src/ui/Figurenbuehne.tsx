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
import { ladeTalaufnahme, talbild } from '../world/stubental.js';
import { BALLEN, heustapel, milchkanne, strohstreu } from './buehnengeraet.js';
import { groesse } from '../../content/figurenwahl.json';
import { loeseVorschau, useVorschauBereit } from './Figurenbilder.js';
import { glPruefung } from '../world/shaderpruefung.js';
import { ausschnitt, kamerafahrt, type Blick } from './buehnenkamera.js';

type Licht = 'Morgen' | 'Tag' | 'Dämmerung' | 'Innenraum';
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
  useVorschauBereit(figur);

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
    const tiefe = new DepthOfFieldEffect(camera, { focusRange: 1.55, bokehScale: .7 });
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
const links = .77, rechts = 1.61, oben = 2.94;

/** Die Stuben haben zur Kamera hin keine vierte Wand. Gegenüber dem Fenster
 * schließen Bretter den Stadel bis auf einen Durchgang von 84 cm (Setzung). */
export function torwand() {
  const teile: T.BufferGeometry[] = [];
  const brett = (x: number, y: number, breite: number, hoch: number, z: number, tief: number) => {
    const g = new T.BoxGeometry(breite, hoch, tief);
    const { uv, position: p } = g.attributes;
    for (let i = 0; i < uv.count; i++) {
      const u = p.getX(i), v = p.getY(i), w = p.getZ(i);
      if (breite > hoch) uv.setXY(i, y + v + w, (x + u) / 2.4);
      else uv.setXY(i, x + u + w, (y + v) / 2.4);
    }
    g.translate(x, y + hoch / 2, z);
    teile.push(g);
    return g;
  };
  for (const [von, bis, unten] of [[-b/2, links, 0], [rechts, b/2, 0], [links, rechts, oben]]) {
    const zahl = Math.ceil((bis - von) / .2), schritt = (bis - von) / zahl;
    for (let i = 0; i < zahl; i++) {
      // 4–16 mm Schwundfuge (Setzung). Jede Bohle steht auf der Schwelle
      // oder sitzt über dem Sturz, die Ritzen bleiben bis zum Himmel offen.
      const spalt = .004 + .012 * Math.sin(i * 7.27) ** 4;
      brett(von + (i + .5) * schritt, unten, schritt - spalt, h - unten, t/2, .045);
    }
  }
  const pfosten = [-b/2 + .14, -1.32, links - .08, rechts + .08, b/2 - .14];
  for (const x of pfosten) brett(x, 0, .16, h, t/2 - .1, .16);
  brett((links + rechts) / 2, oben, rechts - links, .18, t/2 - .1, .16);
  // Riegel zwischen den Pfosten und Kopfbänder unter dem Dach. Die Enden
  // schließen lotrecht am Pfosten und waagerecht am Riegel an (45°, Setzung).
  const riegel = 2.54;
  for (let i = 1; i < pfosten.length; i++) {
    const a = pfosten[i - 1] + .08, e = pfosten[i] - .08;
    if (a < (links + rechts) / 2 && e > (links + rechts) / 2) continue;
    brett((a + e) / 2, riegel, e - a, .18, t/2 - .1, .16);
    for (const seite of [-1, 1]) {
      const strebe = brett(0, 0, .16, .69, 0, .13);
      const p = strebe.getAttribute('position');
      for (let j = 0; j < p.count; j++) {
        const laenge = .69 + seite * p.getX(j);
        const fuss = p.getY(j) < .3;
        p.setXYZ(j, (seite < 0 ? e : a) + (fuss ? 0 : seite * laenge),
          riegel - (fuss ? laenge : 0), t/2 - .1 + p.getZ(j));
      }
      strebe.computeVertexNormals();
    }
  }
  brett((links + rechts) / 2, 0, rechts - links, .045, t/2 - .1, .26);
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
    if (art === 'erde') bild.repeat.set(b / 3, t / 3);
  }
  const m = new T.MeshStandardMaterial({ map, normalMap, roughness: .97, color: art === 'holz' ? S.holzHell : '#ffffff' });
  // tools/dorftexturen.py: Erde kachelt auf 3 m, beide Reliefkarten tragen
  // in Blau die Höhe. Die dritte Normalkomponente folgt aus x²+y²+z² = 1.
  m.defines = { ...m.defines, USE_PACKED_NORMALMAP: 1 };
  m.normalScale.setScalar(art === 'erde' ? .26 : .6); // Staub in den Fugen, Setzung
  return m;
}

function Geraet() {
  const { kern, garn, halme } = useMemo(heustapel, []);
  const streu = useMemo(strohstreu, []);
  const { korpus, buegel } = useMemo(milchkanne, []);
  useEffect(() => () => {
    for (const netz of [kern, garn, korpus, buegel, halme.geometry]) netz.dispose();
    halme.material.dispose();
    halme.dispose();
    streu.material.dispose();
    streu.geometry.dispose();
    streu.dispose();
  }, [kern, garn, halme, korpus, buegel, streu]);

  return <>
    {BALLEN.map(({ x, y, z, winkel }, i) => <group key={i} position={[x, y, z]} rotation-y={winkel}>
      <mesh geometry={kern} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={.96} />
      </mesh>
      <mesh geometry={garn} receiveShadow>
        <meshStandardMaterial color="#614124" roughness={.88} />
      </mesh>
    </group>)}
    <primitive object={halme} receiveShadow />
    <primitive object={streu} receiveShadow />
    <group position={[.57, 0, 1.28]} rotation-y={-.24}>
      <mesh geometry={korpus} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={.48} metalness={.54} />
      </mesh>
      <mesh geometry={buegel} castShadow receiveShadow>
        <meshStandardMaterial color="#554b40" roughness={.55} metalness={.53} />
      </mesh>
    </group>
  </>;
}

/** Holzrad aus Nabe, Speichen und Felge. Setzungen: knapp 95 cm Durchmesser,
 * 0,22 rad zum Pfosten geneigt. Die tatsächlichen Außenkanten tragen das Rad. */
export function wagenrad() {
  const profil = [[.39, -.038], [.46, -.038], [.47, -.023], [.47, .023],
    [.46, .038], [.39, .038], [.39, -.038]].map(([r, z]) => new T.Vector2(r, z));
  const teile = [new T.LatheGeometry(profil, 48).rotateX(Math.PI / 2),
    new T.CylinderGeometry(.09, .09, .21, 16).rotateX(Math.PI / 2)];
  for (let i = 0; i < 12; i++) {
    teile.push(new T.CylinderGeometry(.017, .025, .32, 8).translate(0, .24, 0).rotateZ(i * Math.PI / 6));
  }
  const rad = mergeGeometries(teile).rotateX(.22);
  for (const g of teile) g.dispose();
  rad.computeBoundingBox();
  const { min, max } = rad.boundingBox!;
  return rad.translate(rechts + .08, -min.y, t/2 - .18 - max.z);
}

function Stadel({ licht }: Pick<Vorgabe, 'licht'>) {
  const { scene, gl } = useThree();
  const { raum, tor, holz, erde, rad } = useMemo(() => ({
    raum: baueStube('stadel', 'figureneditor'), tor: torwand(), holz: werkstoff('holz'), erde: werkstoff('erde'), rad: wagenrad(),
  }), []);
  useEffect(() => () => {
    raum.geometrie.dispose();
    tor.dispose();
    rad.dispose();
    for (const m of [holz, erde]) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
  }, [raum, tor, holz, erde, rad]);

  const innen = licht === 'Innenraum', tag = licht === 'Tag', morgen = licht === 'Morgen';
  const zeit = morgen ? STIMMUNG.nebelmorgen : tag ? STIMMUNG.mittag : innen ? STIMMUNG.nacht : STIMMUNG.daemmerung;
  const fenster = tag || morgen ? S.fensterTag : innen ? S.fensterNacht : S.fensterAbend;
  const [x, y, z] = raum.fenster.mitte;
  // D1650 als Ersatz bis die Aufnahme der Bergwiese bereit ist.
  const tal = useMemo(() => talbild({
    s: zeit, farbe: new T.Color(zeit.sonne).lerp(new T.Color('#afc8e5'), morgen ? .78 : .2),
    wolken: morgen ? .62 : zeit.wolken ?? .32, nacht: innen ? 1 : 0, licht: 1,
  }, false), [zeit, innen, morgen]);
  useEffect(() => {
    const laden = new AbortController();
    void ladeTalaufnahme(tal, innen ? 1 : 0, laden.signal);
    return () => { laden.abort(); tal.dispose(); };
  }, [tal, innen]);
  const brust = useMemo(() => {
    const ziel = new T.Object3D();
    ziel.position.y = 1.17;
    return ziel;
  }, []);
  useLayoutEffect(() => {
    gl.toneMappingExposure = zeit.belichtung;
    scene.backgroundIntensity = morgen ? .29 : tag ? .55 : innen ? .035 : .16;
    if (!scene.background || scene.background instanceof T.Color) scene.background = new T.Color(zeit.horizont);
  }, [gl, scene, tag, innen, morgen, zeit]);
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
    <mesh geometry={rad} material={holz} castShadow receiveShadow />
    <Geraet />
    <mesh rotation-x={-Math.PI/2} material={erde} receiveShadow>
      <planeGeometry args={[b, t]} />
    </mesh>
    {/* 2:1 wie die Leinwand in D1650. Hinter dem Tor, außerhalb der
        Schattenrechnung. Auch ohne den optionalen HDR-Himmel verfügbar. */}
    <mesh position={[2.23, 1.94, 8]} rotation-y={Math.PI}>
      <planeGeometry args={[12, 6]} />
      <meshBasicMaterial map={tal} fog={false} color={morgen ? '#d2dbe3' : tag ? '#ffffff' : '#9a9897'} />
    </mesh>
    {morgen && <fogExp2 attach="fog" args={[zeit.horizont, .049]} />}
    {/* Die Schattenkamera beginnt vor der Torwand. Bei 6 m Breite bilden vier
        Filterpunkte Radius rund 2,3 cm Halbschatten ab (Näherung im Dunst). */}
    <hemisphereLight args={[zeit.umgebung, S.erde, zeit.umgebungStaerke * (morgen ? .85 : .52)]} />
    <directionalLight position={[links + rechts, 1.44, t]} color={zeit.sonne} intensity={zeit.sonneStaerke}
      shadow-radius={morgen ? 4 : 2}
      castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3}
      shadow-camera-near={.05} shadow-camera-far={10} shadow-normalBias={.004} />
    {/* Das diffuse Himmelslicht durch die Öffnung als breite Kegelquelle
        knapp innen, zusätzlich zur direkten Sonne. Auf die Innenbelichtung
        bezogene cd, Höhe 1,86 m und Öffnungswinkel als Setzungen. Das
        Streulicht im Raum nähert die Hemisphäre an. */}
    <primitive object={brust} />
    <spotLight position={[(links + rechts) / 2, 1.86, t / 2 - .2]} target={brust}
      intensity={morgen ? 24 : tag ? 30 : innen ? 1 : 8} color={fenster} decay={2} angle={1.18} penumbra={.72}
      castShadow shadow-mapSize-width={512} shadow-mapSize-height={512}
      shadow-camera-near={.08} shadow-camera-far={8} shadow-normalBias={.004} shadow-radius={4} />
    {/* Fenster und Laterne wie in Stube.tsx, quadratischer Lichtabfall.
        Die Fensterfläche wird durch eine Quelle knapp innen angenähert.
        Morgens 14 cd durch das Fenster, Laterne aus. Lichtstärken als Setzung. */}
    <pointLight position={[x, y + .3, z + .18]} color={fenster} intensity={morgen ? 14 : tag ? 26 : innen ? 3.5 : 22} decay={2} />
    <pointLight position={raum.glut} color={S.glut} intensity={morgen ? 0 : innen ? 12 : 2.4} decay={2} />
  </>;
}

export function Figurenbuehne({ wahl, gruppe, licht, blick }: Vorgabe) {
  return <Canvas flat shadows="percentage" dpr={[1, 2]} gl={{ ...glPruefung(), antialias: false }}>
    <Kamera wahl={wahl} gruppe={gruppe} blick={blick} />
    <Stadel licht={licht} />
    <Suspense fallback={null}><Figur wahl={wahl} /></Suspense>
  </Canvas>;
}
