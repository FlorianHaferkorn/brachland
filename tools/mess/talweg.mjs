/** Normaler Œntal-Start, ab Aufbrechen. Aufruf: node tools/mess/talweg.mjs --port 4173 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { playwright } from './pw.mjs';

const STRECKE = 30;
const ZEITLIMIT = 85_000;
const HUD = '[aria-label="Zustand der Spielfigur"]';
const KAMPF = '[data-kampf], [data-kampfmenue]';
const METAL = ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];

const { values } = parseArgs({ options: {
  port: { type: 'string' }, fixtures: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log('node tools/mess/talweg.mjs --port <laufender lokaler Produktionsserver> | --fixtures');
  process.exit(0);
}

const json = async pfad => JSON.parse(await readFile(new URL(pfad, import.meta.url), 'utf8'));
const [weg, lehrstrecke, region, belegung, einstellungen] = await Promise.all([
  json('./oental-antritt-punkte.json'), json('../../content/strecken/weg-nach-brannburg.json'),
  json('../../content/regions/oental.json'), json('../../content/belegung.json'),
  json('../../content/einstellungen.json'),
]);
const blick = lehrstrecke.start.blick * Math.PI / 180;
const start = weg.start;
assert.equal(weg.region, lehrstrecke.region);
assert.equal(weg.region, region.id);
assert(Math.abs(weg.blick - blick) < 1e-8, 'Talwegblick und Startinhalt stimmen nicht überein');
assert.deepEqual(weg.punkte[0], start);
const [sued, west, nord, ost] = region.bbox;
assert(Math.hypot(lehrstrecke.start.ort[0] - (sued + nord) / 2, lehrstrecke.start.ort[1] - (west + ost) / 2) < 1e-8,
  'Der Startinhalt liegt nicht im Mittelpunkt von Œntal');
assert.deepEqual(start, [0, 0], 'Der Start liegt im Mittelpunkt von Œntal');
const tasten = belegung.aktionen;
for (const [id, code] of [
  ['vor', 'KeyW'], ['rennen', 'ShiftLeft'], ['angriff_leicht', 'KeyJ'], ['angriff_schwer', 'KeyI'], ['rolle', 'KeyK'],
]) {
  assert(tasten.find(taste => taste.id === id)?.tasten.includes(code), 'Standardbelegung fehlt: ' + id);
}
assert.equal(einstellungen.einstellungen.find(e => e.id === 'rennen-modus')?.standard, 'halten');

function pruefeLauf(lauf, sprint) {
  assert(lauf.ziel && lauf.ziel.vor >= STRECKE, '30 m Vorwärtsweg wurden nicht erreicht');
  assert(lauf.ziel.zeitMs > 0, 'Eingabezeit fehlt');
  assert(lauf.maxQuer < 2, 'Die Figur hat den geraden Prüfabschnitt verlassen');
  assert(lauf.lebenVoll && lauf.kraftVoll, 'Der trockene Talweg muss Leben und Ausdauer auf 100 % lassen');
  assert.equal(lauf.sprintGesehen, sprint, 'Sprintanzeige passt nicht zur gehaltenen Taste');
}

function vergleicheLaeufe(gehen, sprint) {
  assert(Math.hypot(gehen.start.x - sprint.start.x, gehen.start.y - sprint.start.y,
    gehen.start.z - sprint.start.z) < 0.1, 'Gehen und Sprint müssen am selben Punkt beginnen');
  assert(sprint.ziel.zeitMs < gehen.ziel.zeitMs, 'Shift+W muss schneller als W sein');
}

if (values.fixtures) {
  const lauf = { start: { x: 0, y: 190, z: 0 }, ziel: { vor: STRECKE, zeitMs: 3700 },
    maxQuer: 0.1, lebenVoll: true, kraftVoll: true, sprintGesehen: true };
  pruefeLauf(lauf, true);
  assert.throws(() => pruefeLauf({ ...lauf, ziel: { vor: 29, zeitMs: 3700 } }, true), /30 m/);
  assert.throws(() => pruefeLauf({ ...lauf, sprintGesehen: false }, true), /Sprintanzeige/);
  assert.throws(() => pruefeLauf({ ...lauf, kraftVoll: false }, true), /Ausdauer/);
  const gehen = { ...lauf, sprintGesehen: false, ziel: { ...lauf.ziel, zeitMs: 7016 } };
  pruefeLauf(gehen, false);
  vergleicheLaeufe(gehen, lauf);
  assert.throws(() => vergleicheLaeufe(gehen, { ...lauf, start: { ...lauf.start, x: 1 } }), /selben Punkt/);
  assert.throws(() => vergleicheLaeufe(gehen, gehen), /schneller/);
  console.log(JSON.stringify({ region: weg.region, start, blick, meter: STRECKE, metal: METAL }));
  process.exit(0);
}

const port = Number(values.port);
assert(/^\d+$/.test(values.port ?? '') && Number.isInteger(port) && port > 0 && port <= 65535, '--port fehlt oder ist ungültig');
const ursprung = 'http://127.0.0.1:' + port;
const { chromium } = await playwright();
const browser = await chromium.launch({ args: [...METAL, '--disable-background-networking'] });

function hud(seite, name) {
  return seite.locator(HUD).getByRole('meter', { name, exact: true });
}

async function warteVoll(seite) {
  await seite.waitForFunction(hud => {
    const wert = name => document.querySelector(hud + ' [role="meter"][aria-label="' + name + '"]')
      ?.getAttribute('aria-valuenow');
    return wert('Ausdauer') === '100' && wert('Leben') === '100';
  }, HUD, { timeout: 8000 });
}

async function beginne(seite) {
  await seite.addInitScript(kampf => {
    const beobachte = knoten => knoten instanceof Element && (knoten.matches(kampf) || knoten.querySelector(kampf));
    window.__talwegKampf = false;
    new MutationObserver(aenderungen => {
      if (document.querySelector(kampf) || aenderungen.some(e => [...e.addedNodes].some(beobachte))) {
        window.__talwegKampf = true;
      }
    }).observe(document, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['data-kampf', 'data-kampfmenue'] });
  }, KAMPF);
  const ankunft = await seite.goto(ursprung + '/', { waitUntil: 'domcontentloaded' });
  assert(ankunft?.ok(), 'Lokaler Spielstart fehlt');
  await seite.getByRole('button', { name: 'Aufbrechen', exact: true }).click({ timeout: ZEITLIMIT });
  await seite.waitForFunction(([x, z]) => window.__szene?.children.some(o =>
    o.type === 'Object3D' && o.children.length > 0 && Math.hypot(o.position.x - x, o.position.z - z) < 0.2),
  start, { timeout: ZEITLIMIT });
  await seite.waitForLoadState('networkidle', { timeout: ZEITLIMIT });
  await warteVoll(seite);
  assert.equal(seite.url(), ursprung + '/', 'Der Start muss ohne Messparameter erfolgen');
  await seite.evaluate(({ start: [x, z], blick, hud, strecke }) => {
    const kandidaten = window.__szene.children.filter(o => o.type === 'Object3D' && o.children.length > 0
      && Math.hypot(o.position.x - x, o.position.z - z) < 0.2);
    if (kandidaten.length !== 1) throw Error('Spielfigur am Talweg fehlt oder ist mehrdeutig');
    const figur = kandidaten[0];
    const lesen = () => {
      if (figur.parent !== window.__szene) throw Error('Talwegfigur hat die Szene verlassen');
      const meter = name => document.querySelector(hud + ' [role="meter"][aria-label="' + name + '"]');
      const wert = el => el ? Number(el.getAttribute('aria-valuenow')) : null;
      const kraft = meter('Ausdauer');
      return { x: figur.position.x, y: figur.position.y, z: figur.position.z,
        leben: wert(meter('Leben')), kraft: wert(kraft), sprint: kraft?.getAttribute('aria-valuetext')?.includes('Sprint') ?? false };
    };
    const vorX = -Math.sin(blick), vorZ = -Math.cos(blick);
    const probe = window.__talweg = { lesen, abtasten: false, proben: [], lauf: null };
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyW' && !e.repeat && probe.messen) {
        probe.lauf = { start: lesen(), zeit: performance.now(), ziel: null, maxQuer: 0,
          lebenVoll: true, kraftVoll: true, sprintGesehen: false };
      }
    }, true);
    function bild() {
      const probeBild = lesen();
      if (probe.abtasten) probe.proben.push(probeBild);
      const lauf = probe.lauf;
      if (lauf && !lauf.ziel) {
        const dx = probeBild.x - lauf.start.x, dz = probeBild.z - lauf.start.z;
        const vor = dx * vorX + dz * vorZ;
        lauf.maxQuer = Math.max(lauf.maxQuer, Math.abs(dx * vorZ - dz * vorX));
        lauf.lebenVoll &&= probeBild.leben === 100;
        lauf.kraftVoll &&= probeBild.kraft === 100;
        lauf.sprintGesehen ||= probeBild.sprint;
        if (vor >= strecke) lauf.ziel = { vor, zeitMs: performance.now() - lauf.zeit };
      }
      requestAnimationFrame(bild);
    }
    requestAnimationFrame(bild);
  }, { start, blick, hud: HUD, strecke: STRECKE });
}

async function laufe(seite, sprint) {
  await seite.evaluate(() => { window.__talweg.messen = true; });
  if (sprint) await seite.keyboard.down('ShiftLeft');
  try {
    await seite.keyboard.down('w');
    await seite.waitForFunction(() => !!window.__talweg.lauf?.ziel, null, { timeout: 22_000 });
  } catch (fehler) {
    const stand = await seite.evaluate(() => ({ start: window.__talweg.lauf?.start, jetzt: window.__talweg.lesen() }));
    throw new Error('Talweg verfehlt: ' + JSON.stringify(stand), { cause: fehler });
  } finally {
    await seite.keyboard.up('w');
    if (sprint) await seite.keyboard.up('ShiftLeft');
    await seite.evaluate(() => { window.__talweg.messen = false; });
  }
  const lauf = await seite.evaluate(() => window.__talweg.lauf);
  pruefeLauf(lauf, sprint);
  await seite.waitForFunction(() => !window.__talweg.lesen().sprint, null, { timeout: 4000 });
  console.log(sprint ? 'Shift+W' : 'W', JSON.stringify(lauf));
  return lauf;
}

async function sammle(seite, aktion) {
  await seite.evaluate(() => {
    window.__talweg.proben = [window.__talweg.lesen()];
    window.__talweg.abtasten = true;
  });
  try { await aktion(); }
  finally { await seite.evaluate(() => { window.__talweg.abtasten = false; }); }
  return seite.evaluate(() => window.__talweg.proben);
}

async function pruefeAktionen(seite) {
  for (const [taste, dauer] of [['j', 255], ['i', 420], ['k', 315]]) {
    await warteVoll(seite);
    const proben = await sammle(seite, async () => {
      await seite.keyboard.press(taste, { delay: dauer });
      await seite.waitForFunction(() => window.__talweg.proben.some(p => p.kraft !== null && p.kraft < 100),
        null, { timeout: 2500 });
      await warteVoll(seite);
    });
    const minimum = Math.min(...proben.map(p => p.kraft));
    assert(minimum > 0 && minimum < 100, taste + ' muss eine freie Aktion mit Ausdauerverbrauch auslösen');
    assert(proben.every(p => p.leben === 100 && !p.sprint), taste + ' darf kein Leben oder Sprint verändern');
    console.log(taste.toUpperCase(), JSON.stringify({ leben: 100, ausdauerMinimum: minimum }));
  }
}

async function pruefeMenue(seite) {
  await warteVoll(seite);
  const menue = seite.getByRole('dialog', { name: 'Spielmenü' });
  await seite.keyboard.press('Escape');
  await menue.waitFor();
  const proben = await sammle(seite, async () => {
    await seite.keyboard.down('ShiftLeft');
    try { await seite.keyboard.press('w', { delay: 500 }); }
    finally { await seite.keyboard.up('ShiftLeft'); }
    for (const taste of ['j', 'i', 'k']) await seite.keyboard.press(taste, { delay: 250 });
    assert(await menue.isVisible(), 'Weltaktionen müssen das Spielmenü offen lassen');
    await menue.getByRole('button', { name: 'Menü schließen' }).click();
    await menue.waitFor({ state: 'hidden' });
    await hud(seite, 'Ausdauer').waitFor();
    await seite.waitForTimeout(650);
  });
  const start = proben[0], ende = proben.at(-1);
  assert(proben.every(p => Math.hypot(p.x - start.x, p.z - start.z) < 0.1), 'Figur bewegt sich im Menü oder nach dem Schließen');
  assert(proben.every(p => (p.kraft === null || p.kraft === 100) && !p.sprint), 'Im Menü ausgelöste Aktionen dürfen nicht nachlaufen');
  assert.equal(ende.kraft, 100);
  assert.equal(ende.leben, 100);
  console.log('Menüsperre und Rückkehr bestätigt');
}

const resultate = [];
try {
  for (const sprint of [false, true]) {
    const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const seite = await kontext.newPage();
      const fehler = [];
      seite.on('pageerror', e => fehler.push(e.message));
      await beginne(seite);
      resultate.push(await laufe(seite, sprint));
      if (!sprint) {
        await pruefeAktionen(seite);
        await pruefeMenue(seite);
      }
      assert.equal(await seite.evaluate(() => window.__talwegKampf), false, 'Der freie Talweg hat einen Kampf eröffnet');
      assert.deepEqual(fehler, [], 'Keine unbehandelten Seitenfehler');
    } finally { await kontext.close(); }
  }
  vergleicheLaeufe(...resultate);
} finally { await browser.close(); }
