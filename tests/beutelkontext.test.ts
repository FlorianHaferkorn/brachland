import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Gegenstand } from '../src/data/schema.js';
import { wendeAn, wirktAuf } from '../src/spiel/gegenstaende.js';
import { angebot, materialangebot } from '../src/spiel/schmiede.js';
import { gleiterFrei } from '../src/spieler/gleiten.js';
import { BeutelReiter, gegenstandsinfo } from '../src/ui/MenueBeutel.js';

const ordner = new URL('../content/gegenstaende/', import.meta.url);
const inhalte = new Map(readdirSync(ordner).filter(n => n.endsWith('.json')).map(name => {
  const g = Gegenstand.parse(JSON.parse(readFileSync(new URL(name, ordner), 'utf8')));
  return [g.id, g];
}));
function gegenstand(id: string) {
  const g = inhalte.get(id);
  assert(g, id);
  return g;
}
const lese = (pfad: string) => readFileSync(new URL('../' + pfad, import.meta.url), 'utf8');
const beutel = (id: string) => renderToStaticMarkup(createElement(BeutelReiter, {
  beutel: { [id]: 1 }, gegenstaende: inhalte, auswahl: id, onAuswahl() {},
}));

test('Kräutersud nennt 35 Prozent und die leere Flasche; der alte Wehrkampf bleibt hinter `?regenten=0` erreichbar', () => {
  const sud = gegenstand('kraeutersud');
  assert.match(beutel(sud.id), /35.*vollen Lebens.*Ist die Sudflasche leer, trinken Sie ihn auch im Kampf/);
  const kampf = lese('src/ui/BattleScreen.tsx');
  assert.match(lese('src/main.tsx'), /aktion === 'stellen'[^]*?setRegentKampf\(gegner\)/);
  assert.match(kampf, /benutze\(schnellmittel, aktiv\)/);
  assert.match(kampf, /onVerbraucht\?\.\(g.id\)/);
  const ziel = { name: 'Gefährte', kp: 40, maxKp: 100 } as Parameters<typeof wendeAn>[1];
  assert(wirktAuf(sud, ziel));
  assert(wendeAn(sud, ziel).gewirkt);
  assert.equal(ziel.kp, 75);
  ziel.kp = 0;
  assert.equal(wirktAuf(sud, ziel), false);
});

test('Beim Herzfunken bleibt der echte Schmiedeweg erhalten; Harzverband hat beide Anwendungen', () => {
  const alter = lese('src/ui/BattleScreen.tsx');
  assert.match(alter, /const waehlbar = k.kp > 0 && i !== team.aktiv/);
  assert.match(alter, /benutze\(g, aktiv\)/);
  assert.equal(angebot('axt', 1)?.preis.herzfunke, 1);
  assert.equal(angebot('klinge', 0)?.preis.harzverband, 1);
  // D882: Material nimmt die Schmiedin, also steht es auch im Beutel so.
  assert.equal(materialangebot('klinge', 0)?.preis.chitinspan, 8);
  assert.match(gegenstandsinfo(gegenstand('chitinspan')).wirkung, /Waffenaufwertungen/);
  assert.match(beutel('herzfunke'), /Tauschgut für Waffenaufwertungen.*Bei der Schmiedin.*Akkuherz/);
  assert.doesNotMatch(beutel('herzfunke'), /wieder auf|auf die Beine|50\s*%/);
  assert.match(beutel('harzverband'), /70.*vollen Lebens.*außerhalb des Kampfs.*Schmiedin/);
});

test('Reinkultur nennt den Markengriff, Fanghilfe und Zunder versprechen nichts mehr', () => {
  assert.match(beutel('reinkultur'), /Verdrängt den Befall.*Markengriff an Verhärteten/);
  assert.match(lese('src/kampf/markengriff.ts'), /z.zustand === 'verhaertet' && !m.reinkultur/);
  assert.match(beutel('koeder'), /Zurzeit ohne Verwendung/);
  assert.match(lese('src/ui/BattleScreen.tsx'), /Math.min\(0.95, fangchance\(gegner\) \+ fangBonus\)/);
  assert.match(beutel('zunder'), /Zurzeit ohne Verwendung/);
});

test('Der Tauchanzug hängt am Besitz, Gleiten am bestehenden Regentenfortschritt', () => {
  assert.match(beutel('tauchzeug'), /Tauchen.*durch Besitz verfügbar/);
  assert.equal(gleiterFrei([]), false);
  assert.equal(gleiterFrei(['flussvater']), true);
  assert.match(beutel('gleiter'), /Gleiten.*ersten Regentenabschluss bei einem tiefen Fall/);
  assert.match(lese('src/main.tsx'), /gleiterOffen\(taten.regenten\)/);
  assert.match(lese('src/main.tsx'), /stand\?\.beutel\[BEWEGUNG.kaelte.anzug\]/);
  assert.equal(gegenstandsinfo(gegenstand('kletterzeug')).kontext, undefined);
  assert.doesNotMatch(beutel('halfter'), /dann anlegen/);
});

test('Reine Funddaten versprechen keine noch unverdrahteten Aktionen', () => {
  for (const id of ['kernschlacke', 'eichsiegel', 'reinprobe', 'einsicht', 'fundwaffe-speer', 'schluessel-schieberhaus', 'plombenzange']) {
    assert.equal(gegenstandsinfo(gegenstand(id)).kontext, undefined, id);
  }
  assert.doesNotMatch(beutel('eichsiegel'), /Läuterung beim Einsetzen/);
  assert.doesNotMatch(beutel('reinprobe'), /setzt eine Kultur an/);
  assert.doesNotMatch(beutel('schluessel-schieberhaus'), /Passt auf die Tür/);
  assert.doesNotMatch(beutel('plombenzange'), /Öffnet, was/);
  // Seit Wetter und Stoffe Vorgabe sind (27.12.2026), wirkt die Weste und heißt nicht mehr Entwurf.
  assert.doesNotMatch(beutel('chitinweste'), /Entwurfswerte/);
  assert.match(beutel('chitinweste'), /Schaden erlitten -15\s%/);
  assert.match(gegenstand('herzfunke').beschreibung, /zurück auf die Beine/);
  assert.match(gegenstand('reinprobe').beschreibung, /setzt eine Kultur an/);
  for (const g of inhalte.values()) assert(gegenstandsinfo(g).wirkung.length > 0, g.id);
});
