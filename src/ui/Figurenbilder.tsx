/** Ein Standbild pro Kopf. Alle Ausschnitte teilen sich Leinwand, Modell und Texturen. */
import { memo, Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { uebersetze } from '../scenes/vorladen.js';
import { alleProgrammeBereit, programmschritte, teileWerkstoffe } from './stubenstart.js';
import { inHaeppchen, naechstesBild } from '../world/stubenbau.js';
import { holeTexturen } from '../world/bildspeicher.js';
import { bereiteSkelett, gestaltPfad, HELD_CLIPS, legeGestaltAn, type HeldWahl } from '../spieler/held.js';
import { formeGesicht } from '../spieler/gesichtsform.js';
import { straehnenBereit } from '../spieler/straehnen.js';
import { haltungFuer } from '../spieler/koerpermass.js';
import { entwurf, massstab, mitVorlage } from '../spieler/figurenwahl.js';
import { glPruefung } from '../world/shaderpruefung.js';
import daten from '../../content/figurenwahl.json';

/** Zwischen Suspense und dem ersten Zeichnen kann die jeweils andere Leinwand
 * dieselben Bildpunkte schon wieder freigeben (D1109). Fehlende Bilder erneut
 * holen und synchron im eigenen Kontext ablegen, bevor die Figur sichtbar wird. */
export async function ladeVorschau(figur: THREE.Object3D, gl: Pick<THREE.WebGLRenderer, 'initTexture'>, aktiv: () => boolean) {
  const bilder = new Set<THREE.Texture>();
  figur.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return;
    for (const m of [o.material].flat()) {
      for (const t of Object.values(m)) if (t instanceof THREE.Texture) bilder.add(t);
    }
  });
  const fehlend = holeTexturen(bilder);
  if (fehlend) await fehlend;
  for (const t of bilder) {
    if (!aktiv()) return false;
    // Nach dem gemeinsamen Entpacken kann der andere Kontext zuerst dran sein.
    const erneut = holeTexturen([t]);
    if (erneut) await erneut;
    if (!aktiv() || !t.image) return false;
    gl.initTexture(t);
  }
  return true;
}

/** So lange wartet das Spielerporträt höchstens auf seine Grafikprogramme. Bis dahin zeigt seine Fläche nur den ruhigen Grund. */
export const NOTFALL_MS = 15000;
/** Im Editor ist die Figur die Hauptsache, dort gilt weiter die kürzere Frist. */
const EDITOR_MS = 4000;

/** Ruft `zeige` genau einmal, sobald `programme` fertig ist, egal wie spät. Melden sie sich bis `notfall` nicht, zeichnet das erste Bild sie
 * wie früher am Stück, damit das Porträt nie dauerhaft fehlt. Nach `abbruch` (Fenster zu) geschieht nichts mehr. */
export async function zeigeWennBereit(programme: (ende: AbortSignal) => Promise<unknown>, zeige: () => void, abbruch: AbortSignal, notfall = NOTFALL_MS): Promise<void> {
  if (abbruch.aborted) return;
  const vorlauf = new AbortController(); let uhr: ReturnType<typeof setTimeout> | undefined, zu = () => {};
  const schluss = new Promise<void>(ok => { zu = ok; uhr = setTimeout(ok, notfall); abbruch.addEventListener('abort', zu, { once: true }); });
  await Promise.race([programme(vorlauf.signal).catch(grund => console.warn('Porträt ohne Vorlauf', grund)), schluss]);
  clearTimeout(uhr); abbruch.removeEventListener('abort', zu); vorlauf.abort();
  if (!abbruch.aborted) zeige();
}

/** Wartet mit Pausen, bis die Grafikkarte ihre Aufträge abgearbeitet hat. Sonst hält das nächste Hochladen auf sie an (0,2 s, gemessen am 01.01.2027). */
async function karteFrei(gl: THREE.WebGLRenderer, ende: AbortSignal) {
  const k = gl.getContext() as WebGL2RenderingContext, marke = k.fenceSync(k.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!marke) return;
  k.flush(); while (!ende.aborted && k.clientWaitSync(marke, 0, 0) === k.TIMEOUT_EXPIRED) await naechstesBild();
  k.deleteSync(marke);
}

/** Die Figur bleibt verborgen, bis auch ihre Programme übersetzt sind. Jede neue Leinwand übersetzt für sich; ohne Vorlauf stand das Spiel
 * dafür kurz nach jedem Öffnen eines Ortsfensters rund eine Sekunde (Rechenprofil 31.12.2026, D1801). Auftrag, Warten und das Abfragen
 * der Eingänge laufen einzeln mit Pausen, wie bei der Stube. */
export function useVorschauBereit(figur: THREE.Object3D, notfall = EDITOR_MS, /** Nur wenn auf der Leinwand sonst nichts steht. */ vorzeichnen = false) {
  const gl = useThree(s => s.gl), szene = useThree(s => s.scene), kamera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const zu = new AbortController(), aktiv = () => !zu.signal.aborted;
    let teile: (() => void)[] = [];
    figur.visible = false;
    void ladeVorschau(figur, gl, aktiv).then(bereit => !bereit ? undefined : zeigeWennBereit(async ende => {
      await straehnenBereit(); if (ende.aborted) return; // Sonst fehlt ihr Programm im Vorlauf, und das erste Bild hält darauf an.
      await inHaeppchen(programmschritte(gl, szene, kamera), ende); if (ende.aborted) return;
      await uebersetze(gl, figur, kamera, szene, null); await alleProgrammeBereit(gl, ende); if (ende.aborted || !vorzeichnen) return;
      // Das erste Zeichnen lädt Netze und Gesichtsformen hoch. Je Bild ein Werkstoff, auf verborgener Leinwand, sonst stockt es beim Erscheinen.
      gl.domElement.style.visibility = 'hidden'; figur.visible = true; teile = teileWerkstoffe(figur);
      await karteFrei(gl, ende);
      while (teile.length && !ende.aborted) { teile.shift()!(); invalidate(); await naechstesBild(); await karteFrei(gl, ende); }
    }, () => { for (const zeige of teile.splice(0)) zeige(); gl.domElement.style.visibility = ''; figur.visible = true; invalidate(); }, zu.signal, notfall));
    return () => { zu.abort(); for (const zeige of teile.splice(0)) zeige(); }; // Dieselbe Figur kann auf einer neuen Leinwand weiterleben.
  }, [figur, gl, szene, kamera, invalidate, notfall, vorzeichnen]);
}

export function loeseVorschau(figur: THREE.Object3D) {
  figur.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.geometry.userData.gesichtsform) o.geometry.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    if (o.userData.heldEigen || o.name === 'Wimpern' || o.name === 'Straehnen') {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    }
  });
}

function Bildfolge({ wahl, reihe }: { wahl: HeldWahl; reihe: boolean }) {
  const { scene } = useGLTF(gestaltPfad(wahl));
  useBilderBereit(scene);
  const bank = useGLTF(HELD_CLIPS).animations;
  const figur = useMemo(() => {
    const modell = bereiteSkelett(clone(scene), wahl.koerper);
    const stand = haltungFuer(bank, modell, wahl.koerper).find(c => c.name === 'Idle');
    if (stand) {
      const mixer = new THREE.AnimationMixer(modell);
      mixer.clipAction(stand).play();
      mixer.update(0);
    }
    return modell;
  }, [scene, bank, wahl.koerper]);
  useEffect(() => () => loeseVorschau(figur), [figur]);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    let aktiv = true;
    legeGestaltAn(figur, wahl, wahl.kleid === 'waldlaeufer' ? 'oberflaeche' : false);
    invalidate();
    void straehnenBereit().then(() => { if (aktiv) invalidate(); });
    return () => { aktiv = false; };
  }, [figur, wahl, invalidate]);
  useVorschauBereit(figur, reihe ? EDITOR_MS : NOTFALL_MS, !reihe);
  const ziel = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ gl, scene, camera, size }) => {
    gl.clear();
    if (!figur.visible || !(camera instanceof THREE.PerspectiveCamera)) return;
    const w = entwurf(wahl), n = reihe ? daten.koepfe.length : 1;
    // Wie die sechs Tasten: 3 % der Gesamtbreite als Zwischenraum.
    const luecke = reihe ? size.width * .03 : 0;
    const b = (size.width - (n - 1) * luecke) / n, h = size.height;
    camera.aspect = b / h;
    // Größerer Kopf im Porträtstreifen, gleiche Perspektive und Augenhöhe.
    camera.fov = reihe ? 16 : 19;
    camera.updateProjectionMatrix();
    gl.setScissorTest(true);
    for (let i = 0; i < n; i++) {
      if (reihe) formeGesicht(figur, mitVorlage(w, i));
      figur.getObjectByName('Head')!.getWorldPosition(ziel);
      // Gesichtsmitte nach Gesprächskamera D933, mit Platz für Ansatz und Kragen.
      ziel.y += .065 * massstab(w);
      camera.position.copy(ziel);
      camera.position.z -= Math.max(1.19, .79 / camera.aspect) * massstab(w);
      camera.lookAt(ziel);
      gl.setViewport(i * (b + luecke), 0, b, h);
      gl.setScissor(i * (b + luecke), 0, b, h);
      gl.render(scene, camera);
    }
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, h);
  }, 1);
  return <primitive object={figur} />;
}

export const Figurenbilder = memo(function Figurenbilder({ wahl, reihe = false }: { wahl: HeldWahl; reihe?: boolean }) {
  return <Canvas frameloop="demand" dpr={[1, 2]} gl={{ ...glPruefung(), alpha: true, toneMappingExposure: 2.4 }}>
    <hemisphereLight args={['#e3e5e3', '#77716a', 1.05]} />
    <directionalLight position={[2, 2.9, -3.5]} intensity={1.75} color="#fff4e8" />
    <directionalLight position={[-2, 2.5, 2.4]} intensity={.8} color="#dbe5e8" />
    <Suspense fallback={null}><Bildfolge wahl={wahl} reihe={reihe} /></Suspense>
  </Canvas>;
});
