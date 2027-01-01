/** D1369: Der Wurzelkeiler mit Skelett, im Kampf mit `?tierfein=1`, in der freien Welt erst mit `&tiergang=1` dazu (D1815). Weite aus `SCHRITT` in `tools/tiere/keilerclips.mjs` (Muybridge, Tafel 674). */
import { TIERGANG_AN, type Gelenkart } from './gelenktier.js';

/** Beide Ketten haben zwei Glieder; der Ort am Boden ist die Sohle der Klauen. */
export const KEILERLAEUFE = ['L', 'R'].flatMap(s => ['Front', 'Back'].map(v => ({ gelenke: [v + 'UpperLeg' + s, v + 'LowerLeg' + s], fuss: 'IK' + v + 'Leg' + s, pfote: v + 'LowerLeg' + s + '_Sohle' })));

export const KEILER_FEIN: Gelenkart = {
  name: 'Wurzelkeiler', datei: '/creatures/wurzelkeiler-fein.glb', koerper: ['Fell', 'Haare', 'Glanz'],
  ohneKampf: true, schritt: .94, stand: { lang: .33, breit: .15 }, fernAb: 14,
  // D1815: Der Keiler hält die Läufe am Ort und biegt sich wie Wolf und Molch.
  ...(TIERGANG_AN ? { laeufe: KEILERLAEUFE } : {}),
  biegt: { becken: 'Body', sitz: 'Back', ruecken: ['Torso', 'Torso2', 'Torso3'], hals: ['Neck1', 'Neck2', 'Neck3'], schwanz: ['Tail1', 'Tail2'], vorn: ['IKFrontLegL', 'IKFrontLegR'], hinten: ['IKBackLegL', 'IKBackLegR'] },
};
