/**
 * BRACHLAND — R3 (Tonverhältnis Kopf : Schliffband, helle Kopfpixel) an den Fotowerten festgehalten (D600).
 *
 * Bis D598 stand R3 als 0,40–0,60 und „≤ 15 % helle Pixel“ im Dokument, kalibriert im grauen Einheitslicht ohne
 * Spiegelung; gemessen wurde der Anteil dazu über den ganzen Stahl (Band eingeschlossen), obwohl R3 „der Kopffläche“
 * sagt. D600 misst die Fotos (`tools/r3foto.py`, Werte in `tools/r3foto.json`) mit derselben Formel wie
 * `tools/teilbild.py` und setzt die Grenzen auswärts gerundet auf die Spanne der Fotos:
 *  - Stufe 3 (schwarz geschmiedet) aus den neuen, geschwärzten Köpfen (Klasse `schwarz`);
 *  - Stufe 1 (Altstahl) über alle Köpfe, von geschwärzt bis abgegriffen-blank.
 * Der Test prüft, dass `R3` in `tools/teilbild.py` und die Zeile R3 in `docs/referenz/REFERENZ_WAFFEN.md` genau aus den
 * gespeicherten Fotowerten folgen — eine Grenze ändert sich nur mit neuer Messung, nicht still.
 */
import { readFileSync } from 'node:fs';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

interface Foto { klasse: string }
interface Wert { kopf_band: number; hell_kopf: number; hell_stahl: number }
const daten = JSON.parse(readFileSync('tools/r3foto.json', 'utf8')) as { fotos: Record<string, Foto>; ergebnis: Record<string, Wert> };
const namen = Object.keys(daten.fotos);
pruefe('jedes Foto hat ein Ergebnis', namen.every(n => n in daten.ergebnis));
const klasse = (k?: string) => namen.filter(n => !k || daten.fotos[n].klasse === k).map(n => daten.ergebnis[n]);
const schwarz = klasse('schwarz'), alle = klasse();
pruefe('mindestens zwei Fotos je Klasse', schwarz.length >= 2 && klasse('altbestand').length >= 2);

const ab = (x: number) => Math.floor(x * 100 + 1e-9) / 100, auf = (x: number) => Math.ceil(x * 100 - 1e-9) / 100;
const spanne = (w: Wert[]) => [ab(Math.min(...w.map(x => x.kopf_band))), auf(Math.max(...w.map(x => x.kopf_band)))];
const soll = {
  '3': { kopf_band: spanne(schwarz), hell_kopf: auf(Math.max(...schwarz.map(x => x.hell_kopf))) },
  '1': { kopf_band: spanne(alle), hell_kopf: auf(Math.max(...alle.map(x => x.hell_kopf))) },
};

const tb = readFileSync('tools/teilbild.py', 'utf8');
const zeile = tb.match(/^R3 = \{'1': dict\(kopf_band=\(([\d.]+), ([\d.]+)\), hell_kopf=([\d.]+)\), '3': dict\(kopf_band=\(([\d.]+), ([\d.]+)\), hell_kopf=([\d.]+)\)\}$/m);
pruefe('teilbild.py: R3-Zeile gefunden', zeile !== null);
if (zeile) {
  const [, a1, b1, h1, a3, b3, h3] = zeile.map(Number);
  pruefe('Stufe 3 Kopf:Band = Spanne der geschwärzten Köpfe', a3 === soll['3'].kopf_band[0] && b3 === soll['3'].kopf_band[1], `${a3}–${b3} gegen ${soll['3'].kopf_band}`);
  pruefe('Stufe 3 helle Kopfpixel = Höchstwert der geschwärzten Köpfe', h3 === soll['3'].hell_kopf, `${h3} gegen ${soll['3'].hell_kopf}`);
  pruefe('Stufe 1 Kopf:Band = Spanne aller Köpfe', a1 === soll['1'].kopf_band[0] && b1 === soll['1'].kopf_band[1], `${a1}–${b1} gegen ${soll['1'].kopf_band}`);
  pruefe('Stufe 1 helle Kopfpixel = Höchstwert aller Köpfe', h1 === soll['1'].hell_kopf, `${h1} gegen ${soll['1'].hell_kopf}`);
}
pruefe('teilbild.py misst helle Pixel auf der Kopffläche (R3-Wortlaut)', tb.includes("hell_kopf = float(((L > 0.8 * mb) & kopf).sum() / kopf.sum())"));

const komma = (x: number) => x.toFixed(2).replace('.', ',');
const prozent = (x: number) => `${Math.round(x * 100)} %`;
const doku = readFileSync('docs/referenz/REFERENZ_WAFFEN.md', 'utf8');
const r3 = doku.split('\n').find(z => z.startsWith('| R3 |')) ?? '';
for (const [stufe, s] of Object.entries(soll)) {
  pruefe(`REFERENZ_WAFFEN R3 Stufe ${stufe}: ${komma(s.kopf_band[0])}–${komma(s.kopf_band[1])}, ≤ ${prozent(s.hell_kopf)}`,
    r3.includes(`${komma(s.kopf_band[0])}–${komma(s.kopf_band[1])}`) && r3.includes(`≤ ${prozent(s.hell_kopf)}`), r3.slice(0, 160));
}
pruefe('REFERENZ_WAFFEN R3 nennt das Messlicht (Himmel)', /Himmel/.test(r3));

console.log(`r3ton: ${bestanden} bestanden, ${gefallen} gefallen — Stufe 3 ${soll['3'].kopf_band.join('–')} / ≤ ${soll['3'].hell_kopf}, `
  + `Stufe 1 ${soll['1'].kopf_band.join('–')} / ≤ ${soll['1'].hell_kopf} (${namen.length} Fotos)`);
if (gefallen) process.exit(1);
