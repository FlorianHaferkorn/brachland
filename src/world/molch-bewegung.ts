/** D763: Der Myzelmolch als Gelenktier und seine Zuordnung von Kampfphase zu Clip. */
import { BufferAttribute, ShaderChunk, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type WebGLProgramParametersWithUniforms } from 'three';
import type { Kaempfer } from '../kampf/echtzeit.js';
import { TIERFEIN, baueGelenktier, type Gelenkart } from './gelenktier.js';

export const MOLCH_ALT: Gelenkart = {
  name: 'Myzelmolch', datei: '/creatures/myzelmolch-gelenk.glb', koerper: ['Koerper', 'Augen'],
  // `SCHRITT` aus `tools/tiere/molchbau.mjs`. Ab 14 m misst eine Kante der Nahstufe rund anderthalb Bildpunkte.
  schritt: .36, stand: { lang: .4, breit: .36 }, fernAb: 14,
};
/**
 * D842: Körper und Fächer am Zielbild vermessen, gebackene Karten, nur hinter `?tierfein=1`. D1001: eigene Gänge aus `GANG` in
 * `tools/tiere/molchclips.mjs`. Krank schleppt er sich mit schleifendem Bauch und steht lauernd, gereinigt schüttelt er die Reste ab
 * und schreitet frei. Der zweite Eintrag je Gang hebt die Kürzung langsamer Schritte aus `gelenktier.ts` auf: Bei 80 kg wären kurze, hastige Schritte falsch.
 */
const SCHREITEN = { clip: 'Schreiten', weite: .62 }, SCHLEPPEN = { clip: 'Schleppen', weite: .50 };
export const MOLCH_FEIN: Gelenkart = { ...MOLCH_ALT, datei: '/creatures/myzelmolch-fein.glb', stoff: v => molchStoff(v),
  gaenge: { krank: [{ ...SCHLEPPEN, ab: 0 }], gesund: [{ ...SCHREITEN, ab: 0 }, { ...SCHREITEN, ab: .2 }], rueck: { clip: 'Rueckwaerts', ab: 0, weite: .30 } },
  // Ein Salamander hat einen kurzen, steifen Hals: Zum Umsehen biegt sich die Brust mit.
  lauer: 'Lauern', erwacht: 'Schuetteln', hals: ['Brust', 'Hals', 'Kopf'],
  laeufe: ['vl', 'vr', 'hl', 'hr'].map(b => ({ gelenke: ['Ober_' + b, 'Unter_' + b], fuss: 'Fuss_' + b, pfote: 'Fuss_' + b })) };
/**
 * D1001: Schwimmen. Unter der Last taucht der Molch bis zum Rücken ein, die Beine liegen an, der Schwanz treibt. Der Clip läuft als `tat`
 * von `zeichne`, seine Zeit folgt dem Weg; `hoehe` ersetzt die Bodenhöhe. Angeschlossen wird er in der Region, sobald Tiere ins Wasser gehen.
 */
export const MOLCH_SCHWIMMT = { clip: 'Schwimmen', weite: .85, /** Ab dieser Wassertiefe (m) trägt ihn das Wasser. */ ab: .34, /** So tief liegt sein Bauch unter dem Spiegel. */ tiefgang: .33 } as const;
export const molchImWasser = (spiegel: number, grund: number, skala = 1): { schwimmt: boolean; hoehe: number } => {
  const schwimmt = spiegel - grund > MOLCH_SCHWIMMT.ab * skala; return { schwimmt, hoehe: schwimmt ? spiegel - MOLCH_SCHWIMMT.tiefgang * skala : grund };
};
/** Hängt einen Eingriff an das Programm eines Materials an; frühere Eingriffe laufen zuerst, der Schlüssel trägt alle Namen. */
function greifEin(m: MeshStandardMaterial, name: string, tun: (s: WebGLProgramParametersWithUniforms) => void) {
  const zuvor = m.onBeforeCompile, schluessel = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (s, r) { zuvor.call(this, s, r); tun(s); };
  m.customProgramCacheKey = () => `${schluessel}|${name}`; m.needsUpdate = true;
}
/**
 * D1008: Nasse Haut spiegelt den Himmel. Das Umgebungslicht des Spiels ist ein Halbkugellicht, und das gibt in three nur Streulicht: Schwarz bekam
 * ausser dem Sonnenfleck keinen Glanz. Hier liest der Glanz dieselben beiden Farben, oben Himmel, unten Boden, in der Spiegelrichtung ab. Keine Karte, kein Durchgang.
 */
export function nasseHaut(vorlage: Object3D, staerke = 1) {
  for (const n of ['Koerper', 'Augen', 'Befall']) {
    const m = (vorlage.getObjectByName(n) as Mesh | undefined)?.material as MeshStandardMaterial | undefined; if (!m || m.userData.nass) continue; m.userData.nass = true;
    greifEin(m, 'molch-nass' + staerke, s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#if NUM_HEMI_LIGHTS > 0
  radiance += ${(staerke / Math.PI).toFixed(4)} * mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, smoothstep( - .3, .4, dot( reflect( - geometryViewDir, geometryNormal ), hemisphereLights[ 0 ].direction ) ) );
#endif
#include <lights_fragment_end>`); });
  }
}
/**
 * D1006: Am Saum sind die Häute fast klar. Zwischen den Adern scheint durch, was dahinter liegt, um so weniger, je flacher man hindurchsieht (längerer Weg
 * in der Haut); Adern, Saumkante und Glanz bleiben stehen. `staerke` ist der Anteil, der senkrecht hindurchgeht. Ein einziger Durchgang: Die Dreiecke sind von innen nach
 * aussen sortiert und schreiben Tiefe. Ebenso läuft der Mantel (`mantel`, D1007) am Rand in Fasern aus. Von links, wo der Befall sitzt, stimmt die Folge; von der anderen Seite fehlt hinter einer klaren Stelle die nächste Haut.
 */
export function klareHaeute(vorlage: Object3D, staerke = .5) {
  const o = vorlage.getObjectByName('Befall') as Mesh | undefined, m = o?.material as MeshStandardMaterial | undefined, haut = m?.userData.haut as [number, number] | undefined, mantel = m?.userData.mantel as [number, number] | undefined;
  if (!o || !m || !haut || !mantel || m.userData.klar) return; m.userData.klar = true;
  const g = o.geometry, alt = g.index!.array, P = g.attributes.position, n = alt.length / 3, tief = Float32Array.from({ length: n }, (_, i) => P.getX(alt[i * 3]) + P.getX(alt[i * 3 + 1]) + P.getX(alt[i * 3 + 2]));
  const folge = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => tief[b] - tief[a]), neu = alt.slice(); folge.forEach((d, i) => { for (let k = 0; k < 3; k++) neu[i * 3 + k] = alt[d * 3 + k]; });
  g.setIndex(new BufferAttribute(neu, 1)); m.transparent = true; m.depthWrite = true; m.forceSinglePass = true;
  greifEin(m, 'molch-klar' + staerke, s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{
  float klarT = ( vMapUv.y - ${haut[0].toFixed(6)} ) / ${(haut[1] - haut[0]).toFixed(6)};
  if ( klarT > 0. && klarT < 1. ) {
    float klar = ${staerke.toFixed(3)} * smoothstep( .30, .80, klarT ) * ( 1. - smoothstep( .925, .95, klarT ) ) * ( 1. - smoothstep( .195, .26, sampledDiffuseColor.g ) );
    float deckt = max( .1, 1. - pow( klar, 1. / max( .3, abs( dot( geometryNormal, geometryViewDir ) ) ) ) );
    diffuseColor.a *= deckt; outgoingLight += totalSpecular * ( 1. / deckt - 1. );
  }
  // Der Mantel läuft am Rand in seine Fasern aus, statt als Kante auf der Haut zu enden.
  float mantelT = ( vMapUv.y - ${mantel[0].toFixed(6)} ) / ${(mantel[1] - mantel[0]).toFixed(6)};
  if ( mantelT > 0. && mantelT < 1. ) {
    diffuseColor.a *= 1. - smoothstep( .60, .92, mantelT ) * ( 1. - smoothstep( .05, .14, sampledDiffuseColor.g ) * ( 1. - smoothstep( .88, .99, mantelT ) ) );
    if ( diffuseColor.a < .03 ) discard;
  }
}
#include <opaque_fragment>`); });
}
/**
 * D1005: Dünne Häute lassen Licht durch. Trifft die Sonne die abgewandte Seite, scheint ein Teil gelblich hindurch, am Saum mehr als an der
 * Wurzel; andere Häute und Häuser werfen weiter Schatten darauf. Kein zweiter Durchgang, je Lampe ein Skalarprodukt mehr. Wo in der Karte die
 * Häute liegen, steht in der Datei (`haut`). Aufrufen, bevor das Tier das erste Mal gezeichnet wird.
 */
export function haeuteDurchlicht(vorlage: Object3D, staerke = .8) {
  const m = (vorlage.getObjectByName('Befall') as Mesh | undefined)?.material as MeshStandardMaterial | undefined, haut = m?.userData.haut as [number, number] | undefined;
  if (!m || !haut || m.userData.durchlicht) return; m.userData.durchlicht = true;
  greifEin(m, 'molch-haut' + staerke, s => {
    s.uniforms.uHaut = { value: new Vector3(haut[0], haut[1], staerke) };
    // Der Versatz gegen Schattenflecken geht immer zur Sonne hin, sonst verschattet sich eine Haut auf der Rückseite selbst.
    s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', () => ShaderChunk.shadowmap_vertex.replace('vec4 shadowWorldPosition;', `vec4 shadowWorldPosition;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( dot( shadowWorldNormal, vec3( directionalShadowMatrix[ 0 ][ 0 ][ 2 ], directionalShadowMatrix[ 0 ][ 1 ][ 2 ], directionalShadowMatrix[ 0 ][ 2 ][ 2 ] ) ) > 0. ) shadowWorldNormal = - shadowWorldNormal;
#endif`));
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
uniform vec3 uHaut;
vec3 hautFarbe = vec3( 0. );
void hautlicht( const in IncidentLight licht, const in vec3 ort, const in vec3 n, const in vec3 blick, const in vec3 lack, const in PhysicalMaterial stoff, inout ReflectedLight aus ) {
  RE_Direct_Physical( licht, ort, n, blick, lack, stoff, aus );
  aus.directDiffuse += saturate( - dot( n, licht.direction ) ) * licht.color * hautFarbe * BRDF_Lambert( stoff.diffuseContribution );
}
#undef RE_Direct
#define RE_Direct hautlicht`).replace('#include <lights_fragment_begin>', () => `float hautT = ( vMapUv.y - uHaut.x ) / ( uHaut.y - uHaut.x );
if ( hautT > 0. && hautT < 1. ) hautFarbe = uHaut.z * smoothstep( .05, .8, hautT ) * mix( vec3( 1., .74, .34 ), vec3( 1., .92, .72 ), hautT );
` + ShaderChunk.lights_fragment_begin.replace('dot(geometryNormal, directLight.direction) > 0.0', 'hautFarbe.r > 0. || dot(geometryNormal, directLight.direction) > 0.0'));
  });
}
/** Alles, was die Haut des Molchs über das Standardmaterial hinaus braucht. Gedacht für das Feld `stoff` in `gelenktier.ts`, einmal je Vorlage vor dem ersten Bild. */
export const molchStoff = (vorlage: Object3D, nass = 1, durch = .8, klar = .5) => { if (nass) nasseHaut(vorlage, nass); if (durch) haeuteDurchlicht(vorlage, durch); if (klar) klareHaeute(vorlage, klar); };
export const MOLCH = TIERFEIN ? MOLCH_FEIN : MOLCH_ALT;
export type Molchtat = 'Attack' | 'Idle_HitReact_Left' | 'Idle_HitReact_Right' | 'Death';
/** Bilder des Angriffs in Anteilen: bis hier holt er aus, bis hier schnappt er zu (`CLIPS.Attack`). */
const SCHNAPPEN = { scheitel: .36 / .92, durchzug: .5 / .92 };

/** Clip und Zeitanteil nach der Phase des Kampfes. Die Regel führt, der Clip folgt ihr. */
export function molchTat(g: Pick<Kaempfer, 'phase' | 'zeit' | 'schlag' | 'ausgang'>, seite: 'Left' | 'Right'): [Molchtat | undefined, number] {
  const s = g.schlag, { scheitel, durchzug } = SCHNAPPEN, anteil = (d: number) => Math.min(1, g.zeit / Math.max(.001, d));
  if (g.phase === 'vorlauf') return ['Attack', scheitel * anteil(s.vorlauf)];
  if (g.phase === 'aktiv') return ['Attack', scheitel + (durchzug - scheitel) * anteil(s.aktiv)];
  if (g.phase === 'erholung') return ['Attack', durchzug + (1 - durchzug) * anteil(s.erholung)];
  if (g.phase === 'zucken') return [`Idle_HitReact_${seite}`, anteil(.55)];
  // Betäubt hält er die Trefferpose und schwankt darin.
  if (g.phase === 'betaeubt') return [`Idle_HitReact_${seite}`, .3 + .08 * Math.sin(g.zeit * 7)];
  if (g.phase === 'gefallen' && !g.ausgang) return ['Death', anteil(1.6)];
  return [undefined, 0];
}

export const baueMolch = (vorlage: Parameters<typeof baueGelenktier>[1], hoeheAn: Parameters<typeof baueGelenktier>[2], befallen = true, art = MOLCH) =>
  baueGelenktier(art, vorlage, hoeheAn, befallen);
