/** D1556–D1559 · Freier Gang und Angriffsentscheidung. Keine Eingaben, Uhr oder Zufallsquelle. */
import roh from '../../content/gegnersinn.json';
import spuren from '../../content/fussspuren.json';
import { GegnersinnDaten } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import type { Kaempfer } from './echtzeit.js';
import { KREATUR_DER_ART } from './kampfende.js';

const daten = GegnersinnDaten.parse(roh);
type Art = keyof typeof daten.arten;
type Gegenueber = Pick<Kaempfer, 'x' | 'z' | 'blick' | 'phase' | 'zeit' | 'schlag' | 'schlagLinie' | 'werte'>;
type Grenzen = typeof import('./echtzeit.js').GEGNER_KI;

export interface Jagd {
  vx: number; vz: number; omega: number;
  seite: number; lauert: number; scheu: number; absetzen: number;
  leben: number; ausgewichen?: number;
  /** Beim Ausweichen vor Geräten auch ohne Gegnersinn angelegt. */
  wartet?: number; siehtSeit?: number;
}

export function jagdart(art?: string): art is Art {
  return !!art && Object.hasOwn(daten.arten, art);
}

const begrenze = (x: number, max: number) => Math.max(-max, Math.min(max, x));
const winkel = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Ebene, fester Boden. Näherung als Quader mit der Grundfläche der umschriebenen Kapsel.
 * Beim Drehen greifen entgegengesetzte Kräfte im Abstand r von der Mitte an.
 * |F| + |M|/r ≤ min(Muskelkraft, μmg), also kein doppelter Bodenschub in der Kurve. */
export function antrieb(art: Art, g: Kaempfer['werte']) {
  const typ = g.mensch ? 'spieler' : KREATUR_DER_ART[art];
  const kg = spuren.arten[typ as keyof typeof spuren.arten].kg;
  const r = g.radius, h = g.halbLaenge ?? 0;
  const traegheit = kg * ((2 * r) ** 2 + (2 * (r + h)) ** 2) / 12;
  const kraft = Math.min(daten.arten[art].kraftN, daten.reibung * kg * PHYSIK.schwerkraft);
  return { a: kraft / kg, alpha: kraft * Math.max(h, r) / traegheit };
}

/** Drehimpuls zuerst abbremsen, restliche Kraft für den Gang. v in m/s, ω in rad/s. */
export function lenke(j: Jagd, motor: ReturnType<typeof antrieb>, dt: number, vx: number, vz: number, omega: number) {
  const dw = begrenze(omega - j.omega, motor.alpha * dt);
  j.omega += dw;
  const dv = motor.a * Math.max(0, dt - Math.abs(dw) / motor.alpha);
  const dx = vx - j.vx, dz = vz - j.vz, betrag = Math.hypot(dx, dz);
  if (betrag <= dv) { j.vx = vx; j.vz = vz; }
  else { j.vx += dx * dv / betrag; j.vz += dz * dv / betrag; }
}

/** Nach einem Luftbiss entfällt nur der noch nicht begonnene Nachbiss. */
export function nachBiss(g: Kaempfer, ziel: string): void {
  const j = g.jagd, art = g.werte.gegnerart;
  if (!j || !jagdart(art) || (g.erreicht.has(ziel) && j.ausgewichen !== g.schwung)) return;
  const profil = daten.arten[art];
  if (!('absetzenS' in profil)) return;
  g.folge = [];
  // Nur den eigenen Vorschritt zurücknehmen. Aus dem Stand gibt Antritt
  // und Bremsung mit gleichem a den Weg a·t²/4, ohne Kurve und Hindernisse.
  const schritt = g.schlag.schritt ?? 0;
  j.absetzen = Math.min(profil.absetzenS, 2 * Math.sqrt(schritt / antrieb(art, g.werte).a));
  j.seite *= -1;
}

/** Wartende Wölfe besetzen vom Angreifer aus die übrigen Sektoren. Die Reihenfolge
 * am Kreis bleibt erhalten. Bei gleichem Ort entscheidet die Aufstellungsfolge. */
function zange(g: Kaempfer, s: Gegenueber, gruppe: readonly Kaempfer[], recht: string | null, winkelG: number) {
  const vorn = gruppe.find(a => a.id === recht);
  if (!vorn || vorn === g || vorn.werte.gegnerart !== 'wolf') return;
  const achse = Math.atan2(vorn.z - s.z, vorn.x - s.x);
  const relativ = (a: Kaempfer) => (Math.atan2(a.z - s.z, a.x - s.x) - achse + 2 * Math.PI) % (2 * Math.PI);
  const warten = gruppe.filter(a => a !== vorn && a.werte.gegnerart === 'wolf' && a.phase !== 'gefallen')
    .sort((a, b) => relativ(a) - relativ(b));
  return winkel(achse + 2 * Math.PI * (1 + warten.indexOf(g)) / (1 + warten.length) - winkelG);
}

/** Die Spielerin ist nur über den sichtbaren Körper und den laufenden Schlag bekannt. */
export function jage(art: Art, g: Kaempfer, s: Gegenueber, gruppe: readonly Kaempfer[], recht: string | null,
  darf: boolean, dt: number, ki: Grenzen, umweg?: (vx: number, vz: number) => [number, number]): boolean {
  const p = daten.arten[art], motor = antrieb(art, g.werte);
  const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz);
  const polar = Math.atan2(dz, dx), ziel = Math.atan2(dx, dz);
  const fehler = winkel(ziel - g.blick), flanke = winkel(ziel + Math.PI - s.blick);
  const j: Jagd = g.jagd ??= {
    vx: 0, vz: 0, omega: 0, seite: flanke > 0 ? -1 : 1, lauert: 0, scheu: 0, absetzen: 0, leben: g.werte.lebenMax,
  };
  const erholt = g.phase === 'erholung' && !g.folge.length;
  const rest = g.schlag.erholung - g.zeit;
  const wechsel = (s.phase === 'vorlauf' || s.phase === 'aktiv' || s.phase === 'erholung') && s.schlag.geraet?.wechsel;
  const offen = wechsel || s.phase === 'trinken' || s.phase === 'zucken' || s.phase === 'betaeubt'
    || Math.abs(flanke) >= daten.flankeGrad * Math.PI / 180;
  // Einmal gestellt bleibt der Gegner dran. Auch eine kurze Öffnung
  // beendet den Bogen, selbst wenn der Körper erst noch umlenken muss.
  if (!darf || d > ki.wachAb) j.lauert = 0;
  else if (offen || g.phase === 'vorlauf' || g.phase === 'aktiv') j.lauert = p.lauernS;
  const dran = darf && j.lauert >= p.lauernS;
  const bereit = g.phase === 'bereit' && d <= ki.wachAb;
  const nachsetzen = dran && g.schwung > 0;
  // Ab der Freigabe läuft eine gemeinsame Frist für Sichern, Scheu und
  // Absetzen. Auch beim ausgelassenen Nachbiss zählt die Schlusserholung.
  j.wartet = bereit && nachsetzen ? (j.wartet ?? 0) + dt : 0;
  const erholung = g.werte.kette?.at(-1)?.erholung ?? g.schlag.erholung;
  // 24 Schritte zu 1/120 s ergeben gerundet knapp weniger als 0,20 s.
  const fristAbgelaufen = nachsetzen && j.wartet + Number.EPSILON >= daten.warteAnteil * erholung;
  // Während des eigenen Schlags hält der Gegner stand. In der Erholung
  // kostet das Zurückzucken höchstens deren Rest, im Taumeln keinen Extraschritt.
  if (g.leben < j.leben) {
    const dauer = g.leben <= daten.wundAb * g.werte.lebenMax ? p.scheuS : p.scheuS * daten.leichteWunde;
    j.scheu = g.phase === 'bereit' ? dauer : erholt ? Math.min(dauer, rest) : 0;
  }
  j.leben = g.leben;
  // Die kurzen Einzelbisse erlauben nach dem Rückstoß keinen weiteren
  // freiwilligen Rückzug. Ein Fehlbiss behält seinen eigenen Rückschritt.
  if (nachsetzen && 'absetzenS' in p && !g.werte.kette?.length) j.scheu = 0;
  if (fristAbgelaufen || (dran && offen)) j.scheu = j.absetzen = 0;
  const vor = g.phase === 'vorlauf';
  const tempo = g.werte.tempo ?? ki.tempo;
  const nach = g.werte.schlag.nachdrehen;
  // Die letzte Erholung zum Ausrichten nutzen. Beim Hochlaufen auf v fehlt
  // gegenüber konstantem Tempo der Weg v²/(2a), entsprechend v/(2a) Sekunden.
  // Beim Gieren kommt das Abbremsen auf die zulässige Ansagerate hinzu.
  const wendenS = (ki.drehrate ** 2 + Math.max(0, ki.drehrate - nach) ** 2) / (2 * motor.alpha * ki.drehrate);
  const stellen = erholt && darf && d <= ki.wachAb;
  const anlaufen = stellen && rest <= tempo / (2 * motor.a);
  const zielwinkel = Math.min(ki.zielt, g.werte.schlag.halbwinkel);
  // Der Keiler richtet den Rumpf für den nächsten geraden Stoß eine
  // Reaktionszeit früher aus. Die Drehbeschleunigung bleibt kraftbegrenzt.
  const dreht = bereit || (stellen && rest <= wendenS + (art === 'keiler' ? daten.reaktionS : 0));
  const rate = vor ? Math.min(g.schlag.nachdrehen, motor.alpha * Math.max(0, g.schlag.vorlauf - g.zeit - dt))
    : dreht ? ki.drehrate : 0;
  let drehung = fehler;
  let vx = 0, vz = 0, angriff = false;
  const weg = j.absetzen > 0 && (bereit || erholt);
  const mensch = !!g.werte.mensch;
  // Während einer Betäubung kann der Gegner den Hieb nicht lesen.
  const sichtbar = mensch && !wechsel && s.phase === 'vorlauf' && g.phase !== 'betaeubt' && Math.abs(fehler) < ki.zielt;
  const beobachtet = sichtbar ? Math.min(j.siehtSeit ?? 0, s.zeit) : 0;
  const siehtHieb = beobachtet >= daten.reaktionS;
  j.siehtSeit = sichtbar ? beobachtet + dt : 0;
  // Die schon vorhandene frontale Deckung darf auf einen erkennbaren Hieb
  // wechseln. In einer laufenden Kette, im Taumeln und im eigenen Hieb nie.
  if (mensch && (bereit || erholt) && !g.ohneLinien && siehtHieb && s.schlagLinie) g.deckung = s.schlagLinie;
  if (bereit || anlaufen || weg || (erholt && j.scheu > 0)) {
    const reich = g.werte.schlag.reichweite, rand = d - s.werte.radius;
    const scheu = j.scheu > 0;
    const luecke = mensch && s.phase === 'erholung' && s.zeit <= daten.lueckeS;
    if (bereit && darf && !dran && rand <= reich + p.abstandM + tempo * tempo / (2 * motor.a)) j.lauert += dt;
    const zeitZumSichern = g.schwung ? !fristAbgelaufen : j.lauert < p.lauernS;
    const sichert = mensch && !offen && zeitZumSichern && (siehtHieb || s.phase === 'aktiv');
    const vorstoss = darf && !scheu && !weg && !sichert && (offen || luecke || j.lauert >= p.lauernS);
    // Beim ersten Biss zählt der Abstand vor der Schnauze. Bei einer
    // Öffnung oder beim Nachsetzen zählt die volle vorhandene Reichweite.
    const ansatz = 'bissAbstandM' in p && !g.schwung && !offen
      ? Math.min(reich, g.werte.radius + (g.werte.halbLaenge ?? 0) + p.bissAbstandM) : reich;
    const halt = vorstoss ? ansatz * ki.abstand : reich + (darf ? p.abstandM : ki.warteAbstand);
    // Bremsweg v²/(2a). Ein Rest an Schwung läuft kraftbegrenzt in die Ansage aus.
    const soll = halt - rand;
    const radial = Math.sign(soll) * Math.min(tempo, Math.sqrt(2 * motor.a * Math.abs(soll)), Math.abs(soll) / dt);
    const rueck = daten.rueckwaerts * tempo;
    // Beim Nachsetzen nie freiwillig aus der Reichweite laufen. Nach einem
    // Fehlbiss oder einer Wunde schon vor Ablauf der Frist wieder bremsen.
    const rueckzeit = Math.max(j.absetzen, j.scheu);
    const bremsweg = Math.max(0, reich - rand);
    const ruecklimit = erholt && !weg ? Math.min(rueck, Math.sqrt(2 * motor.a * bremsweg)) : rueck;
    const r = weg || scheu ? Math.min(ruecklimit, motor.a * rueckzeit)
      : Math.min(vorstoss ? 0 : rueck, radial);
    let quer = vorstoss || scheu || weg ? 0 : j.seite * tempo * p.quer;
    if (art === 'wolf' && gruppe.length > 1) {
      const platz = zange(g, s, gruppe, recht, polar);
      if (platz !== undefined) quer = begrenze(platz * d, tempo);
    }
    const nx = Math.cos(polar), nz = Math.sin(polar);
    vx = nx * r - nz * quer; vz = nz * r + nx * quer;
    if (art === 'wolf') for (const a of gruppe) {
      if (a === g || a.phase === 'gefallen' || a.werte.gegnerart !== art) continue;
      const x = g.x - a.x, z = g.z - a.z, l = Math.hypot(x, z);
      const luft = g.werte.radius + a.werte.radius + (g.werte.halbLaenge ?? 0) + (a.werte.halbLaenge ?? 0) + daten.rudelLuftM;
      if (l > 0 && l < luft) {
        const druck = Math.sqrt(2 * motor.a * (luft - l)) / l;
        vx += x * druck; vz += z * druck;
      }
    }
    const faktor = tempo / Math.max(tempo, Math.hypot(vx, vz));
    vx *= faktor; vz *= faktor;
    if (bereit && vorstoss && rand <= ansatz && Math.abs(fehler) < zielwinkel) {
      vx = vz = 0;
      // Vor dem ersten Vorschritt muss die Gehbewegung abbremsbar sein.
      angriff = Math.abs(j.omega) <= g.werte.schlag.nachdrehen
        && Math.hypot(j.vx, j.vz) <= motor.a * g.werte.schlag.vorlauf * (2 / 3);
      if (angriff) j.lauert = p.lauernS;
    }
    if (umweg && (vx || vz)) [vx, vz] = umweg(vx, vz);
    // Auf dem Anlauf zeigt die Schnauze in Laufrichtung. Beim Stellen, Sichern
    // und Zurücksetzen bleibt sie beim Gegenüber.
    if (!mensch && bereit && !vorstoss && r < 0 && rand > halt) {
      drehung = winkel(Math.atan2(-vx, -vz) - g.blick);
    }
  }
  j.absetzen = Math.max(0, j.absetzen - dt);
  j.scheu = Math.max(0, j.scheu - dt);
  // Bereits am Rand des Zielkegels auf die Ansagerate herunter sein:
  // ω² - ω₀² = 2αΔφ. Die tatsächliche Änderung bleibt in lenke kraftbegrenzt.
  const grenze = dreht && darf && j.lauert >= p.lauernS
    ? Math.sqrt(nach ** 2 + 2 * motor.alpha * Math.max(0, Math.abs(drehung) - zielwinkel)) : rate;
  const omega = Math.sign(drehung) * Math.min(rate, grenze, Math.sqrt(2 * motor.alpha * Math.abs(drehung)), Math.abs(drehung) / daten.reaktionS);
  lenke(j, motor, dt, vx, vz, angriff ? begrenze(omega, g.werte.schlag.nachdrehen) : omega);
  g.blick += j.omega * dt;
  return angriff;
}
