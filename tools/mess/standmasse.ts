/** D1709 · Geometrieprobe der Bewohner ohne Renderer, Einheiten m und rad.
 * node --import tsx tools/mess/standmasse.ts [dorf-wirt …] [--fern] [--schneider] [--draussen] */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Bewohner, Ort } from '../../src/data/schema.js';
import { bewohnerNahPfad, bewohnerPfad, bewohnerWahl, gestaltPfad, HELD_CLIPS } from '../../src/spieler/held.js';
import { haltungFuer, menschlicheMasse } from '../../src/spieler/koerpermass.js';
import { bereiteGelenke, stelleGelenke } from '../../src/spieler/gelenkbindung.js';
import { tresenhoehe, WERKBANK } from '../../src/world/stube.js';
import { drehtMit } from '../../src/spieler/unterarm.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new T.Texture();
  return { name: 'Standprobe' };
});
const lade = (pfad: string) => lader.parseAsync(Uint8Array.from(readFileSync('public' + pfad)).buffer, '');
/** Ein einzelnes Figurenpaket ohne Bilder, etwa das Tresenkleid (D1844). */
export const ladePaket = async (pfad: string) => (await lader.parseAsync(Uint8Array.from(readFileSync(pfad)).buffer, '')).scene;
let bank: Promise<T.AnimationClip[]> | undefined;
let aufnahmebank: Promise<T.AnimationClip[]> | undefined;
const personen = ['dorf-wirt', 'dorf-alte', 'dorf-bursche', 'dorf-magd', 'dorf-schmied', 'dorf-foerster'];

/** Gleiche Bindung wie in der Stube, vor dem Anlegen der Standhaltung. */
export async function ladeStand(id: string, schneider = false, fern = false, datei?: string) {
  if (!personen.includes(id)) throw new Error('Unbekannter Ort ' + id);
  const ort = Ort.parse(JSON.parse(readFileSync('content/orte/' + id + '.json', 'utf8')));
  const wahl = ort.figur ? bewohnerWahl(ort.figur, ort.blick ?? 0, ort.farben, id) : null;
  if (!wahl?.eigen) throw new Error('Unbekannte Figur ' + id);
  const { standhaltung: haltung } = Bewohner.parse(JSON.parse(readFileSync('content/bewohner/' + id + '.json', 'utf8')));
  if (!haltung) throw new Error('Standhaltung fehlt für ' + id);
  const { scene } = datei ? await lader.parseAsync(Uint8Array.from(readFileSync(datei)).buffer, '') : await lade(fern ? bewohnerPfad(wahl, schneider) : bewohnerNahPfad(wahl, false, schneider)!);
  const art = wahl.koerper;
  menschlicheMasse(scene, art);
  drehtMit(scene);
  bank ??= lade(HELD_CLIPS).then(g => g.animations);
  return { scene, art, haltung, clips: haltungFuer(await bank, scene, art, true) };
}

/** D1769 · Brachgänger (`m`) und Brachgängerin (`w`) wie im Spiel: Waldläuferkleid, fern die leichte Fassung. */
export async function ladeHeld(art: 'm' | 'w', fern = false, datei?: string, aufnahmen = false, vorBindung?: (scene: T.Object3D) => void) {
  const pfad = gestaltPfad({ koerper: art, kleid: 'waldlaeufer' }), { scene } = datei ? await lader.parseAsync(Uint8Array.from(readFileSync(datei)).buffer, '') : await lade(fern ? pfad.replace(/(-fein)?\.glb$/, '-leicht.glb') : pfad);
  vorBindung?.(scene);
  menschlicheMasse(scene, art); drehtMit(scene);
  bank ??= lade(HELD_CLIPS).then(g => g.animations);
  const clips = haltungFuer(await bank, scene, art, true);
  if (!aufnahmen) return { scene, clips };
  // Wie RegionsSzene D1331 erst nach der Haltung anhängen. Die
  // Bewegungsaufnahmen enthalten ihre eigene Körperhaltung.
  aufnahmebank ??= import('../../src/spieler/aufnahmen.js').then(a => lade(a.AUFNAHMEN_HELD)).then(g => g.animations);
  return { scene, clips: clips.concat(await aufnahmebank) };
}

type V = T.Vector3;
type Seite = 'l' | 'r';
const v = () => new T.Vector3();
const norm = (a: V, b: V) => v().subVectors(b, a).normalize();
const grad = T.MathUtils.radToDeg;

/** Geschlossenen Mantel mit beiden Deckeln in orientierte Tetraeder zerlegen.
 * Alle Ringe müssen dieselbe Umlaufrichtung und dieselbe Punktzahl haben. */
export function ringvolumen(ringe: V[][]): number {
  const start = ringe[0], ende = ringe.at(-1)!;
  if (ringe.length < 2 || start.length < 3 || ringe.some(r => r.length !== start.length)) throw Error('Unvollständige Querschnitte');
  const ursprung = start[0];
  const sechsfach = (a: V, b: V, c: V) => v().subVectors(a, ursprung)
    .dot(v().subVectors(b, ursprung).cross(v().subVectors(c, ursprung)));
  const mitte = (r: V[]) => r.reduce((p, q) => p.add(q), v()).divideScalar(r.length);
  const anfang = mitte(start), schluss = mitte(ende);
  let summe = 0;
  for (let i = 0; i < start.length; i++) {
    const j = (i + 1) % start.length;
    summe += sechsfach(anfang, start[j], start[i]) + sechsfach(schluss, ende[i], ende[j]);
    for (let k = 1; k < ringe.length; k++) {
      const a = ringe[k - 1], b = ringe[k];
      summe += sechsfach(a[i], a[j], b[i]) + sechsfach(a[j], b[j], b[i]);
    }
  }
  return Math.abs(summe) / 6;
}

type Ecke = { netz: T.SkinnedMesh; i: number; ruhe: V };
const punkt = ({ netz, i }: Pick<Ecke, 'netz' | 'i'>) => netz.getVertexPosition(i, v()).applyMatrix4(netz.matrixWorld);
type Feld = [Ecke, Ecke, Ecke];
const zahl = 48; // Setzung, Sehnenfehler am Kreis unter 0,1 % des Umfangs.

/** Radiale Schnitte in der Ruhehaltung. Die letzte getroffene Oberfläche
 * gehört zur äußeren Lage. Die baryzentrischen Gewichte halten genau
 * diesen Punkt auf dem Dreieck fest, auch wenn der Gegenarm davor liegt. */
function ring(felder: Feld[], mitte: V, achse: V) {
  const quer = v().set(0, 0, 1).cross(achse).normalize(), tief = v().crossVectors(achse, quer);
  const nah = felder.filter(d => {
    const lagen = d.map(e => v().subVectors(e.ruhe, mitte).dot(achse));
    return Math.min(...lagen) <= 0 && Math.max(...lagen) >= 0;
  });
  const strahl = new T.Ray(mitte), treffer = v();
  const proben = Array.from({ length: zahl }, (_, i) => {
    const a = 2 * Math.PI * i / zahl;
    strahl.direction.copy(quer).multiplyScalar(Math.cos(a)).addScaledVector(tief, Math.sin(a));
    let radius = 0, lese: (() => V) | undefined;
    for (const [a, b, c] of nah) {
      if (!strahl.intersectTriangle(a.ruhe, b.ruhe, c.ruhe, false, treffer)) continue;
      const r = treffer.distanceTo(mitte);
      if (r <= radius) continue;
      const w = T.Triangle.getBarycoord(treffer, a.ruhe, b.ruhe, c.ruhe, v());
      if (!w) continue;
      radius = r;
      lese = () => punkt(a).multiplyScalar(w.x).addScaledVector(punkt(b), w.y).addScaledVector(punkt(c), w.z);
    }
    return lese;
  });
  const luecken = proben.filter(p => !p).length;
  // Nur kleine offene Nähte durch eine Sehne schließen und die Anzahl ausweisen.
  if (luecken > 4) throw Error('Offener Armquerschnitt, ' + luecken + '/' + zahl + ' Richtungen ohne Treffer bei ' + mitte.toArray());
  const messung = proben.map((p, i) => {
    if (p) return p;
    let a = 1, b = 1;
    while (!proben[(i - a + zahl) % zahl]) a++;
    while (!proben[(i + b) % zahl]) b++;
    return () => proben[(i - a + zahl) % zahl]!().lerp(proben[(i + b) % zahl]!(), a / (a + b));
  });
  return { luecken, lies: () => messung.map(p => p()) };
}

/** Straffes Maßband um den zur Knochenachse senkrechten Umriss.
 * Konvexe Hülle, damit die Länge keine tiefen Stofffalten mitzählt. */
function band(ring: V[], achse: V): number {
  const quer = v().set(0, 0, 1);
  if (Math.abs(achse.z) > .9) quer.set(1, 0, 0);
  quer.cross(achse).normalize();
  const tief = v().crossVectors(achse, quer);
  const p = ring.map(q => new T.Vector2(q.dot(quer), q.dot(tief))).sort((a, b) => a.x - b.x || a.y - b.y);
  function halb() {
    const rand: T.Vector2[] = [];
    for (const c of p) {
      while (rand.length > 1) {
        const a = rand.at(-2)!, b = rand.at(-1)!;
        if ((b.x - a.x) * (c.y - a.y) > (b.y - a.y) * (c.x - a.x)) break;
        rand.pop();
      }
      rand.push(c);
    }
    return rand.slice(1).reduce((s, q, i) => s + q.distanceTo(rand[i]), 0);
  }
  const hin = halb();
  p.reverse();
  return hin + halb();
}

function lasten(netz: T.SkinnedMesh, i: number, anteil: (name: string, w: number) => void) {
  const { skinWeight, skinIndex } = netz.geometry.attributes;
  for (let k = 0; k < 4; k++) {
    const w = skinWeight.getComponent(i, k);
    if (w) anteil(netz.skeleton.bones[skinIndex.getComponent(i, k)].name, w);
  }
}

/** Einmal je Seite in Idle bei t=0 anlegen, danach am selben Modell lesen.
 * Die Haut unter dem Ärmel fehlt teilweise. Gemessen wird daher stets die
 * bekleidete Hülle einschließlich freier Unterarme. Alle Distanzen in m. */
export function armprobe(scene: T.Object3D, seite: Seite) {
  scene.updateMatrixWorld(true);
  const ort = (name: string) => scene.getObjectByName(name)!.getWorldPosition(v());
  const gelenke = () => {
    const schulter = ort('upperarm_' + seite), ell = ort('lowerarm_' + seite), hand = ort('hand_' + seite);
    return { schulter, ell, hand, oben: norm(schulter, ell), unten: norm(ell, hand) };
  };
  const ruhe = gelenke(), vorzeichen = Math.sign(ruhe.schulter.x - ort('pelvis').x);
  const arm: Feld[] = [], rumpf: Ecke[] = [], beuge: Ecke[] = [];
  scene.traverse(netz => {
    if (!(netz instanceof T.SkinnedMesh) || netz.name.startsWith('Schattenhuelle')) return;
    const g = netz.geometry, ecken: (Ecke | undefined)[] = [];
    const achse = v().addVectors(ruhe.oben, ruhe.unten).normalize();
    for (let i = 0; i < g.attributes.position.count; i++) {
      let anteil = 0, leib = 0;
      lasten(netz, i, (n, w) => {
        if (/^(upperarm|lowerarm|unterarm|aermel|beuge_ellbogen)_/.test(n) && n.endsWith('_' + seite)) anteil += w;
        if (/^(spine_|pelvis)/.test(n)) leib += w;
      });
      if (anteil < .5 && leib < .5) continue;
      const e = { netz, i, ruhe: punkt({ netz, i }) };
      if (anteil >= .5) {
        ecken[i] = e;
        if (Math.abs(v().subVectors(e.ruhe, ruhe.ell).dot(achse)) <= .04) beuge.push(e);
      } else rumpf.push(e);
    }
    for (let j = 0; j < (g.index?.count ?? g.attributes.position.count); j += 3) {
      const e = (k: number) => ecken[g.index ? g.index.getX(j + k) : j + k];
      const a = e(0), b = e(1), c = e(2);
      if (a && b && c) arm.push([a, b, c]);
    }
  });
  // Setzungen: Mitte des Oberarms und dickes Drittel des Unterarms.
  // Volumen umfasst je 80 mm beiderseits des Gelenks. Bei der Ruhebeuge
  // die Schnitte nahe der Mitte weich auf die Winkelhalbierende drehen.
  const schnitt = (s: number) => ring(arm, ruhe.ell.clone().addScaledVector(s < 0 ? ruhe.oben : ruhe.unten, s),
    ruhe.oben.clone().lerp(ruhe.unten, T.MathUtils.smoothstep(s, -.06, .06)).normalize());
  const oben = schnitt(-ruhe.schulter.distanceTo(ruhe.ell) / 2), unten = schnitt(ruhe.ell.distanceTo(ruhe.hand) / 3);
  const ringe = Array.from({ length: 17 }, (_, i) => schnitt((i - 8) * .01));
  const luecken = [oben, unten, ...ringe].reduce((n, r) => n + r.luecken, 0);
  return () => {
    scene.updateMatrixWorld(true);
    const a = gelenke(), folge = ringe.map(r => r.lies());
    // Seitlicher Abstand zur äußeren Rumpfkante auf Ellbogenhöhe ±15 mm.
    let rand = -Infinity;
    for (const e of rumpf) {
      const p = punkt(e);
      if (Math.abs(p.y - a.ell.y) <= .015) rand = Math.max(rand, vorzeichen * p.x);
    }
    if (!Number.isFinite(rand)) throw Error('Keine Rumpfkante auf Ellbogenhöhe');
    const gewichte: Record<string, number> = {};
    for (const { netz, i } of beuge) lasten(netz, i, (n, w) => {
      gewichte[n] = (gewichte[n] ?? 0) + w / beuge.length;
    });
    const abstand = vorzeichen * a.ell.x - rand;
    return {
      oberarm: band(oben.lies(), a.oben), unterarm: band(unten.lies(), a.unten),
      volumen: ringvolumen(folge), luecken, gewichte, schulter: a.schulter.y, abstand,
      spalt: Math.min(...folge[8].map(p => vorzeichen * p.x)) - rand,
      vor: grad(Math.atan2(-a.oben.z, -a.oben.y)), ab: grad(Math.asin(vorzeichen * a.oben.x)),
      beugung: grad(a.oben.angleTo(a.unten)), hand: grad(a.unten.angleTo(norm(a.hand, ort('middle_01_' + seite)))),
    };
  };
}

async function vergleiche(id: string) {
  const { standClips } = await import('../../src/spieler/standclips.js');
  const { scene, clips, art, haltung } = await ladeStand(id, process.argv.includes('--schneider'), process.argv.includes('--fern'));
  const mixer = new T.AnimationMixer(scene);
  const clip = (liste: T.AnimationClip[], name: string) => {
    const c = liste.find(e => e.name === name);
    if (!c) throw Error('Clip fehlt ' + name);
    mixer.stopAllAction();
    mixer.clipAction(c).play();
    return c.duration;
  };
  clip(clips, 'Idle');
  mixer.setTime(0);
  const arme = (['l', 'r'] as const).map(seite => {
    const lies = armprobe(scene, seite);
    return { seite, lies, ruhe: lies() };
  });
  const prozent = (a: number, b: number) => +(100 * (a / b - 1)).toFixed(1);
  const mm = (x: number) => +(x * 1000).toFixed(1);
  const winkel = (x: number) => +x.toFixed(1);
  const tresen = process.argv.includes('--draussen') ? undefined
    : haltung === 'werkbank' ? WERKBANK.hoehe : haltung === 'tresen' ? tresenhoehe(process.argv.includes('--schneider')) : undefined;
  const zeilen = [];
  let fehler = false;
  for (const stand of ['Ruhe', 'bisher', 'neu'] as const) {
    mixer.stopAllAction();
    const neu = stand === 'neu';
    const bank = neu ? standClips(clips, scene, art, haltung, tresen) : clips;
    if (neu) bereiteGelenke(scene, haltung);
    const dauer = clip(bank, stand === 'Ruhe' ? 'Idle' : 'Idle_Ruhig');
    const phasen = stand === 'Ruhe' ? 1 : 8;
    for (let i = 0; i < phasen; i++) {
      mixer.setTime(dauer * i / phasen);
      if (neu) stelleGelenke(scene, v());
      for (const { seite, lies, ruhe } of arme) {
        const a = lies();
        if (!i) {
          const abweichung = (x: number, min: number, max: number) => mm(x - T.MathUtils.clamp(x, min, max));
          console.log(id, seite, stand, 'Gewichte ±40 mm, Eckmittel', Object.fromEntries(
            Object.entries(a.gewichte).map(([name, w]) => [name, +w.toFixed(4)])), 'fehlende Strahlen', a.luecken,
            'Umfang außerhalb des Vergleichsbereichs in mm (Oberarm, Unterarm)',
            abweichung(a.oberarm, .24, .38), abweichung(a.unterarm, .21, .33));
        }
        const volumenOK = Math.abs(a.volumen / ruhe.volumen - 1) <= .1;
        const schulterOK = haltung !== 'locker' || (a.vor >= 5 && a.vor <= 20 && a.ab <= 15);
        const ok = volumenOK && schulterOK && a.beugung <= 150 && a.hand <= 85;
        if (neu && !ok) fehler = true;
        zeilen.push({
          id, seite, stand, i, Ober_mm: mm(a.oberarm), 'ΔO_%': prozent(a.oberarm, ruhe.oberarm),
          Unter_mm: mm(a.unterarm), 'ΔU_%': prozent(a.unterarm, ruhe.unterarm),
          'V_cm³': Math.round(a.volumen * 1e6), 'ΔV_%': prozent(a.volumen, ruhe.volumen),
          Schulter_mm: mm(a.schulter), Hub_mm: mm(a.schulter - ruhe.schulter),
          Ellbogen_mm: mm(a.abstand), Spalt_mm: mm(a.spalt),
          vor: winkel(a.vor), ab: winkel(a.ab), Beugung: winkel(a.beugung), Hand: winkel(a.hand), ok,
        });
      }
    }
  }
  console.table(zeilen);
  return fehler;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ids = process.argv.slice(2).filter(s => !s.startsWith('--'));
  console.log('Setzungen für Erwachsene ohne Kleidung, keine DIN-Perzentile: Oberarm 240–380 mm, Unterarm 210–330 mm.');
  console.log('Gemessen über Stoff. Volumen der äußeren Hülle ±80 mm am Ellbogen. Abstände und Spalt seitlich projiziert.');
  console.log('Neutral-Null in Grad: Schulter gegen das Lot, Ellbogen gestreckt 0 bis 150, Hand gegen Unterarm 0 bis 85 (Setzungen).');
  console.log('Grenzen im neuen Stand: Volumen ±10 %, bei locker hängenden Armen zusätzlich vor 5–20°, ab höchstens 15°.');
  for (const id of ids.length ? ids : personen) if (await vergleiche(id)) process.exitCode = 1;
}
