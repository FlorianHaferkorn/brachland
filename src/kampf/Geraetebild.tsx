/** D1589. Gurtanzeige, Rauch und Schneerohr. Ausführliche Tafel nur in der Kampfprobe. */
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useSpielbild } from '../scenes/spielbild.js';
import { tastenVon } from '../spieler/eingabe.js';
import { KAMPFPROBE } from '../spiel/region.js';
import { baueRauchkarten } from './rauchkarten.js';
import { BETRIEB, co2Kg, windAmGurt } from './geraeteeinsatz.js';
import type { Kampfwelt } from './echtzeit.js';

const taste = (id: string) => tastenVon(id)[0]?.replace(/^(Digit|Key)/, '') ?? '–';
const ort = () => [16, 164] as [number, number];
const zeichen = {
  raeucherkanne: 'M6 10h11v9q0 2-2 2H8q-2 0-2-2z M5 10l5-4h5l3 4 M17 12l5-2v9l-5-2 M6 13H3v4h3 M10 3q4 1 5-2',
  loescher: 'M7 21V10a4 4 0 0 1 8 0v11z M11 6V3h5l-5-1 M7 12h8 M7 17h8 M10 4Q3 3 3 10v4l-1 5h3l-2-5',
  zaungeraet: 'M14 2 4 14h7l-1 8 10-13h-7z',
};
const richtungen = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

export function Geraetebild({ welt }: { welt: RefObject<Kampfwelt | null> }) {
  const nebel = useMemo(baueRauchkarten, []);
  useEffect(() => nebel.entsorge, [nebel]);
  const werkzeug = useRef<THREE.Group>(null), symbol = useRef<SVGPathElement>(null);
  const anker = useRef<THREE.Group>(null), koeder = useRef<THREE.Mesh>(null);
  const text = useRef<HTMLDivElement>(null), schleier = useRef<HTMLDivElement>(null);
  useSpielbild(() => {
    const w = welt.current, g = w?.gurt;
    nebel.stelle(g);
    if (!w || !g || !werkzeug.current || !koeder.current || !anker.current) return;
    const s = w.spielerin, fach = g.fach[g.wahl];
    anker.current.position.set(s.x, s.y, s.z);
    const ger = werkzeug.current;
    ger.position.set(s.x, s.y + BETRIEB.rauch.hoeheM, s.z);
    ger.rotation.y = s.blick;
    ger.visible = !!s.schlag.geraet && !s.schlag.geraet.wechsel && s.phase === 'aktiv';
    ger.children[0].visible = g.wahl === 'raeucherkanne';
    ger.children[1].visible = g.wahl === 'zaungeraet';
    ger.children[1].scale.z = fach.aufsatz.reichweite;
    ger.children[1].position.z = -fach.aufsatz.reichweite / 2;
    const k = g.koeder;
    koeder.current.visible = !!k;
    if (k) koeder.current.position.set(k.x, k.y + .05, k.z);
    if (schleier.current) schleier.current.style.opacity = s.einwirkung?.blind ? '0.72' : '0';
    if (!text.current) return;
    if (!KAMPFPROBE) {
      const rest = g.wahl === 'loescher' ? co2Kg(fach).toFixed(2).replace('.', ',') + ' kg' : String(fach.fuellung);
      if (symbol.current && symbol.current.getAttribute('d') !== zeichen[g.wahl])
        symbol.current.setAttribute('d', zeichen[g.wahl]);
      if (text.current.textContent !== rest) text.current.textContent = rest;
      const name = fach.geraet.name + ', ' + fach.aufsatz.name + ', Rest ' + rest;
      if (text.current.ariaLabel !== name) text.current.ariaLabel = name;
      return;
    }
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
        {KAMPFPROBE ? <div ref={text} style={{ position: 'relative', whiteSpace: 'pre', font: '13px/1.5 system-ui', color: '#f5efdf', background: '#161d1bd9', padding: 10 }} /> :
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 5, marginLeft: 6,
            color: '#eee7d8', font: '600 13px/1.3 system-ui', fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap', filter: 'drop-shadow(0 1px 2px #000)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path ref={symbol} /></svg>
            <div ref={text} role="img" />
          </div>}
      </Html>
    </group>
    <primitive object={nebel.feldbild} />
    <mesh ref={koeder} visible={false}><sphereGeometry args={[.05]} /><meshBasicMaterial color="#b76d36" /></mesh>
    <group ref={werkzeug} visible={false}>
      <mesh position={[0, 0, -BETRIEB.rauch.vorM]}><cylinderGeometry args={[.06, .06, .2]} /><meshStandardMaterial color="#9b7a57" /></mesh>
      <mesh><boxGeometry args={[.04, .04, 1]} /><meshStandardMaterial color="#dab963" /></mesh>
    </group>
  </>;
}
