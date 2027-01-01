/** Sachansichten nach den Beschreibungen in content/gegenstaende. Alle Maße sind
 * Bildkoordinaten, keine Größen- oder Gewichtsangaben im Spiel. */
import { memo, useId, type ReactNode } from 'react';

const reihe = (n: number, zeichne: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => zeichne(i));

export const Fundzeichnung = memo(function Fundzeichnung({ art, ersatz }: { art: string; ersatz: ReactNode }) {
  const id = useId();
  const farbe = (name: string) => 'url(#' + id + name + ')';
  const stahl = farbe('stahl'), leder = farbe('leder'), leinen = farbe('leinen'), blatt = farbe('blatt');
  const niet = (x: number, y: number) => <circle cx={x} cy={y} r="5" fill={stahl} stroke="#2b271f" />;
  function form() {
    switch (art) {
      case 'lieferbuch-esse': case 'pegelbuch': case 'einsicht': case 'zettel-harz-auf-leinen':
      case 'wartungsblatt-k7': case 'flurkarte-west': case 'stammkarte-null': {
        const buch = art === 'pegelbuch' || art === 'lieferbuch-esse';
        return <g transform="rotate(-8 140 175)">
          {buch && <rect x="36" y="46" width="216" height="280" rx="10" fill={leder}/>}
          <path d="M37 39L239 36L242 302L229 314L34 311Z" fill={buch ? art === 'pegelbuch' ? '#3d4946' : leder : leinen}/>
          {buch ? <>
            <path d="M51 40L49 311M58 44L56 308" stroke="#1b181585" strokeWidth="5"/>
            <rect x="83" y="79" width="130" height="59" fill={leinen}/>
            <path d="M92 94H202M92 104H184M92 121H202" stroke="#3b3632" strokeWidth="2"/>
          </> : art === 'flurkarte-west' ? <>
            {reihe(19, i => <path key={i} d={`M42 ${45 + 6*i}q100 ${-10+i} 42 110T230 ${177+6*i}`} fill="none" stroke="#554938" opacity=".6"/>)}
            <path d="M44 280L86 191L144 147L180 156L225 61" stroke="#814232" strokeWidth="3" fill="none"/>
            <path d="M138 40V309M37 171H240" stroke="#504735" opacity=".55"/>
          </> : art === 'stammkarte-null' ?
            <>
              <path d={'M52 60H224M52 60V286M224 60V286' + reihe(8, i => `M52 ${88+i*28}H224`).join('') + reihe(5, i => `M${80.7+i*28.7} 60V284`).join('')} fill="none" stroke="#4b4438" strokeWidth="1.5" opacity=".7"/>
              {reihe(48, i => <path key={i} d={`M${59+i%6*28.7} ${74+Math.floor(i/6)*28+i%3}l5 7l${9+i*5%4} -15`} fill="none" stroke="#2f3a52" strokeWidth="2.4"/>)}
            </>
            : reihe(art === 'zettel-harz-auf-leinen' ? 3 : 14, i => <path key={i}
              d={`M55 ${73+i*15}h${48+i*23%52}m9 -1l${29+i*5%27} 1`} stroke="#433a32" strokeWidth="2.7" opacity=".76"/>)}
          <path d="M238 274L208 308L237 304Z" fill={leinen} opacity=".7"/>
        </g>;
      }
      case 'chitinweste': case 'flechtenkutte': case 'wachstuchkittel': case 'werkskluft':
      case 'paddeljacke': case 'stalljanker': {
        const weste = art === 'chitinweste';
        const tuch = art === 'paddeljacke' ? '#4c5d60' : art === 'stalljanker' ? '#5b5a4b' : leder;
        return <g transform={weste ? 'translate(-26 -8) scale(1.18)' : undefined}>
          {!weste && <path d="M72 57L39 79L19 142L8 254L50 265L70 145M209 58L240 86L272 254L232 265L211 140" fill={tuch}/>}
          <path d={`M67 58L110 40Q140 67 170 40L214 60Q190 131 217 142L224 ${weste?235:311}Q140 ${weste?251:330} 56 ${weste?236:310}L65 141Q90 126 67 58`} fill={art === 'flechtenkutte' ? blatt : tuch}/>
          <path d="M101 43L131 123L111 102L86 61ZM182 45L140 123L175 97L191 62Z" fill={leder} stroke="#a39378"/>
          {weste ? reihe(6, i => <g key={i} transform={`translate(${70+i%2*71} ${115+Math.floor(i/2)*38})`}>
            <path d="M0 0H67L64 32L8 37Z" fill={stahl}/>{niet(10,9)}{niet(56,9)}
          </g>) : <>
            <path d="M141 112V316M73 221L118 215M163 215L210 221" stroke="#29231f" strokeWidth="5"/>
            {reihe(6,i => <g key={i}>{niet(135,130+i*31)}</g>)}
            {art === 'werkskluft' && <rect x="157" y="112" width="43" height="20" fill={stahl}/>}
          </>}
        </g>;
      }
      case 'branntkalk': case 'saatgut-rein': case 'koeder': case 'gleiter':
        return <>
          <path d="M78 42Q106 53 114 32L146 44L195 31L167 91C234 124 237 236 248 286Q251 322 145 315L46 320Q22 291 56 194Q60 139 110 93Z" fill={art === 'koeder' ? leder : leinen}/>
          <path d="M70 169L112 97L92 211M121 99L119 149L139 101M158 99Q200 129 214 195M157 85L171 50" fill="#372b203b"/>
          {reihe(5,i => <path key={i} d={`M99 ${81+i*5}q42 ${9-i*3} 78 0`} fill="none" stroke={i%2?'#958468':'#453f32'} strokeWidth="6"/>)}
          {art === 'gleiter' && <path d="M94 118L65 294M171 110L209 293M51 209L225 187" stroke="#473a2e" strokeWidth="16"/>}
        </>;
      case 'tauchzeug': case 'kohlensaeure': case 'gaskartusche': case 'katalysator-v3': case 'torfkern': {
        const kurz = art === 'gaskartusche';
        return <g transform={kurz ? 'translate(-83 10) scale(1.6 .94)' : undefined}>
          {art === 'tauchzeug' && <path d="M115 53C6 47 61 199 51 295Q52 337 103 316" stroke="#827967" fill="none" strokeWidth="14"/>}
          <rect x="116" y={kurz?116:21} width="48" height={kurz?52:90} fill={stahl} rx="6"/>
          <path d={`M85 295V${kurz?180:115}q0 -48 55 -48t55 48V295Q195 332 140 332T85 295Z`} fill={art === 'torfkern'?leder:stahl}/>
          <path d="M85 288Q140 301 195 288M85 298Q140 311 195 298" stroke="#322c25" fill="none" strokeWidth="4"/>
          <path d="M85 168Q139 182 195 168V233Q138 245 85 233Z" fill={art === 'torfkern'?leder:'#d6cbb2'} opacity=".65"/>
          {art === 'kohlensaeure' && <rect x="92" y="36" width="96" height="17" rx="6" fill={leder}/>}
        </g>;
      }
      case 'regelkarte-inkubator':   // D1808: flache Chipkarte statt Steckkarte, Technik von 2026
        return <g transform="rotate(-14 140 175)">
          <rect x="22" y="103" width="240" height="152" rx="11" fill="#2b2822"/>
          <rect x="20" y="99" width="240" height="152" rx="11" fill="#c9c5b8" stroke="#8e8979" strokeWidth="2"/>
          <path d="M21 126V110q0 -10 10 -10H249q10 0 10 10V126Z" fill="#56656a"/>
          <rect x="44" y="150" width="50" height="40" rx="6" fill="#b89a5c" stroke="#6d5a34" strokeWidth="1.5"/>
          <path d="M44 163H60M44 177H60M78 163H94M78 177H94M60 150V190M78 150V190M60 170H78" fill="none" stroke="#6d5a34" strokeWidth="1.5"/>
          <path d="M116 158H232M116 172H204M116 186H219" stroke="#5c594f" strokeWidth="4"/>
          <path d="M44 224H132" stroke="#77736a" strokeWidth="3"/>
          <path d="M176 251L198 208L189 193M232 120L247 150M38 205L61 214" fill="none" stroke="#7f7a6c" strokeWidth="1.4" opacity=".8"/>
        </g>;
      case 'herzfunke': case 'zaunbatterie':
        return <>
          <path d="M39 96L72 72H246L214 96Z" fill={stahl}/>
          <path d="M214 96L246 72V252L214 284Z" fill={leder}/>
          <rect x="37" y="96" width="177" height="188" rx="5" fill="#464942" stroke="#938b7e" strokeWidth="3"/>
          <rect x="68" y="60" width="32" height="26" fill={stahl}/><rect x="177" y="60" width="32" height="26" fill={stahl}/>
          <rect x="63" y="141" width="121" height="66" fill={leinen}/>
          <path d="M71 157H170M71 167H170M71 188H115" stroke="#4b453c" strokeWidth="3"/>
          {niet(50,108)}{niet(201,108)}
        </>;
      case 'schluessel-schieberhaus': case 'plombenzange': case 'schlussstein-stange': case 'federstahl':
        return <g transform="rotate(29 140 175)" strokeLinecap="round">
          {art === 'schluessel-schieberhaus' ? <>
            <ellipse cx="140" cy="91" rx="69" ry="48" fill="none" stroke={stahl} strokeWidth="21"/>
            <rect x="124" y="133" width="32" height="183" fill={stahl}/>
            <path d="M189 115Q239 133 209 162" fill="none" stroke="#b3a995" strokeWidth="4"/>
            <rect x="182" y="154" width="45" height="66" fill={stahl} rx="6"/>{niet(205,163)}
          </> : art === 'plombenzange' ? <>
            <path d="M86 305L149 112L104 55L136 48L164 113L110 320ZM176 319L113 112L148 45L178 56L134 114L204 303Z" fill={stahl}/>
            <circle cx="140" cy="113" r="22" fill={stahl}/>{niet(140,113)}
          </> : art === 'federstahl' ? <>
            <path d="M144 18Q71 179 143 337L169 336Q103 183 174 17Z" fill={stahl}/>
            {niet(157,27)}{niet(151,326)}
          </> : <path d="M75 73Q102 -5 149 36L152 286L167 332H116L127 285L124 48Q103 46 75 73" fill={stahl}/>}
        </g>;
      case 'halfter': case 'kletterzeug': case 'netzschlinge': case 'eichsiegel':
        return <>
          {reihe(art==='kletterzeug'?10:2,i => <ellipse key={i} cx={127+i*3} cy={163+i*2} rx={78-i*2} ry="122"
            transform={`rotate(${i*4-12} 140 175)`} fill="none" stroke={art==='halfter'?leder:stahl} strokeWidth={art==='halfter'?19:7}/>)}
          <path d="M75 216L185 272L177 311L54 257Z" fill={art==='eichsiegel'?stahl:leder}/>
          {niet(84,242)}{niet(158,281)}
        </>;
      case 'fichtenspitzen': case 'setzling': case 'winterhaar':
        return <g transform="rotate(13 140 175)">
          {reihe(art==='winterhaar'?72:6,i => <g key={i} transform={`rotate(${(i*17)%47-24} 140 285)`}>
            <path d={`M143 308Q${92+i%7*12} 158 ${120+i%6*7} ${38+i%13*6}`} fill="none"
              stroke={art==='winterhaar'?(i%2?'#877f77':'#ccc6b9'):'#685737'} strokeWidth={art==='winterhaar'?1:4}/>
            {art!=='winterhaar' && reihe(art==='setzling'?6:14,j => <path key={j} d="M0 0Q-25 -9 -34 -44Q-9 -32 0 0"
              transform={`translate(135 ${90+j*(art==='setzling'?26:11)}) scale(${(j%2?1:-1)*(art==='setzling'?1.5:.7)} 1)`} fill={blatt}/>)}
          </g>)}
          {art==='setzling' && <path d="M94 268L145 250L188 274L166 325L103 318Z" fill={leder}/>}
        </g>;
      case 'baldrianwurzel': case 'enzianwurzel': case 'meisterwurz':
        return <g transform="rotate(-16 140 175)">
          {reihe(art==='baldrianwurzel'?30:9,i => <path key={i} d={`M${115+i%8*7} 107q${i%2?83:-72} 66 ${(i*37)%140-70} ${124+i%6*17}l-9 -19Q136 170 126 113`} fill={leder} stroke="#947450"/>)}
          <path d="M125 36L179 44L172 78L183 95L155 160L115 144L97 112L119 71Z" fill={leder}/>
          <ellipse cx="152" cy="42" rx="28" ry="11" fill={leinen}/>
          {reihe(10,i => <path key={i} d={`M119 ${60+i*8}q21 13 47 3`} stroke="#43352c" fill="none"/>)}
        </g>;
      case 'eiprobe-rein':
        return reihe(12,i => <ellipse key={i} cx={62+i%4*51+i%3*6} cy={110+Math.floor(i/4)*56} rx="29" ry="35" fill={farbe('ei')}/>);
      case 'birkenporling': case 'zunder': case 'mark': case 'haertling': case 'kernschlacke': case 'chitinspan': case 'abwurf':
        return <g transform="rotate(-21 140 175)">
          <path d="M33 154L65 88L157 72L209 105L238 163Q257 216 181 266L94 258L53 235Z" fill={art==='mark'?leinen:leder}/>
          {reihe(8,i => <path key={i} d={`M${41+i*6} ${155-i*7}Q128 ${298-i*18} ${235-i*6} ${153-i*7}`}
            stroke={art==='kernschlacke'||art==='chitinspan'?stahl:leder} strokeWidth="12" fill="none"/>)}
          <path d="M47 196Q127 275 238 164Q234 252 137 270Q71 268 47 196" fill={art==='birkenporling'?leinen:leder}/>
        </g>;
      default: return null;
    }
  }
  const motiv = form();
  if (!motiv) return ersatz;
  return <svg viewBox="0 0 280 350" aria-hidden="true">
    <defs>
      <linearGradient id={id+'stahl'}>
        <stop stopColor="#383738"/><stop offset=".13" stopColor="#989790"/><stop offset=".26" stopColor="#d2cec0"/>
        <stop offset=".52" stopColor="#888882"/><stop offset=".83" stopColor="#373536"/><stop offset="1" stopColor="#656059"/>
      </linearGradient>
      <linearGradient id={id+'leder'} x2=".95" y2=".29">
        <stop stopColor="#443829"/><stop offset=".25" stopColor="#907457"/><stop offset=".52" stopColor="#685341"/>
        <stop offset=".86" stopColor="#372c24"/><stop offset="1" stopColor="#594535"/>
      </linearGradient>
      <linearGradient id={id+'leinen'} x2=".92" y2=".34">
        <stop stopColor="#95856b"/><stop offset=".23" stopColor="#e2d4b8"/><stop offset=".58" stopColor="#c1b196"/><stop offset="1" stopColor="#877961"/>
      </linearGradient>
      <linearGradient id={id+'blatt'} x2=".8" y2=".5">
        <stop stopColor="#9b9b66"/><stop offset=".5" stopColor="#636937"/><stop offset="1" stopColor="#313824"/>
      </linearGradient>
      <radialGradient id={id+'ei'} cx=".34" cy=".29" r=".7">
        <stop stopColor="#f3e7cc"/><stop offset=".6" stopColor="#b6a180"/><stop offset="1" stopColor="#514536"/>
      </radialGradient>
      <filter id={id+'korn'} colorInterpolationFilters="sRGB">
        <feTurbulence baseFrequency=".48" numOctaves="3" seed="17"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComposite operator="in" in2="SourceGraphic"/>
        <feBlend mode="multiply" in2="SourceGraphic"/>
      </filter>
    </defs>
    <g filter={farbe('korn')}>{motiv}</g>
  </svg>;
});
