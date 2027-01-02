/** BRACHLAND — Betonwehr der Überschwemmung (D1780): zeichnet `world/wehrbau.ts` in zwei Zügen, Beton und Stahl. */
import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { trittsteine } from '../world/lesesteine.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { mitDurchlicht } from '../world/ortlicht.js';
import { SPIEGELHIMMEL, REGENDECKE } from '../world/regenlicht.js';
import { heckenform } from './Heckenform.js';
import { krautMaterial } from './Hofkraut.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WIND_FUNKTIONEN, WIND_GLSL } from '../world/windfeld.js';
import { FELDOFFEN, FLUTPEGEL } from '../world/flutpegel.js';
import type { Wehrbau } from '../world/wehrbau.js';
import { WEHRFARBE, WEHRWELLEN, WEHRABLAUF, WEHRGRUND } from '../world/wehrstimmung.js';
import { daempfeGischt, WEHRLICHT } from '../world/wehrlicht.js';
import { hofStrauchMaterial, landschaftsStrauchGeometrie } from '../world/hofstrauch.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import { pestwurzblatt, blattgruppen, tropfenfeld, type Bewuchs, type Wehrziel } from '../world/wehrziel.js';
import type { Wehrhuette } from '../world/wehrhuette.js';
import { blenderBaum } from '../world/baumregister.js';
import { baueWindMaterial, windAusHoehe } from '../world/windmaterial.js';
import { waldtriebTextur } from '../world/laubkarten.js';
import { useSpielbild } from './spielbild.js';

const karte = (name: string, farbe = false) => { const t = new THREE.TextureLoader().load(`/material/dorf-1684-${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t; };
const RAUSCHEN = /* glsl */`
float wehrH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float wehrN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wehrH(i),wehrH(i+vec2(1,0)),f.x),mix(wehrH(i+vec2(0,1)),wehrH(i+vec2(1,1)),f.x),f.y); }
`;
/**
 * Verwitterung nach Lage: Schalbretter und Arbeitsfugen, Wasserfahnen unter der Krone, Algen und Kalk in Höhe des Spiegels, Moos auf allem, was
 * waagerecht liegt. Alles grossflächig, kein Mikrorauschen (ADR-0018).
 */
function betonstoff(spiegel: number, ziel?: Zielstoff): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: karte('concrete_wall_008-Diffuse', true), normalMap: karte('concrete_wall_008-nor_gl'), roughness: .92, color: '#c9c3b2' });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWehr, vWehrN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWehr = (modelMatrix*vec4(position,1.)).xyz; vWehrN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWehr, vWehrN;${RAUSCHEN}`).replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      float wehrNass;
      { float h = vWehr.y-${spiegel.toFixed(2)}, laengs = abs(vWehrN.x)>.5 ? vWehr.z : vWehr.x, steil = 1.-smoothstep(.45,.8,vWehrN.y);
        float gross = wehrN(vec2(laengs*.35,vWehr.y*.5)+7.); float fahne = wehrN(vec2(laengs*2.3,vWehr.y*.16))*.65+wehrN(vec2(laengs*6.1,vWehr.y*.3))*.35;
        float brett = abs(fract(vWehr.y/.5)-.5), fuge = smoothstep(.485,.5,brett)*steil;
        diffuseColor.rgb *= (.80+.36*gross)*(1.-.22*fuge);
        float lauf = smoothstep(.46,.80,fahne)*smoothstep(.2,.7,wehrN(vec2(laengs*1.1+3.,vWehr.y*.45)))*steil; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.40,.38,.33), lauf*.85);
        float kalk = smoothstep(.70,.86,wehrN(vec2(laengs*1.9+31.,vWehr.y*.35)))*smoothstep(.35,.7,wehrN(vec2(laengs*7.,vWehr.y*1.1)))*steil; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.41,.36), kalk*.3);
        float alge = smoothstep(.55+.5*gross,-.1,h)*smoothstep(-5.,-.4,h); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.050,.060,.030), alge*.62);
        float moos = max(smoothstep(.42,.66,wehrN(vWehr.xz*1.3)+.25*wehrN(vWehr.xz*5.))*(1.-steil), smoothstep(.62,.8,fahne)*smoothstep(-.9,.2,h)*(1.-smoothstep(.2,3.2,h))*.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075,.092,.030)*(.7+.6*gross), moos*.8);
        wehrNass = clamp(max(lauf*.8, alge),0.,1.); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,.42,wehrNass);');
  };
  if (!ziel) { m.customProgramCacheKey = () => 'wehr-beton-1780'; return m; }
  // Bestehende Normalen der Haus- und Mauerflächen bleiben erhalten.
  const kies = new THREE.TextureLoader().load('/material/hof-kies-farbe.webp');
  kies.wrapS = kies.wrapT = THREE.RepeatWrapping;
  kies.colorSpace = THREE.SRGBColorSpace;
  m.addEventListener('dispose', () => kies.dispose());
  const zuschlag = new THREE.TextureLoader().load('/material/hof-kies-normal.webp');
  zuschlag.wrapS = zuschlag.wrapT = THREE.RepeatWrapping;
  m.addEventListener('dispose', () => zuschlag.dispose());
  const schalung = new THREE.TextureLoader().load('/material/wehrbeton.webp');
  schalung.wrapS = schalung.wrapT = THREE.RepeatWrapping;
  m.addEventListener('dispose', () => schalung.dispose());
  const alt = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    alt.call(m, s, r);
    s.uniforms.wehrKies = { value: kies };
    s.uniforms.zuschlag = { value: zuschlag };
    s.uniforms.schalung = { value: schalung };
    nachZielbild(s, spiegel, ziel);
  };
  m.normalScale.set(.3, .3); /* auch die Normalkarte zeigt die Tafelfugen */
  m.customProgramCacheKey = () => `wehr-beton-1788-schalung-${WEHRLICHT.seeton}`; return m;
}
interface Zielstoff { achse: number; deck: number; flicken: Wehrziel['flicken'] }
/**
 * D1786: Seeseite und Rückseite altern verschieden. Vorn stehen Algen am Wasserstand und darunter, hinten liegt das grüne Band tiefer, wo die Strahlen spritzen, und
 * darunter ist der Beton ausgespült: gerundeter Zuschlag in hellem Mörtel. `bruch`: 0 Wand, 1 Ausbruch, 1,25 Bodenrand, 3 Moospolster, ab 4 Höhe über der Bruchkante. Auf Pfeilern und Stegkante hängt Moos in
 * Fransen herab, und an wenigen Stellen ist der Putz über alten Ziegelflicken abgeplatzt.
 */
function nachZielbild(s: { vertexShader: string; fragmentShader: string }, spiegel: number, { achse, deck, flicken }: Zielstoff) {
  const zahl = (v: number) => v.toFixed(3), setze = (a: string, b: string) => { if (!s.fragmentShader.includes(a)) throw new Error(`Wehrbeton: „${a}“ fehlt`); s.fragmentShader = s.fragmentShader.replace(a, b); };
  s.vertexShader = s.vertexShader.replace('varying vec3 vWehr, vWehrN;', 'varying vec3 vWehr, vWehrN; attribute float bruch; varying float vBruch; varying vec3 vPfeiler; varying vec2 vKornUv;').replace('vWehrN = normal;', 'vWehrN = normal; vKornUv = uv; vBruch = bruch >= 4. ? .0 : bruch; vPfeiler = vec3((bruch >= 1. && bruch < 1.5) || bruch >= 4. ? 1. : .0,max(.0,bruch-4.),bruch == 1.25 ? 1. : .0);');
  setze('(.80+.36*gross)*(1.-.22*fuge)', '(.80+.36*gross)');
  // Die Fotokarte trägt Tafelfugen, die sich wie Blöcke lesen: dunkler als ihr Mittel wird nichts.
  setze('#include <map_fragment>', 'diffuseColor.rgb *= max(texture2D(map, vMapUv, 2.).rgb, vec3(0.273, 0.261, 0.230));'); // 0,94 × Mittel der Karte, ein Zugriff wie zuvor
  setze('varying vec3 vWehr, vWehrN;', `varying vec3 vWehr, vWehrN; varying float vBruch;
varying vec3 vPfeiler; varying vec2 vKornUv; uniform sampler2D schalung, zuschlag, wehrKies;`);
  setze('float wehrNass;', 'float wehrNass, reliefFuss = .0; vec2 lagenNormal = vec2(.0);');
  setze('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 a = cross(dy,normal), b = cross(normal,dx);
    float det = dot(dx,a);
    if (vPfeiler.x > .5 && vWehr.x > ${zahl(achse)}-.25) {
      vec3 quer = abs(vWehrN.x)>.5 ? viewMatrix[2].xyz : viewMatrix[0].xyz;
      normal = normalize(nonPerturbedNormal+quer*lagenNormal.x+viewMatrix[1].xyz*lagenNormal.y);
    } else {
      vec3 quer = abs(vWehrN.x)>.5 ? viewMatrix[2].xyz : viewMatrix[0].xyz;
      normal = normalize(normal+quer*lagenNormal.x+viewMatrix[1].xyz*lagenNormal.y);
    }
    normal = normalize(max(abs(det),.00000001)*normal - sign(det)*(a*dFdx(reliefFuss)+b*dFdy(reliefFuss)));
  }`);
  // Nur die Rückseiten der Pfeiler. Alle anderen Flächen behalten
  // ihre bisherigen UV und die Ziegelflicken auf der Seeseite.
  setze('{ float h = vWehr.y-', `
    if (vPfeiler.x > .5 && vWehr.x > ${zahl(achse)}-.25) {
      float quer = abs(vWehrN.x)>.5 ? vWehr.z : vWehr.x;
      // R wie haus-werkstoff auf das Mittel bezogen, GB Normalen, A Ausbrüche.
      float kopf = floor((vWehr.z-845.)/7.);
      float fuge = floor(vWehr.y*2.);
      float feldton = wehrH(vec2(kopf,fuge));
      vec4 lage = texture2D(schalung,vec2(quer+.37*kopf,vWehr.y+.14*kopf)/2.75);
      // Die zweite Abtastung folgt dem Wasserweg, quer zu den Schüttlagen.
      // So wiederholt sich kein heller Streifen über die ganze Pfeilerbreite.
      lage.r = mix(lage.r,texture2D(schalung,vec2(vWehr.y*.36,quer+.5)/2.75).r,.42);
      float schaden = lage.a, ausbruch = smoothstep(.0,1.,vBruch);
      float lageY = mod(vWehr.y,.50);
      float absatz = 1.-smoothstep(.0,.009,min(lageY,.50-lageY));
      reliefFuss = (.004*absatz-.015*schaden)*(1.-ausbruch);
      // D1847. Spreizung der Schüttlagen um den Median der Aufnahme.
      float hell = pow(lage.r*(255./128.),2.9);
      vec3 beton = vec3(.221,.191,.126)*hell*(1.-.82*schaden)*(1.-.51*absatz)*mix(.83,1.17,feldton);
      // Die senkrecht gestreckte Aufnahme gibt Feuchtebahnen und Saumhöhe vor.
      float spur = texture2D(schalung,vec2(quer*.83,vWehr.y*.067)).r;
      float feucht = (1.-smoothstep(.30,.57,spur))*max(1.-smoothstep(.0,1.8,vPfeiler.y),
        1.-smoothstep(.0,2.4,${zahl(deck)}-vWehr.y));
      beton *= 1.-.58*feucht;
      // Zwei Austritte aus Arbeitsfugen. Die feuchten Poren bestimmen
      // den Verlauf und unterbrechen die Ablagerung an Fehlstellen.
      float kalkspur = .0;
      for (int i=0; i<2; i++) {
        float art = float(i);
        float quelle = wehrH(vec2(kopf,art+7.));
        float ab = 49.-1.5*art-.5*floor(3.*quelle)-vWehr.y;
        float z = 848.5+7.*kopf+mix(-.44,.22,art)+.26*quelle;
        float laenge = 1.65+quelle;
        float fall = smoothstep(.0,laenge,ab);
        float seitlich = abs(vWehr.z-z-.02*(spur-.5));
        // Halbe Breite 2–7 cm. Ablagerung an der Fuge, darunter
        // allmähliche Verdünnung über die Poren der Betonaufnahme.
        float radius = mix(.02,.07,clamp(.65+.45*quelle-.5*fall+.4*(spur-.5),.0,1.));
        float weich = 1.-smoothstep(.06,1.,seitlich/radius);
        float poren = mix(.64,1.,smoothstep(.22,.62,lage.r));
        kalkspur = max(kalkspur,.45*weich*poren*step(.0,ab)*(1.-fall));
      }
      beton = mix(beton,vec3(.79,.74,.62),kalkspur*(1.-schaden)*smoothstep(.6,.95,vWehrN.x));
      float nord = smoothstep(.3,.96,-vWehrN.z);
      float alge = max(.64*nord*feucht,1.-smoothstep(.0,.40+.30*smoothstep(.28,.65,spur),vPfeiler.y));
      beton *= mix(vec3(1.),vec3(.48,.60,.34),alge);
      vec2 rau = texture2D(zuschlag,vKornUv).rg*2.-1.;
      lagenNormal = mix((2.*lage.gb-1.)*(1.+schaden),rau,ausbruch);
      float korn = smoothstep(.24,.57,texture2D(wehrKies,vKornUv).r);
      vec3 waschbeton = vec3(.196,.159,.102)*mix(.65,1.,korn);
      waschbeton *= mix(.58,1.,smoothstep(.0,1.2,vWehr.y-42.5));
      waschbeton *= (1.-.52*smoothstep(.15,.80,-vWehrN.y))*(1.-.55*dot(rau,rau))*(1.-.58*vPfeiler.z);
      diffuseColor.rgb = mix(beton,waschbeton,ausbruch);
      wehrNass = max(feucht,max(alge,max(schaden,ausbruch)));
    } else { float h = vWehr.y-`);
  // Breite Kalkflecken der Seeseite vor den talwärtigen Pfeilern ausblenden.
  setze('kalk*.3);', `kalk*.3*(1.-smoothstep(.0,.6,vWehr.x-${zahl(achse)})));`);
  setze('float alge = smoothstep(.55+.5*gross,-.1,h)*smoothstep(-5.,-.4,h);', `float hinten = smoothstep(-.3,.9,vWehr.x-${achse.toFixed(2)}), moosig = step(2.5,vBruch), fluss = step(1.5,vBruch)*(1.-moosig), roh = clamp(vBruch,0.,1.)*(1.-fluss)*(1.-moosig);
        float alge = mix(smoothstep(.75+.7*gross,.02,h+.5*(wehrN(vec2(laengs*3.7,2.))-.5)), 0., hinten)*(1.-fluss)*(1.-.75*roh);
        float gischt = hinten*smoothstep(-1.9,-3.2,h), schlamm = (1.-hinten)*(1.-steil)*smoothstep(-.25,-.9,h)*(1.-fluss)*(.5+.5*wehrN(vWehr.xz*2.7));
        { /* D1788: Ortbeton auf waagrechter Schalung. Bretter 14, 18 und 16 cm, dazwischen ein Grat, Stoss alle 3,5 m, Arbeitsfuge alle 1,12 m. Feines blendet in der Ferne aus. */
          float teil = mod(vWehr.y,.48), nr = floor(vWehr.y/.48)*3.+step(.14,teil)+step(.32,teil), kante = min(min(teil,.48-teil),min(abs(teil-.14),abs(teil-.32))), schal = steil*(1.-roh)*(1.-fluss), fern = 1.-smoothstep(.012,.04,fwidth(vWehr.y));
          float grat = (1.-smoothstep(.004,.013,kante))*fern*schal, stoss = (1.-smoothstep(.005,.014,abs(fract(laengs/3.5+wehrH(vec2(nr,3.)))-.5)*3.5))*fern*schal, fuge = (1.-smoothstep(.008,.030,abs(fract(vWehr.y/1.12)-.5)*1.12))*(1.-smoothstep(.03,.09,fwidth(vWehr.y)))*schal;
          float abdruck = 1.-.5*hinten;
          reliefFuss = .003*grat*hinten;
          diffuseColor.rgb *= .96*(1.+.04*(2.*wehrH(vec2(nr,7.))-1.)*schal*abdruck)*(1.-.34*grat*abdruck)*(1.-.39*stoss*abdruck)*(1.-.54*fuge*abdruck)*(.86+.28*wehrN(vec2(laengs*3.1,vWehr.y*2.7)));
          float sinter = smoothstep(.42,.91,wehrN(vec2(laengs*4.3+11.+.55*gross,vWehr.y*.22)))*smoothstep(.30,.75,wehrN(vec2(laengs*1.2,vWehr.y*1.7/1.12)))*smoothstep(.35,.75,wehrN(vec2(laengs*13.,vWehr.y*1.6)))*steil*(1.-roh)*(1.-fluss); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.45,.41), sinter*.62*(1.-hinten)); }`);
  setze('wehrNass = clamp(max(lauf*.8, alge),0.,1.);', `
        float saum = .08*(wehrN(vec2(laengs*5.,vWehr.y))-.5);
        float nest = hinten*steil*(1.-fluss)*smoothstep(.74,.91,wehrN(vec2(laengs*2.7,vWehr.y*4.))+saum);
        float fuss = max(nest,smoothstep(.03,.38,roh+saum*roh));
        vec2 korn = texture2D(zuschlag,vec2(laengs,vWehr.y)*.25).rg*2.-1.;
        lagenNormal = korn*fuss;
        reliefFuss -= .012*nest;
        if (fuss > .0) {
          float schatten = 1.-.32*min(1.,length(korn));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.30,.29,.26)*schatten,fuss);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.082,.070,.058),vec3(.113,.10,.085),gross)*(1.-.35*moos), fluss);
        float ziegel = 0., reihe = floor(vWehr.y/.083), zq = vWehr.z/.26+.5*mod(reihe,2.); vec3 zd;
        ${flicken.map(([x, y, z, b, hh]) => `zd = (vec3(vWehr.x,(reihe+.5)*.083,(floor(zq)+.5-.5*mod(reihe,2.))*.26)-vec3(${zahl(x)},${zahl(y)},${zahl(z)}))/vec3(.6,${zahl(hh)},${zahl(b)}); ziegel = max(ziegel, 1.-smoothstep(.70,.80,length(zd)+.9*(wehrH(vec2(floor(zq),reihe))-.5)*.7+.5*(wehrN(vWehr.zy*9.)-.5)));`).join('\n        ')}
        if (ziegel > .01) { vec2 zf = vec2(fract(zq)*.26,fract(vWehr.y/.083)*.083); float stein = smoothstep(.0,.012,min(min(zf.x,.26-zf.x),min(zf.y,.083-zf.y))-.004), zt = wehrH(vec2(floor(zq),reihe));
          vec3 rot = mix(vec3(.135,.058,.040),vec3(.225,.108,.070),zt)*(.75+.5*gross); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.17,.155,.13),rot,stein)*(1.-.5*alge), ziegel); }
        diffuseColor.rgb *= mix(mix(vec3(.74,.73,.71)*${WEHRLICHT.seeton.toFixed(3)},vec3(1.02,.98,.91),hinten), vec3(1.), fluss)*(1.-.30*steil*smoothstep(.52,.85,wehrN(vec2(laengs*.9+3.,vWehr.y*.21)))*(1.-fluss)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.75,1.7,1.6), roh*.75);
        float franse = wehrN(vec2(vWehr.x*2.1+vWehr.z*2.1,1.7))*.55+wehrN(vec2((vWehr.x-vWehr.z)*7.3,vWehr.y*.8))*.45, mooskopf = smoothstep(${zahl(deck)}-.06-1.15*franse*franse,${zahl(deck)}+.03-.80*franse*franse,vWehr.y)*(1.-fluss)*mix(.55,1.,steil); mooskopf = max(mooskopf, moosig); float polster = wehrN(vec2(vWehr.x+vWehr.y,vWehr.z+vWehr.y)*9.);
        vec3 krone = mix(vec3(.045,.058,.016),vec3(.150,.165,.045),polster);
        // Die Talflanke trocknet stellenweise bis an die Deckkante ab.
        float talrand = smoothstep(.0,.6,vWehr.x-${zahl(achse)});
        mooskopf = mix(mooskopf,max(moosig,mooskopf*smoothstep(.36,.60,franse)),talrand);
        krone = mix(krone,mix(vec3(.041,.052,.023),vec3(.136,.151,.068),polster),talrand);
        diffuseColor.rgb = mix(diffuseColor.rgb,krone,mooskopf*.92);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.083,.052)*(.7+.6*gross), schlamm*.8); diffuseColor.rgb *= 1.-.30*gischt; wehrNass = clamp(max(max(lauf*.8, alge), gischt*.9)+.22*steil,0.,1.);
        // Bisheriger Ton der seitlichen Mauer und der Hausteile.
        float mauer = hinten*steil*(1.-fluss)*(1.-moosig)*(1.-smoothstep(.15,.55,vWehr.x-${zahl(achse)}-2.4));
        // Alter Pegel. Feuchte läuft senkrecht in die Poren der Schalhaut.
        float spur = wehrN(vec2(laengs*8.,vWehr.y*.65));
        float hoehe = mix(.15,.40,.65*spur+.35*gross);
        float pegel = h+1.65;
        float rand = smoothstep(-.04,.04,pegel)*(1.-smoothstep(.3*hoehe,hoehe,pegel));
        diffuseColor.rgb *= mix(vec3(1.),vec3(.61,.68,.55),rand*mauer);
        float sicker = smoothstep(${zahl(deck)}-2.6,${zahl(deck)},vWehr.y)*spur;
        vec3 oben = vec3(.79,.80,.79)*vec3(.675,.813,.943)*(1.-.32*sicker);
        diffuseColor.rgb *= mix(vec3(1.),vec3(1.62,1.58,1.56)*mix(1.16,.84,wehrNass)*mix(oben,vec3(.30,.30,.26),fuss)*vec3(2.0,1.6,1.4),mauer);
        wehrNass = max(wehrNass,rand*mauer);
        float ab = mod(.56-vWehr.y,1.12);
        vec2 stoss = vec2(floor(laengs/.35),floor((vWehr.y+ab)/1.12));
        float versatz = .35*fract(laengs/.35)-mix(.05,.30,wehrH(stoss));
        float breite = mix(.010,.030,wehrH(stoss+1.))*(1.-.4*ab);
        float randKalk = abs(versatz+.009*(wehrN(vec2(laengs*28.,ab*18.))-.5));
        float fahneKalk = (1.-smoothstep(.45*breite,breite+.004,randKalk))
          *(1.-smoothstep(.03,.55,ab))*smoothstep(.48,.83,wehrH(stoss+7.));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.35,.34,.31),.78*fahneKalk*mauer*(1.-fuss));`);
}
/** Wie beim Wildbach mitteln Mipstufen zu kleine Tropfen. Die Deckung folgt dem quer zur Bahn verteilten Strom. */
function tropfenkarte() {
  const { karte, breite, hoehe } = tropfenfeld();
  const t = new THREE.DataTexture(karte, breite, hoehe, THREE.RGFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** D1786: Wasser zwischen den Stämmen, nur auf der trockenen Seite. Fällt der See unter den Austritt, versiegt der Strahl. Ein Aufruf für alle Strahlen samt Gischt. */
// Bei halber Deckung liegt der ganze Schleier unter der alten Tiefenschwelle .55.
function strahlstoff(tropfen: THREE.DataTexture, spiegel: number, feldgrenzen: readonly [number, number]) {
  const uhr = { value: 0 }, m = new THREE.MeshStandardMaterial({ color: '#dfe4e2', roughness: .45, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = s => {
    s.vertexShader = WIND_FUNKTIONEN + s.vertexShader;
    s.uniforms.uWindzeit = uhr;
    s.uniforms.wehrGrund = WEHRGRUND;
    s.uniforms.wehrTropfen = { value: tropfen };
    s.uniforms.wehrUhr = uhr; s.uniforms.wehrPegel = { value: FLUTPEGEL }; s.uniforms.wehrOffen = { value: FELDOFFEN };
    const gemeinsam = `
      varying vec3 vSpruehort; varying float vSchicht; varying vec4 vLauf; varying vec2 vStrahl; varying float vDruck;
      uniform float wehrUhr;`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float schicht; attribute vec4 lauf; attribute vec4 zug; uniform float wehrOffen[3]; uniform float wehrPegel[2];${gemeinsam}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      vSchicht = schicht; vLauf = lauf; vStrahl = uv;
      float offen = position.z > ${feldgrenzen[0].toFixed(2)} ? wehrOffen[0] : position.z > ${feldgrenzen[1].toFixed(2)} ? wehrOffen[1] : wehrOffen[2];
      vDruck = smoothstep(0.,.30,${spiegel.toFixed(2)}-wehrPegel[1]-lauf.x)*(1.-smoothstep(.02,.20,offen));
      if (lauf.y>1.5) vDruck *= 1.-smoothstep(.0,.02,wehrPegel[1]);
      // Nach dem Bruch fallen alle Dreiecke zusammen.
      if (vDruck < .01) transformed = vec3(0.);
      else {
        vec3 richtung = lauf.y < .5 ? zug.xyz : vec3(0.,1.,0.);
        if (lauf.y == 1.) {
          float dauer = 2.*zug.y/9.81, t = fract(wehrUhr/dauer + lauf.z)*dauer;
          richtung = zug.xyz-vec3(.0,9.81*t,.0);
          // Bewegungsweg während 1/120 s (Setzung), tangential zur Wurfparabel.
          transformed += zug.xyz*t + uv.y*(normalize(richtung)*zug.w+richtung/120.);
          transformed.y -= 4.905*t*t;
        }
        // Seitliche Drift im Schutz des Verhaus, auf 22 cm begrenzt.
        if (lauf.y > 1.5) transformed.xz += ${WIND_GLSL} * (.22 * windlast(position.xz) * uv.y * uv.y);
        vec3 quer = cross(richtung,cameraPosition-transformed);
        transformed += quer/max(length(quer),.001)*(uv.x-.5)*zug.w;
      }
      vSpruehort = lauf.y > 1.5 ? transformed : vec3(zug.w,.0,.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${gemeinsam}
      uniform sampler2D wehrGrund;
      uniform sampler2D wehrTropfen;`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      {
        float x = 2.*vStrahl.x-1., a;
        if (vLauf.y < .5) {
          // Die Karte enthält die Deckung. Die 20 cm im Kern behalten ihr
          // Quermaß, auch wenn der Fächer im freien Fall auseinanderzieht.
          float halb = .5*vSpruehort.x, quer = abs(x)*halb;
          float d = min(.10,.286*halb);
          float seite = mix(.125*quer/max(d,.001),.125+.375*(quer-d)/max(halb-d,.001),step(d,quer));
          float zeit = (vStrahl.y-wehrUhr)*.5+vLauf.x;
          vec2 spur = texture2D(wehrTropfen,vec2(.5+sign(x)*seite,zeit)).rg;
          float kern = 1.-exp(-vSchicht/.035);
          // Versetzte Belichtungszeiten öffnen Lücken quer zum Strom.
          // Schmale Rinnsale zerfallen in kurze, getrennte Spritzer.
          float auf = smoothstep(.40,.58,vLauf.z);
          float rinnsal = 1.-step(.03,vLauf.y);
          vec2 b = texture2D(wehrTropfen,vec2(.5+x*mix(.093,.003,rinnsal),zeit*.61+vLauf.x)).rg;
          float loch = smoothstep(.23,.66,b.r+.39*spur.r);
          float rand = 1.-smoothstep(.68,1.,abs(x));
          float faden = spur.g*mix(.32,1.,smoothstep(.0,.5,kern));
          float wolke = smoothstep(.53,.95,spur.r)*(.18+.33*abs(x));
          float riss = faden*(.11+.89*loch)+wolke;
          float film = (.33+.31*spur.r)*rand;
          a = mix(mix(film,riss,auf),.68*smoothstep(.60,.94,b.r)*spur.r,rinnsal);
          a *= (1.-smoothstep(.91,1.,abs(x)))*smoothstep(.0,.12,vLauf.w);
          float spitze = 1.-auf*smoothstep(.0,.35,vLauf.w);
          diffuseColor.rgb = vec3(mix(.24,.24+.54*spur.r+.21*spitze+.21*loch,auf));
        } else if (vLauf.y < 1.5) {
          a = .50*(1.-smoothstep(.0,1.,x*x+pow(abs(2.*vStrahl.y-1.),2.)));
        } else {
          // Weicher Schnitt mit Kies und Böschung. Die Höhe kommt aus dem
          // echten Bett, der Abstand senkrecht zum Boden ersetzt die Bildtiefe.
          float grund = 41.+5.1*texture2D(wehrGrund,(vSpruehort.xz-vec2(1087.,847.))/vec2(16.,24.)).r;
          float frei = smoothstep(.0,.26,vSpruehort.y-grund);
          float h = vStrahl.y, schub = .94+.06*sin(wehrUhr*4.2-vLauf.z-5.*h);
          a = .48*schub*smoothstep(.0,.12,h)*(1.-smoothstep(.20,1.,h))*frei;
          // Nur Dunst auf der Tafel. Die einzelnen Spritzer fliegen auf Bahn 1.
          a *= 1.-smoothstep(.0,1.,x*x+(1.6*h-.58)*(1.6*h-.58));
          diffuseColor.rgb = vec3(.65);
        }
        diffuseColor.a *= min(1.,a)*vDruck*(vLauf.y < .5 ? .50 : 1.);
        if (diffuseColor.a < .003) discard;
        diffuseColor.rgb *= ${WEHRFARBE.gischt}*(vLauf.y < .5 ? ${WEHRFARBE.strahl} : ${WEHRFARBE.aufprall});
      }`)
      .replace('#include <opaque_fragment>', 'if (vLauf.y > .5) outgoingLight = min(outgoingLight,vec3(.35));\n #include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n #if NUM_HEMI_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb*hemisphereLights[0].skyColor*.15;\n #endif');
    s.fragmentShader = daempfeGischt(s.fragmentShader);
  };
  m.customProgramCacheKey = () => 'wehr-strahl-1847'; return { m, uhr };
}
function stahlstoff(ziel = false, tuer?: Wehrhuette['tuer'], bleche?: readonly [x: number, y0: number, y1: number, z0: number, z1: number]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: karte('rusty_metal_shutter-Diffuse', true), roughness: .82, metalness: .15, color: '#8b8074' });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWehr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWehr = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWehr;${RAUSCHEN}`).replace('#include <map_fragment>', '#include <map_fragment>\n float wehrR = wehrN(vec2(vWehr.z*1.1+vWehr.x,vWehr.y*.7)*1.7); diffuseColor.rgb *= mix(vec3(.50,.47,.45),vec3(1.12,.90,.74),wehrR);');
  };
  if (!ziel) { m.customProgramCacheKey = () => 'wehr-stahl-1780'; return m; }
  // Türblatt der Hütte: blaugrauer Lack wie im Zielbild, Rost nur in Flecken und Läufern, ohne die Rippen des Schützenblechs.
  const f = (n: number) => n.toFixed(3), lack = !tuer ? '' : `
        if (abs(vWehr.x-${f(tuer[0])})<.13 && abs(vWehr.z-${f(tuer[1])})<${f(tuer[2])}) { float platz = smoothstep(.57,.66,wehrN(vWehr.zy*vec2(4.6,3.1)+9.)*.42+wehrN(vWehr.zy*13.)*.36+wehrN(vWehr.zy*31.)*.22+.05*laeufer+.13*smoothstep(.55,0.,vWehr.y-${f(tuer[3])})); diffuseColor.rgb = mix(mix(vec3(.052,.066,.072),vec3(.088,.104,.108),wehrN(vWehr.zy*vec2(9.,1.6))), mix(vec3(.046,.030,.023),vec3(.092,.052,.033),fleck), platz); }`;
  // D1788: Nur die Schützbleche (Lage wie in `wehrziel.ts`) heller; Geländer, Winden und Tür bleiben.
  const tafel = !bleche ? '' : `
      if (abs(vWehr.x-${f(bleche[0])})<.22 && vWehr.y>${f(bleche[1])} && vWehr.y<${f(bleche[2])} && vWehr.z>${f(bleche[3])} && vWehr.z<${f(bleche[4])}) { diffuseColor.rgb *= ${f(WEHRLICHT.blech)}*mix(vec3(${f(1 + WEHRLICHT.blechwarm)}, 1., ${f(1 - WEHRLICHT.blechwarm)}), vec3(1., 1., 1.04), max(rost, frisch*.62));
        // Rost der Talseite. Der Rost läuft unter den Nietreihen über den Lack.
        if (vWehr.x>${f(bleche[0])}) {
          float lauf = smoothstep(.44,.77,wehrN(vec2(vWehr.z*18.,vWehr.y*.82))+.16*laeufer);
          diffuseColor.rgb *= vec3(.82,1.04,.98)*mix(1.13,.61,lauf);
        }
      }`;
  const alt = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { alt.call(m, s, r); const a = 'vec3(1.12,.90,.74),wehrR);'; if (!s.fragmentShader.includes(a)) throw new Error('Wehrstahl: Einsatzstelle fehlt');
    s.fragmentShader = s.fragmentShader.replace(a, `${a}
      { float hell = clamp(dot(diffuseColor.rgb,vec3(.333))/.10,.45,1.7), fleck = wehrN(vWehr.zy*vec2(1.7,1.3)+4.)*.55+wehrN(vWehr.zy*vec2(5.3,3.1))*.30+wehrN(vWehr.zx*8.)*.15, laeufer = smoothstep(.55,.8,wehrN(vec2(vWehr.z*7.+vWehr.x*3.,vWehr.y*.5)));
        float rost = clamp(smoothstep(.36,.60,fleck)+.45*laeufer,0.,1.), frisch = smoothstep(.60,.74,wehrN(vWehr.zy*vec2(3.7,2.9)+17.)*.55+wehrN(vWehr.zy*11.)*.30+wehrN(vWehr.zx*23.)*.15); diffuseColor.rgb = mix(mix(vec3(.056,.055,.056), mix(vec3(.036,.025,.020),vec3(.072,.047,.034),fleck), rost), vec3(.135,.070,.038), frisch*.62)*mix(1.,hell,.45);${lack}${tafel} }`); };
  m.customProgramCacheKey = () => `wehr-stahl-1786${lack}${tafel}`; return m;
}

/** D1786: Triebe aus dem Strauchbestand der Region. Netz und Stoff gehören dem Bestand und werden hier nicht freigegeben. */
function bewuchsnetze(bewuchs: readonly Bewuchs[]): THREE.InstancedMesh[] {
  return [...new Set(bewuchs.map(b => b.art))].map(art => {
    const teile = bewuchs.filter(b => b.art === art), variante = STRAUCH_BEGINN + art, n = new THREE.InstancedMesh(landschaftsStrauchGeometrie(variante, 'fern'), mitRegenfilm(hofStrauchMaterial(variante), 'laubkarte'), teile.length);
    teile.forEach((b, i) => n.setMatrixAt(i, b.lage)); n.name = 'Wehr Bewuchs'; n.receiveShadow = true; n.matrixAutoUpdate = false; return n;
  });
}
function brombeerhecke(lagen:THREE.Matrix4[]) {
  const stoff = mitRegenfilm(hofStrauchMaterial(STRAUCH_BEGINN+1),'laubkarte');
  const netz = new THREE.InstancedMesh(heckenform('brombeere'),stoff,lagen.length);
  lagen.forEach((lage,i)=>netz.setMatrixAt(i,lage));
  netz.receiveShadow=true;
  return netz;
}

function dachstoff(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ map: karte('roof_tiles_14-Diffuse', true), normalMap: karte('roof_tiles_14-nor_gl'), roughness: .8, color: new THREE.Color(1.35, 1.08, .95), side: THREE.DoubleSide }); }

/** Jungmoorbirken aus dem Baumregister, in derselben Windschicht wie im Reihengarten. */
function Kronenbirken({ lagen }: {lagen: THREE.Matrix4[]}) {
  const baum = blenderBaum('buche',6,'mittel')!;
  const {scene} = useGLTF('/props/'+baum.datei+'.glb',false,false,l=>l.setMeshoptDecoder(MeshoptDecoder));
  const {netz,wind} = useMemo(()=>{
    scene.updateMatrixWorld(true);
    const stamm = scene.getObjectByProperty('isMesh',true) as THREE.Mesh;
    const g = windAusHoehe(stamm.geometry.clone().applyMatrix4(stamm.matrixWorld),baum.hoehe);
    const basis = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide});
    const wind = baueWindMaterial({amplitude:.55,randFarbe:new THREE.Color(0),randStaerke:0,
      loecher:.42,loecherSkala:9,durchlass:.45,rinde:'buche',wildbirke:true,triebkarte:waldtriebTextur('buche')},basis);
    basis.dispose();
    const netz = new THREE.InstancedMesh(g,wind.material,lagen.length);
    lagen.forEach((m,i)=>netz.setMatrixAt(i,m.clone().scale(new THREE.Vector3().setScalar(1/baum.hoehe))));
    netz.receiveShadow=true;
    return {netz,wind};
  },[scene,baum,lagen]);
  useSpielbild(({clock})=>wind.setzeZeit(clock.elapsedTime));
  useEffect(()=>()=>{netz.dispose();netz.geometry.dispose();wind.material.dispose();wind.tiefe?.dispose();},[netz,wind]);
  return <primitive object={netz} />;
}

/** Das Trittlot wird erst mit dem entpackten Netz angemeldet. */
function Wehrgeroell({ bau }: { bau: Wehrziel }) {
  const { scene } = useGLTF('/bauten/wehrgeroell.glb',false,false,l=>l.setMeshoptDecoder(MeshoptDecoder));
  const satz = useMemo(()=>trittsteine(bau,scene),[bau,scene]);
  useLayoutEffect(()=>{
    const ab = trittflaeche(bau.feld).anmelden(satz.lot,true);
    return ()=>{ ab(); satz.entsorge(); };
  },[bau,satz]);
  useSpielbild(({camera})=>satz.aktualisiere(camera.position));
  return <>{satz.netze.map(n=><primitive key={n.uuid} object={n} />)}</>;
}

/** D1847. Unter geschlossener Wolkendecke fehlt dem direkten Durchlicht
 * die Quelle. Die Blattunterseite erhält durch die dünne Spreite auch
 * Licht der anderen Halbkugel. Der Regenfilm spiegelt die Himmelskuppel. */
function uferlicht(stoff:THREE.MeshStandardMaterial, farn=false) {
  const basis = stoff.onBeforeCompile;
  stoff.customProgramCacheKey = ()=>farn ? 'wehr-farn' : stoff.vertexColors ? 'wehr-pestwurz' : 'wehr-uferkraut';
  stoff.onBeforeCompile = (s,r)=>{
    basis.call(stoff,s,r);
    if (farn) s.fragmentShader = mitDurchlicht(s.fragmentShader);
    s.uniforms.blattZenit = {value:SPIEGELHIMMEL.zenit};
    s.uniforms.blattHorizont = {value:SPIEGELHIMMEL.horizont};
    s.uniforms.blattNass = REGENDECKE;
    s.fragmentShader = 'uniform vec3 blattZenit,blattHorizont; uniform float blattNass;\n'+s.fragmentShader
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_HEMI_LIGHTS > 0
          vec3 ruecklicht = getHemisphereLightIrradiance(hemisphereLights[0],-nonPerturbedNormal);
          reflectedLight.indirectDiffuse += ruecklicht*RECIPROCAL_PI*diffuseColor.rgb*vec3(.80,.95,.40);
        #endif`)
      .replace('#include <opaque_fragment>',`
        vec3 auge = normalize(vViewPosition);
        float oben = smoothstep(.0,.68,dot(nonPerturbedNormal,viewMatrix[1].xyz));
        float wolke = dot(reflect(-auge,nonPerturbedNormal),viewMatrix[1].xyz);
        float fresnel = .02+.98*pow(1.-saturate(dot(auge,nonPerturbedNormal)),5.);
        float film = blattNass*oben*smoothstep(.0,.22,wolke)*fresnel;
        outgoingLight = mix(outgoingLight,mix(blattHorizont,blattZenit,saturate(wolke)),film);
        #include <opaque_fragment>`);
  };
}

function Uferfarn({ lagen }: { lagen: THREE.Matrix4[] }) {
  const { scene } = useGLTF('/props/farn_scan_a.glb',false,false,l=>l.setMeshoptDecoder(MeshoptDecoder));
  const netz = useMemo(()=>{
    scene.updateMatrixWorld(true);
    const blatt = scene.getObjectByProperty('isMesh',true) as THREE.Mesh;
    const map = new THREE.TextureLoader().load('/material/farn-farbe.webp');
    map.flipY = false; // D229 liefert lineare Modulation mit Mittel .5.
    const stoff = new THREE.MeshStandardMaterial({map,color:0x536135,alphaTest:.5,roughness:.42,side:THREE.DoubleSide});
    uferlicht(stoff,true);
    const n = new THREE.InstancedMesh(blatt.geometry,stoff,lagen.length);
    lagen.forEach((m,i)=>n.setMatrixAt(i,m.clone().multiply(blatt.matrixWorld)));
    n.receiveShadow = true;
    return n;
  },[scene,lagen]);
  useEffect(()=>()=>{ netz.material.map!.dispose(); netz.material.dispose(); netz.dispose(); },[netz]);
  return <primitive object={netz}/>;
}

/** Ein gemeinsamer Zug für die Blattkrautgruppen vor dem Wehr und am Haus.
 */
function Uferkraut({ lagen, links }: { lagen: THREE.Matrix4[]; links:number }) {
  const { scene } = useGLTF('/props/kraut_scan_hof.glb?v=747',false,false,l=>l.setMeshoptDecoder(MeshoptDecoder));
  const { netz, pestwurz, zeit } = useMemo(() => {
    scene.updateMatrixWorld(true);
    const horst = (name: string) => scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const kraut = horst('kraut_a_nah'), nessel = horst('nessel_a_nah');
    const teile = blattgruppen(kraut,nessel);
    const zeit = { value: 0 }, stoff = krautMaterial(kraut.material,zeit), wind = stoff.onBeforeCompile;
    stoff.onBeforeCompile = (s,r)=>{
      wind.call(stoff,s,r);
      s.uniforms.nesselKarte = { value: nessel.material.map };
      s.vertexShader = 'attribute float nessel; varying float vNessel;\n'+s.vertexShader
        .replace('#include <project_vertex>','vNessel = nessel;\n#include <project_vertex>');
      s.fragmentShader = 'uniform sampler2D nesselKarte; varying float vNessel;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`
          vec4 blatt = vNessel>.5 ? texture2D(nesselKarte,vMapUv) : texture2D(map,vMapUv);
          diffuseColor *= blatt;`);
    };
    uferlicht(stoff);
    const netz = new THREE.InstancedMesh(mergeGeometries(teile)!,stoff,lagen.length-links);
    teile.forEach(g=>g.dispose());
    const breit = krautMaterial(kraut.material,zeit);
    breit.vertexColors=true;
    breit.roughness=.43;
    uferlicht(breit);
    const pestwurz = new THREE.InstancedMesh(pestwurzblatt(),breit,links);
    lagen.forEach((lage,i)=>i<links ? pestwurz.setMatrixAt(i,lage) : netz.setMatrixAt(i-links,lage));
    pestwurz.receiveShadow = netz.receiveShadow = true;
    return { netz, pestwurz, zeit };
  },[scene,lagen,links]);
  useSpielbild((_,dt) => { zeit.value += dt; });
  useEffect(() => () => { netz.geometry.dispose(); netz.material.dispose(); netz.dispose(); },[netz]);
  useEffect(()=>()=>{ pestwurz.geometry.dispose(); pestwurz.material.dispose(); pestwurz.dispose(); },[pestwurz]);
  return <><primitive object={netz}/><primitive object={pestwurz}/></>;
}

export function Wehrbild({ bau, spiegel, achse = 0, huette }: { /** D1786: Beton und Stahl des Schieberhauses gehen in dieselben zwei Aufrufe. */ huette?: Wehrhuette; bau: Wehrbau | Wehrziel; spiegel: number; /** Lage der Achse in x, trennt Seeseite und Rückseite. */ achse?: number }) {
  const strahl = useMemo(() => {
    if (!('strahlen' in bau)) return null;
    const tropfen = tropfenkarte();
    return { tropfen, bild: strahlstoff(tropfen, spiegel, bau.feldgrenzen) };
  }, [bau, spiegel]);
  useEffect(() => {
    if (!strahl || !('wellen' in bau)) return;
    WEHRGRUND.value = bau.grundkarte;
    WEHRWELLEN.set(bau.wellen); WEHRABLAUF.set(bau.ablauf);
    return () => { WEHRGRUND.value = null; bau.grundkarte.dispose(); WEHRWELLEN.fill(0); WEHRABLAUF.fill(0); strahl.tropfen.dispose(); };
  }, [bau, strahl]);
  const gruppe = useMemo(() => {
    const g = new THREE.Group(); g.name = 'Wehrbau';
    for (const [name, geo, stoff] of [['Beton', 'steine' in bau ? mergeGeometries([bau.beton, bau.steine, ...(huette ? [huette.beton] : [])])! : bau.beton, betonstoff(spiegel, 'steine' in bau ? { achse, deck: bau.deck, flicken: bau.flicken } : undefined)], ['Stahl', huette ? mergeGeometries([bau.stahl, huette.stahl])! : bau.stahl, stahlstoff('steine' in bau, huette?.tuer, 'feldgrenzen' in bau ? [achse - .28, spiegel + .3, bau.deck, 2 * bau.feldgrenzen[1] - bau.feldgrenzen[0], 2 * bau.feldgrenzen[0] - bau.feldgrenzen[1]] : undefined)]] as const) { const n = new THREE.Mesh(geo, stoff); n.name = `Wehr ${name}`; n.castShadow = n.receiveShadow = true; n.matrixAutoUpdate = false; g.add(n); }
    if ('dach' in bau) { const n = new THREE.Mesh(bau.dach, dachstoff()); n.name = 'Wehr Dachstück'; n.castShadow = n.receiveShadow = true; g.add(n); }
    if (strahl && 'strahlen' in bau) {
      const n = new THREE.Mesh(bau.strahlen, strahl.bild.m);
      n.name = 'Wehr Strahlen'; n.renderOrder = 3; // nach dem Bachband
      n.matrixAutoUpdate = false; g.add(n);
    }
    return g;
  }, [bau, spiegel, achse, strahl, huette]);
  const gruen = useMemo(() => ('bewuchs' in bau ? [...bewuchsnetze(bau.bewuchs), brombeerhecke(bau.brombeeren)] : []), [bau]);
  useEffect(() => () => { for (const n of gruen) n.dispose(); }, [gruen]);
  useSpielbild((_, dt) => {
    if (strahl) strahl.bild.uhr.value = (strahl.bild.uhr.value + Math.min(dt, .1)) % 600;
    if ('dach' in bau) gruppe.getObjectByName('Wehr Dachstück')!.position.y = -Math.min(FLUTPEGEL[1], bau.dachsinkt);
  });
  useEffect(() => () => { for (const n of gruppe.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) { n.geometry.dispose(); n.material.map?.dispose(); n.material.normalMap?.dispose(); n.material.dispose(); } }, [gruppe]);
  return <><primitive object={gruppe} />
    {'uferkraut' in bau && <>
      <Suspense fallback={null}><Kronenbirken lagen={bau.birken} /></Suspense>
      <Suspense fallback={null}><Wehrgeroell bau={bau} /></Suspense>
      <Suspense fallback={null}><Uferkraut lagen={bau.uferkraut} links={bau.feld.staubecken!.plan.wehr!.ziel!.umgebung.steine.pestwurz.length} /><Uferfarn lagen={bau.farne}/></Suspense>
    </>}
    {gruen.map(n => <primitive key={n.uuid} object={n} />)}</>;
}
