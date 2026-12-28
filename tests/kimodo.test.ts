/** D1338/1339 · Ausgelieferte GLB mit demselben Mixer und derselben IK wie im Spiel. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
// Derselbe Lader wie im Spiel (drei): Er lässt die extras der Clips fallen.
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { sohlenpunkte } from '../src/figur/fortbewegung.js';
import { Kimodoschritt } from '../src/figur/kimodo.js';
import { Koerperfein, PosenTraegheit } from '../src/figur/laufzeit.js';
import { uebergangsDauer } from '../src/figur/kette.js';
import { FIGUR } from '../src/figur/werte.js';
import { Figurlaufzeit } from '../src/data/schema.js';
import { neuerKaempfer, setzeRolleAn, simuliere, SPIELERIN, KIMODO_SPIELERIN } from '../src/kampf/echtzeit.js';
import { aufnahmewahl, AUFNAHMEN, KIMODO, LEBENDIG, mitWegtabelle, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { BEWEGUNG, GEHEN, RENNEN } from '../src/spieler/tempo.js';

Figurlaufzeit.parse(FIGUR);
assert.ok(AUFNAHMEN && !KIMODO && !LEBENDIG && STANDCLIP === 'Auf_Stand');
for (const suche of ['', '?lebendig=1', '?aufnahmen=0&lebendig=1', '?kampfschritte=1']) {
  const alt = aufnahmewahl(suche);
  assert.deepEqual(aufnahmewahl((suche || '?') + '&kimodo=0'), alt);
  assert.equal(alt.KIMODO, false);
  assert.equal(alt.AUFNAHMEN, !suche.includes('aufnahmen=0'));
  assert.equal(alt.LEBENDIG, suche === '?lebendig=1');
  assert.equal(alt.KAMPFSCHRITTE, suche === '?kampfschritte=1');
}
const an = aufnahmewahl('?lebendig=1&kimodo=1');
assert.ok(an.KIMODO && an.AUFNAHMEN && !an.LEBENDIG);
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function lade(name: string) {
  const b = readFileSync('public/figuren/held/held-clips' + (name ? '-' + name : '') + '.glb');
  return lader.parseAsync(Uint8Array.from(b).buffer, '');
}
const datei = await lade('kimodo'), scene = datei.scene, animations = mitWegtabelle(datei as unknown as Parameters<typeof mitWegtabelle>[0]);
const stand = (await lade('aufnahmen')).animations.find(a => a.name === STANDCLIP)!;
const alle = new Map(animations.map(a => [a.name, a]));
assert.equal(alle.size, 6);
const lauf = alle.get('Kim_Lauf')!;
const weg = (lauf.userData.bahn as number[][]).map(m => m[0]);
const takt = 120 * GEHEN / weg.at(-1)!;
assert.ok(takt > 170 && takt < 200);
for (const clip of animations) {
  const bahn = clip.userData.bahn as number[][];
  assert.ok(bahn.every(([w,p], i) => !i || w > bahn[i-1][0] && p > bahn[i-1][1]));
  for (const spur of clip.tracks) assert.ok(spur.values.every(Number.isFinite));
}
for (const spur of lauf.tracks) {
  const n = spur.getValueSize(), ende = spur.values.length - n;
  for (let j = 0; j < n; j++) {
    const v = spur.values;
    assert.ok(Math.abs(v[j] - v[ende+j]) < .0001, spur.name);
    const links = (v[ende+j] - v[ende+j-n]) / (weg.at(-1)! - weg.at(-2)!);
    const rechts = (v[n+j] - v[j]) / weg[1];
    // Bei Quaternionen nur die Tangente prüfen (die Sehne hat auch einen radialen Anteil).
    if (n === 3) assert.ok(Math.abs(links - rechts) < .001, spur.name);
  }
  if (n === 4) {
    const q = (i: number) => new T.Quaternion().fromArray(spur.values, i).normalize();
    const links = q(ende-n).invert().multiply(q(ende)), rechts = q(0).invert().multiply(q(n));
    const f = (weg.at(-1)! - weg.at(-2)!) / weg[1];
    assert.ok(links.angleTo(new T.Quaternion().slerp(rechts, f)) < .001, spur.name);
  }
}
// Die tatsächlich geladene rechte Wende spiegelt auch die Biegung der
// Wirbelsäule. Die Prüfung der Ruhelage erfolgt bereits beim Bauen.
for (const l of alle.get('Kim_Links')!.tracks) {
  const name = l.name.replace(/_[lr]\./, s => s === '_l.' ? '_r.' : '_l.');
  const r = alle.get('Kim_Rechts')!.tracks.find(t => t.name === name)!;
  const n = l.getValueSize(), vorzeichen = n === 3 ? [-1,1,1] : [1,-1,-1,1];
  assert.ok(l.values.every((v,i) => Math.abs(v * vorzeichen[i%n] - r.values[i]) < .0001), name);
}
const gruppe = new T.Group(), neigung = new T.Group();
gruppe.add(neigung); neigung.add(scene);
const mixer = new T.AnimationMixer(scene);
const bank = (n: string) => mixer.clipAction(alle.get(n)!);
const ort = (k: string) => scene.getObjectByName(k)!.getWorldPosition(new T.Vector3());
const schwer = () => {
  const v = new T.Vector3();
  for (const [a,b,f] of FIGUR.kimodo.segmente) for (const s of a.endsWith('_') ? ['l','r'] : [''])
    v.addScaledVector(ort(a+s).lerp(ort(b+s), .5), f);
  return v;
};
function punkte() {
  const p = (k: string) => Object.assign(ort(k), { t: 0 });
  return ['l','r'].flatMap(s => {
    const {ferse, ballen} = sohlenpunkte(p('foot_'+s), p('ball_'+s), FIGUR.gang.sohle);
    return [ferse, ballen].map(v => new T.Vector3(v.x,v.y,v.z));
  });
}
function standfest() {
  const v = schwer(), p = punkte();
  // Stützviereck aus beiden Fersen und Ballen, auch bei schrägem Stand.
  const rand = [p[0],p[1],p[3],p[2],p[0]];
  const seite = rand.slice(1).map((b,i) => b.clone().sub(rand[i]).cross(v.clone().sub(rand[i])).y);
  assert.ok(seite.every(x => x >= 0) || seite.every(x => x <= 0), 'Schwerpunkt außerhalb der Standfläche');
}
for (const c of [stand,alle.get('Kim_Anlauf')!,alle.get('Kim_Auslauf')!,alle.get('Kim_AuslaufR')!]) {
  const a = mixer.clipAction(c).play();
  a.time = c.name.includes('Auslauf') ? c.duration - 1e-6 : 0;
  mixer.update(0); standfest(); a.stop();
}
const knochen: T.Object3D[] = [];
scene.traverse(o => { if (o.name) knochen.push(o); });
function folge(hz: number, bis: number, wende: number) {
  const dt = 1/hz, k = new Kimodoschritt(), v = { x: 0, z: 0 };
  const fein = new Koerperfein(scene, RIG_MENSCH), tr = new PosenTraegheit(knochen);
  gruppe.position.set(0,0,0); gruppe.rotation.y = 0; neigung.rotation.set(0,0,0);
  let a = mixer.clipAction(stand).play(), vorher = punkte(), boden = 0;
  const kraefte: number[][] = [[],[],[]];
  const rutsch: number[][] = [[],[],[],[]], gesehen = new Set<string>();
  for (let i = -hz; i < (bis + 2)*hz; i++) {
    const t = i / hz, ziel = t < 0 || t >= bis ? 0 : GEHEN, winkel = t >= 2 ? wende : 0;
    k.lenke(v,-ziel*Math.sin(winkel),-ziel*Math.cos(winkel),dt,false,false);
    gruppe.position.x += v.x*dt; gruppe.position.z += v.z*dt;
    const tempo = Math.hypot(v.x,v.z), blick = tempo ? Math.atan2(-v.x,-v.z) : gruppe.rotation.y;
    const altPhase = k.phase;
    const probe = k.pose(bank,true,tempo,blick,!ziel);
    if (i === Math.round(bis * hz)) {
      const differenz = k.phase - altPhase;
      assert.ok(Math.abs(differenz - Math.round(differenz)) < .1, 'Bremsfuß passt zur Laufphase');
    }
    if (i === 0) assert.ok(k.clip === 'Kim_Anlauf' && k.zeit > 0);
    if (probe) gesehen.add(probe.getClip().name);
    const neu = probe ?? mixer.clipAction(stand);
    if (process.env.BERICHT && a !== neu) console.log('Wechsel',i,k.clip,k.zeit,k.phase);
    if (a !== neu) { tr.wechsel(FIGUR.uebergang.gang); a.stop(); a = neu.reset().play(); }
    if (probe) { a.timeScale = 0; a.time = Math.min(k.zeit, a.getClip().duration - 1e-7); }
    mixer.update(dt); tr.nachMixer(dt);
    const e = {kimodo: probe ? k : undefined, gier: probe ? k.blick : blick, tempo, rennen: RENNEN,
      sanfteBahn: !!probe, straff: 0, fokus: null, steht: !probe, hoeheAn: () => 0, fuesse: true,
      halten: true, hang: true, staerke: 1, weite: 1 };
    const lage = fein.schritt(dt,e);
    gruppe.rotation.y = lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e); tr.ende();
    const jetzt = punkte(), kontakt = probe ? k.kontakt : 0;
    if (!wende && kontakt && t > .2 && (t < 1.15 || t > 1.5 && t < bis || t > bis + .2)) {
      // Schwerpunkt im Verhältnis zur aktuellen Auflage. Stützmittel statt
      // Einzelbild, da der Körper über den feststehenden Fuß hinwegläuft.
      const an = jetzt.filter((_, j) => kontakt & (1<<j));
      const m = an.reduce((a,b) => a.add(b), new T.Vector3()).divideScalar(an.length);
      const hebel = schwer().sub(m);
      kraefte[t < 1.15 ? 0 : t < bis ? 1 : 2].push(-hebel.z/hebel.y);
    }
    if (kontakt) jetzt.forEach((v,j) => {
      if (kontakt & (1 << j)) assert.ok(Math.abs(v.y) < .005, 'Höhe der Auflage in m ' + v.y);
    });
    for (let j = 0; j < 4; j++) if (boden & kontakt & (1<<j)) {
      const d = jetzt[j].clone().sub(vorher[j]);
      rutsch[j].push(Math.hypot(d.x,d.z)*hz*100);
    }
    vorher = jetzt; boden = kontakt;
  }
  assert.ok(gesehen.has('Kim_Lauf') && (gesehen.has('Kim_Auslauf') || gesehen.has('Kim_AuslaufR')));
  if (wende) assert.ok(gesehen.has(wende > 0 ? 'Kim_Links' : 'Kim_Rechts'));
  const mittel = rutsch.map(r => r.reduce((a,b) => a+b,0)/r.length);
  console.log(hz,bis,wende,'cm/s Ferse, Ballen l/r',mittel.map(x => x.toFixed(2)), 'max',rutsch.map(r => Math.max(...r).toFixed(2)));
  assert.ok(mittel.every(x => x < 5));
  assert.ok(rutsch.every(r => r.length > 10 && Math.max(...r) < 5));
  if (!wende) {
    const tangens = kraefte.map(r => r.reduce((a,b) => a+b,0)/r.length);
    console.log('Stützmittel tan(Neigung)', tangens);
    // Vor beim Antritt, zurück beim Bremsen, nie über a/g hinaus (kippVor, kippZurueck); im gleichmäßigen Lauf nahe am Lot.
    assert.ok(tangens[0] > .05 && tangens[0] < 3.6/9.81 + .09, String(tangens));
    assert.ok(Math.abs(tangens[1]) < .09, String(tangens));
    assert.ok(tangens[2] < 0 && tangens[2] > -3.2/9.81 - .09, String(tangens));
  }
  standfest();
  mixer.stopAllAction();
}
folge(30,3.3,0);
folge(60,3,0);
folge(60,6,3);
folge(60,6,-3);

// Aus Sprint und Sonderbewegung wieder in den passenden Schritt,
// ohne einen Antritt aus dem Stand bei vollem Tempo vorzutäuschen.
const wechsel = new Kimodoschritt(), geschwindigkeit = {x: 0, z: -RENNEN};
for (let i = 0; i < 100; i++) {
  wechsel.lenke(geschwindigkeit, 0, -GEHEN, 1/60, false, false);
  const a = wechsel.pose(bank, true, -geschwindigkeit.z, 0, false, .6);
  if (-geschwindigkeit.z > GEHEN + 1e-6) assert.equal(a, null);
  else assert.equal(a?.getClip().name, 'Kim_Lauf');
}
assert.equal(wechsel.pose(bank, false, GEHEN, 0, false), null);

// Ausweichrolle wie im freien Spiel. Die Regel verschiebt die Figur nach
// der Laufsteuerung, auch im halben Schlussbild bei 30 Hz.
assert.equal(uebergangsDauer('gang','rolle',FIGUR.uebergang), FIGUR.uebergang.rolle);
assert.equal(uebergangsDauer('gang','rolle',FIGUR.uebergang,FIGUR.kimodo.rolle.einstieg), FIGUR.kimodo.rolle.einstieg);
assert.deepEqual(SPIELERIN.rolle, {dauer: .55, strecke: 3.8, kosten: 24, unverwundbarVon: .05, unverwundbarBis: .35});
assert.deepEqual(KIMODO_SPIELERIN.rolle, { ...SPIELERIN.rolle, dauer: BEWEGUNG.ausweichen.kimodo, bremsen: BEWEGUNG.ausweichen.bremsen });
for (const werte of [SPIELERIN, KIMODO_SPIELERIN]) for (const links of [true, false]) {
  const rolle = werte.rolle;
  const datei = await lade(links ? 'video' : '');
  const roll = datei.animations.find(c => c.name === 'Roll')!;
  const mx = new T.AnimationMixer(datei.scene), aktion = mx.clipAction(roll).play();
  aktion.time = roll.duration * rolle.dauer / (rolle.dauer + .2);
  mx.update(0);
  const vor = (s: string) => -datei.scene.getObjectByName('ball_' + s)!.getWorldPosition(new T.Vector3()).z;
  assert.equal(vor('l') > vor('r'), links, 'Vorderfuß der jeweiligen Rollaufnahme');
  for (const hz of [30, 60]) for (const ziel of [0, GEHEN, RENNEN]) {
    const dt = 1/hz, k = new Kimodoschritt(), v = { x: 0, z: 0 };
    const s = neuerKaempfer('Test', werte, 0, 0), welt = { spielerin: s, gegner: [], ziel: null };
    s.ausdauerFremd = true;
    const vorher = s.ausdauer.wert;
    assert.ok(setzeRolleAn(s,.6,-.8));
    for (let i=0; i<Math.ceil(rolle.dauer*hz); i++) {
      assert.equal(s.phase, 'rolle');
      k.rollenschritt(v,s,Math.min(dt,rolle.dauer-s.zeit),false,links);
      assert.equal(k.pose(bank,false,0,0,false,.3), null);
      simuliere(welt,dt);
      assert.equal(Math.hypot(v.x,v.z), 0);
    }
    assert.equal(s.phase, 'bereit');
    assert.ok(Math.abs(Math.hypot(s.x,s.z) - rolle.strecke) < 1e-9);
    assert.equal(vorher-s.ausdauer.wert, rolle.kosten);
    assert.equal(k.rollenschritt(v,s,0,!!ziel,links), !!ziel);
    k.lenke(v,.6*ziel,-.8*ziel,dt,false,false);
    const tempo = Math.hypot(v.x,v.z);
    // Mittleres Tempo im letzten Rollbild plus erster freier Antritt.
    const rest = rolle.strecke/rolle.dauer - (rolle.bremsen ?? 0)*(rolle.dauer-dt)/2;
    assert.ok(Math.abs(tempo - Math.min(GEHEN,ziel,rest+BEWEGUNG.laufen.kimodo.antritt*dt)) < 1e-9);
    assert.ok(Math.abs(v.x - tempo*.6) + Math.abs(v.z + tempo*.8) < 1e-9);
    const a = k.pose(bank,true,tempo,Math.atan2(-v.x,-v.z),!ziel);
    if (ziel) {
      assert.equal(a?.getClip().name,'Kim_Lauf');
      assert.equal(k.kontakt & 10, links ? 2 : 8);
    } else assert.equal(a,null);
    assert.ok(!k.rollenschritt(v,s,0,true,links), 'Kein gespeicherter Schub');
  }
}

// Eine Wand nimmt den Schwung. Erst die Haftkraft setzt den Körper
// wieder in Bewegung, selbst wenn die Richtungstaste gehalten bleibt.
const wand = new Kimodoschritt(), v = { x: 0, z: 0 }, ortWand = { x: 0, z: 0 };
wand.rollenschritt(v,ortWand,1/60,false,true);
assert.ok(!wand.rollenschritt(v,ortWand,0,true,true));
wand.lenke(v,0,-GEHEN,1/60,false,false);
assert.equal(wand.pose(bank,true,-v.z,0,false)?.getClip().name, 'Kim_Anlauf');
