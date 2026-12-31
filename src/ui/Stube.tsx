/**
 * BRACHLAND — der Raum hinter dem Ortsfenster (D242, G-36)
 *
 * Ein eigener kleiner Canvas wie Kampfbühne und Heldeneditor: Der Raum aus `world/stube.ts`, der
 * Bewohner in derselben Gestalt wie draussen (`bewohnerWahl`, gleiche Saat), Licht von zwei
 * Seiten — kalt oder golden durchs Fenster je nach Tageszeit, warm und flackernd von der Glut.
 * Dämmerung und eine Lichtquelle, die man sieht: dieselbe Regel wie draussen (ADR-0012).
 *
 * Die Welt steht still, solange der Raum offen ist (`angehalten`) — zwei Canvas gleichzeitig
 * wären auf dem Zielgerät ein halber Frame zu viel.
 */
import { LICHTABFALL_AN } from '../engine/physik.js';
import { hatStubenbild, OBERFLAECHE } from './oberflaeche.js';
import { LEBENDIG_AN, auswahl } from '../bewohner/lebendig.js';
import type { Werkstatt } from '../spieler/werkstattaufnahme.js';
import type { Bewohneraufnahme } from '../spieler/bewohneraufnahme.js';
import { standClips } from '../spieler/standclips.js';
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { baueWirtSchuerze } from '../spieler/wirt-schuerze.js';
import { baueLidschlag } from '../spieler/lidschlag.js';
import { FOERSTERSTOFF_STUFE, haltungFuer } from '../spieler/koerpermass.js';
import { SCHNEIDER_AN } from '../spieler/schneiderstoff.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Ort, Standhaltung } from '../data/schema.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { TRESEN, WANDTRESEN, WERKBANK, baueStube, type InnenArt } from '../world/stube.js';
import { PALETTE } from '../world/palette.js';
import { bewohnerNahPfad, bewohnerPfad, bewohnerWahl, HELD_CLIPS, bereiteSkelett, legeGestaltAn } from '../spieler/held.js';

const S = PALETTE.stube;
const Stubenbild = lazy(() => import('./Stubenbild.js'));

/** Fensterlicht über den Tag: Morgen und Abend golden, Mittag kühl, Nacht ein Rest Mond. */
function fensterLicht(tageszeit: number): { farbe: THREE.Color; staerke: number } {
  const nacht = tageszeit >= 0.86 || tageszeit < 0.2;
  if (nacht) return { farbe: new THREE.Color(S.fensterNacht), staerke: 0.35 };
  const rand = Math.min(Math.abs(tageszeit - 0.25), Math.abs(tageszeit - 0.8)) < 0.08;
  return rand ? { farbe: new THREE.Color(S.fensterAbend), staerke: 2.2 } : { farbe: new THREE.Color(S.fensterTag), staerke: 2.6 };
}

type Bewohnerbild = { standhaltung?: Standhaltung; ortId: string; figur: string; blick: number; farben?: Ort['farben'] };

const nahPfad = (b: Bewohnerbild | null): string | null => { const w = b && bewohnerWahl(b.figur, b.blick, b.farben, b.ortId); return w ? bewohnerNahPfad(w) ?? null : null; };

/** D1609: Vom selben Standort aus 1,70 m Bildhöhe auf Brusthöhe (Setzung).
 * Die optische Achse liegt bei 31 % der Bildbreite, auch im schmaleren Format. */
export function stubenObjektiv(cam: THREE.PerspectiveCamera, ziel: [number, number, number], bildformat: number) {
  const tangens = .85 / cam.position.distanceTo(new THREE.Vector3(...ziel));
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangens));
  cam.filmOffset = (.5 - .31) * 2 * tangens * bildformat * cam.getFilmWidth();
}

function Raum({ art, id, tageszeit, bewohner, spindOffen }: {
  spindOffen?: boolean;
  art: InnenArt; id: string; tageszeit: number;
  /** Wer hier wohnt; `null` bei einer Zuflucht — die ist leer. */
  bewohner: Bewohnerbild | null;
}) {
  const stuetzt = (LEBENDIG_AN && !!bewohner && (id === 'dorf-wirt' || id === 'dorf-schmied')) || bewohner?.standhaltung === 'tresen' || (id === 'dorf-schmied' && !!bewohner?.standhaltung);
  const bau = useMemo(() => baueStube(art, id, spindOffen, stuetzt, !LEBENDIG_AN), [art, id, spindOffen, stuetzt]);
  useEffect(() => () => bau.geometrie.dispose(), [bau]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0,
  }), []);
  const licht = useMemo(() => fensterLicht(tageszeit), [tageszeit]);
  const glut = useRef<THREE.PointLight>(null);
  const uhr = useRef(0);
  const { camera, size } = useThree();
  // Am Tresen bleibt der Blick in der Tür, der Gesprächspartner links neben dem Dialog.
  const amTresen = id === 'dorf-wirt';
  // D1353, D1354: Die feinen Fassungen von Förster und Schmiedin (ausser mit `?dorfneu=0`) stehen im Gespräch so nah wie der Wirt; sonst verdeckte das Fenster den Förster.
  const fein = amTresen || (id === 'dorf-foerster' || id === 'dorf-schmied') && !!nahPfad(bewohner);
  const nahAmTresen = (fein || (OBERFLAECHE && !!bewohner)) && size.width >= 880 && size.width >= 1.2 * size.height;
  const bildformat = OBERFLAECHE ? size.width / size.height : 1;
  const ziel = useMemo<[number, number, number]>(() => nahAmTresen
    ? [bau.figur.ort[0], 1.13, bau.figur.ort[2]] : bau.kamera.ziel, [bau, nahAmTresen]);

  useEffect(() => {
    camera.position.set(...bau.kamera.ort);
    camera.lookAt(...ziel);
    // Die Karte des Ortsfensters steht rechts: Bild per Lens-Shift nach links schieben, statt die
    // Kamera zu drehen — so bleibt die Perspektive die aus der Tür.
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = nahAmTresen ? 29 : 52;
    cam.filmOffset = nahAmTresen ? 6.1 : 9;
    if (OBERFLAECHE && nahAmTresen) stubenObjektiv(cam, ziel, bildformat);
    cam.updateProjectionMatrix();
  }, [camera, bau, ziel, nahAmTresen, bildformat]);

  useFrame((_, dt) => {
    // Ruhendes Gesprächsbild: weder Kamerawippen noch wechselnde Helligkeit.
    if (OBERFLAECHE) return;
    uhr.current += dt;
    // Flackern aus zwei Sinus mit krummem Verhältnis — kein Takt, den man mitzählt.
    if (glut.current) glut.current.intensity = 2.4 + Math.sin(uhr.current * 7.3) * 0.25 + Math.sin(uhr.current * 2.9) * 0.4;
    // Die Kamera atmet: Man steht in der Tür, man ist kein Stativ.
    camera.position.x = bau.kamera.ort[0] + Math.sin(uhr.current * 0.3) * 0.05;
    camera.position.y = bau.kamera.ort[1] + Math.sin(uhr.current * 0.47) * 0.02;
    camera.lookAt(...ziel);
  });

  const [fx, fy, fz] = bau.fenster.mitte;
  return (
    <>
      <mesh geometry={bau.geometrie} material={material} castShadow receiveShadow />
      {/* Die Scheibe: hell, nicht beleuchtet — das Draussen. */}
      <mesh position={[fx, fy, fz - 0.02]}>
        <planeGeometry args={[bau.fenster.breite, bau.fenster.hoehe]} />
        <meshBasicMaterial color={licht.farbe} toneMapped={false} />
      </mesh>
      <spotLight position={[fx, fy + 0.8, fz - 3]} target-position={[fx * 0.5, 0, 0]}
                 angle={0.55} penumbra={0.8} decay={OBERFLAECHE || LICHTABFALL_AN ? 2 : 1.2} distance={14}
                 color={licht.farbe} intensity={licht.staerke * 6} castShadow
                 shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <pointLight ref={glut} position={bau.glut} color={S.glut} intensity={2.4} distance={6} decay={OBERFLAECHE || LICHTABFALL_AN ? 2 : 1.8} castShadow />
      <hemisphereLight args={[S.fensterTag, S.erde, fein ? .85 : .45]} />
      {/* Streulicht aus der offenen Tür, an die gleiche Tageszeit wie das Fenster gebunden. */}
      {(fein || (OBERFLAECHE && bewohner)) && (
        <pointLight position={amTresen ? [-.25, 2.15, 2.4] : [bau.kamera.ort[0] * .6 + bau.figur.ort[0] * .4 - .5, 2.05, bau.kamera.ort[2] * .6 + bau.figur.ort[2] * .4]} color={licht.farbe}
                    intensity={(amTresen ? licht.staerke : Math.max(licht.staerke, 1.1)) * 10} distance={8} decay={OBERFLAECHE || LICHTABFALL_AN ? 2 : 1.6} />
      )}
      {spindOffen !== undefined && (
        <pointLight position={[-0.3, 1.8, 1.75]} color={licht.farbe} intensity={licht.staerke * 4.5} distance={5} />
      )}
      {bewohner && (
        <Suspense fallback={null}>
          <Bewohner {...bewohner} ort={bau.figur.ort} drehung={bau.figur.drehung} />
        </Suspense>
      )}
    </>
  );
}

function Bewohner({ ortId, figur, blick, farben, ort, drehung, standhaltung }: Bewohnerbild & {
  ort: [number, number, number]; drehung: number;
}) {
  const wahl = useMemo(() => bewohnerWahl(figur, blick, farben, ortId), [figur, blick, farben, ortId]);
  // Dieselbe leichte Gestalt wie draussen (D176) — wer drinnen steht, ist der von der Strasse.
  const g1 = useGLTF(wahl ? bewohnerNahPfad(wahl) ?? bewohnerPfad(wahl) : `/figuren/${figur}.glb`);
  const g2 = useGLTF(wahl ? HELD_CLIPS : `/figuren/${figur}.glb`);
  useBilderBereit(g1.scene);
  const scene = useMemo(() => { const k = klonSkelett(g1.scene); return wahl ? bereiteSkelett(k, wahl.koerper) : k; }, [g1.scene, wahl]);
  const schuerze = useRef<ReturnType<typeof baueWirtSchuerze>>(null);
  const lid = useMemo(() => baueLidschlag(scene), [scene]); // Nur die feinen Fassungen haben Lider (D929).
  useEffect(() => {
    if (wahl) legeGestaltAn(scene, wahl);
    if ((GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) && wahl) bereiteGelenke(scene, standhaltung);
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
    // Die Schürze ist auf den Körper der leichten Gestalt geschnitten; der feine Wirt trägt seine Weste (D929).
    if (ortId === 'dorf-wirt' && wahl && !bewohnerNahPfad(wahl)) schuerze.current = baueWirtSchuerze(scene);
    return () => {
      schuerze.current?.loese();
      schuerze.current = null;
      if (SCHNEIDER_AN) scene.traverse(o => {
        if (o instanceof THREE.SkinnedMesh && o.geometry.userData.aermelEigen) o.geometry.dispose();
      });
      if (!hatStubenbild(ortId)) return;
      // Nur die geklonten Materialien und Knochenpaletten gehören diesem Canvas.
      // Bilddaten, Ausgangsnetze und Clips bleiben im gemeinsamen Vorrat der Welt.
      const skelette = new Set<THREE.Skeleton>();
      scene.traverse(o => {
        if (o instanceof THREE.SkinnedMesh) skelette.add(o.skeleton);
        if (o instanceof THREE.Mesh && o.userData.heldEigen) {
          for (const m of [o.material].flat()) m.dispose();
        }
      });
      for (const s of skelette) s.dispose();
    };
  }, [scene, wahl, ortId, standhaltung]);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const aufnahme = useRef<Bewohneraufnahme>(null);
  useEffect(() => {
    const bank = wahl ? haltungFuer(g2.animations, scene, wahl.koerper) : g1.animations;
    const auflage = ortId === 'dorf-schmied' ? WERKBANK.hoehe
      : hatStubenbild(ortId) ? TRESEN.hoehe : WANDTRESEN.sockel + WANDTRESEN.platte;
    let aktiv = true;
    let werk: Werkstatt | undefined;
    if (LEBENDIG_AN && wahl && auswahl(ortId, true).length) {
      void import('../spieler/bewohneraufnahme.js').then(async m => {
        const daten = await m.ladeAufnahmen();
        const tisch = ortId === 'dorf-wirt' || ortId === 'dorf-schmied' ? auflage : undefined;
        if (!aktiv) return;
        werk = ortId === 'dorf-schmied' ? await m.ladeWerkstatt() : undefined;
        if (!aktiv) { werk?.entsorge(); return; }
        try {
          aufnahme.current = m.baueAufnahme(daten, scene, bank, ortId, true, tisch, werk);
        } finally {
          if (!aufnahme.current) { werk?.entsorge(); werk = undefined; }
        }
      }).catch(e => console.warn('Bewohner bleibt bei der Clipbank', e));
    }
    const clips = standhaltung && wahl ? standClips(bank, scene, wahl.koerper, standhaltung, auflage) : bank;
    // D1575: Nur im direkten Aufruf der Probe beide Hände wie im Fotolauf
    // neben der Hose zeigen. Idle_Ruhig verschränkt die Arme vor der Weste.
    const probe = !SCHNEIDER_AN && FOERSTERSTOFF_STUFE === 5 && wahl?.eigen === 'm-foerster'
      && new URLSearchParams(location.search).get('stube') === ortId;
    const stand = probe ? 'Idle' : wahl ? 'Idle_Ruhig' : 'Idle_Neutral';
    const c = clips.find(a => a.name === stand) ?? clips.find(a => a.name === 'Idle') ?? clips[0];
    if (c) mixer.clipAction(c).play();
    return () => {
      aktiv = false;
      aufnahme.current?.loese();
      aufnahme.current = null;
      werk?.entsorge();
      mixer.stopAllAction();
      if (hatStubenbild(ortId)) mixer.uncacheRoot(scene);
    };
  }, [mixer, scene, g1.animations, g2.animations, wahl, ortId, standhaltung]);
  useFrame((_, dt) => {
    if (LEBENDIG_AN) aufnahme.current?.loese();
    mixer.update(dt);
    if (LEBENDIG_AN) aufnahme.current?.schritt(dt, true, _.camera.position);
    schuerze.current?.passeAn(); lid?.schritt(Math.min(dt, .1));
    if (GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) stelleGelenke(scene, _.camera.position);
  });
  // Die Gestalten schauen nach −z; `drehung` 0 heisst im Raum: zur Tür, also +π.
  return <primitive object={scene} position={ort} rotation={[0, drehung + Math.PI, 0]} />;
}

export function Stube({ ort, standhaltung, tageszeit, spindOffen, kalendertag = 0, geheilt = false }: {
  ort: Ort; standhaltung?: Standhaltung; tageszeit: number; spindOffen?: boolean; kalendertag?: number; geheilt?: boolean;
}) {
  const bewohner = useMemo<Bewohnerbild | null>(() => (ort.art === 'bewohner' && ort.figur
    ? { standhaltung: LEBENDIG_AN ? undefined : standhaltung, ortId: ort.id, figur: ort.figur, blick: ort.blick ?? 0, farben: ort.farben } : null), [ort, standhaltung]);
  if (!ort.innen) return null;
  if (hatStubenbild(ort.id)) return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 29, background: '#0b0d0c' }}>
      <Canvas key={ort.id} frameloop={bewohner ? 'always' : 'demand'} shadows={{ type: THREE.PCFShadowMap }}
              onCreated={({ gl }) => {
                // Setzung für die feste Nachtaufnahme. Die Flamme bleibt bei 10 cd,
                // die kürzere Belichtung fängt die nahen Reflexe am Brenner ab.
                if (ort.id === 'torfstadel') gl.toneMappingExposure = .16;
              }}
              dpr={1} camera={{ fov: 35, near: .05, far: 32 }} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <Stubenbild id={ort.id} tageszeit={tageszeit} kalendertag={kalendertag} geheilt={geheilt} />
          {bewohner && <Suspense fallback={null}><Bewohner {...bewohner} ort={[0, 0, 0]} drehung={0} /></Suspense>}
        </Suspense>
      </Canvas>
    </div>
  );
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 29, background: '#0b0d0c' }}>
      <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 52, near: 0.05, far: 40 }}
              gl={{ antialias: true }}
              onCreated={({ scene }) => { scene.fog = new THREE.Fog(S.dunst, 4, 14); scene.background = new THREE.Color('#0b0d0c'); }}>
        <Raum spindOffen={spindOffen} art={ort.innen} id={ort.id} tageszeit={tageszeit} bewohner={bewohner} />
      </Canvas>
    </div>
  );
}
