import { PHYSIK } from '../engine/physik.js';
import { AnimationMixer, Euler, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, LoopOnce, PropertyBinding, Quaternion, Vector3, type AnimationAction, type AnimationClip, type Object3D,
  type SkinnedMesh, type Skeleton } from 'three';
import { clone as klonSkelett } from 'three/addons/utils/SkeletonUtils.js';
import vertrag from '../../content/spuerfuchs-bau06.json';
import { begrenzeNormale, bodenNormale, fuehreStandfuss, neuerStandfuss } from '../figur/fussboden.js';
import { zweiKnochen } from '../spieler/fussik.js';
import { ordneVorderlaeufe } from './fuchslaeufe.js';
import { baueGangprobe, type Gangprobe } from './gangprobe.js';

const CLIPS = ['Schritt', 'Trab', 'Halt', 'Wende_Gefaelle', 'Absprung_Landung_Gefaelle'] as const;
type Clip = typeof CLIPS[number];
const TAKT = { Schritt: .55, Trab: .33 };
const BAHNTEMPO = { Schritt: .46, Trab: .87 };
const WENDE = 'Wende_Gefaelle';
const DREHBEGINN = .48;
const DREHDAUER = .9;
const DREHWINKEL = .84;
const normalisiere = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const glatt = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s*s*(3-2*s); };

/** Widerrist im Modell rund 31 cm, in der Spielwelt 35,7 cm gemäß R2.3. */
export const FUCHSMASS = 1.15;
/** Bogen (Modellmeter je Bogenmass), nach dem sich beim Drehen auf der Stelle der Schritttakt richtet: anderthalbmal der Abstand der Pfoten von der Körpermitte, kurze Schritte. */
const WENDERADIUS = .45;
/** So weit (Modellmeter) gleicht der Halt beim Drehen aus, statt der sonst üblichen .12. */
const HALT_DREHEN = .3;
/** Unter dieser Höhe (Modellmeter) bewegt sich die Pfote beim Drehen nur senkrecht. */
const HEBEN = .006;
/** Anteil des Schrittclips beim Drehen auf der Stelle, der Rest ist Stehen: Die Pfoten treten dann unter dem Körper statt vor und zurück. */
const ORTSSCHRITT = .4;
/** In sechs und zwölf Metern müssen Schulterwulst, Rippenstränge und Hüftfächer erkennbar bleiben (G-150). */
export const FUCHS_FERN_AB = 16;

export interface SpuerfuchsLauf { x: number; y: number; z: number; kurs: number; tempo: number; gang: number; /** D1057: dreht gerade auf der Stelle. */ amOrt?: boolean }
type Vorlage = { scene: Object3D; animations: readonly AnimationClip[] };

function rahmen(name: Clip, t: number) {
  const { bahn } = vertrag.clips[name];
  return Math.max(0, Math.min(bahn.length - 1, t * vertrag.fps));
}

function stutz(name: Clip, t: number, i: number): boolean {
  return (vertrag.clips[name].bahn[Math.round(rahmen(name, t))][3] & (1 << i)) !== 0;
}

/** Im tatsächlichen Becken-Elternraum (+X vor, +Y oben, −Z links im Blender-Export).
 * Einwärts gezeichnete Clips können erst danach geblendet werden. Fellhub und Gelenkphase bleiben erhalten. */
export function fuchsClipAmOrt(clip: AnimationClip, name: Clip): AnimationClip {
  const neu = clip.clone();
  if (gangVon(clip)) return neu;
  const pos = neu.tracks.find(t => t.name === 'Becken.position');
  const rot = neu.tracks.find(t => t.name === 'Becken.quaternion');
  if (!pos || !rot) throw new Error('Bau06 benötigt die Becken-TR-Spuren');
  const { gefaelle, bahn } = vertrag.clips[name];
  const q = new Quaternion(), e = new Euler(), v = new Vector3(), gegen = new Quaternion();
  const bahnort = new Vector3();
  function invers(t: number) {
    const index = rahmen(name, t), i = Math.floor(index), f = index - i;
    const a = bahn[i], b = bahn[Math.min(i + 1, bahn.length - 1)];
    const x = a[0] + (b[0] - a[0]) * f;
    bahnort.set(x, gefaelle * x, -(a[1] + (b[1] - a[1]) * f));
    // Blender R_Y am Gefälle wird in GLTF −Z. Blender Z-Gier wird Y-Gier.
    gegen.setFromEuler(e.set(0, a[2] + (b[2] - a[2]) * f, Math.atan(gefaelle), 'ZYX')).invert();
    return a[4] + (b[4] - a[4]) * f;
  }
  for (const [i,t] of pos.times.entries()) {
    const hub = invers(t);
    v.fromArray(pos.values, i*3).sub(bahnort);
    // Der Prüfhang soll aus dem Grundkörper verschwinden. Der echte Vertikalhub
    // bleibt dazu außerhalb der inversen Hangneigung erhalten.
    v.y -= hub;
    v.applyQuaternion(gegen);
    v.y += hub;
    v.toArray(pos.values, i*3);
  }
  for (const [i,t] of rot.times.entries()) {
    invers(t);
    q.fromArray(rot.values, i*4).premultiply(gegen).normalize().toArray(rot.values, i*4);
  }
  return neu;
}

interface Pose { clip: Clip; zeit: number }
/** D981: Gang auf der Stelle, von `tools/tiere/fuchsclips.mjs` als `extras.gang` an den Clip geschrieben: Weite je Umlauf (m), Dauer (s), Standanteil, Aufsetzzeit je Bein. Ohne ihn gilt der Vertrag von Bau06. */
interface Gang { weite: number; dauer: number; stand: number; start: readonly number[] }
const gangVon = (clip: AnimationClip | undefined) => clip?.userData.gang as Gang | undefined;

/** D1054: Einmal je geladener Datei gerechnet, jeder weitere Fuchs nimmt dieselben Clips. */
const geordnet = new WeakMap<AnimationClip, AnimationClip>();

export function baueSpuerfuchsBewegung(vorlage: Vorlage, skala: number, hoeheAn: (x: number,z: number) => number) {
  const objekt = new Group();
  objekt.name = 'Spuerfuchs_Bau06';
  const koerper = new Group();
  koerper.scale.setScalar(skala);
  const modell = klonSkelett(vorlage.scene);
  const basis = modell.getObjectByName('Spuerfuchs');
  if (!basis || Math.abs(basis.quaternion.y - Math.SQRT1_2) > .001) throw new Error('Bau06 erwartet die unveränderte Spuerfuchs-Rigachse');
  const knochen = (name: string) => {
    const b = modell.getObjectByName(PropertyBinding.sanitizeNodeName(name));
    if (!b) throw new Error('Bau06-Knochen fehlt: ' + name);
    return b;
  };
  const skelette = new Set<Skeleton>();
  // D761: Nah- und Fernstufe liegen in derselben Datei an demselben Skelett.
  const nahteile: Object3D[] = [], fernteile: Object3D[] = [];
  let fern = false;
  modell.traverse(o => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    // D840: Fellkarten werfen keinen Schatten; die Kontur im Schatten tragen Fell und Geflecht.
    mesh.castShadow = mesh.name !== 'Haare'; mesh.receiveShadow = true; mesh.frustumCulled = false;
    (mesh.name.endsWith('_fern') ? fernteile : nahteile).push(mesh);
    skelette.add(mesh.skeleton);
  });
  for (const m of fernteile) m.visible = false;
  const becken = knochen('Becken');
  const kiefer = knochen('Kiefer'), hals = knochen('Hals');
  const quer = new Vector3(), vorher = new Quaternion(), lokal = new Quaternion();
  // Der Mixer schreibt unveränderte Spuren nicht erneut. Vor jedem Schritt die Grundpose zurücksetzen.
  const kieferRuhe = new Quaternion(), halsRuhe = new Quaternion();
  let zusatz = false;
  function neige(gelenk: Object3D, winkel: number) {
    gelenk.parent!.getWorldQuaternion(vorher);
    quer.set(1, 0, 0).applyAxisAngle(hochachse, sichtkurs).applyQuaternion(vorher.invert());
    gelenk.quaternion.premultiply(lokal.setFromAxisAngle(quer, winkel));
  }
  // Ein trockenes Stück Kruste löst sich bei jedem dritten Schnappen und fällt frei.
  const kruste = new Mesh(new IcosahedronGeometry(.021, 0), new MeshStandardMaterial({ color: 0x4d3526 }));
  kruste.scale.set(1, .32, .78);
  const fall = new Vector3(), flug = new Vector3();
  let schlaege = 0, offen = false;
  kruste.visible = false;
  objekt.add(kruste);
  const fuesse = [
    ['Oberarm.L','Unterarm.L','Vorderzehen.L'], ['Oberarm.R','Unterarm.R','Vorderzehen.R'],
    ['Oberschenkel.L','Unterschenkel.L','Hinterzehen.L'], ['Oberschenkel.R','Unterschenkel.R','Hinterzehen.R'],
  ].map(([o,u,f]) => {
    const oben = knochen(o), unten = knochen(u), zeh = knochen(f);
    const p0 = oben.getWorldPosition(new Vector3()), p1 = unten.getWorldPosition(new Vector3()), p2 = zeh.getWorldPosition(new Vector3());
    return { oben, unten, zeh, sohle: p2.y * skala, laenge: (p0.distanceTo(p1) + p1.distanceTo(p2)) * skala,
      halt: neuerStandfuss(), ziel: new Vector3(), clip: undefined as [Quaternion, Quaternion, Quaternion] | undefined };
  });
  const mixer = new AnimationMixer(modell);
  const aktionen = new Map<Clip, AnimationAction>();
  for (const name of CLIPS) {
    const clip = vorlage.animations.find(c => c.name === name);
    if (!clip) throw new Error('Bau06-Clip fehlt: ' + name);
    let amOrt = geordnet.get(clip);
    if (!amOrt) geordnet.set(clip, amOrt = gangVon(clip) ? fuchsClipAmOrt(clip,name) : ordneVorderlaeufe(modell, fuchsClipAmOrt(clip,name), fuesse.slice(0,2), becken, new Vector3(0,0,-1)));
    aktionen.set(name, mixer.clipAction(amOrt).setLoop(LoopOnce,1).play());
    aktionen.get(name)!.paused = true;
  }
  const gang = Object.fromEntries(CLIPS.map(n => [n, gangVon(vorlage.animations.find(c => c.name === n))])) as Record<Clip, Gang | undefined>;
  function steht(p: Pose, i: number): boolean {
    const g = gang[p.clip];
    if (!g) return stutz(p.clip, p.zeit, i);
    const q = p.zeit / g.dauer - g.start[i];
    return q - Math.floor(q) < g.stand;
  }
  objekt.add(koerper);
  koerper.add(modell);
  const ausgang: Pose = { clip: 'Halt', zeit: 1.416 };
  let pose = { ...ausgang }, zuvor: Pose | undefined, uebergang = 0;
  let gangphase = 0, sichtkurs = 0, zuvorX = NaN, zuvorZ = NaN, kursZuvor = 0, wendezeit = 0, amPlatz = 0;
  const tief = [true, true, true, true];
  let wende: { von: number; ziel: number | null } | undefined;
  const p = new Vector3(), q = new Vector3(), richtung = new Vector3(), hinten = new Vector3(), hochachse = new Vector3(0,1,0);
  const normale = new Vector3(), qFuss = new Quaternion(), qEltern = new Quaternion(), qHang = new Quaternion();
  let messung: ReturnType<typeof baueGangprobe> | undefined;
  // Am fast gestreckten Lauf kann die Ersatzachse der IK die Zehe seitlich
  // am Ziel vorbeiführen. Nur den Richtungsrest um das obere Gelenk drehen.
  // Reichweite, Beugung und Weltdrehung der Zehe bleiben erhalten.
  function richteStandpfote({ oben, zeh, ziel }: typeof fuesse[number]) {
    const eltern = oben.parent!;
    eltern.worldToLocal(zeh.getWorldPosition(p)).sub(oben.position).normalize();
    eltern.worldToLocal(q.copy(ziel)).sub(oben.position).normalize();
    zeh.getWorldQuaternion(qFuss).normalize();
    oben.quaternion.premultiply(qHang.setFromUnitVectors(p, q));
    zeh.parent!.getWorldQuaternion(qEltern).normalize();
    zeh.quaternion.copy(qEltern.invert().multiply(qFuss));
    // Nach den quantisierten Knotenmatrizen ist die Kette nicht exakt
    // orthogonal. Den Rest gegen die tatsächlich erreichte Weltlage lösen.
    zeh.getWorldQuaternion(qHang).normalize();
    zeh.quaternion.multiply(qHang.invert().multiply(qFuss));
  }
  const fusswerte = { standHoehe: .013, haltMax: .12 * skala, loesen: .047 };
  function wechseln(clip: Clip, zeit: number) {
    if (pose.clip === clip) { pose.zeit = zeit; return; }
    zuvor = pose; pose = { clip, zeit }; uebergang = .14;
  }
  function probe(p: Pose, gewicht: number) {
    const a = aktionen.get(p.clip)!;
    a.weight = gewicht;
    a.time = Math.min(a.getClip().duration, p.zeit);
  }

  return {
    objekt, modell,
    pruefeGang(modus: Gangprobe) {
      return messung = baueGangprobe(objekt, becken, fuesse.map(b => b.zeh), aktionen, modus);
    },
    /** Abstand zur Kamera in Metern; zwei Meter Spiel gegen Flackern an der Grenze. */
    setzeAbstand(d: number) {
      const f = fernteile.length > 0 && d > (fern ? FUCHS_FERN_AB - 2 : FUCHS_FERN_AB);
      if (f === fern) return;
      fern = f;
      for (const m of nahteile) m.visible = !f;
      for (const m of fernteile) m.visible = f;
    },
    zeichne(l: Readonly<SpuerfuchsLauf>, dt: number, imKampf = false, schnappen = 0) {
      const weg = Math.hypot(l.x - zuvorX, l.z - zuvorZ);
      const versetzt = !Number.isFinite(weg) || weg > .18;
      if (versetzt) {
        sichtkurs = l.kurs;
        wende = undefined;
        for (const fuss of fuesse) Object.assign(fuss.halt, neuerStandfuss());
      }
      zuvorX = l.x; zuvorZ = l.z;
      const bewegt = l.tempo > 0 && weg > .00001 && weg <= .18;
      // Im Kampf bestimmt die angekündigte Angriffsrichtung die Pose ohne verzögerte Standwende.
      if (imKampf) { sichtkurs = l.kurs; wende = undefined; }
      if (bewegt) {
        wende = undefined;
        sichtkurs = l.kurs;
        const clip = weg / Math.max(dt, .001) > .72 * skala ? 'Trab' : 'Schritt';
        const g = gang[clip];
        gangphase = (gangphase + weg / (skala * (g?.weite ?? BAHNTEMPO[clip] * TAKT[clip]))) % 1;
        wechseln(clip, g ? g.dauer * gangphase : TAKT[clip] * (1 + gangphase));
      } else if (l.amOrt && !imKampf) {
        // D1057: dreht auf der Stelle mit Schritten; der Takt folgt dem Bogen, den die Pfoten um die Mitte laufen.
        wende = undefined;
        const g = gang.Schritt, bogen = Math.abs(normalisiere(l.kurs - sichtkurs)) * WENDERADIUS;
        gangphase = (gangphase + bogen / (g?.weite ?? BAHNTEMPO.Schritt * TAKT.Schritt)) % 1; sichtkurs = l.kurs;
        wechseln('Schritt', g ? g.dauer * gangphase : TAKT.Schritt * (1 + gangphase));
      } else {
        const abweichung = normalisiere(l.kurs - sichtkurs);
        // Bau06 hat nur die positive Wende. Eine negative Wende bekommt keinen falschen Blick-/Fadenzug.
        if (!wende && abweichung > .17) {
          wende = { von: sichtkurs, ziel: null };
          wechseln(WENDE, 0);
        }
        if (wende) {
          pose.zeit = Math.min(1.666, pose.zeit + dt);
          if (pose.zeit >= DREHBEGINN) {
            wende.ziel ??= wende.von + Math.max(0,Math.min(DREHWINKEL,normalisiere(l.kurs-wende.von)));
            sichtkurs = wende.von + (wende.ziel - wende.von) * glatt((pose.zeit - DREHBEGINN) / DREHDAUER);
          }
          if (pose.zeit >= 1.666) wende = undefined;
        } else {
          sichtkurs += Math.max(-dt * 2, Math.min(dt * 2, abweichung));
          wechseln('Halt', pose.clip === 'Halt' ? Math.min(1.416, pose.zeit + dt) : 1.04);
        }
      }

      objekt.position.set(l.x, l.y, l.z);
      objekt.rotation.y = l.kurs;
      koerper.position.y = 0;
      koerper.rotation.y = normalisiere(sichtkurs - l.kurs);
      uebergang = Math.max(0, uebergang - dt);
      const altgewicht = zuvor ? uebergang / .14 : 0;
      for (const a of aktionen.values()) a.weight = 0;
      if (zuvor && altgewicht) probe(zuvor, altgewicht);
      amPlatz += ((l.amOrt && !imKampf ? 1 : 0) - amPlatz) * Math.min(1, dt * 8); if (amPlatz < .01) amPlatz = 0;
      const stehen = pose.clip === 'Schritt' ? amPlatz * (1 - ORTSSCHRITT) * (1 - altgewicht) : 0;
      probe(pose, 1 - altgewicht - stehen);
      if (stehen) { const h = aktionen.get('Halt')!; if (!h.weight) h.time = 1.416; h.weight += stehen; }
      if (zusatz) { kiefer.quaternion.copy(kieferRuhe); hals.quaternion.copy(halsRuhe); }
      // D983: Im Stand schreibt der Mixer die Beine nicht neu. Ohne die Rückgabe käme die Hangneigung jedes Bild obendrauf, bis die Pfoten senkrecht hängen (wie D926).
      for (const b of fuesse) if (b.clip) { b.oben.quaternion.copy(b.clip[0]); b.unten.quaternion.copy(b.clip[1]); b.zeh.quaternion.copy(b.clip[2]); }
      mixer.update(0);
      for (const b of fuesse) { b.clip ??= [new Quaternion(), new Quaternion(), new Quaternion()]; b.clip[0].copy(b.oben.quaternion); b.clip[1].copy(b.unten.quaternion); b.clip[2].copy(b.zeh.quaternion); }
      zusatz = schnappen > 0;
      if (zusatz) {
        kieferRuhe.copy(kiefer.quaternion); halsRuhe.copy(hals.quaternion);
        neige(hals, .19 * schnappen);
        neige(kiefer, -.42 * schnappen);
      }
      if (schnappen >= .5 && !offen && schlaege++ % 3 === 0) {
        fall.set(.09, .31, -.12).multiplyScalar(skala).applyAxisAngle(hochachse, sichtkurs).add(objekt.position);
        flug.set(.27, .38, .32).applyAxisAngle(hochachse, sichtkurs);
        kruste.visible = true;
      }
      offen = schnappen >= .5;
      if (kruste.visible) {
        fall.addScaledVector(flug, dt);
        fall.y -= .5 * PHYSIK.schwerkraft * dt * dt;
        flug.y -= PHYSIK.schwerkraft * dt;
        kruste.rotation.x += 8 * dt;
        kruste.position.copy(fall).sub(objekt.position).applyAxisAngle(hochachse, -l.kurs);
        kruste.visible = fall.y > hoeheAn(fall.x, fall.z);
      }
      objekt.updateWorldMatrix(true,true);
      // D1057: Beim Drehen wandert der Körper über die stehende Pfote weiter als beim Geradeausgehen, und auf der Stelle zieht der Schrittclip sie zurück.
      // Der Halt darf deshalb mehr ausgleichen, bis die Pfote ohnehin abhebt; danach noch kurz, damit sie am Ende des Bogens nicht rutscht.
      const dreht = (bewegt || !!l.amOrt) && !imKampf && dt > 0 && Math.abs(normalisiere(l.kurs - kursZuvor)) / dt > .1;
      wendezeit = dreht ? .4 : Math.max(0, wendezeit - dt); kursZuvor = l.kurs;
      fusswerte.haltMax = (wendezeit > 0 && !imKampf ? HALT_DREHEN : .12) * skala;
      let senken = 0;
      const kontaktpose = zuvor && altgewicht > .5 ? zuvor : pose;
      const messen = messung && !imKampf && !fern ? messung : undefined;
      messen?.vorher();
      for (const [i,bein] of fuesse.entries()) {
        bein.zeh.getWorldPosition(p);
        const traegt = steht(kontaktpose, i);
        // D1057: Beim Drehen bewegt sich die Pfote nah am Boden nur senkrecht: Sie hebt erst ab und schwingt dann, und sie steht, wo sie aufsetzt.
        const unten = traegt || (wendezeit > 0 && !imKampf && p.y - l.y - bein.sohle < HEBEN * skala * (1 - amPlatz * (1 - ORTSSCHRITT)));
        if (unten && !tief[i] && wendezeit > 0 && !imKampf) { bein.halt.fest = true; bein.halt.hx = p.x + bein.halt.ox; bein.halt.hz = p.z + bein.halt.oz; }
        tief[i] = unten;
        fuehreStandfuss(bein.halt, p.x, p.z, unten ? 0 : .03, dt, fusswerte);
        const x = p.x + bein.halt.ox, z = p.z + bein.halt.oz;
        const grund = hoeheAn(x,z);
        const hub = traegt ? 0 : Math.max(0, p.y-l.y-bein.sohle) * (1 + amPlatz * (1 / ORTSSCHRITT - 1));
        bein.ziel.set(x, Number.isFinite(grund) ? grund + bein.sohle + hub : p.y, z);
        bein.oben.getWorldPosition(q);
        const dy = q.y - bein.ziel.y, quer2 = (q.x-x)**2 + (q.z-z)**2;
        // Ein gerechneter Gang streckt den Mittelfuss und senkt den Rumpf selbst: Dort gilt die Beinlänge der augenblicklichen Haltung.
        const lang = gang[kontaktpose.clip] ? bein.unten.getWorldPosition(richtung).distanceTo(q) + richtung.distanceTo(p) : bein.laenge - .002;
        if (dy > 0) senken = Math.max(senken, dy - Math.sqrt(Math.max(0,lang**2-quer2)));
      }
      koerper.position.y = -Math.min(.075 * skala, senken);
      objekt.updateMatrixWorld(true);
      richtung.set(0,0,-1).applyAxisAngle(hochachse,sichtkurs);
      for (const [i,bein] of fuesse.entries()) {
        // D1054: Am gestreckten Lauf beugt der Ellbogen nach hinten, das Knie nach vorn.
        zweiKnochen(bein.oben, bein.unten, bein.zeh, bein.ziel, i < 2 ? hinten.copy(richtung).negate() : richtung, .001);
        if (!bein.halt.fest || !bein.zeh.parent) continue;
        normale.fromArray(begrenzeNormale(bodenNormale(hoeheAn, bein.ziel.x, bein.ziel.z, .08), .35));
        if (!Number.isFinite(normale.lengthSq())) continue;
        qHang.setFromUnitVectors(hochachse, normale);
        bein.zeh.getWorldQuaternion(qFuss).premultiply(qHang);
        bein.zeh.parent.getWorldQuaternion(qEltern);
        bein.zeh.quaternion.copy(qEltern.invert().multiply(qFuss));
        if (messen?.modus === '1' && kontaktpose.clip === 'Schritt' && steht(kontaktpose, i)) richteStandpfote(bein);
      }
      if (messen) {
        if (versetzt) messen.pause();
        messen.nachher(dt, sichtkurs, i => steht(kontaktpose, i),
          bewegt || l.amOrt ? { name: pose.clip, phase: gangphase } : undefined, i => fuesse[i].halt.fest);
      } else messung?.pause();
      return { clip: pose.clip, zeit: pose.zeit, sichtkurs, becken, fuesse };
    },
    loese() {
      objekt.removeFromParent();
      kruste.geometry.dispose(); kruste.material.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(modell);
      for (const skelett of skelette) skelett.dispose();
    },
  };
}
