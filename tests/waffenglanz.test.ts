/**
 * BRACHLAND — Spiegelung der Umgebung an den festen Waffen (D600, `src/kampf/waffenglanz.ts`).
 *
 * Geprüft wird ohne Renderer:
 *  - welche Stoffe aus `public/figuren/kampf/waffen.glb` spiegeln (Metall und Glanzstoffe, nicht Holz/Leder);
 *  - Anmeldung nach dem Klonen (`Material.clone` übernimmt `onBeforeCompile` nicht), keine Doppelanmeldung;
 *  - der Shader nimmt **nur** den diffusen Umgebungsanteil weg (`indirectDiffuse`), die Glanz-Mehrfachstreuung bleibt;
 *  - Karte und Stärke setzen/abnehmen; `?waffenspiegel=0` als Schalter in der Szene;
 *  - Kosten über den Tag: die Karte wird nur bei merklicher Himmelsänderung neu gebacken, nicht bei jedem 2-s-Schritt.
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import {
  GLANZSTOFFE, PHYSIK_NUR_GLANZ, glaenzeWaffen, setzeGlanzUmgebung, setzeGlanzStaerke, glanzUmgebung,
  himmelAbdruck, spiegelVeraltet, SPIEGEL_SCHWELLE,
} from '../src/kampf/waffenglanz.js';
import { STIMMUNG, HEMI_BODEN } from '../src/world/stimmung.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

// --- Stoffe der Datei ---
const glb = readFileSync('public/figuren/kampf/waffen.glb');
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { materials: { name: string }[] };
const namen = json.materials.map(m => m.name);
const glanz = namen.filter(n => GLANZSTOFFE.test(n)).sort();
pruefe('Metall und Glanzstoffe der Datei', JSON.stringify(glanz) === JSON.stringify(
  ['Blank', 'Blech', 'DarkSteel', 'Geblaeut', 'Hirschhorn', 'HickoryGeoelt', 'Horn', 'Messing', 'Steel'].sort()), glanz.join(','));
pruefe('Holz roh und Leder spiegeln nicht', ['Hickory', 'DarkWood', 'LightWood', 'Leder', 'LederNeu'].every(n => namen.includes(n) && !GLANZSTOFFE.test(n)));

// --- Anmeldung ---
const stoff = (name: string, waffenstoff = true) => {
  const m = new THREE.MeshStandardMaterial({ name });
  if (waffenstoff) m.userData.waffenstoff = true;
  return m;
};
const gruppe = new THREE.Group();
const geo = new THREE.BoxGeometry();
const stahl = stoff('Steel'), holz = stoff('Hickory'), fremd = stoff('Steel', false);
const teil = stoff('Steel'); teil.userData.teilstoff = {};
gruppe.add(new THREE.Mesh(geo, stahl), new THREE.Mesh(geo, [holz, stoff('Messing')]), new THREE.Mesh(geo, fremd), new THREE.Mesh(geo, teil));
pruefe('angemeldet: Stahl und Messing, nicht Holz, nicht ohne Waffenstoff, nicht Teilstoff', glaenzeWaffen(gruppe) === 2);
pruefe('zweite Anmeldung ändert nichts', glaenzeWaffen(gruppe) === 0);
const klon = gruppe.clone();
klon.traverse(o => { if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); });
pruefe('Klone ohne onBeforeCompile werden neu angemeldet', glaenzeWaffen(klon) === 2);
pruefe('Holz ohne Shader-Eingriff', holz.customProgramCacheKey() !== 'waffenglanz-d600');

// --- Shader ---
pruefe('three.js-Physikblock erkannt (sonst Rückfall)', PHYSIK_NUR_GLANZ !== null);
const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: THREE.ShaderLib.physical.fragmentShader, vertexShader: '' };
stahl.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
pruefe('Shader: Uniform uNurGlanz', shader.fragmentShader.includes('uniform float uNurGlanz') && 'uNurGlanz' in shader.uniforms);
pruefe('Shader: nur indirectDiffuse genullt', shader.fragmentShader.includes('cosineWeightedIrradiance * ( 1.0 - uNurGlanz )'));
pruefe('Shader: Glanz-Mehrfachstreuung bleibt', shader.fragmentShader.includes('indirectSpecular += multiScattering * cosineWeightedIrradiance;')
  && !shader.fragmentShader.includes('iblIrradiance *= 1.0 - uNurGlanz'));
pruefe('eigener Programmschlüssel', stahl.customProgramCacheKey() === 'waffenglanz-d600');

// --- Karte und Stärke ---
const karte = new THREE.Texture();
const vorher = stahl.version;
setzeGlanzUmgebung(karte, 0.9);
pruefe('Karte an allen Glanzstoffen', stahl.envMap === karte && stahl.envMapIntensity === 0.9 && glanzUmgebung().nurGlanz === 1);
pruefe('Wechsel null → Karte baut den Shader neu', stahl.version > vorher);
pruefe('Holz bleibt ohne Karte', holz.envMap === null);
const v2 = stahl.version;
setzeGlanzStaerke(0.6);
pruefe('Stärke je Bild ohne Neuaufbau', stahl.envMapIntensity === 0.6 && stahl.version === v2);
setzeGlanzUmgebung(new THREE.Texture(), 0.9);
pruefe('neue Karte ohne Neuaufbau (gleiche Variante)', stahl.version === v2);
setzeGlanzUmgebung(null);
pruefe('abnehmen: keine Karte, voller diffuser Anteil (scene.environment unter ?umlicht=1)', stahl.envMap === null && glanzUmgebung().nurGlanz === 0);
stahl.dispose();
pruefe('dispose meldet ab', glanzUmgebung().stoffe === 3);

// --- Szene ---
const szene = readFileSync('src/scenes/RegionsSzene.tsx', 'utf8');
pruefe('Szene: Waffenumgebung standardmässig, ohne scene.environment', szene.includes('{!HDRI_AN && !UMLICHT_AN && WAFFENSPIEGEL_AN && <WaffenUmgebung s={s} />}'));
pruefe('Szene: Glanzstoffe nach dem Klonen angemeldet', szene.includes('glaenzeWaffen(teil);'));
pruefe('Szene: Karte nur bei Himmelsänderung', szene.includes('if (l.karte && !spiegelVeraltet(l.abdruck, abdruck)) return;'));
pruefe('Kampfplatz: Glanzstoffe der Gegnerwaffen', readFileSync('src/kampf/Kampfplatz.tsx', 'utf8').includes('glaenzeWaffen(waffenModelle.scene)'));
pruefe('Schalter ?waffenspiegel=0', readFileSync('src/kampf/waffenglanz.ts', 'utf8').includes("get('waffenspiegel') !== '0'"));

// --- Kosten über den Tag ---
// Schlüssel wie `TAGESLAUF` in `RegionsSzene.tsx` (D168), Mischung linear wie `stimmungBei`; ein Tag = 1440 s, Schritt 2 s (`main.tsx`).
const LAUF: [number, string][] = [[0, 'nacht'], [0.26, 'daemmerung'], [0.39, 'tag'], [0.52, 'nebelmorgen'], [0.78, 'abendrot']];
const misch = (a: string, b: string, f: number) => new THREE.Color(a).lerp(new THREE.Color(b), f);
function himmelBei(t: number) {
  let i = 0;
  for (let k = 0; k < LAUF.length; k++) if (t >= LAUF[k][0]) i = k;
  const [za, na] = LAUF[i], [zb0, nb] = LAUF[(i + 1) % LAUF.length];
  const zb = zb0 > za ? zb0 : zb0 + 1, f = (t - za) / (zb - za);
  const A = STIMMUNG[na], B = STIMMUNG[nb];
  return himmelAbdruck({
    farben: [misch(A.zenit, B.zenit, f), misch(A.horizont, B.horizont, f), misch(A.nebel, B.nebel, f), misch(A.sonne, B.sonne, f),
      misch(A.hemiBoden ?? HEMI_BODEN, B.hemiBoden ?? HEMI_BODEN, f)],
    sonnenstand: A.sonnenstand.map((x, k) => x + (B.sonnenstand[k] - x) * f),
  });
}
let alt: number[] | null = null, backen = 0, groessteLuecke = 0, seit = 0;
const SCHRITTE = 1440 / 2;
for (let s = 0; s < SCHRITTE; s++) {
  const neu = himmelBei(s / SCHRITTE);
  if (spiegelVeraltet(alt, neu)) {
    if (alt) groessteLuecke = Math.max(groessteLuecke, Math.max(...neu.map((x, k) => Math.abs(x - alt![k]))));
    alt = neu; backen++; seit = 0;
  } else seit++;
}
pruefe(`Karte folgt dem Himmel: mehr als ${LAUF.length} Neuberechnungen am Tag`, backen > LAUF.length, String(backen));
pruefe('höchstens jeder vierte 2-s-Schritt backt neu (D598: jeder)', backen <= SCHRITTE / 4, `${backen} von ${SCHRITTE}`);
pruefe(`Abweichung zur gebackenen Karte bleibt klein (≤ 2 × Schwelle ${SPIEGEL_SCHWELLE})`, groessteLuecke <= 2 * SPIEGEL_SCHWELLE, groessteLuecke.toFixed(4));
pruefe('Veraltet: ohne alte Karte, über und unter der Schwelle', spiegelVeraltet(null, [0]) && spiegelVeraltet([0], [0.02]) && !spiegelVeraltet([0], [0.005]));

console.log(`waffenglanz: ${bestanden} bestanden, ${gefallen} gefallen — ${backen} Kartenberechnungen je Tag (von ${SCHRITTE} Schritten), grösste Abweichung ${groessteLuecke.toFixed(4)}`);
if (gefallen) process.exit(1);
