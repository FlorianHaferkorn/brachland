/** D1711 · node tools/lebendig.mjs. Nur die Zahlen der lokalen BVH lesen.
 * Raster und inklusive Schnitte in content/lebendig.json. Keine Finger aus BVH. */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Quaternion, Vector3 } from 'three';
import { bewohnerQuelle, bein, namen, seiten, um, minus, differenz, richtung } from './aufnahmeclips.mjs';

const { schnitte, werkbankGrad, warten } = JSON.parse(readFileSync('content/lebendig.json', 'utf8'));
const je = (liste, f) => Object.fromEntries(liste.map(k => [k, f(k)]));
const vor = um(Math.PI);
const arm = /^(upperarm|lowerarm|hand)_/;
const hz = 30;
const quellen = new Map();
const ueberlappung = 9; // 0,3 s Setzung für Nähte innerhalb derselben Aufnahme.

/** Die 100STYLE-Ruhe steckt in den Offsets, bei CMU in Bild 0. Die
 * Armsegmente liegen bei beiden lokal auf ±X (auch die Hand-Endpunkte).
 * CMU neigt die Arme in Bild 0 bereits ab. Diese Drehung steckt in den
 * Gelenkorten und darf nicht ein zweites Mal herausgedreht werden. */
export function vorlage(name) {
  if (!Object.hasOwn(schnitte, name) || !/^[a-zA-Z0-9_]+$/.test(name)) throw Error(name);
  const cmu = !name.includes('_ID'), id = name.replace(/^(40_1[01]|.*_ID)[a-i]$/, '$1');
  if (!quellen.has(id)) quellen.set(id, bewohnerQuelle('.cache/vorlage/' + (cmu ? 'cmu/' : '100style/') + id + '.bvh', cmu));
  const { bilder, hz: takt } = quellen.get(id);
  const t = bilder[0];
  if (takt !== (cmu ? 120 : 60) || cmu && (t.links.x < .3 || seiten.some(s =>
    Math.abs(richtung(t.orte, 'upperarm', s).normalize().x) < .85))) throw Error('T-Ruhe oder Takt ' + id);
  const bindung = je(namen, k => cmu && !arm.test(k) ? t.q[k].clone().invert().multiply(vor) : vor);
  const teile = schnitte[name].map(([von, bis]) => {
    if (von < 1 || bis >= bilder.length || bis - von < ueberlappung) throw Error('Schnitt ' + name);
    return bilder.slice(von, bis + 1);
  });
  const roh = teile.flat();
  const mittel = f => roh.reduce((v, r) => v.add(f(r)), new Vector3()).divideScalar(roh.length).setY(0);
  const links = mittel(r => r.links);
  // Ein fester Kurs je Take. Kein Ausmitteln von Drehungen je Bild.
  // An der Werkbank zeigt der mittlere Griff nach vorn. So liegt die
  // Arbeitshand über der Platte und die tiefe andere Hand vor der Kante.
  const griff = mittel(r => minus(r.orte.hand_r, r.p));
  const kurs = /^62_/.test(name) ? um(Math.PI - Math.atan2(griff.x, griff.z) + werkbankGrad[name] * Math.PI / 180)
    : um(Math.atan2(links.z, links.x) + Math.PI);
  const mitte = mittel(r => r.p);
  function bild(r) {
    const orte = je(namen, k => minus(r.orte[k], mitte).applyQuaternion(kurs));
    const delta = je(namen, k => kurs.clone().multiply(r.q[k]).multiply(bindung[k]).normalize());
    for (const s of seiten) {
      const seit = new Vector3(s === 'l' ? -1 : 1, 0, 0);
      orte['middle_01_' + s] = minus(r.orte['middle_01_' + s], mitte).applyQuaternion(kurs);
      // Achsenprobe gegen unabhängige Vorwärtskinematik, zuerst ArmsBySide.
      for (const k of ['upperarm', 'lowerarm', 'hand']) {
        const n = k + '_' + s;
        if (seit.clone().applyQuaternion(delta[n]).angleTo(k === 'hand' ? minus(orte['middle_01_' + s], orte[n]) : richtung(orte, k, s)) > .001)
          throw Error(name + ' falsche Achse ' + n);
      }
      for (const k of ['thigh', 'calf']) {
        const n = k + '_' + s;
        delta[n].premultiply(differenz(new Vector3(0, -1, 0).applyQuaternion(delta[n]), richtung(orte, k, s)));
      }
    }
    return { orte, delta };
  }
  const aus = teile.shift().map(bild);
  for (const teil of teile) {
    const neu = teil.map(bild);
    for (let i = 0; i < ueberlappung; i++) {
      const a = aus[aus.length - ueberlappung + i], b = neu[i];
      const u = (i + 1) / (ueberlappung + 1), w = u * u * (3 - 2 * u);
      for (const k in a.orte) a.orte[k].lerp(b.orte[k], w);
      for (const k of namen) a.delta[k].slerp(b.delta[k], w);
    }
    aus.push(...neu.slice(ueberlappung));
  }
  return aus;
}

// Alle Längen prüfen. Das P95 eines längeren Schnitts kann unter
// das seines ersten Zweitsekundenfensters fallen. Ein Rand ist umso
// ruhiger, je kleiner die Summe der beiden Handgeschwindigkeiten in
// m/s und der Kopf- und Beckendrehung in rad/s ist (Gewichte je 1).
function pruefeStandfenster() {
  for (const id of ['40_10', '40_11']) {
    const { bilder } = quellen.get(id) ?? bewohnerQuelle('.cache/vorlage/cmu/' + id + '.bvh', true);
    const schritte = bilder.slice(1).map((b, i) => {
      const a = bilder[i];
      const dreh = k => a.q[k].angleTo(b.q[k]) * hz;
      const kopf = dreh('Head'), rumpf = dreh('pelvis');
      const hand = k => a.orte[k].distanceTo(b.orte[k]) * hz;
      return { weg: a.p.distanceTo(b.p), kopf, rumpf, rand: kopf + rumpf + hand('hand_l') + hand('hand_r') };
    });
    // Rumpf aufrecht: Achse Becken–Kopf im ganzen Fenster höchstens 12 Grad aus dem Lot (Setzung nach Flo).
    const lot = bilder.map(b => { const v = b.orte.Head.clone().sub(b.orte.pelvis); return Math.atan2(Math.hypot(v.x, v.z), v.y) * 180 / Math.PI; });
    const fenster = [];
    for (let von = 1; von + 2 * hz < bilder.length; von++) {
      let weg = 0, kopf = 0, rumpf = 0;
      for (let bis = von + 1; bis < bilder.length && bis <= von + 5 * hz; bis++) {
        const d = schritte[bis - 1];
        weg += d.weg;
        if (lot[von] > 12 || lot[bis] > 12) break;
        if (weg >= .25 || ['foot_l', 'foot_r'].some(k =>
          bilder[von].orte[k].distanceTo(bilder[bis].orte[k]) >= .045)) break;
        if (d.kopf >= Math.PI / 3) kopf++;
        if (d.rumpf >= 40 * Math.PI / 180) rumpf++;
        const n = bis - von;
        if (n < 2 * hz || Math.max(kopf, rumpf) > n - Math.ceil(n * .95)) continue;
        fenster.push({ von, bis, rand: schritte[von].rand + d.rand });
      }
    }
    const auswahl = [];
    for (const f of fenster.sort((a, b) => a.rand - b.rand)) {
      if (!auswahl.some(([a, b]) => f.von <= b && f.bis >= a)) auswahl.push([f.von, f.bis]);
    }
    const erwartet = warten.filter(k => k.startsWith(id)).flatMap(k => schnitte[k]);
    if (JSON.stringify(auswahl.sort(([a], [b]) => a - b)) !== JSON.stringify(erwartet))
      throw Error('Standfenster ' + id + ' prüfen: ' + JSON.stringify(auswahl));
  }
}

// Lokale Minima der Bewegung, insbesondere der Arbeitshand. Die nächste
// Pause ist selbst bei Tempo 0,75 höchstens 33/30/0,75 s entfernt.
function halte(b) {
  const weg = i => ['hand_l', 'hand_r', 'Head', 'pelvis', 'foot_l', 'foot_r']
    .reduce((summe, k) => summe + b[i + 1].orte[k].distanceToSquared(b[i - 1].orte[k]), 0);
  const aus = [];
  let i = 0;
  while (b.length - 1 - i > 33) {
    let best = i + 12;
    for (let j = best + 1; j <= i + 33; j++) if (weg(j) < weg(best)) best = j;
    i = best;
    aus.push(i / hz);
  }
  return [...aus, (b.length - 1) / hz];
}

function speichern() {
  const teile = [], clips = {}, raender = {};
  let start = 0;
  for (const name of Object.keys(schnitte)) {
    const b = vorlage(name);
    if (b.length < 61 || b.length > 601) throw Error('Länge ' + name);
    raender[name] = [b[0].delta, b.at(-1).delta];
    clips[name] = { start, anzahl: b.length, dauer: (b.length - 1) / hz, halte: halte(b) };
    // 0,1 mm und normierte Quaternionen als Int16. Quellfüße separat für
    // das Erkennen der Auftritte, unabhängig von Zielbein und Schuh.
    const daten = new Int16Array(b.length * (9 + 4 * namen.length));
    let i = 0;
    for (const { orte, delta } of b) {
      for (const k of ['pelvis', 'foot_l', 'foot_r']) for (const x of orte[k].toArray()) {
        if (!Number.isFinite(x) || Math.abs(x) > 3.2767) throw Error('Ort ' + name);
        daten[i++] = Math.round(x * 10000);
      }
      for (const k of namen) for (const x of delta[k].toArray()) {
        if (!Number.isFinite(x)) throw Error('Drehung ' + name);
        daten[i++] = Math.round(x * 32767);
      }
    }
    start += daten.length;
    teile.push(Buffer.from(daten.buffer));
  }
  pruefeStandfenster();
  const gelenke = namen.filter(k => arm.test(k) || /^pelvis|^spine|^thigh/.test(k));
  for (const [name, [, ende]] of Object.entries(raender)) {
    clips[name].anschluss = je(Object.keys(clips), n => Math.round(180 / Math.PI *
      Math.sqrt(gelenke.reduce((s, k) => s + ende[k].angleTo(raender[n][0][k]) ** 2, 0) / gelenke.length)));
  }
  const kopf = Buffer.from(JSON.stringify({ hz, bein, namen, clips }));
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32LE(kopf.length);
  const paket = Buffer.concat([laenge, kopf, Buffer.alloc(kopf.length % 2), ...teile]);
  if (paket.length > 1500000) throw Error('Clipbudget überschritten');
  writeFileSync('public/figuren/held/lebendig.bin', paket);
  console.log(Object.keys(clips).length, 'Abschnitte,', paket.length, 'Byte');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) speichern();
