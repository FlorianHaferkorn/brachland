/** G-144. Normale HUD-Eingaben und lesende Speicherbelege am Gelege mit beiden Kadern. */
import assert from 'node:assert/strict';
import brutmutter from '../../content/regenten/brutmutter.json' with { type: 'json' };
import hinterauer from '../../content/orte/torfhuette-stecherin.json' with { type: 'json' };
import rueckmeldung from '../../content/orte/torfhuette-stecherin/rueckmeldung.json' with { type: 'json' };
import dienstkarte from '../../content/auftraege/die-karte-hinter-glas.json' with { type: 'json' };
import eiprobe from '../../content/auftraege/ein-gelege-ohne-fahl.json' with { type: 'json' };
import torfkern from '../../content/auftraege/was-unter-dem-torf-bruetet.json' with { type: 'json' };
import bericht from '../../content/auftraege/wenn-die-brutwaerme-nachlaesst.json' with { type: 'json' };
import moorweg from './moorweg-punkte.json' with { type: 'json' };
import { moorfangfolge } from './moorfang.mjs';
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { liesKampfbild, wehrteam } from './wehrkampf.mjs';

const SIEG = 'regent:' + brutmutter.id;
const REGENTEN_KP = brutmutter.werte.kp;
// Beobachtete Zugfolge aus D695 mit Grathorn und fünf gesunden Sporenhähnen in Fangreihenfolge.
const GEGNER_KP = [485, 485, 485, 441, 397, 353, 317, 281, 241, 208, 172, 133, 133, 41, 41, 0];
// Der ausgeruhte Kader vom Wehr kann das Gelege direkt stellen.
const WEHRZUEGE = [
  ['Dickichtbrecher', 500, true], ['Witterfuchs', 500, true],
  ['Sensorsprung', 441], ['Sensorsprung', 379], ['Sensorsprung', 325], ['Sensorsprung', 207],
  ['Grathorn', 207, true], ['Plattenstoß', 146], ['Plattenstoß', 146], ['Sensorsprung', 21], ['Dickichtsturm', 0],
];
const SCHUTZ = ['region', 'held', 'beutel', 'auftraege', 'regenten', 'besiegt', 'geheilt',
  'gefangen', 'gereinigt', 'fragmente', 'marke', 'begegnungen', 'reviere', 'letzteZuflucht', 'talwandel',
  'waffenStufen', 'lagerSieg'];

export async function fuehreBrutmutterkampf({ lies, druecke }, vomWehr = false) {
  const pruefeBild = async (kp, ende = null) => {
    const bild = await lies();
    assert.deepEqual([bild.gegner, bild.kp, bild.max, bild.ende], [brutmutter.name, kp, REGENTEN_KP, ende],
      'Unerwartete Gegnerkarte der Brutmutter vor der nächsten Eingabe');
  };
  await pruefeBild(REGENTEN_KP);
  const zuege = [];
  const plan = vomWehr ? WEHRZUEGE : GEGNER_KP.map((kp, i) => [i < 2 ? 'Plattenstoß' : 'Fächerschlag', kp]);
  for (const [aktion, kp, wechsel] of plan) {
    if (wechsel) await druecke('Wechseln');
    await druecke(aktion, wechsel);
    await pruefeBild(kp, kp === 0 ? 'Gegner besiegt' : null);
    zuege.push({ aktion, kp });
  }
  await druecke('Weiter');
  return zuege;
}

/** Die letzte D665-Etappe verbindet exakt dieselben Orts-Halte in beiden Richtungen. */
export function moorabschlussWege() {
  const gelege = moorweg.abschnitte.at(-1), huette = moorweg.abschnitte.at(-2);
  assert(gelege?.id === brutmutter.id && huette?.id === hinterauer.id && gelege.von === huette.bis);
  const zumGelege = moorweg.punkte.slice(gelege.von, gelege.bis + 1);
  assert(zumGelege.length >= 2 && gelege.bis === moorweg.punkte.length - 1);
  return { zumGelege, zuHinterauer: zumGelege.slice().reverse() };
}

function pruefeAntritt(s, vomWehr) {
  assert(s?.region === brutmutter.region && s.held, 'Bestätigte Figur im Fahlmoos erwartet');
  assert(s.orte.includes(hinterauer.id), 'Hinterauers Torfhütte wurde noch nicht besucht');
  assert.equal(s.auftraege[dienstkarte.id], 'abgeholt');
  assert.equal(s.auftraege[eiprobe.id], 'abgeholt');
  assert([undefined, 'angenommen'].includes(s.auftraege[torfkern.id]));
  assert([undefined, 'angenommen'].includes(s.auftraege[bericht.id]));
  assert(!s.regenten.includes(brutmutter.id) && !s.besiegt.includes(SIEG) && !s.geheilt.includes(brutmutter.id),
    'Der Antritt liegt vor dem Brutmutter-Sieg');
  assert.equal(s.beutel.torfkern ?? 0, 0);
  assert(s.beutel['regelkarte-inkubator'] >= 1 && s.beutel['eiprobe-rein'] >= 1);
  if (vomWehr) {
    assert(s.regenten.includes('flussvater') && s.talwandel);
    assert.deepEqual(s.gefangen, wehrteam.slice(1).map(t => t.id));
    assert.deepEqual(s.team, wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' })));
    return;
  }
  assert.deepEqual(s.gefangen.slice(-moorfangfolge.length), moorfangfolge.map(t => t.id), 'Bestätigte Fangreihenfolge');
  assert.deepEqual(s.team.map(k => [k.kreatur, k.stufe, k.kp, k.zustand]), [
    ['grathorn', 3, 135, 'rein'],
    ...moorfangfolge.map(t => ['sporenhahn', t.stufe, t.kp, 'rein']),
  ], 'Vollständiger, gesunder D695-Kader am Gelege erwartet');
}

function pruefeSchritt(vorher, nachher, rast, neueRast, aenderung, kampf = false, vomWehr = false) {
  assert.deepEqual(neueRast, rast, 'Die letzte Rastfassung muss unverändert sein');
  for (const feld of SCHUTZ) {
    const erwartet = Object.hasOwn(aenderung, feld) ? aenderung[feld] : vorher[feld];
    assert.deepEqual(nachher[feld], erwartet, 'Unerwartete Änderung an ' + feld);
  }
  const kader = s => s.team.map(({ kp, ...mitglied }) => mitglied);
  if (kampf) {
    assert.deepEqual(kader(nachher), kader(vorher));
    assert.deepEqual(nachher.team.map(m => m.kp), vomWehr ? [0, 0, 95] : [...moorfangfolge.map(() => 0), moorfangfolge.at(-1).kp],
      'Gespeicherte Team-KP weichen vom bestätigten Rundenkampf ab');
  } else assert.deepEqual(nachher.team, vorher.team, 'Unerwartete Änderung am Team');
}

function mitBelohnung(beutel, belohnung) {
  const neu = { ...beutel };
  for (const [id, n] of Object.entries(belohnung)) neu[id] = (neu[id] ?? 0) + n;
  return neu;
}

function mitEingesetztenKulturen(beutel) {
  const neu = { ...beutel };
  for (const id of brutmutter.reinkulturen) {
    assert(neu[id] >= 1, 'Reinkultur fehlt vor der Heilung: ' + id);
    if (--neu[id] === 0) delete neu[id];
  }
  return neu;
}

/** Die Abfolge steht unabhängig von der Eingabeoberfläche. Nur bestätigte Hüllen öffnen den nächsten Schritt. */
export async function fuehreMoorabschluss({ lies, warte, kampf, gehe, besucheHinterauer, heile, vomWehr = false }) {
  const [basis, rast] = await lies();
  assert(basis && rast, 'Beide Speicherfassungen werden benötigt');
  pruefeAntritt(basis.spiel, vomWehr);
  assert(!rast.spiel.regenten.includes(brutmutter.id) && !rast.spiel.besiegt.includes(SIEG)
    && !rast.spiel.geheilt.includes(brutmutter.id), 'Eine bereits weiter fortgeschrittene Rast passt nicht zum Antritt');
  let aktuell = basis.spiel;
  const wege = moorabschlussWege();
  const [huette] = wege.zumGelege;
  const [gelege] = wege.zuHinterauer;
  const bestaetige = async (passt, grund, aenderung, ort, kampfabschluss = false) => {
    const [stand, nachRast] = await warte(([h]) => !!h && passt(h.spiel), grund);
    assert(stand?.spiel);
    pruefeSchritt(aktuell, stand.spiel, rast, nachRast, aenderung, kampfabschluss, vomWehr);
    const [x, z] = stand.spiel.position;
    assert(Math.hypot(x - ort[0], z - ort[1]) <= 1, 'Gespeicherte Position verfehlt den Halt: ' + grund);
    aktuell = stand.spiel;
    return aktuell;
  };

  const abschliessen = (auftrag, antwort = null) => besucheHinterauer(async ort => {
    const setze = (lage, grund, extra = {}) => bestaetige(s => s.auftraege[auftrag.id] === lage, grund, {
      auftraege: { ...aktuell.auftraege, [auftrag.id]: lage }, ...extra,
    }, huette);
    if (aktuell.auftraege[auftrag.id] === undefined) {
      await ort.druecke(auftrag, 'Annehmen');
      await setze('angenommen', 'Auftrag angenommen: ' + auftrag.titel);
    }
    await ort.druecke(auftrag, 'Abschließen');
    const ergebnis = await setze('abgeholt', 'Auftrag abgeschlossen: ' + auftrag.titel,
      { beutel: mitBelohnung(aktuell.beutel, auftrag.belohnung) });
    if (antwort) await ort.warteAufAntwort(antwort);
    return ergebnis;
  });

  const zuege = await kampf();
  const sieg = await bestaetige(s => s.regenten.includes(brutmutter.id) && s.besiegt.includes(SIEG),
    'Bestätigter Sieg am Gelege', {
      regenten: [...aktuell.regenten, brutmutter.id], besiegt: [...aktuell.besiegt, SIEG],
    }, gelege, true);

  const zurProbe = await gehe(wege.zuHinterauer);
  const kern = await abschliessen(torfkern);
  const zumHeilen = await gehe(wege.zumGelege);
  const verbraucht = mitEingesetztenKulturen(aktuell.beutel);
  await heile();
  const heilung = await bestaetige(s => s.geheilt.includes(brutmutter.id), 'Bestätigte spätere Heilung am Gelege',
    { geheilt: [...aktuell.geheilt, brutmutter.id], beutel: verbraucht }, gelege);

  const zumBericht = await gehe(wege.zuHinterauer);
  const abschluss = await abschliessen(bericht, rueckmeldung.antwort);
  return { zuege, zurProbe, zumHeilen, zumBericht, sieg, kern, heilung, bericht: abschluss };
}

async function poseAmHalt(seite, halt) {
  const pose = await seite.evaluate(([x, z]) => {
    const objekte = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) <= 1);
    if (objekte?.length !== 1) throw Error('Spielfigur am ergangenen Halt fehlt oder ist mehrdeutig');
    const o = objekte[0];
    return { position: [o.position.x, o.position.z], blick: o.children[0]?.rotation.y };
  }, halt);
  assert(Number.isFinite(pose.blick), 'Sichtbare, stehende Spielfigur erwartet');
  return pose;
}

function wartetAufBild(seite) {
  return seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

export async function spieleAmGelege(seite, vomWehr) {
  await seite.getByRole('button', { name: 'Stellen', exact: true }).click();
  const dialog = seite.getByRole('dialog', { name: 'Kampf gegen ' + brutmutter.name, exact: true });
  // Erst wenn der normale Regentenauftakt abgelaufen ist, beginnt das Rundenmenü.
  await dialog.getByRole('button', { name: 'Zurückziehen', exact: true }).waitFor();
  const zuege = await fuehreBrutmutterkampf({
    lies: () => dialog.evaluate(liesKampfbild),
    async druecke(aktion, wechsel) {
      if (aktion === 'Wechseln') return dialog.locator('[data-kampf-ausloeser="wechsel"]').click();
      if (wechsel) return dialog.getByRole('button', { name: new RegExp('^' + aktion + ' ') }).click().then(() => wartetAufBild(seite));
      const knopf = aktion === 'Weiter' ? dialog.getByRole('button', { name: aktion, exact: true })
        : dialog.getByRole('button').filter({ has: seite.getByText(aktion, { exact: true }) });
      await knopf.click();
      await wartetAufBild(seite);
    },
  }, vomWehr);
  await dialog.waitFor({ state: 'hidden' });
  await seite.getByText(brutmutter.ortstexte.protokoll, { exact: true }).waitFor();
  return zuege;
}

/** Auf der regulären Seite am Ende des Gelegewegs und vor „Stellen“ aufrufen. */
export async function spieleMoorabschluss({ seite, daten }, { liesFassungen, warteFassungen }, vomWehr = false) {
  const adresse = new URL(seite.url());
  assert(adresse.searchParams.get('region') === brutmutter.region
    && [...adresse.searchParams.keys()].every(k => k === 'region') && !adresse.hash, 'Normale Fahlmoos-Spieladresse erwartet');

  const { zuHinterauer: [gelege] } = moorabschlussWege();
  return fuehreMoorabschluss({
    vomWehr,
    lies: () => liesFassungen(seite, daten.schluessel),
    warte: (passt, grund) => warteFassungen(seite, daten, passt, grund),
    async kampf() {
      await poseAmHalt(seite, gelege);
      return spieleAmGelege(seite, vomWehr);
    },
    async gehe(weg) {
      const { position, blick } = await poseAmHalt(seite, weg[0]);
      const punkte = [position, ...weg.slice(1)];
      const halte = Object.fromEntries(punkte.slice(1).map((_, i) => [i + 1, { radius: .45 }]));
      const gang = await laufeBrowserSpielweg(seite, { blick, punkte, halte }, {
        kampfpausen: true, abweichungM: .80,
        beiPause: ({ art, name }) => { throw Error('Unterbrechung auf dem Gelegeweg: ' + (name || art)); },
      });
      assert(gang.fertig, JSON.stringify(gang.fehler));
      await poseAmHalt(seite, weg.at(-1));
      return { meter: gang.gegangenM, abweichung: gang.abweichungMaxM, halte: gang.wegpunkte.length };
    },
    async besucheHinterauer(auftraege) {
      await seite.locator('[data-ort="' + hinterauer.id + '"]').click();
      const dialog = seite.getByRole('dialog', { name: hinterauer.name, exact: true });
      await dialog.waitFor();
      const bestaetigt = await auftraege({
        async druecke(auftrag, name) {
          const zeile = dialog.getByText(auftrag.titel, { exact: true }).locator('..');
          await zeile.getByRole('button', { name, exact: true }).click();
        },
        warteAufAntwort: text => dialog.getByText(text, { exact: true }).waitFor(),
      });
      await seite.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      return bestaetigt;
    },
    async heile() {
      await poseAmHalt(seite, gelege);
      const einsetzen = seite.getByRole('button', { name: 'Reinkulturen einsetzen', exact: true });
      await einsetzen.click();
      await seite.getByText(brutmutter.ortstexte.geheilt, { exact: true }).waitFor();
      await einsetzen.waitFor({ state: 'hidden' });
    },
  });
}
