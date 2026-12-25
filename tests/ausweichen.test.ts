/** D1206: Pflanzen weichen der Figur aus. Spur, Abklingen, Halmlänge; ohne `?ausweichen=1` bleibt jeder Shader, wie er war. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Ausweichen } from '../src/data/schema.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/'), configurable: true });
const { AUSWEICHEN, AUSWEICH_GRAS_AUFRUF, AUSWEICH_GRAS_KOPF, AUSWEICH_GRAS_LICHT, baueTrittkarte, AUSWEICH_PFLANZE_KOPF, AUSWEICH_UNIFORM, AUSWEICH_WERTE, SPUR_PUNKTE,
  abklingen, ausweichPflanzeGlsl, ausweichSchritt, baueSpur, neige } = await import('../src/world/ausweichen.js');
type Spurpunkt = import('../src/world/ausweichen.js').Spurpunkt;
const { baueGrasteppich } = await import('../src/world/grasteppich.js');
const { baueWindMaterial } = await import('../src/world/windmaterial.js');

assert.equal(AUSWEICHEN.an, false, 'Vorgabe aus');
Ausweichen.parse(JSON.parse(readFileSync('content/ausweichen.json', 'utf8')));

// Abklingen: voll beim Verlassen, weg nach der Rückstellzeit, dazwischen stetig fallend.
const T = AUSWEICH_WERTE.rueckstellzeit_s;
assert.equal(abklingen(0, T), 1);
assert.equal(abklingen(T, T), 0);
for (let a = 0, vorher = 1; a <= T; a += T / 50) { const w = abklingen(a, T); assert.ok(w <= vorher && w >= 0); vorher = w; }

/** Druck an einer Stelle wie im Shader: je Strecke zwischen zwei Spurpunkten, das stärkste zählt. */
function druck(p: Spurpunkt[], x: number, z: number, radius = AUSWEICH_WERTE.radius_m): number {
  let hoechst = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!, dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), r = Math.max(0, Math.min(1, (d - .45 * radius) / (.55 * radius)));
    hoechst = Math.max(hoechst, (a.gewicht + (b.gewicht - a.gewicht) * t) * (1 - r * r * (3 - 2 * r)));
  }
  return hoechst;
}

// Stehen, losgehen, rennen, anhalten: An keiner festen Stelle springt der Druck von einem Bild zum nächsten.
{
  const spur = baueSpur(), dt = 1 / 60, stellen = [[0, 0], [.6, 0], [3, .2], [9, -.3], [14, 0]] as const;
  let x = 0, vorher = stellen.map(() => 0), groesster = 0;
  const lauf = (sekunden: number, tempo: number) => {
    for (let i = 0; i < sekunden / dt; i++) {
      x += tempo * dt;
      spur.schritt(dt, x, 0, 0);
      const p = spur.punkte();
      assert.equal(p.length, SPUR_PUNKTE);
      const jetzt = stellen.map(([sx, sz]) => druck(p, sx, sz));
      // Beim Herantreten steigt der Druck so schnell wie die Figur läuft; fallen darf er nur mit dem Abklingen.
      jetzt.forEach((w, k) => { groesster = Math.max(groesster, vorher[k]! - w); });
      vorher = jetzt;
    }
  };
  lauf(4, 0);
  assert.equal(druck(spur.punkte(), 0, 0), 1, 'Im Stand voll');
  const stand = JSON.stringify(spur.punkte()); lauf(2, 0);
  assert.equal(JSON.stringify(spur.punkte()), stand, 'Im Stand bewegt sich nichts');
  lauf(1.2, 1.4); lauf(2, 6);
  assert.ok(groesster < .12, `kein Umklappen in einem Bild (${groesster.toFixed(3)})`);
  // Beim Rennen ist die Spur hinter der Figur geschlossen.
  for (let s = x - 3; s <= x; s += .1) assert.ok(druck(spur.punkte(), s, 0) > .15, `Lücke bei ${(x - s).toFixed(1)} m hinter der Figur`);
  lauf(T + .1, 0);
  assert.equal(druck(spur.punkte(), x - 6, 0), 0, 'Nach dem Anhalten steht die Spur wieder auf');
  assert.equal(druck(spur.punkte(), x, 0), 1);
  // Versetzen reisst keine Strecke quer durchs Land.
  spur.schritt(dt, x + 500, 0, 0);
  assert.equal(druck(spur.punkte(), x + 250, 0), 0);
}

// Der Kreis für den frühen Ausstieg umschliesst alle wirksamen Punkte.
{
  const spur = baueSpur();
  for (let i = 0; i < 90; i++) ausweichSchritt(1 / 60, { x: i * .1, y: 0, z: 0 }, spur);
  const kreis = AUSWEICH_UNIFORM.uAusweichKreis.value;
  for (const v of AUSWEICH_UNIFORM.uAusweichSpur.value) if (v.w > 0)
    assert.ok(Math.hypot(v.x - kreis.x, v.z - kreis.y) + AUSWEICH_WERTE.radius_m <= kreis.z + 1e-6);
}

// Trittkarte: Die Spur liegt in Laufrichtung, hält Sekunden, ist nach der Trittzeit fort und wandert mit.
{
  const T = AUSWEICH_WERTE.trittzeit_s, karte = baueTrittkarte();
  let t = 0;
  const geh = (x: number, z: number, y = 0, boden = 0) => karte.schritt(t += 1 / 60, x, y, z, boden);
  for (let x = 0; x <= 6; x += .08) geh(x, 0);
  for (let x = .5; x <= 5.5; x += .1) assert.ok(karte.staerke(t, x, .02) > .6, `Lücke in der Spur bei ${x}`);
  assert.equal(karte.staerke(t, 3, 1.5), 0, 'Daneben steht das Gras');
  assert.ok(karte.staerke(t + 10, 3, .02) > .5, 'Nach 10 s liegt die Spur noch');
  assert.equal(karte.staerke(t + T, 3, .02), 0, 'Nach der Trittzeit steht das Gras wieder');
  const o = ((0 * 128) + Math.floor(3 / .125)) * 4;
  assert.ok(karte.daten[o]! > 0, 'liegt in Laufrichtung');
  // Sprung: in der Luft kein Stempel, beim Aufkommen eine breitere Stelle.
  for (let x = 6; x <= 8; x += .08) geh(x, 0, 1, 0);
  assert.equal(karte.staerke(t, 7, .02), 0, 'im Sprung keine Wirkung');
  geh(8, 0);
  assert.ok(karte.staerke(t, 8.1, .3) > .3, 'Aufsprung drückt');
  // Weiter als das Fenster: die alte Spur ist gelöscht und taucht nicht 16 m weiter wieder auf.
  for (let x = 8; x <= 8 + 16; x += .1) geh(x, 4);
  assert.equal(karte.staerke(t, 3 + 16, .02), 0);
}

// Halmlänge bleibt erhalten, der Halm taucht nicht in den Boden, und ohne Schub bleibt er liegen.
for (const rel of [[0, .55, 0], [.3, .4, -.1], [.02, .03, .01]] as const) {
  assert.deepEqual(neige(rel, 0, 0).map(v => v.toFixed(6)), rel.map(v => v.toFixed(6)));
  for (const [sx, sz] of [[.5, 0], [0, -.92], [2, 2]] as const) {
    const neu = neige(rel, sx, sz);
    assert.ok(Math.abs(Math.hypot(...neu) - Math.hypot(...rel)) < 1e-9, 'nicht gestreckt');
    assert.ok(neu[1] > 0, 'über dem Fuss');
  }
}

// Shadertext: ohne Schalter kein Wort davon, und mit Schalter kommen nur die benannten Blöcke dazu.
type Text = { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> };
function uebersetze(material: THREE.Material): Text {
  const s: Text = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  material.onBeforeCompile(s as never, {} as never);
  return s;
}
const wiese = { hoehe: () => 0, biom: () => 'wiese', wasserTiefe: () => 0, bodenfarbe: (_x: number, _z: number, f: THREE.Color) => f.setScalar(.3) };
const gras = () => {
  const g = baueGrasteppich(wiese as never, () => false, 1, 8, .045, 0);
  const m = (g.mesh.children[0] as THREE.Mesh).material as THREE.Material ?? (g.mesh as THREE.Mesh).material;
  return { text: uebersetze(m), schluessel: m.customProgramCacheKey() };
};
const pflanze = (art?: 'farn') => {
  const w = baueWindMaterial({ amplitude: .2, randFarbe: new THREE.Color(), randStaerke: 0, ausweichen: art, loecher: .4 });
  return { text: uebersetze(w.material), tiefe: uebersetze(w.tiefe!), schluessel: w.material.customProgramCacheKey() };
};
const grasAus = gras(), farnAus = pflanze('farn'), baum = pflanze();
AUSWEICHEN.an = true;
const grasAn = gras(), farnAn = pflanze('farn'), baumAn = pflanze();
AUSWEICHEN.an = false;
const ohne = (text: string, ...bloecke: string[]) => bloecke.reduce((t, b) => { assert.ok(t.includes(b), 'Block fehlt'); return t.replace(b, ''); }, text);
for (const t of [grasAus.text, farnAus.text, farnAus.tiefe]) {
  assert.doesNotMatch(t.vertexShader + Object.keys(t.uniforms).join(), /[Aa]usweich/);
}
assert.equal(ohne(grasAn.text.vertexShader, AUSWEICH_GRAS_KOPF, AUSWEICH_GRAS_AUFRUF, AUSWEICH_GRAS_LICHT), grasAus.text.vertexShader);
assert.equal(grasAn.text.fragmentShader, grasAus.text.fragmentShader);
assert.equal(grasAn.schluessel, grasAus.schluessel + '-ausweichen');
for (const teil of ['text', 'tiefe'] as const) {
  assert.equal(ohne(farnAn[teil].vertexShader, AUSWEICH_PFLANZE_KOPF + '\n', ausweichPflanzeGlsl('farn')), farnAus[teil].vertexShader);
  assert.ok('uAusweichSpur' in farnAn[teil].uniforms);
}
assert.equal(baumAn.text.vertexShader, baum.text.vertexShader, 'Bäume sind ausgenommen');
assert.equal(baumAn.schluessel, baum.schluessel);

console.log('ausweichen: Spur, Trittkarte, Abklingen, Halmlänge und Shader ohne Schalter geprüft');
