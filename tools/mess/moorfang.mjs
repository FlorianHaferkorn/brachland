/** G-144. Normale Eingaben ab dem ergangenen Gelege-Halt bis zur Rückkehr. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { fangeWehrtierImBrowser } from './wehrkampf.mjs';

export const moorfangfolge = [
  { id: 'sporenhahn:121:253', stufe: 20, name: 'Fächerbalz', kp: 140 },
  { id: 'sporenhahn:142:253', stufe: 13, name: 'Sporenhahn', kp: 126 },
  { id: 'sporenhahn:172:253', stufe: 12, name: 'Sporenhahn', kp: 124 },
  { id: 'sporenhahn:111:288', stufe: 25, name: 'Fächerbalz', kp: 150 },
  { id: 'sporenhahn:108:286', stufe: 20, name: 'Fächerbalz', kp: 140 },
];
const RUECKKEHR = 'brutmutter';
const REGENTENRADIUS = 18;
const HALTRADIUS = .35;
const FANGFENSTER = 16; // Nur Begegnungen im vermessenen örtlichen Anlauf werden geprüft.
const richtung = (a, b) => Math.atan2(a[0] - b[0], a[1] - b[1]);
const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const istPunkt = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

export async function ladeMoorfangwege() {
  const wege = JSON.parse(await readFile(new URL('./moorfang-punkte.json', import.meta.url), 'utf8'));
  const erwarteteHalte = [...moorfangfolge.map(t => t.id), RUECKKEHR];
  assert.deepEqual(wege.map(w => w.id), erwarteteHalte, 'Die Fänge bestimmen die Kampfreihenfolge.');
  for (const [i, weg] of wege.entries()) {
    assert(Array.isArray(weg.punkte) && weg.punkte.length >= 2 && weg.punkte.every(istPunkt), 'Ungültige Fangspur');
    if (i) assert.deepEqual(weg.punkte[0], wege[i - 1].punkte.at(-1), 'Unterbrochene Fangspur');
  }
  assert.deepEqual(wege[0].punkte[0], wege.at(-1).punkte.at(-1), 'Rückweg endet am Antrittshalt');
  return wege;
}

/** Jeder Stützpunkt ist ein kontrollierter Halt. Der Kampf darf auf der Anfahrt beginnen. */
export function moorfangSpur(wege, { blick, start = wege[0].punkte[0] } = {}) {
  const einstieg = wege[0].punkte[0];
  assert(istPunkt(start) && abstand(start, einstieg) <= 1, 'Gelegehalt verfehlt.');
  const punkte = [start];
  const halte = {};
  for (const weg of wege) {
    for (const punkt of weg.punkte.slice(1)) {
      assert(abstand(punkte.at(-1), punkt) > .05, 'Aufeinanderfolgende Stützpunkte müssen sich unterscheiden.');
      punkte.push(punkt);
      halte[punkte.length - 1] = { radius: HALTRADIUS };
    }
    const p = punkte.length - 1;
    halte[p] = { ...halte[p], id: weg.id };
    if (weg.id === RUECKKEHR) {
      halte[p].anker = einstieg;
      halte[p].aktionsradius = REGENTENRADIUS;
    }
  }
  return { punkte, halte, blick: blick ?? richtung(punkte[0], punkte[1]) };
}

/** Derselbe Ablauf gilt für den CPU-Host und normale Eingaben auf einer vorhandenen Spielseite. */
export async function fahreMoorfangSpur(laufen, wege, fangen, beobachtung) {
  let gefangen = 0, erreicht = 0;
  const spur = moorfangSpur(wege, beobachtung);
  const bericht = await laufen(spur, {
    abweichungM: .76,
    beiPause: async ({ art, name, punkt }) => {
      const erwartet = moorfangfolge[erreicht];
      assert(art === 'rundenkampf' && erwartet && gefangen === erreicht,
        'Unerwartete Unterbrechung auf dem Fangweg: ' + (name || art));
      assert(abstand(punkt, wege[erreicht].punkte.at(-1)) <= FANGFENSTER,
        'Rundenkampf außerhalb des Fanghalts ' + erwartet.id);
      await fangen(erwartet);
      gefangen++;
    },
    beiWegpunkt: ({ halt }) => {
      if (!halt.id || halt.id === RUECKKEHR) return;
      assert.equal(halt.id, moorfangfolge[erreicht].id);
      assert.equal(gefangen, erreicht + 1, 'Kein bestätigter Fang vor dem Halt ' + halt.id);
      erreicht++;
    },
  });
  assert(bericht.fertig, JSON.stringify(bericht.fehler));
  assert.equal(gefangen, moorfangfolge.length);
  assert.equal(bericht.wegpunkte.at(-1)?.halt?.id, RUECKKEHR);
  return bericht;
}

/** Der Speicheradapter liest ausschließlich. Fang und Vorbereitung erfolgen über die sichtbaren Knöpfe. */
export async function bereiteMoorfaengeVor({ seite, daten }, { warteFassungen }) {
  const adresse = new URL(seite.url());
  assert(adresse.searchParams.get('region') === 'fahlmoos'
    && [...adresse.searchParams.keys()].every(k => k === 'region') && !adresse.hash, 'Normale Fahlmoos-Spieladresse erwartet');
  const wege = await ladeMoorfangwege();
  const warte = (passt, grund) => warteFassungen(seite, daten, ([h]) => !!h && passt(h.spiel), grund);
  const [basis] = await warte(s => s.held && s.region === 'fahlmoos'
    && s.beutel['eiprobe-rein'] === 1 && s.auftraege['ein-gelege-ohne-fahl'] === 'abgeholt',
    'Erspielte Eiprobe für die Brutmutter');
  assert(!basis.spiel.team.length && !basis.spiel.regenten.includes(RUECKKEHR));
  assert(!moorfangfolge.some(t => basis.spiel.gefangen.includes(t.id) || basis.spiel.besiegt.includes(t.id)));
  const start = wege[0].punkte[0];
  const pose = await seite.evaluate(([x, z]) => {
    const figuren = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) <= 1);
    if (figuren?.length !== 1) throw Error('Spielfigur am Gelege nicht eindeutig.');
    const o = figuren[0];
    return { start: [o.position.x, o.position.z], blick: o.children[0]?.rotation.y };
  }, start);
  assert(Number.isFinite(pose.blick), 'Sichtbare Spielfigur am Gelege erwartet.');
  await seite.getByRole('button', { name: 'Regentenkampf vorbereiten', exact: true }).click();
  const ende = seite.getByRole('button', { name: 'Regentenvorbereitung beenden', exact: true });
  await ende.waitFor();
  await warte(s => s.team.length === 1 && s.team[0].kreatur === 'grathorn' && s.team[0].stufe === 3,
    'Regulärer Grathorn-Starter');
  const bericht = await fahreMoorfangSpur(
    (spur, optionen) => laufeBrowserSpielweg(seite, spur, { ...optionen, kampfpausen: true }),
    wege,
    async tier => {
      await fangeWehrtierImBrowser(seite, tier);
      const platz = moorfangfolge.indexOf(tier) + 1;
      await warte(s => s.gefangen.includes(tier.id) && s.team[platz]?.kreatur === 'sporenhahn'
        && s.team[platz].stufe === tier.stufe, 'Bestätigter individueller Fang ' + tier.id);
    },
    pose,
  );
  await ende.click();
  await seite.getByRole('button', { name: 'Stellen', exact: true }).waitFor();
  return bericht;
}
