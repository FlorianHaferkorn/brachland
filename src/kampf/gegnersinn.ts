/** D1556–D1559 · Freier Gang und Angriffsentscheidung. Keine Eingaben, Uhr oder Zufallsquelle. */
import roh from '../../content/gegnersinn.json';
import spuren from '../../content/fussspuren.json';
import { GegnersinnDaten } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import type { Kaempfer } from './echtzeit.js';
import { KREATUR_DER_ART } from './kampfende.js';

const daten = GegnersinnDaten.parse(roh);
type Art = keyof typeof daten.arten;
type Gegenueber = Pick<Kaempfer, 'x' | 'z' | 'blick' | 'phase' | 'zeit' | 'schlagLinie' | 'werte'>;
type Grenzen = typeof import('./echtzeit.js').GEGNER_KI;

export interface Jagd {
  vx: number; vz: number; omega: number;
  seite: number; lauert: number; scheu: number; absetzen: number;
  leben: number; ausgewichen?: number;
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
  j.absetzen = profil.absetzenS;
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
  const j = g.jagd ??= {
    vx: 0, vz: 0, omega: 0, seite: flanke > 0 ? -1 : 1, lauert: 0, scheu: 0, absetzen: 0, leben: g.werte.lebenMax,
  };
  // Eine leichte Wunde lässt nur kurz zögern. Bei schwerer Verletzung
  // braucht der Gegner die ganze artspezifische Zeit, um wieder anzusetzen.
  if (g.leben < j.leben) j.scheu = g.leben <= daten.wundAb * g.werte.lebenMax ? p.scheuS : p.scheuS * daten.leichteWunde;
  j.leben = g.leben;
  const bereit = g.phase === 'bereit' && d <= ki.wachAb;
  const vor = g.phase === 'vorlauf';
  const rate = vor ? Math.min(g.schlag.nachdrehen, motor.alpha * Math.max(0, g.schlag.vorlauf - g.zeit - dt))
    : bereit ? ki.drehrate : 0;
  let drehung = fehler;
  let vx = 0, vz = 0, angriff = false;
  const erholt = g.phase === 'erholung' && !g.folge.length;
  const weg = j.absetzen > 0 && (bereit || erholt);
  const mensch = !!g.werte.mensch;
  const siehtHieb = s.phase === 'vorlauf' && s.zeit >= daten.reaktionS && Math.abs(fehler) < ki.zielt;
  // Die schon vorhandene frontale Deckung darf auf einen erkennbaren Hieb
  // wechseln. In einer laufenden Kette, im Taumeln und im eigenen Hieb nie.
  if (mensch && (bereit || erholt) && !g.ohneLinien && siehtHieb && s.schlagLinie) g.deckung = s.schlagLinie;
  if (bereit || weg || (erholt && j.scheu > 0)) {
    const tempo = g.werte.tempo ?? ki.tempo;
    const reich = g.werte.schlag.reichweite, rand = d - s.werte.radius;
    const scheu = j.scheu > 0;
    const offen = Math.abs(flanke) >= daten.flankeGrad * Math.PI / 180;
    const luecke = mensch && s.phase === 'erholung' && s.zeit <= daten.lueckeS;
    const sichert = mensch && (siehtHieb || s.phase === 'aktiv');
    if (!darf || scheu || weg) j.lauert = 0;
    else if (rand <= reich + p.abstandM + tempo * tempo / (2 * motor.a)) j.lauert += dt;
    const vorstoss = bereit && darf && !scheu && !weg && !sichert && (offen || luecke || j.lauert >= p.lauernS);
    const halt = vorstoss ? reich * ki.abstand : reich + (darf ? p.abstandM : ki.warteAbstand);
    // Bremsweg v²/(2a). Ein Rest an Schwung läuft kraftbegrenzt in die Ansage aus.
    const soll = halt - rand;
    const radial = Math.sign(soll) * Math.min(tempo, Math.sqrt(2 * motor.a * Math.abs(soll)), Math.abs(soll) / dt);
    const rueck = daten.rueckwaerts * tempo;
    const r = weg || scheu ? rueck : Math.min(rueck, radial);
    let quer = vorstoss ? 0 : j.seite * tempo * p.quer;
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
    if (vorstoss && rand <= reich && Math.abs(fehler) < Math.min(ki.zielt, g.werte.schlag.halbwinkel)) {
      vx = vz = 0;
      // Vor dem ersten Vorschritt muss die Gehbewegung abbremsbar sein.
      angriff = Math.abs(j.omega) <= g.werte.schlag.nachdrehen
        && Math.hypot(j.vx, j.vz) <= motor.a * g.werte.schlag.vorlauf * (2 / 3);
      if (angriff) j.lauert = 0;
    }
    if (umweg && (vx || vz)) [vx, vz] = umweg(vx, vz);
    // Auf dem Anlauf zeigt die Schnauze in Laufrichtung. Beim Stellen, Sichern
    // und Zurücksetzen bleibt sie beim Gegenüber.
    if (!mensch && bereit && !vorstoss && r < 0 && rand > halt) {
      drehung = winkel(Math.atan2(-vx, -vz) - g.blick);
    }
    if (weg) j.absetzen = Math.max(0, j.absetzen - dt);
    j.scheu = Math.max(0, j.scheu - dt);
  }
  const omega = Math.sign(drehung) * Math.min(rate, Math.sqrt(2 * motor.alpha * Math.abs(drehung)), Math.abs(drehung) / daten.reaktionS);
  lenke(j, motor, dt, vx, vz, angriff ? begrenze(omega, g.werte.schlag.nachdrehen) : omega);
  g.blick += j.omega * dt;
  return angriff;
}
