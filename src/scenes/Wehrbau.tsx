/** BRACHLAND — Betonwehr der Überschwemmung (D1780): zeichnet `world/wehrbau.ts` in zwei Zügen, Beton und Stahl. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FELDOFFEN, FLUTPEGEL } from '../world/flutpegel.js';
import type { Wehrbau } from '../world/wehrbau.js';
import { daempfeGischt, WEHRLICHT } from '../world/wehrlicht.js';
import { hofStrauchMaterial, landschaftsStrauchGeometrie } from '../world/hofstrauch.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import type { Bewuchs, Wehrziel } from '../world/wehrziel.js';
import type { Wehrhuette } from '../world/wehrhuette.js';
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
  const alt = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { alt.call(m, s, r); nachZielbild(s, spiegel, ziel); };
  m.normalScale.set(.3, .3); /* auch die Normalkarte zeigt die Tafelfugen */
  m.customProgramCacheKey = () => `wehr-beton-1788-schalung-${WEHRLICHT.seeton}`; return m;
}
interface Zielstoff { achse: number; deck: number; flicken: Wehrziel['flicken'] }
/**
 * D1786: Seeseite und Rückseite altern verschieden. Vorn stehen Algen am Wasserstand und darunter, hinten liegt das grüne Band tiefer, wo die Strahlen spritzen, und
 * darunter ist der Beton ausgespült: gerundeter Zuschlag in dunklem Mörtel. `bruch`: 0 Beton, 1 Zuschlag, 2 Flussstein, 3 Moospolster. Auf Pfeilern und Stegkante hängt Moos in
 * Fransen herab, und an wenigen Stellen ist der Putz über alten Ziegelflicken abgeplatzt.
 */
function nachZielbild(s: { vertexShader: string; fragmentShader: string }, spiegel: number, { achse, deck, flicken }: Zielstoff) {
  const zahl = (v: number) => v.toFixed(3), setze = (a: string, b: string) => { if (!s.fragmentShader.includes(a)) throw new Error(`Wehrbeton: „${a}“ fehlt`); s.fragmentShader = s.fragmentShader.replace(a, b); };
  s.vertexShader = s.vertexShader.replace('varying vec3 vWehr, vWehrN;', 'varying vec3 vWehr, vWehrN; attribute float bruch; varying float vBruch;').replace('vWehrN = normal;', 'vWehrN = normal; vBruch = bruch;');
  setze('(.80+.36*gross)*(1.-.22*fuge)', '(.80+.36*gross)');
  // Die Fotokarte trägt Tafelfugen, die sich wie Blöcke lesen: dunkler als ihr Mittel wird nichts.
  setze('#include <map_fragment>', 'diffuseColor.rgb *= max(texture2D(map, vMapUv, 2.).rgb, vec3(0.273, 0.261, 0.230));'); // 0,94 × Mittel der Karte, ein Zugriff wie zuvor
  setze('varying vec3 vWehr, vWehrN;', `varying vec3 vWehr, vWehrN; varying float vBruch;
vec2 wehrKiesel(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.,k=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(float(x),float(y),float(z)),q=i+g; float n=dot(q,vec3(1.,57.,113.)); vec3 o=fract(sin(vec3(n,n+17.3,n+41.7))*43758.5453); float d=length(g+o*.8+.1-f); if(d<a){ b=a; a=d; k=o.x; } else if(d<b) b=d; } return vec2(b-a,k); }`);
  setze('float alge = smoothstep(.55+.5*gross,-.1,h)*smoothstep(-5.,-.4,h);', `float hinten = smoothstep(-.3,.9,vWehr.x-${achse.toFixed(2)}), moosig = step(2.5,vBruch), fluss = step(1.5,vBruch)*(1.-moosig), roh = clamp(vBruch,0.,1.)*(1.-fluss)*(1.-moosig);
        float alge = mix(smoothstep(.75+.7*gross,.02,h+.5*(wehrN(vec2(laengs*3.7,2.))-.5)), smoothstep(-.5+.7*gross,-1.2+.5*gross,h)*mix(.45,1.,smoothstep(-3.4,-1.9,h)), hinten)*(1.-fluss)*(1.-.75*roh);
        float gischt = hinten*smoothstep(-1.9,-3.2,h), schlamm = (1.-hinten)*(1.-steil)*smoothstep(-.25,-.9,h)*(1.-fluss)*(.5+.5*wehrN(vWehr.xz*2.7));
        { /* D1788: Ortbeton auf waagrechter Schalung. Bretter 14, 18 und 16 cm, dazwischen ein Grat, Stoss alle 3,5 m, Arbeitsfuge alle 1,12 m. Feines blendet in der Ferne aus. */
          float teil = mod(vWehr.y,.48), nr = floor(vWehr.y/.48)*3.+step(.14,teil)+step(.32,teil), kante = min(min(teil,.48-teil),min(abs(teil-.14),abs(teil-.32))), schal = steil*(1.-roh)*(1.-fluss), fern = 1.-smoothstep(.012,.04,fwidth(vWehr.y));
          float grat = (1.-smoothstep(.004,.013,kante))*fern*schal, stoss = (1.-smoothstep(.005,.014,abs(fract(laengs/3.5+wehrH(vec2(nr,3.)))-.5)*3.5))*fern*schal, fuge = (1.-smoothstep(.008,.030,abs(fract(vWehr.y/1.12)-.5)*1.12))*(1.-smoothstep(.03,.09,fwidth(vWehr.y)))*schal;
          diffuseColor.rgb *= .96*(1.+.04*(2.*wehrH(vec2(nr,7.))-1.)*schal)*(1.-.20*grat)*(1.-.25*stoss)*(1.-.40*fuge)*(.86+.28*wehrN(vec2(laengs*3.1,vWehr.y*2.7)));
          float sinter = smoothstep(.60,.80,wehrN(vec2(laengs*4.3+11.,vWehr.y*.22)))*smoothstep(.30,.75,wehrN(vec2(laengs*1.2,floor(vWehr.y/1.12)*1.7)))*smoothstep(.35,.75,wehrN(vec2(laengs*13.,vWehr.y*1.6)))*steil*(1.-roh)*(1.-fluss); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.45,.41), sinter*.62); }`);
  setze('wehrNass = clamp(max(lauf*.8, alge),0.,1.);', `if (vBruch > .02) { vec3 kp = vWehr*vec3(6.5,8.,6.5)+.55*vec3(wehrN(vWehr.zy*3.),wehrN(vWehr.xz*3.),wehrN(vWehr.yx*3.)); vec2 kies = wehrKiesel(kp), fein = wehrKiesel(kp*2.3+9.); float korn = max(smoothstep(.05,.30,kies.x)*step(.28,kies.y), .8*smoothstep(.06,.34,fein.x)); vec3 stein = mix(vec3(.15,.135,.112),vec3(.27,.25,.215),mix(fein.y,kies.y,step(.28,kies.y)))*(.72+.5*gross)*(.62+.55*smoothstep(.0,.6,kies.x));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.105,.094,.075),stein,korn), smoothstep(.02,.20,roh-.62*(wehrN(vec2(laengs*2.6,vWehr.y*2.2)+5.)*.7+wehrN(vec2(laengs*8.,vWehr.y*7.))*.3)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.20,.195,.175),vec3(.36,.34,.30),gross)*(1.-.35*moos), fluss); }
        float ziegel = 0., reihe = floor(vWehr.y/.083), zq = vWehr.z/.26+.5*mod(reihe,2.); vec3 zd;
        ${flicken.map(([x, y, z, b, hh]) => `zd = (vec3(vWehr.x,(reihe+.5)*.083,(floor(zq)+.5-.5*mod(reihe,2.))*.26)-vec3(${zahl(x)},${zahl(y)},${zahl(z)}))/vec3(.6,${zahl(hh)},${zahl(b)}); ziegel = max(ziegel, 1.-smoothstep(.70,.80,length(zd)+.9*(wehrH(vec2(floor(zq),reihe))-.5)*.7+.5*(wehrN(vWehr.zy*9.)-.5)));`).join('\n        ')}
        if (ziegel > .01) { vec2 zf = vec2(fract(zq)*.26,fract(vWehr.y/.083)*.083); float stein = smoothstep(.0,.012,min(min(zf.x,.26-zf.x),min(zf.y,.083-zf.y))-.004), zt = wehrH(vec2(floor(zq),reihe));
          vec3 rot = mix(vec3(.135,.058,.040),vec3(.225,.108,.070),zt)*(.75+.5*gross); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.17,.155,.13),rot,stein)*(1.-.5*alge), ziegel); }
        diffuseColor.rgb *= mix(mix(vec3(.74,.73,.71)*${WEHRLICHT.seeton.toFixed(3)},vec3(1.02,.98,.91),hinten), vec3(1.), fluss)*(1.-.30*steil*smoothstep(.52,.85,wehrN(vec2(laengs*.9+3.,vWehr.y*.21)))*(1.-fluss)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.75,1.7,1.6), roh*.75);
        float franse = wehrN(vec2(vWehr.x*2.1+vWehr.z*2.1,1.7))*.55+wehrN(vec2((vWehr.x-vWehr.z)*7.3,vWehr.y*.8))*.45, mooskopf = smoothstep(${zahl(deck)}-.06-1.15*franse*franse,${zahl(deck)}+.03-.80*franse*franse,vWehr.y)*(1.-fluss)*mix(.55,1.,steil); mooskopf = max(mooskopf, moosig); float polster = wehrN(vec2(vWehr.x+vWehr.y,vWehr.z+vWehr.y)*9.);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.045,.058,.016),vec3(.150,.165,.045),polster), mooskopf*.92);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.083,.052)*(.7+.6*gross), schlamm*.8); diffuseColor.rgb *= 1.-.30*gischt; wehrNass = clamp(max(max(lauf*.8, alge), gischt*.9)+.22*steil,0.,1.);`);
}
/** D1786: Wasser zwischen den Stämmen, nur auf der trockenen Seite. Fällt der See unter den Austritt, versiegt der Strahl. Ein Aufruf für alle Strahlen samt Gischt. */
/** `tief`: zweiter Durchgang nur für die Tiefe. Ohne ihn verdunkelt der Schattenpass das Wasser nach dem Holz dahinter und lässt dessen Kanten als helle Punktreihen stehen (D1788). */
function strahlstoff(spiegel: number, feldgrenzen: readonly [number, number], tief = false) {
  const uhr = { value: 0 }, m = new THREE.MeshStandardMaterial({ color: '#dfe4e2', roughness: .45, transparent: true, depthWrite: tief, colorWrite: !tief, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = s => {
    s.uniforms.wehrUhr = uhr; s.uniforms.wehrTiefe = { value: tief ? 1 : 0 }; s.uniforms.wehrPegel = { value: FLUTPEGEL }; s.uniforms.wehrOffen = { value: FELDOFFEN };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lauf; attribute vec4 zug; varying vec3 vLauf; varying vec2 vStrahl; varying float vFeldZ; varying float vBreit;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vLauf = lauf; vStrahl = uv; vFeldZ = position.z; vBreit = zug.w;
    // Jede Bahn steht quer zum Blick. Nebel bleibt aufrecht.
    { vec3 blick = cameraPosition-position, quer = cross(dot(zug.xyz,zug.xyz) > .01 ? zug.xyz : vec3(0.,1.,0.), blick); transformed += quer/max(length(quer),.001)*(uv.x-.5)*zug.w; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLauf; varying vec2 vStrahl; varying float vFeldZ; varying float vBreit; uniform float wehrOffen[3]; uniform float wehrUhr; uniform float wehrPegel[2]; uniform float wehrTiefe;${RAUSCHEN}`).replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      { float druck = smoothstep(.0,.55,${spiegel.toFixed(2)}-wehrPegel[1]-vLauf.x), quer = abs(vStrahl.x-.5)*2., a; druck *= 1.-smoothstep(.02,.20,vFeldZ > ${feldgrenzen[0].toFixed(2)} ? wehrOffen[0] : vFeldZ > ${feldgrenzen[1].toFixed(2)} ? wehrOffen[1] : wehrOffen[2]); if (druck < .01) discard;
        if (vLauf.y < .5) { // Das Muster hängt an der Flugzeit: Es läuft mit dem Wasser und streckt sich, je schneller es fällt.
          // Schleier (Art 0,25) lösen sich breit und dünn vom Holz, haben Löcher und lassen die Stämme durchscheinen.
          float w = vLauf.z, schl = step(.2,vLauf.y), rinn = step(.06,vLauf.y)*(1.-schl), t = vStrahl.y-wehrUhr, riss = wehrN(vec2(vStrahl.x*(1.+7.*vBreit)+vLauf.x*9.,t*2.3))*.6+wehrN(vec2(vStrahl.x*(3.+16.*vBreit)-vLauf.x*5.,t*5.7))*.4, faden = wehrN(vec2(vStrahl.x*(2.+11.*vBreit)+vStrahl.y*.1,t*4.))*.5+wehrN(vec2(vStrahl.x*(5.+30.*vBreit),t*9.))*.5;
          // Strahl (Art 0): oben schmal und klar, ab einem Drittel fasert er auf, unten breit, weiss und halb durchsichtig mit Lücken.
          // D1788: Nur der kräftige Strahl bleibt bis zum Boden dicht; Schleier (schl) und Rinnsal (rinn) behalten die alten Schwellen.
          float auf = mix(smoothstep(.22,.62,w+.16*(riss-.5)),w,schl), voll = (1.-schl)*(1.-rinn);
          a = smoothstep(mix(.02,mix(.42,.30,voll),auf),mix(.38,mix(.84,.70,voll),auf),faden+.16*(1.-quer))*(1.-smoothstep(.45,1.,quer+.55*(faden-.5)))*smoothstep(0.,mix(.16,.24,schl),w+.18*(faden-.35))*(1.-smoothstep(mix(.80,.94,voll),mix(1.,1.08,voll),w+.3*(faden-.5)))*smoothstep(mix(-.3,mix(.34,.20,voll),auf)+.08*schl,mix(.0,mix(.54,.42,voll),auf)+.14*schl,riss)*mix(mix(.58,.95,auf),.66,schl);
          // Rinnsal (Art 0,12): dünner Faden, der in Tropfen zerreisst.
          a *= 1.-rinn*(1.-.62*smoothstep(.34,.60,wehrN(vec2(vLauf.x*13.,t*11.))*.6+.4*riss));
          diffuseColor.rgb = mix(vec3(.30,.34,.34), vec3(.94), smoothstep(.36,.72,faden)*mix(mix(.10,1.,auf),.72*w+.12,schl)); }
        else if (vLauf.y < 1.5) { float n = wehrN(vec2(vStrahl.x*4.1+vLauf.z*9.,vStrahl.y*2.6-wehrUhr*1.3))*.6+wehrN(vec2(vStrahl.x*11.-vLauf.z*5.,vStrahl.y*7.-wehrUhr*2.6))*.4;
          a = smoothstep(.34,.78,n+.30*(1.-vStrahl.y)-.1)*(1.-smoothstep(.30,1.,quer+.35*vStrahl.y))*pow(1.-vStrahl.y,1.1)*smoothstep(0.,.08,vStrahl.y)*.85; }
        else { float n = wehrN(vec2(vStrahl.x*1.7+vLauf.z*7.,vStrahl.y*1.2-wehrUhr*.22))*.65+wehrN(vec2(vStrahl.x*4.3-vLauf.z*3.,vStrahl.y*3.1-wehrUhr*.47))*.35;
          a = smoothstep(.15,.80,n)*(1.-smoothstep(.15,1.,quer))*pow(1.-vStrahl.y,1.5)*smoothstep(0.,.16,vStrahl.y)*.72; }
        diffuseColor.a *= a*druck; if (wehrTiefe > .5 && (vLauf.y > .5 || diffuseColor.a < .55)) discard; }`)
      // Weisses Wasser streut das Licht vielfach und leuchtet deshalb auch auf der abgewandten Seite so hell wie der Himmel darüber.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n #if NUM_HEMI_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb*hemisphereLights[0].skyColor*.15;\n #endif');
    s.fragmentShader = daempfeGischt(s.fragmentShader);
  };
  m.customProgramCacheKey = () => 'wehr-strahl-1788-boden'; return { m, uhr };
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
      if (abs(vWehr.x-${f(bleche[0])})<.22 && vWehr.y>${f(bleche[1])} && vWehr.y<${f(bleche[2])} && vWehr.z>${f(bleche[3])} && vWehr.z<${f(bleche[4])}) diffuseColor.rgb *= ${f(WEHRLICHT.blech)}*mix(vec3(${f(1 + WEHRLICHT.blechwarm)}, 1., ${f(1 - WEHRLICHT.blechwarm)}), vec3(1., 1., 1.04), max(rost, frisch*.62));`;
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
function dachstoff(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ map: karte('roof_tiles_14-Diffuse', true), normalMap: karte('roof_tiles_14-nor_gl'), roughness: .8, color: new THREE.Color(1.35, 1.08, .95), side: THREE.DoubleSide }); }

export function Wehrbild({ bau, spiegel, achse = 0, huette }: { /** D1786: Beton und Stahl des Schieberhauses gehen in dieselben zwei Aufrufe. */ huette?: Wehrhuette; bau: Wehrbau | Wehrziel; spiegel: number; /** Lage der Achse in x, trennt Seeseite und Rückseite. */ achse?: number }) {
  const strahl = useMemo(() => ('strahlen' in bau ? { bild: strahlstoff(spiegel, bau.feldgrenzen), tief: strahlstoff(spiegel, bau.feldgrenzen, true) } : null), [bau, spiegel]);
  const gruppe = useMemo(() => {
    const g = new THREE.Group(); g.name = 'Wehrbau';
    for (const [name, geo, stoff] of [['Beton', 'steine' in bau ? mergeGeometries([bau.beton, bau.steine, ...(huette ? [huette.beton] : [])])! : bau.beton, betonstoff(spiegel, 'steine' in bau ? { achse, deck: bau.deck, flicken: bau.flicken } : undefined)], ['Stahl', huette ? mergeGeometries([bau.stahl, huette.stahl])! : bau.stahl, stahlstoff('steine' in bau, huette?.tuer, 'feldgrenzen' in bau ? [achse - .28, spiegel + .3, bau.deck, 2 * bau.feldgrenzen[1] - bau.feldgrenzen[0], 2 * bau.feldgrenzen[0] - bau.feldgrenzen[1]] : undefined)]] as const) { const n = new THREE.Mesh(geo, stoff); n.name = `Wehr ${name}`; n.castShadow = n.receiveShadow = true; n.matrixAutoUpdate = false; g.add(n); }
    if ('dach' in bau) { const n = new THREE.Mesh(bau.dach, dachstoff()); n.name = 'Wehr Dachstück'; n.castShadow = n.receiveShadow = true; g.add(n); }
    if (strahl && 'strahlen' in bau) { for (const [name, s] of [['Wehr Strahlen', strahl.bild], ['Wehr Strahlen Tiefe', strahl.tief]] as const) { const n = new THREE.Mesh(bau.strahlen, s.m); n.name = name; /* Nach dem Bachband, sonst malt es die Strahlen zu, die vor dem Wasser stehen. */ n.renderOrder = s === strahl.tief ? 3.5 : 3; n.matrixAutoUpdate = false; g.add(n); } }
    return g;
  }, [bau, spiegel, achse, strahl, huette]);
  const gruen = useMemo(() => ('bewuchs' in bau ? bewuchsnetze(bau.bewuchs) : []), [bau]);
  useEffect(() => () => { for (const n of gruen) n.dispose(); }, [gruen]);
  useSpielbild((_, dt) => {
    if (strahl) strahl.bild.uhr.value = strahl.tief.uhr.value = (strahl.bild.uhr.value + Math.min(dt, .1)) % 600;
    if ('dach' in bau) gruppe.getObjectByName('Wehr Dachstück')!.position.y = -Math.min(FLUTPEGEL[1], bau.dachsinkt);
  });
  useEffect(() => () => { for (const n of gruppe.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) { n.geometry.dispose(); n.material.map?.dispose(); n.material.normalMap?.dispose(); n.material.dispose(); } }, [gruppe]);
  return <><primitive object={gruppe} />{gruen.map(n => <primitive key={n.uuid} object={n} />)}</>;
}
