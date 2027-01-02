/**
 * BRACHLAND — Licht am Betonwehr bei Regen (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Nach der M1-Messung: Der Himmel war zu hell, die Dinge halb so hell wie im Zielbild. Darum mehr Halbkugellicht mit etwas weniger Grün,
 * Himmel, Dunst und Fernwald dunkler, der gespiegelte Zenit heller (bei geschlossener Decke rund dreimal so hell wie der Horizont, CIE).
 * Bei tiefer Sonne hebt sich beides weiter an: das Auge gewöhnt sich ans Dämmerlicht (Abweichung von der Physik, benannt im Ledger).
 * Alles an dieser einen Stelle: je Bild gemerkt und vor dem nächsten zurückgesetzt, sonst schaukelt es sich auf. Kein neues Licht, kein neues Programm.
 */
import * as THREE from 'three';
import { WEHRZIEL_AN } from './echt.js';
import { SPIEGELHIMMEL } from './regenlicht.js';

/** Faktoren bei voller Wehrstimmung. `halb`/`himmel` ab 20° Sonnenhöhe, `…Tief` ab 6° abwärts; `warm` auf Rot/Blau, `gruen` auf das Grün des Halbkugellichts, `blau` auf das Blau seines Lichts von oben (bei jeder Sonnenhöhe gleich);
 * `glanz` auf den gespiegelten Zenit (Horizont und Dunst folgen `himmel`); `blech` auf die Grundfarbe der Schützbleche (Stoff, nicht Licht), `blechwarm` wärmt darauf nur den Lack (Rot hoch, Blau runter, gegen das blaue Himmelslicht; der Rost bekommt dafür 4 % mehr Blau); `seeton` auf den Betonton der Seeseite; `wasser` auf die Farbe von Strahlen und Gischt. */
export const WEHRLICHT = { halb: 2.4, halbTief: 5, himmel: .65, himmelTief: .95, warm: 1, gruen: .93, blau: 1.15, glanz: 1.6, blech: 2.6, blechwarm: .2, seeton: 1.22, wasser: .45 };

/** Halbkugel- und Himmelsfaktor zur Sonnenhöhe in Grad, zwischen 6° und 20° weich. */
export function wehrwerte(hoehe: number, werte: Readonly<typeof WEHRLICHT> = WEHRLICHT): { halb: number; himmel: number } {
  const t = Math.max(0, Math.min(1, (hoehe - 6) / 14)), s = t * t * (3 - 2 * t);
  return { halb: werte.halbTief + (werte.halb - werte.halbTief) * s, himmel: werte.himmelTief + (werte.himmel - werte.himmelTief) * s };
}

/** Weisses Wasser am Wehr bei Regen dunkler. `wehrStimmung` erklärt `scenes/nebel.ts` in jedem Nebelmaterial; ohne `wehrziel=1` bleibt der Schattierer, wie er war. */
export const daempfeGischt = (bildpunkt: string): string => !WEHRZIEL_AN ? bildpunkt : bildpunkt.replace('#include <alphamap_fragment>',
  `#ifdef USE_FOG\n  diffuseColor.rgb *= mix(1.0, ${WEHRLICHT.wasser.toFixed(3)}, wehrStimmung[0]);\n#endif\n#include <alphamap_fragment>`);

export function baueWehrlicht(werte: Readonly<typeof WEHRLICHT> = WEHRLICHT) {
  const zurueck: (() => void)[] = [];
  const faerbe = (c: unknown, r: number, g = r, b = r) => { if (!(c instanceof THREE.Color)) return; const alt = c.clone(); zurueck.push(() => c.copy(alt)); c.r *= r; c.g *= g; c.b *= b; };
  /** Stellt den Stand vor dem letzten `setze` her. Zu Beginn jedes Bilds, bevor jemand anderes am Licht dreht. */
  const loese = () => { while (zurueck.length) zurueck.pop()!(); };
  return {
    loese,
    /** `anteil`: Wehrstimmung 0…1, `hoehe`: Sonnenhöhe in Grad. Gibt den Faktor für die Himmelskugel zurück. */
    setze(anteil: number, hoehe: number, halb: THREE.HemisphereLight | null, nebel: THREE.Scene['fog'], fern: THREE.ShaderMaterial['uniforms']): number {
      loese();
      const w = wehrwerte(hoehe, werte);
      if (!(anteil > 0)) return w.himmel;
      const mal = (ziel: number) => 1 + (ziel - 1) * anteil;
      if (halb) {
        const stark = halb.intensity, warm = werte.warm ** (anteil / 2);
        zurueck.push(() => { halb.intensity = stark; });
        halb.intensity = stark * mal(w.halb);
        faerbe(halb.color, warm, mal(werte.gruen), mal(werte.blau) / warm); faerbe(halb.groundColor, warm, mal(werte.gruen), 1 / warm);
      }
      for (const c of [nebel?.color, fern.uFernDunst?.value, fern.uFernUmfeld?.value, SPIEGELHIMMEL.horizont]) faerbe(c, mal(w.himmel));
      faerbe(SPIEGELHIMMEL.zenit, mal(werte.glanz));
      return w.himmel;
    },
  };
}
