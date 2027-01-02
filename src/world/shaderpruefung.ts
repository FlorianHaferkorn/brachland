/**
 * BRACHLAND — Fehlerprüfung der Shader, eine Stelle für alle Leinwände (D1806).
 *
 * three.js fragt nach dem Übersetzen jedes Programms drei Protokolle beim Grafiktreiber ab. Das braucht nur, wer Shader schreibt.
 * `?shaderpruefung=0` lässt es im ausgelieferten Bau weg. Vorgabe ist an. In Entwicklung und Tests bleibt die Prüfung immer an.
 * Messläufe, die nach Shaderfehlern suchen, dürfen `?shaderpruefung=0` nicht setzen. Ohne die Prüfung fehlt nur die Meldung,
 * ein kaputter Shader bleibt so oder so schwarz.
 */
export const pruefungAn = (ausgeliefert: boolean, adresse: string) => !ausgeliefert || new URLSearchParams(adresse).get('shaderpruefung') !== '0';

export const SHADERPRUEFUNG_AN = pruefungAn((import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD === true, typeof location === 'undefined' ? '' : location.search);

/** Für `gl={{ ...glPruefung(), … }}` an jedem `<Canvas>`. fiber setzt den Wert vor dem ersten Bild. Ist die Prüfung an, bleibt alles wie in three.js vorgegeben. */
export const glPruefung = (an = SHADERPRUEFUNG_AN): object => an ? {} : { 'debug-checkShaderErrors': false };
