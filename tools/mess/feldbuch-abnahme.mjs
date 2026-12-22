import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ZEIT = { timeout: 8_000 };
const PAD = { a: 0, b: 1, lb: 4, rb: 5, start: 9, rechts: 15 };

async function fokus(seite, ziel) {
  const aktiv = await ziel.elementHandle(ZEIT);
  assert(aktiv, 'Lesefokus fehlt');
  try {
    await seite.waitForFunction(el => el === document.activeElement, aktiv, ZEIT);
  } finally { await aktiv.dispose(); }
}

async function ganzLesbar(ziel) {
  assert(await ziel.evaluate(el => {
    const k = el.getBoundingClientRect();
    let oben = 0, unten = innerHeight, links = 0, rechts = innerWidth;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const css = getComputedStyle(p), r = p.getBoundingClientRect();
      if (/auto|scroll|clip|hidden/.test(css.overflowY)) {
        oben = Math.max(oben, r.top); unten = Math.min(unten, r.bottom);
      }
      if (/auto|scroll|clip|hidden/.test(css.overflowX)) {
        links = Math.max(links, r.left); rechts = Math.min(rechts, r.right);
      }
    }
    return k.height > 0 && k.top >= oben - 2 && k.bottom <= unten + 2 && k.left >= links - 2 && k.right <= rechts + 2;
  }), 'Fokussierte Zeile ist abgeschnitten: ' + await ziel.innerText());
}

async function bisFokus(seite, ziel, taste) {
  for (let i = 0; i < 24; i++) {
    if (await ziel.evaluate(el => el === document.activeElement)) return;
    await taste();
  }
  await fokus(seite, ziel);
}

/** Prüft Bewegung auch bei einem Hindernis in der anfänglichen Blickrichtung. */
async function inBewegung(seite, figur, punkt, pruefe) {
  for (const taste of ['w', 'd', 's', 'a']) {
    const [x, , z] = await punkt();
    await seite.keyboard.down(taste);
    try {
      try {
        await seite.waitForFunction(([o, x, z]) => Math.hypot(o.position.x - x, o.position.z - z) > .3,
          [figur, x, z], { timeout: 2500 });
      } catch (fehler) {
        if (fehler.name !== 'TimeoutError') throw fehler;
        continue;
      }
      await pruefe?.();
      return;
    } finally { await seite.keyboard.up(taste); }
  }
  assert.fail('Die Figur kam in keiner Bewegungsrichtung vom Ausgangspunkt weg.');
}

/** Wird durch spielabnahme.mjs mit dem Kulturweg-Spielstand und dem echten Pad-Poller aufgerufen. */
export async function pruefeFeldbuch({ seite, oeffne, spielbar, standardpad, warteAufSpielszene, position, breite, hoehe }) {
  await seite.setViewportSize({ width: breite, height: hoehe });
  await oeffne('/');
  await spielbar(seite);
  await warteAufSpielszene(seite);
  const [x, z] = position;
  await seite.waitForFunction(([x, z]) => window.__szene?.children.some(o =>
    o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .8), position, ZEIT);
  const figur = await seite.evaluateHandle(([x, z]) => window.__szene.children.find(o =>
    o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .8), [x, z]);
  const punkt = () => figur.evaluate(o => [o.position.x, o.position.y, o.position.z]);
  const pad = await standardpad(seite);

  const dialog = seite.getByRole('dialog', { name: 'Spielmenü', exact: true });
  const register = dialog.getByRole('navigation', { name: 'Feldbuchregister' });
  const karte = register.getByRole('button', { name: 'Karte', exact: true });
  const beutel = register.getByRole('button', { name: 'Beutel', exact: true });
  const heft = register.getByRole('button', { name: 'Heft', exact: true });
  const panel = dialog.getByRole('region', { name: 'Menüinhalt', exact: true });
  const taste = name => seite.keyboard.press(name);
  const bilderBasis = resolve('.cache/bilder/D712-Feldbuch');
  await mkdir(bilderBasis, { recursive: true });
  const ordner = await mkdtemp(join(bilderBasis, `Bilder-${breite}x${hoehe}-`));
  const bild = async name => {
    await seite.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
    });
    await seite.screenshot({ path: join(ordner, `${name}.png`), animations: 'disabled' });
  };
  // Ein später Window-Listener sieht nur die nicht abgefangenen keydown-Ereignisse.
  const spur = await seite.evaluateHandle(() => {
    const codes = [];
    const lies = e => codes.push(e.code);
    window.addEventListener('keydown', lies);
    return { codes, entfernen: () => window.removeEventListener('keydown', lies) };
  });
  const spieleingaben = () => spur.evaluate(s => s.codes.filter(code =>
    ['Pad:A', 'Pad:RB', 'Space', 'KeyJ', 'KeyK', 'KeyU'].includes(code)));

  try {
    // Menü mitten im Gehen und im selben Pad-Bild wie Sprung und Angriff anfordern.
    await bild('00-Welt');
    try {
      await inBewegung(seite, figur, punkt, async () => {
        await pad.setze([PAD.a, PAD.rb, PAD.start]);
        await fokus(seite, karte);
      });
    } finally { await pad.setze([]); }
    assert.deepEqual(await spieleingaben(), [], 'Start mit A/RB hat eine Eingabe bis in die Welt durchgelassen');
    assert.equal(await karte.getAttribute('aria-pressed'), 'true');
    assert.equal(await dialog.getByRole('heading', { name: 'Feldbuch', exact: true }).count(), 1);
    const halt = await punkt();
    await taste('Space');
    await taste('j');
    await taste('k');
    await taste('u');
    assert.deepEqual(await spieleingaben(), [], 'Sprung, Angriff, Rolle oder Block sind durch das offene Menü gelangt');
    assert.deepEqual(await punkt(), halt, 'Die Figur bewegt sich während des offenen Feldbuchs');
    await bild('01-Karte');

    // Tab prüft Reihenfolge und Umkehr, ohne das gewählte Register zu ändern.
    await taste('Tab');
    await fokus(seite, beutel);
    assert.equal(await karte.getAttribute('aria-pressed'), 'true');
    await taste('Shift+Tab');
    await fokus(seite, karte);

    const beschreibung = panel.locator('#karten-wegtext');
    const dritte = panel.getByRole('listitem').filter({ hasText: /Quellwasserprobe.*Abholen beim Wirt/ });
    const grafik = panel.getByRole('img', { name: 'Regionskarte' });
    const ziel = panel.locator('#karten-auftragsziel');
    await bisFokus(seite, beschreibung, () => taste('Tab'));
    assert.equal(await beschreibung.getAttribute('aria-describedby'), 'karten-wegbeschreibung');
    await bisFokus(seite, dritte, () => pad.druck(PAD.rechts));
    await ganzLesbar(dritte);
    await bild('02-Karte-Kulturen');
    await bisFokus(seite, grafik, () => pad.druck(PAD.rechts));
    assert.match(await grafik.getAttribute('aria-describedby') ?? '', /karten-auftragsziel/);
    await pad.druck(PAD.rechts);
    await fokus(seite, ziel);
    await ganzLesbar(ziel);
    assert.ok((await ziel.innerText()).trim());

    // RB und LB blättern und versetzen den Fokus unabhängig von der Leseposition.
    await pad.druck(PAD.rb);
    await fokus(seite, beutel);
    const sud = panel.getByRole('button', { name: /Kräutersud/ });
    await bisFokus(seite, sud, () => taste('Tab'));
    await pad.druck(PAD.a);
    assert.equal(await sud.getAttribute('aria-pressed'), 'true');
    const detail = panel.getByRole('region', { name: 'Ausgewählter Gegenstand' });
    assert.match(await detail.innerText(), /Kräutersud.*Heilt bis zu 35\s*%.*Im Rundenkampf/s);
    await bild('03-Beutel');
    await pad.druck(PAD.rb);
    await fokus(seite, heft);
    const fund = panel.locator('summary').first();
    await bisFokus(seite, fund, () => taste('Tab'));
    await taste('Enter');
    assert.equal(await fund.evaluate(el => el.parentElement.open), true);
    await bild('04-Heft');
    await pad.druck(PAD.lb);
    await fokus(seite, beutel);
    assert.equal(await sud.getAttribute('aria-pressed'), 'true', 'Die frühere Beutelauswahl blieb nicht erhalten');
    await panel.getByRole('button', { name: /Saatgut, rein/ }).click();
    assert.match(await detail.innerText(), /Saatgut, rein/);

    const einstellungen = dialog.getByRole('button', { name: 'Einstellungen', exact: true });
    await einstellungen.click();
    const settings = seite.getByRole('dialog', { name: 'Einstellungen', exact: true });
    await fokus(seite, settings.getByRole('button', { name: 'Zurück', exact: true }));
    await bild('05-Einstellungen');
    await pad.druck(PAD.b);
    await fokus(seite, einstellungen);

    const plaetze = dialog.getByRole('button', { name: 'Spielstände', exact: true });
    await plaetze.click();
    const liste = seite.getByRole('dialog', { name: 'Spielstände', exact: true });
    await liste.getByText(/Platz 1/).first().waitFor(ZEIT);
    await bild('06-Spielstände');
    await liste.getByRole('button', { name: 'Auf Platz 2 neu starten', exact: true }).click();
    const frage = seite.getByRole('alertdialog', { name: 'Neues Spiel auf Platz 2', exact: true });
    await fokus(seite, frage.getByRole('button', { name: 'Abbrechen', exact: true }));
    await bild('07-Spielstand-Rueckfrage');
    await pad.druck(PAD.b);
    await fokus(seite, liste.getByRole('button', { name: 'Auf Platz 2 neu starten', exact: true }));
    await taste('Escape');
    await fokus(seite, plaetze);
    assert.equal(await beutel.getAttribute('aria-pressed'), 'true');
    assert.equal(await panel.getByRole('button', { name: /Saatgut, rein/ }).getAttribute('aria-pressed'), 'true');

    assert.deepEqual(await spieleingaben(), [], 'Vor dem Schließakkord gelangte eine Menüeingabe in die Welt');
    // Der gleiche Akkord beim Schließen bestätigt weder die Auswahl noch eine Weltaktion.
    await pad.setze([PAD.a, PAD.rb, PAD.start]);
    await dialog.waitFor({ state: 'hidden', ...ZEIT });
    await pad.setze([]);
    assert.deepEqual(await spieleingaben(), [], 'A/RB nach Start sind beim Schließen durchgerutscht');
    await fokus(seite, seite.getByRole('main', { name: 'Spielfeld', exact: true }));
    await inBewegung(seite, figur, punkt);
    // A allein soll nach der Freigabe wieder die Welt erreichen.
    await pad.druck(PAD.a);
    assert.deepEqual(await spieleingaben(), ['Pad:A']);
    await bild('08-Rueckkehr');
    console.log(`Feldbuch ${breite}×${hoehe}: ${ordner}`);
  } catch (fehler) {
    await bild('Fehler').catch(() => undefined);
    console.error(`Feldbuch ${breite}×${hoehe}: ${ordner}`);
    throw fehler;
  } finally {
    await spur.evaluate(s => s.entfernen());
    await spur.dispose();
    await figur.dispose();
  }
}
