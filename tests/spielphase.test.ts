/**
 * Spielphasen und echte Pause (D415, A-29 (1)).
 *
 * Festgehalten: Ein Menü pausiert; ein verborgener Tab pausiert und **bleibt** pausiert, bis der Spieler
 * fortsetzt; ein verlorener Grafikkontext lässt sich nicht wegklicken und wird gemeldet; was beim Laden
 * passiert, wirkt danach; gesichert wird beim Verbergen, aber nie im Kampf.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MELDUNG_KONTEXT, PAUSEN_EINSTELLUNGEN, START, eingabeGilt, fortsetzbar, gesichertText, naechste,
         MENUE_REITER, MENUE_SCHRITT, menueTaste, menueTakt, naechsterReiter,
         pausenTaste, pausenbildschirmOffen, simulationLaeuft, sollSichern, tageszeitName, tageszeitWeiter,
         tonStumm, type Ereignis, type PhasenZustand } from '../src/spiel/spielphase.js';
import { tastenName } from '../src/spieler/eingabe.js';
import { ANZEIGE_EINSTELLUNGEN } from '../src/spiel/anzeigen.js';
import EINSTELLUNGEN from '../content/einstellungen.json';
import BELEGUNG from '../content/belegung.json';

let bestanden = 0, fehlgeschlagen = 0;
function pruefe(name: string, bedingung: boolean, zusatz = '') {
  if (bedingung) { bestanden++; console.log(`  ✓ ${name.padEnd(62)} ${zusatz}`); }
  else { fehlgeschlagen++; console.log(`  ✗ ${name.padEnd(62)} ${zusatz}`); }
}
const lauf = (...e: Ereignis[]): PhasenZustand => e.reduce(naechste, START);

console.log('Spielphasen — Pause, Tab-Wechsel, Kontextverlust\n');

pruefe('Start: lädt, keine Simulation', START.phase === 'laedt' && !simulationLaeuft(START));
const spielt = lauf({ art: 'geladen' });
pruefe('Geladen: spielt, Simulation und Eingabe laufen', spielt.phase === 'spielt' && simulationLaeuft(spielt) && eingabeGilt(spielt));
const menue = naechste(spielt, { art: 'menue', offen: true });
pruefe('Menü offen: echte Pause (A-29 (1))', menue.phase === 'menue' && !simulationLaeuft(menue) && !eingabeGilt(menue));
pruefe('Menü zu: spielt wieder', naechste(menue, { art: 'menue', offen: false }).phase === 'spielt');
const weg = naechste(spielt, { art: 'verborgen' });
pruefe('Tab verborgen: pausiert', weg.phase === 'pausiert' && weg.gruende.includes('verborgen'));
const zurueck = naechste(weg, { art: 'sichtbar' });
pruefe('Tab wieder sichtbar: bleibt pausiert, bis fortgesetzt', zurueck.phase === 'pausiert' && !zurueck.gruende.includes('verborgen'));
pruefe('Fortsetzen: spielt', naechste(zurueck, { art: 'fortsetzen' }).phase === 'spielt');
const kontext = naechste(spielt, { art: 'kontextVerloren' });
pruefe('Kontext verloren: pausiert mit Meldung', kontext.phase === 'pausiert' && kontext.meldung === MELDUNG_KONTEXT);
pruefe('Kontext verloren: Fortsetzen hilft nicht', naechste(kontext, { art: 'fortsetzen' }).phase === 'pausiert');
const wieder = lauf({ art: 'geladen' }, { art: 'kontextVerloren' }, { art: 'kontextZurueck' }, { art: 'fortsetzen' });
pruefe('Kontext zurück + Fortsetzen: spielt, Meldung weg', wieder.phase === 'spielt' && wieder.meldung === null);
const imMenue = lauf({ art: 'geladen' }, { art: 'menue', offen: true }, { art: 'verborgen' }, { art: 'sichtbar' }, { art: 'menue', offen: false });
pruefe('Verborgen im Menü: nach Schliessen pausiert statt spielt', imMenue.phase === 'pausiert');
const beimLaden = lauf({ art: 'verborgen' }, { art: 'geladen' });
pruefe('Verborgen beim Laden: nach dem Laden pausiert', beimLaden.phase === 'pausiert');
pruefe('Pause durch Spieler und wieder fort', lauf({ art: 'geladen' }, { art: 'pause' }, { art: 'fortsetzen' }).phase === 'spielt');
pruefe('Gamepad getrennt: pausiert mit Meldung', (() => { const z = naechste(spielt, { art: 'gamepadGetrennt' }); return z.phase === 'pausiert' && !!z.meldung; })());
pruefe('Ton: verborgen + Einstellung an = stumm, aus = nicht', tonStumm(weg, true) && !tonStumm(weg, false) && !tonStumm(spielt, true));
pruefe('Sichern beim Verbergen ausserhalb des Kampfs', sollSichern('verborgen', false) && sollSichern('pagehide', false));
pruefe('Nie im Kampf sichern (ausser Rast, die es dort nicht gibt)', !sollSichern('verborgen', true) && !sollSichern('zeit', true));
pruefe('Nicht während des Ladens sichern', !sollSichern('verborgen', false, true));

console.log('\nPausenbildschirm und echte Pause (D571)\n');

// Esc/Start pausiert, Fortsetzen läuft weiter; ein Menü ist keine Pause mit Bildschirm.
const pause = naechste(spielt, { art: 'pause' });
pruefe('Esc im Spiel: Pausenbildschirm, Welt steht', pausenbildschirmOffen(pause) && !simulationLaeuft(pause) && fortsetzbar(pause));
pruefe('Menü offen: Welt steht, aber kein Pausenbildschirm', !pausenbildschirmOffen(menue) && !simulationLaeuft(menue));
pruefe('Kein Pausenbildschirm während des Ladens', !pausenbildschirmOffen(START));
pruefe('Kontext verloren: Bildschirm offen, Fortsetzen gesperrt', pausenbildschirmOffen(kontext) && !fortsetzbar(kontext));
pruefe('Pause aus dem Menü heraus wirkt nicht (Esc schliesst dort das Menü)', naechste(menue, { art: 'pause' }).phase === 'menue');
// Kampf: Der Entwurf pausiert auch im Kampf (Doc §3.1, Bildschirm 5); nur gesichert wird dort nie.
pruefe('Pause im Kampf erlaubt, Sichern im Kampf nicht', pausenbildschirmOffen(pause) && !sollSichern('zeit', true));

// Tageslauf steht, solange pausiert.
const TAG = 24 * 60;
pruefe('Tageslauf läuft im Spiel: 2 s = 2/1440 Tag', Math.abs(tageszeitWeiter(0.26, 2, TAG, true) - (0.26 + 2 / TAG)) < 1e-12);
pruefe('Tageslauf steht in der Pause', tageszeitWeiter(0.26, 2, TAG, simulationLaeuft(pause)) === 0.26);
pruefe('Tageslauf steht im Menü', tageszeitWeiter(0.5, 2, TAG, simulationLaeuft(menue)) === 0.5);
pruefe('Tageslauf zyklisch über Mitternacht', Math.abs(tageszeitWeiter(0.9995, 2, TAG, true) - ((0.9995 + 2 / TAG) % 1)) < 1e-12 && tageszeitWeiter(0.9995, 2, TAG, true) < 0.01);
let t = 0.26;
for (let i = 0; i < 100; i++) t = tageszeitWeiter(t, 2, TAG, i % 2 === 0);
pruefe('100 Takte, jeder zweite pausiert: genau 50 zählen', Math.abs(t - (0.26 + 100 / TAG)) < 1e-9);

// Tasten
const menueTasten = (code: string) => BELEGUNG.aktionen.filter(a => (a.tasten as string[]).includes(code) || (a.pad as string[]).includes(code)).map(a => a.id);
pruefe('Esc schaltet die Pause (fest)', pausenTaste('Escape', 'Escape', menueTasten('Escape')) === 'umschalten');
pruefe('Gamepad Start schaltet die Pause (Belegung)', pausenTaste('Pad:Start', '', menueTasten('Pad:Start')) === 'umschalten');
pruefe('B tippen geht zurück, A bestätigt', pausenTaste('Pad:B:tippen', '', []) === 'zurueck' && pausenTaste('Pad:A', '', []) === 'bestaetigen');
pruefe('Pfeile, WASD und Steuerkreuz wählen', pausenTaste('ArrowUp', 'ArrowUp', ['vor']) === 'hoch' && pausenTaste('KeyS', 's', ['zurueck']) === 'runter' && pausenTaste('Pad:Runter', '', []) === 'runter');
pruefe('Angriffstaste tut in der Pause nichts', pausenTaste('KeyJ', 'j', menueTasten('KeyJ')) === null);
pruefe('Enter bleibt beim Browser (löst den gewählten Knopf aus)', pausenTaste('Enter', 'Enter', []) === null);

// Tastennamen für „Steuerung“: jede Taste der Belegung bekommt einen lesbaren Namen, keinen rohen Code.
const alleCodes = BELEGUNG.aktionen.flatMap(a => [...(a.tasten as string[]), ...(a.pad as string[])]);
const roh = alleCodes.filter(c => /^(Key|Digit|Arrow|Shift|Pad:)/.test(tastenName(c)));
pruefe('Tastennamen: W, 1, ↑, Leertaste, Pad B halten', tastenName('KeyW') === 'W' && tastenName('Digit1') === '1' && tastenName('ArrowUp') === '↑'
  && tastenName('Space') === 'Leertaste' && tastenName('Pad:B:halten') === 'Pad B halten');
pruefe('Jede Taste der Belegung hat einen lesbaren Namen', roh.length === 0, roh.join(' '));

// „zuletzt gesichert vor …“
const jetzt = 1_800_000_000_000;
pruefe('Gesichert: noch nie', gesichertText(null, jetzt).includes('noch nicht'));
pruefe('Gesichert: gerade eben (< 60 s)', gesichertText(jetzt - 59_000, jetzt) === 'zuletzt gesichert gerade eben');
pruefe('Gesichert: Einzahl und Mehrzahl', gesichertText(jetzt - 60_000, jetzt).endsWith('1 Minute') && gesichertText(jetzt - 5 * 60_000, jetzt).endsWith('5 Minuten'));
pruefe('Gesichert: Stunden', gesichertText(jetzt - 2 * 3_600_000, jetzt).endsWith('2 Stunden'));

// Tageszeit-Namen nach den Schlüsseln des Tageslaufs
const SCHLUESSEL = [{ zeit: 0, name: 'nacht' }, { zeit: 0.26, name: 'daemmerung' }, { zeit: 0.39, name: 'tag' }, { zeit: 0.52, name: 'nebelmorgen' }, { zeit: 0.78, name: 'abendrot' }];
pruefe('Tageszeit 0,26 = Dämmerung, 0,9 = Abendrot, 0,1 = Nacht', tageszeitName(0.26, SCHLUESSEL) === 'Dämmerung' && tageszeitName(0.9, SCHLUESSEL) === 'Abendrot' && tageszeitName(0.1, SCHLUESSEL) === 'Nacht');
const szene = readFileSync(new URL('../src/scenes/RegionsSzene.tsx', import.meta.url), 'utf8');
const szenenSchluessel = [...szene.matchAll(/\{ zeit: ([\d.]+), name: '([a-z]+)' \}/g)].map(m => ({ zeit: Number(m[1]), name: m[2] }));
const ohneName = szenenSchluessel.filter(k => tageszeitName(k.zeit, szenenSchluessel) === k.name);
pruefe('Jeder Schlüssel des Tageslaufs hat einen Anzeigenamen', szenenSchluessel.length >= 5 && ohneName.length === 0,
  szenenSchluessel.map(k => k.name).join(' '));

// Einstellungen im Pausenbildschirm: genau die, die der Code liest — gegen Drift in beide Richtungen.
const datenIds = new Set(EINSTELLUNGEN.einstellungen.map((e: { id: string }) => e.id));
pruefe('Jede Einstellung der Pause steht in content/einstellungen.json', PAUSEN_EINSTELLUNGEN.every(id => datenIds.has(id)));
const gelesen = new Set<string>();
const lies = (ordner: string) => {
  for (const n of readdirSync(ordner)) {
    const p = join(ordner, n);
    if (statSync(p).isDirectory()) lies(p);
    else if (/\.tsx?$/.test(n)) for (const m of readFileSync(p, 'utf8').matchAll(/wert\('([a-z0-9-]+)'\)/g)) gelesen.add(m[1]);
  }
};
lies(new URL('../src', import.meta.url).pathname);
// D573: Im Menü erreichbar heisst System → Einstellungen (`PAUSEN_EINSTELLUNGEN`) oder System → Anzeigen
// (`ANZEIGE_EINSTELLUNGEN`, eigener Test `anzeigen.test.ts`).
const imMenueErreichbar = new Set<string>([...PAUSEN_EINSTELLUNGEN, ...ANZEIGE_EINSTELLUNGEN]);
const fehlt = [...gelesen].filter(id => datenIds.has(id) && !imMenueErreichbar.has(id));
const ohneLeser = PAUSEN_EINSTELLUNGEN.filter(id => !gelesen.has(id));
pruefe('Jede im Code gelesene Einstellung ist im Menü erreichbar', fehlt.length === 0, fehlt.join(' '));
pruefe('Keine Einstellung in der Pause ohne Leser im Code', ohneLeser.length === 0, ohneLeser.join(' '));

console.log('\nMenü in einem Guss und Menüwelt (D573)\n');

pruefe('Reiter Heft · Karte · Beutel · System', MENUE_REITER.join(' ') === 'heft karte beutel system');
pruefe('E/RB blättert vor, am Ende wieder vorn', naechsterReiter('beutel', 1) === 'system' && naechsterReiter('system', 1) === 'heft');
pruefe('Q/LB blättert zurück, vorn wieder hinten', naechsterReiter('heft', -1) === 'system' && naechsterReiter('karte', -1) === 'heft');
pruefe('Q/E und LB/RB: Reiter', menueTaste('KeyQ', 'q', []) === 'reiterZurueck' && menueTaste('KeyE', 'e', []) === 'reiterVor'
  && menueTaste('Pad:LB', '', []) === 'reiterZurueck' && menueTaste('Pad:RB', '', []) === 'reiterVor');
pruefe('Z/C und LT/RT: Unterreiter', menueTaste('KeyZ', 'z', []) === 'unterZurueck' && menueTaste('KeyC', 'c', []) === 'unterVor'
  && menueTaste('Pad:LT', '', []) === 'unterZurueck' && menueTaste('Pad:RT', '', []) === 'unterVor');
pruefe('Esc und Start schliessen, B zurück, A bestätigt', menueTaste('Escape', 'Escape', menueTasten('Escape')) === 'umschalten'
  && menueTaste('Pad:Start', '', menueTasten('Pad:Start')) === 'umschalten' && menueTaste('Pad:B:tippen', '', []) === 'zurueck'
  && menueTaste('Pad:A', '', []) === 'bestaetigen');
pruefe('Pfeile, WASD, Steuerkreuz in alle vier Richtungen', menueTaste('ArrowLeft', '', []) === 'links' && menueTaste('KeyD', 'd', []) === 'rechts'
  && menueTaste('Pad:Hoch', '', []) === 'hoch' && menueTaste('KeyS', 's', []) === 'runter');
// Q/E/C sind im Spiel Aktionen (Belegung); im Menü gelten sie als Reiter — die Menütaste fragt die Lage zuerst.
pruefe('Spieltaste Q ist im Menü ein Reiter, nicht ihre Aktion', menueTaste('KeyQ', 'q', menueTasten('KeyQ')) === 'reiterZurueck');
pruefe('Angriffstaste tut im Menü nichts, Enter bleibt beim Browser', menueTaste('KeyJ', 'j', menueTasten('KeyJ')) === null && menueTaste('Enter', 'Enter', []) === null);

// Spielzeit steht hinter dem Menü: Jedes gezeichnete Bild bekommt `MENUE_SCHRITT` Sekunden.
let uhr = 812.5;
const bilder = 60 * 60 * 240; // eine Stunde Menü bei 240 Bildern je Sekunde
for (let i = 0; i < bilder; i++) uhr = menueTakt(uhr);
pruefe('Menüwelt: eine Stunde Menü bei 240 B/s rückt die Spielzeit < 1 ms vor', uhr - 812.5 < 1e-3 && uhr - 812.5 > 0, `${((uhr - 812.5) * 1000).toFixed(3)} ms`);
pruefe('Menüwelt: Schritt nie null (Teiler in Figur und Kleidung)', MENUE_SCHRITT > 0 && menueTakt(0) > 0);
pruefe('Menüwelt: Simulation, Tageslauf und Eingabe stehen trotzdem', !simulationLaeuft(pause) && !eingabeGilt(pause)
  && tageszeitWeiter(0.4, 2, TAG, simulationLaeuft(pause)) === 0.4 && tageszeitWeiter(0.4, 2, TAG, simulationLaeuft(menue)) === 0.4);
pruefe('Menüwelt: Rückfallschalter `menuewelt` in den Daten, mit Adresse, im Menü', datenIds.has('menuewelt')
  && EINSTELLUNGEN.einstellungen.find((e: { id: string }) => e.id === 'menuewelt')?.url === 'menuewelt'
  && (PAUSEN_EINSTELLUNGEN as readonly string[]).includes('menuewelt'));

console.log(`\n${bestanden} bestanden, ${fehlgeschlagen} fehlgeschlagen`);
if (fehlgeschlagen > 0) process.exit(1);
