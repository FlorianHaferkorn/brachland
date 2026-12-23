/**
 * BRACHLAND — Schatten bis an die Sohle (D1060)
 *
 * Unter den Figuren fehlte der Schatten der Beine, sie wirkten schwebend. Zwei Ursachen, die nur zusammen verschwinden:
 * - Die Schattenkarte deckt ±250 m mit 24 cm je Bildpunkt. Ein 12 bis 15 cm breites Bein trifft oft keine Pixelmitte. Figuren
 *   (Netze mit Skelett) werden deshalb nur in der Karte quer zum Licht um `dicke` verbreitert. Ihr Schatten ist damit
 *   breiter als in Wirklichkeit (benannte Abweichung nach D398).
 * - Der Tiefenversatz der Karte (0,56 m, gegen Selbstschatten des Geländes) lässt alles aus, was näher am Boden ist. Figuren
 *   schreiben ihre Tiefe deshalb um `wurf` näher ans Licht. Gelände und Wände behalten ihren Versatz untereinander.
 *   `empfang` nimmt das für den Schatten auf der Figur selbst teilweise zurück.
 * Kein weiterer Durchgang, keine weitere Textur. `?figurschatten=dicke,wurf,empfang` in Metern, `?figurschatten=0` zeigt den alten Stand.
 */
import { ShaderChunk, ShaderLib } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

export interface Figurschatten { dicke: number; wurf: number; empfang: number }
export const FIGURSCHATTEN: Figurschatten = { dicke: .12, wurf: .5, empfang: .25 };

/** Der Wurf bleibt unter dem Tiefenversatz der Karte: Sonst fiele der Schatten auf Boden, der vor der Figur zur Sonne hin liegt. */
export function liesFigurschatten(roh: string | null, versatz: number, vorgabe = FIGURSCHATTEN): Figurschatten {
  if (roh === null) return vorgabe;
  const [dicke = 0, wurf = 0, empfang = 0] = roh.split(',').map(t => { const n = Number(t); return n >= 0 && n <= 1 ? n : 0; });
  return { dicke: Math.min(dicke, .3), wurf: Math.min(wurf, Math.max(0, versatz - .04)), empfang };
}

const WURF_STELLE = '#include <project_vertex>';
const EMPFANG_STELLE = 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;';

/** Vor dem ersten Material aufrufen. `tiefe` = Länge des Schattenraums in Metern (Fern- minus Nahebene des Sonnenlichts, orthografisch). */
export function haengeFigurschattenEin(tiefe: number, versatz: number, wahl = liesFigurschatten(ORTSPARAMETER.get('figurschatten'), versatz)): void {
  if (!wahl.dicke && !wahl.wurf) return;
  // `ShaderLib.depth` zeichnet hier nur Schattenkarten; ohne Skelett bleibt das Programm unverändert.
  // Die Sichtachsen der Sonnenkamera sind in Metern, deshalb gilt `dicke` unabhängig von der Skalierung des Netzes.
  ShaderLib.depth.vertexShader = ShaderLib.depth.vertexShader.replace(WURF_STELLE, `${WURF_STELLE}
#ifdef USE_SKINNING
	vec3 figurNormale = ( bindMatrixInverse * ( skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW ) * bindMatrix * vec4( normal, 0.0 ) ).xyz;
	figurNormale = ( modelViewMatrix * vec4( figurNormale, 0.0 ) ).xyz;
	gl_Position.xy += ${wahl.dicke.toFixed(4)} * figurNormale.xy / max( length( figurNormale ), 1e-6 ) * vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] );
	gl_Position.z -= ${(2 * wahl.wurf / tiefe).toFixed(8)} * gl_Position.w;
#endif
`);
  ShaderChunk.shadowmap_vertex = ShaderChunk.shadowmap_vertex.replace(EMPFANG_STELLE,
    `${EMPFANG_STELLE}\n#ifdef USE_SKINNING\n\t\t\tvDirectionalShadowCoord[ i ].z -= ${(wahl.empfang / tiefe).toFixed(8)} * vDirectionalShadowCoord[ i ].w;\n#endif\n`);
}
