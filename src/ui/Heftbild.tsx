import { memo, useId } from 'react';
import { heftAbsaetze } from '../spiel/notizbuch.js';

/** Eigene Schreibschrift. Jeder Buchstabe setzt auf der Grundlinie an, die
 * Schleifen liegen über und unter den 6 Einheiten hohen Kleinbuchstaben. */
const zuege: Record<string, string> = {
  a: 'Q4-8 6-5C4-8 0-1 3 0Q5 0 6-6Q5 2 8 0',
  b: 'C7-10 2-17 2-5C2 4 8 0 6-5Q5-7 3-3Q5 0 8-2',
  c: 'Q5-9 6-5C5-8 1-4 2-1Q3 2 7 0',
  d: 'Q4-8 6-5C4-8 0-1 3 0Q5 0 6-11Q4 2 8 0',
  e: 'C9-6 3-8 2-4Q1 2 7 0',
  f: 'C7-11 0-17 2 1S8 0 1-2L7-3',
  g: 'Q4-8 6-5C4-8 0-1 3 0Q5 0 6-6C8 8 1 7 3 4Q4 2 8 0',
  h: 'C8-11 0-17 2 0Q6-10 6-3Q6 1 8 0',
  i: 'Q2-2 2-6Q1 2 4 0M2-9l.3-1',
  j: 'Q2-2 2-6C5 9-5 8 4 0M2-9l.2-1',
  k: 'C8-11 0-17 2 0Q8-10 6-5L3-3Q6 2 8 0',
  l: 'C9-13 1-15 2-4Q2 1 5 0',
  m: 'L2-6V0Q6-11 6 0Q10-11 10-2Q10 1 12 0',
  n: 'L2-6V0Q6-11 6-2Q6 1 8 0',
  o: 'Q4-8 6-5C3-9 0 0 4 0Q7 0 6-5Q6-2 8-3',
  p: 'L2-6V5Q1-8 6-5Q8 0 3 0L8 0',
  q: 'Q4-8 6-5C4-8 0-1 3 0Q5 0 6-6V5L8 0',
  r: 'Q2-2 2-6Q3-4 5-6Q4 1 7 0',
  s: 'L4-6Q3-5 5-2Q5 2 1-1L7 0',
  t: 'L2-9Q1 2 5 0M0-6H5',
  u: 'L2-6Q1 6 6-6Q5 2 8 0',
  v: 'L2-6Q4 6 6-6Q6-4 8-4',
  w: 'L2-6Q2 6 6-6Q6 6 10-6Q10-4 12-4',
  x: 'L2-5L6 0H8M1 0L6-6',
  y: 'L2-6Q1 6 6-6C8 8 1 7 3 4L8 0',
  z: 'L1-5Q9-6 3-1C10-4 5 9 2 5Q2 3 8 0',
  '.': 'l.35-.8', ',': 'l-1 2', '-': 'm0-3h4',
  '!': 'l.35-.8M1-3l1-7', '?': 'l.35-.8M1-3C1-6 7-6 5-9Q3-12 0-8',
  '0': 'M3 0C-2 0 0-10 4-10S8 0 3 0', '1': 'M0-6L4-10V0',
  '2': 'M0-7C2-14 12-10 0 0H7', '3': 'M0-9Q9-12 3-6C10-6 6 3 0-1',
  '4': 'M5 0V-10L0-3H7', '5': 'M6-10H1L0-5C7-10 8 3 0-1',
  '6': 'M6-10C0-10-2 0 3 0S7-9 1-5', '7': 'M0-10H6L1 0M1-5H6',
  '8': 'M3-5C-3-9 4-12 6-9S-2-3 1-1S10-1 3-5', '9': 'M1 0C7-1 8-10 4-10S-1-2 5-5',
};

function vorschub(form: string) {
  return 'mw'.includes(form) ? 12 : 'ij.,!'.includes(form) ? 4 : 'lt-'.includes(form) ? 5 : 'cers'.includes(form) ? 7 : 8;
}

function Handschrift({ id, eintrag }: { id: string; eintrag: string }) {
  // Auf der Karolinie schreiben, je Absatz eine bis drei Zeilen freilassen.
  const zeilen = [4, 5, 6, 7, 11, 12, 13, 14, 16, 17, 18, 19, 23, 24, 25, 26];
  const schrift = [];
  let i = 0, zeile = 0;
  for (const text of heftAbsaetze(eintrag)) {
    let x = 0;
    const woerter = text.slice(0, 720).toLowerCase().replaceAll('ß', 'ss').split(/\s+/);
    for (const wort of woerter) {
      const buchstaben = Array.from(wort, b => b.normalize('NFD'));
      const breite = buchstaben.reduce((summe, b) => summe + vorschub(b[0]), 0);
      if (x > 0 && x + breite > 224) { zeile++; x = 0; }
      for (const [form, akzent] of buchstaben) {
        if (x + vorschub(form) > 224) { zeile++; x = 0; }
        if (zeile >= zeilen.length) break;
        const y = 15 * zeilen[zeile] - .8 + .55 * Math.sin(i / 4) + .2 * Math.sin(i * 3);
        if (zuege[form]) {
          schrift.push(<g key={i}
            transform={`translate(${x} ${y.toFixed(1)}) skewX(${-30 + 2 * Math.sin(i)})`}
            strokeWidth={.81 + (i % 3) * .07} opacity={.68 + (i % 5) * .05}>
            <use href={'#' + id + form.charCodeAt(0)}/>
            {akzent === '\u0308' && <path d="M2-8l.2-.8M5-8l.2-.8"/>}
          </g>);
        }
        x += vorschub(form);
        i++;
      }
      if (zeile >= zeilen.length) break;
      x += 8;
    }
    // Nach jeder kurzen Notiz im nächsten Vierzeilenblock beginnen.
    zeile += 4 - zeile % 4;
  }
  return <g transform="translate(414 0) skewX(4)" stroke="#403e3c" fill="none" strokeLinecap="round">
    <defs>{Object.entries(zuege).map(([buchstabe, zug]) =>
      <path key={buchstabe} id={id + buchstabe.charCodeAt(0)} d={'M0 0' + zug}/>)}</defs>
    {schrift}
  </g>;
}

/** Schraffuren mit schmaler Spitze am Ende des Strichs. Die Schattenseite
 * erhält mehr Graphit. Keine wechselnden Striche beim Blättern. */
function Skizze({ schraffur }: { schraffur: string }) {
  const tannensaum = [], gras = [], fels = [];
  for (let i = 0; i < 160; i++) {
    const x = 18 + i * 2, y = 354 - x * .095 + Math.round(7 * Math.sin(i / 13));
    const h = Math.round(13 + 19 * Math.sin(i * 4) ** 2 + 24 * Math.cos(i / 17) ** 2);
    tannensaum.push(`M${x} ${y}l-6 1 4-11-3 3 4-15-2 3 3 ${19-h} 2 ${h-19}-1-2 4 14-4-3 5 11Z`);
    const halm = 452 + Math.round(Math.cos(i * 35) * 13);
    const dx = Math.round(Math.cos(i) * 20);
    gras.push(`M${x} ${halm}q-2 -23 ${dx} ${-h}q${1-dx} ${h-23} 2 ${h}Z`);
    const grat = 250 + Math.round(9 * Math.sin(i / 7) + 32 * Math.cos(i / 20) + 16 * Math.sin(i / 2));
    fels.push(`M${x} ${grat}l${7+i%8} ${10+i%22} -7 -12Z`);
  }
  return <g transform="skewX(-3)" fill="none" stroke="#454342" strokeLinejoin="round" strokeLinecap="round">
    <path d="M12 312l36-19 11 2 24-12 38 11 31-23 36-8 33-24 13 5 13-1 17 12 18-3 34 24 34 13
      M11 327l78-30 58 13 53-25 21-46-4 23 25-14 40 33M15 392Q118 322 351 353M74 403Q199 353 345 366"/>
    <g fill="#343437" stroke="none">
      <path d={fels.join('')} opacity=".13"/>
      <path d={tannensaum.join('')} opacity=".35"/>
      <path d={tannensaum.join('')} transform="translate(8 6)" opacity=".18"/>
    </g>
    <path d="M180 333v-16l19-9 14 8v16m5-4v-41l6-21 6 21v40m-13-34h15m2 32v-14l26-4 15 12" fill="#bcb29f"/>
    <path d="M170 332l10-16 20-8-7 16zM217 286l7-21v21zM230 314l13-10 18 2-9 7z" fill="#44413b"/>
    {/* Helles Papier unter dem Pfosten deckt den entfernten Hang ab.
        Die Schattierung entsteht aus Längsstrichen und Kreuzschraffur. */}
    <path d="M139 432l12-344 14-9 10 5-7 349" fill="#c7bca9"/>
    <path d="M151 89l14-10-12 334-14 21zM159 135l14-8-3 8z" fill={schraffur}/>
    <path d="M163 84l-9 345m-8-285 27-4m-28 15 26-4M152 87l14 6 9-9"/>
    {Array.from({ length: 11 }, (_,i) => <path key={i}
      d={`M${152+i*1.9} ${90+i%3*9}q-3 102 -4 142l${i%3-5} ${160+i%4*7}`}
      strokeWidth=".7" opacity={i < 6 ? .66 : .31}/>)}
    <path d="M169 110Q179 90 215 78T251 94v18h-7V95Q244 73 216 85L170 115Z" fill={schraffur}/>
    <path d="M170 112Q182 91 215 81T248 95v14M166 107l6-3v14l-6 2Z"/>
    <path d="M201 148Q208 136 233 123L238 109H258L263 124Q288 132 294 145Z" fill={schraffur}/>
    <ellipse cx="248" cy="147" rx="47" ry="11" fill={schraffur}/>
    <path d="M201 147Q244 125 295 145Q287 156 260 157L237 159Q207 157 201 147Z"
      fill={schraffur} transform="translate(496 0) scale(-1 1)" opacity=".74"/>
    <path d="M235 143q14 39 26-1q-13-5-26 1Z" fill="#c7bca9"/>
    <path d="M202 143Q248 128 294 144M205 145Q248 130 292 147M227 125Q248 116 267 126
      M238 113Q248 110 259 113M241 145q6 18 14 7M249 146l-2 4 5-1" strokeWidth=".8"/>
    {Array.from({ length: 14 }, (_,i) => <path key={i} d={`M159 ${170+i*17}l${i%2?7:13} 5m-8-2 4 2`}/>)}
    <path d={gras.join('')} fill="#393737" opacity=".39" strokeWidth=".4"/>
    <path d={gras.join('')} transform="translate(336 13) scale(-.95 1)" opacity=".51" strokeWidth=".65"/>
  </g>;
}

/** Eine Projektion für Papier, Bleistift und Bindung. Entwurfsmaße in
 * Zeichnungseinheiten nach D1609. Licht von links oben, Schatten nach rechts unten. */
export const Heftbild = memo(function Heftbild({ eintrag = '' }: { eintrag?: string }) {
  const id = useId();
  const farbe = (name: string) => 'url(#' + id + name + ')';
  const links = 'M363 22Q345 14 327 16L32 20Q11 20 9 44L-15 466Q-15 503 11 503L348 508L366 514Z';
  const rechts = 'M365 22Q385 12 417 16L645 10Q665 10 669 38L702 434Q703 481 670 492L396 509L371 514Z';
  return <svg className="of-heftbild" viewBox="0 0 750 569" aria-hidden="true">
    <defs>
      <pattern id={id + 'karo'} width="15" height="15" patternUnits="userSpaceOnUse">
        <path d="M.6 15V.6H15" fill="none" stroke="#526982" strokeWidth=".85" opacity=".47" />
      </pattern>
      <linearGradient id={id + 'blatt'}>
        <stop stopColor="#85683f"/><stop offset=".025" stopColor="#b59e7c"/>
        <stop offset=".075" stopColor="#c7bca9"/><stop offset=".925" stopColor="#c7bca9"/>
        <stop offset=".98" stopColor="#b69f7c"/><stop offset="1" stopColor="#816946"/>
      </linearGradient>
      <linearGradient id={id + 'kante'} x2="0" y2="1">
        <stop stopColor="#73502b"/><stop offset=".019" stopColor="#ba915944"/>
        <stop offset=".055" stopColor="#ab795200"/><stop offset=".945" stopColor="#a07c4700"/>
        <stop offset=".976" stopColor="#91643355"/><stop offset="1" stopColor="#72542f"/>
      </linearGradient>
      <linearGradient id={id + 'ecke'} x2=".28" y2="1">
        <stop stopColor="#695942"/><stop offset=".35" stopColor="#d8c6a9"/>
        <stop offset=".71" stopColor="#f8eaca"/><stop offset="1" stopColor="#b59d7b"/>
      </linearGradient>
      <linearGradient id={id + 'draht'} x2="0" y2="1">
        <stop stopColor="#1c1d1b"/><stop offset=".21" stopColor="#c5b495"/><stop offset=".66" stopColor="#524939"/><stop offset="1" stopColor="#111"/>
      </linearGradient>
      <pattern id={id + 'schraffur'} width="4" height="4" patternUnits="userSpaceOnUse">
        <path d="M0 4L4 0M2 4L4 2M0 2L2 0" fill="none" stroke="#373638" strokeWidth=".75" opacity=".7"/>
      </pattern>
      <path id={id + 'ring'} d="M-16 0Q-10-10 14-4Q17-3 16 0" fill="none" strokeLinecap="round"/>
    </defs>
    <g transform="matrix(1 -.06 .07 1 0 32)">
      {[links,rechts].map((d,seite) => <g key={d}>
        {Array.from({ length: 14 }, (_,i) => {
          const tiefe = 14 - i;
          const x = (seite ? 1 : -1) * (tiefe * .67 + Math.sin(i*3));
          return <path key={i} d={d} transform={`translate(${x} ${tiefe * 1.86})`}
            fill={i === 0 ? '#3d3021' : i % 3 === 1 ? '#816748' : '#b6996e'}
            stroke={i % 3 === 1 ? '#3d3023' : '#594933'} strokeWidth={i === 0 ? 4 : 1.2}/>;
        })}
        <path d={d} fill={farbe('blatt')} stroke="#554737" strokeWidth="2"/>
        <path d={d} fill={farbe('karo')}/>
        <path d={d} fill={farbe('kante')} stroke="#f4dcab" strokeWidth=".8"/>
      </g>)}
      <Skizze schraffur={farbe('schraffur')}/>
      <Handschrift id={id} eintrag={eintrag}/>
      <path d="M577 13Q612 26 670 82Q626 74 577 13M617 493L701 425Q692 485 617 493" fill="#45311c" opacity=".62"/>
      <path d="M577 13Q615 23 670 71Q649 58 616 49Q595 40 577 13M620 492Q650 481 700 422Q677 470 674 470Z"
        fill={farbe('ecke')} stroke="#826746"/>
      <path d="M591 22L616 48L644 56M606 30L643 57M635 491L679 459L664 465M-12 471L22 500" fill="none" stroke="#805d39" opacity=".73"/>
      {Array.from({ length: 20 }, (_,i) => <g key={i} transform={`translate(${365+i*.2} ${41+i*24})`}>
        <circle cx="-16" r="6" fill="#211c13"/><circle cx="16" r="6" fill="#211c13"/>
        <use href={'#'+id+'ring'} transform="translate(2 5)" stroke="#251a0b" strokeWidth="9" opacity=".52"/>
        <use href={'#'+id+'ring'} stroke="#181714" strokeWidth="8"/>
        <use href={'#'+id+'ring'} transform="translate(0 -1)" stroke={farbe('draht')} strokeWidth="6"/>
      </g>)}
    </g>
  </svg>;
});
