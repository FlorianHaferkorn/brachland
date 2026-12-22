/** D670 · Reguläre Landvorbereitung der beiden Fänge am Wehr. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fahreSpielweg, laufeBrowserSpielweg } from './spielweg.mjs';
import { fangeWehrtierImBrowser, wehrteam } from './wehrkampf.mjs';

const HALT = .35;
const ABWEICHUNG = .6;
const distanz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export async function ladeFangwege() {
  const wege = JSON.parse(await readFile(new URL('./wehrfang-punkte.json', import.meta.url), 'utf8'));
  assert.equal(wege.length, 2);
  assert(wege.every(w => w.punkte.length >= 2 && w.punkte.every(p => p.length === 2 && p.every(Number.isFinite))));
  return wege;
}

/** Nach einem vorzeitig ausgelösten Kampf auf derselben Spur zurücklaufen. */
export function wehrfangRueckweg(punkte, position, erreicht) {
  assert(Number.isInteger(erreicht) && erreicht >= 0 && erreicht < punkte.length);
  const rueck = punkte.slice(0, erreicht + 1).reverse();
  if (distanz(position, rueck[0]) < .02) rueck.shift();
  return [position, ...rueck];
}

function laufweg(punkte, blick) {
  const halte = Object.fromEntries(punkte.slice(1).map((_, i) => [i + 1, { radius: HALT }]));
  return { punkte, blick, halte };
}

export function fahreFangspur(steuerung, punkte, blick, signal) {
  return fahreSpielweg(steuerung, laufweg(punkte, blick), { signal, abweichungM: ABWEICHUNG });
}

async function ausgang(figur) {
  const zustand = await figur.evaluate(o => ({ position: [o.position.x, o.position.z], blick: o.children[0]?.rotation.y }));
  assert(Number.isFinite(zustand.blick), 'Sichtbare, stehende Spielfigur erwartet');
  return zustand;
}

async function bisBegegnung(seite, weg) {
  const signalgeber = new AbortController();
  const rueckzug = seite.getByRole('button', { name: 'Zurückziehen', exact: true });
  let fertig = false;
  const beobachte = async () => {
    while (!fertig) {
      if (await rueckzug.isVisible()) { signalgeber.abort(); return; }
      await seite.waitForTimeout(100);
    }
  };
  // Beide Vorgänge werden aufgeräumt. Bei einer Begegnung lässt der Wegläufer W im finally los.
  const beobachtung = beobachte().catch(fehler => { signalgeber.abort(fehler); return fehler; });
  let bericht;
  try {
    bericht = await laufeBrowserSpielweg(seite, weg, {
      signal: signalgeber.signal, abweichungM: ABWEICHUNG,
      beiPause: ({ name }) => { throw Error('Unerwartete Pause am Fangweg: ' + name); },
    });
  } finally { fertig = true; }
  const beobachtungsfehler = await beobachtung;
  if (beobachtungsfehler) throw beobachtungsfehler;
  if (!await rueckzug.isVisible()) throw Error('Keine reguläre Wildbegegnung am Fangweg: ' + JSON.stringify(bericht.fehler));
  assert(bericht.gegangenM > 1, 'Wildbegegnung ohne gegangenen Anmarsch');
  return bericht;
}

/**
 * Auf der bereits regulär ergangenen Spielseite am Wehrhalt aufrufen.
 * Der vorhandene warteFassungen-Adapter liest beide Fassungen aus IndexedDB.
 */
export async function bereiteWehrfaengeVor({ seite, daten }, { warteFassungen }) {
  const adresse = new URL(seite.url());
  assert([...adresse.searchParams.keys()].every(k => k === 'region') &&
    [null, 'oental'].includes(adresse.searchParams.get('region')) && !adresse.hash, 'Normale Œntal-Spieladresse erwartet');
  const wege = await ladeFangwege();
  const start = wege[0].punkte[0];
  const warte = (passt, grund) => warteFassungen(seite, daten, passt, grund);
  const [basis] = await warte(([h]) => !!h?.spiel.held && h.spiel.fragmente.includes('stauwehr'), 'Ergangener Œntal-Antritt');
  assert(!basis.spiel.regenten.includes('flussvater') && !basis.spiel.talwandel);
  assert(!wege.some(weg => basis.spiel.gefangen.includes(weg.id) || basis.spiel.besiegt.includes(weg.id)));
  // Der Ortsknopf kann vor dem ersten GLB erscheinen. Erst den tatsächlich
  // eingehängten Körper binden, damit die erste Drehung seine Richtung kennt.
  const figur = await seite.waitForFunction(([x, z]) => {
    const kandidaten = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) < .8);
    if (!kandidaten?.length) return false;
    if (kandidaten.length !== 1) throw Error('Figur am Antrittshalt mehrdeutig');
    const o = kandidaten[0];
    return o.visible && Number.isFinite(o.children[0]?.rotation.y) ? o : false;
  }, start, { timeout: 15_000 });
  try {
    const vorbereiten = seite.getByRole('button', { name: 'Regentenkampf vorbereiten', exact: true });
    await vorbereiten.click();
    const aktiv = seite.getByRole('button', { name: 'Regentenvorbereitung beenden', exact: true });
    await aktiv.waitFor();
    await warte(([h]) => h?.spiel.team.length === 1 && h.spiel.team[0].kreatur === 'grathorn'
      && h.spiel.team[0].stufe === 3 && h.spiel.team[0].kp === 135, 'Regulärer Grathorn-Starter');
    const ergebnis = [];
    for (const [i, weg] of wege.entries()) {
      assert.deepEqual(weg.punkte[0], start);
      if (i > 0) {
        await vorbereiten.click();
        await aktiv.waitFor();
      }
      const anfang = await ausgang(figur);
      const punkte = [anfang.position, ...weg.punkte.slice(1)];
      const anmarsch = await bisBegegnung(seite, laufweg(punkte, anfang.blick));
      const amTier = await ausgang(figur);
      await fangeWehrtierImBrowser(seite, wehrteam[i + 1]);
      await warte(([h]) => h?.spiel.gefangen.includes(weg.id)
        && h.spiel.team[i + 1]?.kreatur === wehrteam[i + 1].kreatur
        && h.spiel.team[i + 1]?.stufe === wehrteam[i + 1].stufe, 'Individueller Fang ' + weg.id);
      // Die Streifzüge anderer Tiere kreuzen den Heimweg. Sobald der
      // Fang bestätigt ist, die Suche bis zum nächsten Aufbruch beenden.
      await aktiv.click();
      await aktiv.waitFor({ state: 'hidden' });
      const teil = anmarsch.wegpunkte.at(-1)?.nr ?? 0;
      const umkehr = wehrfangRueckweg(weg.punkte, amTier.position, teil);
      const rueck = await laufeBrowserSpielweg(seite, laufweg(umkehr, (await ausgang(figur)).blick), {
        abweichungM: ABWEICHUNG, beiPause: ({ name }) => { throw Error('Unerwartete Pause am Rückweg: ' + name); },
      });
      assert(rueck.fertig, JSON.stringify(rueck.fehler));
      ergebnis.push({ id: weg.id, anmarsch, rueck });
    }
    await seite.getByRole('button', { name: 'Stellen', exact: true }).waitFor();
    return ergebnis;
  } finally { await figur.dispose(); }
}
