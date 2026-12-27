/** D1515–D1519 · Einzelduelle mit der Echtzeitregel. npm run kampfprobe [-- [kampffluss=1] Anzahl] */
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import roh from '../content/kampfprobe.json';
import haerte from '../content/verhaertete.json';
import { KampfprobeDaten, Verhaertete } from '../src/data/schema.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { kampfEntschieden } from '../src/kampf/freieaktionen.js';
import { GEGNER_WERTE } from '../src/kampf/gegnerregister.js';
import { mitFolgeAnsage, mitParadeLohn } from '../src/kampf/kampfbild.js';
import {
  PARADE, SCHRITT, SPIELERIN, WAFFEN, ZIELEN, aktiviereKampffluss, andereLinie, blickAuf, drehe, frei,
  istLahm, kannRollen, loeseBlock, setzeBlockAn, naechsterSchlag, naechtlich, neuerKaempfer, puffere, ruesteAus, simuliere,
  type KampfWerte, type Kampfwelt, type Schieber, type Schlag, type Waffe, type WaffenArt,
} from '../src/kampf/echtzeit.js';
import { schritt as ausdauerSchritt } from '../src/spieler/ausdauer.js';
import { GEHEN, RENNEN, WATEN_AB, WATEN_JE_SEK, WATEN_TEMPO } from '../src/spieler/tempo.js';
import { amKoerper, baueRegentenkampf, grosseFassung, simuliereRegent, type Regentenlauf } from '../src/spiel/regentenkampf.js';
import { zufall } from './kampfbot.js';
import { ladeRegent } from './regentsim.js';

export const DATEN = KampfprobeDaten.parse(roh);
type Profil = KampfprobeDaten['profile'][number];
export const WAFFENARTEN = Object.keys(WAFFEN) as WaffenArt[];
type Gegner = { id: string; werte: KampfWerte } | { id: string; boss: ReturnType<typeof ladeRegent> };
const dateien = (ordner: string) => readdirSync('content/' + ordner).filter(f => f.endsWith('.json')).sort().map(f => f.slice(0, -5));

function bestand(): Gegner[] {
  const regulaer = Object.entries(GEGNER_WERTE).map(([art, daten]) => {
    const id = art === 'kapsel' ? 'uebungsgegner' : art;
    const werte = mitParadeLohn(mitFolgeAnsage(daten), GEGNERBILD.zeichen.paradeOffen);
    return { id, werte: { ...werte, koerperfest: true, kontaktAngriff: true } };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const alle: Gegner[] = [...regulaer];
  for (const v of Verhaertete.parse(haerte)) {
    const id = v.gegnerart + '×' + v.leben + '/' + v.schaden;
    if (!alle.some(g => g.id === id)) alle.push({ id, werte: naechtlich(regulaer.find(g => g.id === v.gegnerart)!.werte, v) });
  }
  for (const id of dateien('regenten')) {
    const boss = ladeRegent(id);
    if (boss.daten.id !== id) throw new Error('Falsche Regenten-ID in ' + id);
    alle.push({ id, boss });
    if (boss.daten.gross) alle.push({ id: id + '-gross', boss: { ...boss, daten: grosseFassung(boss.daten) } });
  }
  return alle;
}
export const GEGNER = bestand();

interface Umgebung {
  ort: { x: number; z: number; achse: number };
  figur: { x: number; z: number; blick: number };
  imWasser: (x: number, z: number) => boolean;
  schiebe?: Schieber;
  /** Setzt die Kampf-Höhen und liefert die Wassertiefe der Figur in m. */
  hoehen: (welt: Kampfwelt) => number;
}
const bach = (x: number) => Math.abs(x) < DATEN.bachHalbbreite;
const name = (h: Schlag) => h.name ?? 'Grundschlag';
const folge = (id: string, nr: number) => nr ? id + '+' + nr : id;

/** Die Kette des Regenten trägt im Spiel für jeden Teilschlag denselben Namen. */
function angriffe(g: Gegner) {
  if ('boss' in g) return g.boss.daten.schlaege.flatMap(h => [h, ...(h.kette ?? [])]
    .map((teil, i) => ({ id: folge(h.move, i), vorlauf: teil.vorlauf })));
  const w = g.werte;
  return [w.schlag, ...(w.kette ?? []), ...(w.wache ? [w.wache.aufbaeumen] : [])]
    .map(h => ({ id: name(h), vorlauf: h.vorlauf }));
}

type Zaehler = Map<string, number>;
function zaehle(m: Zaehler, k: string) { m.set(k, (m.get(k) ?? 0) + 1); }
function protokoll() {
  return { angriffe: new Set<string>(), hiebe: new Set<string>(), ohneRolle: new Map<string, number>(), tode: new Map<string, number>(),
    maxPause: undefined as number | undefined };
}

// Das Zeitfenster folgt schrittKaempfer: Erst der erste Teilschritt nach der Eingabe zählt.
// Auch die Gleitkomma-Grenzen wie in der Engine durch Aufsummieren bestimmen.
function rollengrenzen() {
  const r = SPIELERIN.rolle;
  let t = 0, ab = 0, bis = 0;
  while (t < r.unverwundbarVon) { t += SCHRITT; ab++; }
  while (t < r.unverwundbarBis) { t += SCHRITT; bis++; }
  return { ab, bis: ab + bis };
}
const ROLLE = rollengrenzen();

export const decktRolle = (schritte: number) => schritte >= ROLLE.ab && schritte < ROLLE.bis;

/** Isoliert, frei, volle Ausdauer. Ein Schritt bis zur ersten sichtbaren Ansage wie in duell().
 * Geprüft ist der früheste Kontakt. Eine Kette kann im Duell noch Restzeit mitbringen. */
export function zuKurz(g: Gegner, reaktion: number): string[] {
  const benoetigt = 1 + Math.ceil(reaktion / SCHRITT) + ROLLE.ab;
  return angriffe(g).filter(h => {
    let t = 0;
    for (let i = 1; i < benoetigt; i++) {
      t += SCHRITT;
      if (t >= h.vorlauf) return true;
    }
    return false;
  }).map(h => h.id);
}

export function duell(gegner: Gegner, waffe: WaffenArt, p: Profil, saat: number, buch = protokoll(), ort?: Umgebung, gegnersinn = false, bau?: Waffe, kampffluss = false) {
  const z = zufall(Math.imul(saat, 7919)), winkel = z.r() * 2 * Math.PI;
  const abstand = 'boss' in gegner ? DATEN.regentenstart : DATEN.start;
  const figur = ort?.figur ?? { x: -Math.sin(winkel) * abstand, z: -Math.cos(winkel) * abstand, blick: winkel + Math.PI };
  let welt: Kampfwelt, lauf: Regentenlauf | undefined;
  if ('boss' in gegner) {
    ({ welt, lauf } = baueRegentenkampf(gegner.boss.daten, gegner.boss.regent, ort?.ort ?? { x: 0, z: 0, achse: 0 }, figur, saat));
  } else {
    welt = { spielerin: neuerKaempfer('spielerin', SPIELERIN, figur.x, figur.z, figur.blick),
      gegner: [neuerKaempfer(gegner.id, gegner.werte, 0, 0, winkel)], ziel: gegner.id };
  }
  if (gegnersinn) welt.gegnersinn = true;
  const u = ort ?? { imWasser: bach }, s = welt.spielerin, g = welt.gegner[0];
  if (bau) s.werkstatt = { [waffe]: bau };
  ruesteAus(s, waffe);
  if (kampffluss) aktiviereKampffluss(welt);
  if (ort) s.ausdauerFremd = true;
  const ende = Math.round((lauf ? DATEN.regentengrenze : DATEN.grenze) / SCHRITT);
  let i = 0, takt = 0, treffer = 0, erkannt = Infinity, abwehr = Infinity, seite = 1, angriff = '';
  const rollstarts: number[] = [];
  let schwung = g.schwung, hieb = s.schwung;
  let endeAktiv: number | undefined;
  const reserve = p.reserve * s.werte.rolle.kosten;
  const parieren = () => !lauf && !g.schlag.durch;
  while (i < ende && !kampfEntschieden(welt)) {
    if (g.aufgegeben !== undefined) {
      // Kein weiterer Hieb. Der Rückzug zählt bis zum tatsächlichen Ende auf dem Kampfplatz.
      simuliere(welt, SCHRITT);
      i++;
      continue;
    }
    const watet = !!ort && ort.hoehen(welt) >= WATEN_AB;
    let geht = false;
    const steht = (welt.stopp ?? 0) > 1e-9;
    if (g.schwung !== schwung) {
      // Bis zur nächsten Ansage, auch in Ketten. i zählt Trefferstopp mit.
      if (endeAktiv !== undefined) {
        buch.maxPause = Math.max(buch.maxPause ?? 0, i - endeAktiv);
        endeAktiv = undefined;
      }
      schwung = g.schwung;
      const k = lauf?.laufend;
      angriff = k ? folge(k.daten.move, k.kette.indexOf(g.schlag) + 1) : name(g.schlag);
      buch.angriffe.add(angriff);
      erkannt = i + Math.ceil(Math.max(DATEN.mindestens, z.normal(p.reaktion, p.streuung)) / SCHRITT);
      // Mitte des Parade- oder Rollfensters anstreben. Beim Lesefehler fällt die Abwehr aus.
      const r = s.werte.rolle, vor = parieren() ? PARADE / 2 : (r.unverwundbarVon + r.unverwundbarBis) / 2;
      const druck = i + Math.round((g.schlag.vorlauf - g.zeit - vor + z.normal(0, p.streuung)) / SCHRITT);
      abwehr = z.r() < p.fehler ? Infinity : Math.max(erkannt, druck);
      rollstarts.length = 0;
    }
    const droht = g.phase === 'vorlauf' || g.phase === 'aktiv';
    if (!steht) {
      if (!droht) loeseBlock(s);
      drehe(s, blickAuf(s.x, s.z, g.x, g.z), ZIELEN.drehrate, SCHRITT);
      const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz) || 1;
      if (droht && i >= erkannt) {
        // Tatsächlich mögliche Eingabe VOR der Entscheidung. Weder Fehlwürfe noch eine
        // verfehlte Rollrichtung machen aus einem freien Fenster einen Zwangstreffer.
        if (kannRollen(s)) rollstarts.push(takt);
        if (i >= abwehr) {
          if (parieren()) {
            s.linie = g.schlagLinie;
            if (setzeBlockAn(s)) abwehr = Infinity;
          } else {
            seite *= -1;
            // Schräg an der Schulter vorbei. Beim Regenten entlang des Körperrands.
            const hin = lauf ? 0 : 1;
            puffere(s, 'rolle', hin * dx - seite * dz, hin * dz + seite * dx);
            abwehr = Infinity;
          }
        }
      } else if (frei(s) || s.phase === 'erholung') {
        // An der Wachlinie muss die Figur nach dem Zusammenbruch wirklich ablassen.
        const wartet = g.werte.wache && istLahm(g) && (!g.hinkt || g.seitTreffer < g.werte.wache.ablassen);
        const rand = lauf ? amKoerper(lauf, g, s.x, s.z).rand : d - g.werte.radius;
        // Aus der Entfernung im Sprint nachsetzen, wenn die Kette beendet ist.
        s.rennt = !lauf && frei(s) && g.phase === 'erholung' && !g.folge.length && rand > (bau ?? WAFFEN[waffe]).schlag.reichweite;
        const schwer = naechsterSchlag(s, 'schwer').schlag;
        const art = g.phase === 'betaeubt' && (g.betaeubtFuer ?? g.werte.betaeubt) - g.zeit > schwer.vorlauf ? 'schwer' : 'leicht';
        const h = naechsterSchlag(s, art).schlag, reich = h.reichweite * DATEN.reichweitenanteil;
        const offen = lauf || g.phase === 'erholung' && !g.folge.length || g.phase === 'betaeubt' || istLahm(g);
        if (frei(s) && rand > reich) {
          geht = true;
          const weg = Math.min((watet ? WATEN_TEMPO : s.rennt ? RENNEN : GEHEN) * SCHRITT, rand - reich + DATEN.zugabe);
          const x = s.x + dx / d * weg, zNeu = s.z + dz / d * weg;
          if (ort?.schiebe) [s.x, s.z] = ort.schiebe(x, zNeu);
          else { s.x = x; s.z = zNeu; }
        } else if (offen && !wartet && rand <= reich && s.ausdauer.wert >= h.kosten + reserve && !s.puffer) {
          if (g.deckung) s.linie = z.r() < p.fehler ? g.deckung : andereLinie(g.deckung);
          puffere(s, art);
        }
      }
    }
    if (ort) s.ausdauer = ausdauerSchritt(s.ausdauer, SCHRITT, watet && geht ? WATEN_JE_SEK : 0);
    const aktiv = g.phase === 'aktiv';
    const neu = lauf ? simuliereRegent(welt, lauf, SCHRITT, u).treffer : simuliere(welt, SCHRITT);
    i++;
    // Eine Parade kann den Gegner noch im ersten aktiven Schritt betäuben.
    if (g.phase !== 'aktiv' && (aktiv || neu.some(e => e.von === g.id && e.pariert))) endeAktiv = i;
    if (!steht) takt++;
    if (s.schwung !== hieb) { buch.hiebe.add(name(s.schlag)); hieb = s.schwung; }
    for (const e of neu) if (e.auf === s.id && e.schaden > 0) {
      treffer++;
      if (e.toedlich) zaehle(buch.tode, angriff);
      if (!rollstarts.some(start => decktRolle(takt - start))) {
        zaehle(buch.ohneRolle, angriff + (i - erkannt < ROLLE.ab ? ' (spät)' : ' (gebunden)'));
      }
    }
  }
  const ausgang = s.phase === 'gefallen' ? 'Tod' : kampfEntschieden(welt) ? 'Sieg' : 'Zeitgrenze';
  return { welt, lauf, ausgang, zeit: i * SCHRITT, treffer, buch };
}

/** Echter Sieg, ohne Abkürzung über Leben, Phase, Ausdauer oder Kampfausgang. */
export function spieleWehrsieg(umgebung: Umgebung) {
  const wels = GEGNER.find(g => g.id === 'flussvater-gross')!;
  const { welt, lauf, ausgang } = duell(wels, 'klinge', DATEN.profile[2], DATEN.saat, protokoll(), umgebung);
  if (!lauf || ausgang !== 'Sieg') throw new Error('Wehrprobe endete mit ' + ausgang);
  return { welt, lauf };
}

/** Wilson-Intervall für den Sieganteil, z = 1,96 (zweiseitig 95 %). */
export function wilson(siege: number, n: number): [number, number] {
  const z = 1.96, p = siege / n, d = 1 + z * z / n;
  const mitte = (p + z * z / (2 * n)) / d;
  const halb = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / d;
  return [Math.max(0, mitte - halb), Math.min(1, mitte + halb)];
}

export function zeile(g: Gegner, waffe: WaffenArt, p: Profil, n = DATEN.laeufe, gegnersinn = false, kampffluss = false) {
  if (!Number.isSafeInteger(n) || n < 1 || n + DATEN.saat > 2 ** 32) throw new RangeError('Ungültige Laufzahl');
  const buch = protokoll(), w = WAFFEN[waffe];
  let siege = 0, zeit = 0, treffer = 0, patt = 0;
  for (let i = 0; i < n; i++) {
    const e = duell(g, waffe, p, DATEN.saat + i, buch, undefined, gegnersinn, undefined, kampffluss);
    if (e.ausgang === 'Sieg') siege++;
    if (e.ausgang === 'Zeitgrenze') patt++;
    zeit += e.zeit;
    treffer += e.treffer;
  }
  const haeufigste = Math.max(0, ...buch.tode.values());
  const ursachen = [...buch.tode].filter(([, zahl]) => zahl === haeufigste);
  const nie = angriffe(g).map(a => a.id).filter(k => !buch.angriffe.has(k));
  const ungenutzt = [...w.leicht, w.schwer, w.lauf].map(name).filter(k => !buch.hiebe.has(k));
  return { gegner: g.id, waffe, profil: p.name, siege, n, intervall: wilson(siege, n),
    zeit: zeit / n, treffer: treffer / n, ursachen, nie, ungenutzt, ohneRolle: [...buch.ohneRolle], patt, maxPause: buch.maxPause };
}

const anteil = (a: number) => (100 * a).toFixed(2);
const liste = (a: string[]) => a.join(', ') || '–';
const zahlen = (a: [string, number][]) => liste(a.map(([k, v]) => k + ' × ' + v));

export function tabelle(e: ReturnType<typeof zeile>, beschriftung: string = e.profil) {
  return '| ' + [e.gegner, e.waffe, beschriftung, e.siege + '/' + e.n, anteil(e.siege / e.n),
    e.intervall.map(anteil).join('–'), e.zeit.toFixed(2), e.treffer.toFixed(2), zahlen(e.ursachen),
    liste(e.nie), liste(e.ungenutzt), zahlen(e.ohneRolle), e.patt].join(' | ') + ' |';
}

export function fenstertabelle() {
  const kopf = ['Gegner', ...DATEN.profile.map(p => p.name), 'Mindestreaktion'];
  const zeilen = GEGNER.map(g => [g.id, ...[...DATEN.profile.map(p => p.reaktion), DATEN.mindestens].map(r => liste(zuKurz(g, r)))]);
  return [kopf, kopf.map(() => '---'), ...zeilen].map(z => '| ' + z.join(' | ') + ' |').join('\n');
}

/** D1560 · Gleiche Saat, gleiche Waffenanteile. Auch Niederlagen und Zeitgrenzen zählen in beide Mittel. */
export function gegnersinnVergleich(g: Gegner, n = DATEN.laeufe) {
  const gut = DATEN.profile.find(p => p.name === 'gut')!;
  const summe = (gegnersinn: boolean) => {
    let siege = 0, zeit = 0, treffer = 0, patt = 0;
    let maxPause: number | undefined;
    for (const w of WAFFENARTEN) {
      const e = zeile(g, w, gut, n, gegnersinn);
      if (e.maxPause !== undefined) maxPause = Math.max(maxPause ?? 0, e.maxPause);
      siege += e.siege;
      zeit += e.zeit;
      treffer += e.treffer;
      patt += e.patt;
    }
    return { siege, n: n * WAFFENARTEN.length, zeit: zeit / WAFFENARTEN.length, treffer: treffer / WAFFENARTEN.length, patt, maxPause };
  };
  return { aus: summe(false), an: summe(true) };
}

type Stichprobe = Pick<ReturnType<typeof gegnersinnVergleich>['aus'], 'siege' | 'n' | 'maxPause'>;

/** Vorgaben für die gepaarte Probe. Grenzen vor dem Runden in Siegen und Schritten prüfen. */
export function gegnersinnBefund(aus: Stichprobe, an: Stichprobe) {
  if (aus.n !== an.n || !aus.n) throw new RangeError('Ungleiche oder leere Stichproben');
  const differenz = an.siege - aus.siege;
  const quote = Math.abs(differenz) * 100 <= 5 * aus.n;
  const pause = aus.maxPause === undefined || an.maxPause === undefined ? undefined
    : an.maxPause * 100 <= 120 * aus.maxPause;
  return { punkte: 100 * differenz / aus.n, quote, pause };
}

function vergleicheGegnersinn(n: number, auswahl: string[]) {
  if (!Number.isSafeInteger(n) || n < 10) throw new RangeError('Mindestens zehn Saaten je Waffe erforderlich');
  for (const id of auswahl) if (!GEGNER.some(g => g.id === id)) throw new Error('Unbekannter Gegner ' + id);
  const sekunden = (t?: number) => t === undefined ? '–' : (t * SCHRITT).toFixed(3);
  const urteil = (ok?: boolean) => ok === undefined ? 'offen' : ok ? 'ja' : 'nein';
  console.log(`Profil gut, je Waffe ${n} Saaten ab ${DATEN.saat}. Pause vom Ende der aktiven Phase bis zum nächsten Vorlauf einschließlich Trefferstopp.\n`);
  console.log('| Gegner | Siege % aus | an | Δ Prozentpunkte | ±5 eingehalten | Max. Pause s aus | an | ≤ +20 % | Ø s aus | an | Ø Treffer erlitten aus | an | Zeitgrenze aus | an |');
  console.log('|---|' + '---:|'.repeat(13));
  for (const g of GEGNER) {
    if (auswahl.length && !auswahl.includes(g.id)) continue;
    const { aus, an } = gegnersinnVergleich(g, n);
    const b = gegnersinnBefund(aus, an);
    console.log('| ' + [g.id, anteil(aus.siege / aus.n), anteil(an.siege / an.n),
      b.punkte.toFixed(2), urteil(b.quote), sekunden(aus.maxPause), sekunden(an.maxPause), urteil(b.pause),
      aus.zeit.toFixed(2), an.zeit.toFixed(2), aus.treffer.toFixed(2), an.treffer.toFixed(2), aus.patt, an.patt].join(' | ') + ' |');
  }
}

function hauptprogramm() {
  if (process.argv[2] === 'gegnersinn') return vergleicheGegnersinn(Number(process.argv[3] ?? DATEN.laeufe), process.argv.slice(4));
  const vergleich = process.argv[2] === 'reserve';
  const argumente = process.argv.slice(vergleich ? 3 : 2);
  const kampffluss = argumente.includes('kampffluss=1');
  const n = Number(argumente.find(a => a !== 'kampffluss=1' && a !== 'kampffluss=0') ?? DATEN.laeufe);
  if (kampffluss) console.log('## Einzelduelle mit kampffluss=1\n');
  console.log('| Gegner | Waffe | Profil | Siege | % | 95 % in % | Ø s | Ø Treffer erlitten | Häufigster Tod | Gegner nie | Waffe nie | Treffer ohne Rollfenster | Zeitgrenze |');
  console.log('|' + '---|'.repeat(13));
  if (vergleich) {
    for (const v of DATEN.gegenproben) {
      const gegner = GEGNER.find(g => g.id === v.gegner);
      if (!gegner) throw new Error('Unbekannter Gegner ' + v.gegner);
      const profil = DATEN.profile.find(p => p.name === v.profil)!;
      const e = zeile(gegner, v.waffe, { ...profil, reserve: v.reserve }, n, false, kampffluss);
      console.log(tabelle(e, e.profil + ' (' + v.reserve * SPIELERIN.rolle.kosten + ' Reserve)'));
    }
  } else {
    for (const g of GEGNER) for (const w of WAFFENARTEN) for (const p of DATEN.profile) console.log(tabelle(zeile(g, w, p, n, false, kampffluss)));
    console.log('\n## Zu kurze Ansage für Rollschutz beim ersten Kontakt (frei, ohne Streuung)\n');
    console.log(fenstertabelle());
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) hauptprogramm();
