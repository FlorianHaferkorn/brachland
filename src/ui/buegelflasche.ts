/** D1609 · Eigene Sachzeichnung für beide Bildgrößen. Alle Maße sind Setzungen
 * im Bildraster 196 × 654. Kein Weltmodell, keine Änderung der Masse im Beutel.
 * Licht wie beim Modellbild von links oben, gegenüber heller Fensterrand.
 * Die Datenadresse bleibt auch ohne externen SVG-Abruf im Offline-Paket. */
let bild: string | undefined;
export function sudflasche(): string {
  return bild ??= 'data:image/svg+xml,' + encodeURIComponent(zeichneSudflasche());
}

function verlauf(name: string, farben: string, senkrecht = false): string {
  const felder = farben.split(' ').map(angabe => {
    const [ort, farbe, deckung = 1] = angabe.split(':');
    return `<stop offset="${ort}%" stop-color="#${farbe}" stop-opacity="${deckung}"/>`;
  });
  return `<linearGradient id="${name}" ${senkrecht ? 'x2="0" y2="1"' : ''}>${felder.join('')}</linearGradient>`;
}

function zeichneSudflasche(): string {
  let saat = 1609;
  const streu = (n: number) => {
    saat = Math.imul(1664525, saat) + 1013904223 >>> 0;
    return Math.floor(saat * n / 4294967296);
  };
  // Kurze, unterschiedlich lange Scheuerspuren vom Kasten und Schlieren im Glas.
  const spuren = Array.from({ length: 185 }, () => {
    const x = streu(196), y = 52 + streu(600), laenge = 1 + streu(13);
    const dx = streu(6) - 3;
    return `M${x} ${y}q${dx} -4 ${dx + streu(5) - 2} -${laenge}`;
  });
  // Die Zweige liegen im Bodensatz. Je Blattpaar nimmt die Länge zur Spitze ab.
  function zweig(x: number, y: number, drehung: number, laenge: number, paare: number): string {
    let blaetter = '';
    for (let i = 1; i <= paare; ++i) {
      for (const seite of [1, -1]) {
        const mass = (.92 - .43 * i / paare) * (1 + streu(35) / 100);
        blaetter += `<use xlink:href="#blatt" transform="translate(0 -${Math.round(laenge * i / paare) - streu(5)})
          scale(${seite} 1) rotate(${28 + streu(77)}) scale(${mass.toFixed(2)} ${(mass * (1 + streu(40) / 100)).toFixed(2)})"/>`;
      }
    }
    return `<g transform="translate(${x} ${y}) rotate(${drehung})">
      <path d="M-1.6 0L0 -${laenge + 8}L1 0Z" fill="#9e832b"/>${blaetter}</g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    viewBox="0 0 196 654" width="392" height="1308">
    <defs>
      ${verlauf('glas', '0:393728 3:938465 5:413a29 8:61523e 18:383126 25:8a7960 34:302b21 49:484134 60:534b3a 75:837057 81:392e20 88:665339 94:342e24 99:aa997c 100:28271f')}
      ${verlauf('hals', '0:4e4435 5:96886e 12:2a251c 23:756856 31:4c4031 44:27231c 54:403930 65:675e50 76:b0a693 83:5a5248 96:44392b 100:86765c')}
      ${verlauf('luft', '0:100a03:.73 19:3c372b:.05 37:0f0b04:.59 63:8f806b:.08 94:ddd1b7:.55 100:8e7846:.22', true)}
      ${verlauf('tee', '0:766023 2:3c2f0a 14:483708 28:7a5904 44:4c3603 64:291e03 80:413204 97:30250c 100:0c0b06', true)}
      ${verlauf('tiefe', '0:635232 4:14100a:.89 9:241c0a:.72 17:63511c:.23 36:0d0e08:.73 55:1b1803:.25 73:a77f31:.29 86:8b6927:.34 96:221a06:.8 100:997739:.57')}
      ${verlauf('blattgruen', '0:241f01 37:464006 47:746713 52:312d02 96:191704')}
      ${verlauf('wange', '0:ead3a6:0 20:edddc9:.25 55:fff1d2:.08 85:fff9de:.56 100:c9b594:0')}
      ${verlauf('porzellan', '0:3a332a 5:88745a 17:b19c83 25:9d8567 48:665039 71:736049 85:968064 95:5e503c 100:271e15')}
      ${verlauf('gummi', '0:261108 23:672718 46:802919 58:9f4334 76:662315 100:270d07')}
      ${verlauf('draht', '0:3e3022 5:82715e 14:433426 32:b5a38c 42:76644d 55:332619 70:c4b6a2 83:5f503f 100:362b21')}
      ${verlauf('stahl', '0:ad9c84 9:574637 27:48372b 46:776653 58:cbb79c 65:78674f 87:42321d 100:2c1f11', true)}
      ${verlauf('boden', '0:140e04:0 43:110c02:.78 65:453921 73:292316 91:1b1913 100:090903', true)}

      <filter id="streuung" color-interpolation-filters="sRGB">
        <feTurbulence baseFrequency=".054 .04" numOctaves="3" seed="99"/>
        <feDisplacementMap in="SourceGraphic" scale="10" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="staub" color-interpolation-filters="sRGB">
        <feTurbulence baseFrequency=".24 .16" numOctaves="3" seed="18"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer>
          <feFuncA type="table" tableValues="0 0 0 0 .025 .12 .55 .73"/>
        </feComponentTransfer>
        <feComposite in2="SourceGraphic" operator="in"/>
      </filter>
      <filter id="flecken" color-interpolation-filters="sRGB">
        <feTurbulence baseFrequency=".085 .047" numOctaves="4" seed="21"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer>
          <feFuncA type="table" tableValues=".67 .48 .03 .0 .02 .15 .42 .65"/>
        </feComponentTransfer>
        <feComposite in2="SourceGraphic" operator="in"/>
      </filter>
      <path id="form" d="M59 54 Q55 54 55 58V65L58 70L56 110Q50 112 50 124
        C50 224 3 227 2 316 C1 417 -2 596 4 626 Q7 653 98 654 Q189 653 192 626
        C197 596 195 417 194 316 C193 227 146 224 146 124 Q146 112 140 110L138 70L141 65V58Q141 54 137 54Z"/>
      <clipPath id="innen"><use xlink:href="#form"/></clipPath>
      <g id="blatt">
        <path d="M0 0Q-7 -5 -8 -13L-6 -12L-9 -21L-7 -20L-8 -29L-6 -28Q-7 -35 1 -47Q6 -36 6 -29
          L8 -31L6 -19L8 -21L6 -12L8 -14Q8 -7 0 0" fill="url(#blattgruen)"/>
        <path d="M0 0L1 -40M0 -9L-6 -17M0 -14L6 -24M0 -22L-5 -29" stroke="#84763f" stroke-width=".58" fill="none" opacity=".54"/>
      </g>
    </defs>

    <use xlink:href="#form" fill="url(#glas)"/>
    <g clip-path="url(#innen)">
      <path d="M48 53H148V139L168 202H27L48 132Z" fill="url(#hals)"/>
      <path d="M0 53H196V293H0Z" fill="url(#luft)"/>
      <g filter="url(#streuung)">
        <path d="M54 128L63 118C66 201 36 198 30 277L7 309L19 244Z M117 58L131 58
          C124 145 146 213 180 282L145 281C128 187 101 127 117 58" fill="url(#wange)"/>
        <path d="M58 141L68 178L41 249L27 251 M110 88L112 164L134 180L140 242L99 224"
          stroke="#241c12" stroke-width="7" opacity=".34" fill="none"/>
      </g>

      <path d="M7 281Q98 268 189 281V654H7Z" fill="url(#tee)"/>
      <g filter="url(#streuung)">
        <g opacity=".55">${zweig(43, 644, 23, 292, 7)}${zweig(101, 644, 17, 127, 5)}</g>
        ${zweig(128, 642, -16, 280, 6)}
        ${zweig(153, 637, -7, 147, 3)}
        ${zweig(106, 572, -37, 116, 3)}
      </g>
      <path d="M0 281Q98 294 196 281V654H0Z" fill="url(#tiefe)"/>
      <ellipse cx="98" cy="283" rx="91" ry="7" fill="#b08c21" opacity=".31"/>
      <path d="M9 279Q97 295 187 279 Q99 300 9 279" fill="#ddbb62" opacity=".57"/>
      <path d="M10 279Q98 267 186 279 M19 282Q88 295 183 281" fill="none" stroke="#f1e4c8" opacity=".66" filter="url(#streuung)"/>
      <path d="M0 596Q98 626 196 596V654H0Z" fill="url(#boden)"/>
      <path d="M7 613Q8 638 98 638Q182 638 188 614Q183 643 98 643Q10 642 7 613" fill="#af9451" opacity=".32"/>

      <!-- Glanz und Reibspuren liegen auf der Außenhaut, auch vor der Flüssigkeit. -->
      <g filter="url(#streuung)">
        <path d="M56 126C61 195 17 251 12 301L10 547L23 332Q20 257 48 216Q63 189 66 137Z
          M118 57C112 130 127 195 147 236Q161 266 163 328L166 502
          L177 415L176 323Q174 256 146 217C127 167 129 120 130 60Z" fill="url(#wange)"/>
        <path d="M66 70L66 104L61 137 M45 204L28 265 M72 184L61 241 M111 80Q102 165 136 231
          M142 218Q169 263 175 325L173 511 M179 313L181 515 M17 332L17 422"
          fill="none" stroke="#fff4e3" stroke-width="1.6" opacity=".37"/>
        <path d="M116 142L122 171L119 166L125 184L122 181L142 255L133 243L126 221L118 211Z
          M129 202L137 211L144 237L140 235Z M66 70L70 68L68 93L65 118Z" fill="#fffae9" opacity=".61"/>
        <path d="M109 203L113 236L106 211 M68 160L56 208L55 220 M108 241L114 248L110 251"
          fill="none" stroke="#fffdef" stroke-width="2.8" opacity=".69"/>
      </g>
      <path d="M11 290Q7 475 9 508 M184 414L185 594 M33 271L41 240 M133 225L124 185 M123 60L121 102"
        fill="none" stroke="#fef8e4" stroke-width=".76" opacity=".5"/>
      <path d="M8 434Q86 392 171 344 M109 393L135 367 M58 399L110 372 M73 425L170 349
        M130 150L135 133 M47 597L103 534 M160 472L178 463 M116 434L150 412"
        fill="none" stroke="#e8dbbd" stroke-width=".8" opacity=".4"/>
      <path d="${spuren.join('')}" fill="none" stroke="#fff3cd" stroke-width=".75" opacity=".31"/>
      <use xlink:href="#form" filter="url(#flecken)" opacity=".8"/>
      <use xlink:href="#form" filter="url(#staub)" opacity=".84"/>
      <path d="M50 113Q98 109 146 113M53 66Q98 69 143 66" fill="none" stroke="#161410" stroke-width="4" opacity=".47"/>
      <path d="M54 68Q97 72 142 68M56 59Q100 56 141 59" stroke="#d3c4b1" fill="none" opacity=".57"/>
    </g>

    <!-- Zwei Drahtbügel. Der innere schwenkt in den Halsbohrungen,
         der äußere hält den Stopfen über die seitlichen Achsenden. -->
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path id="verschluss" d="M65 32L57 32Q46 32 43 43L24 118Q17 150 31 156
        M131 32L139 32Q150 32 153 43L172 118Q179 150 165 156"/>
      <path id="spanner" d="M55 108C39 106 36 115 30 145Q23 168 32 166L37 145
        M141 108C157 106 160 115 166 145Q173 168 164 166L159 145"/>
      <path id="hebel" d="M37 145Q93 161 159 145"/>
      <g stroke="#191208" stroke-width="10" opacity=".9">
        <use xlink:href="#verschluss"/><use xlink:href="#spanner"/><use xlink:href="#hebel" y="2"/>
      </g>
      <g stroke-width="7.5">
        <use xlink:href="#verschluss" stroke="url(#stahl)"/>
        <use xlink:href="#spanner" stroke="url(#stahl)"/>
        <use xlink:href="#hebel" stroke="url(#draht)"/>
      </g>
      <g opacity=".8" stroke="#dfcfbc" stroke-width="1.4">
        <path d="M65 30L55 30Q44 30 40 46L22 117M136 31L142 31Q149 31 153 49L171 120
          M54 106C39 104 33 125 29 145M141 106C157 104 159 122 163 140"/>
        <path d="M39 143Q96 158 156 143" stroke-width="1.9"/>
      </g>
      <g stroke-width="3.3" opacity=".48" stroke="#291b0f">
        <use xlink:href="#verschluss" x="1.6"/><use xlink:href="#spanner" x="1.6"/><use xlink:href="#hebel" y="2"/>
      </g>
      <path d="M48 146Q74 153 106 151M135 148L148 145M37 117L34 130M158 78L164 101" stroke="#fff4e7" opacity=".74"/>
      <g filter="url(#staub)" stroke="black" stroke-width="7" opacity=".8">
        <use xlink:href="#verschluss"/><use xlink:href="#spanner"/><use xlink:href="#hebel"/>
      </g>
    </g>

    <rect x="57" y="43" width="82" height="13" rx="6" fill="url(#gummi)" stroke="#250f06" stroke-width="2"/>
    <path d="M63 47L102 46L133 47L110 49L72 48" fill="#dfa185" opacity=".46"/>
    <path id="stopfen" d="M57 11Q57 3 98 2Q138 3 139 11L134 40Q133 45 98 45Q63 45 62 40Z" fill="url(#porzellan)"/>
    <ellipse cx="98" cy="7" rx="40" ry="6.8" fill="#d2c2aa"/>
    <ellipse cx="99" cy="6" rx="28" ry="3.8" fill="#bcaa92"/>
    <path d="M61 7Q65 15 119 11L102 12L84 14L67 12L66 18L64 11Z" fill="#fff7e3" opacity=".9"/>
    <path d="M121 11L124 11L119 25L118 31 M70 14L71 22L74 17L76 32" fill="#dec8ab" opacity=".67"/>
    <path d="M63 42Q98 44 131 42Q98 49 63 42" fill="#34200e" opacity=".85"/>
    <use xlink:href="#stopfen" filter="url(#flecken)"/>
    <use xlink:href="#stopfen" filter="url(#staub)"/>
  </svg>`;
}
