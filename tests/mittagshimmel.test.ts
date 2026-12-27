/** D1564. Rechenproben in Wolkenlücken, keine Bildmessung. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import * as THREE from 'three';
import { wetterBei, WETTERWERTE } from '../src/engine/wetter.js';
import { WETTER } from '../src/spiel/wetter.js';
import { baueHimmel } from '../src/world/himmel.js';
import { baueRegenlicht, REGENDECKE, REGENHIMMEL, SPIEGELHIMMEL } from '../src/world/regenlicht.js';
import { Physik } from '../src/data/schema.js';
import { PHYSIK } from '../src/engine/physik.js';
import { nebelAnteil } from '../src/scenes/nebel.js';
import { agxMitLook } from '../src/scenes/tonwert.js';
import {
  ANSICHT_B, ANSICHT_H, ansichtHoehenwinkel, baueLuftsaeule, hexLinear, leuchtdichte as y, linearHex, rechneHimmel, sonnenHoehe, type Rgb,
} from '../src/world/atmosphaere.js';
import { MITTAGSHIMMEL_AN } from '../src/world/echt.js';
import { mitTallicht } from '../src/world/milbingerlicht.js';
import { mittagsanteil, mitMittagshimmel, streulicht } from '../src/world/mittagshimmel.js';
import { sonnenbahn } from '../src/world/sonnenlauf.js';
import { KLARLUFT, STIMMUNG, type Stimmung } from '../src/world/stimmung.js';
import { tageslicht } from '../src/world/tageslicht.js';

const mische = (a: Rgb, b: Rgb, f: number) => a.map((x, i) => x + (b[i] - x) * f) as Rgb;
const basis = (t: number) => mitTallicht(tageslicht(t, 0, (a, b, f) => linearHex(mische(hexLinear(a), hexLinear(b), f))));
const glatt = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const ausgabe = (s: Stimmung, l: Rgb) => agxMitLook(l, s.belichtung);
const beschreibe = (c: Rgb) => linearHex(c) + ' Y=' + y(c).toFixed(4);
const direkt = (s: Stimmung) => y(hexLinear(s.sonne)) * s.sonneStaerke;
const diffus = (s: Stimmung) => y(hexLinear(s.umgebung)) * s.umgebungStaerke;

test('Die Streuung ist Vorgabe (Flo, 27.12.2026), mittagshimmel=0 schaltet sie ab. Feste Zielbilder und Nebel behalten den alten Shader', () => {
  assert.equal(MITTAGSHIMMEL_AN, true);
  assert.ok(Physik.safeParse(PHYSIK).success);
  assert.ok(!Physik.safeParse({ ...PHYSIK, mittagshimmel: { ...PHYSIK.mittagshimmel, blendeStunden: 0 } }).success);
  for (const zusatz of ['', '&mittagshimmel=0', '&stimmung=zielbildfels', '&stimmung=zielbildhof', '&stimmung=nebelmorgen',
    '&region=fahlmoos', '&taglicht=0', '&sonnenstand=1', '&mittag=0']) {
    const code = `
      globalThis.location = { search: '?probe=1${zusatz}' };
      const { baueHimmel, setzeHimmel } = await import('./src/world/himmel.ts');
      const { STIMMUNG: s } = await import('./src/world/stimmung.ts');
      const { mitMittagshimmel } = await import('./src/world/mittagshimmel.ts');
      const werte = { ...s.tag, dunst: s.tag.nebel };
      const kugel = baueHimmel(werte);
      const u = kugel.material.uniforms;
      if (u.uMittag) {
        setzeHimmel(kugel, mitMittagshimmel(werte, .5));
        if (u.uMittag.value !== 1 || !u.uStreuung.value.some(x => x > 0)) throw Error('Profil fehlt');
        setzeHimmel(kugel, werte);
        if (u.uMittag.value !== 0) throw Error('Wasserhimmel bleibt auf Mittag');
      }
      console.log(JSON.stringify([!!u.uMittag, kugel.material.fragmentShader.includes('uStreuung'), s.zielbildfels, s.zielbildhof, s.nebelmorgen]));`;
    const lauf = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { encoding: 'utf8' });
    assert.equal(lauf.status, 0, lauf.stderr);
    assert.deepEqual(JSON.parse(lauf.stdout), [!zusatz, !zusatz, STIMMUNG.zielbildfels, STIMMUNG.zielbildhof, STIMMUNG.nebelmorgen]);
  }
});

test('Beer-Lambert bei 550 nm, senkrechte Säule von 50 m bis 100 km', () => {
  // D368 nach Hillaire 2020. Rayleigh und Aerosol exponentiell, Ozon dreieckig
  // mit 30 km Basis. Die Durchlasstabelle integriert in 40 Schritten (2 % Toleranz).
  const tau = .013558 * 8 * (Math.exp(-.05 / 8) - Math.exp(-100 / 8))
    + .12 * (Math.exp(-.05 / 1.5) - Math.exp(-100 / 1.5)) + .001881 * 15;
  const gruen = baueLuftsaeule(KLARLUFT)(Math.PI / 2, 1).direkt[1];
  assert.ok(Math.abs(gruen / Math.exp(-tau) - 1) < .02);
});

test('Zwei Stunden Abstand zu beiden Horizontdurchgängen von D758, weicher Übergang nur innen', () => {
  for (const [rand, richtung] of [[.2845, 1], [.7845, -1]]) {
    assert.ok(Math.abs(sonnenbahn(rand).hoehe) < 1e-10);
    for (const t of [0, .25, .5, .75, 1]) {
      const zeit = rand + richtung * (2 + t * .5) / 24;
      assert.ok(Math.abs(mittagsanteil(zeit) - glatt(t)) < 1e-12);
    }
  }
  for (const t of [0, .26, .31, .35, .2845 + 2 / 24, .7845 - 2 / 24, .74, .78, .95, 1.31]) {
    const alt = basis(t);
    assert.equal(mitMittagshimmel(alt, t), alt);
  }
});

// Grundverlauf, Dunstband, Hof, Scheibe und Gegenlicht aus himmel.ts bei bedeckt=0.
function kuppel(s: Stimmung, h: number, c: number): Rgb {
  const d = Math.max(c, 0), gegen = Math.max(-c, 0);
  const verlauf = mische(hexLinear(s.horizont), hexLinear(s.zenit), Math.sqrt(h));
  const grund = s.mittagslicht ? streulicht(s.mittagslicht.profil, h, c)
    : mische(verlauf, hexLinear(s.nebel), .85 * Math.exp(-14 * h));
  const hof = s.mittagslicht ? 0 : .55 * d ** s.hof + .1 * gegen ** 8 * Math.exp(-6 * h);
  const scheibe = 1.4 * glatt((d - 1 + s.scheibe) / (.65 * s.scheibe));
  return hexLinear(s.sonne).map((x, i) => grund[i] + x * (hof + scheibe)) as Rgb;
}

// Gesetzte waagerechte Lambert-Probe auf Augenhöhe. Zusätzlich der Dunst
// des Detailrings aus fernland.ts für den Übergang ab 620 m.
function flaeche(s: Stimmung, m: number, albedo: Rgb, sonne: boolean, fern = false): Rgb {
  const sky = hexLinear(s.umgebung), sun = hexLinear(s.sonne);
  const cos = sonne ? Math.sin(sonnenHoehe(s.sonnenstand)) : 0;
  const l = albedo.map((x, i) => x * (sky[i] * s.umgebungStaerke + sun[i] * s.sonneStaerke * cos) / Math.PI) as Rgb;
  const f = fern ? glatt((m - 620) / (1150 - 620)) : 0;
  const tau = m / 4900 + (1 - Math.exp(-m / 1300)) * .77;
  const land = mische(l, hexLinear(s.horizont), f * (1 - Math.exp(-tau)));
  return ausgabe(s, mische(land, hexLinear(s.nebel), (1 - f) * nebelAnteil(m, s.nebelNah, s.nebelFern)));
}

for (const zeit of [.5, .4]) test('Streuung, Licht und Tiefe bei zeit=' + zeit, () => {
  const alt = basis(zeit), neu = mitMittagshimmel(alt, zeit);
  assert.equal(neu.mittagslicht?.anteil, 1);
  for (const k of ['sonnenstand', 'belichtung', 'nebelNah', 'nebelFern', 'schatten', 'wolken'] as const) assert.equal(neu[k], alt[k]);
  const p = rechneHimmel(KLARLUFT, alt.sonnenstand, { zenit: 1, horizont: 1 });
  const mass = direkt(neu) / y(p.sonneBoden);
  assert.ok(direkt(neu) >= direkt(alt) - 1e-12 && diffus(neu) >= diffus(alt) - 1e-12);
  assert.ok(Math.abs(diffus(neu) / (Math.PI * y(p.umfeld) * mass / p.skala) - 1) < .02);
  const e = sonnenHoehe(alt.sonnenstand), sin = Math.sin(e), cos = Math.cos(e);
  // Referenz direkt aus den 96 × 64 Strahlen D368, einschließlich Sonnenazimut.
  for (const j of [32, 38, 46, 54, 63]) for (const i of [0, 24, 48, 95]) {
    const a = ansichtHoehenwinkel(j / (ANSICHT_H - 1));
    const c = Math.sin(a) * sin + Math.cos(a) * cos * Math.cos(Math.PI * i / (ANSICHT_B - 1));
    const l = streulicht(neu.mittagslicht.profil, Math.sin(a), c);
    l.forEach((v, k) => {
      const soll = p.ansicht[(j * ANSICHT_B + i) * 3 + k] * mass / p.skala;
      assert.ok(Math.abs(v / soll - 1) < .05, `Strahl ${i}/${j}, Kanal ${k}: ${v} statt ${soll}`);
    });
  }
  console.log(zeit, 'Höhe', (e * 180 / Math.PI).toFixed(2), 'Sonne / Himmel',
    (direkt(alt) / diffus(alt)).toFixed(3), (direkt(neu) / diffus(neu)).toFixed(3));
  const q = Math.SQRT1_2;
  for (const [name, h, c] of [['Zenit', 1, sin], ['45° Abstand', q, q], ['45° sonnenwärts', q, (sin + cos) * q],
    ['45° abgewandt', q, (sin - cos) * q], ['Gegenhorizont', 0, -cos]] as const) {
    const a = kuppel(alt, h, c), b = kuppel(neu, h, c);
    const vor = ausgabe(alt, a), nach = ausgabe(neu, b);
    console.log(name, 'Y vor AgX', y(a).toFixed(4), y(b).toFixed(4), 'nach AgX', beschreibe(vor), beschreibe(nach));
    if (name === 'Zenit' || name === '45° abgewandt' || name === '45° Abstand') {
      assert.ok(b[2] > b[1] && b[1] > b[0] && nach[2] > nach[1] && nach[1] > nach[0]);
      assert.ok(nach[2] / nach[0] > vor[2] / vor[0]);
    }
  }
  const grau: Rgb = [.18, .18, .18];
  for (const sonne of [false, true]) {
    const wiese = (s: Stimmung) => flaeche(s, 0, hexLinear('#6f8036'), sonne); // GRUEN, bergwiesenbau.ts
    const a = wiese(alt), b = wiese(neu);
    assert.ok(b[0] / b[1] < a[0] / a[1] && b[2] / b[1] > a[2] / a[1]);
    for (const fern of [false, true]) {
      const probe = (s: Stimmung, m: number) => flaeche(s, m, grau, sonne, fern);
      let vorher = 0, nachher = 0;
      for (const m of [50, 200, 800]) {
        const a = probe(alt, m), b = probe(neu, m);
        console.log(sonne ? 'Sonne' : 'Schatten', fern ? 'Detailring' : 'Gelände', m, beschreibe(a), beschreibe(b));
        assert.ok(y(b) >= y(a), 'Ferne dunkler bei ' + m);
        if (vorher) assert.ok(Math.abs(y(b) - nachher) >= Math.abs(y(a) - vorher), 'Staffelung bei ' + m);
        vorher = y(a); nachher = y(b);
      }
    }
  }
});

test('D1666 · Landregen übernimmt das Mittagslicht ohne Sprung, Rückweg und Shader unverändert', t => {
  const vorher = WETTER.aktuell;
  t.after(() => { WETTER.aktuell = vorher; });
  const s = mitMittagshimmel(basis(.4), .4);
  const himmel = baueHimmel({ ...s, dunst: s.nebel });
  const material = himmel.material as THREE.ShaderMaterial, u = material.uniforms;
  const { vertexShader, fragmentShader } = material;
  const licht = new THREE.DirectionalLight(s.sonne, s.sonneStaerke);
  const halb = new THREE.HemisphereLight(s.umgebung, s.hemiBoden, s.umgebungStaerke);
  const nebel = new THREE.Fog(s.nebel, s.nebelNah, s.nebelFern);
  const fern = new THREE.ShaderMaterial();
  const regen = baueRegenlicht();
  const schritt = (dt: number) => regen(dt, himmel, fern, licht, halb, nebel, false, s, s.sonneStaerke);
  WETTER.aktuell = wetterBei(WETTERWERTE.saat, 360, 500);
  schritt(0);
  assert.equal(licht.intensity, s.sonneStaerke);
  const klar = REGENHIMMEL.clone();
  assert.equal(REGENDECKE.value,0);
  WETTER.aktuell = wetterBei(WETTERWERTE.saat, 576, 500);
  schritt(1 / 60);
  assert.ok(licht.intensity < s.sonneStaerke && licht.intensity > .999 * s.sonneStaerke);
  schritt(2);
  assert.equal(licht.intensity, 0);
  assert.equal(u.sonnenfarbe.value.getHex(), 0);
  assert.equal(u.uMittag.value, 0);
  assert.equal(u.wolken.value, 1);
  assert.ok(nebelAnteil(50, nebel.near, nebel.far) > nebelAnteil(50, s.nebelNah, s.nebelFern));
  assert.ok(u.dunst.value.equals(SPIEGELHIMMEL.horizont));
  for (const k of ['r','g','b'] as const) {
    assert.ok(nebel.color[k] > 0 && nebel.color[k] <= .6875 * u.horizont.value[k]);
    assert.ok(Math.abs(u.horizont.value[k] / REGENHIMMEL[k] - 3/7) < 1e-6);
  }
  const bedeckt = REGENHIMMEL.clone();
  assert.equal(REGENDECKE.value,1);
  assert.ok(Math.abs(SPIEGELHIMMEL.zenit.g / SPIEGELHIMMEL.horizont.g - 3) < 1e-6);
  assert.ok(Math.abs((SPIEGELHIMMEL.horizont.g + 2*SPIEGELHIMMEL.zenit.g) / 3 - bedeckt.g) < 1e-6);
  schritt(1);
  assert.ok(REGENHIMMEL.equals(bedeckt));
  WETTER.aktuell = undefined;
  schritt(1);
  assert.equal(licht.intensity, s.sonneStaerke / 2);
  assert.equal(REGENDECKE.value,.5);
  const nebelInPause = nebel.far;
  for (let i = 0; i < 10; i++) schritt(0);
  assert.equal(licht.intensity, s.sonneStaerke / 2, 'Der Lichtübergang ruht während des Aufbaus in der Pause');
  assert.equal(nebel.far, nebelInPause, 'Der Dunst bleibt bei stehender Bilduhr gleich');
  schritt(1);
  assert.ok(REGENHIMMEL.equals(klar));
  assert.equal(REGENDECKE.value,0);
  assert.equal(u.uMittag.value, s.mittagslicht?.anteil);
  assert.equal(u.wolken.value, s.wolken);
  assert.equal(nebel.far, s.nebelFern);
  assert.equal(material.vertexShader, vertexShader);
  assert.equal(material.fragmentShader, fragmentShader);
});
