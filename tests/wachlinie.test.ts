/**
 * D791 — Die Wachlinie (K7-Wolf im „Eimer“): Sie hält eine Grenze statt zu jagen, kämpft im festen Takt,
 * lässt sich durch Parade stellen und reisst sich aus jedem Griff der Marke mit derselben Ansage.
 */
import {
  SPIELERIN, WOLF, WACHWOLF, SCHRITT, PARADE,
  neuerKaempfer, blickAuf, simuliere, setzeBlockAn, setzeSchlagAn, loeseBlock, setzeReinigenAn, neueMarke,
  reinigenFenster, kannReinigen, istLahm, REINIGEN, type Kampfwelt, type Kaempfer,
} from '../src/kampf/echtzeit.js';
import { neuerWildrueckzug } from '../src/kampf/wildrueckzug.js';

let bestanden = 0, gescheitert = 0;
const pruefe = (name: string, gut: boolean, info = '') => {
  if (gut) bestanden++; else { gescheitert++; console.log(`✗ ${name} ${info}`); }
};
const W = WACHWOLF.wache!;

/** Wolf auf dem Posten (0,0), Spielerin `weit` m davor. */
function welt(weit: number): { w: Kampfwelt; s: Kaempfer; g: Kaempfer } {
  const s = neuerKaempfer('s', SPIELERIN, 0, weit, 0);
  const g = neuerKaempfer('g', WACHWOLF, 0, 0, blickAuf(0, 0, 0, weit));
  s.blick = blickAuf(0, weit, 0, 0);
  return { w: { spielerin: s, gegner: [g], ziel: null, marke: neueMarke() }, s, g };
}
const lauf = (w: Kampfwelt, sek: number, je?: (t: number) => void) => {
  for (let t = 0; t < sek - 1e-9; t += SCHRITT) { simuliere(w, SCHRITT); je?.(t + SCHRITT); }
};

pruefe('Werte sonst wie der Wolf', WACHWOLF.lebenMax === WOLF.lebenMax && WACHWOLF.schlag.schaden === WOLF.schlag.schaden && !WOLF.wache);

// Ausserhalb der Linie: Kreis, gleichmässiges Tempo, kein Angriff.
{
  const { w, s, g } = welt(W.linie + 3);
  let angriffe = 0, x = g.x, z = g.z;
  const tempi: number[] = [];
  lauf(w, 30, t => {
    if (g.phase !== 'bereit') angriffe++;
    if (t > 10) tempi.push(Math.hypot(g.x - x, g.z - z) / SCHRITT);
    x = g.x; z = g.z;
  });
  pruefe('jenseits der Linie greift sie nicht an', angriffe === 0 && s.leben === s.werte.lebenMax);
  pruefe('sie geht ihren Kreis', Math.abs(Math.hypot(g.x, g.z) - W.kreis) < 0.4, `${Math.hypot(g.x, g.z)}`);
  pruefe('immer gleich schnell', Math.max(...tempi) - Math.min(...tempi) < 0.15 && Math.abs(tempi[0] - W.gang) < 0.15,
    `${Math.min(...tempi)}…${Math.max(...tempi)}`);
}

// Innerhalb der Linie: Angriff im festen Takt.
{
  const { w, s, g } = welt(6);
  const beginne: number[] = [];
  lauf(w, 16, t => {
    s.leben = s.werte.lebenMax; if (s.phase !== 'bereit') { s.phase = 'bereit'; s.folge = []; }
    if (g.phase === 'vorlauf' && g.schlag === g.werte.schlag && g.zeit < SCHRITT * 1.5 && (beginne.at(-1) ?? -9) < t - 0.3) beginne.push(t);
  });
  const abstaende = beginne.slice(1).map((t, i) => t - beginne[i]);
  pruefe('jenseits greift sie an', beginne.length >= 4, `${beginne.length}`);
  pruefe('im festen Takt', abstaende.every(a => Math.abs(a - abstaende[0]) < 0.1), abstaende.map(a => a.toFixed(2)).join(' '));
}

// Hinaustreten: Sie setzt nicht nach.
{
  const { w, s, g } = welt(6);
  lauf(w, 1);
  s.x = 0; s.z = W.linie + 2; s.phase = 'bereit';
  lauf(w, 12, () => { if (g.phase !== 'bereit') s.z = W.linie + 2; });
  pruefe('hinter der Linie kehrt sie auf den Kreis zurück', Math.abs(Math.hypot(g.x, g.z) - W.kreis) < 0.4, `${Math.hypot(g.x, g.z)}`);
}

/** Lauf, bis der Wolf ausholt, dann rechtzeitig decken (richtige Linie). */
function pariere(w: Kampfwelt): boolean {
  const s = w.spielerin, g = w.gegner[0];
  let gut = false;
  for (let t = 0; t < 8 && !gut; t += SCHRITT) {
    if (g.phase === 'vorlauf' && s.phase === 'bereit' && g.schlag.vorlauf - g.zeit <= PARADE - 0.06) {
      s.linie = g.schlagLinie; setzeBlockAn(s);
    }
    gut = simuliere(w, SCHRITT).some(e => e.pariert);
  }
  return gut;
}

// Parade stellt: Haken, Marke greift auch am unversehrten Tier, direkt aus dem Block.
{
  const { w, s, g } = welt(5);
  pruefe('unversehrt und frei nicht greifbar', !reinigenFenster(REINIGEN, g));
  pruefe('Parade gelingt', pariere(w));
  pruefe('sie hakt', g.phase === 'betaeubt' && g.betaeubtFuer === W.haken && !!g.gestellt);
  pruefe('gestellt ist sie greifbar', reinigenFenster(REINIGEN, g) && g.leben === g.werte.lebenMax);
  pruefe('der Griff geht aus der Deckung', s.phase === 'block' && kannReinigen(w, g) && setzeReinigenAn(w, g.id), `${s.phase}`);

  lauf(w, 3);
  pruefe('der erste Griff reicht nicht', g.zustand !== 'rueckgefuehrt');
}
{
  const { w, s, g } = welt(5);
  // Höhepunkt: Griff, Aufbäumen, parieren, Griff — bis gereinigt.
  pariere(w);
  let griffe = 0, baeumen = 0;
  const gereinigt = () => (g.zustand as string) === 'rueckgefuehrt';
  while (!gereinigt() && griffe < 6) {
    loeseBlock(s);
    if (!setzeReinigenAn(w, g.id)) break;
    griffe++;
    for (let t = 0; t < 4 && s.phase === 'reinigen'; t += SCHRITT) simuliere(w, SCHRITT);
    if (gereinigt()) break;
    if (g.phase !== 'vorlauf' || g.schlag !== g.werte.wache!.aufbaeumen) break;
    baeumen++;
    if (!pariere(w)) break;
  }
  pruefe('drei Griffe, zweimal Aufbäumen', gereinigt() && griffe === 3 && baeumen === 2,
    `${g.zustand} griffe ${griffe} baeumen ${baeumen} rein ${g.reinigung} s ${s.phase} g ${g.phase}`);
}
// Ohne Parade trifft das Aufbäumen und kostet Fortschritt nichts Vorhandenes heimlich.
{
  const { w, s, g } = welt(5);
  pariere(w); loeseBlock(s); setzeReinigenAn(w, g.id);
  for (let t = 0; t < 4 && s.phase === 'reinigen'; t += SCHRITT) simuliere(w, SCHRITT);
  const vor = s.leben;
  pruefe('Aufbäumen sagt sich 0,5 s an', g.phase === 'vorlauf' && g.schlag.vorlauf === 0.5);
  lauf(w, 0.8);
  pruefe('ungedeckt trifft es', s.leben < vor);
  pruefe('der Fortschritt bleibt am Tier', (g.reinigung ?? 0) > 0.25 && (g.reinigung ?? 0) < 0.4, `${g.reinigung}`);
}

// Lahm: kein Angriff mehr, greifbar.
{
  const { w, s, g } = welt(5);
  g.leben = W.lahmAb * g.werte.lebenMax;
  let angriffe = 0;
  lauf(w, 8, () => { if (g.phase !== 'bereit') angriffe++; });
  pruefe('lahm greift sie nicht mehr an', istLahm(g) && angriffe === 0 && s.leben === s.werte.lebenMax);
  pruefe('lahm ist sie greifbar', reinigenFenster(REINIGEN, g));
}

// D793: Aus einer Kette heraus stirbt sie nicht; erst wenn sie wieder steht und hinkt.
{
  const { w, s, g } = welt(1.6);
  g.phase = 'betaeubt'; g.zeit = 0; g.betaeubtFuer = 4;
  for (let i = 0; i < 12; i++) { s.ausdauer.wert = 100; s.phase = 'bereit'; s.blick = blickAuf(s.x, s.z, g.x, g.z); setzeSchlagAn(s); lauf(w, 0.3); }
  pruefe('zwölf Hiebe in eine Betäubung töten nicht', (g.phase as string) !== 'gefallen' && g.leben === 1, `${g.phase} ${g.leben}`);
  s.phase = 'bereit'; s.x = 0; s.z = 9;
  lauf(w, 6);
  const [x, z] = [g.x, g.z];
  lauf(w, 1);
  pruefe('sie steht wieder auf und hinkt weiter', !!g.hinkt && (g.phase as string) === 'bereit' && Math.abs(Math.hypot(g.x - x, g.z - z) - W.hinken) < 0.1);
  s.x = g.x; s.z = g.z + 1.2; s.blick = blickAuf(s.x, s.z, g.x, g.z); s.ausdauer.wert = 100; s.phase = 'bereit';
  setzeSchlagAn(s); lauf(w, 0.5);
  pruefe('dann tötet ein einziger Hieb', (g.phase as string) === 'gefallen');
}

// Rückzug: erst wer drin war und hinaustritt.
{
  const { w, s } = welt(W.linie + 3);
  const r = neuerWildrueckzug([s.x, s.z], 60);
  let gemeldet = false;
  const eine = (sek: number) => lauf(w, sek, () => { gemeldet = r.beobachte(w, SCHRITT) || gemeldet; });
  eine(3);
  pruefe('vor der Linie kein Rückzug', !gemeldet);
  s.z = 6; eine(0.1);
  s.phase = 'bereit'; s.puffer = null; s.z = W.linie + 2; eine(1.5);
  pruefe('knapp hinter der Linie noch kein Rückzug', !gemeldet);
  s.phase = 'bereit'; s.x = 0; s.z = W.ab + 1; s.puffer = null;
  const g = w.gegner[0]; g.phase = 'bereit'; g.zeit = 0;
  eine(1.5);
  pruefe('wer weit hinaustritt, hat sich zurückgezogen', gemeldet);
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
