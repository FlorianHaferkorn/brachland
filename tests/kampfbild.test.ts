/** D957: Ansage über Körper, Klinge und Ton, Gang beim Umkreisen, feste Körper (`src/kampf/kampfbild.ts`). */
import { readFileSync, readdirSync } from 'node:fs';
import { keilLage, mitFolgeAnsage, mitParadeLohn, bisTreffer, zeichenSpannung, ausholWelle, gangHuefte, klingenreflex, mitFestenKoerpern } from '../src/kampf/kampfbild.js';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { PARADE, PARADE_BETAEUBT, WAFFEN, randAbstand, SCHRITT, simuliere } from '../src/kampf/echtzeit.js';
import { hiebClipzeit, spannZeiten } from '../src/figur/kette.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { planeKlang } from '../src/ton/kampfton.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean, mehr = '') => { if (ok) gut++; else { schlecht++; console.log(`  ✗ ${name} ${mehr}`); } };
const w = GEGNERBILD.kampfbild, nah = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

// ---- Gespanntes Ausholen: gleiche Enden, nie rückwärts, die Waffe steht so lange oben, dass ein Mensch reagieren kann
const marken = JSON.parse(readFileSync('content/clipmarken.json', 'utf8')) as { clips: Record<string, { art: string; scheitel: number; durchzug: number; kontakt?: number; bilder: number; einstieg?: number }> };
const CLIPS = ['Klinge_Hieb_A', 'Klinge_Hieb_B', 'Klinge_Schwer', 'Klinge_Stich', 'Speer_Stoss', 'Speer_Weit', 'Axt_Quer', 'Axt_Schwer', 'Axt_Lauf'];
for (const datei of readdirSync('content/gegner').filter(n => n.endsWith('.json'))) {
  const g = JSON.parse(readFileSync(`content/gegner/${datei}`, 'utf8'));
  if (!g.mensch) continue;
  for (const [i, s] of [g.schlag, ...(g.kette ?? [])].entries()) for (const name of CLIPS) {
    const c = marken.clips[name]!, m = { scheitel: c.scheitel / 24, durchzug: c.durchzug / 24, kontakt: c.kontakt === undefined ? undefined : c.kontakt / 24, dauer: c.bilder / 24, einstieg: (c.einstieg ?? 0) / 24 };
    const zeit = (t: number, spannen: number) => hiebClipzeit('vorlauf', t, s, m, i > 0, 0.6, spannen);
    pruefe(`${g.id} ${s.name} ${name}: Beginn und Schaden unverändert`, nah(zeit(0, w.spannen), zeit(0, 0)) && nah(zeit(s.vorlauf, w.spannen), zeit(s.vorlauf, 0)));
    let vor = -1, ruhig = true; for (let k = 0; k <= 60; k++) { const z = zeit(s.vorlauf * k / 60, w.spannen); if (z < vor - 1e-9) ruhig = false; vor = z; }
    pruefe(`${g.id} ${s.name} ${name}: läuft nie rückwärts`, ruhig);
    const { steht, los } = spannZeiten(s.vorlauf, m.scheitel, m.kontakt ?? m.scheitel, w.spannen);
    pruefe(`${g.id} ${s.name} ${name}: Waffe früher oben als bisher`, zeit(steht, w.spannen) > zeit(steht, 0) && steht <= los && los < s.vorlauf + 1e-9);
    if (i === 0) pruefe(`${g.id} ${s.name} ${name}: ab der stehenden Waffe bleibt eine Reaktionszeit`, s.vorlauf - steht >= 0.25 - 1e-9, `${(s.vorlauf - steht).toFixed(2)} s`);
  }
}

// ---- Hüfte in Laufrichtung (Blick 0 = −Z, Drehung positiv nach links = −X)
const G = Math.PI / 180;
pruefe('geradeaus bleibt die Hüfte vorn', nah(gangHuefte(0, 0, -1, 60).versatz, 0) && !gangHuefte(0, 0, -1, 60).rueck);
pruefe('nach links dreht die Hüfte nach links, höchstens bis zur Grenze', nah(gangHuefte(0, -1, 0, 60).versatz, 60 * G) && nah(gangHuefte(0, 1, 0, 60).versatz, -60 * G));
pruefe('rückwärts laufen die Beine rückwärts, die Hüfte bleibt vorn', gangHuefte(0, 0, 1, 60).rueck && nah(gangHuefte(0, 0, 1, 60).versatz, 0, 1e-6));
pruefe('genau seitwärts wechselt die Gangart nicht hin und her', !gangHuefte(0, -1, 0.1, 60, false).rueck && gangHuefte(0, -1, 0.1, 60, true).rueck);
pruefe('im Stand kein Versatz', gangHuefte(1, 0, 0, 60).versatz === 0);
for (const blick of [0, 1, 2.5, -3]) pruefe(`gilt in jeder Blickrichtung (${blick})`, nah(gangHuefte(blick, -Math.sin(blick), -Math.cos(blick), 60).versatz, 0, 1e-6));

// ---- Reflex: erst wenn die Waffe steht, kurz, nie heller als voll
pruefe('kein Reflex vor der stehenden Waffe und nach dem Ausklang', klingenreflex(0.2, 0.25, 0.12) === 0 && klingenreflex(0.38, 0.25, 0.12) === 0);
pruefe('der Reflex kommt voll und klingt aus', nah(klingenreflex(0.25 + 0.024, 0.25, 0.12), 1, 1e-6) && klingenreflex(0.32, 0.25, 0.12) < 0.7);

// ---- Rumpf im Ausholen: steht mit der Waffe, hält, löst sich zum Treffer hin, ohne Sprung
{
  const s = { vorlauf: 0.5, aktiv: 0.18 }, w = (p: string, t: number) => ausholWelle(p, t, s, 0.25, 0.41);
  pruefe('Rumpf beginnt gerade, steht mit der Waffe und hält', w('vorlauf', 0) === 0 && nah(w('vorlauf', 0.25), 1, 1e-6) && nah(w('vorlauf', 0.4), 1, 1e-6));
  pruefe('im Treffer ist er über die Mitte und der Übergang ist stetig', nah(w('vorlauf', 0.5), -0.35, 1e-6) && nah(w('aktiv', 0), -0.35, 1e-6));
  pruefe('danach steht er wieder gerade', nah(w('aktiv', 0.18), 0, 1e-6) && w('erholung', 0.1) === 0);
  let sprung = 0; for (let t = 0; t < 0.5; t += 1 / 60) sprung = Math.max(sprung, Math.abs(w('vorlauf', t + 1 / 60) - w('vorlauf', t)));
  pruefe('kein Sprung von Bild zu Bild', sprung < 0.45, sprung.toFixed(2));
}

// ---- D958: das Zeichen kommt bei jedem Angriff gleich lange vor dem Treffer
const zw = GEGNERBILD.zeichen;
{
  const kern = JSON.parse(readFileSync('content/gegner/wolf.json', 'utf8')) as { schlag: { vorlauf: number } };
  pruefe('Gegenprobe: das alte Gelb (0,15 s) liegt unter jeder Reaktion, das Zeichen trifft das Fenster', zw.vor - 0.25 - 0.06 > 0 && zw.vor - 0.25 - 0.06 < PARADE && PARADE < 0.25 && kern.schlag.vorlauf > zw.vor);
  for (const ordner of ['gegner', 'regentenkampf']) for (const f of readdirSync(`content/${ordner}`).filter(n => n.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(`content/${ordner}/${f}`, 'utf8')) as { schlag?: { vorlauf: number }; schlaege?: { vorlauf: number }[] };
    const v = Math.min(...[d.schlag, ...(d.schlaege ?? [])].filter(x => !!x).map(x => x!.vorlauf));
    pruefe(`${f}: jeder erste Angriff holt länger aus, als das Zeichen vorher kommt`, v >= zw.vor, `${v} s`);
  }
  for (const v of [0.4, 0.5, 0.85, 1.8]) {
    let steigt = true, vorher = 0; for (let i = 0; i <= 200; i++) { const k = zeichenSpannung(v * i / 200, v, zw); if (k < vorher - 1e-9) steigt = false; vorher = k; }
    pruefe(`Spannung bei ${v} s Ausholen: wächst, ist vor dem Zeichen klein und ${zw.dauer} s danach voll`, steigt && zeichenSpannung(v - zw.vor, v, zw) <= zw.vorher + 1e-9 && nah(zeichenSpannung(v - zw.vor + zw.dauer, v, zw), 1, 1e-6));
  }
  // In echten Kämpfen gemessen: vom ersten Bild mit Zeichen bis zum gemeldeten Treffer, auch beim Folgeschlag.
  for (const art of ['wolf', 'wegelagerer', 'speermann', 'axtmann', 'keiler', 'grathorn', 'fuchs', 'gams'] as const) {
    const w = baueKampfwelt(0, 0, 0, [art], false), g = w.gegner[0]!, abstaende: number[] = []; w.spielerin.leben = 1e6; w.spielerin.werte = { ...w.spielerin.werte, haltungMax: 1e9 }; w.spielerin.haltung = 1e9;
    let seit = -1, folge = 0;
    for (let t = 0; t < 25; t += SCHRITT) {
      const da = bisTreffer(g) <= zw.vor;
      if (da && seit < 0) seit = t;
      const trifft = simuliere(w, SCHRITT).some(e => e.von === g.id && e.auf === w.spielerin.id);
      if (trifft && seit >= 0) { abstaende.push(t + SCHRITT - seit); if (g.schlag !== g.werte.schlag) folge++; seit = -1; } else if (!da) seit = -1;
    }
    const ab = Math.max(...abstaende.map(a => Math.abs(a - zw.vor)));
    pruefe(`${art}: Zeichen bis Treffer immer ${zw.vor} s (${abstaende.length} Treffer, ${folge} davon Folgeschläge)`, abstaende.length > 2 && ab <= 2.1 * SCHRITT && (folge > 0 || !['wolf', 'wegelagerer'].includes(art)), `Abweichung ${(ab * 1000).toFixed(0)} ms`);
  }
}

// ---- D959: Folgeschläge mit eigenem Zeichen, nur wo die Daten es sagen
{
  const w = baueKampfwelt(0, 0, 0, ['wolf', 'wachwolf', 'wegelagerer'], false).gegner.map(g => [g.werte, mitFolgeAnsage(g.werte)] as const);
  for (const i of [0, 1]) pruefe(`${['Wolf', 'Wachwolf'][i]}: Nachbiss holt lang genug für das Zeichen aus, sonst gleich`, w[i]![0].kette![0]!.vorlauf === 0.1 && w[i]![1].kette![0]!.vorlauf >= zw.vor
    && JSON.stringify({ ...w[i]![1].kette![0], vorlauf: 0 }) === JSON.stringify({ ...w[i]![0].kette![0], vorlauf: 0 }) && w[i]![1].schlag === w[i]![0].schlag);
  pruefe('Wegelagerer: unverändert', w[2]![1] === w[2]![0]);
}

// ---- Feste Körper: Wer hineinläuft, steht an. Gegenprobe ohne.
const naechste = (fest: boolean) => {
  const welt = baueKampfwelt(0, 0, 0, ['wegelagerer'], false); if (fest) mitFestenKoerpern(welt);
  const s = welt.spielerin, g = welt.gegner[0]!; let nahe = Infinity; s.leben = 1e6;
  for (let t = 0; t < 12; t += SCHRITT) {
    const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz);
    if (d > 0.05 && s.phase === 'bereit') { s.x += dx / d * 3 * SCHRITT; s.z += dz / d * 3 * SCHRITT; }
    simuliere(welt, SCHRITT); if (t > 1) nahe = Math.min(nahe, Math.hypot(g.x - s.x, g.z - s.z));
  }
  return { mitte: nahe, soll: s.werte.radius + g.werte.radius, rand: randAbstand(s, g) };
};
const fest = naechste(true), lose = naechste(false);
pruefe('mit festen Körpern bleibt der Abstand beider Leiber', fest.mitte >= fest.soll - 0.08, `${fest.mitte.toFixed(2)} von ${fest.soll.toFixed(2)} m`);
pruefe('Gegenprobe: ohne sie stehen beide ineinander', lose.mitte < 0.3, `${lose.mitte.toFixed(2)} m`);

// ---- Ton: das Ausholen klingt tiefer und leiser als der Schwung derselben Waffe und nimmt mit dem Abstand ab
const mitte = () => 0.5; // Der Schwung des Speers liegt schon an der unteren Grenze der Abspielrate, tiefer geht es dort nicht.
for (const waffe of ['klinge', 'speer', 'axt']) {
  const holt = planeKlang({ art: 'ausholen', waffe, durch: false, abstand: 2 }, mitte), schwung = planeKlang({ art: 'schwung', waffe, schwer: false, abstand: 2 }, mitte);
  pruefe(`${waffe}: Ausholen tiefer und leiser als der Schwung`, (waffe === 'speer' ? holt.rate <= schwung.rate : holt.rate < schwung.rate) && holt.pegel < schwung.pegel && holt.pegel > 0.05, `${holt.rate.toFixed(2)}/${schwung.rate.toFixed(2)} ${holt.pegel.toFixed(2)}/${schwung.pegel.toFixed(2)}`);
  pruefe(`${waffe}: ferner ist leiser`, planeKlang({ art: 'ausholen', waffe, durch: false, abstand: 8 }, mitte).pegel < holt.pegel);
}
// D1243: Der Keil steht auf der Seite des Schlags, zeigt auf die Spielfigur und liegt nie auf ihr.
{
  const f0 = { links: -0.08, rechts: 0.08, oben: 0.1, unten: -0.25, x: 0, y: 0 }, ohne = keilLage(undefined, { x: 0.3, y: 0.05, quer: 0.07, hoch: 0.08, groesse: 0.03 }, f0);
  pruefe('Keil ohne Linie (Regent): bleibt am Leib und zeigt zur Spielfigur', ohne.x === 0.3 && ohne.y === 0.05 && Math.cos(ohne.winkel) < -0.9);
  const f = { links: -0.08, rechts: 0.08, oben: 0.1, unten: -0.25, x: 0, y: 0 }, r = 0.03;
  for (const x of [-0.3, -0.12, 0, 0.12, 0.3]) for (const y of [-0.1, 0, 0.1]) for (const linie of ['oben', 'unten', 'links', 'rechts'] as const) {
    const a = { x, y, quer: 0.07, hoch: 0.08, groesse: r }, k = keilLage(linie, a, f), e = 1e-9;
    pruefe(`Keil ${linie} bei ${x}/${y}: frei von der Spielfigur`, k.x + r <= f.links + e || k.x - r >= f.rechts - e || k.y - r >= f.oben - e || k.y + r <= f.unten + e, `${k.x} ${k.y}`);
    pruefe(`Keil ${linie} bei ${x}/${y}: bleibt auf der Schlagseite`, linie === 'rechts' ? k.x > x : linie === 'links' ? k.x < x : linie === 'oben' ? k.y > y : k.y < y);
    const zu = Math.hypot(k.x, k.y); pruefe(`Keil ${linie} bei ${x}/${y}: Spitze zur Spielfigur`, Math.cos(k.winkel) * -k.x + Math.sin(k.winkel) * -k.y > zu * 0.999);
    pruefe(`Keil ${linie} bei ${x}/${y}: bleibt nach dem Ausweichen dort`, !k.weicht || keilLage(linie, { ...a, x: x + (x < 0 ? -0.2 : 0.2) }, f, true).weicht);
  }
}
{ // D1247: In die offene Zeit passt nach Bild- und Reaktionszeit noch der erste leichte Hieb der Klinge, sonst lohnt die Parade nicht.
  const offen = GEGNERBILD.zeichen.paradeOffen, wolf = baueKampfwelt(0, 0, 0, ['wolf'], false).gegner[0]!.werte, neu = mitParadeLohn(wolf, offen);
  const hieb = WAFFEN.klinge.leicht[0]!.vorlauf;
  pruefe('Parade öffnet lang genug für einen Hieb', neu.paradeOffen === offen && offen > 0.25 + 0.06 + hieb && PARADE_BETAEUBT < 0.25 + 0.06 + hieb, `${offen} gegen ${hieb}`);
  pruefe('Parade: sonst ändert sich am Wolf nichts, von selbst gilt sie nicht', wolf.paradeOffen === undefined && neu.schlag === wolf.schlag && neu.lebenMax === wolf.lebenMax);
}
console.log(`Kampfbild: ${gut} bestanden, ${schlecht} fehlgeschlagen; nächster Abstand fest ${fest.mitte.toFixed(2)} m, lose ${lose.mitte.toFixed(2)} m`);
process.exit(schlecht ? 1 : 0);
