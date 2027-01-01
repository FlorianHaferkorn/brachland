/**
 * BRACHLAND — Hausmaterial mit Fensterglut (D134)
 *
 * Ein Material für alle Häuser einer Kachel: Wand, Holz, Fenster, Sockel, Tür
 * stecken als Vertexfarben in der Geometrie. Nachts fehlte dem Dorf das eine,
 * woran man ein bewohntes Haus erkennt — Licht hinter den Fenstern. Der
 * billigste Weg dahin ist derselbe wie beim Wasser (`bandmaterial.ts`): kein
 * zweites Material, keine zweite Geometrie, kein zweiter Draw Call, sondern ein
 * Attribut je Ecke (`glut`, 1 an brennenden Scheiben, sonst 0) und eine Zeile
 * Emissiv im Fragment-Shader, skaliert mit einem Uniform je Stimmung.
 *
 * Die Glutfarbe ist warm und liegt als Strahldichte **vor** der Belichtung:
 * Bei `nacht` (Belichtung 2,6) kommt eine Scheibe damit auf rund 0,7 linear —
 * hell, aber nicht ausgebrannt, und der Rahmen daneben bleibt, was er ist.
 */
import * as THREE from 'three';
import { ABFLUSS_KORN, ABFLUSS_WAND, ABFLUSS_WAND_VERTEX } from './hausabfluss.js';
import { kalkvorrat, KALK_PARS, KALK_FARBE, KALK_VERTEX } from '../scenes/Dorfputz.js';
import { DACHFLECHTEN, dachmoosGlsl, dachkarte, pfannensteigung } from './dorfdeckung.js';
import dorfwerte from '../../content/dorfheute.json';
import { DACHFEIN_AN, DORFHEUTE_AN, DORF_TIEFE, DORFPUTZ_AN, dorfmessAus } from './dorfheute.js';
import { WILDWUCHS_AN } from './wildwuchs.js';
import { AUSBAU_FARBE, AUSBAU_RAUSCHEN } from './hausausbau.js';
import { HAUSAUSBAU_AN, BAUWELT_AN, WELTVERFALL_AN, WELTLOOK_AN, HAUS_ECHT, HAUSFRONT_AN, HOF_AN, HAUS_SHADER_SPAR_AN, HOF_BODEN_AN, HOF_VERFALL_AN, HOF_ZIEL_AN, HOF_DACHBRUCH_AN, HOF_LICHT_AN, HOF_ZIELTREUE_AN, HOF_VERFALLVERLAUF_AN, HOF_ORTSALTERUNG_AN, WESTVERFALL_AN, WESTDETAIL_AN, WESTFASSADE_AN, WESTANSCHLUSS_AN } from './echt.js';
import { bueschelTextur } from './laubkarten.js';
import { HAUSFRONT_PARS, HAUSFRONT_FARBE } from './hausfront.js';
import { hofTextur, hofUniforms, HOF_HAUS_PARS, HOF_HAUS_FARBE, HOF_HAUS_NORMAL } from './hofmaterial.js';
import { MILBINGERDETAIL_AN, MILBINGERSUBSTANZ_AN, HAUS_POM_AN } from './echt.js';
import { pomPars, pomWahl, POM_FUGE } from './hauspom.js';
import { OBERFLAECHEN_GLSL } from './oberflaechen.js';
import type { Wiesenbereich } from './wiesenbereich.js';
import HOF_SCANS from '../../public/material/hof-scans.json';
import SCANS from '../../public/material/haus-scans.json';

/**
 * D284: Hausscans als 2 × 2-Atlas (`tools/hausscans.py`): Putz, Schalung, Dach, Sockel. Farbe ist Modulation
 * (Mittel 0,5 → ×2), der Ton bleibt die Palette. Normale OpenGL. Kantenlänge je Kachel in Metern aus der JSON.
 */
function ladeHausScans(pom: boolean) {
  if (typeof document === 'undefined') return null;
  const lade = (pfad: string) => {
    const t = new THREE.TextureLoader().load(pfad);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    return t;
  };
  return { farbe: lade('/material/haus-scans.webp'), normal: lade('/material/haus-scans-nor.webp'),
    // D365: Höhe für POM (`hauspom.ts`, `tools/hoehenkarten.py`), dasselbe Atlaslayout in halber Auflösung.
    hoehe: pom ? lade('/material/haus-scans-hoehe.webp') : null };
}
const SCAN_TEXTUREN = HAUS_ECHT ? ladeHausScans(HAUS_POM_AN || WELTLOOK_AN) : null;
const WERKSTOFFE = WELTLOOK_AN && BAUWELT_AN && typeof document !== 'undefined'
  ? new THREE.TextureLoader().load('/material/haus-werkstoff.webp') : null;
if (WERKSTOFFE) {
  WERKSTOFFE.colorSpace = THREE.NoColorSpace;
  WERKSTOFFE.anisotropy = 8;
}

let moorScans: ReturnType<typeof ladeHausScans> = null;
const SCAN_METER = new THREE.Vector4(...(SCANS as { rollen: { meter: number }[] }).rollen.map(r => r.meter) as [number, number, number, number]);

/**
 * Projektion in der Flächenebene: u waagerecht entlang der Fläche, v die Fallinie hinauf. So laufen Bretter an
 * jeder Wand senkrecht und Ziegelreihen an jedem Dach parallel zur Traufe, egal wie das Haus gedreht ist —
 * eine dreiachsige Projektion hätte die Ziegelreihen an der Hälfte der Dächer quer gelegt.
 */
/**
 * D289 Verfall (Bauwelt D287): Moos auf der Dachhaut, Feuchte und Algen am Sockel, Efeu von unten die Wände hinauf —
 * Stärke nach der Verfallsstufe je Haus (Attribut `zustand.x`: 0 bewohnt, 1 verlassen, 2 verfallen), Höhe über dem
 * Sockel aus `zustand.y`. Efeu nimmt Farbe und Deckung aus dem Laub-Büschelatlas (D282), in der Wandebene gelesen.
 */
const VERFALL_PARS = /* glsl */ `
uniform sampler2D uEfeu;
varying vec2 vZustand;
float verfallHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float verfallRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(verfallHash(i), verfallHash(i + vec2(1.0, 0.0)), f.x), mix(verfallHash(i + vec2(0.0, 1.0)), verfallHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// D387: Bandbegrenzung. verfallPixel ist die Pixelgrösse auf der Fläche in Metern (aus der unverschobenen
// Sichtlage, nicht aus der POM-Lage), dichte die Zellen je Meter. Unter vier Pixeln je Zelle geht das Rauschen
// in seinen Mittelwert über, statt hinter den Schwellen der Verfallsschichten als Pixelkorn stehen zu bleiben
// (Schwellen wie substratDetail, oberflaechen.ts).
float verfallPixel = 0.0;
float verfallFein(vec2 p, float dichte) {
  float breite = verfallPixel * dichte;
  if (breite >= 0.78) return 0.5; // Dort ist der Mittelwert erreicht: gleiches Bild, vier Streuwerte weniger.
  return mix(verfallRauschen(p), 0.5, smoothstep(0.26, 0.78, breite));
}
`;
const MOOR_HUETTEN_FARBE = /* glsl */ `
  float moorMoos = 0.0;
  if (scanR > .5 && scanR < 3.5) {
    float dach = step(1.5,scanR) * (1.0-step(2.5,scanR));
    vec2 lage = mix(vec2(dot(vHausPos,scanT),vHausPos.y),vHausPos.xz,dach);
    float fleck = verfallRauschen(lage * vec2(.63,.39));
    float faser = verfallRauschen(lage * vec2(3.2,1.3) + fleck * 1.8);
    float bodennaheFeuchte = 1.0 - smoothstep(.10,.84,vZustand.y - faser*.27);
    moorMoos = smoothstep(.37,.73,fleck*.63 + faser*.37)
      * mix(bodennaheFeuchte,.54 + .46*fleck,dach);
    float holzGrau = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    float abgewaschen = (1.0-dach) * smoothstep(.41,.89,.73*fleck+.27*faser);
    diffuseColor.rgb = mix(diffuseColor.rgb,holzGrau*vec3(1.10,1.08,1.02),.72*abgewaschen);
    diffuseColor.rgb *= 1.0 - .28*bodennaheFeuchte*(1.0-dach);
    vec3 polster = vec3(.103,.111,.048)*(.70+.71*faser);
    diffuseColor.rgb = mix(diffuseColor.rgb,polster,moorMoos*.83);
  }
`;

const VERFALL_FARBE = /* glsl */ `
  float vStufe = ${HOF_ORTSALTERUNG_AN ? 'floor(mod(vZustand.x,4.0))' : HOF_ZIEL_AN ? 'vZustand.x - 4.0 * zielHaus' : 'vZustand.x'}, vHoehe = vZustand.y;
  ${WELTVERFALL_AN ? /* glsl */ `
  bool weltAlt = vZustand.x > ${DORFHEUTE_AN ? '0.0' : '1.0'} && vZustand.x < 3.0 && abs(fract(vZustand.x) - .5) < .001;
  if (weltAlt) vStufe = floor(vStufe);
  float wandAusbruch = 0.0, weltNass = 0.0;
  float schwer = step(1.5,vStufe);
  vec2 mauerUv = scanP * (uScanMeter.x / uScanMeter.w);
  vec2 mauerDx = dFdx(mauerUv), mauerDy = dFdy(mauerUv);
  ` : ''}
  // Bauwelt D287: Das Erdgeschoss ist weiss gekalkt (Denkmalliste: verputztes Nagelfluh-/Feldsteinmauerwerk). Der Paletten-
  // putz las mit dem Scan als grauer Granit — aufhellen; verlassene Häuser vergrauen etwas.
  if (scanR < 0.5) diffuseColor.rgb *= mix(vec3(1.5, 1.48, 1.42), vec3(1.25, 1.24, 1.2), vStufe * 0.5);
  // D292: Holz altert. Ungestrichenes Lärchen-/Fichtenholz wird an der Sonne dunkelbraun, im Wetter silbergrau — nach
  // 40–60 Jahren ohne Pflege (D287) erst recht; das Palettenholz las mit dem Scan als frisches Orange. Bewohnt
  // dunkler und gedämpft, verlassen und verfallen zunehmend grau.
  if (scanR > 0.5 && scanR < 1.5) {
    float holzL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 vergraut = vec3(holzL) * vec3(1.02, 0.98, 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, vergraut, 0.38 + vStufe * 0.2) * (0.86 - vStufe * 0.04);
  }
  float efeuDeckung = 0.0;
  vec3 efeuFarbe = vec3(0.0);
  if (scanR < 3.5) {
    vec2 wp = vec2(dot(vHausPos, scanT), vHausPos.y);
    float n1 = verfallRauschen(wp * 0.35 + vHausPos.xz * 0.05), n2 = verfallRauschen(wp * 1.7 + 13.0);
    if (scanR > 1.5 && scanR < 2.5) {
      // Moos und Gras auf der Dachhaut: Flecken, an der Traufe und in Kehlen dichter; bewohnt nur ein Hauch.
      float moos = smoothstep(0.55 - vStufe * 0.22, 0.85 - vStufe * 0.2, n1 * 0.7 + n2 * 0.3);
      vec3 moosFarbe = mix(vec3(0.16, 0.19, 0.07), vec3(0.30, 0.31, 0.12), n2);
      ${WELTVERFALL_AN ? /* glsl */ `
      if (weltAlt) {
        // Auswaschung und feuchtes Moos auf waagerechten oder schattigen Flächen.
        float lage = .80 + .20 * scanN.y - .15 * scanN.z;
        weltNass = smoothstep(.45,.87,n1*.53 + n2*.32 + lage*.27) * (.44 + .40 * schwer);
        diffuseColor.rgb *= mix(vec3(1),vec3(.59,.57,.53),weltNass);
        ${WELTLOOK_AN && BAUWELT_AN ? `if (ziegelScan > .5) {
          // Auf freien, geneigten Pfannen läuft Wasser ab. Polster überdauern
          // an den Überlappungen und in zusammenhängenden schattigen Nestern.
          float feuchte = .66*n1 + .34*n2 - .075*scanN.z;
          float polster = smoothstep(.49,.70,feuchte + .065*schwer);
          float saum = smoothstep(.32,.54,feuchte) * ziegelTasche;
          moos = max(polster, .64*saum);
        } else` : ''} moos = max(moos * .76, weltNass);
        moosFarbe *= vec3(.70,.80,.69);
      }
      ` : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, moosFarbe, moos * (0.25 + vStufe * 0.35));
    } else {
      // Feuchte und Algen am Sockel, Schmutzläufer von oben — mit der Stufe stärker.
      float feucht = (1.0 - smoothstep(0.0, 0.6 + vStufe * 0.5, vHoehe)) * (0.25 + vStufe * 0.2);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.62, 0.5), feucht);
      // Efeu: von unten nach oben, verlassen bis ~3 m, verfallen bis unters Dach; bewohnte Häuser frei.
      float reicht = vStufe < 0.5 ? -1.0 : vStufe < 1.5 ? 3.2 : 7.5;
      float mass = smoothstep(reicht, reicht - 1.8, vHoehe + (n1 - 0.5) * 3.0) * smoothstep(0.35, 0.6, n1 + n2 * 0.25);
      ${WELTVERFALL_AN ? /* glsl */ `
      if (weltAlt) {
        // Wasser läuft längs von Mauer und Holz. Schattenseite und Bodenkontakt
        // lassen dieselben Spuren feucht bleiben und den Kalk darunter abspringen.
        float laeufer = verfallFein(wp * vec2(4.12,.24), 4.12);
        float schattenseite = .79 - .19 * scanN.z;
        float kapillar = 1.0 - smoothstep(.04,1.05+schwer*.98,vHoehe + (n2-.5)*.8);
        weltNass = max(kapillar * (.44 + .50*n2), laeufer * (.22 + .49*schwer) * (.38 + .62*n1)) * schattenseite;
        if (scanR < .5) {
          float scholle = n1 * .46 + n2 * .31 + laeufer * .14 + weltNass * .43;
          float abtrag = smoothstep(.54 - .095*schwer,.76 - .09*schwer,scholle);
          ${WELTLOOK_AN ? `// Der Kalk bricht in Schollen aus. Die Kante legt knapp zwei Zentimeter tieferes Mauerwerk frei.
          float korn = verfallFein(wp*10.4,10.4) - .5;
          float bruch = smoothstep(.56-.095*schwer,.66-.095*schwer,scholle+.14*korn);
          abtrag = mix(abtrag,bruch,1.0-smoothstep(.03,.085,verfallPixel));` : ''}
          vec3 stein = vec3(.139,.128,.107) * (.75 + .43*n2);
          if (abtrag > .035) stein *= scanLiesGrad(uScanFarbe,mauerUv,3.0,mauerDx,mauerDy).rgb * 2.0;
          wandAusbruch = abtrag * (.84 + .15*schwer);
          diffuseColor.rgb = mix(diffuseColor.rgb,stein,wandAusbruch);
        }
        diffuseColor.rgb *= mix(vec3(1.0),vec3(.57,.61,.49),weltNass);
        reicht = (1.4 + 5.4*schwer) * (.45 + .62*schattenseite);
        float wurzel = 1.0 - smoothstep(reicht*.22,reicht,vHoehe + (n2-.5)*.76);
        float trieb = smoothstep(.34 - .11*schwer,.69,n1*.68 + laeufer*.24 + n2*.25);
        mass = wurzel * trieb;
        ${DORFHEUTE_AN ? `// Der Putz bewohnter Häuser ist alt, die Wände werden freigeschnitten.
        if (vStufe < .5 || scanR < .5) mass = 0.;
` : ''}
      }
      ` : ''}
      ${WESTVERFALL_AN ? /* glsl */ `
      bool westRanken = vZustand.x >= 56.0 && scanR < 1.5;
      if (westRanken) {
        float wurzel = 1.0 - smoothstep(1.0 + 2.6*n1, 2.5 + 3.0*n1, vHoehe);
        mass = wurzel * smoothstep(.29,.70,n1*.89 + n2*.34);
      }
      ` : ''}
      ${WELTVERFALL_AN ? 'vec2 ep = wp / .9; vec2 ex = dFdx(ep) * .25, ey = dFdy(ep) * .25;' : ''}
      if (mass > 0.01${HOF_ZIEL_AN ? ' && zielHaus < .5' : ''}${HOF_ORTSALTERUNG_AN
        ? WESTVERFALL_AN ? ' && (vZustand.x < 8.0 || westRanken)' : ' && vZustand.x < 8.0' : ''}) {
        ${WELTVERFALL_AN ? '' : 'vec2 ep = wp / 0.9;'}
        vec2 ez = floor(ep);
        float ek = floor(verfallHash(ez) * 16.0);
        vec2 euv = (fract(ep) + vec2(mod(ek, 4.0), floor(ek / 4.0))) * 0.25;
        vec4 blatt = textureGrad(uEfeu, euv, ${WELTVERFALL_AN ? 'ex, ey' : 'dFdx(ep) * 0.25, dFdy(ep) * 0.25'});
        efeuDeckung = mass * smoothstep(0.2, 0.5, blatt.a + mass * 0.35);
        efeuFarbe = blatt.rgb * 0.9;
        diffuseColor.rgb = mix(diffuseColor.rgb, efeuFarbe, efeuDeckung);
      }
    }
  }
  ${WELTVERFALL_AN ? /* glsl */ `
  if (weltAlt && scanR > 3.5 && scanR < 5.5) {
    float grau = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb,grau * vec3(1.02,1.0,.90),.36 + .38 * schwer);
    diffuseColor.rgb *= .89 - .17 * schwer;
  }
  ` : ''}
`;

// Im Hangmaß gemessene Deckbreite und sichtbare Länge einer Tonpfanne. Die untere Kante
// jeder zweiten Reihe liegt um eine halbe Deckbreite versetzt. Mulde und Nase reagieren auf das Szenenlicht.
const DACH_DECKUNG = /* glsl */ `
  if (scanR > 1.5 && scanR < 2.5 && scanN.y > .18 && scanN.y < .985) {
    vec2 meter = vec2(dot(vHausPos,scanT),dot(vHausPos,scanB));
    vec2 deckung = meter / vec2(.236,.312);
    float reihe = floor(deckung.y);
    float quer = deckung.x + .5*mod(reihe,2.0);
    float u = fract(quer);
    float v = fract(deckung.y);
    float ton = verfallHash(vec2(floor(quer),reihe));
    float pixel = verfallPixel;
    ziegelScan = 1.0;
    ziegelSicht = (1.0-smoothstep(.048,.139,pixel))*(1.0-smoothstep(36.,70.,length(vViewPosition)));
    // Dachlatten halten die Reihen waagerecht. Die leicht gerundete Unterkante
    // schwingt nur innerhalb der Reihe, beidseits mit derselben Höhe an der Fuge.
    float rund = 4.0*u*(1.0-u);
    float nase = (.102-.073*rund) + .026*(ton-.5);
    float y = (v-nase)*.312;
    float breite = .005 + min(.028,pixel*.38);
    float spalt = 1.0-smoothstep(.003,.011+breite,abs(y+.008));
    float stirn = 1.0-smoothstep(.002,.012+breite,abs(y-.004));
    float laengs = min(u,1.0-u)*.236;
    float seite = (1.0-smoothstep(.002,.007+breite,laengs))*smoothstep(.0,.018,y);
    ziegelTasche = ziegelSicht * max(spalt,seite);
    ziegelLicht = 1.0 + ziegelSicht*(.21*(ton-.5)-.49*spalt-.24*seite);
    ziegelFlanke = ziegelSicht*vec2(.16*(2.0*u-1.0) + sign(u-.5)*seite*.26,
      .074 - .77*stirn);
  }
`;

// D1828: Der Pfannensatz läuft zum gleichen Raster ab der Traufe aus.
// Nur die im Generator markierten Deckfelder benutzen die lokalen Koordinaten.
// Der Scan enthält die Fugen bereits. Kein zweiter Halbversatz darüber.
function dachdeckung(fein:boolean) {
  if(!fein) return DACH_DECKUNG;
  const {spalten,reihen,profilM,naseM,versatzM}=dorfwerte.dachfein;
  const flanken=profilM.slice(1).map(([x],j)=>
    `steigung += ${(pfannensteigung(j+1)-pfannensteigung(j)).toFixed(6)} * clamp((falz-${profilM[j][0].toFixed(3)})/${(x-profilM[j][0]).toFixed(3)},0.,1.);`).join('\n    ');
  return /* glsl */ `
  if (scanR==2. && floor(vRaumUv.z + .5)<0.) {
    vec2 pfanne = vRaumUv.xy;
    float senke=sin(3.141593*(floor(pfanne.x)+.5)/32.);
    pfanne.y += (.047+${versatzM}*senke*senke)/.30;
    // Erste Fuge des Scans etwa 8 px von links und 24 px von unten.
    scanP = pfanne/vec2(${spalten}.,${reihen}.)+vec2(8.,24.)/512.;
    scanT = normalize(cross(vec3(0.,1.,0.),scanN));
    scanB = cross(scanN,scanT);
    float sicht = 1.-smoothstep(.048,.139,verfallPixel);
    float falz = fract(pfanne.x);
    float kante = abs(fract(pfanne.y+.5)-.5);
    float schatten = 1.-smoothstep(.0,.10+verfallPixel,kante);
    // Dieselben Tangenten wie am Netz. scanB weist bergauf.
    float steigung = ${pfannensteigung(0).toFixed(6)};
    ${flanken}
    ziegelScan = 1.;
    ziegelFlanke = sicht*vec2(-steigung/.1875,${naseM}/.362);
    ziegelTasche = sicht*schatten;
    ziegelLicht = 1.-.49*ziegelTasche;
  } else `+DACH_DECKUNG;
}

function dachmoos() {
  const farbe=(hex:string)=>'vec3('+new THREE.Color(hex).toArray().map(w=>w.toFixed(6)).join(',')+')';
  const [ton,rot,alt,dunkel,neu]=dorfwerte.dachfein.ton.map(farbe);
  const {auslaufM,streuung,altton}=dorfwerte.dachfein;
  return /* glsl */ `
      if (floor(vRaumUv.z + .5)<0.) {
        vec2 lage=vec2(mod(vRaumUv.x,32.),vRaumUv.y);
        float reihe=floor(lage.y+(.047+${dorfwerte.dachfein.versatzM}*pow(abs(sin(3.141593*(floor(lage.x)+.5)/32.)),2.))/.30);
        float k=mod(floor(lage.x)*(13.+2.*mod(reihe,5.))+7.*reihe,32.);
        vec3 brand=k<.5 ? ${ton} : k<1.5 ? ${dunkel} : k<6. ? ${alt} : k<14. ? ${rot} : ${ton};
        float einzeln=1.-smoothstep(${auslaufM[0].toFixed(1)},${auslaufM[1].toFixed(1)},length(vViewPosition));
        float adresse=floor(.5-vRaumUv.z);
        // Eine ganze Pfanne je Texel, vom Ortgang und der Traufe aus.
        ivec2 feldOrt=ivec2(floor(vRaumUv.x)+mod(adresse,256.),floor(adresse/256.)-1.+reihe);
        vec4 wetter=texelFetch(uDachkarte,feldOrt,0);
        float dachMoos=wetter.r, nass=wetter.g;
        brand=mix(${ton},brand,${streuung}*einzeln);
        brand+=(${farbe(altton)}-${ton})*wetter.a;
        if(wetter.b>.5) brand=mix(${ton},${neu},${streuung});
        brand*=1.-.17*nass;
        diffuseColor.rgb = brand*(.81+.19*fract(lage.y+.16))*(.92+.16*n2);
        // Feuchte Laufbahn unter dem Polster in der Falllinie.
        float lauf=(1.-smoothstep(.05,.46,abs(fract(vRaumUv.x)-.59)))*nass;
        diffuseColor.rgb *= 1.-.17*lauf*(1.-smoothstep(0.,4.,vRaumUv.y));
        vec2 ziegelOrt=vHausPos.xz;
        ${DACHFLECHTEN}
        moos=0.; // Feld bereits unabhängig von der Hausstufe aufgetragen
      }
`;
}

// Das Spiel bündelt Holzfaser und Schalbeton in einem Datenatlas. Nur ein
// Abruf liefert Helligkeit, beide Normalenkomponenten und lokale Rauheit.
// Stirnholz erhält eigene lokale Meterkoordinaten relativ zur Markröhre.
const WERKSTOFF_FARBE = /* glsl */ `
  bool bruchbeton = abs(vRolle-3.59)<.012;
  bool beton = bruchbeton || abs(vRolle-3.65)<.012;
  bool stirnholz = abs(vRolle-3.80)<.012;
  float stoffSicht = 1.0-smoothstep(29.,52.,length(vViewPosition));
  float stoffAnteil = (beton ? 1.0 : scanR==1.0 ? 1.0-efeuDeckung : 0.0)*stoffSicht;
  vec3 stoffRelief = vec3(0.);
  float stoffRauheit = .9;
  if (stoffAnteil > .003) {
    vec3 n = normalize(vHausNormal);
    vec3 t = abs(n.y)>.97 ? vec3(1.,0.,0.) : normalize(cross(vec3(0.,1.,0.),n));
    vec3 b = cross(n,t);
    vec2 meter = vec2(dot(vHausPos,t),dot(vHausPos,b));
    vec2 uv = meter/(beton ? 1.50 : 2.0);
    if (blockwand) uv = vec2(-uv.y,uv.x);
    if (bruchbeton) uv = vec2(uv.y,-uv.x)*2.65 + vec2(.37,.21);
    vec2 atlasSkala=vec2(.5,1.0)*.994;
    vec4 probe=textureGrad(uWerkstoff, (fract(uv)*.994+.003)*vec2(.5,1.)+vec2(beton ? .5 : 0.,0.),
      dFdx(uv)*atlasSkala,dFdy(uv)*atlasSkala);
    vec2 flanke = probe.gb*2.0-1.0;
    if (blockwand) flanke=vec2(flanke.y,-flanke.x);
    stoffRelief = mat3(viewMatrix)*(t*flanke.x+b*flanke.y)*stoffAnteil*(bruchbeton ? .68 : beton ? .98 : .82);
    stoffRauheit = clamp(.31+.69*probe.a,.48,.99);
    float reliefTon = clamp(.23+probe.r*1.54,.35,1.58);
    diffuseColor.rgb *= mix(1.0,reliefTon,stoffAnteil);
    if (beton) {
      // Feuchte findet sich unten und unter Läufern; ausgetrocknete Bereiche
      // werden heller und zeigen den freigelegten Zuschlag.
      float wolke = verfallRauschen(meter*.57);
      float spur = verfallFein(meter*vec2(3.9,.46)+wolke*.6,3.9);
      float spritzsaum = 1.0-smoothstep(.12,1.35,vHoehe-(wolke-.5)*.8);
      float feuchte = smoothstep(.40,.73,spur)*(.32+.68*spritzsaum);
      // Freier Kalk tritt unter den örtlichen Sickerbahnen aus. Trockene
      // Schalungsfelder bleichen hell aus, Wasser und Algensaum bleiben dunkel.
      float kalk = smoothstep(.52,.79,spur*.46+wolke*.54) * (.40+.60*probe.r);
      diffuseColor.rgb *= mix(vec3(1.),vec3(1.37,1.31,1.19),stoffAnteil);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.43,.50,.40),feuchte*stoffAnteil);
      diffuseColor.rgb += vec3(.14,.13,.105)*kalk*stoffAnteil;
      float korn = verfallFein(meter*13.4,13.4);
      float feuchtefeld = .43*wolke+.27*spur+.30*probe.r+.20*spritzsaum;
      float algen = smoothstep(.49,.69,feuchtefeld+.09*korn);
      float kalkrest = smoothstep(.50,.68,.60*wolke+.40*probe.r+.12*korn);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.048,.059,.034),.56*algen*stoffAnteil);
      diffuseColor.rgb += vec3(.25,.22,.17)*kalkrest*(1.-.6*algen)*stoffAnteil;
      stoffRauheit -= .16*feuchte;
      if (bruchbeton) {
        // Grober Zuschlag tritt erst im abgebrochenen Kern hervor. Der
        // Meterbezug ergibt einzelne Körner bis rund 32 mm.
        float kies = verfallFein(meter*32.,32.);
        float hell = smoothstep(.57,.74,kies), dunkel = 1.-smoothstep(.26,.46,kies);
        diffuseColor.rgb *= mix(1.,.83+.48*hell-.13*dunkel,stoffAnteil);
        diffuseColor.rgb += (vec3(.063,.050,.037)+vec3(.074,.062,.047)*hell)*stoffAnteil;
      }
    }
  }
  if (abs(vRolle-3.72)<.012 && stoffSicht>.003) {
    vec3 n=normalize(vHausNormal);
    vec2 p=vec2(dot(vHausPos.xz,vec2(n.z,-n.x)),vHausPos.y);
    float wasser=verfallFein(p*vec2(4.5,.51),4.5);
    float korn=verfallFein(p*vec2(13.2,4.1),13.2);
    float fuss=1.-smoothstep(.06,.68,vHoehe);
    float rost=smoothstep(.57,.76,.76*wasser+.24*korn+.18*fuss);
    vec3 zink=vec3(.179,.170,.138)*(.69+.72*wasser);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(zink,vec3(.112,.051,.023),rost),.85*stoffSicht);
  }
  ${HAUSFRONT_AN ? `if (stirnholz) {
    vec2 p = vRaumUv.xy;
    float r = length(p*vec2(1.03,.96));
    float phase = r*147.0 + .22*sin(p.x*45.+p.y*18.);
    float ring = (.5+.5*cos(6.28318*phase))*(1.0-smoothstep(.16,.62,fwidth(phase)));
    float quer = abs(p.y + .41*p.x + .002*sin(p.x*72.));
    float spalt = (1.0-smoothstep(.0008,.003+verfallPixel*.4,quer))*smoothstep(.004,.038,p.x);
    diffuseColor.rgb *= 1.08 - stoffSicht*(.24*ring+.60*spalt);
  }` : ''}
`;

const SCAN_PARS = /* glsl */ `
uniform sampler2D uScanFarbe;
uniform sampler2D uScanNormal;
uniform vec4 uScanMeter;
varying float vRolle;
varying vec3 vHausPos;
varying vec3 vHausNormal;
vec3 scanT, scanB, scanN;
vec2 scanUv(float r) {
  // D387: Normale aus dem Eckenattribut (je Dreieck konstant), nicht aus dFdx/dFdy der Weltlage. Die Weltlage hat
  // bei x um 1400 m nur 0,12 mm Auflösung; ihre Ableitung über ein Pixel kippte die Normale je Pixelblock, und weil
  // unten die absolute Lage mit der Tangente verrechnet wird, sprang die Wandkoordinate um Dezimeter bis Meter
  // (tests/wandlage.test.ts) — Scan, Flecken und Efeu lasen in jedem Block eine andere Stelle: Pixelkorn.
  scanN = normalize(vHausNormal);
  vec3 hoch = vec3(0.0, 1.0, 0.0);
  scanT = abs(scanN.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(hoch, scanN));
  scanB = cross(scanN, scanT);
  float m = r < 0.5 ? uScanMeter.x : r < 1.5 ? uScanMeter.y : r < 2.5 ? uScanMeter.z : uScanMeter.w;
  return vec2(dot(vHausPos, scanT), dot(vHausPos, scanB)) / m;
}
vec4 scanLiesGrad(sampler2D t, vec2 p, float r, vec2 gradX, vec2 gradY) {
  vec2 off = vec2(mod(r, 2.0), 1.0 - floor(r / 2.0)) * 0.5;
  return textureGrad(t, off + (fract(p) * 0.996 + 0.002) * 0.5, gradX * 0.5, gradY * 0.5);
}
vec4 scanLies(sampler2D t, vec2 p, float r) {
  // Kachel im 2 × 2-Atlas (Zeile 0 oben im Bild = oben in UV); textureGrad gegen Mip-Sprünge an der Wiederholung.
  vec2 off = vec2(mod(r, 2.0), 1.0 - floor(r / 2.0)) * 0.5;
  vec2 uv = off + (fract(p) * 0.996 + 0.002) * 0.5;
  return textureGrad(t, uv, dFdx(p) * 0.5, dFdy(p) * 0.5);
}
`;

/** Hof-Baukasten in seiner ursprünglichen X-Firstrichtung. Der Dachumriss kommt
 * aus der geladenen Deckung, inklusive Trauf- und Giebelüberständen. */
export function bereiteHofholzVor(szene: THREE.Object3D) {
  const dach = new THREE.Box3();
  const hoelzer: THREE.Mesh[] = [];
  szene.updateMatrixWorld(true);
  szene.traverse(teil => {
    if (!(teil instanceof THREE.Mesh)) return;
    if (['ziegel', 'schindel', 'blech'].includes(teil.name)) dach.expandByObject(teil);
    if (teil.name === 'holz_block' || teil.name === 'holz_brett') hoelzer.push(teil);
  });
  const halbeBreite = (dach.max.z - dach.min.z) / 2;
  if (!(halbeBreite > 0)) return;
  const mitte = dach.min.z + halbeBreite;
  const neigung = (dach.max.y - dach.min.y) / halbeBreite;
  const punkt = new THREE.Vector3();
  for (const holz of hoelzer) {
    const ecken = holz.geometry.getAttribute('position');
    const anteile = new Uint8Array(ecken.count);
    for (let i = 0; i < ecken.count; i++) {
      punkt.fromBufferAttribute(ecken, i).applyMatrix4(holz.matrixWorld);
      const quer = Math.abs(punkt.z - mitte);
      const ueberstand = Math.min(punkt.x - dach.min.x, dach.max.x - punkt.x, halbeBreite - quer);
      // hausframe.py: Schlagregen rund 27° gegen das Lot; Abstand zur Dachkante in Metern.
      const regen = .5 * (dach.max.y - quer * neigung - punkt.y) - ueberstand;
      anteile[i] = Math.round(255 * THREE.MathUtils.smoothstep(regen, .7, 2));
    }
    holz.geometry.setAttribute('hofRegen', new THREE.Uint8BufferAttribute(anteile, 1, true));
  }
}

/** Dieselben metrischen Scans für den Blender-Baukasten. Die gebackene
 * Farbkarte enthält Holzton, Anstrich und Verschleiß des individuellen Hofs. */
export function verfeinereHofbaumaterial(material: THREE.MeshStandardMaterial, bodenY: number) {
  const atlas = SCAN_TEXTUREN;
  const rollen: Record<string, number> = { putz_gltf: 0, holz_block_gltf: 1, holz_brett_gltf: 1, ziegel_gltf: 2, stein_gltf: 3 };
  const rolle = rollen[material.name];
  if (!atlas || rolle === undefined) return;
  const holz = rolle === 1;
  const querholz = material.name === 'holz_block_gltf';
  material.customProgramCacheKey = () => `hofbau-scan-${rolle}-${querholz}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uScanFarbe: { value: atlas.farbe }, uScanNormal: { value: atlas.normal },
      uScanMeter: { value: SCAN_METER }, uHofBodenY: { value: bodenY } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vHausPos, vHausNormal;
        ${holz ? 'attribute float hofRegen; varying float vHofRegen;' : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        ${holz ? 'vHofRegen = hofRegen;' : ''}
        vHausPos = (modelMatrix * vec4(transformed,1.0)).xyz;
        vHausNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHofBodenY;\n' + SCAN_PARS.replace('varying float vRolle;', holz ? 'varying float vHofRegen;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = scanUv(${rolle}.0);
        ${querholz ? 'p = vec2(p.y,-p.x); vec3 t = scanT; scanT = scanB; scanB = -t;' : ''}
        vec3 probe = scanLies(uScanFarbe,p,${rolle}.0).rgb;
        ${rolle === 2 ? `// Die verwitterte Deckung behält die Helligkeitsunterschiede der gebackenen Ziegel.
        float grund = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
        float patina = smoothstep(.32,.78, .50 + .22*sin(vHausPos.x*.71 + vHausPos.z*.44
          + 1.8*sin(vHausPos.z*.63)) + .16*sin(vHausPos.z*1.47 - vHausPos.x*.31) + .65*(probe.g-.5));
        vec3 mineral = probe * (.26 + .48 * grund);
        vec3 bewuchs = vec3(.23,.25,.14) * (.52 + probe.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(mineral, bewuchs, patina*.64), .81);` :
        holz ? `// Der Scan moduliert um 0,5. Frei bewittertes Holz verliert den braunen Oberflächenton.
        float faser = dot(2.0 * probe, vec3(.2126,.7152,.0722));
        float grund = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
        vec3 silber = vec3(.20,.181,.148) * faser * clamp(grund / .065, .52, 1.65);
        diffuseColor.rgb = mix(diffuseColor.rgb * (.65 + .35 * faser), silber, .40 + .60 * vHofRegen);` :
        `// Spritzwasser und aufsteigende Feuchte verlieren nach oben an Einfluss.
        float hoehe = vHausPos.y - uHofBodenY;
        float saum = .43 + .18*sin(vHausPos.x*.83 + vHausPos.z*1.13) + .32*(probe.g-.5);
        float feuchte = 1.0 - smoothstep(.02, saum + .39, hoehe);
        diffuseColor.rgb *= mix(vec3(1.0), 2.0 * probe,.42)
          * mix(vec3(.82,.72,.59), vec3(.29,.31,.20), feuchte);`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 relief = scanLies(uScanNormal,p,${rolle}.0).xyz * 2.0 - 1.0;
        normal = normalize(normal + mat3(viewMatrix) * (scanT * relief.x + scanB * relief.y) * .60 * faceDirection);`);
  };
}

// Nach dem Hofscan, damit dessen Originalalbedo die Alterung nicht mehr übermalt.
const HOF_VERFALL_FARBE = /* glsl */ `
  float hofSchaden = step(0.5, vStufe) * hofHausAnteil;
  if (hofSchaden > 0.0) {
    float schwer = step(1.5, vStufe);
    if (scanR < 3.5) {
      vec3 nn = normalize(vHausNormal);
      vec3 entlang = abs(nn.y) > 0.97 ? vec3(1,0,0) : normalize(cross(nn,vec3(0,1,0)));
      vec2 pVerfall = vec2(dot(vHausPos,entlang),vHausPos.y);
      float flecken = verfallRauschen(pVerfall * vec2(.78,.91));
      float rand = verfallFein(pVerfall * 5.2, 5.2);
      float laeufer = verfallRauschen(pVerfall * vec2(2.3,.22));
      vec3 alt = diffuseColor.rgb;
      if (scanR < 0.5) {
        // Ausbrüche folgen größeren Feuchtstellen, kleine Kanten fransen aus.
        float blank = smoothstep(.56 - schwer*.13,.73 - schwer*.13,flecken + rand*.21);
        vec3 stein = vec3(.105,.092,.072) * (.55 + rand*.95);
        alt = mix(alt * mix(.69,.97,laeufer), stein, blank * .84);
      } else if (scanR < 1.5) {
        float hell = dot(alt,vec3(.2126,.7152,.0722));
        alt = mix(alt,vec3(hell) * vec3(.91,.95,.89),.72) * (.54 + .35*laeufer);
      } else if (scanR < 2.5) {
        float moos = smoothstep(.44-schwer*.07,.79-schwer*.08,flecken + rand*.14);
        alt = mix(alt*.76,vec3(.09,.115,.045) * (.65+rand*.72),moos*.76);
      }
      if (scanR < 1.5 || (scanR > 2.5 && abs(nn.y)<.7)) {
        float unten = 1.0 - smoothstep(.12,1.2 + schwer*.8,vHoehe);
        alt *= mix(vec3(1.0),vec3(.4,.48,.33),unten * (.35 + .52*flecken));
        alt = mix(alt,efeuFarbe,efeuDeckung * mix(.34,.84,schwer));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb,alt,hofSchaden);
    } else if (scanR > 4.5) {
      // Blinde Scheiben bzw. dunkle Öffnung, ohne sichtbaren Vorhang.
      float staub = verfallRauschen(vRaumUv.xy * vec2(7,5) + vRaumUv.z * 41.0);
      vec3 glas = mix(vec3(.013,.015,.012),vec3(.064,.066,.056),staub*.65);
      diffuseColor.rgb = mix(diffuseColor.rgb,glas,hofSchaden);
    }
  }
`;

const HOF_ZIEL_FARBE = /* glsl */ `
  ${HOF_VERFALLVERLAUF_AN ? /* glsl */ `
  float freigelegt = 0.0;
  float verfallFeuchte = 0.0;
  vec2 bruchsteinUv = vec2(0.0);
  if (zielHaus > .5 && vRolle < 6.5 && scanR < 4.5) {
    // Koordinaten der gebrochenen Traufwand. Dieselbe Spur läuft über Putz, Holz und Einfassung.
    vec2 ecke = vHausPos.xz - vec2(1425.846,408.901);
    vec2 wand = vec2(dot(ecke,vec2(.468,.884)),dot(ecke,vec2(.884,-.468)));
    vec2 p = vec2(wand.x + wand.y * .67,vHausPos.y);
    float fleck = verfallRauschen(p * vec2(1.33,1.58));
    float schlieren = verfallFein(p * vec2(5.4,.63), 5.4);
    float bruch = (1.0 - smoothstep(1.55,3.68,abs(wand.x - 3.18)))
      * (1.0 - smoothstep(.52,1.92,abs(wand.y)));
    float spuelfront = 1.3 + .84 * fleck + .55 * schlieren;
    float regen = bruch * smoothstep(spuelfront - .33,spuelfront + .52,vHoehe);
    float kapillar = 1.0 - smoothstep(.15,.84 + .91 * schlieren,vHoehe);
    float rankenspur = (1.0 - smoothstep(.28,1.48 + .55 * fleck,length(ecke))) * (.37 + .63 * fleck);
    verfallFeuchte = max(regen * (.35 + .65 * schlieren),max(kapillar * (.40 + .60 * fleck),rankenspur));
    freigelegt = smoothstep(.69,1.03, .58 * fleck + .32 * schlieren + .52 * verfallFeuchte);
    vec3 lokal = vHausPos - vec3(uHofMitte.x,0.0,uHofMitte.y);
    bruchsteinUv = vec2(dot(lokal,hofT),dot(lokal,hofB)) * zielMassstab(3.0) / uHofMeter.w;
  }
  ` : ''}
  if (zielHaus > .5 && scanR < 3.5 && hofHausAnteil > 0.0) {
    // Die horizontale Trittplatte behält ihre eigene Oberfläche.
    if (scanR < 2.5 || hofN.y < .7) {
      vec3 farbe = hofLies(uHofZielFarbe, hofScanP * zielMassstab(scanR), scanR).rgb;
      vec2 ort = vec2(dot(vHausPos,hofT),vHausPos.y);
      float wasser = verfallRauschen(ort * vec2(3.2,.22));
      float nass = (1.0 - smoothstep(.15,1.42,vHoehe)) * (.32 + .68 * wasser);
      float grau = dot(farbe, vec3(.2126,.7152,.0722));
      if (scanR < .5) {
        // Ausbrüche konzentrieren sich am feuchten Mauerfuß und unter den Tropfkanten.
        float scholle = verfallRauschen(ort * vec2(1.1,1.54)) + .32 * verfallFein(ort * 5.5, 5.5);
        float alt = smoothstep(.53,.95,scholle + .53 * nass);
        vec3 kalk = mix(farbe, vec3(grau), .69) * vec3(.91,.89,.84);
        farbe = mix(kalk, kalk * vec3(.43,.47,.43), alt);
      } else if (scanR < 1.5) {
        farbe = mix(farbe, vec3(grau), .80) * vec3(.65,.63,.59) * (.72 + .31 * wasser);
      } else if (scanR < 2.5) {
        farbe = mix(farbe, vec3(grau), .68) * vec3(.84,.83,.80);
      } else farbe *= (1.0 - nass * .35);
      ${HOF_DACHBRUCH_AN ? /* glsl */ `
      if (scanR < .5 || scanR > 2.5) {
        // Feuchte und Moos steigen in ungleichen Flecken aus den Sockelfugen.
        float feuchte = 1.0 - smoothstep(.22,1.34,vHoehe + (wasser - .44) * .85);
        float fleck = verfallFein(ort * vec2(5.0,6.1), 6.1) * .62 + wasser * .66;
        float moos = smoothstep(.46,.83,fleck) * feuchte;
        if (scanR > 2.5) farbe = mix(farbe,vec3(grau) * vec3(.88,.89,.84),.70);
        farbe = mix(farbe, farbe * vec3(.54,.69,.37), moos * .86);
      } else if (scanR > 1.5 && hofN.y > .50) {
        float fugen = verfallFein(ort * vec2(3.7,13.2), 13.2);
        float moos = smoothstep(.54,.82,wasser * .69 + fugen * .53);
        farbe = mix(farbe, mix(farbe,vec3(.085,.09,.044),.78), moos * .63);
      }
      ` : ''}
      ${HOF_ZIELTREUE_AN ? /* glsl */ `
      // Unregelmäßige Feuchte folgt Fugen, Verfärbung und Holzfasern derselben Flächen.
      float ruecksprung = verfallRauschen(ort * vec2(1.7,3.5));
      if (scanR < .5) {
        float laeufer = verfallFein(ort * vec2(14.0,0.42), 14.0);
        float feuchteRand = 1.0 - smoothstep(.19,1.13,vHoehe + (ruecksprung - .5) * .71);
        float schollen = smoothstep(.51,.76,ruecksprung + .31 * laeufer);
        farbe = mix(farbe * .80, vec3(.145,.124,.094), .26);
        vec3 bodenmoos = farbe * vec3(.60,.72,.51);
        farbe = mix(farbe,bodenmoos,feuchteRand * schollen * .86);
        farbe *= 1.0 - .17 * schollen;
      } else if (scanR < 1.5 && abs(hofN.y) < .48) {
        float leiste = verfallFein(vec2(ort.x * 10.6, ort.y * .39), 10.6);
        farbe *= .67 + .55 * leiste + .12 * ruecksprung;
      } else if (scanR > 1.5 && scanR < 2.5 && hofN.y > .35) {
        float moos = smoothstep(.48,.78,ruecksprung);
        float grau = dot(farbe,vec3(.2126,.7152,.0722));
        farbe = mix(farbe * .62, vec3(grau) * mix(vec3(.72,.71,.65),vec3(.75,.80,.51),moos), .64);
      } else if (scanR > 2.5) {
        farbe *= .65 + .48 * ruecksprung;
      }
      ` : ''}
      ${HOF_VERFALLVERLAUF_AN ? /* glsl */ `
      if (scanR < .5) {
        // Abgeplatzter Kalk legt dasselbe Bruchsteinmaterial wie am Sockel frei.
        vec3 stein = hofLies(uHofZielFarbe,bruchsteinUv,3.0).rgb;
        float steinHell = dot(stein,vec3(.2126,.7152,.0722));
        vec3 schale = mix(stein,vec3(steinHell) * vec3(.90,.96,.79),.48) * .82;
        float rissRand = smoothstep(.10,.52,freigelegt) * (1.0 - smoothstep(.51,.84,freigelegt));
        farbe = mix(farbe * (1.0 - .20 * rissRand),schale,freigelegt * .90);
      }
      vec3 feuchtFarbe = farbe * vec3(.62,.69,.51);
      farbe = mix(farbe,feuchtFarbe,verfallFeuchte * .57);
      ` : ''}
      diffuseColor.rgb = farbe;
    }
  }
  if ((zielHaus > .5${WESTDETAIL_AN ? ' || vZustand.x >= 24.0' : ''}) && vRolle > 5.5 && vRolle < 6.5) {
    // Maserung und ausgewaschene Farbe auf Rahmen und Fensterläden.
    vec3 n = abs(normalize(vHausNormal));
    float u = mix(vHausPos.x, vHausPos.z, step(n.z, n.x));
    float korn = verfallFein(vec2(u * 42.0, vHausPos.y * 1.45), 42.0);
    float regen = verfallFein(vec2(u * 12.2, vHausPos.y * .45), 12.2);
    float grau = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grau) * vec3(1.04,.98,.88), .52);
    diffuseColor.rgb *= (.89 + .16 * korn) * (.70 + .40 * regen);
    ${HOF_ZIELTREUE_AN ? /* glsl */ `
    // Verbleibende Farbe bricht in Inseln auf und gibt dunkleres Holz frei.
    float faser = verfallFein(vec2(u * 158.0, vHausPos.y * 3.2), 158.0);
    float abplatzer = smoothstep(.51,.75,regen * .62 + korn * .28 + faser * .37)
      ${WESTDETAIL_AN ? '* (vZustand.x >= 24.0 ? (.28 + .36*vStufe) : 1.0)' : ''};
    vec3 altHolz = vec3(.119,.099,.074) * (.53 + .63 * faser);
    vec3 farbanstrich = diffuseColor.rgb * (.73 + .28 * faser);
    diffuseColor.rgb = mix(farbanstrich, altHolz, abplatzer * .79);
    ` : ''}
  }
  if (vRolle > 6.5) {
    ${HOF_ZIELTREUE_AN ? /* glsl */ `
    // Die Blattkontur ist Geometrie. Die Farbkarte liefert Pigment und feine Adern.
    vec2 blattUv = clamp(vRaumUv.xy * vec2(.81,.76) + vec2(.5,.394), .028, .972);
    vec3 blattFarbe = texture2D(uHofEfeuFarbe, blattUv).rgb;
    float samenhell = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    float reife = smoothstep(.027,.13,samenhell);
    vec3 altersTon = mix(vec3(.70,.87,.83),vec3(.99,1.02,.80),reife);
    diffuseColor.rgb = mix(diffuseColor.rgb, blattFarbe * altersTon * (.38 + 6.1 * samenhell),.79);
    ${WESTVERFALL_AN ? 'if (vZustand.x >= 56.0) diffuseColor.rgb *= vec3(1.27,1.38,1.18);' : ''}
    ${HOF_ORTSALTERUNG_AN ? /* glsl */ `
    float blattHell = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    vec3 matt = vec3(blattHell) * mix(vec3(.76,.94,.76),vec3(1.06,1.04,.76),reife);
    diffuseColor.rgb = mix(diffuseColor.rgb,matt,.42);
    ` : ''}
    ` : /* glsl */ `
    // Blattadern laufen in der Ebene vom Stiel in die drei Blattspitzen.
    vec2 p = vRaumUv.xy;
    float y = p.y + .43;
    float seitennerv = abs(abs(p.x) - y * .89) * .75;
    float nerv = min(abs(p.x), max(seitennerv, y - .63));
    float breite = max(.006, fwidth(nerv));
    float ader = (1.0 - smoothstep(.005,.015 + breite,nerv)) * (.8 - .40 * y);
    float korn = verfallRauschen(p * 19.0);
    float saft = smoothstep(0.12,.52,length(p * vec2(1.03,.71)));
    diffuseColor.rgb *= (.87 + .22 * korn - .27 * saft);
    diffuseColor.rgb += ${HOF_DACHBRUCH_AN ? 'vec3(.035,.037,.021)' : 'vec3(.048,.046,.023)'} * ader;
    `}
  }
  ${HOF_VERFALLVERLAUF_AN ? /* glsl */ `
  if (zielHaus > .5 && vRolle > 3.5 && vRolle < 6.5 && (scanR < 4.5 || vRolle > 5.5)) {
    diffuseColor.rgb *= mix(vec3(1.0),vec3(.66,.70,.59),verfallFeuchte * .60);
  }
  ` : ''}
`;

const ORTSALTERUNG_FARBE = /* glsl */ `
  if (vZustand.x >= 8.0 && zielHaus < .5 && scanR < 4.5) {
    float werte = floor(fract(vZustand.x) * 4096.0 + .5);
    float feuchte = floor(werte / 64.0) / 63.0;
    float abnutzung = mod(werte,64.0) / 63.0;
    vec3 wandNormal = normalize(vHausNormal);
    float wandAnteil = 1.0 - smoothstep(.46,.73,abs(wandNormal.y));
    float kuehl = .72 - .24 * wandNormal.z;
    vec2 ort = vHausPos.xz - uHofMitte;
    vec2 wand = vec2(dot(ort,vec2(-wandNormal.z,wandNormal.x)), vHausPos.y);
    float laeufer = verfallRauschen(wand * vec2(1.65,.21));
    float fleck = verfallRauschen(wand * vec2(1.93,1.37) + ort * .12);
    float bodennaesse = 1.0 - smoothstep(.18,.35 + 1.92*feuchte*kuehl,vHoehe + (fleck-.45)*.83);
    float bewittert = abnutzung * (.38 + .62 * fleck);
    float nass = feuchte * kuehl * max(wandAnteil * bodennaesse,laeufer * (.38 + .36 * abnutzung));
    vec3 farbe = diffuseColor.rgb;
    if (scanR < .5 && wandAnteil > .5) {
      // Unter dem ausgewaschenen Putz kommt körniges, dunkleres Mauerwerk zum Vorschein.
      float ausbruch = smoothstep(.67,.97,fleck*.56 + laeufer*.24 + bewittert*.47 + nass*.55);
      float korn = verfallFein(wand * 5.4, 5.4);
      vec3 stein = vec3(.123,.109,.089) * (.62 + .48*korn + .41*fleck);
      ${WESTVERFALL_AN ? /* glsl */ `
      // Sockel und Ablaufspuren bestimmen, wo die Schicht großflächig abgeplatzt ist.
      if (vZustand.x >= 24.0) {
        float pflege = clamp(vStufe * .54,0.0,1.0);
        float riss = smoothstep(.48,.79,fleck*.42 + laeufer*.32 + nass*.63 + korn*.08);
        ausbruch = max(ausbruch, riss * pflege);
        farbe *= 1.0 - pflege * (.11 + .36 * nass);
      }
      ` : ''}
      farbe = mix(farbe * (1.0 - .26*bewittert),stein,ausbruch*.73);
    } else if (scanR > 1.5 && scanR < 2.5 && wandNormal.y > .32) {
      float schollen = smoothstep(.52,.84,laeufer*.54 + fleck*.30 + feuchte*.39);
      farbe = mix(farbe,farbe * vec3(.66,.72,.49),schollen * abnutzung);
    }
    // Die waagerechte Trittfläche bleibt lesbar, auch bei nassen Fugen darunter.
    if (scanR < 2.5 || wandAnteil > .25) {
      float hell = dot(farbe,vec3(.2126,.7152,.0722));
      farbe = mix(farbe,vec3(hell) * vec3(1.07,1.0,.88),bewittert*.53);
      diffuseColor.rgb = farbe * mix(vec3(1.0),vec3(.57,.64,.46),nass*.84);
    }
  }
`;

const HOF_ZIEL_NORMAL = HOF_HAUS_NORMAL.replace('hofLies(uHofNormal, hofScanP, scanR)', /* glsl */ `
    ((zielHaus > .5 && (scanR < 2.5 || hofN.y < .7))
      ? hofLies(uHofZielNormal, hofScanP * zielMassstab(scanR), scanR)
      : hofLies(uHofNormal, hofScanP, scanR))`);
const HOF_VERLAUF_NORMAL = HOF_ZIEL_NORMAL.replace('    hn.xy *=', /* glsl */ `
    if (scanR < .5 && zielHaus > .5) {
      vec3 steinNormal = hofLies(uHofZielNormal,bruchsteinUv,3.0).xyz * 2.0 - 1.0;
      hn = normalize(mix(hn,steinNormal,freigelegt * .90));
    }
    hn.xy *=`);

// Derselbe Detailatlas wie am Hof. Die Flächenbasis folgt jedem Brett und Sparren.
const WESTDETAIL_FARBE = /* glsl */ `
  vec3 detailN = normalize(vHausNormal);
  bool westMaterial = vZustand.x >= 24.0 && scanR < 3.5 && vRolle < 5.5
    && (scanR < 2.5 || detailN.y < .75);
  vec2 detailUv = vec2(0.0), detailStein = vec2(0.0);
  vec3 detailT = vec3(1.0,0.0,0.0), detailB = vec3(0.0,1.0,0.0);
  float detailAusbruch = 0.0, detailNass = 0.0;
  // D387: Die Flächenart (0 Wand, 1 Regenlauf, 2 Wand am Anschluss, 3 beides) ist je Dreieck konstant, kommt aber
  // interpoliert an: aus 2.0 wird in einzelnen Pixeln 1.9999999. Ohne Runden kippten dort beide Abfragen — die Wand
  // galt pixelweise als Regenlauf, wurde nass und platzte ab: dunkle Einzelpixel über die ganze Putzfläche.
  float raumArt = floor(vRaumUv.z + .5);
  if (westMaterial) {
    detailT = abs(detailN.y) > .97 ? vec3(1,0,0) : normalize(cross(vec3(0,1,0),detailN));
    detailB = cross(detailN,detailT);
    vec3 lokal = vHausPos - vec3(uHofMitte.x,0,uHofMitte.y);
    vec2 p = vec2(dot(lokal,detailT),dot(lokal,detailB));
    float meter = scanR < .5 ? uHofMeter.x : scanR < 1.5 ? uHofMeter.y : scanR < 2.5 ? uHofMeter.z : uHofMeter.w;
    detailUv = p * zielMassstab(scanR) / meter;
    detailStein = p * zielMassstab(3.0) / uHofMeter.w;
    float feuchte = floor(floor(fract(vZustand.x)*4096.0+.5)/64.0)/63.0;
    float schaden = vStufe*.5;
    float wolke = verfallRauschen(p*vec2(1.2,1.85));
    float lauf = verfallFein(p*vec2(7.6,.43), 7.6);
    float rand = verfallFein(p*8.7, 8.7);
    float sockel = 1.0 - smoothstep(.07, .8 + feuchte*(.76+lauf*.7), vHoehe+rand*.39);
    detailNass = feuchte * (.64 + .32*max(0.0,-detailN.z))
      * max(sockel*.92, schaden*lauf*wolke*.76);
    ${WESTFASSADE_AN ? /* glsl */ `
    if (scanR < .5 && (raumArt == 1.0${WESTANSCHLUSS_AN ? ' || raumArt == 3.0' : ''})) {
      // Aus dem Bruchrand läuft Wasser über die erhaltene Mauer.
      float spur = 1.0 - smoothstep(.05, .43, abs(vRaumUv.x + .21*(lauf-.5)));
      float ablauf = 1.0 - smoothstep(.14, 2.45, max(0.0, -vRaumUv.y + wolke*.39));
      detailNass = max(detailNass, spur*ablauf*(.37 + .48*rand));
    }
    ` : ''}
    ${WESTANSCHLUSS_AN ? /* glsl */ `
    float spritzwasser = 0.0;
    if (raumArt == 2.0 || raumArt == 3.0) {
      float randhoehe = .17 + schaden*.30 + wolke*.24 + lauf*.29;
      float flecken = smoothstep(.30,.70,wolke*.50 + lauf*.29 + rand*.21);
      spritzwasser = (1.0 - smoothstep(.04,randhoehe,vHoehe)) * flecken;
      detailNass = max(detailNass, spritzwasser * (.23 + schaden*.52 + feuchte*.19));
    }
    ` : ''}
    vec3 farbe = hofLies(uHofZielFarbe,detailUv,scanR).rgb;
    float grau = dot(farbe,vec3(.2126,.7152,.0722));
    if (scanR < .5) {
      detailAusbruch = smoothstep(.56 + .28*(1.0-schaden), .88 + .20*(1.0-schaden),
        wolke*.56 + lauf*.27 + rand*.17 + detailNass*.59);
      ${WESTANSCHLUSS_AN ? 'detailAusbruch = max(detailAusbruch, spritzwasser * (.23 + schaden*.71));' : ''}
      vec3 stein = hofLies(uHofZielFarbe,detailStein,3.0).rgb;
      vec3 kalk = mix(farbe,vec3(grau)*vec3(1.01,.99,.93),.66);
      if (vStufe < .5) {
        // An der gepflegten Fassade trägt die ausgebesserte Kalkschicht nur am Sockel Altspuren.
        vec3 neu = hofLies(uHofFarbe,detailUv,0.0).rgb;
        kalk = mix(kalk,neu*vec3(.94,.93,.86),.73-sockel*.37);
      }
      farbe = mix(kalk*.95, stein*vec3(.89,.88,.80), detailAusbruch*.97);
    } else if (scanR < 1.5) {
      farbe = mix(farbe,vec3(grau)*vec3(.95,.90,.80),.44 + .38*schaden) * (.89 - .20*schaden + .21*lauf);
    } else if (scanR < 2.5) {
      float moos = smoothstep(.46,.84,wolke*.56 + lauf*.28 + .31*feuchte);
      farbe = mix(farbe*.81,farbe*vec3(.65,.74,.42),moos*feuchte);
    }${WESTANSCHLUSS_AN ? ' else if (raumArt == 2.0 || raumArt == 3.0) { farbe *= mix(vec3(1.0), vec3(.76,.77,.63), spritzwasser); }' : ''}
    farbe *= mix(vec3(1.0),vec3(.56,.63,.45),detailNass);
    if (scanR < 1.5) farbe = mix(farbe,efeuFarbe,efeuDeckung*.78);
    diffuseColor.rgb = mix(diffuseColor.rgb,farbe,.93);
  }
`;

const WESTDETAIL_NORMAL = /* glsl */ `
  if (westMaterial) {
    vec3 n = hofLies(uHofZielNormal,detailUv,scanR).xyz*2.0-1.0;
    if (scanR < .5 && detailAusbruch > .015) {
      vec3 stein = hofLies(uHofZielNormal,detailStein,3.0).xyz*2.0-1.0;
      n = mix(n,stein,detailAusbruch);
    }
    n.xy *= mix(.91,1.22,detailAusbruch)*(1.0-.75*efeuDeckung);
    vec3 welt = normalize(detailT*n.x+detailB*n.y+detailN*n.z);
    normal = normalize((viewMatrix*vec4(welt,0.0)).xyz);
  }
`;

const MILBINGER_HAUS_PARS = /* glsl */ `
uniform vec4 uWiesenbereich;
float milbingerHausGewicht(vec2 ort) {
  // Gebäudegrundrisse reichen über die Wiesenmaske am Straßenrand hinaus.
  vec2 aussen = max(uWiesenbereich.xy - ort, ort - uWiesenbereich.zw);
  return 1.0 - smoothstep(5.0, 16.0, max(aussen.x, aussen.y));
}
`;

const milbingerFarbe = (substrat: boolean) => /* glsl */ `
  float milbingerAnteil = milbingerHausGewicht(vHausPos.xz)
    * (1.0 - smoothstep(55.0, 88.0, length(vViewPosition))) * (1.0 - zielHaus);
  if (vZustand.x >= 24.0 || vRolle >= 5.5) milbingerAnteil = 0.0;
  vec3 altN = normalize(vHausNormal);
  vec3 altT = abs(altN.y) > .97 ? vec3(1,0,0) : normalize(cross(vec3(0,1,0), altN));
  vec3 altB = cross(altN, altT);
  vec3 altLokal = vHausPos - vec3(uWiesenbereich.x, 0.0, uWiesenbereich.y);
  vec2 altOrt = vec2(dot(altLokal, altT), dot(altLokal, altB));
  vec2 altDx = dFdx(altOrt), altDy = dFdy(altOrt);
  float altMeter = scanR < .5 ? uHofMeter.x : scanR < 1.5 ? uHofMeter.y : scanR < 2.5 ? uHofMeter.z : uHofMeter.w;
  vec3 altArm = vec3(1.0,.84,0.0);
  float altFeucht = 0.0, altBruch = 0.0;
  ${substrat ? 'float fassadenRelief = 0.0;' : ''}
  if (milbingerAnteil > 0.0) {
    float alter = clamp(.54 + .22 * vStufe, .52, .98);
    float wetter = .74 + .22 * max(0.0, -altN.z);
    float putzfleck = verfallRauschen(altOrt * vec2(.66,1.01));
    float laeufer = verfallFein(altOrt * vec2(4.8,.38), 4.8);
    float korn = verfallFein(altOrt * 7.5, 7.5);
    float sockel = (1.0 - smoothstep(.08, 1.42 + 1.05 * putzfleck, vHoehe))
      * smoothstep(.24,.76, .71 * putzfleck + .29 * laeufer);
    float auswaschung = smoothstep(.46,.83, laeufer * .71 + putzfleck * .29);
    altFeucht = alter * wetter * max(sockel, auswaschung * .48);
    vec3 farbe = diffuseColor.rgb;
    if (scanR < 3.5) {
      vec2 p = altOrt / altMeter;
      vec3 scan = hofLiesGrad(uHofFarbe, p, scanR, altDx / altMeter, altDy / altMeter).rgb;
      altArm = hofLiesGrad(uHofArm, p, scanR, altDx / altMeter, altDy / altMeter).rgb;
      float kontakt = mix(.61,1.0,smoothstep(.03, .62, vHoehe));
      if (scanR < .5) {
        // Spritzwasser, lange Ablaufspuren und dünne Putzränder an freiliegendem Feldstein.
        float abtrag = (putzfleck*.48 + laeufer*.28 + korn*.12 + sockel*.48) * alter;
        altBruch = smoothstep(.43,.67,abtrag);
        float kante = smoothstep(.39,.48,abtrag) * (1.0 - smoothstep(.52,.60,abtrag));
        float steinMeter = uHofMeter.w * .80;
        vec3 stein = hofLiesGrad(uHofFarbe, altOrt / steinMeter, 3.0, altDx / steinMeter, altDy / steinMeter).rgb;
        vec3 kalk = mix(farbe * .72, scan * vec3(1.09,1.04,.93), .74);
        kalk *= mix(vec3(.64,.66,.58), vec3(1.0), .54 + .44 * putzfleck);
        farbe = mix(kalk * (1.0 + .17 * kante), stein * vec3(.77,.71,.61), altBruch);
        farbe *= mix(vec3(1),vec3(.52,.56,.41),altFeucht * .79) * kontakt;
        farbe = mix(farbe,efeuFarbe,efeuDeckung*.66);
      } else if (scanR < 1.5) {
        float t = dot(scan,vec3(.2126,.7152,.0722));
        farbe = mix(scan * vec3(.73,.65,.55), vec3(t) * vec3(.91,.87,.77), .58 + .26 * alter)
          * mix(.64,1.13,putzfleck);
        farbe = mix(farbe,efeuFarbe,efeuDeckung*.75) * (1.0 - .34 * altFeucht);
      } else if (scanR < 2.5) {
        // Die Dachfarbe aus dem Luftbild bleibt als Tönung im Scan erhalten.
        float ton = max(.02, dot(farbe,vec3(.2126,.7152,.0722)));
        vec3 dach = scan * mix(vec3(1),clamp(farbe/ton,.52,1.7),.62);
        float moos = smoothstep(.44,.78,.61*putzfleck + .23*laeufer + .14*korn + .12*wetter) * alter
          * smoothstep(.12,.48,altN.y);
        farbe = mix(dach * (.68 + .25 * putzfleck), dach * vec3(.62,.83,.35) + vec3(.015,.02,.008), moos);
        altFeucht = moos * .65;
      } else {
        farbe = mix(farbe,scan*vec3(.74,.70,.60),.84) * kontakt * (1.0 - .60 * altFeucht);
      }
      ${substrat ? /* glsl */ `
      float altPixel = max(length(altDx),length(altDy));
      float zuschlag = substratKorn(altOrt,altPixel,31.0) - .5;
      float mineralisch = 1.0 - step(.5,scanR) + step(2.5,scanR);
      float fugenprofil = .012*(altArm.r-.63) - .019*altBruch;
      float putzKorn = .0064*zuschlag*(.34 + .88*altBruch);
      fassadenRelief = (fugenprofil + putzKorn)*mineralisch*milbingerAnteil*(1.0-.72*efeuDeckung);
      farbe *= 1.0 + mineralisch*(zuschlag*.46 - .20*(1.0-altArm.r));
      ` : ''}
    } else {
      // Lack und Glas brechen den hellen Himmelsreflex an verlassenen Häusern fleckig auf.
      farbe *= mix(.53,.92,.56 * laeufer + .44 * putzfleck);
      if (scanR < 4.5 && farbe.g > 1.18 * max(farbe.r, farbe.b)) {
        float m = uHofMeter.y * .44;
        vec3 holz = hofLiesGrad(uHofFarbe,altOrt/m,1.0,altDx/m,altDy/m).rgb;
        float lack = smoothstep(.44,.79, .5*laeufer + .3*putzfleck + .2*korn) * alter;
        farbe = mix(farbe * (.66 + 1.22*holz.r), holz*vec3(.69,.66,.56), lack*.73);
      }
    }
    diffuseColor.rgb = mix(diffuseColor.rgb,farbe,milbingerAnteil);
  }
`;

const MILBINGER_NORMAL = /* glsl */ `
  if (milbingerAnteil > 0.0 && scanR < 3.5) {
    vec3 n = hofLiesGrad(uHofNormal, altOrt / altMeter, scanR, altDx / altMeter, altDy / altMeter).xyz * 2.0 - 1.0;
    if (altBruch > .01) {
      float m = uHofMeter.w * .80;
      vec3 stein = hofLiesGrad(uHofNormal, altOrt / m, 3.0, altDx / m, altDy / m).xyz * 2.0 - 1.0;
      n = normalize(mix(n,stein,altBruch));
    }
    n.xy *= mix(.69,1.16,altBruch) * (1.0 - .65*efeuDeckung);
    vec3 welt = normalize(altT*n.x + altB*n.y + altN*n.z);
    normal = normalize(mix(normal,(viewMatrix*vec4(welt,0.0)).xyz,milbingerAnteil));
  }
`;

/** Strahldichte einer brennenden Scheibe bei Glut 1, linear. Warmes Lampenlicht. */
const GLUT_FARBE = new THREE.Vector3(0.30, 0.21, 0.11);

// D1621: Die mineralische Deckschicht ersetzt hier auch die alte Stein-Normale.
// Die Wandkoordinaten sind in Weltmetern, über alle Dreiecke hinweg.
const DORFFARBE = /* glsl */ `
  bool dorfGlas = dorfHaus && abs(vRolle-5.)<.01;
  if (dorfPutz && !dorfKalk) {
    vec2 p = vec2(dot(vHausPos.xz,vec2(vHausNormal.z,-vHausNormal.x)),vHausPos.y);
    float korn = verfallFein(p*17.,17.);
    float wolke = verfallRauschen(p*.53);
    float flicken = smoothstep(.806,.825,verfallRauschen(p*.81)*.73+wolke*.18+.09*korn);
    float schmutz = (1.-smoothstep(.15,.83+.27*wolke,vHoehe))*(.12+.31*korn);
    if (abs(vRaumUv.z-4.)<.1) {
      float spur = 1.-smoothstep(.032,.16+.15*wolke,abs(vRaumUv.x));
      schmutz += spur*(.11+.17*korn)*smoothstep(-2.6,.15,vRaumUv.y);
    }
    diffuseColor.rgb = vColor.rgb * vec3(1.,.968,.927) * (.91+.09*wolke+.062*(korn-.5)
      -.19*flicken-schmutz-.098*floor(vZustand.x));
    if (abs(vRolle-.14)<.01) diffuseColor.rgb *= mix(.58,1.,smoothstep(.078,.20,vRaumUv.y));
    efeuDeckung = 0.;
  }
  ${KALK_FARBE}
  if (dorfGlas) {
    vec3 n=normalize(vHausNormal), blick=normalize(cameraPosition-vHausPos);
    vec3 t=normalize(vec3(-n.z,0.,n.x)+vec3(.00001,0.,0.));
    vec3 lokal=vec3(dot(t,blick),blick.y,max(.015,dot(n,blick)));
    diffuseColor.rgb = hausFensterraum(clamp(vRaumUv.xy,0.,1.),lokal,vRaumUv.z)*.79;
  }
  if (dorfHaus && scanR==2.) {
    if (abs(vHausNormal.y)<.42) diffuseColor.rgb=vColor.rgb*vec3(.89,.82,.71);
    // Alter Bewuchs darf an Dachkanten keine leuchtende Linie bilden.
    diffuseColor.g=min(diffuseColor.g,1.08*diffuseColor.r+.012);
  }
  if (dorfHaus && abs(vRolle-4.05)<.01) {
    vec2 p=vec2(dot(vHausPos.xz,vec2(vHausNormal.z,-vHausNormal.x)),vHausPos.y);
    diffuseColor.rgb=vColor.rgb*(.78+.37*verfallFein(p*vec2(16.,1.4),16.));
  }
  if (dorfHaus && abs(vRolle-3.72)<.01) diffuseColor.rgb=diffuseColor.rgb*1.35+vec3(.11,.105,.097);
  if (dorfHaus && abs(vRolle-4.44)<.01) {
    float rost = verfallRauschen(vHausPos.xz*4.2);
    diffuseColor.rgb = mix(vec3(.48,.43,.36),vec3(.24,.079,.026),smoothstep(.26,.65,rost));
  }
`;

const DORFLICHT = /* glsl */ `
  // Näherung für diffuses Himmels- und Bodenlicht im Schatten. Eck-AO bleibt erhalten.
  if (dorfHaus && vRolle<5.5) {
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.132,.118,.10)
      * mix(.54,1.,smoothstep(.0,.68,vHoehe));
    if (dorfGlas) {
      vec3 r=reflect(normalize(vHausPos-cameraPosition),normalize(vHausNormal));
      reflectedLight.indirectSpecular+=mix(vec3(.016,.017,.012),vec3(.129,.155,.176),
        smoothstep(-.26,.45,r.y+.21*(verfallRauschen(r.xz*8.)-.5)));
    }
    // Warmes Streulicht im Werkraum, direkt unter der Leuchte am stärksten.
    if (vRolle>4.06 && vRolle<4.29) {
      float licht = vRolle>4.18 ? .84 : .28;
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.61,.28)*licht;
    }
    if (abs(vRolle-4.33)<.01) totalEmissiveRadiance+=vec3(2.3,1.31,.45);
  }
`;

export function baueHausMaterial(wiesenbereich?: Wiesenbereich, abfluss = false, moor = false): THREE.MeshStandardMaterial {
  const dorf = DORFHEUTE_AN && BAUWELT_AN && !moor;
  const scans = SCAN_TEXTUREN ?? (moor ? (moorScans ??= ladeHausScans(false)) : null);
  const pom = HAUS_POM_AN && !!scans?.hoehe;
  const deckziegel = WELTLOOK_AN && BAUWELT_AN;
  const dachfein = DACHFEIN_AN && deckziegel && dorf;
  const putzbruch = deckziegel && WELTVERFALL_AN;
  const nahrelief = WELTLOOK_AN && !pom && !!scans?.hoehe;
  // D1700. Das Zwei-Proben-Relief verschiebt nur scanP. Der Dorfputz
  // ersetzt Farbe und Normale vollständig aus vHausPos. Die lange
  // POM-Suche dagegen versetzt vHausPos selbst und bleibt in der Nähe.
  const putztiefe = dorf && DORF_TIEFE;
  const ohneGrundputz = putztiefe ? ' && !dorfPutz' : '';
  const zustand = BAUWELT_AN || moor;
  const milbinger = HOF_ZIEL_AN && MILBINGERDETAIL_AN && wiesenbereich;
  const substrat = MILBINGERSUBSTANZ_AN && !!milbinger;
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.88, flatShading: true,
  });
  const kalk = dorf && scans ? kalkvorrat(material) : undefined;
  const ablauf = kalk && WILDWUCHS_AN;
  const glut = { value: 0 };
  material.userData.glut = glut;

  // Vollständig überlagerte Albedo-/Normalwerte werden später nicht mehr gelesen.
  // Die Scan-Basis und Verfallsdeckung bleiben für die Rauheit nötig. Gradienten
  // vor den räumlichen Zweig ziehen, damit der 38–48m-Übergang definiert bleibt.
  const anteilZeile = HOF_HAUS_FARBE.split('\n').find(z => z.includes('hofHausAnteil ='))!;
  const frontPass = HAUS_SHADER_SPAR_AN ? /* glsl */ `
    vec3 sparFrontN = normalize(vHausNormal);
    vec3 sparFrontT = abs(sparFrontN.y) > 0.97 ? vec3(1,0,0) : normalize(cross(sparFrontN, vec3(0,1,0)));
    float sparFrontPixel = max(fwidth(dot(vHausPos, sparFrontT) / 0.22), 0.001);
    if (!hofVoll) {
      ${HAUSFRONT_FARBE.replace('max(fwidth(brett), 0.001)', 'sparFrontPixel')}
    }` : HAUSFRONT_FARBE;
  const hofPass = HAUS_SHADER_SPAR_AN ? HOF_HAUS_FARBE.replace(anteilZeile, '') : HOF_HAUS_FARBE;
  const hofNormal = HOF_VERFALLVERLAUF_AN ? HOF_VERLAUF_NORMAL : HOF_ZIEL_AN ? HOF_ZIEL_NORMAL : HOF_HAUS_NORMAL;
  const verfall = milbinger ? VERFALL_FARBE.replace('      if (mass > 0.01', /* glsl */ `
      // An den Milbinger Putzwänden bilden die räumlichen Ranken die Blattdeckung.
      if (vZustand.x < 24.0 && zielHaus < .5) mass *= 1.0 - milbingerHausGewicht(vHausPos.xz);
      if (mass > 0.01`) : VERFALL_FARBE;
  const mooszeile = 'diffuseColor.rgb = mix(diffuseColor.rgb, moosFarbe,';
  const hausverfall = dachfein ? verfall.replace(mooszeile,dachmoos()+mooszeile) : verfall;
  // D365: POM verschiebt die Weltlage in der Wandebene. D387: Die Wandnormale kommt aus dem Eckenattribut und
  // hängt damit nicht mehr an der (verschobenen oder unverschobenen) Lage.
  const scanPars = pom ? SCAN_PARS.replace('varying vec3 vHausPos;', 'varying vec3 vHausPos;' + pomPars(HOF_AN, HOF_ZIEL_AN, dorf, putztiefe))
    : SCAN_PARS;
  material.onBeforeCompile = (shader) => {
    // Hinter der Wand sieht man sonst die Brüstung von innen, obwohl die Fassade
    // selbst einseitig ist. Alle drei Ecken teilen die Ebene in Weltmetern.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 laibung;' + (ablauf ? '\nvarying vec3 vAblauf;' : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${ablauf ? `// Nur der Putz verwendet diesen Kanal als Quelle in Wandmetern.
        vAblauf=laibung;
        if (rolle==0. && raumUv.z>=7.5) {
          vAblauf.xy=vec2(dot(position.xz,vec2(-normal.z,normal.x)),position.y)-laibung.xy;
        } else ` : ''}if (dot(cameraPosition.xz, laibung.xy) < laibung.z) gl_Position = vec4(2.,2.,2.,1.);`);
    shader.uniforms.uGlut = glut;
    if (scans) {
      if(kalk) {
        Object.assign(shader.uniforms,kalk);
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>'+KALK_VERTEX);
        shader.fragmentShader=KALK_PARS+shader.fragmentShader;
      }
      shader.uniforms.uScanFarbe = { value: scans.farbe };
      if (dachfein) shader.uniforms.uDachkarte = { value: dachkarte() };
      if (deckziegel) shader.uniforms.uWerkstoff = { value: WERKSTOFFE };
      shader.uniforms.uScanNormal = { value: scans.normal };
      if (nahrelief) shader.uniforms.uBaustoffHoehe = { value: scans.hoehe };
      shader.uniforms.uScanMeter = { value: SCAN_METER };
      if (milbinger) shader.uniforms.uWiesenbereich = { value: milbinger.rahmen };
      if (HOF_AN) Object.assign(shader.uniforms, hofUniforms(), {
        uHofFarbe: { value: hofTextur('scans', true) },
        uHofNormal: { value: hofTextur('scans-nor') },
        uHofArm: { value: hofTextur('scans-arm') },
        uHofMeter: { value: new THREE.Vector4(...HOF_SCANS.rollen.map(r => r.meter) as [number, number, number, number]) },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float rolle;\nvarying float vRolle;\nvarying vec3 vHausPos;' + (zustand ? '\nattribute vec2 zustand;\nvarying vec2 vZustand;' : '') + '\nvarying vec3 vHausNormal;' + (HAUSFRONT_AN || dorf ? '\nattribute vec3 raumUv;\nvarying vec3 vRaumUv;' : ''))
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vRolle = rolle;\n  vHausPos = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (zustand ? '\n  vZustand = zustand;' : '') + '\n  vHausNormal = normalize(mat3(modelMatrix) * objectNormal);' + (HAUSFRONT_AN || dorf ? '\n  vRaumUv = raumUv;' : ''));
      if (BAUWELT_AN) shader.uniforms.uEfeu = { value: bueschelTextur('laub') };
      if (HOF_ZIEL_AN) Object.assign(shader.uniforms, {
        uHofZielFarbe: { value: hofTextur('ziel-farbe', true) },
        uHofZielNormal: { value: hofTextur('ziel-normal') },
      });
      if (HOF_ZIELTREUE_AN) shader.uniforms.uHofEfeuFarbe = { value: hofTextur('efeu-farbe', true) };
      if (pom) {
        shader.uniforms.uPomHaus = { value: scans.hoehe };
        if (HOF_AN) shader.uniforms.uPomHof = { value: hofTextur('scans-hoehe') };
        if (HOF_ZIEL_AN) shader.uniforms.uPomZiel = { value: hofTextur('ziel-hoehe') };
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + scanPars + (deckziegel ? '\nuniform sampler2D uWerkstoff;\n' : '') + (nahrelief ? '\nuniform sampler2D uBaustoffHoehe;\n' : '') + (dachfein ? '\nuniform sampler2D uDachkarte;\n'+dachmoosGlsl() : '') + (zustand ? VERFALL_PARS + (HAUSAUSBAU_AN || dachfein ? AUSBAU_RAUSCHEN : '') : '') + (HAUSFRONT_AN || dorf ? HAUSFRONT_PARS : '') + (HOF_AN ? HOF_HAUS_PARS : '')
          + (HOF_ZIEL_AN ? /* glsl */ `
uniform sampler2D uHofZielFarbe, uHofZielNormal;
float zielMassstab(float r) { return r < .5 ? 1.0 : r < 1.5 ? .92 : r < 2.5 ? 1.18 : .82; }
` : '') + (HOF_ZIELTREUE_AN ? '\nuniform sampler2D uHofEfeuFarbe;\n' : '') + (milbinger ? MILBINGER_HAUS_PARS : '')
          + (substrat || putzbruch ? OBERFLAECHEN_GLSL : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
  float scanR = floor(vRolle + 0.5);
  ${BAUWELT_AN ? 'verfallPixel = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));' : ''}
  ${HOF_ZIEL_AN ? `float zielHaus = step(4.0, ${HOF_ORTSALTERUNG_AN ? 'mod(vZustand.x,8.0)' : 'vZustand.x'}); if (scanR >= 6.0) scanR = 4.0;` : ''}
  ${dorf ? `// Nur die vom Dorfgenerator markierten Häuser erhalten den kürzeren Strahlweg.
  bool dorfHaus = vZustand.x < 3. && abs(fract(vZustand.x)-.5)<.001;
  bool dorfKalk = scanR < .5 && floor(vRaumUv.z + .5) >= 8.;
  bool dorfPutz = dorfKalk || (dorfHaus && scanR < .5);
  float dorfGewicht = dorfHaus${putztiefe?' || dorfKalk':''} ? 1.-smoothstep(5.,8.,length(vViewPosition)) : 1.;
  ${dorfmessAus('putzpom') ? 'if(dorfPutz) dorfGewicht=0.;' : ''}` : ''}
  ${pom ? pomWahl({ dorf, putztiefe, hof: HOF_AN, ziel: HOF_ZIEL_AN, west: WESTDETAIL_AN, milbinger: !!milbinger, normale: HAUSFRONT_AN }) : ''}
  vec2 scanP = vec2(0.0);
  ${WELTLOOK_AN && BAUWELT_AN ? 'bool blockwand = abs(vRolle-1.25) < .02; float blockFlanke = 0.0;' : ''}
  ${deckziegel ? 'float ziegelLicht = 1.0, ziegelSicht = 0.0, ziegelScan = 0.0, ziegelTasche = 0.0; vec2 ziegelFlanke = vec2(0.0);' : ''}
  ${nahrelief ? 'float fugenschatten = 0.0;' : ''}
  ${HAUS_SHADER_SPAR_AN ? `${anteilZeile}\n  bool hofVoll = scanR < 3.5 && hofHausAnteil == 1.0;` : ''}
  if (scanR < 3.5) {
    scanP = scanUv(scanR);
    ${WELTLOOK_AN && BAUWELT_AN ? 'if (blockwand) scanP = vec2(-scanP.y,scanP.x);' : ''}
    ${deckziegel ? dachdeckung(dachfein) : ''}
    ${BAUWELT_AN ? `if (scanR < .5 && abs(vZustand.x-.25)<.001) {
      vec2 wand = vec2(dot(vHausPos,scanT),vHausPos.y);
      // Kontinuierliche Verschiebung statt eines harten Zellwechsels. Der Grundputz
      // behält seine Korngröße, der wiederholte helle Fleck bildet keine Reihen.
      vec2 versatz = vec2(verfallRauschen(wand*.39), verfallRauschen(wand*.41+17.0));
      scanP += (versatz-.5)*1.25;
      diffuseColor.rgb *= vec3(1.06,1.09,1.08)*(.93+.11*verfallRauschen(wand*.27));
    }` : ''}
    ${nahrelief ? /* glsl */ `
    // Derselbe Scan liefert Lage, Normalen und Höhe von Putzkörnern, Feldsteinen und Ziegelnasen.
    vec2 dx = dFdx(scanP), dy = dFdy(scanP);
    float meter = scanR < .5 ? uScanMeter.x : scanR < 1.5 ? uScanMeter.y : scanR < 2.5 ? uScanMeter.z : uScanMeter.w;
    float sicht = ${dorf ? 'dorfGewicht * ' : ''}(1.0-smoothstep(12.,32.,length(vViewPosition))) *
      (1.0-smoothstep(.018,.064,max(length(dx),length(dy))*meter));
    if (sicht > 0.0${ohneGrundputz}) {
      vec3 blick = normalize(cameraPosition - vHausPos);
      float frontal = dot(blick,scanN);
      float tiefe = scanR < .5 ? .012 : scanR < 1.5 ? .015 : scanR < 2.5 ? .043 : .055;
      vec2 strahl = vec2(dot(blick,scanT),dot(blick,scanB)) * (tiefe/meter) *
        (sicht * smoothstep(.08,.30,frontal) / max(.30,frontal));
      ${deckziegel ? 'if (blockwand) strahl = vec2(-strahl.y,strahl.x);' : ''}
      float erste = 1.0-scanLiesGrad(uBaustoffHoehe,scanP,scanR,dx,dy).r;
      float zweite = 1.0-scanLiesGrad(uBaustoffHoehe,scanP-strahl*erste,scanR,dx,dy).r;
      float tal = .5*(erste+zweite);
      scanP -= strahl*tal;
      fugenschatten = smoothstep(.45,.90,tal)*sicht;
    }` : ''}
    ${HAUS_SHADER_SPAR_AN ? '' : `${putztiefe?'if (!dorfPutz) { ':''}vec3 scanFarbe = scanLies(uScanFarbe, scanP, scanR).rgb * 2.0;
    diffuseColor.rgb *= ${deckziegel ? 'mix(scanFarbe,vec3(.76)+.24*scanFarbe,ziegelScan*.80)' : 'scanFarbe'};${putztiefe?' }':''}`}
  }
  ${HAUS_SHADER_SPAR_AN ? `vec2 scanGradX = dFdx(scanP), scanGradY = dFdy(scanP);
  if (scanR < 3.5 && !hofVoll${ohneGrundputz}) diffuseColor.rgb *= scanLiesGrad(uScanFarbe, scanP, scanR, scanGradX, scanGradY).rgb * 2.0;` : ''}
  ${HAUSAUSBAU_AN ? `// Der Putzscan wiederholt sich alle paar Meter; seine Flecken treten zurück, die großen Lagen kommen aus AUSBAU_FARBE.
  if (scanR < .5) diffuseColor.rgb = mix(vColor.rgb, diffuseColor.rgb, .14);` : ''}
${nahrelief ? `diffuseColor.rgb *= 1.0 - fugenschatten*${HAUSAUSBAU_AN ? '(scanR < .5 ? .06 : .39)' : '.39'};` : ''}
${BAUWELT_AN ? dorf ? hausverfall.replace('if (mass > 0.01', 'if (scanR<1.5 && abs(vRaumUv.z-6.)<.1) mass=0.;\n      if (mass > 0.01') : verfall : ''}
${moor ? MOOR_HUETTEN_FARBE : ''}
${deckziegel ? 'diffuseColor.rgb *= ziegelLicht;' : ''}
${HAUSFRONT_AN ? frontPass : ''}
${HOF_AN ? hofPass.replace('vZustand.y', BAUWELT_AN ? 'vZustand.y' : '1.0') : ''}
${HOF_VERFALL_AN ? HOF_VERFALL_FARBE : ''}
${HOF_ZIEL_AN ? HOF_ZIEL_FARBE : ''}
${HOF_ORTSALTERUNG_AN ? ORTSALTERUNG_FARBE : ''}
${WESTVERFALL_AN ? 'if (vZustand.x >= 24.0 && vStufe > 1.5 && scanR > 4.5) diffuseColor.rgb *= .51;' : ''}
${WESTDETAIL_AN ? WESTDETAIL_FARBE : ''}
${milbinger ? milbingerFarbe(substrat) : ''}
  // Hof 708: verwitterte Brettflächen bleiben im Schatten lesbar. Maß aus
  // hofbaukasten.json. Kanten verschwinden vor der Unterpixelgrenze.
  ${BAUWELT_AN ? /* glsl */ `
  float brettFlanke = 0.0;
  if (vRolle > .5 && vRolle < 1.5 && abs(vHausNormal.y) < .35${WELTLOOK_AN ? ' && !blockwand' : ''}) {
    vec3 quer = normalize(vec3(-vHausNormal.z, 0.0, vHausNormal.x));
    float achse = dot(vHausPos, quer) / .22;
    float ort = fract(achse);
    float nah = (1.0 - smoothstep(.014,.055,verfallPixel)) * (1.0 - efeuDeckung);
    float rinne = 1.0 - smoothstep(.012,.056,min(ort,1.0-ort));
    brettFlanke = (smoothstep(.5,.95,ort)*smoothstep(0.0,.04,1.0-ort)
      - smoothstep(.0,.04,ort)*(1.0-smoothstep(.04,.5,ort))) * .28 * nah;
    float bahn = verfallHash(vec2(floor(achse), floor(dot(vHausPos.xz, normalize(vHausNormal.xz)) + .5)));
    float grau = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
    vec3 silber = vec3(.96,.90,.79) * (.10 + .45*sqrt(max(0.0,grau)));
    float wetter = .20 + .28*vStufe + .19*vHausNormal.z;
    diffuseColor.rgb = mix(diffuseColor.rgb, silber, clamp(wetter,0.0,.8)*(.22+.54*bahn*nah)*(1.0-efeuDeckung));
    diffuseColor.rgb *= 1.0 - .38 * rinne * nah;
  }
  ` : ''}
${WELTLOOK_AN && BAUWELT_AN ? /* glsl */ `
  if (blockwand) {
    // Handbehauene 22-cm-Lagen. Die durchlaufende Faser folgt den Balken
    // bis zur Ecke, die flachen Schrägeflächen fangen gerichtetes Licht.
    float quer = dot(vHausPos,scanT);
    float h = vHausPos.y/.22 + .042*sin(quer*1.72) + .038*sin(quer*.49);
    float stamm = floor(h), lage = fract(h);
    float breite = min(.16,verfallPixel/.22);
    float nah = (1.0-smoothstep(.03,.095,verfallPixel))*(1.0-efeuDeckung);
    float kerbe = 1.0-smoothstep(.018,.075+breite,min(lage,1.0-lage));
    float ton = verfallHash(vec2(stamm, floor(dot(vHausPos.xz,normalize(vHausNormal.xz))+.5)));
    diffuseColor.rgb *= mix(vec3(1),vec3(.90,.77,.64)*(.98+.25*ton-.52*kerbe),nah);
    blockFlanke = (.58*smoothstep(.72,.93,lage) - .55*(1.0-smoothstep(.04,.25,lage)))*nah;
  }` : ''}
${HAUSAUSBAU_AN && BAUWELT_AN ? AUSBAU_FARBE : ''}
${deckziegel ? WERKSTOFF_FARBE : ''}
${pom ? POM_FUGE : ''}
${dorf ? DORFFARBE : ''}${dachfein ? `
  if(scanR==4. && floor(vRaumUv.z + .5)<0.) dachpolster(diffuseColor.rgb,clamp(-1.-vRaumUv.z,0.,1.),1.);
` : ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (scanR < 3.5${HAUS_SHADER_SPAR_AN ? ' && !hofVoll' : ''}${WESTDETAIL_AN ? ' && !westMaterial' : ''}${ohneGrundputz}) {
    vec3 sn = ${HAUS_SHADER_SPAR_AN ? 'scanLiesGrad(uScanNormal, scanP, scanR, scanGradX, scanGradY)' : 'scanLies(uScanNormal, scanP, scanR)'}.xyz * 2.0 - 1.0;
    ${WELTVERFALL_AN && BAUWELT_AN ? /* glsl */ `
    if (wandAusbruch > .08 && verfallPixel < .090) {
      vec3 mauer = scanLiesGrad(uScanNormal,mauerUv,3.0,mauerDx,mauerDy).xyz * 2.0 - 1.0;
      sn = normalize(mix(sn,mauer,wandAusbruch * (1.0-smoothstep(.04,.09,verfallPixel))));
    }
    ` : ''}
    sn.xy *= ${nahrelief ? '(0.8 + .46*(1.0-smoothstep(12.,32.,length(vViewPosition))))' : '0.8'}${BAUWELT_AN ? ' * (1.0 - efeuDeckung)' : ''};
    ${deckziegel ? 'sn.xy = sn.xy * (1.0-.76*ziegelScan) + ziegelFlanke * max(.5,sn.z);' : ''}
    ${WELTLOOK_AN && BAUWELT_AN ? 'if (blockwand) sn.xy = vec2(sn.y,-sn.x+blockFlanke*sn.z);' : ''}
    vec3 nw = normalize(scanT * sn.x + scanB * sn.y + scanN * sn.z);
    normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
  }
${HOF_AN ? hofNormal : ''}
${WESTDETAIL_AN ? WESTDETAIL_NORMAL : ''}
${milbinger ? MILBINGER_NORMAL : ''}
${BAUWELT_AN ? 'if (brettFlanke != 0.0) normal = normalize(normal + brettFlanke * mat3(viewMatrix) * normalize(vec3(-vHausNormal.z,0.0,vHausNormal.x)));' : ''}
${deckziegel ? 'if (stoffAnteil > .003) normal = normalize(normal + stoffRelief);' : ''}
${putzbruch ? 'normal = substratNormale(normal, vViewPosition, -.019*wandAusbruch*(1.0-efeuDeckung)*(1.0-smoothstep(.025,.075,verfallPixel)), faceDirection);' : ''}
${substrat ? 'normal = substratNormale(normal, vViewPosition, fassadenRelief * (1.0 - smoothstep(9.0,32.0,length(vViewPosition))), faceDirection);' : ''}
${dorf ? 'if (dorfPutz) normal = normalize(mat3(viewMatrix)*kalkNormale);' : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  if (scanR > 1.5 && scanR < 2.5) roughnessFactor = ${HAUSAUSBAU_AN ? '.95' : nahrelief ? '.80 + .16*fugenschatten' : '0.72'};
${moor ? 'if (scanR > 1.5 && scanR < 2.5) roughnessFactor = mix(.87,.98,moorMoos);' : ''}
${HOF_AN ? 'if (scanR < 3.5) roughnessFactor = mix(roughnessFactor, clamp(hofArm.g, 0.5, 1.0), hofHausAnteil);' : ''}${BAUWELT_AN ? '\n  roughnessFactor = mix(roughnessFactor, 0.65, efeuDeckung);' : ''}
  ${deckziegel ? 'roughnessFactor = mix(roughnessFactor,stoffRauheit,stoffAnteil);' : ''}
  // D285: Glas — glatt, spiegelt die Umgebungskarte (Himmelslicht \`?umlicht=1\`); dahinter dunkler Raum.
  // Leichte Welligkeit je Scheibe (alte Fenster), damit nicht jede Scheibe ein perfekter Spiegel ist.
  if (scanR > 4.5) roughnessFactor = 0.05 + 0.08 * fract(sin(dot(floor(vHausPos.xz * 1.3), vec2(12.9898, 78.233))) * 43758.5453);
  ${WELTVERFALL_AN && BAUWELT_AN ? /* glsl */ `
  if (weltAlt) {
    if (scanR > 4.5 && scanR < 5.5) roughnessFactor = .46 + .35 * schwer;
    if (scanR < 2.5) roughnessFactor = mix(roughnessFactor, .96 - .17 * weltNass,wandAusbruch);
  }
  ` : ''}
  ${HOF_VERFALL_AN ? 'if (scanR > 4.5) roughnessFactor = mix(roughnessFactor, 0.9, hofSchaden);' : ''}
  ${WESTVERFALL_AN ? 'if (vZustand.x >= 24.0 && vStufe > 1.5 && scanR > 4.5) roughnessFactor = .78;' : ''}
  ${WESTDETAIL_AN ? 'if (westMaterial) roughnessFactor = mix(.91,.60,detailNass);' : ''}
  ${milbinger ? 'roughnessFactor = mix(roughnessFactor, scanR > 4.5 ? mix(.29,.58,vStufe * .5) : mix(clamp(altArm.g,.52,.94),.49,altFeucht),milbingerAnteil);' : ''}
${dorf ? 'if (dorfGlas) roughnessFactor=.14+.095*floor(vZustand.x);' : ''}`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
${HOF_AN ? 'reflectedLight.indirectDiffuse *= mix(1.0, hofArm.r, hofHausAnteil * 0.55);' : ''}
${milbinger ? 'reflectedLight.indirectDiffuse *= mix(1.0, mix(.59,1.0,altArm.r), milbingerAnteil);' : ''}
${HOF_ZIELTREUE_AN ? /* glsl */ `
  // Der Efeu liegt in verschiedenen Lagen dicht vor der Hausecke.
  if (zielHaus > .5 && scanR < 1.5 && vRolle < 2.0) {
    float ueberdeckt = 1.0 - smoothstep(.22,1.34,distance(vHausPos.xz,vec2(1425.85,408.90)));
    float blattSaum = smoothstep(.46,1.53,vHoehe);
    reflectedLight.indirectDiffuse *= 1.0 - .42 * ueberdeckt * blattSaum;
  }
` : ''}
${dachfein ? `if((scanR==2. || scanR==4.) && floor(vRaumUv.z + .5)<0.) {
    reflectedLight.indirectDiffuse *= dachLicht;
  } else ` : ''}${dorf ? DORFLICHT : ''}`)
        .replace('#include <lights_fragment_end>', `
  // D295: Vor RE_IndirectSpecular skalieren; danach wird radiance nicht mehr gelesen.
  if (scanR > 4.5) radiance *= ${HOF_VERFALL_AN ? 'mix(1.6, 0.18, hofSchaden)' : '1.6'};
  ${HOF_LICHT_AN ? /* glsl */ `
  // Näherung für vom Hofboden zurückgeworfenes Licht. Die Haus-AO greift danach.
  if (zielHaus > .5 && hofHausAnteil > 0.0 && scanR < 4.5) {
    vec3 nWand = normalize(vHausNormal);
    float ruecklicht = max(0.0, dot(nWand, vec3(.439,-.704,-.558)));
    float ecke = 1.0 - smoothstep(0.9,3.0,abs(vHoehe - 4.72));
    float laub = vRolle > 6.5 ? .69 : 1.0;
    irradiance += vec3(.84,.72,.55) * (.04 + .92 * ruecklicht) * (0.46 + 0.54 * ecke) * laub * hofHausAnteil;
  }
  ` : ''}
  #include <lights_fragment_end>`);
    }
    if (abfluss) {
      const attribute = (scans ? '' : 'attribute float rolle;\n') + (scans && zustand ? '' : 'attribute vec2 zustand;\n');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + attribute + 'varying vec4 vRohr;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + ABFLUSS_WAND_VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vRohr;\n' + ABFLUSS_KORN)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + ABFLUSS_WAND);
    }
    if (abfluss && HAUSFRONT_AN) {
      if (!scans) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 raumUv; varying vec3 vRaumUv;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRaumUv = raumUv;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaumUv;');
      }
      shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
        if (abs(vRaumUv.z - 4.0) < .1 && abs(vRaumUv.x) < 1.0) {
          vec2 p = vRaumUv.xy;
          float korn = rohrKorn(p * vec2(9.0,2.4));
          float d = abs(p.x + .11*(korn-.5));
          float fuss = 1.0-smoothstep(.12,.95,vRohr.z);
          float nass = (1.0-smoothstep(.035,.26+.34*fuss,d)) * (.55+.45*korn)
            * (1.0-smoothstep(-.19,.04,p.y));
          diffuseColor.rgb *= mix(vec3(1.0),vec3(.77,.81,.74),nass);
          roughnessFactor = mix(roughnessFactor,.71,nass*.65);
        }`);
    }
    shader.uniforms.uGlutFarbe = { value: GLUT_FARBE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glut;\nvarying float vGlut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlut = glut;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlut;\nuniform vec3 uGlutFarbe;\nvarying float vGlut;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += uGlutFarbe * (vGlut * uGlut);
`);
  };
  material.customProgramCacheKey = () => 'brachland-haus-glut-v2-laibung' + (dachfein ? '-dachfein' : '') + (DORFHEUTE_AN ? '-dorf' : '') + (HAUSAUSBAU_AN ? '-ausbau2' : '') + (moor ? '-moor' : '') + (abfluss ? '-rohr' : '') + (scans ? '-scans' : '') + (pom && scans ? '-pom' : nahrelief ? '-nahrelief' : '') + (BAUWELT_AN ? '-verfall' : '') + (WELTVERFALL_AN ? '-weltverfall' : '') + (HAUSFRONT_AN ? '-hausfront' : '') + (HOF_AN ? '-scanhof' : '') + (HAUS_SHADER_SPAR_AN ? '-spar' : '') + (HOF_BODEN_AN ? '-hofboden' : '') + (HOF_VERFALL_AN ? '-hofverfall' : '') + (HOF_ZIEL_AN ? '-hofziel' : '') + (HOF_DACHBRUCH_AN ? '-hofdachbruch' : '') + (HOF_LICHT_AN ? '-hoflicht' : '') + (HOF_ZIELTREUE_AN ? '-zieltreue' : '') + (HOF_VERFALLVERLAUF_AN ? '-verfallverlauf' : '') + (HOF_ORTSALTERUNG_AN ? '-ortsalterung' : '') + (WESTVERFALL_AN ? '-westverfall' : '') + (WESTDETAIL_AN ? '-westdetail' : '') + (WESTFASSADE_AN ? '-westfassade' : '') + (WESTANSCHLUSS_AN ? '-westanschluss' : '');
  if (milbinger) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + '-milbingerdetail' + (substrat ? '-substrat' : '');
  }
  if (dorf && (putztiefe || DORFPUTZ_AN || ablauf)) {
    const basis = material.customProgramCacheKey;
    material.customProgramCacheKey = () => basis() + (putztiefe ? '-putztiefe' : '') + (DORFPUTZ_AN ? '-putzmuster' : '') + (ablauf ? '-wildwand' : '');
  }
  return material;
}
