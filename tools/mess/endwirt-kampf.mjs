import assert from 'node:assert/strict';

/** Liest zusammengehörige HUD-Angaben in einem Durchgang. Stern bedeutet Angriffsrecht. */
export function endwirtHud() {
  const hud = document.querySelector('[data-kampf]');
  if (!hud) return null;
  const zielkarte = hud.querySelector('[data-linie="oben"]')?.parentElement?.parentElement;
  const zaehler = [...hud.querySelectorAll('span')].map(e => e.textContent.trim())
    .find(text => /^\d+\/\d+ · /.test(text));
  return {
    ich: hud.dataset.ich ?? '', gegner: hud.dataset.gegner ?? '',
    aufgeschaltet: zielkarte ? zielkarte.style.opacity === '1' : null,
    zielLeben: zielkarte?.firstElementChild?.firstElementChild?.style.width,
    waffe: zaehler?.split(' · ')[1],
  };
}

export function liesEndwirtKampf(hud) {
  const ich = /^(\w+)(?::(.+))? (\d+)$/.exec(hud?.ich ?? '');
  const gegner = /^(\*)?(\w+)(?::([^@]+))?@(\d+(?:\.\d+)?)$/.exec(hud?.gegner ?? '');
  if (!ich || !gegner || typeof hud.aufgeschaltet !== 'boolean') return null;
  return {
    eigenphase: ich[1], leben: Number(ich[3]),
    gegnerphase: gegner[2], distanz: Number(gegner[4]),
    aufgeschaltet: hud.aufgeschaltet, waffe: hud.waffe,
  };
}

/**
 * Steuert nur normale Eingaben. Ein fallender Gegner beendet die Eingabeschleife,
 * die produktseitige Abschlussmeldung und das abgehängte HUD bleiben Pflicht.
 */
export async function fahreEndwirtSieg(geraet, { schlagDistanz, gefahrDistanz, klinge }) {
  const start = geraet.zeit();
  const spur = [];
  let zuletzt, blockiert = false, zielversuche = 0, zielWiederAb = start, schlagWiederAb = start;
  const notiere = (art, daten) => {
    spur.push({ ms: Math.round(geraet.zeit() - start), art, ...daten });
    if (spur.length > 64) spur.shift();
  };
  const taste = async key => {
    notiere('Taste', { key });
    await geraet.taste(key);
  };
  const halte = async (key, ms) => {
    notiere('Halten', { key, ms });
    await geraet.runter(key);
    try { await geraet.warte(ms); } finally { await geraet.hoch(key); }
  };
  const block = async aktiv => {
    if (blockiert === aktiv) return;
    if (aktiv) await geraet.runter('u');
    else await geraet.hoch('u');
    blockiert = aktiv;
    notiere(aktiv ? 'Block halten' : 'Block lösen', { key: 'u' });
  };

  let grund = 'Zeitlimit';
  try {
    try {
      while (geraet.zeit() - start < 55_000) {
        const hud = await geraet.hud();
        const key = JSON.stringify(hud);
        if (key !== zuletzt) notiere('HUD', { hud });
        zuletzt = key;
        if (hud === null) { grund = 'HUD entfernt'; break; }
        const s = liesEndwirtKampf(hud);
        if (!s) { await geraet.warte(45); continue; }
        if (s.eigenphase === 'gefallen' || s.leben <= 0) { grund = 'Spielerin gefallen'; break; }
        if (s.gegnerphase === 'gefallen') { grund = 'Endwirt gefallen'; break; }

        const jetzt = geraet.zeit();
        const droht = ['vorlauf', 'aktiv'].includes(s.gegnerphase) && s.distanz <= gefahrDistanz;
        if (s.aufgeschaltet) zielversuche = 0;
        if (!s.aufgeschaltet && jetzt >= zielWiederAb && s.eigenphase === 'bereit') {
          // L ist ein Umschalter. Nach dem Tastendruck auf die HUD-Bestätigung warten.
          // Nur wenn ein früherer Versuch ausdrücklich unaufgeschaltet blieb, neu ausrichten.
          if (zielversuche && !droht) {
            const wanderung = zielversuche % 2 ? 'q' : 'e';
            await halte(wanderung, zielversuche === 1 ? 260 : 520);
          }
          const frisch = liesEndwirtKampf(await geraet.hud());
          if (frisch && frisch.aufgeschaltet === false && frisch.eigenphase === 'bereit'
              && frisch.gegnerphase !== 'gefallen') {
            await taste('l');
            zielversuche++;
            zielWiederAb = geraet.zeit() + 430;
          }
        }
        // Im beobachteten Vorlauf erst den Schnapper abfangen; kein Schritt in den Treffer.
        if (droht && ['bereit', 'block', 'erholung'].includes(s.eigenphase)) await block(true);
        else if (blockiert && !droht) await block(false);
        else if (s.aufgeschaltet && s.eigenphase === 'bereit' && jetzt >= schlagWiederAb) {
          if (s.waffe !== klinge) await taste('1');
          else if (s.distanz > schlagDistanz) await halte('w', 85);
          else {
            await taste('i');
            schlagWiederAb = geraet.zeit() + 180;
          }
        }
        await geraet.warte(45);
      }
    } finally { await block(false); }

    await geraet.warteSieg();
    assert.notEqual(grund, 'Spielerin gefallen', 'Widerspruch zwischen Niederlage und Siegmeldung');
    await geraet.warteKampfende();
    return { grund, spur };
  } catch (e) {
    const ende = await geraet.ende().catch(fehler => ({ nichtLesbar: fehler.message }));
    console.error('Endwirt-Siegdiagnose', JSON.stringify({ grund, fehler: e.message, ende, spur }));
    throw new Error('Endwirt-Sieg nicht belegt (' + grund + '): ' + e.message, { cause: e });
  }
}

/** Auf dem ersten DOM-Wechsel ablesen, bevor die gehaltene Taste die Figur weiterführt. */
export function beobachteEndwirtRueckzug(figur, meldung) {
  const main = document.querySelector('main');
  if (!main?.querySelector('[data-kampf]')) throw Error('Rückzugsbeobachtung ohne aktiven Kampf');
  const spur = { ereignis: null, letzterKampf: null };
  const probe = () => ({ zeit: Date.now(), ort: [figur.position.x, figur.position.z] });
  let bild;
  const kampflesen = () => {
    const hud = main.querySelector('[data-kampf][data-ich][data-gegner]');
    if (hud) spur.letzterKampf = { ...probe(), ich: hud.dataset.ich, gegner: hud.dataset.gegner };
    bild = requestAnimationFrame(kampflesen);
  };
  let kampfAusstieg;
  const beobachter = new MutationObserver(() => {
    if (!main.querySelector('[data-kampf]')) kampfAusstieg ??= probe();
    if (kampfAusstieg && [...main.querySelectorAll('[role="status"]')].some(n => n.textContent === meldung)) {
      spur.ereignis = { ...kampfAusstieg, meldung, meldungZeit: Date.now(), letzterKampf: spur.letzterKampf };
      spur.stop();
    }
  });
  spur.stop = () => {
    cancelAnimationFrame(bild);
    beobachter.disconnect();
  };
  kampflesen();
  beobachter.observe(main, { childList: true, characterData: true, subtree: true });
  return spur;
}

export function passtEndwirtSchreibung(paar, vorher, startzeit, ereignisOrt, radius) {
  const neu = paar?.aktuell;
  const zeit = Date.parse(neu?.geschrieben);
  const pos = neu?.spiel?.position;
  return zeit > Date.parse(vorher.aktuell.geschrieben) && zeit >= startzeit
    && pos?.length === 2 && Math.hypot(pos[0] - ereignisOrt[0], pos[1] - ereignisOrt[1]) <= radius;
}
