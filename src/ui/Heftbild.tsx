import { memo, useId } from 'react';

/** Statisches Einlageblatt. Das lesbare Protokoll daneben stammt aus dem Spielstand. */
export const Heftbild = memo(function Heftbild() {
  const id = useId();
  const farbe = (name: string) => 'url(#' + id + name + ')';
  const links = 'M363 22Q345 14 327 16L32 20Q11 20 9 44L5 480Q5 511 29 512L348 517L368 524Z';
  const rechts = 'M365 22Q385 12 417 16L645 10Q676 10 684 38L726 458Q729 494 701 505L396 516L371 525Z';
  return <svg className="of-heftbild" viewBox="-12 -5 767 570" aria-hidden="true">
    <defs>
      <pattern id={id + 'karo'} width="15" height="15" patternUnits="userSpaceOnUse">
        <path d="M0 15V0H15" fill="none" stroke="#506376" strokeWidth="1.25" opacity=".56" />
      </pattern>
      <linearGradient id={id + 'blatt'}>
        <stop stopColor="#847968"/><stop offset=".07" stopColor="#c6bda8"/>
        <stop offset=".82" stopColor="#d0c6b1"/><stop offset="1" stopColor="#9b907d"/>
      </linearGradient>
      <linearGradient id={id + 'draht'} x2="0" y2="1">
        <stop stopColor="#1c1d1b"/><stop offset=".21" stopColor="#989185"/><stop offset=".66" stopColor="#32322e"/><stop offset="1" stopColor="#111"/>
      </linearGradient>
      <pattern id={id + 'fichten'} width="29" height="49" patternUnits="userSpaceOnUse">
        <path fill="#343738" opacity=".54" d="M0 49l8-21-5 5L12 8l-1 35 9-27 4 14-2-2 7 21z"/>
      </pattern>
      <pattern id={id + 'schraffur'} width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 5L5 0" fill="none" stroke="currentColor" opacity=".7"/>
      </pattern>
    </defs>
    {[links,rechts].map(d => <g key={d}>
      {[17,13,9,6,3,0].map((y,i) => <path key={y} d={d} transform={'translate(' + (y/5) + ' ' + y + ')'}
        fill={y === 0 ? farbe('blatt') : i % 2 ? '#6d6354' : '#38342f'} stroke="#312d26" strokeWidth="2"/>)}
      <path d={d} fill={farbe('karo')}/>
    </g>)}
    <path d="M615 12L688 79L660 65Q628 57 615 12" fill="#534d4388"/>
    <path d="M615 12Q649 32 684 74Q674 9 615 12" fill="#ddd5c5" stroke="#978974"/>
    <path d="M654 504L724 449Q707 482 654 504" fill="#dfd5c1" stroke="#655e52"/>
    <g fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
      <path d="M32 314l53-29 34 15 62-24 47-24 21 9 19-9 75 55M35 323l54-26 58 13 53-25 28-33-4 23 25-14 40 22M37 388Q118 322 340 353M74 403Q199 353 333 366"/>
      <path d="M31 321L140 301L187 311L289 283L344 306V333L34 354Z" stroke="none" fill={farbe('fichten')}/>
      <path d="M180 333v-16l19-9 14 8v16m5-4v-41l6-21 6 21v40m-13-34h15m2 32v-14l26-4 15 12" fill="#bcb29f"/>
      <path d="M139 432l12-344 14-9 10 5-7 349m-5-349-9 345m-8-285 27-4m-28 15 26-4" strokeWidth="3" fill={farbe('schraffur')}/>
      <path d="M169 110Q179 90 215 78T251 94v18h-7V95Q244 73 216 85L170 115Z" fill="#635e55" strokeWidth="2"/>
      <path d="M201 148Q208 136 233 123L238 109H258L263 124Q288 132 294 145Z" fill={farbe('schraffur')} strokeWidth="2"/>
      <ellipse cx="248" cy="147" rx="47" ry="11" fill="#504d47" strokeWidth="3"/>
      <path d="M235 146q14 33 26-1z" fill="#c6baa5"/>
      {Array.from({ length: 14 }, (_,i) => <path key={i} d={`M159 ${170+i*17}l${i%2?7:13} 5`} strokeWidth="2"/>)}
      {Array.from({ length: 138 }, (_,i) => {
        const x = 30 + i * 2.12, y = 448 + Math.cos(i * 35) * 13;
        const h = 16 + 46 * Math.sin(i*4) ** 2, dx = Math.cos(i) * 20;
        return <path key={i} d={`M${x} ${y}q-2 -23 ${dx} ${-h}l${-dx*.6} 29`} opacity=".55"/>;
      })}
      {/* Kurze, unregelmäßige Bleistiftzüge auf der Rückseite, keine zweite Textebene. */}
      <g transform="translate(413 0) skewX(5)" opacity=".6">
        {[81,102,123,144,210,231,252,304,325,346,410,431].map((y,i) =>
          <path key={y} d={`M0 ${y}`+Array.from({length: i%3===0 ? 23 : 32}, (_,j) =>
            `q${(j%3)+1} ${-4-10*Math.sin(i*j)} 5 ${-1+Math.cos(j)*2}l2 1${(i+j)%6===0?'m7 0':''}`).join('')}/>)}
      </g>
    </g>
    {Array.from({ length: 20 }, (_,i) => <g key={i} transform={`translate(${365+i*.36} ${42+i*24})`}>
      <circle cx="-16" r="6" fill="#171713"/><circle cx="16" r="6" fill="#171713"/>
      <path d="M-16 0 Q0 -11 16 0" stroke="#181714" strokeWidth="8" fill="none" strokeLinecap="round"/>
      <path d="M-16 -1 Q0 -12 16 -1" stroke={farbe('draht')} strokeWidth="6" fill="none"/>
    </g>)}
  </svg>;
});
