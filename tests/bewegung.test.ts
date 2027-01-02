/**
 * Tests für Fall, Aufprall, Kälte und die Bewegungswerte aus D411/D412.
 *
 * Festgehalten wird, was die Physik-Prüfung (`docs/design/BRACHLAND_Physik-Pruefung_v1.md`) zur Regel
 * gemacht hat und was beim nächsten Drehen an einer Zahl unbemerkt kippen würde:
 *
 * 1. **Fallschaden am Aufprall.** Schadlos bis 4,5 m, tödlich ab 15 m, Rolle halbiert darunter. Ein
 *    Sprung (1,49 m) und eine Gleiterlandung (4 m/s) kosten nie etwas.
 * 2. **Endgeschwindigkeit** 53 m/s, nur nach unten.
 * 3. **Kälteuhr**: voll bis 4 min, leer nach 10 min, Ufer setzt zurück, Anzug hält an.
 * 4. **Tempi**: Rennen 8,5 unter dem 100-m-Weltrekord, Reiten 5 / 13 schneller als Rennen, der
 *    Schalter `?renntempo=` lässt nur die Probewerte zu.
 */
import {
  FALL_MAX, begrenzeFall, bodenkontakt, fallhoeheAus, fallschaden, gerolltBeiLandung, kaelteLeben, kaelteSchritt, koerperFolge,
  neueKaelte, type Kaelte,
} from '../src/spieler/bewegung.js';
import { ABSPRUNG, absprungAusAdresse, sprungweg, BEWEGUNG, GEHEN, KLETTERN_TEMPO, RENNEN, SCHWERKRAFT, SPRUNGHOEHE, bremseUmkreisen, lenkeSprint, renntempoAusAdresse } from '../src/spieler/tempo.js';
import { neueAusdauer, verbrauche, SPRUNG_KOSTEN } from '../src/spieler/ausdauer.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { gleitSchritt, neuerFall, GLEIT_SINKEN, GLEIT_TEMPO } from '../src/spieler/gleiten.js';
import { REITEN_GEHEN, REITEN_RENNEN } from '../src/spiel/reiten.js';
import { Bewegung } from '../src/data/schema.js';

let ok = 0, fehler = 0;
function pruefe(was: string, bedingung: boolean, notiz = '') {
  console.log(`  ${bedingung ? '✓' : '✗'} ${was.padEnd(58)} ${notiz}`);
  bedingung ? ok++ : fehler++;
}

/** Aufprallgeschwindigkeit aus einer Fallhöhe, m/s (ohne Endgeschwindigkeit, für kleine Höhen). */
const aus = (meter: number) => Math.sqrt(2 * SCHWERKRAFT * meter);

console.log('Bewegung — Fall, Kälte, Tempi (D412)\n');

// D1339 · Wie in der Szene ab dem Eingabebild bis zum ersten Bodenschnitt.
const absprung = absprungAusAdresse('?kimodo=1');
pruefe('Nur kimodo=1 wählt 3,2 m/s', absprung === 3.2 && ABSPRUNG === 5.4 &&
  ['', '?kimodo=0', '?kimodo=ja', '?lebendig=1'].every(s => absprungAusAdresse(s) === 5.4));
pruefe('Absprung braucht einen positiven Wert und Begründung',
  [0, -1, 5.4].every(kimodo => !Bewegung.safeParse({...BEWEGUNG,sprung:{...BEWEGUNG.sprung,kimodo}}).success)
  && !Bewegung.safeParse({...BEWEGUNG,sprung:{...BEWEGUNG.sprung,warum:''}}).success);
for (const hz of [30,60,120]) {
  let y=0, v=absprung, hub=0, i=0, fehler=0;
  do {
    const vorher=v;
    v=begrenzeFall(v-SCHWERKRAFT/hz);
    y+=sprungweg(vorher,v,1/hz);
    const t=++i/hz;
    fehler=Math.max(fehler,Math.abs(y-(3.2*t-9.81*t*t/2)));
    hub=Math.max(hub,y);
  } while (y>0 && i<hz);
  pruefe(`Kimodo-Wurfparabel bei ${hz} Hz ab Tastendruck`,fehler<1e-10 && Math.abs(hub-.522)<.002
    && i===Math.ceil(2*3.2/9.81*hz) && fallschaden(-v)===0, `${hub.toFixed(4)} m, Bild ${i}`);
}

pruefe('Der Sprung kostet weiterhin 12 Punkte', verbrauche(neueAusdauer(),SPRUNG_KOSTEN).wert===88);
// Ein Profil bis zum ersten Gleitbild, wie in der Szene vor dem
// Höhenfortschritt. Der Boden muss tiefer liegen als diese Stelle.
for (const kimodo of [false,true]) {
  let y=0, steigen=kimodo?absprung:ABSPRUNG, fall=neuerFall(0);
  for (let i=0;i<120;i++) {
    const g=gleitSchritt(fall,{ y,steigen,amBoden:i===0,gesperrt:false,frei:true,falten:false });
    if (g.gleitet) break;
    fall=g.fall;
    const vorher=steigen;
    steigen=begrenzeFall(steigen-SCHWERKRAFT/60);
    y+=kimodo?sprungweg(vorher,steigen,1/60):steigen/60;
  }
  pruefe('Gleiter bei 60 Hz, Kimodo '+kimodo, Math.abs(y+(kimodo?2.543:1.629))<.001);
  const spitze=fall.scheitel;
  const frei=(hoehe:number)=>baueKollision([],undefined,0,0,[],false,[[0,0,hoehe]]).schiebeRaus(.1,0,spitze)[0]===.1;
  pruefe('Stufe 0,85 m, Mauer 1,41 m, Mauer 1,90 m, Kimodo '+kimodo,
    frei(.85) && frei(1.41)===!kimodo && !frei(1.90));
}

// D623: Der Zeitpunkt des letzten Bilds vor der Landung darf den Aufprall nicht verschlucken.
pruefe('Schritttoleranz gilt nur bei ruhender Höhenachse',
  bodenkontakt(4.12, 4, 0) && !bodenkontakt(4.13, 4, 0)
  && !bodenkontakt(4.02, 4, -1) && !bodenkontakt(4.02, 4, 1));
for (const hz of [30, 50, 60, 75, 90, 120, 144]) {
  let landungen = 0;
  for (let cm = 1900; cm <= 2100; cm++) {
    let y = cm / 100, v = 0;
    while (y > 0 && !bodenkontakt(y, 0, v)) {
      v = begrenzeFall(v - SCHWERKRAFT / hz);
      y += v / hz;
    }
    if (y <= 0 && fallschaden(-v) === 1) landungen++;
  }
  pruefe(`Aufprall aus 19–21 m bei ${hz} Hz`, landungen === 201, `${landungen}/201`);
}

// ---- Die Daten selbst ---------------------------------------------------------
{
  const r = Bewegung.safeParse(BEWEGUNG);
  pruefe('content/bewegung.json passt zum Schema', r.success,
         r.success ? '' : r.error.issues.map(i => i.path.join('.')).join(', '));
  const rolle = BEWEGUNG.ausweichen;
  pruefe('Ausweichrolle ohne Richtungsumkehr und mit Schutz innerhalb der Dauer',
    [{ standard: rolle.gemeinsam.unverwundbarBis }, { kimodo: rolle.standard }, { bremsen: 0 },
      { bremsen: 2*rolle.gemeinsam.strecke/rolle.kimodo**2 + .1 }].every(abweichung =>
      !Bewegung.safeParse({ ...BEWEGUNG, ausweichen: { ...rolle, ...abweichung } }).success));
  pruefe('Tauchen und Tragtier sind als Entwurf markiert',
         BEWEGUNG.tauchen.status === 'entwurf' && BEWEGUNG.tragtier.status === 'entwurf');
  pruefe('Tragtier hat keine Kampfwerte', BEWEGUNG.tragtier.kampfwerte === null);
  const t = BEWEGUNG.tragtier;
  pruefe('Das leichteste Tragtier trägt den Reiter bei 20 %', t.masse.min * t.traglastAnteil >= t.reiterLast,
         `${t.masse.min} kg × ${t.traglastAnteil} = ${(t.masse.min * t.traglastAnteil).toFixed(0)} kg`);
  // Gegenprobe: Der Keiler aus D391 (140 kg) hätte es nicht getan.
  pruefe('… der Keiler aus D391 nicht', 140 * t.traglastAnteil < t.reiterLast, `${140 * t.traglastAnteil} kg`);
}

// ---- Fallschaden --------------------------------------------------------------
{
  pruefe('Gleichwertige Fallhöhe ist v²/2g', Math.abs(fallhoeheAus(aus(10)) - 10) < 1e-9);
  pruefe('Ein Sprung kostet nichts', fallschaden(ABSPRUNG) === 0, `${SPRUNGHOEHE.toFixed(2)} m`);
  pruefe('Gleiterlandung kostet nichts', fallschaden(GLEIT_SINKEN) === 0,
         `${GLEIT_SINKEN} m/s = ${fallhoeheAus(GLEIT_SINKEN).toFixed(2)} m`);
  pruefe('4,5 m sind gerade noch schadlos', fallschaden(aus(4.5) - 1e-9) === 0);
  pruefe('Knapp darüber beginnt der Schaden', fallschaden(aus(4.6)) > 0, `${fallschaden(aus(4.6)).toFixed(3)}`);
  const mitte = fallschaden(aus(9.75));
  pruefe('Auf halbem Weg (9,75 m) die Hälfte', Math.abs(mitte - 0.5) < 1e-9, `${mitte.toFixed(3)}`);
  pruefe('Rolle halbiert', Math.abs(fallschaden(aus(9.75), true) - 0.25) < 1e-9);
  pruefe('Ab 15 m tödlich', fallschaden(aus(15)) === 1);
  pruefe('Ab 15 m hilft auch die Rolle nicht', fallschaden(aus(15), true) === 1);
  pruefe('Schaden wächst mit der Höhe', fallschaden(aus(8)) < fallschaden(aus(12)));
  // Die Folge, die die Prüfung genannt hat: Wer in 13 m Höhe an der Wand erschöpft, fällt fast tödlich.
  pruefe('Erschöpft in 13 m Höhe ist fast tödlich', fallschaden(aus(13)) > 0.8, `${fallschaden(aus(13)).toFixed(2)}`);
  pruefe('Negative Geschwindigkeit ist kein Aufprall', fallschaden(-20) === 0);
}

// ---- D413: Rolle in der Landung ----------------------------------------------
{
  const f = BEWEGUNG.fall.rolleFenster;
  pruefe('Rollfenster 0,3 s', f === 0.3);
  pruefe('Taste 0,1 s vor dem Aufsetzen zählt', gerolltBeiLandung(1000, 1100));
  pruefe('Taste genau am Rand zählt', gerolltBeiLandung(1000, 1000 + f * 1000));
  pruefe('Taste 0,5 s vorher zählt nicht', !gerolltBeiLandung(1000, 1500));
  pruefe('Nie gedrückt zählt nicht', !gerolltBeiLandung(-Infinity, 1000));
  pruefe('Taste nach dem Aufsetzen zählt nicht', !gerolltBeiLandung(1200, 1100));
  // Zusammen: 9,75 m mit Taste kurz vorher kostet ein Viertel statt der Hälfte.
  pruefe('Mit Taste halbiert sich der Schaden',
         Math.abs(fallschaden(aus(9.75), gerolltBeiLandung(1000, 1200)) - 0.25) < 1e-9);
}

// ---- D413: Folge im und ausserhalb des Kampfs -----------------------------------
{
  pruefe('Leben übrig: nur Hinweis, auch im Kampf', koerperFolge(0.4, 'welt') === 'hinweis' && koerperFolge(0.4, null) === 'hinweis');
  pruefe('Tödlich ohne Kampf: Aufwachen in der Zuflucht', koerperFolge(0, null) === 'aufwachen');
  pruefe('Tödlich im Kampf in der Welt: Niederlage, kein Versetzen', koerperFolge(0, 'welt') === 'niederlage');
  pruefe('Tödlich auf dem Übungsplatz: nur Hinweis', koerperFolge(0, 'platz') === 'hinweis');
  pruefe('Ein tödlicher Sturz im Kampf ist tödlich genug', koerperFolge(1 - fallschaden(aus(20)), 'welt') === 'niederlage');
}

// ---- Endgeschwindigkeit -------------------------------------------------------
{
  pruefe('Endgeschwindigkeit 53 m/s', FALL_MAX === 53);
  pruefe('Schneller Fall wird begrenzt', begrenzeFall(-99) === -FALL_MAX);
  pruefe('Langsamer Fall bleibt', begrenzeFall(-20) === -20);
  pruefe('Nach oben wird nichts begrenzt', begrenzeFall(ABSPRUNG) === ABSPRUNG);
  // Bildschleife nachgestellt: 500 m frei, 60 Bilder je Sekunde.
  let y = 500, v = 0;
  const dt = 1 / 60;
  while (y > 0) { v = begrenzeFall(v - SCHWERKRAFT * dt); y += v * dt; }
  pruefe('Aus 500 m mit 53 statt 99 m/s', Math.abs(-v - FALL_MAX) < 1e-9, `${(-v).toFixed(0)} m/s`);
  pruefe('… und tödlich', fallschaden(-v) === 1);
}

// ---- Kälteuhr -----------------------------------------------------------------
{
  const k = BEWEGUNG.kaelte;
  /** `sek` Sekunden in Schritten von 1/60 s. */
  const lauf = (z: Kaelte, sek: number, tief = true, anzug = false) => {
    for (let t = 0; t < sek - 1e-9; t += 1 / 60) z = kaelteSchritt(z, 1 / 60, tief, anzug);
    return z;
  };
  pruefe('Werte: sinkt nach 4 min, leer nach 10 min', k.sinktNach === 240 && k.leerNach === 600);
  pruefe('Frisch im Wasser voll', kaelteLeben(neueKaelte()) === 1);
  pruefe('Nach 3 min noch voll', kaelteLeben(lauf(neueKaelte(), 180)) === 1);
  const sieben = kaelteLeben(lauf(neueKaelte(), 420));
  pruefe('Nach 7 min halb', Math.abs(sieben - 0.5) < 0.01, `${sieben.toFixed(3)}`);
  pruefe('Nach 10 min leer', kaelteLeben(lauf(neueKaelte(), 600.1)) === 0);
  pruefe('Am Ufer zurück auf null', kaelteSchritt(lauf(neueKaelte(), 300), 1 / 60, false, false).sekunden === 0);
  pruefe('Mit Anzug läuft sie nicht', lauf(neueKaelte(), 900, true, true).sekunden === 0);
  pruefe('Anzug hält an, wo sie steht', kaelteSchritt({ sekunden: 100 }, 5, true, true).sekunden === 100);
  const z = { sekunden: 50 };
  kaelteSchritt(z, 1, true, false);
  pruefe('Eingabezustand bleibt unverändert', z.sekunden === 50);
  // Die Folge aus der Prüfung (§4.4): Die Kapelle (380 m, 8,6 min heute) wird knapp, der Kirchturm
  // (447 m, 10,1 min) bleibt ohne Werkzeug ausser Reichweite.
  pruefe('Kapelle (8,6 min) ist knapp, nicht leer', kaelteLeben({ sekunden: 8.6 * 60 }) > 0
         && kaelteLeben({ sekunden: 8.6 * 60 }) < 0.3, `${kaelteLeben({ sekunden: 8.6 * 60 }).toFixed(2)}`);
  pruefe('Kirchturm (10,1 min) ohne Anzug nicht', kaelteLeben({ sekunden: 10.1 * 60 }) === 0);
  pruefe('Anzug ist das Tauchzeug', k.anzug === 'tauchzeug');
}

// ---- Tempi --------------------------------------------------------------------
{
  pruefe('Laufschritt 4,2 m/s bleibt', GEHEN === 4.2);
  pruefe('Rennen 8,5 m/s (ohne Adresse)', RENNEN === 8.5, `${RENNEN}`);
  pruefe('Rennen unter dem 100-m-Weltrekord (10,44 m/s)', RENNEN < 10.44);
  pruefe('Reiten 5 / 13 m/s', REITEN_GEHEN === 5 && REITEN_RENNEN === 13);
  pruefe('Reiten im Galopp schneller als Rennen', REITEN_RENNEN > RENNEN, `×${(REITEN_RENNEN / RENNEN).toFixed(2)}`);
  pruefe('Gleiten schneller als Rennen', GLEIT_TEMPO > RENNEN);
  pruefe('Klettern 1,0 m/s', KLETTERN_TEMPO === 1.0);
  // Sprung aus dem Rennen: Flugzeit 2·v/g, Weite = Renntempo × Flugzeit. War 12,1 m bei 11 m/s.
  const weite = RENNEN * (2 * ABSPRUNG / SCHWERKRAFT);
  pruefe('Sprung aus dem Rennen rund 9,4 statt 12,1 m', Math.abs(weite - 9.36) < 0.05, `${weite.toFixed(2)} m`);
  pruefe('Tauchtempo im Entwurf 2,25 statt 6 m/s', BEWEGUNG.tauchen.tempo === 2.25);
}

// ---- Schalter für den Vergleich am M1 -----------------------------------------
{
  pruefe('Kimodo senkt das Rennen', renntempoAusAdresse('?kimodo=1') === 6.5);
  pruefe('Ungültige Probe behält Kimodo', renntempoAusAdresse('?kimodo=1&renntempo=11') === 6.5);
  for (const v of BEWEGUNG.laufen.rennenProbe)
    pruefe('Kimodo behält 6,5 trotz Probe ' + v, renntempoAusAdresse('?kimodo=1&renntempo=' + v) === 6.5);
  pruefe('?renntempo=7 gibt 7,0', renntempoAusAdresse('?renntempo=7') === 7);
  pruefe('?renntempo=7,0 gibt 7,0', renntempoAusAdresse('?renntempo=7,0') === 7);
  pruefe('?renntempo=8.5 gibt 8,5', renntempoAusAdresse('?renntempo=8.5') === 8.5);
  pruefe('Ohne Schalter der Standard', renntempoAusAdresse('?echt=1') === 8.5);
  pruefe('Ein anderer Wert erfindet kein drittes Tempo', renntempoAusAdresse('?renntempo=11') === 8.5);
  pruefe('Unsinn gibt den Standard', renntempoAusAdresse('?renntempo=schnell') === 8.5);
}

// Ein rechtwinkliger Zielwechsel erhält zuerst Vortrieb und bremst bis auf exakt null.
for (const hz of [30, 60, 120]) {
  const v = { x: RENNEN, z: 0 };
  lenkeSprint(v, 0, RENNEN, 1 / hz, false);
  pruefe(`Sprintbogen bei ${hz} Hz behält Vortrieb`, v.x > 0 && v.z > 0);
  pruefe(`Beide Achsen teilen das Antrittslimit bei ${hz} Hz`,
    Math.abs(Math.hypot(v.x - RENNEN, v.z) * hz - BEWEGUNG.laufen.sprintAntritt) < 1e-8);
  for (let i = 0; i < hz; i++) lenkeSprint(v, 0, RENNEN, 1 / hz, false);
  pruefe(`Sprint erreicht Zieltempo bei ${hz} Hz`, v.x === 0 && v.z === RENNEN);
  for (let i = 0; i < hz; i++) lenkeSprint(v, 0, 0, 1 / hz, true);
  pruefe(`Halt ohne Rücklauf bei ${hz} Hz`, v.x === 0 && v.z === 0);
}

// D1331: Laufschritt läuft an und aus (Vorgabe, `?aufnahmen=0` schaltet ab), ohne über das Ziel hinaus.
for (const hz of [30, 60, 120]) {
  const l = BEWEGUNG.laufen, v = { x: 0, z: 0 }; let an = 0, aus2 = 0, weg = 0;
  while (v.z < GEHEN && an < hz) { lenkeSprint(v, 0, GEHEN, 1 / hz, false, l.laufAntritt); an++; }
  const spitze = v.z;
  while (v.z > 0 && aus2 < hz) { lenkeSprint(v, 0, 0, 1 / hz, true, l.laufBremsen); weg += v.z / hz; aus2++; }
  pruefe(`Laufschritt läuft an und aus bei ${hz} Hz`, spitze === GEHEN && v.z === 0 && an / hz < .5 && aus2 / hz < .42 && weg < .85,
    `${(an / hz).toFixed(2)} s, ${(aus2 / hz).toFixed(2)} s, ${weg.toFixed(2)} m`);
}

// D942: Umkreisen eines aufgeschalteten Ziels.
{
  const u = BEWEGUNG.umkreisen, dt = 1 / 60, G = Math.PI / 180;
  for (const d of [0.5, 1, 1.5, 2, 2.6, 4]) {
    let x = 0, z = d; const w0 = Math.atan2(x, z); let weg = 0;
    for (let i = 0; i < 30; i++) {
      // Reiner Seitschritt quer zum Ziel im Ursprung, Abstand gehalten.
      const h = Math.hypot(x, z), [dx, dz] = bremseUmkreisen(-z / h * GEHEN * dt, x / h * GEHEN * dt, -x, -z, dt);
      weg += Math.hypot(dx, dz); x += dx; z += dz; const n = Math.hypot(x, z); x *= d / n; z *= d / n;
    }
    const soll = Math.min(GEHEN, Math.max(u.mindest, u.gradJeSekunde * G * d));
    pruefe(`Umkreisen bei ${d} m`, Math.abs(weg / 0.5 - soll) < 0.02 && Math.abs(Math.atan2(x, z) - w0) > 0.1, `${(weg / 0.5).toFixed(2)} m/s`);
  }
  for (const v of [1, -1]) {
    const [dx, dz] = bremseUmkreisen(0, v * GEHEN * dt, 0, 1.2, dt);
    pruefe(v > 0 ? 'auf das Ziel zu ungebremst' : 'zurückweichen ungebremst', dx === 0 && dz === v * GEHEN * dt);
  }
  const [sx, sz] = bremseUmkreisen(0.05, 0.05, 0, 1, dt);
  pruefe('schräg: nur der Seitanteil wird kürzer', Math.abs(sz - 0.05) < 1e-12 && sx > 0 && sx < 0.05);
  pruefe('auf dem Ziel stehend kein Fehler', bremseUmkreisen(0.05, 0, 0, 0, dt)[0] === 0.05);
}

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler > 0) process.exit(1);
