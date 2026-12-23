/**
 * Anzeigen im Spiel einzeln abschaltbar (D573, D574).
 *
 * Festgehalten: Jede Anzeige der Liste steht als Schalter in `content/einstellungen.json` (Gruppe `anzeige`, Standard
 * an — wer nichts verstellt, sieht nichts anders) und hat einen Leser im Code; umgekehrt steht jeder Leser
 * `wert('anzeige-…')` unter `src/` in der Liste. Dazu: Aus wirkt, an ist an, und die Datei, die eine Anzeige zeichnet,
 * fragt ihren Schalter wirklich ab (sonst stünde die Zeile ohne Wirkung im Menü).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ANZEIGE_EINSTELLUNGEN, leseAnzeigen, leseKampfanzeigen } from '../src/spiel/anzeigen.js';
import { erzeugeSpeicher } from '../src/spiel/einstellungen.js';
import EINSTELLUNGEN from '../content/einstellungen.json';

let bestanden = 0, fehlgeschlagen = 0;
function pruefe(name: string, bedingung: boolean, zusatz = '') {
  if (bedingung) { bestanden++; console.log(`  ✓ ${name.padEnd(62)} ${zusatz}`); }
  else { fehlgeschlagen++; console.log(`  ✗ ${name.padEnd(62)} ${zusatz}`); }
}

console.log('Anzeigen einzeln abschaltbar (D573)\n');

type Roh = { id: string; gruppe: string; art: string; standard: unknown };
const daten = new Map((EINSTELLUNGEN.einstellungen as Roh[]).map(e => [e.id, e]));
const liste = ANZEIGE_EINSTELLUNGEN as readonly string[];
pruefe('Liste ohne Doppel', new Set(liste).size === liste.length, `${liste.length} Anzeigen`);
const falsch = liste.filter(id => { const e = daten.get(id); return !e || e.gruppe !== 'anzeige' || e.art !== 'schalter' || e.standard !== true; });
pruefe('Jede ist ein Schalter der Gruppe Anzeige, Standard an', falsch.length === 0, falsch.join(' '));
const ohneListe = [...daten.keys()].filter(id => id.startsWith('anzeige-') && !liste.includes(id));
pruefe('Jede Einstellung anzeige-… in den Daten steht in der Liste', ohneListe.length === 0, ohneListe.join(' '));

// Leser unter src/: wörtlich `wert('anzeige-…')`.
const leser = new Map<string, string[]>();
const quellen = new Map<string, string>();
const lies = (ordner: string) => {
  for (const n of readdirSync(ordner)) {
    const p = join(ordner, n);
    if (statSync(p).isDirectory()) lies(p);
    else if (/\.tsx?$/.test(n)) {
      const text = readFileSync(p, 'utf8');
      quellen.set(p, text);
      for (const m of text.matchAll(/wert\('(anzeige-[a-z0-9-]+)'\)/g)) leser.set(m[1], [...(leser.get(m[1]) ?? []), p]);
    }
  }
};
const SRC = new URL('../src', import.meta.url).pathname;
lies(SRC);
const ohneLeser = liste.filter(id => !leser.has(id));
pruefe('Keine Anzeige im Menü ohne Leser im Code', ohneLeser.length === 0, ohneLeser.join(' '));
const fremd = [...leser.keys()].filter(id => !liste.includes(id));
pruefe('Kein Leser anzeige-… ohne Zeile im Menü', fremd.length === 0, fremd.join(' '));

// Die Schalter erreichen die Stelle, die zeichnet: main.tsx fragt `anzeigen.<feld>`, die Kampfanzeige `an.<feld>`.
const main = quellen.get(join(SRC, 'main.tsx')) ?? '';
const kampf = quellen.get(join(SRC, 'ui/Kampfanzeige.tsx')) ?? '';
const platz = quellen.get(join(SRC, 'kampf/Kampfplatz.tsx')) ?? '';
const speicher = erzeugeSpeicher({ speicher: null });
const felderMain = Object.keys(leseAnzeigen(speicher));
const felderKampf = Object.keys(leseKampfanzeigen(speicher));
const mainFehlt = felderMain.filter(f => !main.includes(`anzeigen.${f}`));
pruefe('main.tsx liest jeden seiner Schalter', mainFehlt.length === 0, mainFehlt.join(' '));
const kampfFehlt = felderKampf.filter(f => !kampf.includes(`an.${f}`));
pruefe('Kampfanzeige liest jeden ihrer Schalter', kampfFehlt.length === 0, kampfFehlt.join(' '));
pruefe('Zielmarke im Kampfplatz liest ihren Schalter', platz.includes("wert('anzeige-zielmarke')"));

// Wirkung: Standard an, aus wirkt, sofort.
pruefe('Standard: alles an', Object.values(leseAnzeigen(speicher)).every(Boolean) && Object.values(leseKampfanzeigen(speicher)).every(Boolean));
speicher.setze('anzeige-ausdauer', false);
speicher.setze('anzeige-gegner', false);
pruefe('Ausdauer aus: nur sie aus', !leseAnzeigen(speicher).ausdauer && leseAnzeigen(speicher).witterung);
pruefe('Gegnerbalken aus: nur er aus', !leseKampfanzeigen(speicher).gegner && leseKampfanzeigen(speicher).leben);
speicher.zuruecksetzen({ gruppe: 'anzeige' });
pruefe('Zurücksetzen: wieder alles an', Object.values(leseAnzeigen(speicher)).every(Boolean));
const adresse = erzeugeSpeicher({ speicher: null, adresse: new URLSearchParams('') });
pruefe('Unbekannter Wert ändert nichts', !adresse.setze('anzeige-leben', 'vielleicht') && leseKampfanzeigen(adresse).leben);

console.log(`\n${bestanden} bestanden, ${fehlgeschlagen} fehlgeschlagen`);
if (fehlgeschlagen > 0) process.exit(1);
