/**
 * D1575 · node tools/mess/foersterstoff.mjs <vorher-stand.png> <nachher-stand.png>
 * Beide Proben aus heldbild mit LICHT=foto, mass-m-foerster, stand (Idle 0,5 s).
 * Die Faktoren schätzen die Korrektur des linearen Grundtons. Licht, Glanz
 * und Tonwertkurve erfordern eine Gegenprobe am neu gebauten Modell.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ZIEL = 'docs/bilder/zielbild/g150-foerster-ganz-01.jpg';
export const VORHER = process.env.FOERSTERVORHER ?? '.cache/bilder/kleid-foerster/r0/mass-m-foerster-stand.png';
// r0 enthält bereits die Korrektur der ersten Stufe-5-Aufnahme.
// Quelle: .cache/bilder/kleid-foerster/r0/bau.log, Farbkorrektur linear RGB.
export const FILZ_R0 = [.8690569096835478, 1.006973570594667, 1.0684254573317842];
// Setzungen aus Zielbild und D1575-Stand. Je Vorderteil Brust, Rippen
// und unterhalb der Tasche, ohne Kanten, Auflagen und Knöpfe. Einträge
// als [links, oben, rechts exklusiv, unten exklusiv] in Bildpunkten.
const FENSTER = [
  [[467,282,509,333], [462,338,504,435], [455,484,495,521],
   [624,305,669,355], [631,362,673,435], [642,484,677,521]],
  [[494,540,563,639], [465,651,542,831], [455,927,529,996],
   [761,584,830,677], [778,692,850,831], [790,927,850,996]],
];

// sRGB nach IEC 61966-2-1. Jeden Bildpunkt vor der Mittelung linearisieren.
const linearisiere = x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
const TABELLE = Array.from({ length: 256 }, (_, i) => linearisiere(i / 255));

export async function westenmittel(pfad, vorlage = false) {
  const { data, info } = await sharp(pfad).toColourspace('srgb').removeAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels],
    vorlage ? [1152,1152,3] : [1280,2200,3], 'Falsches Bildformat für die Westenfenster');
  const srgb = [0,0,0], linear = [0,0,0];
  let anzahl = 0;
  for (const [x0,y0,x1,y1] of FENSTER[vorlage ? 0 : 1]) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = 3 * (y * info.width + x);
      for (let k = 0; k < 3; k++) {
        srgb[k] += data[i+k];
        linear[k] += TABELLE[data[i+k]];
      }
      anzahl++;
    }
  }
  for (let k = 0; k < 3; k++) { srgb[k] /= anzahl; linear[k] /= anzahl; }
  const helligkeit = .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]; // relatives Y
  return { srgb, linear, helligkeit };
}

export function faktoren(vorherRGB, zielRGB, basis = [1,1,1]) {
  // Setzung für einen einzelnen Korrekturschritt bei dunklem Filz.
  return vorherRGB.map((v, k) => {
    assert(v > 0 && v <= 1 && zielRGB[k] >= 0 && zielRGB[k] <= 1, 'Unbrauchbare Farbprobe');
    return Math.max(.35, Math.min(1.8, basis[k] * (zielRGB[k] / v)));
  });
}

export async function westenabgleich(vorherPfad, basis) {
  return faktoren((await westenmittel(vorherPfad)).linear, (await westenmittel(ZIEL, true)).linear, basis);
}

// Schnittvergleich in Millimetern an denselben Ecken des XPBD-Netzes.
// Die robuste Spannweite P95−P05 unterdrückt einzelne Spitzen. Sie
// beschreibt die Abweichung vom Schnitt inklusive Feinrelief vor der
// Vereinfachung. Aus einem beleuchteten Einzelbild folgt keine Tiefe.
export function spannweiteMm(werte) {
  assert(werte.length && werte.every(Number.isFinite), 'Höhen fehlen');
  const h = [...werte].sort((a,b) => a-b);
  const quantil = t => h[Math.round(t*(h.length-1))];
  return 1000*(quantil(.95)-quantil(.05));
}

export function faltenvergleich() {
  const zonen = new Map(['Oberarm','Unterarm','Knopfleiste','Schritt','Kniekehle','Schaft']
    .map(name => [name, { vorher: [], nachher: [], netzVorher: [], netzNachher: [] }]));
  function probe(name, [x,y,z], { t: { mass: m }, s, aermelende }, alt, hub, form, zusatz) {
    const a = Math.abs(x);
    let ort;
    if (name === 'hemd') {
      if (a > m.schulter+.055 && a < m.elle-.04) ort = 'Oberarm';
      if (a > m.elle+.015 && a < aermelende-.064) ort = 'Unterarm';
      if (Math.abs(x+.006) < .045 && z < -.045 && y > 1.05 && y < 1.44) ort = 'Knopfleiste';
    } else if (name === 'hose') {
      if (y > .69 && y < .85 && z < -.03 && a < .14) ort = 'Schritt';
      if (Math.abs(y-s.orte.get('calf_l')[1]) < .072 && z > .068) ort = 'Kniekehle';
      if (y > .2 && y < .335) ort = 'Schaft';
    }
    if (!ort) return;
    const werte = zonen.get(ort);
    werte.vorher.push(alt);
    werte.nachher.push(alt+hub);
    werte.netzVorher.push(form);
    werte.netzNachher.push(form+zusatz);
  }
  const bericht = () => Object.fromEntries([...zonen].map(([ort,{ vorher,nachher,netzVorher,netzNachher }]) => [ort, {
    ecken: vorher.length, vorher: spannweiteMm(vorher), nachher: spannweiteMm(nachher),
    netzVorher: spannweiteMm(netzVorher), netzNachher: spannweiteMm(netzNachher),
  }]));
  return { probe, bericht };
}

export async function farbvergleich(vorher, nachher) {
  assert(vorher && nachher, 'Beide Standbilder angeben (vorher, nachher)');
  const ziel = await westenmittel(ZIEL, true);
  const vergleich = async pfad => {
    const probe = await westenmittel(pfad);
    const fehler = probe.linear.map((v, k) => v - ziel.linear[k]);
    return { ...probe, fehler, differenzY: probe.helligkeit - ziel.helligkeit,
      korrektur: faktoren(probe.linear, ziel.linear) };
  };
  return { ziel, vorher: await vergleich(vorher), nachher: await vergleich(nachher) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await farbvergleich(...process.argv.slice(2)), null, 2));
}
