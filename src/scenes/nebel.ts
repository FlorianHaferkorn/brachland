/**
 * BRACHLAND — Nebel mit Auslauf und Höhendunst (D204, ADR-0012)
 *
 * three.js rechnet „linearen“ Nebel als `smoothstep(nah, fern, Tiefe)`. Bei `fern` ist also alles
 * zu 100 % Nebelfarbe, dahinter stand eine flache helle Wand: An der Felsflanke war jenseits von
 * rund 230 m (`nebelFern` von `zielbild`) keine einzige Kontur mehr (D203, Befund). Soulframe-Bilder
 * (Messlatte, ADR-0012) leben von der Staffelung: Kamm hinter Kamm, jeder heller und blasser.
 *
 * Zwei Änderungen, beide in denselben Shader-Bausteinen, die jedes Material mit `fog` ohnehin nimmt:
 *
 * 1. **Auslauf mit Decke.** `MAX · (1 − exp(−(t·k)^1,5))` mit `t = (Tiefe − nah) / (fern − nah)`,
 *    `k` so, dass bei t = 0,5 wie beim alten `smoothstep` rund 0,49 stehen — Nah- und Mittelbereich,
 *    an denen das Bildtor eingemessen ist, bleiben. Bei `fern` 80 % statt 100 %, und die Kurve
 *    erreicht nie mehr als `NEBEL_MAX` (90 %): Auch der fernste Kamm behält ein Zehntel seines Tons
 *    und steht als blasse Silhouette vor dem Himmel. Die erste Fassung (85 % bei `fern`, Decke
 *    100 %) liess an der Flanken-Kamera die Ebene jenseits 230 m weiter als Wand stehen (D204).
 * 2. **Höhendunst.** Was über der Kamera liegt, steht in dünnerem Dunst: Faktor bis auf `OBEN_REST`
 *    herab, mit `OBEN_SKALA` m Abfall. Täler bleiben voll, Kämme ragen heraus.
 *
 * `?nebel=alt` stellt das alte `smoothstep` zum Vergleich her.
 */
import { FLUT_AN, WEHRZIEL_AN } from '../world/echt.js';
import { STIMMUNGSORT, WEHRSTIMMUNG } from '../world/wehrstimmung.js';
import { FLUTPEGEL } from '../world/flutpegel.js';
import * as THREE from 'three';

/** Höchster Nebelanteil, auch im Unendlichen (vorher 1,0). */
export const NEBEL_MAX = 0.9;
/** Nebelanteil auf halbem Weg von `nah` nach `fern` — wie das alte `smoothstep` (0,5). */
export const NEBEL_BEI_HALB = 0.49;
/** Steilheit der Kurve, abgeleitet aus den beiden Werten oben. */
const K = 2 * Math.pow(-Math.log(1 - NEBEL_BEI_HALB / NEBEL_MAX), 1 / 1.5);
/** Dünnster Dunst hoch über der Kamera, als Anteil. */
export const OBEN_REST = 0.45;
/** Meter über der Kamera, auf denen der Dunst auf 1/e seines Abstands zu `OBEN_REST` abnimmt. */
export const OBEN_SKALA = 140;

const ALT: boolean = typeof location !== 'undefined' && new URLSearchParams(location.search).get('nebel') === 'alt';

/** Die Kurve auf der CPU — für den Test und für alle, die Nebel nachrechnen. */
export function nebelAnteil(tiefe: number, nah: number, fern: number, ueberKamera = 0): number {
  const t = Math.max(tiefe - nah, 0) / Math.max(fern - nah, 1);
  const f = NEBEL_MAX * (1 - Math.exp(-Math.pow(t * K, 1.5)));
  const ueber = Math.max(ueberKamera - 8, 0);
  return f * (OBEN_REST + (1 - OBEN_REST) * Math.exp(-ueber / OBEN_SKALA));
}

let eingehaengt = false;

/** D1367: Weltort für den Flutsaum. Figuren und Tiere (Skelettnetze) bekommen keinen: Sie kommen erst nach der Flut. */
const FLUTORT = /* glsl */ `
  vFlut = vec3( ( inverse( viewMatrix ) * mvPosition ).xz, 1.0 );
  #ifdef USE_SKINNING
    vFlut.z = 0.0;
  #endif
`;
/**
 * D1367: Was im Becken steht, trägt den Pegel als Rand: Stamm, Stein, Gras und Boden in gleicher Höhe. Dicht über dem Wasser ist alles nass,
 * eine Handbreit höher sitzt die dunkle Schmutzlinie vom höchsten Stand. Fällt das Wasser, bleibt darunter der Schlamm stehen.
 */
const FLUTWOLKE = /* glsl */ `
  float flutStreu( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  float flutWolke( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( flutStreu( i ), flutStreu( i + vec2( 1., 0. ) ), f.x ), mix( flutStreu( i + vec2( 0., 1. ) ), flutStreu( i + vec2( 1., 1. ) ), f.x ), f.y ); }
`;
const FLUTRAND = /* glsl */ `
  if ( vFlut.z > .5 && flutPegel[0] > 0. && vFlut.x > 915. && vFlut.x < 1088. && vFlut.y > 800. && vFlut.y < 990. ) {
    float flutHoch = vNebelWeltY - flutPegel[0];
    if ( flutHoch < .5 ) {
      float flutKante = .21 + .05 * sin( vFlut.x * 1.7 + vFlut.y * .9 ) + .035 * sin( vFlut.x * 5.3 - vFlut.y * 4.1 ), flutKorn = .5 + .25 * sin( vFlut.x * 11. + vNebelWeltY * 17. ) + .25 * sin( vFlut.y * 13. - vNebelWeltY * 9. );
      float flutSchmutz = 1. - smoothstep( flutKante - .07, flutKante, flutHoch ), flutNass = 1. - smoothstep( .05, .15, flutHoch + flutPegel[1] );
      float flutLinie = flutSchmutz * smoothstep( flutKante - .17, flutKante - .06, flutHoch ), flutTon = dot( gl_FragColor.rgb, vec3( .3, .59, .11 ) );
      // D1368: Frischer Schlick ist dunkel und nass, zuerst trocknen die Buckel.
      float flutFrei = smoothstep( .2, 1.2, flutPegel[1] ) * ( 1. - smoothstep( -.7, .05, flutHoch ) ), flutFleck = 0.;
      if ( flutFrei > 0. ) flutFleck = flutWolke( vFlut.xy * .37 ) * .55 + flutWolke( vFlut.xy * 1.6 ) * .3 + flutWolke( vFlut.xy * 7.3 ) * .15;
      gl_FragColor.rgb = mix( gl_FragColor.rgb, flutTon * mix( vec3( 1.16, .95, .66 ), vec3( 1.20, .92, .62 ), flutFrei ), flutSchmutz * mix( .55 + .25 * flutKorn, .86, flutFrei ) );
      gl_FragColor.rgb *= 1. - flutFrei * mix( .53, .16, smoothstep( .38, .66, flutFleck ) );
      gl_FragColor.rgb *= 1. - .26 * flutNass - .30 * flutLinie * ( 1. - flutNass );
    }
  }
`;

/**
 * D1788: Regen am Wehr. Nasses Laub und Gras ist dunkler und matter als trockenes, und der Regen dicht vor dem Auge hellt die Schatten auf.
 * Gilt nur bei Regen und nur um das Wehr; die allgemeine Stimmung bleibt. Tiere und Figuren sind ausgenommen (`vFlut.z`).
 */
const WEHRREGEN = /* glsl */ `
  if ( wehrStimmung[0] > 0. && vFlut.z > .5 ) {
    float wehrNah = wehrStimmung[0] * ( 1. - smoothstep( ${STIMMUNGSORT.voll.toFixed(1)}, ${STIMMUNGSORT.ende.toFixed(1)}, distance( vFlut.xy, vec2( ${STIMMUNGSORT.x.toFixed(1)}, ${STIMMUNGSORT.z.toFixed(1)} ) ) ) );
    float wehrTon = dot( gl_FragColor.rgb, vec3( .2126, .7152, .0722 ) ), wehrGruen = smoothstep( .04, .34, ( gl_FragColor.g - max( gl_FragColor.r * .92, gl_FragColor.b ) ) / max( gl_FragColor.g, 1e-3 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( vec3( wehrTon ), gl_FragColor.rgb, .60 ) * vec3( .70, .60, .50 ), wehrNah * wehrGruen );
    gl_FragColor.rgb += fogColor * ( .11 * wehrNah * exp( - wehrTon * 11. ) );
  }
`;

/** Einmal vor dem ersten Übersetzen eines Materials aufrufen (wie `haengeAgxLookEin`). */
export function haengeNebelEin(): void {
  if (eingehaengt || ALT) return;
  eingehaengt = true;
  const k = K.toFixed(6);
  // Das Feld selbst wandert in jedes Material (three.js kopiert nur eigene Objekte und einfache Listen), der Stand steht damit überall zugleich.
  if (FLUT_AN) for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) { s.uniforms.flutPegel = { value: FLUTPEGEL }; if (WEHRZIEL_AN) s.uniforms.wehrStimmung = { value: WEHRSTIMMUNG }; }
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vNebelWeltY;${FLUT_AN ? '\n  varying vec3 vFlut;' : ''}
#endif
`;
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vNebelWeltY = ( inverse( viewMatrix ) * mvPosition ).y;
${FLUT_AN ? FLUTORT : ''}#endif
`;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vNebelWeltY;${FLUT_AN ? '\n  varying vec3 vFlut;\n  uniform float flutPegel[2];\n' + (WEHRZIEL_AN ? '  uniform float wehrStimmung[1];\n' : '') + FLUTWOLKE : ''}
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float nebelT = max( vFogDepth - fogNear, 0.0 ) / max( fogFar - fogNear, 1.0 );
    float fogFactor = ${NEBEL_MAX.toFixed(3)} * ( 1.0 - exp( - pow( nebelT * ${k}, 1.5 ) ) );
    float nebelUeber = max( vNebelWeltY - cameraPosition.y - 8.0, 0.0 );
    fogFactor *= mix( ${OBEN_REST.toFixed(3)}, 1.0, exp( - nebelUeber / ${OBEN_SKALA.toFixed(1)} ) );
  #endif
${FLUT_AN ? FLUTRAND : ''}${WEHRZIEL_AN ? WEHRREGEN : ''}  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
}
