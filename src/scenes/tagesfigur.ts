/**
 * BRACHLAND — Ein Bewohner geht seinen Tagesablauf (D864)
 *
 * Haken für `Mensch` in `RegionsSzene.tsx`. Der Fahrplan sagt, wo die Figur sein soll; hier geht sie dorthin, bleibt
 * vor dem Brachgänger kurz stehen und holt danach auf, statt zu springen. Ohne `tag` ist der Haken still.
 */
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { Taetigkeit } from '../data/schema.js';
import { hoertZu, SCHRITT_MIN } from '../bewohner/lebendig.js';
import { LAGE, type Gang } from '../bewohner/gang.js';
import { Nachlauf } from '../bewohner/nachlauf.js';
import { HELD_KNOCHEN } from '../spieler/held.js';
import { EIMER_LINKS, eimerInHand, WALK_MS } from '../spieler/bewohnerclips.js';
import { baueEimer, EIMER_HAENGT } from './Wassereimer.js';

/** Näher bleibt sie stehen und sieht her. */
const HALT_AB = 3.2, HALT_S = 7;
/** Weiter weg als so ist es kein Aufholen mehr, sondern ein anderer Ort (Laden, Rast). */
const VERSETZT_AB = 30;
const AUFHOLEN = 1.3, DREHEN = 3.5;
/** Schneller läuft sie, statt zu gehen. Wie beim Brachgänger passt `Run` bei Zeitfaktor 1 zu 6,5 m/s. */
const LAUFEN_AB = 2.4, LAUF_JE_MS = 1 / 6.5;
const EIMER_SICHT = 70;

interface Clips { idle: THREE.AnimationAction; ruhig: THREE.AnimationAction; walk: THREE.AnimationAction; lauf: THREE.AnimationAction; aktiv: THREE.AnimationAction;
  /** D921: eigene Bewegungen, wenn das Modell sie mitbringt. */
  taten?: Record<string, THREE.AnimationAction | undefined>; walkEimer?: THREE.AnimationAction; idleEimer?: THREE.AnimationAction }
const _p = new THREE.Vector3(), _h = new THREE.Vector3();
const dreheZu = (ist: number, soll: number, schritt: number) => {
  const d = Math.atan2(Math.sin(soll - ist), Math.cos(soll - ist));
  return ist + Math.sign(d) * Math.min(Math.abs(d), schritt);
};
/** So weit neben der Bildmitte steht, wer angesprochen ist: Der Brachgänger verdeckt ihn sonst. */
const NEBEN = 0.42;
/** D1748: So weit in m steht die Person im Ortsfenster mindestens quer neben der eigenen Figur, höchstens um diesen Winkel. */
const QUER = .7, NEBEN_HOECHSTENS = 1;
/** Dreht den Blick beim Ansprechen weich zum Gegenüber, zur näheren Seite. */
export function blickImGespraech(gier: number, von: { x: number; z: number }, dt: number,
  f: { x: number; z: number } | null | undefined = LAGE.gespraech === null ? undefined : LAGE.figuren.get(LAGE.gespraech),
  neben = NEBEN): number {
  if (!f) return gier;
  const d = Math.atan2(-(f.x - von.x), -(f.z - von.z)) - gier, zu = Math.atan2(Math.sin(d), Math.cos(d));
  return gier + (zu - Math.sign(zu || 1) * neben) * Math.min(1, dt * 4);
}
/**
 * D1748: Derselbe Blick im Ortsfenster. Nach dem Schließen geht er ruhig dorthin zurück, wo er vorher stand;
 * wer dabei selbst schaut oder losgeht (`eigen`), behält seinen Blick.
 */
export function neuerOrtsblick() {
  let vorher: number | null = null;
  return (gier: number, von: { x: number; z: number }, dt: number, eigen: boolean): number => {
    if (LAGE.ortsfenster) {
      vorher ??= gier;
      const wo = LAGE.ortsfenster.wo, weit = wo ? Math.hypot(wo.x - von.x, wo.z - von.z) : Infinity;
      // Ganz nah weiter herum, sonst steht die eigene Figur vor der Person.
      return blickImGespraech(gier, von, dt, wo, Math.max(NEBEN, Math.min(NEBEN_HOECHSTENS, Math.asin(Math.min(1, QUER / weit)))));
    }
    if (vorher === null) return gier;
    const d = vorher - gier, rest = Math.atan2(Math.sin(d), Math.cos(d));
    if (eigen || LAGE.gespraech !== null || Math.abs(rest) < .002) { vorher = null; return gier; }
    return gier + rest * Math.min(1, dt * 4);
  };
}
const BEIM_ABSTELLEN: readonly Taetigkeit[] = ['schoepfen', 'waschen', 'abstellen', 'schmecken', 'sitzen'];

export function useTagesgang(tag: Gang | undefined, id: string, figur: THREE.Object3D, gruppe: RefObject<THREE.Group | null>,
  clips: Clips, wechsle: (a: THREE.AnimationAction, dauer: number) => void, hoeheAn: (x: number, z: number) => number,
  spieler: RefObject<THREE.Object3D | null>, aufnahme = false) {
  const eimer = useMemo(() => (tag ? baueEimer() : null), [tag]);
  // Nach Stunden gilt der aktuelle Fahrplan. Keine Abkürzung quer durch
  // Häuser vom letzten sichtbaren Platz zur Station nach dem Aufwachen.
  const lauf = useMemo(() => ({ x: NaN, z: NaN, halt: 0, satt: false, tempo: 0, tut: '' as string, fertig: false }), [LAGE.wartezeit]);
  const nach = useMemo(() => new Nachlauf(), [tag, LAGE.wartezeit]);
  useEffect(() => {
    const g = gruppe.current;
    if (g && tag) g.name = 'bewohner:' + id;
    if (!eimer || !g) return;
    g.add(...eimer.eimer);
    return () => { g.remove(...eimer.eimer); eimer.entsorge(); };
  }, [eimer, gruppe, tag, id]);
  useEffect(() => () => { LAGE.figuren.delete(id); }, [id, tag]);
  const haende = useMemo(() => [HELD_KNOCHEN.hand, HELD_KNOCHEN.handL].map(n => figur.getObjectByName(n)), [figur]);
  if (!tag) return null;
  return (g: THREE.Group, dt: number) => {
    const jetzt = performance.now(), a = LAGE.fuehrung.get(id)?.(jetzt) ?? tag.jetzt(jetzt), l = lauf, s = spieler.current?.position;
    const imGespraech = LAGE.gespraech === id || LAGE.ortsfenster?.id === id;
    const abstand = s ? Math.hypot(s.x - l.x, s.z - l.z) : Infinity;
    // Eine laufende Führung braucht ihren Weg bis zum Gespräch. Beim
    // Zuhören darf auch ein Fahrplanwechsel die Person nicht versetzen.
    const bleibt = aufnahme && (imGespraech || (!a.gefuehrt && g.visible && hoertZu(abstand)));
    const drinnen = a.tut === 'drinnen' && !bleibt;
    // Vor den Augen des Spielers wird niemand versetzt, nach einem Geleit etwa geht er zurück.
    const gesehen = abstand < EIMER_SICHT;
    if (!(bleibt && Number.isFinite(l.x)) && !(Math.hypot(a.x - l.x, a.z - l.z) < (gesehen ? VERSETZT_AB * 4 : VERSETZT_AB))) { l.x = a.x; l.z = a.z; }
    // Wer geführt wird, geht direkt: Übergabe und Geleit setzen ihr Ziel selbst.
    if (a.gefuehrt) nach.vergiss(); else nach.merke(a, l, tag.wechsel);
    const d = s ? Math.hypot(s.x - l.x, s.z - l.z) : Infinity;
    if (d > HALT_AB * 1.6) { l.satt = false; l.halt = 0; }
    if (!drinnen && !l.satt && d < HALT_AB) { l.halt += dt; if (l.halt > HALT_S) l.satt = true; }
    const haelt = bleibt || (!a.gefuehrt && (imGespraech || (!drinnen && d < HALT_AB && !l.satt)));
    const wx = a.x - l.x, wz = a.z - l.z, weit = Math.hypot(wx, wz);
    const tempo = Math.max(a.tempo, 1) * (weit > .6 ? AUFHOLEN : 1);
    const zug = haelt ? { schritt: 0, x: 0, z: 0 } : nach.gehe(a, l, tempo * dt), schritt = zug.schritt;
    const geht = schritt > 1e-5 && (a.tut === 'gehen' || weit > .05);
    l.tempo += ((dt > 0 ? schritt / dt : 0) - l.tempo) * Math.min(1, dt * 6);
    const soll = !a.blickt && (haelt || (a.gefuehrt && !geht)) && s ? Math.atan2(-(s.x - l.x), -(s.z - l.z)) : geht ? Math.atan2(-zug.x, -zug.z) : a.drehung;
    // D1711 · Beim Zuhören bleiben die Standfüße auf ihren Kontakten.
    if (!aufnahme || !haelt) g.rotation.y = dreheZu(g.rotation.y, soll, DREHEN * dt);
    g.parent!.getWorldPosition(_p);
    g.position.set(l.x - _p.x, hoeheAn(l.x, l.z) - _p.y, l.z - _p.z);
    g.visible = !drinnen;
    // Der Clip folgt dem wirklichen Tempo: Beladen gehen manche langsamer als 1 m/s, und wer aufholt, wird am Ziel langsamer.
    const v = Math.max(a.gefuehrt ? .6 : .4, l.tempo), laeuft = a.gefuehrt && v > LAUFEN_AB;
    const beladen = a.last !== 'keine' && !BEIM_ABSTELLEN.includes(a.tut), gang = beladen && clips.walkEimer || clips.walk, stand = beladen && clips.idleEimer || clips.idle;
    gang.timeScale = aufnahme ? Math.max(SCHRITT_MIN, v / WALK_MS) : v / WALK_MS;
    clips.lauf.timeScale = aufnahme ? Math.max(SCHRITT_MIN, LAUF_JE_MS * v) : LAUF_JE_MS * v;
    // Eine Tat läuft so oft, wie sie soll; danach oder wenn jemand vor ihr steht, steht sie ruhig.
    const tat = geht || haelt ? undefined : clips.taten?.[a.tut];
    if (l.tut !== a.tut) { l.tut = a.tut; l.fertig = false; }
    if (tat && tat === clips.aktiv && tat.paused) l.fertig = true;
    wechsle(geht ? (laeuft ? clips.lauf : gang) : tat && !l.fertig ? tat : a.tut === 'stehen' || haelt || stand === clips.idleEimer ? stand : clips.ruhig, tat ? .6 : .35);
    LAGE.figuren.set(id, { x: l.x, z: l.z, tut: haelt && a.tut === 'gehen' ? 'stehen' : a.tut, platz: a.platz, zu: a.zu });

    if (!eimer) return;
    const traegt = a.last !== 'keine' && !BEIM_ABSTELLEN.includes(a.tut);
    const sichtbar = !drinnen && d < EIMER_SICHT && (traegt || BEIM_ABSTELLEN.includes(a.tut));
    eimer.eimer.forEach((e, i) => {
      e.visible = sichtbar;
      if (!sichtbar) return;
      eimer.wasser[i].visible = a.last === 'voll';
      const hand = haende[i];
      if (traegt && hand) {
        // Griff in der Hand, der Eimer hängt lotrecht: Die Gruppe dreht nur um y.
        g.worldToLocal(hand.getWorldPosition(_h));
        e.position.set(_h.x, Math.max(.02, _h.y - EIMER_HAENGT), _h.z);
      } else {
        e.position.set(i ? (clips.taten?.schoepfen ? -EIMER_LINKS : -.34) : .34, 0, -.42);
        // D921: Beim Schöpfen nimmt sie den rechten Eimer am Griff und taucht ihn ein.
        const s = clips.taten?.schoepfen, w = !i && s && s === clips.aktiv && hand ? eimerInHand(s.time) : 0;
        if (w) { g.worldToLocal(hand!.getWorldPosition(_h)); _h.y -= EIMER_HAENGT; e.position.lerp(_h, w); }
      }
    });
  };
}
