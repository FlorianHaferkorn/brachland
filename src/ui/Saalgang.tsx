/** D1832, Versuch „begehbar“ (Flo, 01.01.2027): Figur, Kamera und Eingabe im langen Saal, aus mit `saal=0` oder `saalgang=0`.
 * Die Welt steht dahinter. Nichts hier schreibt in die Weltposition oder den Spielstand. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import ROH_SPUREN from '../../content/fussspuren.json';
import { Fussspuren } from '../data/schema.js';
import { aufsetzanteil, schuhwechsel, UNTERGRUND_AN, type Auftritt } from '../spiel/fussspuren.js';
import { spieleTritt } from '../ton/kampfton.js';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RIG_MENSCH } from '../figur/ebenen.js';
import { gangMischung, type Gang } from '../figur/fortbewegung.js';
import { FORM, GELENKE_AN } from '../figur/gelenke.js';
import { Koerperfein, PosenTraegheit, messeGang, sammleKnochen, type FeinEingabe } from '../figur/laufzeit.js';
import { FIGUR } from '../figur/werte.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { NEIGUNG_MAX, NEIGUNG_MIN } from '../spieler/blickneigung.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { HELD_CLIPS, STANDARD_HELD, bereiteSkelett, gestaltPfad, legeGestaltAn, nutzeSchattenhuelle, useHeldWahl, type HeldWahl } from '../spieler/held.js';
import { haltungFuer } from '../spieler/koerpermass.js';
import { SCHATTENHUELLEN_EBENE } from '../scenes/sichtweiten.js';
import { baueLidschlag } from '../spieler/lidschlag.js';
import { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { benutzeSteuerung } from '../spieler/steuerung.js';
import { RENNEN } from '../spieler/tempo.js';
import { amFreienBett, bildzeiten, BODEN, gehSchritt, KAMERA, kameraSchritt, lenkeSaalweg, neuerGang, neuerSaalweg, saalprobeAn, saalwegAn, START, type Kamerastand } from '../world/saalgang.js';
import { zeichneRundum } from './Saalbild.js';
import { loeseVorschau, useVorschauBereit } from './Figurenbilder.js';

const boden = () => 0;
/** Schritte wie draußen (D1831): derselbe Sohlenauslöser und dieselben Aufnahmen, nur steht der Boden fest auf Dielen. Keine Spuren. Mit `untergrund=0` still. */
const SPUREN = Fussspuren.parse(ROH_SPUREN);
const tritt: Auftritt = (_x, _z, _kurs, _seite, _skala, sohle) => spieleTritt(BODEN, aufsetzanteil(SPUREN, sohle?.aufsetztempo ?? 0));
/** Der Schatten wird neu gerechnet, wenn sich die Figur um so viel bewegt, dreht oder den Kopf wendet (m, rad), und so lange danach noch (s). */
const SCHATTEN = { weg: .004, dreh: .015, kopf: .03, nach: .5 } as const;
/** Messweg: So lange steht die sichtbare Figur, bevor er beginnt; so zählt ihr erstes Zeichnen nicht als Gehen. */
const WARTE_S = 1;

interface Saalsteuerung { aktiv: boolean; meldeBett: (nah: boolean) => void }

// Tankradius 78 mm, Flammenmitte 185 mm über dem Fuß (hausrat.ts).
// Zur Figur hin streut das Glas am Rand des Tankkegels (cos ≈ .92).
// Weicher Übergang und 18 % Restlicht als Setzung, ohne weitere Schattenkarte.
function tanklicht(m: THREE.Material) {
  const vorher = m.onBeforeCompile, kennung = m.customProgramCacheKey();
  if (kennung.endsWith('-saaltank')) return;
  m.onBeforeCompile = function (s, r) {
    vorher.call(this, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_pars_begin>',
      THREE.ShaderChunk.lights_pars_begin.replace('light.color = pointLight.color;', `light.color = pointLight.color;
        if (pointLight.distance == 0.0) light.color *= 1.0 - .82 * smoothstep(.78, .96, dot(light.direction, viewMatrix[1].xyz));`));
  };
  m.customProgramCacheKey = () => kennung + '-saaltank';
  m.needsUpdate = true;
}

function Figur({ wahl, aktiv, meldeBett }: Saalsteuerung & { wahl: HeldWahl }) {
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
      mixer, stand, schritt, gehen, fein, zyklus: 0, strecke: 0, wechsel: UNTERGRUND_AN ? schuhwechsel(SPUREN) : null, weg: saalwegAn(location.search) ? neuerSaalweg() : null, gewartet: 0, zeiten: [] as number[], gemeldet: false,
      gang: neuerGang(), gier: START.gier as number, neigung: KAMERA.neigung as number, richtung: START.gier as number,
      feinwerk: new Koerperfein(figur, RIG_MENSCH), pose: new PosenTraegheit(sammleKnochen(figur)),
      lid: baueLidschlag(figur), sohle: baueSohlenkontakt(figur),
      kamera: null as Kamerastand | null, verdeckt: false,
      kopf: figur.getObjectByName(RIG_MENSCH.kopf!), blick: new THREE.Quaternion(),
      schatten: { x: NaN, z: 0, richtung: 0, rest: 0, kopf: new THREE.Quaternion() },
    };
  }, [bank, figur, wahl.koerper]);

  useLayoutEffect(() => {
    const fern = new THREE.Vector3(0, 0, FORM.nah + 1);
    if (GELENKE_AN) stelleGelenke(figur, fern);
    legeGestaltAn(figur, wahl, wahl.kleid === 'waldlaeufer' ? 'oberflaeche' : false);
    if (GELENKE_AN) bereiteGelenke(figur);
    figur.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.userData.heldEigen) for (const m of Array.isArray(o.material) ? o.material : [o.material]) tanklicht(m);
    });
    // Die einfache Hülle wirft den Schatten, wo das Modell eine hat: ein Bruchteil der Dreiecke.
    nutzeSchattenhuelle(figur, SCHATTENHUELLEN_EBENE);
    spiel.verdeckt = false; figur.traverse(o => { if (o instanceof THREE.Mesh && !o.userData.schattenhuelle) o.layers.set(0); });
    return () => { if (GELENKE_AN) stelleGelenke(figur, fern); };
  }, [figur, wahl, spiel]);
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
      lage: () => ({ arm: spiel.kamera?.arm ?? 0, verdeckt: spiel.verdeckt, x: spiel.gang.x, z: spiel.gang.z, v: Math.hypot(spiel.gang.vx, spiel.gang.vz), gier: spiel.gier, neigung: spiel.neigung, sichtbar: figur.visible, zyklus: spiel.zyklus }),
      stelle: (x: number, z: number, gier: number) => { Object.assign(spiel.gang, { x, z, vx: 0, vz: 0 }); spiel.gier = gier; spiel.richtung = gier; spiel.kamera = null; spiel.schatten.x = NaN; spiel.wechsel?.loese(); },
    };
    return () => { delete w.__saalgang; };
  }, [gl, holen, spiel, figur]);
  // Das Ergebnis des Messwegs steht auf dem Bild, damit es sich auch ohne Konsole ablesen lässt.
  const anzeige = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => anzeige.current?.remove(), []);
  const bettnah = useRef(false);
  useLayoutEffect(() => () => { bettnah.current = false; meldeBett(false); }, [meldeBett]);

  // Erst wenn auch die nachgeladene Figur und der Raum da sind, einmal alles zeichnen.
  const vorlauf = useRef<false | (() => void) | true>(false);
  useLayoutEffect(() => () => {
    if (typeof vorlauf.current === 'function') vorlauf.current();
    vorlauf.current = false;
  }, [figur]);
  useFrame(({ camera, scene: szene }, delta) => {
    // Solange der Raum verdeckt oder die Figur noch nicht zu sehen ist, steht alles.
    const bereit = aktiv && figur.visible && !szene.userData.saalLaedt;
    const dt = bereit && vorlauf.current === true ? Math.min(delta, .1) : 0;
    if (typeof vorlauf.current === 'function') { vorlauf.current(); vorlauf.current = true; }
    else if (bereit && !vorlauf.current) vorlauf.current = zeichneRundum(szene);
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
    const nah = dt > 0 && !s.weg && amFreienBett(g);
    if (nah !== bettnah.current) { bettnah.current = nah; meldeBett(nah); }
    const tempo = Math.hypot(g.vx, g.vz);
    if (tempo > .05) s.richtung = Math.atan2(-g.vx, -g.vz);

    // Stand und Gehen. Was das Tempo über den Clip hinaus verlangt, teilen sich Schrittfrequenz und Schrittweite.
    const m = gangMischung(tempo, s.gehen, s.gehen, FIGUR.gang), geht = Math.min(1, tempo / .4);
    if (tempo > .05) { s.zyklus = (s.zyklus + m.rate * dt) % 1; s.strecke += m.rate * dt; }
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
    s.sohle?.liesSchritt(s.wechsel ? dt : undefined);
    s.feinwerk.knochen(dt, s.fein);
    s.lid?.schritt(dt);
    s.sohle?.setze(boden, dt, s.fein.steht);
    // Beim Gehen zählt der andere Fuß, beim Ausschwingen in den Stand jeder, der noch aufsetzt.
    if (s.wechsel && dt > 0) s.sohle?.tritte(s.wechsel, tritt, s.richtung, boden, !s.fein.steht, s.strecke, s.fein.steht ? 'auslauf' : undefined);
    if (GELENKE_AN) stelleGelenke(figur, camera.position);
    s.pose.ende();

    // Kamera hinter der Schulter: Blickrichtung aus der Hand, vor Wänden, Balken und Laternen wird der Arm nur kürzer.
    const c = camera as THREE.PerspectiveCamera;
    if (c.fov !== KAMERA.winkel || c.filmOffset !== 0) { c.fov = KAMERA.winkel; c.filmOffset = 0; c.updateProjectionMatrix(); }
    const k = s.kamera = kameraSchritt(s.kamera, g.x, g.z, s.gier, s.neigung, Math.min(delta, .1));
    c.position.set(k.x, k.y, k.z); c.rotation.set(-s.neigung, s.gier, 0, 'YXZ');
    // Ganz nah stünde die Figur vor dem Auge. Sie bleibt auf der Schattenebene, die nur die Lampen sehen.
    const verdeckt = s.verdeckt ? k.arm < KAMERA.zeigen : k.arm < KAMERA.ausblenden;
    // Durch die Figur suchen, keine gemerkte Liste: Die Haarsträhnen kommen erst nach dem Anlegen dazu und stünden sonst als Schleier vor dem Auge.
    if (verdeckt || s.verdeckt) figur.traverse(o => { if (o instanceof THREE.Mesh && !o.userData.schattenhuelle) o.layers.set(verdeckt ? SCHATTENHUELLEN_EBENE : 0); });
    s.verdeckt = verdeckt;
    // Der Saal rechnet seinen Schatten sonst nur neu, wenn die Zahl der Werfer wechselt. Hier nur, wenn die Figur sich bewegt oder umsieht.
    if (!figur.visible) return;
    const alt = s.schatten; s.kopf?.getWorldQuaternion(s.blick);
    if (Number.isNaN(alt.x) || Math.hypot(g.x - alt.x, g.z - alt.z) > SCHATTEN.weg || Math.abs(s.richtung - alt.richtung) > SCHATTEN.dreh || s.blick.angleTo(alt.kopf) > SCHATTEN.kopf) {
      alt.x = g.x; alt.z = g.z; alt.richtung = s.richtung; alt.kopf.copy(s.blick); alt.rest = SCHATTEN.nach;
    } else if (alt.rest <= 0) return;
    alt.rest -= Math.min(delta, .1);
    szene.traverseVisible(o => { if (o instanceof THREE.PointLight && o.castShadow) { o.shadow.camera.layers.enable(SCHATTENHUELLEN_EBENE); o.shadow.needsUpdate = true; } });
  });
  return <group ref={huelle} name="saalfigur"><primitive object={figur} /></group>;
}

export default function Saalgang(steuerung: Saalsteuerung) {
  return <Figur wahl={useHeldWahl() ?? STANDARD_HELD} {...steuerung} />;
}
