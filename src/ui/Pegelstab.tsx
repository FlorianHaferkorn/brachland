import { memo, useId } from 'react';

/** Eine emaillierte Messlatte als Sachzeichnung. Striche in gleichmäßigen Abständen,
 * Beschriftung alle zehn Teilstriche. Sie zeigt keinen Wasserstand der Spielwelt an. */
export const Pegelstab = memo(function Pegelstab() {
  const id = useId();
  const farbe = (name: string) => 'url(#' + id + name + ')';
  return <svg aria-hidden="true" viewBox="0 0 174 800" className="of-pegel">
    <defs>
      <linearGradient id={id + 'lack'} x2=".95" y2=".36">
        <stop stopColor="#2d201e"/><stop offset=".04" stopColor="#eed6b3"/>
        <stop offset=".09" stopColor="#b5ac98"/><stop offset=".28" stopColor="#aaa597"/>
        <stop offset=".94" stopColor="#6b6b64"/><stop offset="1" stopColor="#382f27"/>
      </linearGradient>
      <linearGradient id={id + 'licht'} x2="0" y2="1">
        <stop stopColor="#090c10" stopOpacity=".5"/><stop offset=".28" stopColor="#141518" stopOpacity=".03"/>
        <stop offset=".72" stopColor="#141518" stopOpacity=".22"/><stop offset="1" stopColor="#060709" stopOpacity=".96"/>
      </linearGradient>
      <radialGradient id={id + 'stahl'} cx=".26" cy=".2" r=".75">
        <stop stopColor="#e9ddc9"/><stop offset=".28" stopColor="#837566"/>
        <stop offset=".65" stopColor="#4a3a2f"/><stop offset="1" stopColor="#171311"/>
      </radialGradient>
      <filter id={id + 'rost'}>
        <feTurbulence type="fractalNoise" baseFrequency=".074 .1" numOctaves="4" seed="41"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="linear" slope="2" intercept="-.5"/></feComponentTransfer>
        <feComposite in2="SourceGraphic" operator="in"/>
        <feBlend in2="SourceGraphic" mode="multiply"/>
      </filter>
      <path id={id+'form'} d="M17 789L21 36Q21 5 54 5L136 7Q158 8 159 32L163 777Q163 794 140 794H33Q17 794 17 789"/>
    </defs>
    <use href={'#'+id+'form'} fill={farbe('lack')} stroke="#483328" strokeWidth="6"/>
    <g fill="#191c1f">
      {Array.from({ length: 46 }, (_, i) =>
        <rect key={i} x="24" y={749-i*15.3} width={i%5===0 ? 59 : i%2 ? 17 : 30} height={i%5===0 ? 13 : 6}/>)}
      {[1,2,3,4].map(n => <text key={n} x="88" y={776-153*n} textLength="67" lengthAdjust="spacingAndGlyphs"
        fontSize="76" fontWeight="730">{10*n}</text>)}
    </g>
    <g fill="#432b1d" stroke="#766150" strokeWidth="2">
      <path d="M157 253l-5 11-2 23-11 5-4 18-12 5 4 14 15 13 3 19 14 6zM161 653l-16 8-7 12 3 7-13 12 5 12 11 4 3 14 15 8zM21 199l11 8-2 27-9 12zM19 492l7-1 2 11-5 17 5 9-10 34z"/>
      <path d="M127 324l-26 7-28-14 3-10-28-11M75 317l-4 13-21 7m82 359-18-22-10 4-23-16M25 500l31-21-3-15 17-11" fill="none" strokeWidth="1"/>
    </g>
    <use href={'#'+id+'form'} fill="#704c34" opacity=".29" filter={farbe('rost')}/>
    {[29,764].map(y => <g key={y} transform={'translate(91 '+y+')'}>
      <circle cy="3" r="17" fill="#171414"/><circle r="14" fill={farbe('stahl')}/>
      <path d="M-9 3L8 -4" stroke="#211916" strokeWidth="3"/>
    </g>)}
    <use href={'#'+id+'form'} fill={farbe('licht')}/>
    <path d="M16 650L22 30Q24 10 43 7" fill="none" stroke="#f8d7af" strokeWidth="2" opacity=".85"/>
  </svg>;
});
