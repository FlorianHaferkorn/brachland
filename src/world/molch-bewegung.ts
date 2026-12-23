/** D763: Der Myzelmolch als Gelenktier und seine Zuordnung von Kampfphase zu Clip. */
import { ShaderChunk, Vector3, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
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
export const MOLCH_FEIN: Gelenkart = { ...MOLCH_ALT, datei: '/creatures/myzelmolch-fein.glb',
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
/**
 * D1005: Dünne Häute lassen Licht durch. Trifft die Sonne die abgewandte Seite, scheint ein Teil gelblich hindurch, am Saum mehr als an der
 * Wurzel; andere Häute und Häuser werfen weiter Schatten darauf. Kein zweiter Durchgang, je Lampe ein Skalarprodukt mehr. Wo in der Karte die
 * Häute liegen, steht in der Datei (`haut`). Aufrufen, bevor das Tier das erste Mal gezeichnet wird.
 */
export function haeuteDurchlicht(vorlage: Object3D, staerke = .8) {
  const m = (vorlage.getObjectByName('Befall') as Mesh | undefined)?.material as MeshStandardMaterial | undefined, haut = m?.userData.haut as [number, number] | undefined;
  if (!m || !haut || m.userData.durchlicht) return; m.userData.durchlicht = true;
  m.onBeforeCompile = s => {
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
  };
  m.customProgramCacheKey = () => 'molch-haut'; m.needsUpdate = true;
}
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
