/** G-146 – gewöhnliche Eingaben am Wehr und Lesebeobachtung der beiden Speicherfassungen. */
import assert from 'node:assert/strict';
import { antrittsweg } from './oental-antritt.mjs';
import { laufeBrowserSpielweg } from './spielweg.mjs';

export const wehrteam = [
  { kreatur: 'grathorn', stufe: 3, kp: 135 },
  { kreatur: 'spuerfuchs', stufe: 26, kp: 154, id: 'spuerfuchs:269:313', name: 'Witterfuchs', punkt: [1256.90, 813.51] },
  { kreatur: 'wurzelkeiler', stufe: 20, kp: 200, id: 'wurzelkeiler:249:277', name: 'Dickichtbrecher', punkt: [890.43, 596.85] },
];
const wehrzuege = [
  ['Plattenstoß', 480, 452],
  ['Plattenstoß', 452, 452],
  ['Plattenstoß', 452, 452],
  ['Sensorsprung', 452, 334],
  ['Sensorsprung', 334, 217],
  ['Schnappbiss', 217, 177],
  ['Schnappbiss', 177, 140],
  ['Dickichtsturm', 140, 0],
];
const REGENT = 'flussvater';
const SIEG = 'regent:' + REGENT;
const SAAL = 'terrasse-saal';
const PROTOKOLL = 'flussvater-protokoll';
const KULTURAUFTRAEGE = ['nach-vorher-schmecken', 'was-am-stollen-steht', 'was-der-tresen-weiss'];
const FLUSSVATER = 'Der Flussvater';

function pruefeGegner(bild, name, kp, max, ende = null) {
  assert.deepEqual([bild.gegner, bild.kp, bild.max, bild.ende], [name, kp, max, ende],
    'Unerwarteter Bildschirmzustand vor der nächsten Eingabe');
}

export async function fuehreWehrkampf({ lies, druecke }) {
  const zuege = [];
  for (const [aktion, vorher, danach] of wehrzuege) {
    pruefeGegner(await lies(), FLUSSVATER, vorher, 480);
    await druecke(aktion);
    const bild = await lies();
    pruefeGegner(bild, FLUSSVATER, danach, 480, danach === 0 ? 'Gegner besiegt' : null);
    zuege.push({ aktion, vorher, danach, ergebnis: bild.ende });
  }
  await druecke('Weiter');
  return zuege;
}

/** Nach einer tatsächlichen vorbereiteten Wildbegegnung aufrufen. */
export async function fangeWehrtier({ lies, druecke }, tier) {
  pruefeGegner(await lies(), tier.name, tier.kp, tier.kp);
  await druecke('Fangen — 20 %');
  pruefeGegner(await lies(), tier.name, tier.kp, tier.kp, tier.name + ' ist jetzt bei Ihnen');
  await druecke('Weiter');
}

/** Liest die gerenderte Gegnerkarte und das sichtbare Ende. Auch in der CPU-Probe verwendet. */
export function liesKampfbild(root) {
  const [gegner] = root.children;
  const name = gegner.querySelector('span')?.textContent;
  const kp = [...gegner.querySelectorAll('span')].map(e => e.textContent.match(/^(\d+) \/ (\d+)$/)).find(Boolean);
  if (!kp || !name) throw Error('Gegnerkarte fehlt');
  const ende = [...root.querySelectorAll('div')].find(e => !e.childElementCount
    && (/^(Gegner besiegt|Niederlage|Zurückgezogen)$/.test(e.textContent)
      || e.textContent === name + ' ist jetzt bei Ihnen'));
  return { gegner: name, kp: Number(kp[1]), max: Number(kp[2]), ende: ende?.textContent ?? null };
}

/** Der Kampfbildschirm zeigt Karte, Zahlen und Ergebnis bereits im normalen Spiel. */
async function amKampfbildschirm(seite, spiele) {
  const flucht = seite.getByRole('button', { name: 'Zurückziehen', exact: true });
  await flucht.waitFor({ timeout: 15_000 });
  const karte = flucht.locator('xpath=../..');
  const rahmen = await karte.elementHandle();
  assert(rahmen, 'Rundenkampf-Oberfläche fehlt');
  try {
    return await spiele({
      lies: () => rahmen.evaluate(liesKampfbild),
      druecke: async aktion => {
        // Ein Move hat zusätzlich zu seinem genauen Titel sichtbare Fokusangaben im Knopf.
        const text = seite.getByText(aktion, { exact: true });
        const knopf = seite.locator('button').filter({ has: text }).or(
          seite.getByRole('button', { name: aktion, exact: true }));
        await knopf.click({ timeout: 15_000 });
        await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
      },
    });
  } finally { await rahmen.dispose(); }
}

export function fangeWehrtierImBrowser(seite, tier) {
  return amKampfbildschirm(seite, steuerung => fangeWehrtier(steuerung, tier));
}

const anzahl = (liste, id) => liste.filter(eintrag => eintrag === id).length;
const kulturzahl = (stand, id) => stand.beutel[id] ?? 0;
const siegBestaetigt = stand => !!stand && stand.regenten.includes(REGENT) && stand.besiegt.includes(SIEG);

export function pruefeSiegstand(vorher, danach) {
  assert.deepEqual(danach.regenten, [...vorher.regenten, REGENT]);
  assert.deepEqual(danach.besiegt, [...vorher.besiegt, SIEG]);
  assert(!danach.geheilt.includes(REGENT) && !danach.talwandel && !danach.fragmente.includes(PROTOKOLL),
    'Sieg allein darf weder Heilung noch Wasserwechsel noch das Protokoll auslösen');
}

export function istErsteWehrrast(stand, nachSieg) {
  return siegBestaetigt(stand) && stand.region === 'oental' && stand.letzteZuflucht === SAAL
    && stand.reviere.rasten === nachSieg.reviere.rasten + 1
    && stand.talwandel === true && !stand.geheilt.includes(REGENT);
}

export function pruefeSpaetheilung(vorher, danach, kulturen) {
  assert(vorher.talwandel && danach.talwandel && siegBestaetigt(vorher) && siegBestaetigt(danach));
  assert.deepEqual(danach.regenten, vorher.regenten);
  assert.deepEqual(danach.besiegt, vorher.besiegt);
  assert.equal(anzahl(danach.geheilt, REGENT), 1);
  assert.equal(danach.reviere.rasten, vorher.reviere.rasten);
  assert.deepEqual(danach.fragmente, vorher.fragmente, 'Protokoll braucht eine eigene Ansprache');
  const beutel = { ...vorher.beutel };
  for (const id of kulturen) {
    assert(kulturzahl(vorher, id) >= 1, 'Fehlende Reinkultur ' + id);
    if (--beutel[id] === 0) delete beutel[id];
  }
  assert.deepEqual(danach.beutel, beutel);
}

/** Nutzt die schon zu Fuß gefahrenen Stützpunkte zwischen Saal und Wehr. */
export async function wehrweg({ zurZuflucht, position, blick }) {
  const antritt = await antrittsweg();
  const saal = Object.entries(antritt.halte).find(([, halt]) => halt.id === SAAL);
  assert(saal);
  const ende = antritt.punkte.length - 1;
  const wehr = antritt.punkte.findIndex((punkt, i) => i > Number(saal[0])
    && punkt.every((zahl, achse) => zahl === antritt.punkte[ende][achse]));
  assert(wehr > Number(saal[0]) && wehr < ende, 'Rückweg fehlt am Wehr');
  const wirtsHalte = Object.entries(antritt.halte).filter(([, halt]) => halt.id === 'dorf-wirt')
    .map(([index]) => Number(index));
  assert.equal(wirtsHalte.length, 2);
  const [zumWirt, vomWirt] = wirtsHalte;
  assert.deepEqual(antritt.punkte[zumWirt], antritt.punkte[vomWirt], 'Pegellattenschleife beginnt und endet am Wirt');
  const punkte = [
    ...antritt.punkte.slice(Number(saal[0]), zumWirt + 1),
    ...antritt.punkte.slice(vomWirt + 1, wehr + 1),
  ];
  if (zurZuflucht) punkte.reverse();
  assert(Math.hypot(position[0] - punkte[0][0], position[1] - punkte[0][1]) <= .9,
    'Bitte regulär bis zum markierten Ausgangspunkt gehen');
  punkte[0] = position;
  const halt = zurZuflucht ? saal[1] : antritt.halte[ende];
  return { blick, punkte, halte: { [punkte.length - 1]: halt } };
}

async function geheWehrweg(seite, figur, zurZuflucht) {
  // Der Kindknoten ist SpielerFigur. Bei stehender Landfigur entspricht seine Gier der Steuerung.
  const ausgang = await figur.evaluate(o => ({ position: [o.position.x, o.position.z], blick: o.children[0]?.rotation.y }));
  assert(Number.isFinite(ausgang.blick), 'Sichtbare, stehende Spielerfigur fehlt');
  const bericht = await laufeBrowserSpielweg(seite, await wehrweg({ zurZuflucht, ...ausgang }), {
    abweichungM: .95,
    zeitlimitMs: 1_800_000,
    beiPause: ({ name }) => { throw Error('Unerwartete Pause am Wehrweg: ' + name); },
  });
  assert(bericht.fertig, JSON.stringify(bericht.fehler));
  return bericht;
}

/**
 * Übergabe von derselben normalen Spielseite, per Fußweg an [1076,880].
 * Die Wehrtierfänge stammen aus einer regulären Vorbereitung. Fehlende Kulturen
 * darf der Aufrufer nach der ersten Rast auf derselben Seite regulär besorgen.
 * Der vorhandene Beobachter warteFassungen öffnet ausschließlich eine Lesetransaktion.
 */
export async function pruefeWehrfolge({ seite, daten }, { warteFassungen, beschaffeReinkulturen }) {
  const adresse = new URL(seite.url());
  assert([...adresse.searchParams.keys()].every(k => k === 'region') &&
    [null, 'oental'].includes(adresse.searchParams.get('region')) && !adresse.hash, 'Normale Œntal-Spieladresse erwartet');
  const warte = (passt, beschreibung) => warteFassungen(seite, daten, passt, beschreibung);
  const [basis, rastVorher] = await warte(([h, r]) => !!h?.spiel.held && !!r, 'Regulärer Antritt mit Rastfassung');
  const vorher = basis.spiel;
  assert.equal(vorher.region, 'oental');
  assert(!vorher.regenten.includes(REGENT) && !vorher.besiegt.includes(SIEG) && !vorher.talwandel
    && !vorher.geheilt.includes(REGENT) && !vorher.fragmente.includes(PROTOKOLL));
  assert(vorher.fragmente.includes('stauwehr'));
  assert.deepEqual(vorher.team.map(({ kreatur, stufe, kp, zustand }) => ({ kreatur, stufe, kp, zustand: zustand ?? 'rein' })),
    wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, zustand: 'rein' })));
  for (const { id } of wehrteam.slice(1)) assert(vorher.gefangen.includes(id) || vorher.gefangen.includes(id + ':region:oental'));
  const kulturen = daten.flussvater.reinkulturen;
  const kulturenVoll = stand => kulturen.every(id => kulturzahl(stand, id) >= 1)
    && KULTURAUFTRAEGE.every(id => stand.auftraege[id] === 'abgeholt');
  const figur = await seite.evaluateHandle(([x, z]) => {
    const kandidaten = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(x - o.position.x, z - o.position.z) <= .9);
    if (kandidaten?.length !== 1) throw Error('Figur steht nicht eindeutig am Halt des Œntal-Antritts');
    return kandidaten[0];
  }, [1076, 880]);
  try {
    await seite.getByRole('button', { name: 'Stellen', exact: true }).click();
    const zuege = await wehrkampfImBrowser(seite);
    const [sieg, rastNachSieg] = await warte(([h]) => siegBestaetigt(h?.spiel), 'Kampfsieg am Wehr');
    pruefeSiegstand(vorher, sieg.spiel);
    assert.deepEqual(sieg.spiel.beutel, vorher.beutel);
    assert.equal(sieg.spiel.reviere.rasten, vorher.reviere.rasten);
    assert.deepEqual(rastNachSieg, rastVorher);

    const zurZuflucht = await geheWehrweg(seite, figur, true);
    await seite.locator('[data-ort="' + SAAL + '"]').waitFor();
    await seite.keyboard.press('f');
    const saal = seite.getByRole('dialog', { name: daten.saal.name, exact: true });
    await saal.getByRole('button', { name: 'Rasten', exact: true }).click();
    await saal.waitFor({ state: 'hidden' });
    const [nachRast, rast] = await warte(fassungen => fassungen.every(h => istErsteWehrrast(h?.spiel, sieg.spiel)),
      'Erste reguläre Rast mit Talwandel in beiden Fassungen');
    assert.deepEqual(nachRast.spiel, rast.spiel);

    const zumWehr = await geheWehrweg(seite, figur, false);
    if (!kulturenVoll(nachRast.spiel)) {
      assert(beschaffeReinkulturen, 'Fehlende Kulturen regulär abholen und zum Wehr zurückkehren');
      await beschaffeReinkulturen({ seite, fehlende: kulturen.filter(id => kulturzahl(nachRast.spiel, id) < 1) });
    }
    const [vorHeilung, rastVorHeilung] = await warte(([h, r]) => !!r && siegBestaetigt(h?.spiel)
      && h.spiel.talwandel && !h.spiel.geheilt.includes(REGENT) && kulturenVoll(h.spiel),
    'Bestätigte reguläre Reinkulturen vor der späteren Heilung');
    await seite.getByRole('button', { name: 'Reinkulturen einsetzen', exact: true }).click();
    const [heil, rastNachHeilung] = await warte(([h]) => h?.spiel.geheilt.includes(REGENT), 'Spätere Reinigung am Wehr');
    pruefeSpaetheilung(vorHeilung.spiel, heil.spiel, kulturen);
    assert.deepEqual(rastNachHeilung, rastVorHeilung);
    await seite.getByRole('button', { name: 'Protokoll am Wehr lesen', exact: true }).waitFor();
    return { zuege, zurZuflucht, zumWehr, sieg: sieg.spiel, rast: rast.spiel, heilung: heil.spiel };
  } finally { await figur.dispose(); }
}

export function wehrkampfImBrowser(seite) {
  return amKampfbildschirm(seite, fuehreWehrkampf);
}
