/** D809. Den Wolf der Felsmulde nur über sichtbares HUD und Tastatur reinigen oder töten. */
import assert from 'node:assert/strict';
import REINIGEN from '../../content/reinigen.json' with { type: 'json' };

/** Rohwerte der Kampfanzeige in einem Durchgang. `kommt` ist die Linie, aus der der Schlag sichtbar kommt. */
export function liesWolfHUD() {
  const hud = document.querySelector('[data-kampf]');
  if (!hud) return null;
  const ich = /^(\w+)(?::.*)? (-?\d+)$/.exec(hud.dataset.ich ?? '');
  const tier = /^\*?(\w+)(?::[^@]+)?@(\d+(?:\.\d+)?)$/.exec(hud.dataset.gegner ?? '');
  if (!ich || !tier) return { laedt: true };
  const linien = [...hud.querySelectorAll('[data-linie]')];
  const karte = linien[0]?.parentElement?.parentElement;
  const farbe = f => f.style.backgroundColor;
  const kommt = linien.find(f => ['rgb(224, 176, 80)', 'rgb(160, 69, 47)'].includes(farbe(f)));
  const zeilen = [...hud.querySelectorAll('div')].filter(e => !e.childElementCount).map(e => e.textContent.trim());
  return {
    ich: ich[1], leben: Number(ich[2]), tier: tier[1], distanz: Number(tier[2]),
    ziel: karte?.style.opacity === '1' ? Number.parseFloat(karte.firstElementChild.firstElementChild.style.width) : null,
    kommt: kommt?.dataset.linie ?? null, parade: !!kommt && farbe(kommt) === 'rgb(224, 176, 80)',
    greifbar: zeilen.includes('F — greifen'), kanal: zeilen.includes('im Griff — K löst'),
  };
}

const PFEIL = { oben: 'ArrowUp', unten: 'ArrowDown', links: 'ArrowLeft', rechts: 'ArrowRight' };

/** Endet, wenn die Kampfanzeige verschwindet. Was dabei herauskam, liest der Aufrufer aus dem Spielstand. */
export async function spieleWolf(seite, art, zeitlimitMs = 90_000) {
  const ende = Date.now() + zeitlimitMs;
  const spur = [];
  let block = false, zielAb = 0, schlagAb = 0, griffAb = 0, letztes = null;
  const setze = async an => {
    if (block === an) return;
    await seite.keyboard[an ? 'down' : 'up']('u'); block = an;
  };
  await seite.keyboard.press('1');
  try {
    while (Date.now() < ende) {
      const b = await seite.evaluate(liesWolfHUD), jetzt = Date.now();
      if (!b) return { spur, letztes };
      if (b.laedt) { await seite.waitForTimeout(30); continue; }
      letztes = b;
      assert(b.ich !== 'gefallen' && b.leben > 0, 'Niederlage gegen den Wolf: ' + JSON.stringify(spur.slice(-6)));
      if (b.tier === 'gefallen') { await setze(false); await seite.waitForTimeout(80); continue; }
      const droht = (b.tier === 'vorlauf' || b.tier === 'aktiv') && b.distanz < 4;
      if (b.kanal || b.ich === 'reinigen') await setze(false);
      else if (droht) {
        if (b.kommt && !block) await seite.keyboard.press(PFEIL[b.kommt]);
        if (b.parade || b.tier === 'aktiv') await setze(true);
      } else {
        await setze(false);
        const genug = art === 'reinigen' && b.ziel !== null && b.ziel <= REINIGEN.schwelle * 100;
        if (b.ziel === null) {
          if (jetzt > zielAb) { zielAb = jetzt + 700; await seite.keyboard.press('l'); }
        } else if (art === 'reinigen' && b.greifbar) {
          if (jetzt > griffAb) { griffAb = jetzt + 200; spur.push(['f', b.ziel, b.leben]); await seite.keyboard.press('f'); }
        } else if (b.ich === 'bereit' && b.distanz > (genug ? 1.5 : 2)) {
          await seite.keyboard.down('w');
          try { await seite.waitForTimeout(70); } finally { await seite.keyboard.up('w'); }
        } else if (!genug && b.ich === 'bereit' && jetzt > schlagAb) {
          schlagAb = jetzt + 350; spur.push(['j', b.ziel, b.leben]); await seite.keyboard.press('j');
        }
      }
      await seite.waitForTimeout(16);
    }
    throw Error('Wolfskampf erreichte das Zeitlimit: ' + JSON.stringify({ letztes, spur: spur.slice(-6) }));
  } finally { await setze(false); }
}
