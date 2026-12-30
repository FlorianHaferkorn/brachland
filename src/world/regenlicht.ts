/** D1666. Licht und Dunst über die Uniforms der vorhandenen Kuppel. */
import * as THREE from 'three';
import { WETTERWERTE } from '../engine/wetter.js';
import { WETTER } from '../spiel/wetter.js';
import { MILBINGER_WOLKENLICHT } from './milbingerlicht.js';
import type { Stimmung } from './stimmung.js';
import { WOLKEN_VORGABE } from './tageslicht.js';

/** Lineare mittlere Himmelsstrahlung für den Wasserfilm, auch nach dem Regen. */
export const REGENHIMMEL = new THREE.Color();
/** Lokale Belichtung folgt demselben Übergang wie der direkte Sonnenstrahl. */
export const REGENDECKE = { value: 0 };
export const SPIEGELHIMMEL = { zenit: new THREE.Color(), horizont: new THREE.Color() };
const y = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;

/** Setzung: Schon ab Nieselregen schließt sich die Wolkendecke. Zwischen
 * den Lichttakten (2 s, D862) nur interpolieren, kein eigener Wetterlauf. */
export function baueRegenlicht() {
  const wolken = MILBINGER_WOLKENLICHT;
  const grau = wolken.himmel.clone().multiplyScalar(1 / y(wolken.himmel));
  const diffus = new THREE.Color(), horizont = new THREE.Color();
  let ziel = -1, start = 0, anteil = 0, seit = 0;
  return (dt: number, himmel: THREE.Mesh, fernMaterial: THREE.ShaderMaterial, sonne: THREE.DirectionalLight,
    halb: THREE.HemisphereLight | null, nebel: THREE.Scene['fog'], ortslicht: boolean, s: Stimmung, direkt: number) => {
    if (!halb) return;
    const rate = WETTER.aktuell?.regenMmH ?? 0;
    const decke = THREE.MathUtils.smoothstep(rate, 0, WETTERWERTE.lagen.nieselregen.regenMmH);
    const vorher = anteil;
    if (decke !== ziel) {
      start = ziel < 0 ? decke : anteil;
      ziel = decke;
      seit = 0;
    }
    seit += dt;
    anteil = THREE.MathUtils.lerp(start, ziel, THREE.MathUtils.smoothstep(seit, 0, 2));
    REGENDECKE.value = anteil;
    // Ohne Ortsübergang schreibt React das Licht nur beim Stimmungswechsel.
    // Dann aus den Ausgangswerten rechnen, um Rückkopplung zu vermeiden.
    const u = (himmel.material as THREE.ShaderMaterial).uniforms;
    if (!ortslicht && (vorher || anteil)) {
      halb.color.set(s.umgebung);
      sonne.intensity = direkt;
      if (nebel instanceof THREE.Fog) {
        nebel.color.set(s.nebel);
        nebel.near = s.nebelNah;
        nebel.far = s.nebelFern;
      }
      if (!himmel.userData.physik) {
        u.zenit.value.set(s.zenit);
        u.horizont.value.set(s.horizont);
        u.dunst.value.set(s.nebel);
        u.sonnenfarbe.value.copy(sonne.color);
        if (u.uMittag) u.uMittag.value = s.mittagslicht?.anteil ?? 0;
      }
    }

    // Näherung für optisch dichte Schichtwolken: der direkte Strahl entfällt,
    // die diffuse Bestrahlungsstärke aus D1563 bleibt bei neutralerem Licht
    // erhalten. Isotrope Halbkugel E = πL, keine zweite Aufnahme der Umgebung.
    if (anteil) {
      sonne.intensity *= 1 - anteil;
      halb.color.lerp(diffus.copy(grau).multiplyScalar(y(halb.color)), anteil);
    }
    REGENHIMMEL.copy(halb.color).multiplyScalar(halb.intensity / Math.PI);
    if (!anteil && !vorher) {
      SPIEGELHIMMEL.zenit.copy(u.zenit?.value ?? REGENHIMMEL);
      SPIEGELHIMMEL.horizont.copy(u.horizont?.value ?? REGENHIMMEL);
      return;
    }
    // Der Dunst sieht entlang der Sichtlinie zum Horizont. E/π war hier
    // 7/3-mal so hell wie der Horizont. Die dunkelste Wolkenunterseite
    // im Verlaufshimmel hat (1 − .45) × 1.25 des Horizontlichts.
    horizont.copy(REGENHIMMEL).multiplyScalar(3/7);
    if (anteil && nebel instanceof THREE.Fog) {
      // D204 ab Kamera, Auslaufstrecke in m wie D344, dichterer Ortsnebel bleibt.
      nebel.color.lerp(diffus.copy(horizont).multiplyScalar(.68), anteil);
      nebel.near *= 1 - anteil;
      nebel.far = 1 / THREE.MathUtils.lerp(1 / nebel.far, 1 / Math.min(nebel.far, wolken.nebelFern), anteil);
    }
    if (!himmel.userData.physik) {
      // Bedeckter Himmel nach dem CIE-Standardmodell L ∝ 1 + 2 sin(h).
      // Integral über die horizontale Fläche = 7π/3, daher die Faktoren 3/7 und 9/7.
      SPIEGELHIMMEL.zenit.copy(REGENHIMMEL).multiplyScalar(9/7);
      SPIEGELHIMMEL.horizont.copy(horizont);
      u.zenit.value.lerp(SPIEGELHIMMEL.zenit, anteil);
      u.horizont.value.lerp(SPIEGELHIMMEL.horizont, anteil);
      SPIEGELHIMMEL.zenit.copy(u.zenit.value);
      SPIEGELHIMMEL.horizont.copy(u.horizont.value);
      if (anteil === 1) u.dunst.value.copy(u.horizont.value);
      else u.dunst.value.lerp(horizont, anteil);
      u.sonnenfarbe.value.multiplyScalar(1 - anteil); // auch Scheibe und Hof
      u.wolken.value = THREE.MathUtils.lerp(s.wolken ?? WOLKEN_VORGABE, 1, anteil);
      if (u.uMittag) u.uMittag.value *= 1 - anteil;
      if (u.uSaum && s.kalender) u.uSaum.value.z = s.kalender.saum * (1 - anteil);
      if (ortslicht) himmel.userData.ortsfotoAnteil *= 1 - anteil;
    }
    const fern = fernMaterial.uniforms;
    if (fern.uFernDunst) {
      if (!himmel.userData.physik) fern.uFernDunst.value.copy(u.horizont.value);
      fern.uFernDirekt.value.copy(sonne.color).multiplyScalar(sonne.intensity / Math.PI);
      fern.uFernUmfeld.value.copy(REGENHIMMEL);
    }
  };
}
