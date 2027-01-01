/** D1711 · Wird ausschließlich auf Anforderung geladen. Die normale Clipbank
 * und ihre Mixergewichte bleiben für Wege, Eimer und Tagesarbeit zuständig. */
import * as T from 'three';
import AKTION from '../../content/aktionsblick.json';
import type { Werkstatt } from './werkstattaufnahme.js';
export { ladeWerkstatt } from './werkstattaufnahme.js';
import { auswahl, hoertZu, neueFolge, sanft, type Phase } from '../bewohner/lebendig.js';
import { LAGE } from '../bewohner/gang.js';
import { blickWinkel } from '../figur/fortbewegung.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { halteNaht, lebendigClips, liesClips, platzfest, tischErreichbar, tresenvorbild, type Clipdaten, type Handanlage } from './lebendigclips.js';
import PLAN from '../../content/lebendig.json';
import { leseBindung } from './koerpermass.js';

let paket: Promise<Clipdaten> | undefined;
export async function ladeAufnahmen() {
  paket ??= fetch('/figuren/held/lebendig.bin').then(async antwort => {
    if (!antwort.ok) throw Error('Bewohneraufnahmen ' + antwort.status);
    return liesClips(await antwort.arrayBuffer());
  }).catch(fehler => { paket = undefined; throw fehler; });
  return paket;
}

// Die BVH enthält bereits eine Kopfhaltung. Nur die Differenz zum Gegenüber
// ergänzen, sonst schaut ein schon angehobener Kopf über die Augen hinweg.
function blickZu(scene: T.Object3D) {
  const kopf = scene.getObjectByName('Head')!, hals = scene.getObjectByName('neck_01')!, brust = scene.getObjectByName('spine_03')!;
  let sk: T.Skeleton | undefined;
  scene.traverse(o => {
    if (!sk && o instanceof T.SkinnedMesh && o.skeleton.bones.includes(kopf as T.Bone)) sk = o.skeleton;
  });
  if (!sk) throw Error('Kopf fehlt');
  const ruhe = leseBindung(sk).get('Head')!.dreh.clone().invert();
  const q = new T.Quaternion(), vater = new T.Quaternion(), schritt = new T.Quaternion();
  const vor = new T.Vector3(), p = new T.Vector3(), winkel = new T.Euler();
  const b = FIGUR.blick;
  return (ziel: T.Vector3, phase: Phase, gewicht: number) => {
    if (!phase.kopf && !phase.rumpf) return;
    kopf.getWorldPosition(p);
    vor.set(0, 0, -1).applyQuaternion(kopf.getWorldQuaternion(q).multiply(ruhe));
    const gier = Math.atan2(-vor.x, -vor.z);
    const zu = blickWinkel(p.toArray(), ziel.toArray(), gier, b);
    if (!zu.gilt) return;
    const nick = T.MathUtils.clamp(zu.nick - Math.asin(T.MathUtils.clamp(vor.y, -1, 1)), -b.nickMaxGrad * GRAD, b.nickMaxGrad * GRAD);
    const drehe = (k: T.Object3D, anteil: number) => {
      k.parent!.getWorldQuaternion(vater);
      const a = anteil * gewicht;
      schritt.setFromEuler(winkel.set(nick * a, gier + zu.gier * a, 0, 'YXZ'));
      q.setFromAxisAngle(vor.set(0, 1, 0), -gier);
      schritt.multiply(q).multiply(vater).premultiply(vater.invert());
      k.quaternion.premultiply(schritt);
    };
    drehe(brust, phase.rumpf * b.brust);
    drehe(hals, phase.kopf * b.hals);
    drehe(kopf, phase.kopf * b.kopf);
  };
}

/** D1820: Aufgestützte Hände bleiben liegen, wenn sich der Oberkörper zum Gegenüber dreht. Sonst hob der Blick sie 24 mm von der Platte.
 * `merke` vor der Drehung, `setze` danach: Ellbogen auf den neuen Abstand beugen, Oberarm ausrichten, Hand wie vorher drehen. */
function handhalt(scene: T.Object3D) {
  const arme = ['l', 'r'].map(s => ({ o: scene.getObjectByName('upperarm_' + s)!, u: scene.getObjectByName('lowerarm_' + s)!, h: scene.getObjectByName('hand_' + s)!, ort: new T.Vector3(), dreh: new T.Quaternion() }));
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), achse = new T.Vector3(), q = new T.Quaternion(), e = new T.Quaternion();
  const drehe = (k: T.Object3D, um: T.Quaternion) => { k.parent!.getWorldQuaternion(e); k.quaternion.premultiply(e).premultiply(um).premultiply(e.invert()); k.updateWorldMatrix(false, true); };
  return {
    merke() { for (const m of arme) { m.h.getWorldPosition(m.ort); m.h.getWorldQuaternion(m.dreh); } },
    setze() {
      for (const { o, u, h, ort, dreh } of arme) {
        o.getWorldPosition(a); u.getWorldPosition(b); h.getWorldPosition(c);
        const l = a.distanceTo(b), k = b.distanceTo(c), d = T.MathUtils.clamp(a.distanceTo(ort), Math.abs(l - k) + .001, l + k - .001), ist = a.distanceTo(c);
        const winkel = (w: number) => Math.acos(T.MathUtils.clamp((l * l + k * k - w * w) / (2 * l * k), -1, 1));
        achse.copy(a).sub(b).cross(c.sub(b)).normalize(); if (achse.lengthSq() < .5) continue;
        drehe(u, q.setFromAxisAngle(achse, winkel(d) - winkel(ist)));
        h.getWorldPosition(c); drehe(o, q.setFromUnitVectors(c.sub(a).normalize(), b.copy(ort).sub(a).normalize()));
        h.parent!.getWorldQuaternion(e); h.quaternion.copy(e.invert()).multiply(dreh);
      }
    },
  };
}

/** D1844: Wie beim Armzug den gebackenen Versatz vor dem Skinning
 * anwenden. Nur das eigene Netz der Tresenaufnahme trägt die zusätzliche
 * Form. Der gemeinsame Vorrat für draußen bleibt unberührt. */
export function tresenform(scene: T.Object3D) {
  const netz = scene.getObjectByName('SchneiderKleid');
  if (!(netz instanceof T.SkinnedMesh)) return;
  const g = netz.geometry, formen = g.morphAttributes.position, feld = g.getAttribute('_tresen');
  if (!feld || !formen || !g.userData.aermelEigen) return;
  const nr = g.userData.tresenform ?? formen.length;
  if (nr === formen.length) {
    const d = new Float32Array(feld.count * 3);
    for (let i = 0; i < feld.count; i++) for (let j = 0; j < 3; j++)
      d[3*i+j] = feld.getComponent(i,j) * feld.getW(i) / 1e7;
    formen.push(new T.BufferAttribute(d, 3));
    // Dieselbe Einblendung für die im Fall geglätteten Normalen.
    // Ältere Formen ohne Normalen teilen sich ein einziges Nullfeld.
    const n = g.getAttribute('_falln');
    if (n) {
      const leer = new T.BufferAttribute(new Float32Array(d.length), 3);
      const glatt = new Float32Array(d.length);
      for (let i = 0; i < n.count; i++) if (n.getW(i)) {
        for (let j = 0; j < 3; j++) glatt[3*i+j] = n.getComponent(i,j)/127 - g.attributes.normal.getComponent(i,j);
      }
      g.morphAttributes.normal = Array(nr).fill(leer).concat(new T.BufferAttribute(glatt, 3));
    }
    g.userData.tresenform = nr;
  }
  const gewichte = netz.morphTargetInfluences!;
  gewichte[nr] = 0;
  return (anteil: number) => { gewichte[nr] = anteil; };
}

/** Einheitliches Raster, deshalb keine Suche nach Schlüsseln beim Abspielen.
 * An der Naht zwei aufgezeichnete Posen, beim Losgehen die Mixerpose beimischen. */
export function baueAufnahme(daten: Clipdaten, scene: T.Object3D, bank: T.AnimationClip[], id: string, innen: boolean, tisch?: number, werk?: Werkstatt) {
  const anlage = (PLAN.bewohner as Record<string, { handanlage?: Handanlage }>)[id]?.handanlage, halt = anlage?.tresen && tisch !== undefined ? handhalt(scene) : undefined, vorbild = tresenvorbild(anlage, tisch);
  const passend = lebendigClips(daten, scene, bank, auswahl(id, innen), tisch, anlage).filter(c => tischErreichbar(c) && platzfest(c));
  werk?.binde(scene, passend);
  const clips = passend.filter(c => werk ? werk.erlaubt(c.name) : !c.name.startsWith('62_'));
  const folge = neueFolge(id, innen, Object.fromEntries(clips.map(c => [c.name, daten.clips[c.name]])));
  if (!folge) return null;
  const stoff = vorbild && innen && id === 'dorf-wirt' ? tresenform(scene) : undefined;
  const blicke = blickZu(scene), ziel = new T.Vector3();
  // D1844: Die Haltung ist mit kleineren Händen gelöst. Das Maß sitzt am Handknochen, damit Fingergelenke und Haut zusammenbleiben.
  const handmass = vorbild?.handmass ?? 1, haende = handmass === 1 ? [] : ['hand_l', 'hand_r'].map(n => scene.getObjectByName(n)!.scale);
  const spuren = new Map(clips.map(c => [c.name, c.tracks]));
  const becken = scene.getObjectByName('pelvis')!.position, vorher = becken.clone();
  const gelenke = clips[0].tracks.slice(1).map(t => {
    const q = scene.getObjectByName(t.name.split('.')[0])!.quaternion;
    return { q, alt: q.clone() };
  });
  const a = new T.Quaternion(), e = new T.Quaternion(), x = new T.Vector3(), y = new T.Vector3();
  function lies(t: T.KeyframeTrack, zeit: number, q: T.Quaternion) {
    const i = Math.min(zeit * daten.hz, t.times.length - 1), j = Math.floor(i);
    q.fromArray(t.values, j * 4);
    if (i > j) q.slerp(hilfe.fromArray(t.values, (j + 1) * 4), i - j);
    return q;
  }
  const hilfe = new T.Quaternion(), ort = new T.Vector3();
  function p(t: T.KeyframeTrack, zeit: number, v: T.Vector3) {
    const i = Math.min(zeit * daten.hz, t.times.length - 1), j = Math.floor(i);
    v.fromArray(t.values, j * 3);
    return i > j ? v.lerp(ort.fromArray(t.values, (j + 1) * 3), i - j) : v;
  }
  let uebergabe = innen ? 1 : 0, gestellt = false;
  return {
    loese() {
      if (!gestellt) return;
      stoff?.(0);
      for (const m of haende) m.setScalar(1);
      becken.copy(vorher);
      for (const k of gelenke) k.q.copy(k.alt);
      gestellt = false;
    },
    schritt(dt: number, steht: boolean, gegenueber: T.Vector3) {
      // 0,35 s wie der Übergang vom Stand in den Tagesgang (D1202).
      uebergabe = T.MathUtils.clamp(uebergabe + (steht ? dt : -dt) / .35, 0, 1);
      const gewicht = sanft(uebergabe);
      if (!gewicht) return;
      scene.getWorldPosition(ziel);
      const nah = hoertZu(Math.hypot(gegenueber.x - ziel.x, gegenueber.z - ziel.z));
      const phase = folge.schritt(dt, LAGE.gespraech === id || nah);
      const neu = spuren.get(phase.clip)!, alt = spuren.get(phase.alt)!;
      vorher.copy(becken);
      becken.lerp(p(alt[0], phase.altzeit, x).lerp(p(neu[0], phase.zeit, y), phase.anteil), gewicht);
      for (let i = 0; i < gelenke.length; i++) {
        const k = gelenke[i];
        k.alt.copy(k.q);
        k.q.slerp(lies(alt[i + 1], phase.altzeit, a).slerp(lies(neu[i + 1], phase.zeit, e), phase.anteil), gewicht);
      }
      if (gewicht === 1 && phase.anteil < 1) halteNaht(clips[0], phase.anteil);
      ziel.copy(gegenueber);
      if (!innen) ziel.y += AKTION.augenhoehe;
      halt?.merke();
      if (!vorbild) blicke(ziel, phase, gewicht); // D1844: Im Zielbild ist der Kopf dem Gast schon zugewandt.
      halt?.setze();
      stoff?.(gewicht);
      for (const m of haende) m.setScalar(T.MathUtils.lerp(1, handmass, gewicht));
      werk?.schritt(phase);
      gestellt = true;
      return phase;
    },
  };
}

export type Bewohneraufnahme = ReturnType<typeof baueAufnahme>;
