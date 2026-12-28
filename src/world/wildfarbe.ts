/** D1724 · Reflexionsfarben für Birke und Streu. Keine eigene Lichtquelle. */
import wild from '../../content/wildwuchs.json';
import { kartenMaterial } from './efeukarten.js';
import { WILDWUCHS4_AN } from './wildwuchs.js';

const f = wild.farbe3;
const rgb = (farbe: number[]) => `vec3(${farbe.map(k => k.toFixed(4)).join(',')})`;

/** Wie im Bestand liefert die Laubbaumkarte Albedo, Relief und Rauheit.
 * Nur den Farbton der Birke übertragen. Risse folgen dem Relief auch
 * jenseits der Auflösung der Korkporen. Der Stammfuß schuppt ungleich ab.
 * rHoehe liegt bereits in Weltmetern vor dem Wind vor. */
export const WILDBIRKE_GLSL = /* glsl */ `
      float grauwert = dot(rindeScan.rgb, vec3(.2126,.7152,.0722));
      float kork = smoothstep(.08,.38,grauwert*.75 + rindeScan.a*.25);
      float riss = 1.-smoothstep(.15,.43,rindeScan.a);
      float schwarz = 1.-smoothstep(${f.borkeM[0].toFixed(3)},${f.borkeM[1].toFixed(3)},
        rHoehe + .82*(rindeScan.a-.5) + .28*(moosPolster-.5));
      vec3 birke = mix(${rgb(f.grau)},${rgb(f.kork)},kork);
      birke = mix(birke,${rgb(f.borke)}*(.6+.8*rindeScan.a),max(schwarz,riss));
      holzFarbe = mix(birke,uRindeMoos*(.50+1.7*rindeScan.a),moos);`;

/** D1724 · Der Fernatlas trägt keine Holzmaske. tools/baumbau.py
 * (impostor_material) hellt nur die Rinde per SCREEN auf. In linearem
 * RGB gilt damit Atlas = Sockel + (1 − Sockel) × Rinde. Der Blaukanal
 * trennt diesen Sockel vom Laub. Der weiche Rand für gemischte Mip-Texel
 * und die mittlere Reliefhöhe 0,5 als Ersatz für den fehlenden Höhenkanal
 * sind Setzungen. Jede Ansicht vor der Winkelmischung behandeln. */
export const WILDBIRKE_FERN_GLSL = /* glsl */ `
varying float vBirkenHoehe;
vec3 birkenAtlas(vec3 farbe) {
  const vec3 sockel = .68 * vec3(.61,.58,.52);
  float holz = smoothstep(.08, sockel.b, farbe.b);
  vec3 rinde = max(vec3(0.), (farbe-sockel)/(1.-sockel));
  float grau = dot(rinde, vec3(.2126,.7152,.0722));
  float kork = smoothstep(.08,.38,grau*.75 + .5*.25);
  vec3 schale = mix(${rgb(f.grau)},${rgb(f.kork)},kork);
  float hoehe = smoothstep(${f.borkeM[0].toFixed(3)},${f.borkeM[1].toFixed(3)},vBirkenHoehe);
  return mix(farbe, mix(${rgb(f.borke)},schale,hoehe), holz);
}
`;

/** Die Laubpalette aus tools/streukarten.py ist im Atlas bereits mit 0,55
 * gewichtet. Nur die gegenseitige Abschattung der Lagen hinzunehmen.
 * Der Mindestwert für altes Laub aus D742 gilt vor der Beleuchtung.
 * Zwei versetzte Faltungen und die Helligkeit des einzelnen Blatts lösen
 * den Kartenrand auf. Weder weitere Texturen noch zusätzliche Geometrie. */
export function wildstreuMaterial() {
  const m = kartenMaterial('streu', f.streuTiefe);
  const streu = wild.streu4;
  const karte = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    karte.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vStreuSaat;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vStreuSaat = fract(dot(instanceMatrix[3].xz, vec2(.373,.519)));
        #else
          vStreuSaat = 0.;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vStreuSaat;')
      .replace('#include <alphatest_fragment>', /* glsl */ `
        // Nominale Kartengröße 1 × 1 m je Viertel des Atlas.
        vec2 ort = fract(vMapUv*2.)-.5;
        vec2 falte = abs(fract(vec2(ort.x*3.+ort.y,ort.y*5.-ort.x*2.)+vStreuSaat)-.5)-.25;
        float abstand = length(ort) + dot(falte,vec2(.31,.18));
        float rand = smoothstep(${(f.streuRandM-f.saumBreiteM).toFixed(3)},${f.streuRandM.toFixed(3)},abstand);
        float blatt = smoothstep(.03,.24,diffuseColor.g);
        diffuseColor.a *= 1.-rand*(.96-.42*blatt);
        #include <alphatest_fragment>
      `)
      .replace('#include <lights_physical_fragment>', /* glsl */ `
        diffuseColor.rgb = max(diffuseColor.rgb, ${rgb(f.altlaub)});
${WILDWUCHS4_AN ? `        // Die linke untere Kachel trägt Kies und Moos. Nur
        // organische Streu über ihre Helligkeit auf Braun bis Ocker abbilden.
        if (vMapUv.y > .5 || vMapUv.x > .5) {
          float laubwert = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          diffuseColor.rgb = mix(${rgb(streu.braun)},${rgb(streu.ocker)},smoothstep(.025,.19,laubwert));
          roughnessFactor = ${streu.rauheit.toFixed(3)};
        }` : ''}
        #include <lights_physical_fragment>
      `);
  };
  m.customProgramCacheKey = () => schluessel + (WILDWUCHS4_AN ? '-wild4' : '-wild');
  return m;
}
