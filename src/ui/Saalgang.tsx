/** D1832, Versuch „begehbar“ (Flo, 01.01.2027): Figur, Kamera und Eingabe im langen Saal, nur mit `saal=1&saalgang=1`.
 * Die Welt steht dahinter. Nichts hier schreibt in die Weltposition oder den Spielstand. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RIG_MENSCH } from '../figur/ebenen.js';
import { gangMischung, type Gang } from '../figur/fortbewegung.js';
import { FORM, GELENKE_AN } from '../figur/gelenke.js';
import { Koerperfein, PosenTraegheit, messeGang, sammleKnochen, type FeinEingabe } from '../figur/laufzeit.js';
import { FIGUR } from '../figur/werte.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { NEIGUNG_MAX, NEIGUNG_MIN } from '../spieler/blickneigung.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { HELD_CLIPS, STANDARD_HELD, bereiteSkelett, gestaltPfad, legeGestaltAn, useHeldWahl, type HeldWahl } from '../spieler/held.js';
import { Kamerafahrt } from '../spieler/kamerafrei.js';
import { haltungFuer } from '../spieler/koerpermass.js';
import { baueLidschlag } from '../spieler/lidschlag.js';
import { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { benutzeSteuerung } from '../spieler/steuerung.js';
import { RENNEN } from '../spieler/tempo.js';
import { bildzeiten, gehSchritt, KAMERAFELD, lenkeSaalweg, neuerGang, neuerSaalweg, saalprobeAn, saalwegAn, START } from '../world/saalgang.js';
import { loeseVorschau, useVorschauBereit } from './Figurenbilder.js';

/** Kamera: Brusthöhe, Arm und kürzester Arm in m, Bildwinkel in Grad, Blick beim Eintreten leicht von oben. */
const BRUST = 1.3, ARM = 1.8, ARM_MIN = .6, WINKEL = 60, NEIGUNG_START = .12;
const boden = () => 0;
/** Messweg: So lange steht die sichtbare Figur, bevor er beginnt; so zählt ihr erstes Zeichnen nicht als Gehen. */
const WARTE_S = 1;

function Figur({ wahl, aktiv }: { wahl: HeldWahl; aktiv: boolean }) {
  const { scene } = useGLTF(gestaltPfad(wahl));
  useBilderBereit(scene);
  const bank = useGLTF(HELD_CLIPS).animations;
  const gl = useThree(s => s.gl);
  const holen = useThree(s => s.get);
  // Erst im Raum hört die Figur mit: Davor gehört die Tastatur der Welt.
  const eingabe = benutzeSteuerung(aktiv ? gl.domElement : null);
  const figur = useMemo(() => bereiteSkelett(klonSkelett(scene), wahl.koerper), [scene, wahl.koerper]);
  const huelle = useRef<THREE.Group>(null);
  const spiel = useMemo(() => {
    const clips = haltungFuer(bank, figur, wahl.koerper), finde = (name: string) => clips.find(c => c.name === name);
    // Nur der Gehclip. Sein wirkliches Tempo über Grund wird am Aufstandspunkt gemessen, wie in der Welt: So rutschen die Füße nicht.
    const art = FIGUR.gang.stufen[0]!, clip = finde(art.clip)!;
    const knochen = (name: string | undefined) => (name ? figur.getObjectByName(name) : undefined);
    const fuesse = RIG_MENSCH.beine.map(b => knochen(b.fuss)).filter((o): o is THREE.Object3D => !!o), ballen = RIG_MENSCH.beine.map(b => knochen(b.ballen)).filter((o): o is THREE.Object3D => !!o);
    const mass = messeGang(figur, clip, fuesse, FIGUR.gang.standHoehe, 64, ballen.length === fuesse.length ? { ballen, mass: FIGUR.gang.sohle } : undefined);
    const gehen: Gang = { tempo: mass.tempo ?? art.tempo, dauer: clip.duration };
    const mixer = new THREE.AnimationMixer(figur);
    const stand = mixer.clipAction(finde('Idle')!), schritt = mixer.clipAction(clip);
    const fein: FeinEingabe = { steht: true, gier: START.gier, tempo: 0, rennen: RENNEN, straff: 0, fokus: null, hoeheAn: boden, fuesse: true, halten: true, staerke: 1, weite: 1 };
    return {
      mixer, stand, schritt, gehen, fein, zyklus: 0, weg: saalwegAn(location.search) ? neuerSaalweg() : null, gewartet: 0, zeiten: [] as number[], gemeldet: false,
      gang: neuerGang(), gier: START.gier as number, neigung: NEIGUNG_START, richtung: START.gier as number,
      feinwerk: new Koerperfein(figur, RIG_MENSCH), pose: new PosenTraegheit(sammleKnochen(figur)),
      lid: baueLidschlag(figur), sohle: baueSohlenkontakt(figur),
      kamera: new Kamerafahrt(KAMERAFELD, boden), brust: new THREE.Vector3(), wunsch: new THREE.Vector3(),
    };
  }, [bank, figur, wahl.koerper]);

  useLayoutEffect(() => {
    const fern = new THREE.Vector3(0, 0, FORM.nah + 1);
    if (GELENKE_AN) stelleGelenke(figur, fern);
    legeGestaltAn(figur, wahl, wahl.kleid === 'waldlaeufer' ? 'oberflaeche' : false);
    if (GELENKE_AN) bereiteGelenke(figur);
    figur.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    return () => { if (GELENKE_AN) stelleGelenke(figur, fern); };
  }, [figur, wahl]);
  useLayoutEffect(() => {
    spiel.stand.play(); spiel.schritt.play(); spiel.schritt.setEffectiveWeight(0); spiel.schritt.timeScale = 0;
    spiel.stand.setEffectiveWeight(1); spiel.mixer.update(0);
    return () => { spiel.mixer.stopAllAction(); loeseVorschau(figur); };
  }, [figur, spiel]);
  useVorschauBereit(figur);
  useEffect(() => {
    if (!saalprobeAn(location.search)) return;
    const w = window as unknown as { __saalgang?: object };
    w.__saalgang = {
      gl, szene: holen().scene,
      lage: () => ({ x: spiel.gang.x, z: spiel.gang.z, v: Math.hypot(spiel.gang.vx, spiel.gang.vz), gier: spiel.gier, neigung: spiel.neigung, sichtbar: figur.visible, zyklus: spiel.zyklus }),
      stelle: (x: number, z: number, gier: number) => { Object.assign(spiel.gang, { x, z, vx: 0, vz: 0 }); spiel.gier = gier; spiel.richtung = gier; },
    };
    return () => { delete w.__saalgang; };
  }, [gl, holen, spiel, figur]);
  // Das Ergebnis des Messwegs steht auf dem Bild, damit es sich auch ohne Konsole ablesen lässt.
  const anzeige = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => anzeige.current?.remove(), []);

  useFrame(({ camera, scene: szene }, delta) => {
    // Solange der Raum verdeckt oder die Figur noch nicht zu sehen ist, steht alles.
    const dt = aktiv && figur.visible ? Math.min(delta, .1) : 0;
    const s = spiel, e = eingabe.current, g = s.gang;
    let vor = e.vor, seit = e.seit;
    if (s.weg) {
      // Messweg: Die Eingabe gilt nicht. Gezählt wird jedes Bild vom ersten Schritt bis zum Stillstand.
      s.gewartet += dt; vor = 0; seit = 0;
      if (dt > 0 && s.gewartet > WARTE_S) {
        const l = lenkeSaalweg(s.weg, g, dt); vor = l.vor; s.gier = l.gier;
        if (s.weg.teil !== 'fertig') s.zeiten.push(delta * 1000);
        else if (!s.gemeldet) {
          s.gemeldet = true;
          const z = bildzeiten(s.zeiten), text = `saalweg: ${z.bilder} Bilder in ${z.sekunden.toFixed(1)} s · Mittel ${z.mittel.toFixed(1)} ms · p95 ${z.p95.toFixed(1)} ms · längstes ${z.laengstes.toFixed(1)} ms`;
          console.log(text);
          const kasten = anzeige.current = document.body.appendChild(document.createElement('div'));
          kasten.dataset.saalweg = JSON.stringify(z); kasten.textContent = text;
          kasten.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;padding:8px 14px;background:#141518;color:#f0e5ca;font:14px/1.4 monospace';
        }
      }
    } else {
      s.gier += e.drehRate * dt + e.drehDelta;
      s.neigung = Math.min(NEIGUNG_MAX, Math.max(NEIGUNG_MIN, s.neigung + e.neigRate * dt + e.neigDelta));
    }
    e.drehDelta = 0; e.neigDelta = 0;
    gehSchritt(g, vor, seit, s.gier, dt);
    const tempo = Math.hypot(g.vx, g.vz);
    if (tempo > .05) s.richtung = Math.atan2(-g.vx, -g.vz);

    // Stand und Gehen. Was das Tempo über den Clip hinaus verlangt, teilen sich Schrittfrequenz und Schrittweite.
    const m = gangMischung(tempo, s.gehen, s.gehen, FIGUR.gang), geht = Math.min(1, tempo / .4);
    if (tempo > .05) s.zyklus = (s.zyklus + m.rate * dt) % 1;
    s.stand.setEffectiveWeight(1 - geht); s.schritt.setEffectiveWeight(geht); s.schritt.time = s.zyklus * s.gehen.dauer;
    s.mixer.update(dt);
    s.pose.nachMixer(dt);
    s.fein.gier = s.richtung; s.fein.tempo = tempo; s.fein.steht = tempo < .05; s.fein.weite = tempo > .05 ? m.weite : 1;
    const h = huelle.current!;
    h.position.set(g.x, 0, g.z);
    const lage = s.feinwerk.schritt(dt, s.fein);
    h.rotation.set(lage.nicken, lage.huefte, lage.rollen, 'YXZ');
    h.updateMatrixWorld(true);
    // Reihenfolge wie in der Welt: erst den Clip lesen, dann die Beine richten. „Steht“ gilt nur im Stand, sonst gleitet der Standfuß.
    s.sohle?.liesSchritt();
    s.feinwerk.knochen(dt, s.fein);
    s.lid?.schritt(dt);
    s.sohle?.setze(boden, dt, s.fein.steht);
    if (GELENKE_AN) stelleGelenke(figur, camera.position);
    s.pose.ende();

    // Kamera hinter der Schulter. Wände, Decke, Balken und Laternen halten sie auf, über Betten darf sie schweben.
    const c = camera as THREE.PerspectiveCamera;
    if (c.fov !== WINKEL || c.filmOffset !== 0) { c.fov = WINKEL; c.filmOffset = 0; c.updateProjectionMatrix(); }
    const flach = Math.cos(s.neigung) * ARM;
    s.brust.set(g.x, BRUST, g.z);
    s.wunsch.set(g.x + Math.sin(s.gier) * flach, BRUST + Math.sin(s.neigung) * ARM, g.z + Math.cos(s.gier) * flach);
    c.position.copy(s.kamera.schritt(s.brust, s.wunsch, Math.min(delta, .1), ARM_MIN) as THREE.Vector3);
    c.lookAt(s.brust);
    // Der Saal rechnet seinen Schatten sonst nur neu, wenn die Zahl der Werfer wechselt. Mit der Figur darin in jedem Bild.
    if (figur.visible) szene.traverseVisible(o => { if (o instanceof THREE.PointLight && o.castShadow) o.shadow.needsUpdate = true; });
  });
  return <group ref={huelle} name="saalfigur"><primitive object={figur} /></group>;
}

export default function Saalgang({ aktiv }: { aktiv: boolean }) {
  return <Figur wahl={useHeldWahl() ?? STANDARD_HELD} aktiv={aktiv} />;
}
