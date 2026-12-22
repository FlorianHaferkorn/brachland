/** G-144. Das laufende Spiel ausschließlich per HUD, Pose und Speicherlesung beobachten. */
import assert from 'node:assert/strict';
import REINIGEN from '../../content/reinigen.json' with { type: 'json' };
import MOLCH from '../../content/gegner/myzelmolch.json' with { type: 'json' };
import { laufeBrowserSpielweg } from './spielweg.mjs';

const REGION = 'fahlmoos';
const AUFTRAG = 'ein-gelege-ohne-fahl';
const MOLCHE = ['myzelmolch:110:242', 'myzelmolch:151:252'];
const distanz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Dieselbe lesende Projektion für Browser-HUD und CPU-Test. */
export function liesMoorHUD() {
  const hud = document.querySelector('[data-kampf]');
  if (!hud) return null;
  const ich = /^(\w+)(?::.*)? (-?\d+)$/.exec(hud.dataset.ich ?? '');
  const tier = /^\*?(\w+)(?::([^@]+))?@(\d+(?:\.\d+)?)$/.exec(hud.dataset.gegner ?? '');
  if (!ich || !tier) return { laedt: !hud.dataset.ich, mehrdeutig: !!hud.dataset.ich };
  const unten = hud.querySelector('[data-linie="unten"]');
  const ziel = unten?.parentElement?.parentElement;
  const leben = Number.parseFloat(ziel?.firstElementChild?.firstElementChild?.style.width ?? '');
  const gezielt = ziel?.style.opacity === '1' && Number.isFinite(leben);
  const zeilen = [...hud.querySelectorAll('div')].filter(e => !e.childElementCount).map(e => e.textContent.trim());
  return {
    ich: ich[1], eigeneKP: Number(ich[2]), tier: tier[1], angriffsname: tier[2], distanz: Number(tier[3]),
    zielLeben: gezielt ? leben : null,
    greifbar: zeilen.includes('F — greifen'), kanal: zeilen.includes('im Griff — K löst'),
    parierfenster: unten?.style.backgroundColor === 'rgb(224, 176, 80)',
    reinmeldung: zeilen.includes('gereinigt — es geht ruhig ab'),
  };
}

/**
 * Kurze Reaktionen auf bereits sichtbare Zustände. Jeder ausgeführte Schlag
 * muss wieder auslaufen, bevor ein weiterer gewählt wird. Die Tastatur ist der
 * einzige Aktionskanal.
 */
export async function spieleMolch({ lies, druecke, halte, warte, uhr }, { zeitlimitMs = 45_000 } = {}) {
  const ende = uhr() + zeitlimitMs;
  const zuege = [];
  let block = false;
  let sperreBis = 0;
  let greiftSeit = null;
  let gereinigt = false;
  let stimmtMolch = false;
  let zielGesehen = false;
  const press = async (taste, grund, bild) => {
    zuege.push({ taste, grund, bild });
    await druecke(taste);
  };
  const u = async wert => {
    if (block === wert) return;
    await halte('u', wert);
    block = wert;
  };
  try {
    while (uhr() < ende) {
      const bild = await lies();
      if (!bild) {
        assert(gereinigt, 'Kampfanzeige verschwand ohne sichtbare Reinigung');
        return { zuege };
      }
      assert(!bild.mehrdeutig, 'Moorprobe erwartet einen einzelnen Gegner');
      if (bild.laedt) { await warte(16); continue; }
      assert(bild.ich !== 'gefallen' && bild.eigeneKP > 0, 'Niederlage im Molchkampf');
      if (bild.angriffsname) {
        assert.equal(bild.angriffsname, MOLCH.schlag.name, 'Unerwarteter Angriff am Molchhalt');
        stimmtMolch = true;
      }
      if (bild.zielLeben !== null) zielGesehen = true;
      if (bild.reinmeldung) gereinigt = true;
      if (bild.tier === 'gefallen' || gereinigt) {
        await u(false);
        assert(gereinigt && bild.zielLeben !== 0, 'Der Molch fiel ohne lebenden Reinigungsabgang');
        await warte(24);
        continue;
      }
      // Ein vermeintlicher Treffer ohne aufgeschalteten Lebensbalken wäre blind.
      assert(bild.zielLeben !== null || !zielGesehen, 'Ziel verloren');
      if (!zielGesehen) { await warte(16); continue; }
      const bedroht = bild.tier === 'vorlauf' || bild.tier === 'aktiv';
      const jetzt = uhr();
      if (bild.kanal || bild.ich === 'reinigen') {
        greiftSeit = null;
        await u(false);
      } else if (bedroht) {
        if (bild.parierfenster || bild.tier === 'aktiv') await u(true);
      } else {
        const hatGeblockt = block;
        await u(false);
        if (!hatGeblockt && bild.greifbar && (greiftSeit === null || jetzt - greiftSeit >= 180)) {
          greiftSeit = jetzt;
          await press('f', 'Sichtbares Grifffenster', bild);
        } else if (!bild.greifbar && stimmtMolch && bild.ich === 'bereit'
          && bild.zielLeben > REINIGEN.schwelle * 100 && bild.distanz <= 2.45
          && ['betaeubt', 'erholung'].includes(bild.tier) && jetzt >= sperreBis) {
          sperreBis = jetzt + 500;
          await press('j', 'Ein leichter Treffer vor der Wundschwelle', bild);
        }
      }
      await warte(16);
    }
    throw Error('Molchkampf erreichte das Zeitlimit: ' + JSON.stringify(zuege.slice(-4)));
  } finally { await u(false); }
}

export function pruefeMolchReinigung(vorher, danach, id) {
  assert(MOLCHE.includes(id), 'Unbekannter Molchhalt ' + id);
  assert.equal(vorher.region, REGION);
  assert.equal(danach.region, REGION);
  assert(!vorher.gereinigt.includes(id) && !vorher.besiegt.includes(id) && !vorher.gefangen.includes(id),
    'Molch muss vor dem Kampf unverbraucht sein');
  assert.deepEqual(danach.gereinigt, [...vorher.gereinigt, id], 'Genau dieser Molch muss neu gereinigt sein');
  assert.deepEqual(danach.besiegt, vorher.besiegt, 'Kampf hat einen tödlichen Ausgang gespeichert');
  assert.deepEqual(danach.gefangen, vorher.gefangen, 'Fang zählt hier nicht als Reinigung');
  assert.equal(danach.marke.ladung, vorher.marke.ladung - REINIGEN.ladung, 'Genau eine Markenladung muss verbraucht sein');
  assert.equal(danach.auftraege[AUFTRAG], 'angenommen');
  const vorhandene = vorher.begegnungen.filter(e => e.gegnerId === id);
  const neue = danach.begegnungen.filter(e => e.gegnerId === id && !vorhandene.some(a => a.zeit === e.zeit && a.art === e.art));
  assert.equal(neue.length, 1, 'Genau eine neue Reviermeldung zum Individuum erwartet');
  assert.equal(neue[0].art, 'gereinigt');
  assert.equal(neue[0].region, REGION);
  assert(Number.isFinite(neue[0].x) && Number.isFinite(neue[0].z));
  return neue[0];
}

async function pose(figur) {
  const p = await figur.evaluate(o => ({
    punkt: [o.position.x, o.position.z], blick: o.children[0]?.rotation.y,
    tier: (() => {
      const gegner = o.parent?.getObjectByName('kampfplatz')?.children[0];
      return gegner?.visible ? [gegner.position.x, gegner.position.z] : null;
    })(),
  }));
  assert(Number.isFinite(p.blick) && p.punkt.every(Number.isFinite), 'Figurenpose fehlt');
  return p;
}

const winkel = x => Math.atan2(Math.sin(x), Math.cos(x));

async function mauszug(seite, px) {
  const start = await seite.locator('canvas').first().evaluate(canvas => {
    const r = canvas.getBoundingClientRect();
    for (const [u, v] of [[.74, .43], [.62, .32], [.62, .57], [.78, .22]]) {
      const x = Math.round(r.x + u * r.width), y = Math.round(r.y + v * r.height);
      if (canvas.ownerDocument.elementFromPoint(x, y) === canvas) return { x, y };
    }
    return null;
  });
  assert(start, 'Spielfläche ist beim Wenden verdeckt');
  await seite.mouse.move(start.x, start.y);
  await seite.mouse.down();
  try { await seite.mouse.move(start.x + px, start.y); }
  finally { await seite.mouse.up(); }
  await seite.waitForTimeout(20);
}

async function stelleZumTier(seite, figur) {
  for (let i = 0; i < 24; i++) {
    const { punkt, blick, tier } = await pose(figur);
    if (!tier || distanz(tier, punkt) > 15) { await seite.waitForTimeout(80); continue; }
    const peilung = winkel(Math.atan2(tier[0] - punkt[0], punkt[1] - tier[1]) + blick);
    if (Math.abs(peilung) <= .24) return;
    await mauszug(seite, Math.max(-55, Math.min(55, Math.round(peilung * 320))));
  }
  throw Error('Das gerenderte Tier ließ sich nicht anvisieren');
}

async function liesWitterung(seite) {
  return seite.evaluate(() => {
    const werte = [...document.querySelectorAll('span')].flatMap(e => {
      if (!/^\d+ m$/.test(e.textContent.trim()) || e.parentElement?.style.opacity !== '1') return [];
      const pfeil = e.previousElementSibling;
      const drehung = /^rotate\(([-+\d.eE]+)rad\)$/.exec(pfeil?.style.transform ?? '');
      return drehung ? [{ meter: parseInt(e.textContent, 10), winkel: Number(drehung[1]) }] : [];
    });
    return werte.length === 1 ? werte[0] : null;
  });
}

/** Kurze Korrektur am CPU-vermessenen Anfangspunkt, falls der Molch inzwischen gewandert ist. */
export async function sucheAmHalt(seite, figur, kampf, anker) {
  for (let i = 0; i < 48 && !await kampf.isVisible(); i++) {
    const { punkt } = await pose(figur);
    assert(distanz(punkt, anker) <= 16, 'Molchsuche verlässt den Zielbereich');
    const peilung = await liesWitterung(seite);
    assert(peilung && peilung.meter <= 16, 'Kein nahes Tier an der Witterung');
    if (Math.abs(peilung.winkel) > .14) {
      await mauszug(seite, Math.max(-55, Math.min(55, Math.round(peilung.winkel * 320))));
    } else {
      await seite.keyboard.down('w');
      try { await seite.waitForTimeout(180); }
      finally { await seite.keyboard.up('w'); }
    }
  }
  assert(await kampf.isVisible(), 'Das Tier blieb außerhalb der Begegnungsreichweite');
}

export async function spieleAmMolch(seite, figur) {
  const vorAuswahl = await seite.evaluate(liesMoorHUD);
  const zielFehlt = vorAuswahl?.zielLeben == null;
  if (zielFehlt) await stelleZumTier(seite, figur);
  await seite.keyboard.press('1');
  await seite.keyboard.press('ArrowDown');
  if (zielFehlt) await seite.keyboard.press('l');
  await seite.waitForFunction(() => {
    const ziel = document.querySelector('[data-kampf] [data-linie="unten"]')?.parentElement?.parentElement;
    return ziel?.style.opacity === '1';
  }, null, { timeout: 5000 });
  const gespielt = await spieleMolch({
    lies: () => seite.evaluate(liesMoorHUD),
    druecke: taste => seite.keyboard.press(taste),
    halte: (taste, aktiv) => aktiv ? seite.keyboard.down(taste) : seite.keyboard.up(taste),
    warte: ms => seite.waitForTimeout(ms),
    uhr: () => performance.now(),
  });
  return gespielt;
}

export async function reinigeLebendenMolch({ seite, daten }, { warteFassungen }, { id, anker, figur, basis }) {
  assert(MOLCHE.includes(id), 'Unbekannter Molch ' + id);
  const [vorher, rast] = basis;
  assert(vorher?.spiel.region === REGION && vorher.spiel.auftraege[AUFTRAG] === 'angenommen',
    'Expedition braucht den angenommenen Molchauftrag');
  assert(!vorher.spiel.gereinigt.includes(id) && !vorher.spiel.besiegt.includes(id) && !vorher.spiel.gefangen.includes(id));
  assert(vorher.spiel.marke.ladung >= REINIGEN.ladung, 'Marke vor dem Kampf auffüllen');
  assert((vorher.spiel.waffenStufen?.klinge ?? 0) === 0, 'Der beobachtete leichte Schnitt setzt die unverstärkte Klinge voraus');
  const kampf = seite.locator('[data-kampf]');
  await kampf.waitFor();
  const amKampf = await pose(figur);
  assert(distanz(amKampf.punkt, anker) <= 18, 'Unerwarteter Kampf fern vom erwarteten Molch');
  const gespielt = await spieleAmMolch(seite, figur);
  const [aktuell, rastDanach] = await warteFassungen(seite, daten, ([h]) => {
    const s = h?.spiel;
    return !!s && (s.besiegt.length !== vorher.spiel.besiegt.length
      || s.gereinigt.some(e => !vorher.spiel.gereinigt.includes(e) && e !== id)
      || (s.gereinigt.includes(id) && s.begegnungen.some(e => e.gegnerId === id && e.art === 'gereinigt')));
  }, 'Lebende Reinigung ' + id);
  assert.deepEqual(rastDanach, rast);
  const ereignis = pruefeMolchReinigung(vorher.spiel, aktuell.spiel, id);
  return { id, amKampf: amKampf.punkt, ereignis, ...gespielt };
}

/** Beim Beginn einer wirklichen Begegnung den vorgemerkten Weg sauber anhalten. */
export async function fahreBisMoorKampf({ laufe, sichtbar, warte }, signal) {
  const steuerung = new AbortController();
  const beiAbbruch = () => steuerung.abort();
  if (signal?.aborted) steuerung.abort();
  signal?.addEventListener('abort', beiAbbruch);
  let fertig = false;
  const beobachte = async () => {
    while (!fertig && !steuerung.signal.aborted) {
      if (await sichtbar()) { steuerung.abort(); return; }
      await warte(60);
    }
  };
  const beobachten = beobachte().catch(fehler => { steuerung.abort(); return fehler; });
  try {
    const bericht = await laufe(steuerung.signal);
    fertig = true;
    const beobachtungsfehler = await beobachten;
    if (beobachtungsfehler) throw beobachtungsfehler;
    if (signal?.aborted) throw Error('Moorweg abgebrochen');
    return { bericht, kampf: await sichtbar() };
  } finally {
    fertig = true;
    signal?.removeEventListener('abort', beiAbbruch);
    await beobachten;
  }
}

async function beobachteMoorweg(seite, weg, optionen) {
  const kampf = seite.locator('[data-kampf]');
  return fahreBisMoorKampf({
    laufe: signal => laufeBrowserSpielweg(seite, weg, { ...optionen, signal }),
    sichtbar: () => kampf.isVisible(),
    warte: ms => seite.waitForTimeout(ms),
  }, optionen.signal);
}

export function moorEtappen(weg) {
  const halte = Object.entries(weg.halte).map(([nr, halt]) => ({ bis: Number(nr), halt }))
    .sort((a, b) => a.bis - b.bis);
  assert.deepEqual(halte.filter(({ halt }) => halt.art === 'molch').map(({ halt }) => halt.id), MOLCHE);
  assert.equal(halte.at(-1)?.bis, weg.punkte.length - 1, 'Moorroute endet ohne beobachteten Halt');
  return halte.map((eintrag, i) => ({ von: halte[i - 1]?.bis ?? 0, ...eintrag }));
}

/** Wie der vorhandene Wegläufer, mit zwei echten Unterbrechungen für das Reinigen. */
export async function laufeMoorwegMitMolchen({ seite, daten }, { liesFassungen, warteFassungen }, weg, optionen = {}) {
  const adresse = new URL(seite.url());
  assert.equal(adresse.searchParams.get('region'), REGION);
  assert([...adresse.searchParams.keys()].every(k => k === 'region') && !adresse.hash,
    'Normale Fahlmoos-Adresse erwartet');
  const etappen = moorEtappen(weg);
  const figur = await seite.evaluateHandle(([x, z]) => {
    const kandidaten = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) < .8);
    if (kandidaten?.length !== 1) throw Error('Figur steht nicht am ergangenen Moorstart');
    return kandidaten[0];
  }, weg.punkte[0]);
  const gesamt = { fertig: false, fehler: null, gegangenM: 0, abweichungMaxM: 0, wegpunkte: [], pausen: [], spur: [], reinigungen: [] };
  const { beiWegpunkt, ...fahren } = optionen;
  async function gehe(von, bis, halt, unterbrechbar) {
    const { punkt, blick } = await pose(figur);
    const punkte = [punkt, ...weg.punkte.slice(von + 1, bis + 1)];
    const { bericht, kampf } = await beobachteMoorweg(seite, {
      blick, punkte, halte: { [punkte.length - 1]: halt },
    }, fahren);
    gesamt.gegangenM += bericht.gegangenM;
    gesamt.abweichungMaxM = Math.max(gesamt.abweichungMaxM, bericht.abweichungMaxM);
    gesamt.wegpunkte.push(...bericht.wegpunkte.map(p => ({ ...p, nr: von + p.nr })));
    gesamt.pausen.push(...bericht.pausen.map(p => ({ ...p, ziel: von + p.ziel })));
    gesamt.spur.push(...bericht.spur.map(p => ({ ...p, ziel: von + p.ziel })));
    if (!unterbrechbar || !kampf) assert(bericht.fertig && !kampf, JSON.stringify(bericht.fehler ?? 'Unerwarteter Kampf'));
    return kampf;
  }
  try {
    for (const { von, bis, halt } of etappen) {
      const molch = halt.art === 'molch';
      const basis = molch ? await liesFassungen(seite, daten.schluessel) : null;
      const kampf = await gehe(von, bis, halt, molch);
      if (molch) {
        const anzeige = seite.locator('[data-kampf]');
        if (!kampf) await sucheAmHalt(seite, figur, anzeige, halt.anker);
        gesamt.reinigungen.push(await reinigeLebendenMolch({ seite, daten }, { warteFassungen }, {
          id: halt.id, anker: halt.anker, figur, basis,
        }));
        // Kampf und Witterung ändern Position und Gier. Die alte Laufannahme
        // gilt erst wieder nach der tatsächlichen Rückkehr an den Wegpunkt.
        const erreicht = gesamt.wegpunkte.at(-1)?.nr ?? von;
        const { punkt } = await pose(figur);
        if (erreicht < bis) await gehe(erreicht, bis, halt, false);
        else if (distanz(punkt, weg.punkte[bis]) > .45) {
          gesamt.wegpunkte.pop();
          await gehe(bis - 1, bis, halt, false);
        }
      }
      const punkt = gesamt.wegpunkte.at(-1);
      assert.equal(punkt?.nr, bis, 'Etappenhalt fehlt');
      if (beiWegpunkt) await beiWegpunkt(punkt);
    }
    assert.deepEqual(gesamt.reinigungen.map(r => r.id), MOLCHE);
    gesamt.fertig = true;
    return gesamt;
  } finally { await figur.dispose(); }
}
