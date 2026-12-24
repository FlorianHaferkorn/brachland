/**
 * D879. Spielt einen vorhandenen Fahrer ganz über ein nachgebildetes Standard-Pad: Was er an Tasten und Mauszügen schickt,
 * kommt im Spiel als Knopf oder Stick an, Tastatur und Maus bleiben unberührt. Kein Ersatz für ein echtes Gerät: Geprüft
 * wird die Belegung und der Weg durch Welt, Kampf und Fenster, nicht das Gefühl in der Hand.
 *
 * `fehlt` sammelt, wofür der Fahrer eine Taste hat, das Pad aber keinen Knopf (`content/belegung.json`).
 */
const KNOPF = { f: 2, j: 5, i: 7, u: 4, l: 11, k: 1, Enter: 0, Space: 0, Escape: 9, ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15, Shift: 10 };
const ACHSE = { w: [1, -1], s: [1, 1], a: [0, -1], d: [0, 1] };
/** Ausschlag beim Umsehen; ab 0,8 wechselt der Stick das Ziel. */
const BLICK = .7;

export async function alsPad(seite, { drehrate, totzone }) {
  const fehlt = new Map();
  await seite.addInitScript(() => {
    const pad = { id: 'BRACHLAND Standardpad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  });
  const setze = (taste, an) => seite.evaluate(async ({ taste, an, knopf, achse }) => {
    const pad = navigator.getGamepads()[0];
    if (achse) pad.axes[achse[0]] = an ? achse[1] : 0;
    // Pfeile wählen im Kampf die Linie. Dafür hat das Pad nichts.
    else if (knopf === undefined || (taste.startsWith('Arrow') && document.querySelector('[data-kampf]'))) return false;
    else { pad.buttons[knopf].pressed = an; pad.buttons[knopf].value = Number(an); }
    await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return true;
  }, { taste, an, knopf: KNOPF[taste], achse: ACHSE[taste] });
  const melde = async (taste, an) => { if (!await setze(taste, an) && an) fehlt.set(taste, (fehlt.get(taste) ?? 0) + 1); };
  const tastatur = { down: t => melde(t, true), up: t => melde(t, false), press: async t => {
    // Einen gelesenen Fund schließt am Pad A, nicht Start. So steht es unter dem Text.
    if (t === 'Escape' && await seite.locator('[role="dialog"]:not([inert] *)').filter({ hasText: 'Esc / Pad A' }).count()) t = 'Enter';
    await melde(t, true); await melde(t, false);
  } };
  let x = 0, von = null;
  const maus = {
    move: async neu => { x = neu; }, down: async () => { von = x; },
    up: async () => {
      const dx = x - (von ?? x); von = null;
      if (!dx) return;
      // Ein Mauszug dreht um Strecke je 320 Punkte, der Stick um Ausschlag mal Zeit.
      const ms = Math.abs(dx) / 320 / ((BLICK - totzone) / (1 - totzone) * drehrate) * 1000;
      await seite.evaluate(async ({ rx, ms }) => {
        const pad = navigator.getGamepads()[0], t0 = performance.now();
        pad.axes[2] = rx;
        while (performance.now() - t0 < ms) await new Promise(ok => requestAnimationFrame(ok));
        pad.axes[2] = 0;
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
      }, { rx: Math.sign(dx) * BLICK, ms });
    },
  };
  Object.defineProperty(seite, 'keyboard', { configurable: true, value: tastatur });
  Object.defineProperty(seite, 'mouse', { configurable: true, value: maus });
  /** Einen Knopf im Fenster mit Steuerkreuz und A drücken, statt ihn anzuklicken. */
  const druecke = async knopf => {
    await knopf.waitFor();
    // Nur abwärts: Links und Rechts verstellen auf einem Regler den Wert, statt weiterzugehen.
    for (let i = 0; i < 48; i++) {
      if (await knopf.evaluate(e => e === document.activeElement)) { await tastatur.press('Enter'); return; }
      await tastatur.press('ArrowDown'); await seite.waitForTimeout(90);
    }
    throw Error('Mit dem Steuerkreuz nicht zu erreichen: ' + await knopf.innerText());
  };
  return { fehlt, druecke };
}
