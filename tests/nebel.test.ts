/**
 * Tests für die Nebelkurve auf der CPU (D204).
 *
 * `nebelAnteil` ist dieselbe Formel, die `haengeNebelEin` in den Shader schreibt. Geprüft wird, was
 * die Kurve verspricht: Mittelbereich wie das alte `smoothstep` (auf dem das Bildtor eingemessen
 * ist), Decke bei `NEBEL_MAX`, Höhendunst dünnt nur über der Kamera aus.
 */
import { nebelAnteil, NEBEL_MAX, OBEN_REST } from '../src/scenes/nebel.js';
import { Color, Vector4 } from 'three';
import { tageslicht } from '../src/world/tageslicht.js';
import { STIMMUNG } from '../src/world/stimmung.js';
import { FOERSTER_LICHT, foersterTageslicht, mitTallicht, mitTalOrtslicht, MILBINGER_WOLKENLICHT, milbingerLichtanteil } from '../src/world/milbingerlicht.js';

let ok = 0, fehler = 0;
const pruefe = (name: string, wahr: boolean, info = '') => {
  if (wahr) ok++; else { fehler++; console.error(`FEHLER ${name} ${info}`); }
};

const smoothstep = (t: number) => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
const halb = nebelAnteil(100, 0, 200);
pruefe('halber Weg wie smoothstep', Math.abs(halb - smoothstep(0.5)) < 0.02, halb.toFixed(3));
pruefe('vor nah kein Nebel', nebelAnteil(10, 20, 200) === 0);
pruefe('Decke im Unendlichen', Math.abs(nebelAnteil(1e6, 0, 200) - NEBEL_MAX) < 1e-6);
pruefe('Decke unter 1', NEBEL_MAX < 1);
let vorher = -1, steigt = true;
for (let d = 0; d <= 2000; d += 10) { const f = nebelAnteil(d, 0, 200); if (f < vorher) steigt = false; vorher = f; }
pruefe('monoton', steigt);
pruefe('unter der Kamera voll', nebelAnteil(300, 0, 200, -50) === nebelAnteil(300, 0, 200, 0));
const hoch = nebelAnteil(300, 0, 200, 5000) / nebelAnteil(300, 0, 200, 0);
pruefe('hoch oben bis OBEN_REST', Math.abs(hoch - OBEN_REST) < 1e-3, hoch.toFixed(3));
const straße = new Vector4(0,0,80,100);
pruefe('Milbinger Ortslicht bleibt nachts und außerhalb aus',
  milbingerLichtanteil(straße,40,50,.2) === 0 && milbingerLichtanteil(straße,140,50,2.5) === 0);
pruefe('Milbinger Ortslicht blendet stetig über die rechteckige Begrenzung',
  milbingerLichtanteil(straße,40,50,2.5) === 1 && milbingerLichtanteil(straße,90,50,2.5) === 1
  && milbingerLichtanteil(straße,112,50,2.5) > .4 && milbingerLichtanteil(straße,112,50,2.5) < .7);

const tag = mitTallicht(STIMMUNG.zielbild), dunst = mitTallicht(STIMMUNG.nebelmorgen);
pruefe('Mondlicht bleibt am Nacht-Schlüsselbild identisch', mitTallicht(STIMMUNG.nacht) === STIMMUNG.nacht);
pruefe('Die offene Wiese erhält gerichtetes Licht und Bodenreflexion',
  tag.hemiBoden !== STIMMUNG.zielbild.hemiBoden && tag.nebelFern > STIMMUNG.zielbild.nebelFern
  && tag.sonnenstand === STIMMUNG.zielbild.sonnenstand && tag.belichtung === STIMMUNG.zielbild.belichtung);
pruefe('Im dichten Morgendunst bleibt die ursprüngliche Sichtweite erhalten', dunst.nebelFern === STIMMUNG.nebelmorgen.nebelFern);
const ort = mitTalOrtslicht(MILBINGER_WOLKENLICHT);
const y = (f: typeof ort.himmel) => .2126 * f.r + .7152 * f.g + .0722 * f.b;
pruefe('Bedeckter Straßenraum bekommt farbiges Streulicht bei gleicher Leuchtdichte',
  !ort.himmel.equals(MILBINGER_WOLKENLICHT.himmel)
  && Math.abs(y(ort.himmel) - y(MILBINGER_WOLKENLICHT.himmel)) < 1e-5
  && ort.schatten < 1 && ort.schatten > MILBINGER_WOLKENLICHT.schatten);

// D1784: Das Ortslicht am Försterhaus folgt dem Tal. Vormittags gilt es wie abgenommen, abends und nachts wird es im selben Verhältnis dunkler.
const mische = (a: string, b: string, t: number) => '#' + new Color(a).lerp(new Color(b), t).getHexString();
const stunde = (zeit: number) => mitTallicht(tageslicht(zeit, 0, mische)), bezug = stunde(.46);
const abgenommen = foersterTageslicht(bezug, bezug);
pruefe('Försterhaus zur Abnahmestunde unverändert', (['sonne', 'himmel', 'erde', 'dunst'] as const).every(k =>
  Math.abs(y(abgenommen[k]) - y(FOERSTER_LICHT[k])) < 1e-6) && abgenommen.nebelFern === FOERSTER_LICHT.nebelFern
  && abgenommen.umfeld === FOERSTER_LICHT.umfeld && abgenommen.schatten === 1);
const himmelImTal = (zeit: number) => { const s = stunde(zeit); return y(new Color(s.umgebung)) * s.umgebungStaerke * s.belichtung; };
for (const zeit of [.29, .36, .74, .82, .95]) {
  const haus = y(foersterTageslicht(stunde(zeit), bezug).himmel) / y(FOERSTER_LICHT.himmel), tal = himmelImTal(zeit) / himmelImTal(.46);
  pruefe('Himmelslicht am Försterhaus wie im Tal um ' + zeit, haus > 0 && Math.abs(haus / tal - 1) < .15, haus.toFixed(3) + ' / ' + tal.toFixed(3));
}

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler) process.exit(1);
