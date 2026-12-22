/** G-149. Reale Pad-Flanken für Wirt und Hoftorfund sowie die Steuerungshilfe am Talweg. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';

const PAD = { a: 0, b: 1, x: 2, start: 9, hoch: 12, runter: 13, links: 14 };
const ORT_ZEIT = { timeout: 8000 };
const TALWEG_ZEIT = { timeout: 5000 };
const ARTEFAKTE = '.cache/mess';

async function fokus(seite, auswahl, zeit = ORT_ZEIT) {
  const knopf = await auswahl.elementHandle(zeit);
  assert(knopf, 'Fokusziel fehlt');
  try { await seite.waitForFunction(el => el === document.activeElement, knopf, zeit); }
  finally { await knopf.dispose(); }
}

const bilder = (seite, anzahl) => seite.evaluate(async anzahl => {
  for (let i = 0; i < anzahl; i++) await new Promise(ok => requestAnimationFrame(ok));
}, anzahl);

async function figurAmStand(seite, position) {
  const finde = ([x, z]) => {
    const figuren = window.__szene?.children.filter(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .8);
    return figuren?.length === 1 ? figuren[0] : null;
  };
  return seite.waitForFunction(finde, position, ORT_ZEIT);
}

async function bewegungMessen(figur, dauer = 500) {
  return figur.evaluate(async (objekt, dauer) => {
    const start = objekt.position.clone();
    const ende = performance.now() + dauer;
    let waagerecht = 0, senkrecht = 0;
    do {
      await new Promise(ok => requestAnimationFrame(ok));
      const p = objekt.position;
      waagerecht = Math.max(waagerecht, Math.hypot(start.x - p.x, start.z - p.z));
      senkrecht = Math.max(senkrecht, Math.abs(start.y - p.y));
    } while (performance.now() < ende);
    return { waagerecht, senkrecht };
  }, dauer);
}

/** Ein später Window-Listener sieht nur die Pad-Tastendrücke, die Capture an die Welt durchlässt. */
const weltspur = seite => seite.evaluateHandle(() => {
  const codes = [];
  const lies = e => { if (e.code.startsWith('Pad:')) codes.push(e.code); };
  window.addEventListener('keydown', lies);
  return { codes, entfernen: () => window.removeEventListener('keydown', lies) };
});

const padCodes = spur => spur.evaluate(s => s.codes);

async function mitBildern(seite, name, pruefe, zeit = ORT_ZEIT) {
  await mkdir(ARTEFAKTE, { recursive: true });
  const ordner = await mkdtemp(join(ARTEFAKTE, `Bilder-${name}-`));
  const bild = datei => seite.screenshot({ path: join(ordner, `${datei}.png`), animations: 'disabled', timeout: zeit.timeout });
  try { await pruefe(bild); }
  catch (fehler) {
    await bild('Fehler').catch(() => undefined);
    throw fehler;
  } finally { console.log(name + ' · Bilder: ' + ordner); }
}

export async function pruefeWirtPad({ seite, oeffne, daten }, helfer) {
  await mitBildern(seite, 'wirt-pad-akkord', async bild => {
    const stand = daten.staende['wirt-pad-akkord'].spiel;
    await oeffne();
    await helfer.spielbar(seite);
    await helfer.warteAufSpielszene(seite);
    const figur = await figurAmStand(seite, stand.position);
    const spur = await weltspur(seite);
    try {
      const angebot = seite.locator('[data-ort="dorf-wirt"]');
      const dialog = seite.getByRole('dialog', { name: daten.wirt.name, exact: true });
      const titel = dialog.getByText('Die letzte Kerbe', { exact: true });
      const annehmen = titel.locator('..').getByRole('button', { name: 'Annehmen', exact: true });
      const feldbuch = seite.getByRole('dialog', { name: 'Spielmenü', exact: true });
      await angebot.waitFor(ORT_ZEIT);
      const pad = await helfer.standardpad(seite);
      await pad.setze([PAD.a, PAD.x], 1);
      await dialog.waitFor(ORT_ZEIT);
      await pad.setze([PAD.a], 5);
      await annehmen.waitFor(ORT_ZEIT);
      const [vorher] = await helfer.liesFassungen(seite, daten.schluessel);
      assert.equal(vorher.spiel.auftraege['die-letzte-kerbe'], stand.auftraege['die-letzte-kerbe']);
      assert.deepEqual(await padCodes(spur), [], 'A+X hat einen Sprung oder eine weitere Weltaktion durchgelassen');
      await bild('01-Wirt-A-gehalten');

      await pad.setze([]);
      // Erst aktiv mit dem Steuerkreuz zur Auftragsaktion und mit neuem A bestätigen.
      // Bei Wirt ist Annehmen oft Anfangsfokus. Ein Schritt weg und zurück belegt die Navigation.
      const istAktiv = () => annehmen.evaluate(el => el === document.activeElement);
      if (await istAktiv()) {
        await pad.druck(PAD.runter);
        assert.equal(await istAktiv(), false, 'Steuerkreuz verlässt den Anfangsfokus');
        await pad.druck(PAD.hoch);
      } else {
        const anzahl = await dialog.getByRole('button').count();
        for (let i = 0; i < anzahl && !await istAktiv(); i++) await pad.druck(PAD.runter);
      }
      await fokus(seite, annehmen);
      await pad.setze([PAD.a], 5);
      const [angenommen] = await helfer.warteFassungen(seite, daten, ([h]) =>
        h?.spiel.auftraege['die-letzte-kerbe'] === 'angenommen', 'Die letzte Kerbe nur angenommen');
      assert.equal(angenommen.spiel.auftraege['die-letzte-kerbe'], 'angenommen');
      await dialog.getByRole('button', { name: /Schließen/ }).waitFor(ORT_ZEIT);
      await titel.locator('..').getByRole('button', { name: 'Abschließen', exact: true }).waitFor(ORT_ZEIT);
      await bild('02-Wirt-Angenommen');
      await pad.setze([]);

      await pad.setze([PAD.start], 4);
      await dialog.waitFor({ state: 'hidden', ...ORT_ZEIT });
      await fokus(seite, angebot);
      await feldbuch.waitFor({ state: 'hidden', ...ORT_ZEIT });
      await pad.setze([]);
      const ruhe = await bewegungMessen(figur);
      assert(ruhe.senkrecht < .15 && ruhe.waagerecht < .15, 'Unerwartete Weltbewegung nach Ansprechen: ' + JSON.stringify(ruhe));
      assert.deepEqual(await padCodes(spur), [], 'Ein Ort- oder Schließdruck erreichte die Welt');
      await bild('03-Wirt-Rueckkehr');

      await pad.druck(PAD.start);
      await feldbuch.waitFor(ORT_ZEIT);
      await pad.druck(PAD.start);
      await feldbuch.waitFor({ state: 'hidden', ...ORT_ZEIT });
      // Positivkontrolle im laufenden Spiel. Die echte Figur hebt nach frischem A vom Boden ab.
      const boden = await figur.evaluate(o => o.position.y);
      await pad.druck(PAD.a);
      await seite.waitForFunction(([o, y]) => o.position.y - y > .2, [figur, boden], ORT_ZEIT);
      assert.deepEqual(await padCodes(spur), ['Pad:A']);
      console.log('Wirt: Ruhe und frischer Sprung bestätigt', ruhe);
    } finally {
      await spur.evaluate(s => s.entfernen());
      await spur.dispose();
      await figur.dispose();
    }
  });
}

/** Fund öffnet am gespeicherten Punkt beim ersten Szenenbild. A muss daher schon beim Laden gehalten werden. */
async function padVorverbinden(seite) {
  await seite.addInitScript(() => {
    const pad = { id: 'BRACHLAND Standardpad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, value: Number(i === 0) })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  });
}

function padSetzen(seite, tasten) {
  return seite.evaluate(async tasten => {
    for (const [i, knopf] of navigator.getGamepads()[0].buttons.entries()) {
      knopf.pressed = tasten.includes(i);
      knopf.value = Number(knopf.pressed);
    }
    await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
  }, tasten);
}

async function bUeberFundschluss(seite, schwelleS) {
  return seite.evaluate(async ({ a, b, schwelleS }) => {
    const pad = navigator.getGamepads()[0];
    const huelle = document.getElementById('fundtext-titel')?.parentElement?.parentElement;
    if (!huelle || huelle.inert) throw Error('Fundtext fehlt vor A+B');
    const setze = (i, wert) => { pad.buttons[i].pressed = wert; pad.buttons[i].value = Number(wert); };
    const beginn = performance.now();
    const dauer = await new Promise((ok, fehler) => {
      const beobachtung = new MutationObserver(() => {
        if (!huelle.inert) return;
        // React hat den Fund geschlossen. B bleibt konzeptionell bis hier gedrückt.
        setze(b, false);
        clearTimeout(grenze);
        beobachtung.disconnect();
        ok(performance.now() - beginn);
      });
      const grenze = setTimeout(() => {
        beobachtung.disconnect();
        setze(b, false);
        fehler(Error('Der Fund ließ sich mit frischem A nicht schließen.'));
      }, 8000);
      beobachtung.observe(huelle, { attributes: true, attributeFilter: ['inert'] });
      setze(b, true);
      setze(a, true);
    });
    if (dauer >= schwelleS * 1000) throw Error('B war zu lange gehalten, Tipp-Gegenprobe ungültig: ' + dauer + ' ms');
    return dauer;
  }, { a: PAD.a, b: PAD.b, schwelleS });
}

export async function pruefeFundPad({ seite, oeffne, daten }, helfer) {
  const schwelleS = await daten.padBSchwelle();
  await mitBildern(seite, 'fund-pad-rueckkehr', async bild => {
    await padVorverbinden(seite);
    await oeffne();
    const dialog = seite.getByRole('dialog', { name: daten.fund.titel, exact: true });
    const weiter = dialog.getByRole('button', { name: 'Weiter', exact: true });
    await fokus(seite, weiter);
    await helfer.warteAufSpielszene(seite);
    const figur = await figurAmStand(seite, daten.staende['fund-pad-rueckkehr'].spiel.position);
    const spur = await weltspur(seite);
    try {
      await bilder(seite, 6);
      await fokus(seite, weiter);
      const [gefunden] = await helfer.warteFassungen(seite, daten, ([h]) =>
        h?.spiel.fragmente.includes(daten.fund.id), 'Am Hoftor einmal gefunden');
      assert.equal(gefunden.spiel.fragmente.filter(id => id === daten.fund.id).length, 1);
      await bild('01-Fund-A-gehalten');

      await padSetzen(seite, []); // Der seit dem Laden gehaltene Druck ist noch kein Weiter.
      await fokus(seite, weiter);
      const vor = await figur.evaluate(o => [o.position.x, o.position.y, o.position.z]);
      const dauer = await bUeberFundschluss(seite, schwelleS);
      await dialog.waitFor({ state: 'hidden', ...ORT_ZEIT });
      await bilder(seite, 4); // A bleibt über den Rückweg gehalten.
      await padSetzen(seite, []);
      const ruhe = await bewegungMessen(figur);
      const nach = await figur.evaluate(o => [o.position.x, o.position.y, o.position.z]);
      assert(Math.hypot(nach[0] - vor[0], nach[2] - vor[2]) < .2 && ruhe.waagerecht < .15,
        'Figur ist nach dem Fund ungewollt gerollt: ' + JSON.stringify({ vor, nach, ruhe }));
      assert.deepEqual(await padCodes(spur), [], 'Aus dem Fund gelangte ein Sprung oder eine Rolle in die Welt');
      const ausdauer = seite.getByRole('meter', { name: 'Ausdauer', exact: true });
      const ausdauerVorRolle = Number(await ausdauer.getAttribute('aria-valuenow'));
      assert(ausdauerVorRolle >= 98, 'Die verworfene Rolle darf keine Ausdauer kosten');
      await bild('02-Fund-Rueckkehr');

      // Frischer B-Tipp in der Welt muss als Aktion ankommen und echte Ausdauer kosten.
      // Halten und Loslassen im selben Browserkontext vermeidet Prozesslaufzeit im Zeitfenster.
      const tippDauer = await seite.evaluate(async b => {
        const knopf = navigator.getGamepads()[0].buttons[b];
        const beginn = performance.now();
        knopf.pressed = true; knopf.value = 1;
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
        knopf.pressed = false; knopf.value = 0;
        return performance.now() - beginn;
      }, PAD.b);
      assert(tippDauer < schwelleS * 1000, 'Frische B-Positivkontrolle war kein kurzer Tipp');
      const balken = await ausdauer.elementHandle(ORT_ZEIT);
      assert(balken, 'Ausdaueranzeige fehlt nach Fundrückkehr');
      try {
        await seite.waitForFunction(([el, wert]) => Number(el.getAttribute('aria-valuenow')) <= wert - 12,
          [balken, ausdauerVorRolle], ORT_ZEIT);
      } finally { await balken?.dispose(); }
      assert.deepEqual(await padCodes(spur), ['Pad:B:tippen']);
      await bild('03-Fund-Frische-Rolle');
      console.log('Fund: B-Tipp nach Abschluss verworfen, frische Rolle bestätigt', { dauer, vor, nach });
    } finally {
      await spur.evaluate(s => s.entfernen());
      await spur.dispose();
      await figur.dispose();
    }
  });
}

export async function talwegProfil(quelle) {
  const { sichereFreieBelegung, ladeFreieBelegung, karteMit, belege } = await quelle('src/spieler/eingabe.ts');
  const { erzeugeSpeicher } = await quelle('src/spiel/einstellungen.ts');
  const eintraege = new Map();
  const speicher = { getItem: key => eintraege.get(key) ?? null, setItem: (key, wert) => eintraege.set(key, wert) };
  // Beide Sprint-Standards ersetzen, damit die Probe das alte Umschalt-Label eindeutig erkennt.
  const sprint = belege({}, 'rennen', 0, 'KeyN');
  assert.ok(sprint.ok);
  const kamera = belege(sprint.frei, 'zielen', 0, 'KeyM');
  assert.ok(kamera.ok);
  sichereFreieBelegung(speicher, { ...kamera.frei, rennen: ['KeyN'] });
  const karte = karteMit(ladeFreieBelegung(speicher));
  assert.deepEqual(karte.rennen, ['KeyN', 'Pad:L3', 'Pad:B:halten']);
  assert.deepEqual(karte.zielen, ['KeyM', 'Pad:R3']);
  const einstellungen = erzeugeSpeicher({ speicher });
  assert(einstellungen.setze('rennen-modus', 'umschalten'));
  assert.equal(erzeugeSpeicher({ speicher }).wert('rennen-modus'), 'umschalten');
  return [...eintraege];
}

async function lesbar(locator) {
  const geo = await locator.evaluate(el => {
    const zeile = el.getBoundingClientRect();
    const sicht = { oben: 0, links: 0, unten: innerHeight, rechts: innerWidth };
    for (let vorfahr = el.parentElement; vorfahr; vorfahr = vorfahr.parentElement) {
      const stil = getComputedStyle(vorfahr), r = vorfahr.getBoundingClientRect();
      if (/auto|scroll|clip|hidden/.test(stil.overflowY)) {
        sicht.oben = Math.max(sicht.oben, r.top); sicht.unten = Math.min(sicht.unten, r.bottom);
      }
      if (/auto|scroll|clip|hidden/.test(stil.overflowX)) {
        sicht.links = Math.max(sicht.links, r.left); sicht.rechts = Math.min(sicht.rechts, r.right);
      }
    }
    return { sichtbar: zeile.height > 0 && zeile.top >= sicht.oben - 1 && zeile.bottom <= sicht.unten + 1
      && zeile.left >= sicht.links - 1 && zeile.right <= sicht.rechts + 1, zeile: zeile.toJSON(), sicht };
  });
  assert(geo.sichtbar, 'Zeile liegt teilweise außerhalb der sichtbaren Menüfläche: ' + JSON.stringify(geo));
}

export async function pruefeTalwegSteuerung({ seite, oeffne, daten }, helfer) {
  const gespeichert = await daten.talwegProfil();
  await seite.setViewportSize({ width: 640, height: 360 });
  await seite.addInitScript(eintraege => eintraege.forEach(([key, wert]) => localStorage.setItem(key, wert)), gespeichert);
  await oeffne('/');
  await seite.getByRole('button', { name: 'Aufbrechen', exact: true }).click();
  await helfer.spielbar(seite);
  const [stand] = await helfer.warteFassungen(seite, daten, ([h]) => !!h?.spiel.held, 'Bestätigter Start am Talweg');
  assert.equal(stand.spiel.region, 'oental');
  assert.equal(stand.spiel.fragmente.length, 0);
  helfer.amOrt(stand.spiel.position, daten.startposition, 'Regulärer Einstieg am Talweg');
  await helfer.warteAufSpielszene(seite);

  const pad = await helfer.standardpad(seite);
  const spielfeld = seite.getByRole('main', { name: 'Spielfeld', exact: true });
  const feldbuch = seite.getByRole('dialog', { name: 'Spielmenü', exact: true });
  const karte = feldbuch.getByRole('button', { name: 'Karte', exact: true });
  const hilfe = feldbuch.getByRole('button', { name: 'Steuerung', exact: true });
  const einstellungen = seite.getByRole('dialog', { name: 'Einstellungen', exact: true });
  const steuerung = einstellungen.getByRole('heading', { name: 'Steuerung', exact: true });
  const zeile = name => einstellungen.locator('dt').filter({ hasText: name }).locator('..');
  const sprint = zeile(/^Sprint$/);
  const kamera = zeile(/^Kamera zentrieren/);
  await mitBildern(seite, 'talweg-steuerung', async bild => {
    for (const mitPad of [false, true]) {
      const geraet = mitPad ? 'pad' : 'tastatur';
      const taste = (nr, name) => mitPad ? pad.druck(nr) : seite.keyboard.press(name);
      await taste(PAD.start, 'Escape');
      await fokus(seite, karte, TALWEG_ZEIT);
      await feldbuch.getByRole('heading', { name: 'Vom Talweg zur Magd', exact: true }).waitFor(TALWEG_ZEIT);
      await feldbuch.getByText(/Kampf, Sprint und Kamera.*Feldbuch unter „Steuerung“/).waitFor(TALWEG_ZEIT);
      await taste(PAD.links, 'Shift+Tab');
      await fokus(seite, hilfe, TALWEG_ZEIT);
      await lesbar(hilfe);
      await taste(PAD.a, 'Enter');
      await fokus(seite, steuerung, TALWEG_ZEIT);
      // Wie bei den vorhandenen Menüfällen: den Fokuswechsel über zwei Bilder abschließen lassen.
      await bilder(seite, 2);

      for (let i = 0; i < 5; i++) await taste(PAD.runter, 'Tab');
      await fokus(seite, sprint, TALWEG_ZEIT);
      assert.deepEqual(await sprint.locator('kbd').allTextContents(), ['N', 'Pad L3 (linken Stick drücken)', 'Pad B halten (ab 0,3 s)']);
      assert.match(await sprint.innerText(), /Umschalten.*erneut auslösen/i);
      await lesbar(sprint);
      await bild(geraet + '-sprint');

      await taste(PAD.runter, 'Tab');
      await fokus(seite, kamera, TALWEG_ZEIT);
      assert.deepEqual(await kamera.locator('kbd').allTextContents(), ['M', 'Pad R3 (rechten Stick drücken)']);
      await lesbar(kamera);
      await bild(geraet + '-kamera');

      await taste(PAD.b, 'Escape');
      await fokus(seite, hilfe, TALWEG_ZEIT);
      assert.equal(await karte.getAttribute('aria-pressed'), 'true');
      await taste(PAD.start, 'Escape');
      await feldbuch.waitFor({ state: 'hidden', ...TALWEG_ZEIT });
      await fokus(seite, spielfeld, TALWEG_ZEIT);
      console.log(geraet + ': Hilfe, Sprint, Kamera und Rückweg bei 640×360');
    }
  }, TALWEG_ZEIT);
}
