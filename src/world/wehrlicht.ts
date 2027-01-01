/**
 * BRACHLAND — Licht am Betonwehr bei Regen (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Nach der M1-Messung: Der Himmel war zu hell, die Dinge halb so hell wie im Zielbild. Darum mehr Halbkugellicht, etwas wärmer, und Himmel,
 * Dunst, Fernwald und Spiegelhimmel dunkler. Alles an dieser einen Stelle: je Bild gemerkt und vor dem nächsten zurückgesetzt, sonst schaukelt
 * es sich auf. Kein neues Licht, kein neues Programm.
 */
import * as THREE from 'three';
import { SPIEGELHIMMEL } from './regenlicht.js';

/** Halbkugellicht mal `halb`, sein Rot/Blau mal `warm`; Himmel und Dunst im linearen Licht mal `himmel`. Gilt ganz bei voller Wehrstimmung. */
export const WEHRLICHT = { halb: 2.8, warm: 1.12, himmel: .5 };

export function baueWehrlicht(werte: Readonly<typeof WEHRLICHT> = WEHRLICHT) {
  const zurueck: (() => void)[] = [];
  const faerbe = (c: THREE.Color, r: number, g: number, b: number) => { const alt = c.clone(); zurueck.push(() => c.copy(alt)); c.r *= r; c.g *= g; c.b *= b; };
  /** Stellt den Stand vor dem letzten `setze` her. Zu Beginn jedes Bilds, bevor jemand anderes am Licht dreht. */
  const loese = () => { while (zurueck.length) zurueck.pop()!(); };
  return {
    loese,
    setze(anteil: number, halb: THREE.HemisphereLight | null, nebel: THREE.Scene['fog'], fern: THREE.ShaderMaterial['uniforms']): void {
      loese();
      if (!(anteil > 0)) return;
      const dunkel = 1 + (werte.himmel - 1) * anteil;
      if (halb) {
        const stark = halb.intensity, warm = werte.warm ** (anteil / 2);
        zurueck.push(() => { halb.intensity = stark; });
        halb.intensity = stark * (1 + (werte.halb - 1) * anteil);
        faerbe(halb.color, warm, 1, 1 / warm); faerbe(halb.groundColor, warm, 1, 1 / warm);
      }
      for (const c of [nebel?.color, fern.uFernDunst?.value, fern.uFernUmfeld?.value, SPIEGELHIMMEL.zenit, SPIEGELHIMMEL.horizont]) if (c instanceof THREE.Color) faerbe(c, dunkel, dunkel, dunkel);
    },
  };
}
