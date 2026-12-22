/** G-144. CPU-Steuerungsprobe mit der vorhandenen Spielweg-Lenkung und denselben Weltabfragen wie die Streckenprüfung. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fahreSpielweg, spielwegAusAbschnitten } from './spielweg.mjs';
import { abstand, GRENZEN, ladeMoorroute, ladeMoorweg, pruefeMoorweg } from './moorweg-probe.js';

const MAUS_JE_RADIANT = 320; // Gleich wie Spielersteuerung und Spielweg.
const WAT_TEMPO = 1.9; // RegionsSzene, WATEN_TEMPO.

export async function moorwegLauf(welt, bericht) {
  const { GEHEN } = await import('../../src/spieler/tempo.js');
  const weg = spielwegAusAbschnitten(bericht);
  let p = weg.punkte[0];
  let blick = weg.blick, zeitMs = 0, gehalten = false;
  let groessterSchritt = 0, groessterSchub = 0, tiefsterSchritt = 0;
  let steigungMax = 0;
  const halte = [];
  const steuerung = {
    lies: () => ({ x: p[0], z: p[1], zeitMs }),
    vorwaerts(an) { gehalten = an; },
    drehen(px) {
      assert(!gehalten, 'Wende findet im Stand statt');
      blick -= px / MAUS_JE_RADIANT;
      return px;
    },
    warten(ms) {
      zeitMs += ms;
      if (!gehalten) return;
      const dt = Math.min(ms / 1000, .1);
      const dx = -Math.sin(blick), dz = -Math.cos(blick);
      const fussY = welt.hoehe(p);
      const tiefe = welt.wasser(p);
      assert(tiefe < GRENZEN.schwimmen, 'Simulierter Gehschritt geriet ins Schwimmwasser');
      assert(Number.isFinite(fussY), 'Fehlende Tritthöhe im Gehschritt');
      const voraus = [p[0] + dx * GRENZEN.tastweite, p[1] + dz * GRENZEN.tastweite];
      const steigung = (welt.hoehe(voraus) - fussY) / GRENZEN.tastweite;
      steigungMax = Math.max(steigungMax, steigung);
      if (steigung > GRENZEN.gefaelle) return;
      const meter = (tiefe >= GRENZEN.waten ? WAT_TEMPO : GEHEN) * dt;
      const versuch = [p[0] + dx * meter, p[1] + dz * meter];
      const ziel = welt.kollision.schiebeRaus(...versuch);
      assert(welt.wasser(ziel) < GRENZEN.schwimmen, 'Simulierter Schritt endet im Schwimmwasser');
      assert(abstand(p, ziel) <= GEHEN * dt + .001, 'Positionssprung statt Gehschritt');
      groessterSchub = Math.max(groessterSchub, abstand(versuch, ziel));
      groessterSchritt = Math.max(groessterSchritt, abstand(p, ziel));
      tiefsterSchritt = Math.max(tiefsterSchritt, tiefe, welt.wasser(ziel));
      p = ziel;
    },
  };
  const lauf = await fahreSpielweg(steuerung, weg, {
    beiWegpunkt: async ({ halt, x, z }) => {
      assert(!gehalten, 'Stillstand am Halt');
      halte.push({ id: halt.id, position: [x, z], abstand: abstand([x, z], halt.anker) });
      await steuerung.warten(250);
      assert.deepEqual(p, [x, z], 'Am Halt darf sich die Position nicht ändern');
    },
  });
  const { spur, ...befund } = lauf;
  return { ...befund, messbilder: spur.length, halte, groessterSchritt, groessterSchub, tiefsterSchritt, steigungMax };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const welt = await ladeMoorweg();
  try {
    const lauf = await moorwegLauf(welt, pruefeMoorweg(welt, ladeMoorroute()));
    console.log(JSON.stringify(lauf, null, 2));
    if (!lauf.fertig) process.exitCode = 1;
  } finally { welt.entsorge(); }
}
