/** D1096: Hinter Figurwahl, Menü und Ortsfenster baut die Welt weiter, die Spielzeit steht. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { PAUSENBILD } from '../src/spieler/pausenuhr.js';
import { aufbauLaeuft, meldeAufbau, meldeFertig } from '../src/scenes/ladezeit.js';
import { spielschritt, spieluhr, STELLBILDER } from '../src/scenes/spielbild.js';

const lies = (n: string) => readFileSync(`src/scenes/${n}.tsx`, 'utf8');
/** Welcher Haken gehört zu welchem Bauteil? */
function haken(quelle: string, art: 'useFrame' | 'useSpielbild'): Set<string> {
  const da = new Set<string>(); let name = '';
  for (const z of quelle.split('\n')) {
    const m = /^(?:export )?(?:const (\w+) = memo\(function|(?:default )?function (\w+))/.exec(z);
    if (m) name = m[1] ?? m[2];
    if (new RegExp(`^\\s+${art}\\(`).test(z)) da.add(name);
  }
  return da;
}

test('In der Pause nur wenige Stellbilder mit 1 ms, danach nichts', () => {
  assert.equal(spielschritt(false, 0, .016), .016);
  assert.equal(spielschritt(false, 999, .016), .016);
  for (let i = 0; i < STELLBILDER; i++) assert.equal(spielschritt(true, i, .3), PAUSENBILD);
  assert.equal(spielschritt(true, STELLBILDER, .016), null);
});

test('Die Bilduhr steht in der Pause und läuft danach dort weiter, wo sie stand', () => {
  let uhr = 0;
  for (let i = 0; i < 600; i++) uhr = spieluhr(uhr, false, .1);
  const vorher = uhr, frist = uhr + 2;                                  // ein Tier geht noch 2 s
  for (const dt of [.016, .3, .001]) uhr = spieluhr(uhr, true, dt);     // Fenster offen, dazu das übrige Bild
  assert.equal(uhr, vorher);
  uhr = spieluhr(uhr, false, .016);
  assert.ok(uhr < frist, 'die Frist ist nicht abgelaufen'); assert.ok(frist - uhr < 2, 'und nicht in die Ferne gerückt');
  assert.match(readFileSync('src/scenes/spielbild.ts', 'utf8'), /clock\.elapsedTime = uhr\.current = spieluhr\(/);
});

test('Was sich bewegt oder etwas auslöst, hängt an der Spielzeit', () => {
  const szene = lies('RegionsSzene'), spiel = haken(szene, 'useSpielbild'), bau = haken(szene, 'useFrame');
  for (const n of ['Spieler', 'SpielerFigur', 'Kamera', 'Kreaturen', 'KreaturModell', 'Mensch', 'ReittierModell', 'Regentenort', 'Fundstellen', 'Orte', 'Lagerstellen', 'Terrain'])
    assert(spiel.has(n) && !bau.has(n), n);
  for (const f of ['Eimertraeger', 'Flussvater', 'Marionette']) assert.equal(haken(lies(f), 'useFrame').size, 0, f);
  assert.match(szene, /!onBegegnung \|\| SPIELPAUSE\.an/, 'keine Begegnung in den Stellbildern');
});

test('Der Weltkampf hängt an der Spielzeit; wer sonst den Zeitschritt von useFrame nimmt, ist hier begründet', () => {
  const kampf = readFileSync('src/kampf/Kampfplatz.tsx', 'utf8');
  assert(haken(kampf, 'useSpielbild').has('KampfplatzKern')); assert.equal(kampf.includes('useFrame'), false);
  // Bau und Messung laufen weiter, Bachplatz, Bergwiese und Hofkraut halten ihre Uhr selbst an, die Gesprächsbilder folgen nur der Lage.
  // Kontur zeichnet das Bild und muss hinter Fenstern weiterlaufen; den Zeitschritt braucht dort nur die träge Belichtung im Schatten (D1072).
  const erlaubt = ['Aufbauablauf', 'Bachplatz', 'Bergwiese', 'EzBaumProbe', 'Gespraechsbild', 'Gespraechskamera', 'Hofkraut', 'Kontur', 'Messung', 'useSpielbild'];
  const gefunden = new Set<string>();
  for (const ordner of ['src/scenes', 'src/kampf', 'src/world', 'src/spieler', 'src/bewohner']) for (const d of readdirSync(ordner)) {
    if (!/\.tsx?$/.test(d)) continue;
    let name = '';
    for (const z of readFileSync(`${ordner}/${d}`, 'utf8').split('\n')) {
      name = /^(?:export )?(?:const (\w+) = memo\(function|(?:default )?function (\w+))/.exec(z)?.slice(1).find(Boolean) ?? name;
      if (/\buseFrame\(\((?:\{[^}]*\}|\w+), *\w+/.test(z)) gefunden.add(name);
    }
  }
  assert.deepEqual([...gefunden].filter(n => !erlaubt.includes(n)), []);
});

test('Bau, Vorläufe und Zeichnen laufen in der Pause weiter', () => {
  const szene = lies('RegionsSzene'), bau = haken(szene, 'useFrame'), spiel = haken(szene, 'useSpielbild');
  for (const n of ['LodTerrain', 'LodBaender', 'StreuSchicht', 'BodenSchicht', 'Props', 'KartenVorlauf', 'HolztexturVorlauf', 'WeltProgrammVorlauf', 'WeltStrassenmobiliar', 'Grasteppich', 'Bauwerke'])
    assert(bau.has(n) && !spiel.has(n), n);
  assert.equal(haken(lies('Kontur'), 'useSpielbild').size, 0);
  assert.match(szene, /frameloop=\{bildablauf\.ablauf\}/);
});

test('Boden und Bänder melden, ob sie bauen, und räumen beim Aushängen auf; die Blende läuft in jedem Bild', () => {
  const szene = lies('RegionsSzene');
  for (const teil of ['boden', 'baender']) {
    assert.match(szene, new RegExp(`meldeAufbau\\('${teil}', !\\(letzte`));
    assert.match(szene, new RegExp(`useEffect\\(\\(\\) => \\(\\) => meldeAufbau\\('${teil}', false\\), \\[\\]\\)`));
  }
  assert.equal(szene.includes('ANKUNFTSBLENDE.schritt('), false, 'nicht an einem Spielhaken');
  assert.match(readFileSync('src/scenes/spielbild.ts', 'utf8'), /ANKUNFTSBLENDE\.schritt\(jetzt\)/);
});

test('aufbauLaeuft gilt auch nach dem ersten Laden wieder, wenn ein Teil baut', () => {
  assert.equal(aufbauLaeuft(), true, 'vor dem ersten Laden');
  for (const t of ['terrain', 'baender', 'ortsvorlauf', 'hoffichte', 'wehrrinde', 'weltholz', 'weltstreu', 'bodenflach', 'bodenbusch', 'weltmobiliar', 'weltprogramme'] as const) {
    meldeFertig(t);
  }
  assert.equal(aufbauLaeuft(), false);
  meldeAufbau('boden', true); assert.equal(aufbauLaeuft(), true);
  meldeAufbau('boden', false); assert.equal(aufbauLaeuft(), false);
});
