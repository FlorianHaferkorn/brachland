/** G-146. Geht einen Messweg mit beobachteter Position und äußerer Eingabe. */
import bewegung from '../../content/bewegung.json' with { type: 'json' };

const PIXEL_JE_RADIANT = 320;
const MIN_ZUG_PX = 12; // Kürzere Mauszüge gelten in der Spielsteuerung als Sprungtipp.
const MAX_ZUG_PX = 56;
const RADIUS_M = 0.9;
const normWinkel = w => Math.atan2(Math.sin(w), Math.cos(w));
const begrenze = (x, min, max) => Math.max(min, Math.min(max, x));
const istPunkt = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const distanz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function segmentabstand({ x, z }, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = begrenze(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

/** Der beobachtete Gehschritt überquert den Haltekreis und endet dahinter. */
function ueberlauf(vorher, jetzt, [ax, az], ziel, radius, abweichungM) {
  const [bx, bz] = ziel;
  const dx = bx - ax, dz = bz - az;
  const faktor = ((jetzt.x - ax) * dx + (jetzt.z - az) * dz) / (dx * dx + dz * dz);
  if (faktor <= 1 || segmentabstand(vorher, [ax, az], ziel) > abweichungM) return null;
  if (Math.hypot(jetzt.x - vorher.x, jetzt.z - vorher.z) >
    bewegung.laufen.gehen * (jetzt.zeitMs - vorher.zeitMs) / 1000) return null;
  if (segmentabstand({ x: bx, z: bz }, [vorher.x, vorher.z], [jetzt.x, jetzt.z]) > radius) return null;
  const bis = [ax + dx * faktor, az + dz * faktor];
  return segmentabstand(jetzt, ziel, bis) <= abweichungM ? bis : null;
}

function pruefeWeg({ blick, punkte, halte = {} }) {
  if (!Number.isFinite(blick) || !Array.isArray(punkte) || punkte.length < 2
    || punkte.some((p, i) => !istPunkt(p) || (i && istPunkt(punkte[i - 1]) && distanz(p, punkte[i - 1]) === 0))) {
    throw new Error('Spielweg braucht einen Startblick und unterschiedliche X/Z-Stützpunkte.');
  }
  for (const [k, h] of Object.entries(halte)) {
    const n = Number(k);
    if (!Number.isInteger(n) || n < 1 || n >= punkte.length || !h
      || (h.radius !== undefined && (!Number.isFinite(h.radius) || h.radius <= 0))
      || (h.anker !== undefined && (!istPunkt(h.anker) || !Number.isFinite(h.aktionsradius) || h.aktionsradius <= 0
        || distanz(h.anker, punkte[n]) >= h.aktionsradius))) {
      throw new Error('Ungültiger Halt am Spielwegpunkt ' + k);
    }
  }
}

/** Gemeinsame Abschnittsenden nur einmal fahren und den Aktionsradius des Orts separat prüfen. */
export function spielwegAusAbschnitten({ start, blick, abschnitte, punkte: gepackt, halte: packhalte }) {
  if (!istPunkt(start) || !Array.isArray(abschnitte) || abschnitte.length === 0) {
    throw new Error('Messroute braucht einen Start und mindestens einen Abschnitt.');
  }
  if (gepackt && (!Array.isArray(gepackt) || !istPunkt(gepackt[0]) || distanz(start, gepackt[0]) > .05)) {
    throw new Error('Gepackte Route beginnt am falschen Start.');
  }
  const punkte = [start], halte = {};
  for (const [i, abschnitt] of abschnitte.entries()) {
    const { id, anker, art, von, bis } = abschnitt;
    const radius = gepackt ? abschnitt.ausloeserRadius : abschnitt.radius;
    const p = gepackt && Number.isInteger(von) && Number.isInteger(bis) && von === punkte.length - 1 && bis > von
      && bis < gepackt.length ? gepackt.slice(von, bis + 1) : abschnitt.punkte;
    if (typeof id !== 'string' || !id || !istPunkt(anker)
      || !Array.isArray(p) || p.length < 2 || !p.every(istPunkt) || distanz(punkte.at(-1), p[0]) > .05) {
      throw new Error('Offener Abschnittsübergang bei ' + id);
    }
    punkte.push(...p.slice(1));
    if (art !== 'weg') halte[punkte.length - 1] = {
      ...packhalte?.[punkte.length - 1], id, art, anker, aktionsradius: radius, abschnitt: i,
    };
  }
  if (gepackt && punkte.length !== gepackt.length) throw new Error('Gepackte Route enthält Punkte ohne Abschnitt.');
  const weg = { blick, punkte, halte };
  pruefeWeg(weg);
  return weg;
}

/**
 * Adapter: lies() gibt {x,z,zeitMs,dialog?}; W und horizontale Mauszüge bleiben externe Eingaben.
 * Ein Dialog bleibt offen, bis ihn der Aufrufer oder die Benutzerin über normale Eingabe schließt.
 */
export async function fahreSpielweg(steuerung, weg, optionen = {}) {
  pruefeWeg(weg);
  const { abtastMs = 45, abweichungM = 3, stillstandMs = 1600, fortschrittM = .35, zeitlimitMs = 1800000,
    pausenlimitMs = 45000, empfindlichkeit = 1, signal, beiPause, beiWegpunkt } = optionen;
  if (![abtastMs, abweichungM, stillstandMs, fortschrittM, zeitlimitMs, pausenlimitMs, empfindlichkeit]
    .every(x => Number.isFinite(x) && x > 0)) throw new Error('Zeit-, Weg- und Eingabegrenzen müssen positiv sein.');
  const { punkte, halte = {} } = weg;
  const bericht = { fertig: false, fehler: null, startMs: null, endeMs: null, gegangenM: 0,
    abweichungMaxM: 0, steuerMs: 0, gehMs: 0, fortschrittsMs: 0, wegpunkte: [], pausen: [], spur: [] };
  let ziel = 1, blick = weg.blick, gehalten = false, vorher = null, pause = null;
  let besterRest = Infinity, fortschrittBei = 0;
  let fehlerart = 'steuerung', haltezeit = null, amZiel = false;
  let rueckkehrBis = null, haltOffen = false, vorherOhneW = false;

  async function w(aktiv) {
    if (gehalten === aktiv) return;
    if (aktiv) gehalten = true; // Auch nach einem Fehler beim Tastendruck wieder loslassen.
    await steuerung.vorwaerts(aktiv);
    gehalten = aktiv;
  }

  try {
    for (;;) {
      if (signal?.aborted) { fehlerart = 'abgebrochen'; throw new Error('Spielweg abgebrochen.'); }
      fehlerart = 'beobachtung';
      const jetzt = await steuerung.lies();
      if (![jetzt?.zeitMs, jetzt?.x, jetzt?.z].every(Number.isFinite)
        || (vorher && jetzt.zeitMs <= vorher.zeitMs)) throw new Error('Ungültige Positions- oder Zeitstichprobe.');
      bericht.startMs ??= jetzt.zeitMs;
      bericht.endeMs = jetzt.zeitMs;
      if (!vorher && Math.hypot(jetzt.x - punkte[0][0], jetzt.z - punkte[0][1]) >= .8) {
        fehlerart = 'start';
        vorher = jetzt;
        throw new Error('Figur steht nicht am tatsächlichen Startpunkt.');
      }
      const dt = jetzt.zeitMs - (vorher?.zeitMs ?? jetzt.zeitMs);
      // Ein Dialogsample kann sowohl die letzte Gehbewegung als auch die erste Pausenzeit enthalten.
      if (haltezeit) {
        haltezeit.bisMs = jetzt.zeitMs;
        haltezeit = null;
        besterRest = Infinity;
      } else if (vorher && !vorher.dialog && !jetzt.dialog) {
        bericht.steuerMs += dt;
        if (gehalten) {
          bericht.gehMs += dt;
          // Den Fortschrittswächter nicht aus einer einzelnen blockierten Beobachtung auslösen.
          // Wie beim Spieler sind für diesen Wächter höchstens 100 ms je Beobachtung wirksam.
          bericht.fortschrittsMs += Math.min(dt, 100);
          bericht.gegangenM += Math.hypot(jetzt.x - vorher.x, jetzt.z - vorher.z);
        }
      }
      const davor = vorher, davorOhneW = vorherOhneW;
      vorher = jetzt;
      vorherOhneW = !gehalten;
      const eintrag = { zeitMs: jetzt.zeitMs, x: jetzt.x, z: jetzt.z, ziel, phase: gehalten ? 'gehen' : 'halt' };
      bericht.spur.push(eintrag);

      if (jetzt.dialog) {
        eintrag.phase = 'pause';
        fehlerart = 'steuerung';
        await w(false);
        if (!pause) {
          pause = { abMs: jetzt.zeitMs, bisMs: null, ziel, dialoge: [] };
          bericht.pausen.push(pause);
        }
        const { art, name } = jetzt.dialog;
        fehlerart = 'pause';
        if (jetzt.zeitMs - pause.abMs >= pausenlimitMs) throw new Error('Dialog blieb über das Pausenlimit offen.');
        const alt = pause.dialoge.at(-1);
        if (!alt || alt.art !== art || alt.name !== name) {
          const wechsel = { art, name, zeitMs: jetzt.zeitMs };
          pause.dialoge.push(wechsel);
          if (beiPause) await beiPause({ ...wechsel, punkt: [jetzt.x, jetzt.z] });
        }
        await steuerung.warten(abtastMs);
        continue;
      }

      if (pause) {
        pause.bisMs = jetzt.zeitMs;
        fehlerart = 'pause';
        if (pause.bisMs - pause.abMs >= pausenlimitMs) throw new Error('Das Pausenlimit wurde vor der Wiederaufnahme erreicht.');
        pause = null;
        besterRest = Infinity;
      }

      fehlerart = 'zeitlimit';
      if (bericht.steuerMs >= zeitlimitMs) throw new Error('Spielweg blieb innerhalb der Fahrtzeit unvollständig.');
      const [tx, tz] = punkte[ziel];
      const rest = Math.hypot(jetzt.x - tx, jetzt.z - tz);
      const halt = halte[ziel];
      const radius = halt?.radius ?? RADIUS_M;
      const von = punkte[ziel - 1], bis = punkte[ziel];
      if (halt && !rueckkehrBis && !amZiel && rest > radius && gehalten && davor && !davor.dialog) {
        rueckkehrBis = ueberlauf(davor, jetzt, von, bis, radius, abweichungM);
        if (rueckkehrBis) {
          // Nur den beobachteten Überlauf in Längsrichtung zur Rückkehr freigeben.
          // Den Halt samt Aktionsradius erst nach dem tatsächlichen Zurückgehen bestätigen.
          eintrag.ueberlaufM = distanz(bis, rueckkehrBis);
          fehlerart = 'steuerung';
          await w(false);
          eintrag.phase = 'halt';
        }
      }
      const abstand = segmentabstand(jetzt, von, rueckkehrBis ?? bis);
      bericht.abweichungMaxM = Math.max(bericht.abweichungMaxM, abstand);
      fehlerart = 'abweichung';
      if (abstand > abweichungM) throw new Error('Abseits der Route vor Wegpunkt ' + ziel + ' bei ' + abstand.toFixed(2) + ' m.');
      if (eintrag.ueberlaufM !== undefined) {
        await steuerung.warten(abtastMs);
        continue;
      }

      const imRadius = rest <= radius && (!halt?.anker
        || Math.hypot(jetzt.x - halt.anker[0], jetzt.z - halt.anker[1]) <= halt.aktionsradius);
      if (amZiel) {
        fehlerart = 'wegpunkt';
        if (!imRadius) throw new Error('Abschlusspunkt während der Handlung verlassen.');
        fehlerart = 'stillstand';
        if (bericht.gegangenM < .05) throw new Error('Kein gegangener Weg nachgewiesen.');
        bericht.fertig = true;
        break;
      }
      const abschlusspunkt = ziel === punkte.length - 1;
      if ((halt || abschlusspunkt) && (imRadius || haltOffen)) {
        // Die Ankunftsprobe kann noch vor dem Loslassen liegen. Erst zwei ruhende
        // Folgeproben ohne W bestätigen den Halt oder erlauben eine neue Anfahrt.
        if (gehalten || !davorOhneW || davor.dialog || davor.x !== jetzt.x || davor.z !== jetzt.z) {
          haltOffen = true;
          fehlerart = 'steuerung';
          await w(false);
          await steuerung.warten(abtastMs);
          continue;
        }
        haltOffen = false;
      }
      if (imRadius) {
        const punkt = { nr: ziel, zeitMs: jetzt.zeitMs, x: jetzt.x, z: jetzt.z, ...(halt ? { halt } : {}) };
        bericht.wegpunkte.push(punkt);
        if (halt && beiWegpunkt) {
          fehlerart = 'wegpunkt';
          haltezeit = { abMs: jetzt.zeitMs, bisMs: null, ziel, dialoge: [{ art: 'halt', name: halt.id ?? '' }] };
          bericht.pausen.push(haltezeit);
          await beiWegpunkt(punkt);
        }
        if (abschlusspunkt) amZiel = true;
        else {
          ziel++;
          rueckkehrBis = null;
        }
        besterRest = Infinity;
      } else {
        if (rest <= besterRest - fortschrittM) {
          besterRest = rest;
          fortschrittBei = bericht.fortschrittsMs;
        }
        fehlerart = 'stillstand';
        if (bericht.fortschrittsMs - fortschrittBei >= stillstandMs) {
          throw new Error('Kein ausreichender Fortschritt vor Wegpunkt ' + ziel + '.');
        }
        const soll = Math.atan2(jetzt.x - tx, jetzt.z - tz);
        const px = begrenze(Math.round(-normWinkel(soll - blick) * PIXEL_JE_RADIANT / empfindlichkeit), -MAX_ZUG_PX, MAX_ZUG_PX);
        fehlerart = 'steuerung';
        if (Math.abs(px) >= MIN_ZUG_PX) {
          // Erst anhalten. Die nächste Probe erkennt einen im letzten Schritt geöffneten Fund.
          if (gehalten) await w(false);
          else {
            const gezogen = await steuerung.drehen(px);
            if (!Number.isFinite(gezogen) || (gezogen && Math.sign(gezogen) !== Math.sign(px))
              || Math.abs(gezogen) > Math.abs(px)) throw new Error('Ungültiger ausgeführter Mauszug.');
            if (gezogen) {
              blick -= gezogen / PIXEL_JE_RADIANT * empfindlichkeit;
              eintrag.phase = 'wenden';
            }
          }
        } else await w(true);
      }
      // Bei 4,2 m/s legt die Figur in 45 ms schon 19 cm zurück. Ein enger
      // Türhalt kann vollständig zwischen zwei Proben liegen. Nur beim letzten
      // Schritt dichter messen, damit der Tastendruck rechtzeitig endet.
      const engerHalt = gehalten && (halt || abschlusspunkt) && radius < .15 && rest < .45;
      await steuerung.warten(engerHalt ? Math.min(abtastMs, 6) : abtastMs);
    }
  } catch (e) {
    bericht.fehler = { art: fehlerart, text: e instanceof Error ? e.message : String(e), ziel,
      position: vorher ? [vorher.x, vorher.z] : null };
  } finally {
    try { await w(false); } catch (e) {
      bericht.fertig = false;
      bericht.fehler ??= { art: 'loslassen', text: String(e), ziel, position: vorher ? [vorher.x, vorher.z] : null };
    }
  }
  return bericht;
}

function positionsprobe(o, kampfpausen = false) {
  if (o.parent !== window.__szene) throw new Error('Geladene Figur hat die Szene verlassen.');
  const { x, z } = o.position;
  const el = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).find(k =>
    !k.closest('[inert], [hidden], [aria-hidden="true"]') && k.getClientRects().length
      && getComputedStyle(k).visibility === 'visible');
  let dialog = null;
  if (document.hidden) dialog = { art: 'fenster', name: 'Spielseite verborgen' };
  else if (kampfpausen && document.querySelector('[data-kampf-ausloeser]')?.getClientRects().length) {
    dialog = { art: 'rundenkampf', name: 'Rundenkampf' };
  } else if (kampfpausen && document.querySelector('[data-kampf]')?.getClientRects().length) {
    dialog = { art: 'weltkampf', name: 'Echtzeitkampf' };
  } else if (el) {
    const titel = el.getAttribute('aria-labelledby');
    const name = (el.getAttribute('aria-label') ?? (titel && document.getElementById(titel)?.textContent) ?? '').trim();
    dialog = { art: titel === 'fundtext-titel' ? 'fund' : name === 'Spielmenü' ? 'menue' : 'dialog', name };
  }
  return { x, z, zeitMs: performance.timeOrigin + performance.now(), dialog };
}

/** Bindet genau die tatsächlich am Start stehende Figur. Die Szene wird ausschließlich gelesen. */
export async function laufeBrowserSpielweg(seite, weg, optionen = {}) {
  pruefeWeg(weg);
  const figur = await seite.evaluateHandle(([x, z]) => {
    const kandidaten = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) < 0.8);
    if (kandidaten?.length !== 1) throw new Error('Spielfigur am tatsächlichen Routenstart fehlt oder ist mehrdeutig.');
    return kandidaten[0];
  }, weg.punkte[0]);
  const leinwand = seite.locator('canvas').first();
  const liesPosition = () => figur.evaluate(positionsprobe, optionen.kampfpausen === true);
  try {
    return await fahreSpielweg({
      lies: liesPosition,
      vorwaerts: aktiv => aktiv ? seite.keyboard.down('w') : seite.keyboard.up('w'),
      drehen: async px => {
        const rahmen = await leinwand.boundingBox();
        if (!rahmen) throw new Error('Die Spielfläche ist beim Wenden nicht sichtbar.');
        // Am Wehr verdeckt die Regentenkarte den üblichen Startpunkt. Nur ein
        // Druck auf der Leinwand erreicht den Zeiger-Handler der Spielfigur.
        const start = await leinwand.evaluate(canvas => {
          const r = canvas.getBoundingClientRect();
          for (const [u, v] of [[.74, .43], [.62, .32], [.62, .57], [.78, .22]]) {
            const x = Math.round(r.x + u * r.width), y = Math.round(r.y + v * r.height);
            if (canvas.ownerDocument.elementFromPoint(x, y) === canvas) return { x, y };
          }
          return null;
        });
        if (!start) {
          if ((await liesPosition()).dialog) return 0;
          throw new Error('Die rechte Spielfläche ist beim Wenden verdeckt.');
        }
        const { x, y } = start;
        const reichweite = Math.min(MAX_ZUG_PX, Math.floor(rahmen.width * .2));
        if (reichweite < MIN_ZUG_PX) throw new Error('Spielfläche reicht nicht für einen sicheren Mauszug.');
        const wegPx = begrenze(px, -reichweite, reichweite);
        if ((await liesPosition()).dialog) return 0;
        await seite.mouse.move(x, y);
        try {
          await seite.mouse.down();
          await seite.mouse.move(x + wegPx, y);
        } finally { await seite.mouse.up(); }
        return wegPx;
      },
      warten: ms => seite.waitForTimeout(ms),
    }, weg, optionen);
  } finally { await figur.dispose(); }
}
