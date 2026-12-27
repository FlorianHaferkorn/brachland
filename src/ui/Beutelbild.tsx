/** Nur die Abbildung. Name, Bestand und Benutzung bleiben in den DOM-Elementen des Beutels. */
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Gegenstand } from '../data/schema.js';
import { Fundzeichnung } from './Fundzeichnung.js';
import type { Fundmodell } from './fundmodell.js';
import { sudflasche } from './buegelflasche.js';

function Modellbild({ art, ersatz }: { art: Fundmodell; ersatz: ReactNode }) {
  const [bild, setzeBild] = useState<string>();
  useEffect(() => {
    let offen = true;
    void import('./fundmodell.js').then(m => m.fundbild(art)).then(url => {
      if (offen) setzeBild(url);
    }).catch(() => { /* Ohne WebGL oder bei fehlendem Modell bleibt der Bestand lesbar. */ });
    return () => { offen = false; };
  }, [art]);
  return bild ? <img alt="" src={bild} /> : ersatz;
}

const GLAS: Readonly<Record<string, string>> = {
  reinkultur: '#b88e50', reinprobe: '#594638', 'wasserprobe-quell': '#92a0a5',
  quellwasser: '#aeb8b7', 'speisewasser-rein': '#a5b1b8',
};

export function Beutelbild({ g, ersatz }: { g: Gegenstand; ersatz: ReactNode }) {
  if (g.id === 'kraeutersud') return <img className="of-sudflasche" alt="" src={sudflasche()} />;
  if (g.wirkung.art === 'waffe') return <Modellbild key={g.id} art={g.wirkung.waffe} ersatz={ersatz} />;
  if (g.id === 'schafgarbe') return <Modellbild key={g.id} art="schafgarbe" ersatz={ersatz} />;
  if (g.id === 'harzverband') return <Verband />;
  if (GLAS[g.id]) return <Probenglas farbe={GLAS[g.id]} flasche={g.id === 'quellwasser' || g.id === 'speisewasser-rein'} />;
  return <Fundzeichnung art={g.id} ersatz={ersatz} />;
}

// Wo es keine Vorlage gibt, eigene Sachzeichnungen. Abmessungen in SVG-Einheiten, ohne Spielmaßstab.
function Verband() {
  const id = useId();
  return <svg viewBox="0 0 300 290" aria-hidden="true">
    <defs>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor="#948977"/><stop offset=".18" stopColor="#ecdfc8"/><stop offset=".48" stopColor="#baad94"/>
        <stop offset=".95" stopColor="#514536"/><stop offset="1" stopColor="#362f28"/>
      </linearGradient>
      <pattern id={id + 'f'} width="3" height="3" patternUnits="userSpaceOnUse">
        <path d="M0 0h3M0 1.5h3M0 0v3M1.5 0v3" stroke="#291f15" strokeOpacity=".36" strokeWidth=".45"/>
        <path d="M0 .6h3M2 0v3" stroke="#fff9e0" strokeOpacity=".26" strokeWidth=".55"/>
      </pattern>
    </defs>
    <g transform="translate(144 135) rotate(-32)">
      <path d="M-70 54H90Q95 86 110 107L91 108L98 117L70 113L64 122L39 117L20 125L-6 120L-49 124Q-67 88 -70 54" fill="#92836b"/>
      <path d="M-70 54H90Q95 86 110 107L91 108L98 117L70 113L64 122L39 117L20 125L-6 120L-49 124Q-67 88 -70 54" fill={`url(#${id}f)`}/>
      {Array.from({ length: 68 }, (_, k) => <path key={k} d={`M${k * 2.2 - 48} ${117 - k / 8}q6 5 ${2 + k % 7} ${6 + k * 5 % 13}`}
        fill="none" stroke="#bcae93" strokeWidth=".8"/>)}
      <path d="M-81-81L77-81C140-79 141 76 77 81L-81 81Z" fill={`url(#${id})`}/>
      <path d="M-81-81L77-81C140-79 141 76 77 81L-81 81Z" fill={`url(#${id}f)`}/>
      <path d="M-53-81C9-74 4 75-53 80M66-80C129-72 129 72 66 80" fill="none" stroke="#6c604d" strokeWidth="2" opacity=".5"/>
      <ellipse cx="-81" rx="50" ry="81" fill="#463a2b"/>
      {Array.from({ length: 14 }, (_, k) => <ellipse key={k} cx={-81 + k % 2} rx={48 - k * 3} ry={79 - k * 5}
        fill="none" stroke={`url(#${id})`} strokeWidth={2 + k % 3 / 2} transform="rotate(180 -81 0)"/>)}
      <ellipse cx="-81" rx="50" ry="81" fill={`url(#${id}f)`}/>
    </g>
  </svg>;
}

function Probenglas({ farbe, flasche }: { farbe: string; flasche: boolean }) {
  const id = useId();
  return <svg viewBox={flasche ? '0 0 180 370' : '0 140 180 230'} aria-hidden="true">
    <defs>
      <linearGradient id={id}>
        <stop stopColor="#211d14"/><stop offset=".07" stopColor="#afa992"/><stop offset=".14" stopColor="#655c4a"/>
        <stop offset=".33" stopColor="#251f16"/><stop offset=".55" stopColor="#0d1113" stopOpacity=".4"/>
        <stop offset=".75" stopColor="#988967"/><stop offset=".84" stopColor="#ddd9bf"/>
        <stop offset=".9" stopColor="#302921"/><stop offset="1" stopColor="#9b967f"/>
      </linearGradient>
      <linearGradient id={id+'f'} x2="0" y2="1">
        <stop stopColor="#211d17"/><stop offset=".25" stopColor={farbe}/><stop offset=".73" stopColor={farbe}/><stop offset="1" stopColor="#221e16"/>
      </linearGradient>
    </defs>
    <path d={flasche ? 'M63 29H117V107Q117 139 150 178Q161 191 161 215V330Q161 354 90 354Q19 354 19 330V215Q19 191 30 178Q63 139 63 107Z'
      : 'M29 166H151V198Q161 205 161 219V330Q161 354 90 354Q19 354 19 330V219Q19 205 29 198Z'}
      fill={`url(#${id})`} stroke="#a39882" strokeWidth="2" opacity=".66"/>
    <path d="M24 220Q90 204 156 220V326Q156 345 90 345Q24 345 24 326Z" fill={`url(#${id}f)`} opacity=".85"/>
    <ellipse cx="90" cy="220" rx="66" ry="6" fill={farbe} stroke="#ded5bd" strokeOpacity=".45"/>
    <path d="M25 219Q90 231 155 219V326Q155 345 90 345Q25 345 25 326Z" fill={`url(#${id})`} opacity=".4"/>
    <path d="M141 205V309M137 242V295M28 312V228" fill="none" stroke="#edead8" strokeWidth="2" strokeOpacity=".5"/>
    <g transform={flasche ? 'translate(50 0) scale(.445 1)' : 'translate(0 142)'}>
      <rect x="17" y="12" rx="6" width="146" height="28" fill={`url(#${id})`} stroke="#756755"/>
      <ellipse cx="90" cy="12" rx="71" ry="5" fill="#958974" stroke="#ded3be"/>
      <path d="M18 22H162M18 26H162M18 30H162M18 34H162" stroke="#211d17" opacity=".75" />
    </g>
  </svg>;
}
