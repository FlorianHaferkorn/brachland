/** D1282: Im Echtzeitkampf gibt das Menü Pause und Einstellungen, sonst nichts. */
import { equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MenueRahmen } from '../src/ui/MenueRahmen.js';

const roh = (nurPause: boolean) => renderToStaticMarkup(createElement(MenueRahmen, {
  nurPause, kinder: () => 'BEUTELINHALT', onSchliessen: () => {}, onFigur: () => {}, onRichtung: () => {},
  aktiverPlatz: () => 1 as const, ladePlaetze: async () => [], regionname: (id: string) => id,
}));
// Ohne den Stilblock, dort steht „Karte“ im Kommentar.
const bild = (nurPause: boolean) => roh(nurPause).replace(/<style>[\s\S]*?<\/style>/, '');
const pause = bild(true), feldbuch = bild(false);
for (const wort of ['Karte', 'Beutel</button>', 'Heft', 'Spielstände', 'Figur', 'Richtung', 'BEUTELINHALT', 'LB / RB']) {
  ok(feldbuch.includes(wort), `Feldbuch: ${wort}`);
  ok(!pause.includes(wort), `Pause: ${wort}`);
}
for (const wort of ['>Pause</h2>', '>Einstellungen</button>', 'Menü schließen', 'Der Kampf steht still']) ok(pause.includes(wort), `Pause: ${wort}`);

// Was in der Pause gedrückt wird, darf im Kampf nicht nachwirken.
const kampf = readFileSync('src/kampf/Kampfplatz.tsx', 'utf8');
ok(kampf.includes('!SPIELPAUSE.an && document.hasFocus()'));
// Die Welthandlungen (Trinken, Pflücken, Heilen) bleiben an der engeren Sperre.
const main = readFileSync('src/main.tsx', 'utf8');
ok(main.includes('const menueWeltFrei = menueGrundFrei && !weltKampf;'));
equal(main.match(/pauseFrei\.current\(\)/g)?.length, 3);
ok(main.includes('frei: () => pauseFrei.current(),'));
console.log('ok kampfpause: nur Pause und Einstellungen, keine Eingabe in den Kampf');
