/** D795 — Das Bild des K7-Wolfs folgt der Regel: richtiger Clip, Maul vorn beim Schaden, keine Sprünge im Clip. */
import {
  SPIELERIN, WACHWOLF, WOLF, KEILER, SCHRITT, blickAuf, neuerKaempfer, setzeSchlagAn, simuliere, type Kampfwelt,
} from '../src/kampf/echtzeit.js';
import { mitFolgeAnsage } from '../src/kampf/kampfbild.js';
import { SATZ, WACHCLIP, fuehreSatz, neuerSatz, wachBild, zuckStaerke } from '../src/kampf/wachclip.js';

let bestanden = 0, gescheitert = 0;
const pruefe = (name: string, gut: boolean, info = '') => {
  if (gut) bestanden++; else { gescheitert++; console.log(`✗ ${name} ${info}`); }
};
const alle = () => true;
const welt = (z = 1.6) => {
  const s = neuerKaempfer('s', SPIELERIN, 0, z), g = neuerKaempfer('g', WACHWOLF, 0, 0, blickAuf(0, 0, 0, z));
  s.blick = blickAuf(0, z, 0, 0);
  const w: Kampfwelt = { spielerin: s, gegner: [g], ziel: null };
  return { w, s, g };
};
const W = WACHWOLF.wache!;

// Biss und Nachbiss: Im Augenblick des Schadens ist das Maul vorn, und der Clip läuft in einem Schlag nie zurück.
{
  const { w, g } = welt();
  setzeSchlagAn(g);
  let treffer = 0, vorn = true, zurueck = false, letzte = -1, schwung = g.schwung, clips = new Set<string>();
  for (let t = 0; t < 2.2; t += SCHRITT) {
    const e = simuliere(w, SCHRITT);
    if (g.phase === 'bereit') break;
    const b = wachBild(g, 0, false, alle)!;
    clips.add(b.clip);
    if (g.schwung === schwung && b.zeit! < letzte - 1e-6) zurueck = true;
    schwung = g.schwung; letzte = b.zeit!;
    if (e.some(x => x.auf === 's' && x.schaden > 0)) { treffer++; vorn &&= Math.abs(b.zeit! - WACHCLIP.Biss.vorn) < 0.02; }
  }
  pruefe('beide Bisse spielen den Biss', clips.size === 1 && clips.has('Biss'), [...clips].join());
  pruefe('beide Treffer mit dem Maul vorn', treffer === 2 && vorn, `${treffer}`);
  pruefe('kein Rücksprung im Schlag', !zurueck);
}
// D940: Ein Hieb in die Ansage reisst den Kopf weg — sofort zu sehen, ohne Sprung, und vor dem Satz ist er wieder gerade.
for (const bei of [0.05, 0.12, 0.2, 0.28, 0.39]) {
  const { w, g } = welt();
  setzeSchlagAn(g);
  let meist = 0, sprung = 0, letzte = 0, imSatz = 0;
  for (let t = 0; g.phase === 'vorlauf'; t += SCHRITT) {
    if (t >= bei && t < bei + SCHRITT) g.seitTreffer = 0;
    simuliere(w, SCHRITT);
    const k = zuckStaerke(g);
    if (g.phase === 'vorlauf' && g.zeit >= WACHWOLF.schlag.vorlauf - WACHWOLF.schlag.aktiv) imSatz = Math.max(imSatz, k);
    meist = Math.max(meist, k); sprung = Math.max(sprung, Math.abs(k - letzte)); letzte = k;
  }
  // Unmittelbar vor dem Satz (0,4 s) bleibt nichts mehr übrig: Der Biss ist schon unterwegs.
  if (bei < 0.3) pruefe(`Hieb bei ${bei} s: Kopf wird weggerissen`, meist > (bei <= 0.2 ? 0.9 : 0.25), meist.toFixed(2));
  pruefe(`Hieb bei ${bei} s: kein Sprung`, sprung < 0.22, sprung.toFixed(2));
  pruefe(`Hieb bei ${bei} s: im Satz gerade`, imSatz < 1e-9, `${imSatz}`);
}
{
  const { g } = welt(); setzeSchlagAn(g); g.zeit = 0.05; g.seitTreffer = 0.1;
  pruefe('ein Treffer vor der Ansage zuckt nicht nach', zuckStaerke(g) === 0);
  const wolf = neuerKaempfer('w', WOLF, 0, 0, 0); setzeSchlagAn(wolf); wolf.zeit = 0.2; wolf.seitTreffer = 0.08;
  pruefe('nur die Wachlinie', zuckStaerke(wolf) === 0);
}
// Der Satz bringt das Maul an die Figur, wo die Regel trifft, und springt nicht.
for (const abstand of [1, 1.6, 2]) {
  const { w, s, g } = welt(abstand);
  const a = neuerSatz();
  setzeSchlagAn(g);
  let luecke = NaN, sprung = 0, vor = 0;
  for (let t = 0; t < 3; t += SCHRITT) {
    const d = Math.hypot(s.x - g.x, s.z - g.z), e = simuliere(w, SCHRITT);
    const x = fuehreSatz(a, g, Math.hypot(s.x - g.x, s.z - g.z), SPIELERIN.radius, SCHRITT);
    sprung = Math.max(sprung, Math.abs(x - vor)); vor = x;
    if (Number.isNaN(luecke) && e.some(k => k.auf === 's')) luecke = d - SPIELERIN.radius - SATZ.maul - x;
    if (e.length) s.leben = 100;
    if (g.phase === 'bereit') g.seitSchlag = 0;
  }
  pruefe(`Abstand ${abstand} m: Maul an der Figur`, luecke <= 0.05, luecke.toFixed(2));
  pruefe(`Abstand ${abstand} m: kein Sprung des Leibs`, sprung <= 0.2, sprung.toFixed(2));
}
// Aufbäumen ist ein eigenes Bild.
{
  const { w, g } = welt();
  setzeSchlagAn(g, W.aufbaeumen);
  pruefe('Aufbäumen beginnt bei 0', wachBild(g, 0, false, alle)!.clip === 'Aufbaeumen' && wachBild(g, 0, false, alle)!.zeit === 0);
  let vorn = -1;
  for (let t = 0; t < 1; t += SCHRITT) if (simuliere(w, SCHRITT).some(x => x.auf === 's')) { vorn = wachBild(g, 0, false, alle)!.zeit!; break; }
  pruefe('Aufbäumen trifft unten', Math.abs(vorn - WACHCLIP.Aufbaeumen.vorn) < 0.02, `${vorn}`);
}
// Haken, Griff, Zusammenbruch, Hinken.
{
  const { g } = welt();
  g.phase = 'betaeubt'; g.gestellt = true; g.betaeubtFuer = W.haken; g.zeit = 1;
  pruefe('gestellt steht er im Haken, in Echtzeit', wachBild(g, 0, false, alle)!.clip === 'Haken' && Math.abs(wachBild(g, 0, false, alle)!.zeit! - 1) < 1e-6);
  g.gestellt = false; g.betaeubtFuer = 1.5; g.zeit = 1.5;
  pruefe('der Griff endet, wo sich der Haken löst', Math.abs(wachBild(g, 0, true, alle)!.zeit! - WACHCLIP.Haken.loest) < 1e-6);
  pruefe('gewöhnlich betäubt: wie jedes Tier', wachBild(g, 0, false, alle) === null);
  g.bricht = true; g.betaeubtFuer = W.zusammenbruch; g.zeit = 0.28;
  pruefe('Zusammenbruch in Echtzeit', wachBild(g, 0, false, alle)!.clip === 'Zusammenbruch' && Math.abs(wachBild(g, 0, false, alle)!.zeit! - 0.28) < 1e-6);
  g.phase = 'bereit'; g.hinkt = true;
  const h = wachBild(g, W.hinken, false, alle)!;
  pruefe('Hinken im Tempo der Regel ohne Gleiten', h.clip === 'Hinken' && Math.abs(h.rate - 1) < 1e-6);
  g.hinkt = false;
  const k = wachBild(g, W.gang, false, alle)!;
  pruefe('Wachgang im Tempo der Regel ohne Gleiten', k.clip === 'Wachgang' && Math.abs(k.rate - 1) < 1e-6);
  pruefe('nachsetzen: Trab, darüber der Galopp des Rigs', wachBild(g, WACHWOLF.tempo!, false, alle)!.clip === 'Trab' && wachBild(g, 6, false, alle) === null);
}
// Rückfall und Geltung.
{
  const { g } = welt();
  setzeSchlagAn(g);
  pruefe('fehlt der Clip, zeichnet der alte Weg', wachBild(g, 0, false, () => false) === null);
  const wolf = neuerKaempfer('w', WOLF, 0, 0);
  setzeSchlagAn(wolf);
  pruefe('gilt nur für die Wachlinie', wachBild(wolf, 0, false, alle) === null);
}
// D953: Beide Bisse des Rudels mit kurzer und langer Folgeansage, an der wirklichen Kampfuhr.
for (const werte of [WOLF, mitFolgeAnsage(WOLF)]) {
  const { w } = welt(), g = neuerKaempfer('g', werte, 0, 0, blickAuf(0, 0, 0, w.spielerin.z));
  w.gegner[0] = g;
  const bild = () => wachBild(g, 0, false, alle, true);
  pruefe('im Stand kein Sprungbiss', bild() === null);
  setzeSchlagAn(g);
  pruefe('Rudel ohne Bissclip bleibt beim alten Angriff', wachBild(g, 0, false, () => false, true) === null);
  let schwung = g.schwung, letzte = -1, treffer = 0, stetig = true, aktiv = 0;
  for (let t = 0; t < 3; t += SCHRITT) {
    const ereignisse = simuliere(w, SCHRITT);
    if (g.phase === 'bereit') break;
    const b = bild();
    if (b?.clip !== 'Biss' || b.zeit === null) { stetig = false; break; }
    if (schwung !== g.schwung) {
      pruefe('kurzer Nachbiss setzt im Ducken ein, langer holt neu aus',
        werte === WOLF ? b.zeit >= WACHCLIP.Biss.scheitel / 2 : b.zeit < .02);
    }
    if (schwung === g.schwung && letzte >= 0) stetig &&= b.zeit >= letzte && b.zeit - letzte < .05;
    if (g.phase === 'aktiv') {
      aktiv++;
      stetig &&= Math.abs(b.zeit - WACHCLIP.Biss.vorn - g.zeit) < 1e-6;
    }
    if (ereignisse.some(e => e.auf === 's' && e.schaden > 0)) {
      treffer++;
      stetig &&= Math.abs(b.zeit - WACHCLIP.Biss.vorn) < .02;
    }
    schwung = g.schwung; letzte = b.zeit;
  }
  pruefe('zwei Treffer am Kontakt, Bewegung durch beide Trefferfenster', treffer === 2 && aktiv > 2 && stetig);
  pruefe('Landung bis zum Ende', letzte > WACHCLIP.Biss.ende - .02 && bild() === null);
}
{
  const k = neuerKaempfer('k', KEILER, 0, 0); setzeSchlagAn(k);
  pruefe('kein Sprungbiss beim Keiler', wachBild(k, 0, false, alle, true) === null);
  const { g } = welt(); setzeSchlagAn(g); g.phase = 'aktiv'; g.zeit = .05;
  pruefe('Wachlinie behält ihre Kontaktpose', wachBild(g, 0, false, alle, true)?.zeit === WACHCLIP.Biss.vorn);
}
// Der Zusammenbruch der Regel: einmal, volle Länge, auch wenn weiter auf ihn eingeschlagen wird.
{
  const { w, s, g } = welt();
  g.leben = W.lahmAb * WACHWOLF.lebenMax + 1;
  const schlage = () => { s.ausdauer.wert = 100; s.phase = 'bereit'; s.blick = blickAuf(s.x, s.z, g.x, g.z); setzeSchlagAn(s); };
  schlage();
  let beginn = -1, ende = -1, zurueck = false, letzte = -1, tot = false;
  for (let t = 0; t < 4 && ende < 0; t += SCHRITT) {
    if (beginn >= 0 && s.phase === 'erholung') schlage();
    simuliere(w, SCHRITT);
    if (g.bricht && beginn < 0) beginn = t;
    if (beginn >= 0 && g.phase === 'betaeubt') { if (g.zeit < letzte - 1e-9) zurueck = true; letzte = g.zeit; }
    if (beginn >= 0 && g.phase !== 'betaeubt') ende = t;
  }
  pruefe('er bricht zusammen, sobald er schwer verwundet ist', beginn >= 0);
  // An seiner eigenen Uhr: Der Trefferstopp hält bei jedem Hieb die Welt an, den Clip auch.
  pruefe('der Zusammenbruch dauert, was der Clip dauert', Math.abs(letzte - WACHCLIP.Zusammenbruch.ende) < 0.03 && W.zusammenbruch === WACHCLIP.Zusammenbruch.ende, `${letzte.toFixed(2)}`);
  pruefe('weitere Hiebe beginnen ihn nicht neu und töten nicht', !zurueck && (g.phase as string) !== 'gefallen');
  // Ohne Pause weitergehämmert, auch wenn er schon steht: Er stirbt nicht.
  for (let t = 0; t < 4; t += SCHRITT) {
    if (s.phase === 'erholung' || s.phase === 'bereit') { s.x = g.x; s.z = g.z + 1.2; schlage(); }
    simuliere(w, SCHRITT); tot ||= (g.phase as string) === 'gefallen';
  }
  pruefe('blindes Weiterhämmern tötet nicht', g.hinkt === true && !tot);
  s.phase = 'bereit'; s.z = g.z + 9;
  for (let t = 0; t < W.ablassen + 0.1; t += SCHRITT) simuliere(w, SCHRITT);
  s.x = g.x; s.z = g.z + 1.2; schlage();
  for (let t = 0; t < 0.5; t += SCHRITT) simuliere(w, SCHRITT);
  pruefe('nach dem Ablassen tötet ein Hieb', (g.phase as string) === 'gefallen');
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
