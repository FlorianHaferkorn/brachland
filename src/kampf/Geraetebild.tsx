/** D1589. Markierungen der Regel, keine Geräte- oder Effektmodelle. */
import { useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useSpielbild } from '../scenes/spielbild.js';
import { tastenVon } from '../spieler/eingabe.js';
import { BETRIEB, co2Kg, konzentration, windAmGurt } from './geraeteeinsatz.js';
import type { Kampfwelt } from './echtzeit.js';

const taste = (id: string) => tastenVon(id)[0]?.replace(/^(Digit|Key)/, '') ?? '–';
const ort = () => [16, 164] as [number, number];
const anzahl = 8;
const richtungen = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

export function Geraetebild({ welt }: { welt: RefObject<Kampfwelt | null> }) {
  const nebel = useRef<THREE.Group>(null), werkzeug = useRef<THREE.Group>(null);
  const anker = useRef<THREE.Group>(null), koeder = useRef<THREE.Mesh>(null);
  const text = useRef<HTMLDivElement>(null), schleier = useRef<HTMLDivElement>(null);
  useSpielbild(() => {
    const w = welt.current, g = w?.gurt;
    if (!w || !g || !nebel.current || !werkzeug.current || !koeder.current || !anker.current) return;
    const s = w.spielerin, fach = g.fach[g.wahl];
    anker.current.position.set(s.x, s.y, s.z);
    const ger = werkzeug.current;
    ger.position.set(s.x, s.y + BETRIEB.rauch.hoeheM, s.z);
    ger.rotation.y = s.blick;
    ger.visible = !!s.schlag.geraet && !s.schlag.geraet.wechsel && s.phase === 'aktiv';
    ger.children[0].visible = g.wahl === 'raeucherkanne';
    ger.children[1].visible = g.wahl === 'loescher';
    ger.children[2].visible = g.wahl === 'zaungeraet';
    const laenge = Math.min(fach.aufsatz.reichweite, s.zeit * BETRIEB.loescher.strahlMs);
    const breite = laenge * Math.tan(s.schlag.halbwinkel);
    ger.children[1].scale.set(breite, laenge, breite);
    ger.children[1].position.z = -laenge / 2;
    ger.children[2].scale.z = fach.aufsatz.reichweite;
    ger.children[2].position.z = -fach.aufsatz.reichweite / 2;
    const k = g.koeder;
    koeder.current.visible = !!k;
    if (k) koeder.current.position.set(k.x, k.y + .05, k.z);
    nebel.current.children.forEach((obj, i) => {
      const q = g.wolken[i];
      obj.visible = !!q;
      if (!q) return;
      obj.position.set(q.x, q.y, q.z);
      obj.scale.setScalar(2 * Math.sqrt(q.varianz));
      (obj as THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>).material.opacity =
        Math.min(.38, .08 * konzentration(q, q) / BETRIEB.rauch.schwelleMgM3);
    });
    if (schleier.current) schleier.current.style.opacity = s.einwirkung?.blind ? '0.72' : '0';
    if (!text.current) return;
    const wind = windAmGurt(g, s);
    const vorrat = g.wahl === 'loescher' ? co2Kg(fach).toFixed(2) + ' kg CO₂' :
      g.wahl === 'zaungeraet' ? fach.fuellung + ' Impulse' : fach.fuellung + ' Zundereinheiten';
    const lage = w.gegner.map(t => {
      const e = t.einwirkung;
      if (t.phase === 'gefallen' || !e) return '';
      return t.id + ' ' + (e.blind ? 'geblendet' : e.ruhig ? 'ruhig' : 'langsam') + ' ' + Math.ceil(e.blind || e.ruhig || e.kalt) + ' s';
    }).filter(Boolean);
    const n = g.tasche.anzahl;
    const richtung = Math.round(Math.atan2(wind.windX, -wind.windZ) * 4 / Math.PI);
    const tempo = Math.hypot(wind.windX, wind.windZ);
    const info = [
      'Platzhalter · ' + fach.geraet.name + ' · ' + fach.aufsatz.name,
      vorrat + ' · Reserve ' + n(fach.geraet.betriebsstoff.gegenstand) + ' · ' + taste('geraet') + ' einsetzen / nachfüllen',
      taste('gurt_raeucherkanne') + ' Kanne / Aufsatz · ' + taste('gurt_loescher') + ' Löscher · ' + taste('gurt_zaungeraet') + ' Zaun',
      taste('gurt_koeder') + ' Köder (' + n('koeder') + ') · ' + taste('gurt_netzschlinge') + ' Schlinge (' + n('netzschlinge') + ')',
      tempo ? 'Wind ' + tempo.toFixed(1) + ' m/s nach ' + richtungen[(richtung + 8) % 8] : 'Windstill',
      g.rueckschlag ? 'Nass · eigener Schlag' : g.husten ? 'Husten · keine Erholung' : '',
      ...lage,
    ].filter(Boolean).join('\n');
    if (text.current.textContent !== info) text.current.textContent = info;
  });
  return <>
    <group ref={anker}>
      <Html calculatePosition={ort} style={{ pointerEvents: 'none' }} zIndexRange={[9, 8]}>
        <div ref={schleier} style={{ position: 'absolute', top: -164, left: -16, width: '100vw', height: '100vh', background: '#dedad0', opacity: 0 }} />
        <div ref={text} style={{ position: 'relative', whiteSpace: 'pre', font: '13px/1.5 system-ui', color: '#f5efdf', background: '#161d1bd9', padding: 10 }} />
      </Html>
    </group>
    <group ref={nebel}>{Array.from({ length: anzahl }, (_, i) =>
      <mesh key={i} visible={false}><sphereGeometry args={[1, 12, 8]} /><meshBasicMaterial transparent depthWrite={false} color="#c5b7a3" /></mesh>)}</group>
    <mesh ref={koeder} visible={false}><sphereGeometry args={[.05]} /><meshBasicMaterial color="#b76d36" /></mesh>
    <group ref={werkzeug} visible={false}>
      <mesh position={[0, 0, -BETRIEB.rauch.vorM]}><cylinderGeometry args={[.06, .06, .2]} /><meshStandardMaterial color="#9b7a57" /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[1, 1, 12]} /><meshBasicMaterial transparent opacity={.32} depthWrite={false} color="#dcecef" /></mesh>
      <mesh><boxGeometry args={[.04, .04, 1]} /><meshStandardMaterial color="#dab963" /></mesh>
    </group>
  </>;
}
