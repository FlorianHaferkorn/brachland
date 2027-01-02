/**
 * BRACHLAND — Der Eimer in der Hand der Spielfigur (D797)
 *
 * Hängt lotrecht an der linken Hand oder steht, wo er abgestellt wurde. Je Bild geht die Lage der Figur durch
 * `trageschritt`. `traegt` sagt der Spielfigur, dass der linke Arm die Trage-Haltung nimmt (D924).
 */
import { useSpielbild } from './spielbild.js';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Handtat } from '../spiel/eimer.js';
import type { Eimeranschluss } from '../spieler/benutzeEimer.js';
import { abstellort, trageschritt } from '../spieler/eimertragen.js';
import { HELD_KNOCHEN } from '../spieler/held.js';
import { baueEimer, EIMER_HAENGT } from './Wassereimer.js';

/** Was `Spieler` über freie Hände weiß; er schreibt es je Bild. */
export interface Handlage { tat: Handtat | null; spruenge: number; stuerze: number; /** Schreibt der Eimerträger: Der Eimer hängt an der linken Hand. */ traegt: boolean }
export const freieHaende = (): Handlage => ({ tat: null, spruenge: 0, stuerze: 0, traegt: false });

/** Der Eimer ist unten enger; der Spiegel aus `baueEimer` liegt bei 82 % Höhe. */
const HOCH = 0.29, SPIEGEL_BEI = 0.82;
const _h = new THREE.Vector3();

export function Eimertraeger({ anschluss, ziel, gier, schritt, kampf, imKampf, hoeheAn }: {
  anschluss: Eimeranschluss; ziel: RefObject<THREE.Object3D | null>; gier: RefObject<number>;
  schritt: RefObject<{ tempo: number; haende: Handlage }>;
  kampf: RefObject<{ phase: string; waffeVerstaut?: boolean; getroffen: number } | null>;
  imKampf: boolean; hoeheAn: (x: number, z: number) => number;
}) {
  const bau = useMemo(() => { const b = baueEimer(); b.eimer[0].name = 'eimer:spielfigur'; return b; }, []);
  useEffect(() => () => bau.entsorge(), [bau]);
  useEffect(() => { const h = schritt.current.haende; return () => { h.traegt = false; }; }, [schritt]);
  const alt = useRef<{ spruenge: number; treffer: number; stuerze: number } | null>(null);
  const hand = useRef<THREE.Object3D | null>(null);
  // Nach Bewegung (-1) und Figur: Die Hand steht dann für dieses Bild fest.
  useSpielbild((_, dt) => {
    const figur = ziel.current, [netz] = bau.eimer, [wasser] = bau.wasser;
    if (!figur) return;
    const p = figur.position, h = schritt.current.haende, k = kampf.current;
    const zaehler = { spruenge: h.spruenge, treffer: k?.getroffen ?? 0, stuerze: h.stuerze };
    // Beim Aufnehmen wird die Waffe erst weggesteckt; bis dahin gilt sie nicht als gezogen.
    const waffe = !!k && !k.waffeVerstaut && !anschluss.waffeWeg.current;
    const tat = h.tat ?? (imKampf || k?.phase === 'schritt' ? 'kampf' : k?.phase === 'rolle' ? 'rolle' : waffe ? 'waffe' : null);
    const ort = [p.x, p.z] as const, tempo = schritt.current.tempo;
    const n = trageschritt(anschluss.regeln, anschluss.lauf.current, { ort, tempo, tat, ...zaehler }, alt.current ?? zaehler, Math.min(dt, .1), abstellort(p.x, p.z, gier.current));
    alt.current = zaehler;
    anschluss.melde(n.stand, n.verschuettet, ort, gier.current, tempo < .1);
    const e = n.stand;
    h.traegt = e?.wo === 'hand';
    netz.visible = e?.wo === 'hand' || e?.wo === 'steht';
    if (!e || !netz.visible) return;
    wasser.visible = e.fuellung > .02;
    wasser.position.y = HOCH * (e.fuellung - SPIEGEL_BEI);
    wasser.scale.setScalar((.105 + .035 * e.fuellung) / (.105 + .035 * SPIEGEL_BEI));
    if (e.wo === 'steht') { netz.position.set(e.ort![0], hoeheAn(e.ort![0], e.ort![1]), e.ort![1]); return; }
    if (!hand.current?.parent) hand.current = figur.getObjectByName(HELD_KNOCHEN.handL) ?? null;
    if (!hand.current) { netz.visible = false; return; }
    hand.current.getWorldPosition(_h);
    netz.position.set(_h.x, Math.max(hoeheAn(_h.x, _h.z) + .02, _h.y - EIMER_HAENGT), _h.z);
    netz.rotation.y = gier.current;
  });
  return <primitive object={bau.eimer[0]} dispose={null} />;
}
