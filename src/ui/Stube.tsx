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
import { hatEinblick, hatEinrichtung, hatSaal, hatStubenbild, OBERFLAECHE, STUBENSTART, wirksameRaumart, WIRTSSTUBE } from './oberflaeche.js';
import type { Einblick } from './einblick.js';
import { saalgangAn } from '../world/saalgang.js';
import { baueStubenmeldung, Stubengrenze, Stubentor, type Stubenstufe } from './stubenstart.js';
import { LEBENDIG_AN, auswahl } from '../bewohner/lebendig.js';
import type { Werkstatt } from '../spieler/werkstattaufnahme.js';
import type { Bewohneraufnahme } from '../spieler/bewohneraufnahme.js';
import { standClips } from '../spieler/standclips.js';
import { legeTresenkleidAn, TRESENKLEID, tresenTonkarte } from '../spieler/tresenkleid.js';
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { baueWirtSchuerze } from '../spieler/wirt-schuerze.js';
import { baueLidschlag, blickart } from '../spieler/lidschlag.js';
import { FOERSTERSTOFF_STUFE, haltungFuer } from '../spieler/koerpermass.js';
import { SCHNEIDER_AN, schneiderBild } from '../spieler/schneiderstoff.js';
import { straehnenBereit } from '../spieler/straehnen.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Ort, Standhaltung } from '../data/schema.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { ANSICHT, tresenhoehe, WANDTRESEN, WERKBANK, baueStube, type InnenArt } from '../world/stube.js';
import { PALETTE } from '../world/palette.js';
import { glPruefung } from '../world/shaderpruefung.js';
import { bewohnerNahPfad, bewohnerPfad, bewohnerWahl, HELD_CLIPS, bereiteSkelett, legeGestaltAn } from '../spieler/held.js';

const S = PALETTE.stube;
const Stubenbild = lazy(() => import('./Stubenbild.js'));
const Stubenmoebel = lazy(() => import('./Stubenmoebel.js'));
const Saalbild = lazy(() => import('./Saalbild.js'));
const Saalgang = lazy(() => import('./Saalgang.js'));
/** D1729: Gestalt und Haltung hängen vor dem ersten Bild, sonst steht die Person kurz mit ausgebreiteten Armen und Rohstoffen da. */
const nutzeVorBild = STUBENSTART || WIRTSSTUBE ? useLayoutEffect : useEffect;

/** Fensterlicht über den Tag: Morgen und Abend golden, Mittag kühl, Nacht ein Rest Mond. */
function fensterLicht(tageszeit: number): { farbe: THREE.Color; staerke: number } {
  const nacht = tageszeit >= 0.86 || tageszeit < 0.2;
  if (nacht) return { farbe: new THREE.Color(S.fensterNacht), staerke: 0.35 };
  const rand = Math.min(Math.abs(tageszeit - 0.25), Math.abs(tageszeit - 0.8)) < 0.08;
  return rand ? { farbe: new THREE.Color(S.fensterAbend), staerke: 2.2 } : { farbe: new THREE.Color(S.fensterTag), staerke: 2.6 };
}

type Bewohnerbild = { standhaltung?: Standhaltung; ortId: string; figur: string; blick: number; farben?: Ort['farben'] };

const nahPfad = (b: Bewohnerbild | null): string | null => { const w = b && bewohnerWahl(b.figur, b.blick, b.farben, b.ortId); return w ? bewohnerNahPfad(w) ?? null : null; };

const vorgeladen = new Set<string>();
/** D1729: Raumcode, Möbel und Person holen, sobald der Ortsknopf steht. Einmal je Ort, nur Räume mit Stubenbild. */
export function ladeStubeVor(ort: Ort): void {
  if (!(STUBENSTART || hatEinblick(ort.id)) || !hatStubenbild(ort.id) || vorgeladen.has(ort.id)) return;
  vorgeladen.add(ort.id);
  import('./Stubenbild.js').then(m => m.ladeRaumVor(ort.id)).catch(() => { vorgeladen.delete(ort.id); });
  const wahl = ort.art === 'bewohner' && ort.figur ? bewohnerWahl(ort.figur, ort.blick ?? 0, ort.farben, ort.id) : null;
  if (!wahl) return;
  useGLTF.preload(bewohnerNahPfad(wahl) ?? bewohnerPfad(wahl));
  useGLTF.preload(HELD_CLIPS);
  if (traegtTresenkleid(ort.id)) useGLTF.preload(TRESENKLEID);
}

/** D1609: Vom selben Standort aus 1,70 m Bildhöhe auf Brusthöhe (Setzung).
 * Die optische Achse liegt bei 31 % der Bildbreite, auch im schmaleren Format. */
export function stubenObjektiv(cam: THREE.PerspectiveCamera, ziel: [number, number, number], bildformat: number) {
  const tangens = .85 / cam.position.distanceTo(new THREE.Vector3(...ziel));
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangens));
  cam.filmOffset = (.5 - .31) * 2 * tangens * bildformat * cam.getFilmWidth();
}

function Raum({ art, id, tageszeit, kalendertag, geheilt, bewohner, spindOffen, personDa, raumDa }: {
  spindOffen?: boolean; personDa?: () => void; raumDa?: () => void;
  art: InnenArt; id: string; tageszeit: number; kalendertag: number; geheilt: boolean;
  /** Wer hier wohnt; `null` bei einer Zuflucht — die ist leer. */
  bewohner: Bewohnerbild | null;
}) {
  const stuetzt = (LEBENDIG_AN && !!bewohner && (id === 'dorf-wirt' || id === 'dorf-schmied')) || bewohner?.standhaltung === 'tresen' || (id === 'dorf-schmied' && !!bewohner?.standhaltung);
  const ansicht = hatEinrichtung(id) ? ANSICHT[id] : undefined;
  const bau = useMemo(() => ({ ...baueStube(art, id, spindOffen, stuetzt, !LEBENDIG_AN), ...ansicht }), [art, id, spindOffen, stuetzt, ansicht]);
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
    cam.fov = nahAmTresen ? 29 : ansicht?.kamera.fov ?? 52;
    cam.filmOffset = nahAmTresen ? 6.1 : ansicht?.kamera.versatz ?? 9;
    if (OBERFLAECHE && nahAmTresen) stubenObjektiv(cam, ziel, bildformat);
    cam.updateProjectionMatrix();
  }, [camera, bau, ansicht, ziel, nahAmTresen, bildformat]);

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
  const eingerichtet = useCallback(() => raumDa?.(), [raumDa]);
  return (
    <>
      {hatEinrichtung(id)
        ? <Suspense fallback={null}><Stubenmoebel id={id} art={art} fenster={bau.fenster} auge={bau.kamera.ort} tageszeit={tageszeit} kalendertag={kalendertag} geheilt={geheilt} spindOffen={spindOffen} fertig={eingerichtet} /></Suspense>
        : <>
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
        </>}
      {/* In den eingerichteten Stuben steht der alte Ofen nicht mehr; Ofen und Laterne bringen dort ihr eigenes Licht mit (D1745). */}
      {!hatEinrichtung(id) && <pointLight ref={glut} position={bau.glut} color={S.glut} intensity={2.4} distance={6} decay={OBERFLAECHE || LICHTABFALL_AN ? 2 : 1.8} castShadow />}
      <hemisphereLight args={[S.fensterTag, S.erde, fein ? .85 : .45]} />
      {/* Streulicht aus der offenen Tür, an die gleiche Tageszeit wie das Fenster gebunden. */}
      {(fein || (OBERFLAECHE && bewohner)) && (
        <pointLight position={amTresen ? [-.25, 2.15, 2.4] : [bau.kamera.ort[0] * .6 + bau.figur.ort[0] * .4 - .5, 2.05, bau.kamera.ort[2] * .6 + bau.figur.ort[2] * .4]} color={licht.farbe}
                    intensity={(amTresen ? licht.staerke : Math.max(licht.staerke, 1.1)) * 10 * (hatEinrichtung(id) ? ANSICHT[id]?.tageslicht ?? 1 : 1)} distance={8} decay={OBERFLAECHE || LICHTABFALL_AN ? 2 : 1.6} />
      )}
      {spindOffen !== undefined && (
        <pointLight position={[-0.3, 1.8, 1.75]} color={licht.farbe} intensity={licht.staerke * 4.5} distance={5} />
      )}
      {bewohner && (
        <Personenplatz bewohner={bewohner} personDa={personDa}>
          <Bewohner {...bewohner} ort={bau.figur.ort} drehung={bau.figur.drehung} fertig={personDa} />
        </Personenplatz>
      )}
    </>
  );
}

/** D1729: Mit dem Schalter fehlt bei einem Ladefehler nur die Person, der nächste Besuch versucht es neu. */
function Personenplatz({ bewohner, personDa, children }: { bewohner: Bewohnerbild; personDa?: () => void; children: ReactNode }) {
  const platz = <Suspense fallback={null}>{children}</Suspense>;
  if (!personDa) return platz;
  // Nur die feine Fassung vergessen: Die leichte und die Clips benutzt auch die Welt.
  const fehlt = () => { const pfad = nahPfad(bewohner); if (pfad) useGLTF.clear(pfad); personDa(); };
  return <Stubengrenze beiFehler={fehlt}>{platz}</Stubengrenze>;
}

/** D1844: Kleid in der Tresenhaltung, nur für den geschneiderten Wirt in seiner Stube. */
const traegtTresenkleid = (ortId: string) => ortId === 'dorf-wirt' && hatEinblick(ortId) && SCHNEIDER_AN && LEBENDIG_AN;

const HAAR_AM_TRESEN = new THREE.Color(.55, .6, .62);

/** D1844: Nur das geklonte Hautmaterial in der Wirtsstube. Der helle Fleck
 * der Scheibe liegt in der oberen Hälfte. Einfallsrichtung von dort, Verdeckung
 * weiter aus der einen Schattenkarte des Fensters. Das Licht in der
 * Fensternische bleibt auf die Laibung beschränkt.
 * Lineare Wangenwerte (haltung-wirt.jpg / spiel-tresen.png) 0,19/0,49 und
 * 0,028/0,11. Gerundete Startwerte für Fenster bzw. Raumrückwurf vor Tonkurve. */
function fensterlichtAufHaut(scene: THREE.Object3D, tonkarte: THREE.Texture | null) {
  // Im Zielbild ist das Haar dunkelgrau. Das Fensterlicht hebt die hellen Karten sonst fast auf Weiß.
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.userData.heldEigen || !/^Haar_/.test(o.name)) return;
    for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) if (!m.userData.tresenhaar) { m.userData.tresenhaar = true; m.color.multiply(HAAR_AM_TRESEN); }
  });
  const kopf = scene.getObjectByName('Kopf');
  if (!(kopf instanceof THREE.SkinnedMesh) || !kopf.userData.heldEigen) return;
  for (const m of [kopf.material].flat()) {
    if (!(m instanceof THREE.MeshStandardMaterial) || !m.userData.brauen || m.userData.tresenlicht) continue;
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
    m.userData.tresenlicht = true;
    m.customProgramCacheKey = () => schluessel + '-tresenlicht';
    m.onBeforeCompile = function (shader, renderer) {
      vorher.call(this, shader, renderer);
      if (tonkarte) {
        shader.uniforms.tonkarte = { value: tonkarte };
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform sampler2D tonkarte;\nvoid main() {')
          .replace('#include <map_fragment>', `#include <map_fragment>
          // Die gemalten Äderchen leuchten im stärkeren Licht rot auf: halb zum mittleren Hautton ziehen. Augen etwas heller.
          bool auge = vColor.a > .25 && vColor.a < .75;
          vec3 mitteltonHaut = hautTon * dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / dot(hautTon, vec3(.2126, .7152, .0722));
          if (vColor.a > .75) diffuseColor.rgb = mix(diffuseColor.rgb, mitteltonHaut, .5);
          diffuseColor.rgb *= auge ? vec3(1.8) : 4. * texture2D(tonkarte, vMapUv).rgb;`);
      }
      // figurShader setzt lights_fragment_begin bereits ein. Nur der Docht
      // hat in der Stube unbegrenzte Reichweite mit quadratischem Abfall.
      shader.fragmentShader = shader.fragmentShader
        .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `$&
          directLight.color *= pointLight.distance > 0. ? 0. : .3;`)
        .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', `$&
          directLight.color *= vec3(1.1, 1.15, 1.2);
          #if UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS
            directLight.direction = normalize(spotLight.position - geometryPosition
              + mat3(viewMatrix) * vec3(0., .20, -.45));
          #endif`)
        .replace('#include <aomap_fragment>', `
          reflectedLight.indirectDiffuse *= vec3(.4, .45, .5);
          reflectedLight.indirectSpecular *= vColor.a > .25 && vColor.a < .75 ? 1.6 : .35;
          #include <aomap_fragment>`);
    };
    m.needsUpdate = true;
  }
}

function Bewohner({ ortId, figur, blick, farben, ort, drehung, standhaltung, fertig }: Bewohnerbild & {
  fertig?: () => void;
  ort: [number, number, number]; drehung: number;
}) {
  const wahl = useMemo(() => bewohnerWahl(figur, blick, farben, ortId), [figur, blick, farben, ortId]);
  // Dieselbe leichte Gestalt wie draussen (D176) — wer drinnen steht, ist der von der Strasse.
  const g1 = useGLTF(wahl ? bewohnerNahPfad(wahl) ?? bewohnerPfad(wahl) : `/figuren/${figur}.glb`);
  const g2 = useGLTF(wahl ? HELD_CLIPS : `/figuren/${figur}.glb`);
  const g3 = useGLTF(wahl && traegtTresenkleid(ortId) ? TRESENKLEID : wahl ? HELD_CLIPS : `/figuren/${figur}.glb`);
  useBilderBereit(g1.scene);
  const scene = useMemo(() => { const k = klonSkelett(g1.scene); return wahl ? bereiteSkelett(k, wahl.koerper) : k; }, [g1.scene, wahl]);
  const schuerze = useRef<ReturnType<typeof baueWirtSchuerze>>(null);
  const lid = useMemo(() => baueLidschlag(scene, undefined, blickart(ortId)), [scene, ortId]); // Nur die feinen Fassungen haben Lider (D929).
  nutzeVorBild(() => {
    if (wahl) legeGestaltAn(scene, wahl);
    if (traegtTresenkleid(ortId)) fensterlichtAufHaut(scene, tresenTonkarte(g3.scene));
    if ((GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) && wahl) bereiteGelenke(scene, standhaltung);
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
    // Die Schürze ist auf den Körper der leichten Gestalt geschnitten; der feine Wirt trägt seine Weste (D929).
    if (ortId === 'dorf-wirt' && wahl && !bewohnerNahPfad(wahl)) schuerze.current = baueWirtSchuerze(scene);
    const ausziehen = traegtTresenkleid(ortId) ? legeTresenkleidAn(scene, g3.scene) : undefined;
    return () => {
      ausziehen?.();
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
  }, [scene, wahl, ortId, standhaltung, g3.scene]);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const aufnahme = useRef<Bewohneraufnahme>(null);
  nutzeVorBild(() => {
    const bank = wahl ? haltungFuer(g2.animations, scene, wahl.koerper) : g1.animations;
    const auflage = ortId === 'dorf-schmied' ? WERKBANK.hoehe
      : hatStubenbild(ortId) ? tresenhoehe(SCHNEIDER_AN) : WANDTRESEN.sockel + WANDTRESEN.platte;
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
  useEffect(() => {
    if (!fertig) return;
    let lebt = true;
    const bilder: (Promise<unknown> | null)[] = [];
    if (SCHNEIDER_AN) scene.traverse(o => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) bilder.push(schneiderBild(m)); });
    void Promise.allSettled([straehnenBereit(), ...bilder]).then(() => { if (lebt) fertig(); });
    return () => { lebt = false; };
  }, [scene, fertig]);
  useFrame((_, dt) => {
    if (LEBENDIG_AN) aufnahme.current?.loese();
    mixer.update(dt);
    if (LEBENDIG_AN) aufnahme.current?.schritt(dt, true, _.camera.position);
    schuerze.current?.passeAn(); lid?.schritt(Math.min(dt, .1), false, _.camera.position);
    if (GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) stelleGelenke(scene, _.camera.position);
  });
  // Die Gestalten schauen nach −z; `drehung` 0 heisst im Raum: zur Tür, also +π.
  return <primitive object={scene} position={ort} rotation={[0, drehung + Math.PI, 0]} />;
}

/** Im Raum ist nichts anklickbar. Mit der üblichen Zeigeranmeldung wirft die Leinwand einen Fehler, wenn man weggeht, bevor sie steht. */
const OHNE_ZEIGER = () => ({ enabled: false, priority: 0 });
/** Raum und Person bauen sich verborgen auf: mit `?stubenstart=1`, in der neuen Wirtsstube und in eingerichteten Räumen. */
const bautVerdeckt = (id: string) => STUBENSTART || hatEinblick(id) || hatEinrichtung(id) || hatSaal(id);
/** Diese Räume entstehen schon, wenn man vor der Tür steht; „Eintreten“ blendet sie nur noch ein. */
export const bautVorDerTuer = (id: string) => hatEinblick(id) || hatEinrichtung(id) || hatSaal(id);
/** So weit darf die Tageszeit laufen, bevor ein wartender Raum sein Licht neu bekommt: rund anderthalb Minuten vor der Tür. Setzung. */
const LICHT_ALT = .06;

export function Stube({ ort, standhaltung, tageszeit: jetzt, gezeigt = true, spindOffen, kalendertag = 0, geheilt = false, einblick, nah, bettrast }: {
  bettrast?: { knopf: React.RefObject<HTMLButtonElement | null>; taste: string; raste: () => void };
  /** D1782: Weiter Blick vor dem Gespräch. `nah`: Die Kamera steht am Tresen, das Gesprächsfeld darf kommen. */
  einblick?: Einblick; nah?: () => void;
  /** Falsch: Der Raum entsteht verborgen, solange man noch vor der Tür steht. */
  gezeigt?: boolean;
  ort: Ort; standhaltung?: Standhaltung; tageszeit: number; spindOffen?: boolean; kalendertag?: number; geheilt?: boolean;
}) {
  const bewohner = useMemo<Bewohnerbild | null>(() => (ort.art === 'bewohner' && ort.figur
    ? { standhaltung: LEBENDIG_AN ? undefined : standhaltung, ortId: ort.id, figur: ort.figur, blick: ort.blick ?? 0, farben: ort.farben } : null), [ort, standhaltung]);
  // Draußen läuft die Uhr weiter. Ein neues Licht hieße den Raum neu bauen, darum gilt die Zeit vom Beginn, bis sie zu alt ist.
  const [zeit, setZeit] = useState(jetzt), lauf = Math.abs(jetzt - zeit), alt = Math.min(lauf, 1 - lauf) > LICHT_ALT;
  // D1832: Im langen Saal geht man (aus mit `?saalgang=0`). Solange man drin ist, bleibt das Licht stehen.
  const gang = wirksameRaumart(ort) === 'saal-lang' && saalgangAn(location.search);
  const [amBett, setAmBett] = useState(false);
  useEffect(() => { if (alt && !(gang && gezeigt)) setZeit(jetzt); }, [alt, jetzt, gang, gezeigt]);
  const tageszeit = bautVorDerTuer(ort.id) ? zeit : jetzt;
  // D1729: Ohne Schalter steht die Stufe von Beginn an auf „offen“ und nichts wartet.
  const [stufe, setStufe] = useState<Stubenstufe>(bautVerdeckt(ort.id) ? 'baut' : 'offen');
  const meldung = useMemo(() => bautVerdeckt(ort.id) ? baueStubenmeldung(!!bewohner) : null, [bewohner, ort.id]);
  // D1782: Die Fahrt beginnt erst, wenn Raum und Person zu sehen sind.
  useEffect(() => { if (gezeigt && stufe === 'offen') einblick?.bereit(); }, [gezeigt, stufe, einblick]);
  if (!ort.innen) return null;
  const huelle = { position: 'fixed', inset: 0, zIndex: 29, background: '#0b0d0c', visibility: gezeigt && stufe === 'offen' ? undefined : 'hidden' } as const;
  const steht = stufe === 'baut' || stufe === 'ruht';
  const tor = meldung && <Stubentor meldung={meldung} stufe={stufe} setze={setStufe} gezeigt={gezeigt} />;
  if (hatStubenbild(ort.id)) return (
    <div style={huelle} data-stubenstufe={stufe} onClick={() => { if (einblick?.beende()) nah?.(); }}>
      <Canvas key={ort.id} events={OHNE_ZEIGER} frameloop={steht ? 'never' : bewohner ? 'always' : 'demand'} shadows={{ type: THREE.PCFShadowMap }}
              onCreated={({ gl }) => {
                // Setzung für die feste Nachtaufnahme. Die Flamme bleibt bei 10 cd,
                // die kürzere Belichtung fängt die nahen Reflexe am Brenner ab.
                if (ort.id === 'torfstadel') gl.toneMappingExposure = .16;
              }}
              dpr={1} camera={{ fov: 35, near: .05, far: 32 }} gl={{ ...glPruefung(), antialias: true }}>
        <Suspense fallback={null}>
          <Stubenbild id={ort.id} tageszeit={tageszeit} kalendertag={kalendertag} geheilt={geheilt} fertig={meldung?.raumDa} einblick={einblick} nah={nah} />
          {bewohner && <Personenplatz bewohner={bewohner} personDa={meldung?.personDa}><Bewohner {...bewohner} ort={[0, 0, 0]} drehung={0} fertig={meldung?.personDa} /></Personenplatz>}
        </Suspense>
        {tor}
      </Canvas>
    </div>
  );
  // D1801: Eigener Nebel, sonst verschwände die Rückwand in 13 m. Alles steht still, ein Bild je Änderung genügt.
  if (wirksameRaumart(ort) === 'saal-lang') return (
    <div style={huelle} data-stubenstufe={stufe}>
      <Canvas events={OHNE_ZEIGER} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.5]} frameloop={steht ? 'never' : gang && gezeigt ? 'always' : 'demand'} camera={{ fov: 60, near: .05, far: 60 }} gl={{ ...glPruefung(), antialias: true }}
              onCreated={({ scene }) => { scene.fog = new THREE.Fog(S.dunst, 8, 40); scene.background = new THREE.Color('#0b0d0c'); }}>
        <Suspense fallback={null}><Saalbild tageszeit={tageszeit} kalendertag={kalendertag} geheilt={geheilt} fertig={meldung?.raumDa} /></Suspense>
        {gang && gezeigt && <Suspense fallback={null}><Saalgang aktiv={stufe === 'offen'} meldeBett={setAmBett} /></Suspense>}
        {tor}
      </Canvas>
      {gang && gezeigt && amBett && bettrast && ort.betthinweis && (
        <button ref={bettrast.knopf} type="button" className="brach-knopf haupt" onClick={() => bettrast.raste()}
          style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)' }}>
          {ort.betthinweis}<span aria-hidden="true" className="brach-taste"> · {bettrast.taste}</span>
        </button>
      )}
    </div>
  );
  // Im eingerichteten Raum ohne Person steht alles still, auch Licht und Kamera. Dort genügt ein Bild je Änderung; `Stubenmoebel` bestellt es.
  const ruht = OBERFLAECHE && hatEinrichtung(ort.id) && !bewohner;
  return (
    <div style={huelle} data-stubenstufe={stufe}>
      {/* Die Schattenart ausdrücklich: Bei bloßem `shadows` setzt three.js sie erst im ersten Bild um, und der ganze Vorlauf übersetzt für die falsche (31.12.2026). */}
      <Canvas events={OHNE_ZEIGER} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.5]} frameloop={steht ? 'never' : ruht ? 'demand' : 'always'} camera={{ fov: 52, near: 0.05, far: 40 }}
              gl={{ ...glPruefung(), antialias: true }}
              onCreated={({ scene }) => { scene.fog = new THREE.Fog(S.dunst, 4, 14); scene.background = new THREE.Color('#0b0d0c'); if (!hatEinrichtung(ort.id)) meldung?.raumDa(); }}>
        <Raum spindOffen={spindOffen} art={ort.innen} id={ort.id} tageszeit={tageszeit} kalendertag={kalendertag} geheilt={geheilt} bewohner={bewohner} personDa={meldung?.personDa} raumDa={meldung?.raumDa} />
        {tor}
      </Canvas>
    </div>
  );
}
