/** Über den Talweg zum Werkstor und zurück zum Wehr. Keine vorgegebene Hülle. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { laufeBrowserSpielweg, spielwegAusAbschnitten } from './spielweg.mjs';

export async function antrittsweg() {
  const roh = JSON.parse(await readFile(new URL('./oental-antritt-punkte.json', import.meta.url), 'utf8'));
  const weg = spielwegAusAbschnitten(roh);
  assert.equal(weg.halte[roh.bisWehr].id, 'stauwehr');
  assert.equal(weg.halte[weg.punkte.length - 1].id, 'flussvater');
  return weg;
}

export async function pruefeOentalAntritt({ seite, oeffne, daten }, { spielbar, warteFassungen, amOrt }) {
  const weg = await antrittsweg();
  await mkdir('.cache/mess', { recursive: true });
  const ziel = await mkdtemp('.cache/mess/oental-antritt-');
  console.log('Œntal', ziel);
  const bild = name => seite.screenshot({ path: ziel + '/' + name + '.png' });
  const namen = {
    'dorf-magd': daten.magd.name,
    'terrasse-saal': daten.saal.name,
    'dorf-wirt': daten.wirt.name,
    'werk-schichtbuch': daten.werkstor.name,
  };
  const warteFokus = async dialog => {
    await dialog.locator('button:enabled:focus').waitFor();
    await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  };
  const schliessen = async dialog => {
    await warteFokus(dialog);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  };
  const auftragsknopf = (dialog, titel, name) =>
    dialog.getByText(titel, { exact: true }).locator('..').getByRole('button', { name, exact: true });
  const gefunden = id =>
    warteFassungen(seite, daten, ([h]) => h?.spiel.fragmente.includes(id), 'Regulärer Fund ' + id);

  // Neuer Fall ohne Eintrag in daten.staende. Normale Adresse und reguläre Figurwahl.
  await oeffne('/');
  await seite.getByRole('button', { name: 'Aufbrechen', exact: true }).click();
  await spielbar(seite);
  const [start] = await warteFassungen(seite, daten, ([h]) => !!h?.spiel.held, 'Bestätigter Start am Talweg');
  assert.equal(start.spiel.region, 'oental');
  amOrt(start.spiel.position, daten.startposition, 'Regulärer Einstieg am Talweg');
  assert.equal(start.spiel.fragmente.length, 0);
  await seite.waitForFunction(() => !!window.__szene);
  let wirtsbesuch = 0;
  const bericht = await laufeBrowserSpielweg(seite, weg, {
    abweichungM: .95,
    zeitlimitMs: 1800000,
    beiPause: async ({ art, name }) => {
      if (art === 'fenster') return;
      if (art !== 'fund' && art !== 'menue') throw new Error('Ungeplanter Dialog: ' + name);
      await schliessen(seite.getByRole('dialog', { name, exact: true }));
    },
    beiWegpunkt: async ({ nr, x, z, halt }) => {
      const { id, art } = halt;
      console.log('Halt', nr, id, x, z);
      await bild(String(nr).padStart(3, '0') + '-' + id);
      if (art === 'fund') {
        await gefunden(id);
        return;
      }
      if (id === 'flussvater') {
        await seite.getByRole('button', { name: 'Aktion wählen', exact: true }).waitFor();
        await seite.keyboard.press('f');
        const dialog = seite.getByRole('dialog', { name: daten.flussvater.name, exact: true });
        await dialog.getByRole('button', { name: 'Stellen', exact: true }).waitFor();
        await schliessen(dialog);
        return;
      }
      assert(namen[id], 'Unbekannter Orts-Halt ' + id);
      await seite.locator(`[data-ort="${id}"]`).waitFor();
      await seite.keyboard.press('f');
      const dialog = seite.getByRole('dialog', { name: namen[id], exact: true });
      await dialog.waitFor();
      if (id === 'dorf-magd') {
        await dialog.getByText(daten.begruessung, { exact: true }).waitFor();
        await warteFassungen(seite, daten, ([h]) => h?.spiel.orte.includes(id), 'Besuch bei der Magd');
      }
      if (id === 'terrasse-saal') {
        await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await warteFassungen(seite, daten, beide => beide.every(h => h?.spiel.letzteZuflucht === id), 'Bestätigte Rast im Saal');
        return;
      }
      if (id === 'dorf-wirt') {
        const annehmen = ++wirtsbesuch === 1;
        await auftragsknopf(dialog, 'Die letzte Kerbe', annehmen ? 'Annehmen' : 'Abschließen').click();
        await warteFassungen(seite, daten, ([h]) =>
          h?.spiel.auftraege['die-letzte-kerbe'] === (annehmen ? 'angenommen' : 'abgeholt'), 'Auftrag Pegellatte');
      }
      if (id === 'werk-schichtbuch') {
        await auftragsknopf(dialog, 'Das stehende Wasser', 'Annehmen').click();
        await auftragsknopf(dialog, 'Das stehende Wasser', 'Abschließen').click();
        await auftragsknopf(dialog, 'Was im Stau liegt', 'Annehmen').click();
        await warteFassungen(seite, daten, ([h]) =>
          h?.spiel.auftraege['was-im-stau-liegt'] === 'angenommen', 'Auftrag vom Werkstor');
      }
      await schliessen(dialog);
      if (id === 'dorf-magd' && process.env.MESS_SPIELWEG_MENUE === '1') {
        await seite.getByRole('button', { name: 'Menü', exact: true }).click();
      }
    },
  });
  await writeFile(ziel + '/gang.json', JSON.stringify(bericht));
  if (bericht.fehler) await bild('Abbruch');
  const { spur, wegpunkte, ...kurz } = bericht;
  console.log('Œntal-Antritt', JSON.stringify({ ...kurz, erreicht: wegpunkte.length, letzteStichprobe: spur.at(-1), stichproben: spur.length }));
  assert.equal(bericht.fehler, null);
  assert(bericht.fertig);
  assert.equal(bericht.wegpunkte.length, weg.punkte.length - 1);
}
