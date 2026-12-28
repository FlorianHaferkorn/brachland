/** D1711 · Werkzeug am aufgenommenen rechten Arm der Schmiedin. Maße in m.
 * CMU liefert keine eigene Werkzeugspur. Ein fester Griff je Abschnitt und
 * ein ruhender Rohling, keine nachgeführte Hand oder wandernde Tischplatte. */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import PLAN from '../../content/lebendig.json';
import type { Phase } from '../bewohner/lebendig.js';
import GRIFFE from '../kampf/griffe.json';
import { FEILE, WERKBANK, feilenteile } from '../world/stube.js';
import { flachfeile } from '../world/stubenausstattung.js';
import { Stubenbau, stoff } from '../world/stubenbau.js';
import { stellplaetze } from '../world/stubenbild.js';

const griff = GRIFFE.griffe['w-waldlaeufer+mass'].axt.r;
const faust = new T.Vector3().fromArray(griff.ort);
const stiel = new T.Vector3().fromArray(griff.vorn).normalize();
const namen: Record<string, string> = PLAN.werkzeug;
const { breite, tiefe, hoehe } = PLAN.werkstueck;
const oben = WERKBANK.hoehe + hoehe;
const kante = WERKBANK.mitte - WERKBANK.tiefe / 2;
// Auf der Mittellinie in der ursprünglichen Feilenbahn aus D1709.
// Alle drei Tätigkeiten müssen denselben ruhenden Rohling erreichen.
const mitte = new T.Vector3(0, WERKBANK.hoehe + hoehe / 2, FEILE.z);

// Anker im ursprünglichen Modell vor dem Hinlegen (D1651). Beim Hammer
// ist -X die breite Bahn, +Y der Stiel. Bei der Säge läuft das Blatt nach
// +Z, die Zähne zeigen abwärts. Heftmitte und Arbeitspunkt als Setzungen
// an den Modellkanten. Die Flachfeile kommt unverändert aus D1709.
const anker = {
  hammer: { heft: new T.Vector3(0, -.057, .002), achse: new T.Vector3(0, 1, 0),
    flaeche: new T.Vector3(-1, 0, 0), punkt: new T.Vector3(-.044, .164, .002) },
  saege: { heft: new T.Vector3(0, 0, -.057), achse: new T.Vector3(0, 1, .14).normalize(),
    flaeche: new T.Vector3(0, 0, 1), punkt: new T.Vector3(0, -.053, .111) },
  feile: { heft: new T.Vector3(-FEILE.x, WERKBANK.hoehe + FEILE.hoehe / 2, FEILE.z),
    achse: new T.Vector3(1, 0, 0), flaeche: new T.Vector3(0, -1, 0),
    punkt: new T.Vector3(feilenteile[1].x, WERKBANK.hoehe, FEILE.z) },
};
type Art = keyof typeof anker;

/** Nur die Kette bis zum Griff lesen. Die Stubenfigur und ihr laufender
 * Mixer bleiben dabei unberührt. Die Figur schaut im Raum nach +Z. */
function handbahn(scene: T.Object3D, hand: T.Object3D, clip: T.AnimationClip) {
  const spuren = new Map(clip.tracks.map(t => [t.name, t.values]));
  const kette: { k: T.Object3D; p?: ArrayLike<number>; q?: ArrayLike<number> }[] = [];
  for (let k: T.Object3D | null = hand; k && k !== scene; k = k.parent)
    kette.unshift({ k, p: spuren.get(k.name + '.position'), q: spuren.get(k.name + '.quaternion') });
  const teil = new T.Matrix4(), ort = new T.Vector3(), dreh = new T.Quaternion();
  return Array.from(clip.tracks[0].times, (zeit, i) => {
    const m = new T.Matrix4().makeRotationY(Math.PI);
    for (const { k, p, q } of kette) {
      m.multiply(teil.compose(p ? ort.fromArray(p, 3 * i) : k.position,
        q ? dreh.fromArray(q, 4 * i).normalize() : k.quaternion, k.scale));
    }
    const griffpunkt = faust.clone().applyMatrix4(m);
    return { ort: griffpunkt, q: new T.Quaternion().setFromRotationMatrix(m.extractRotation(m)),
      ganz: zeit >= PLAN.naht && zeit <= clip.duration - PLAN.naht };
  });
}

// Das Griffprofil legt die Stielachse fest. Die verbleibende Drehung um
// diese Achse richtet die Bahn beim tiefen Griff zur Platte, das Sägeblatt
// nach vorne. Dieselbe Drehung bleibt auch im Rückhub bestehen.
function einsatz(art: Art, bahn: ReturnType<typeof handbahn>) {
  const { heft, achse, flaeche, punkt } = anker[art];
  // Nur bei vollständig geschlossenem Griff ist die Werkzeugspur gültig.
  // An der Naht mischt sich die Fingerhaltung der anderen Aufnahme ein.
  const kern = bahn.filter(p => p.ganz);
  if (!kern.length) return null;
  const tief = kern.reduce((a, b) => a.ort.y < b.ort.y ? a : b);
  const dreh = new T.Quaternion().setFromUnitVectors(achse, stiel);
  const von = flaeche.clone().applyQuaternion(dreh).projectOnPlane(stiel).normalize();
  const ziel = art === 'saege' ? new T.Vector3(0, 0, 1) : new T.Vector3(0, -1, 0);
  ziel.applyQuaternion(tief.q.clone().invert()).projectOnPlane(stiel).normalize();
  const winkel = Math.atan2(stiel.dot(von.clone().cross(ziel)), von.dot(ziel));
  dreh.premultiply(new T.Quaternion().setFromAxisAngle(stiel, winkel));
  // Kugel um den Griff geschnitten mit der Werkstückoberseite. Den
  // nächstgelegenen erreichbaren Kontakt auf der freien Fläche D1709
  // wählen. Der Hebel bleibt starr und die Finger behalten ihren Ort.
  const arm = punkt.clone().sub(heft).applyQuaternion(dreh);
  const lage = new T.Vector3(), richtung = new T.Vector3(), hebel = arm.clone().normalize();
  const pruefpunkt = new T.Vector3(), laenge = arm.length();
  function frei() {
    for (const { ort, q } of kern) {
      const p = pruefpunkt.copy(lage).multiplyScalar(laenge).applyQuaternion(q).add(ort);
      if (p.y >= oben - .0001) continue;
      if (Math.abs(p.x - mitte.x) < breite / 2 && Math.abs(p.z - mitte.z) < tiefe / 2) return false;
      if (p.y < WERKBANK.hoehe && p.z > kante && p.z < kante + WERKBANK.tiefe && Math.abs(p.x) < WERKBANK.breite / 2) return false;
    }
    return true;
  }
  let kleinsterWinkel = Infinity;
  for (const { ort, q } of kern) {
    const dy = oben - ort.y;
    if (dy * dy >= arm.lengthSq()) continue;
    const r = Math.sqrt(arm.lengthSq() - dy * dy);
    const soll = arm.clone().applyQuaternion(q);
    const kurs = Math.atan2(soll.x, soll.z);
    const invers = q.clone().invert();
    // Erst der exakte Kurs, dann ein Raster von 5° als Setzung für den
    // Fall, dass dieses Lot außerhalb der freien Arbeitsfläche liegt.
    for (let i = 0; i < 72; i++) {
      const w = kurs + i * Math.PI / 36;
      const x = ort.x + r * Math.sin(w), z = ort.z + r * Math.cos(w);
      if (Math.abs(x - mitte.x) > breite / 2 - FEILE.rundung ||
          Math.abs(z - mitte.z) > tiefe / 2 - FEILE.rundung) continue;
      lage.set(x, oben, z).sub(ort).applyQuaternion(invers).normalize();
      const fehler = hebel.angleTo(lage);
      if (fehler >= kleinsterWinkel) { if (!i) break; continue; }
      if (frei()) {
        kleinsterWinkel = fehler;
        richtung.copy(lage);
        if (!i) break;
      }
    }
  }
  if (!Number.isFinite(kleinsterWinkel)) return null;
  dreh.premultiply(new T.Quaternion().setFromUnitVectors(hebel, richtung));
  return dreh;
}

async function ladeModell(art: 'hammer' | 'saege') {
  const antwort = await fetch('/stuben/' + art + '.glb');
  if (!antwort.ok) throw Error(art + ' ' + antwort.status);
  return (await new GLTFLoader().parseAsync(await antwort.arrayBuffer(), '')).scene;
}

export async function ladeWerkstatt(lade = ladeModell) {
  const bau = new Stubenbau(1711), tisch = bau.gruppe;
  const rohling = bau.kasten(bau.eisen, mitte.x, mitte.y, mitte.z, breite, hoehe, tiefe, FEILE.rundung);
  rohling.name = 'Werkstück';
  // D1709 · Die Feile im Ganzen aus dem Raum lösen, bevor die Materialien
  // zusammengefasst werden. Ablage vor dem Kasten bei (0,48, 0,68) m
  // als Setzung außerhalb der freien Arbeitsfläche.
  const feile = new T.Group();
  flachfeile(bau, stoff(0xa6a198, .32, .62));
  for (const teil of feilenteile) feile.add(tisch.getObjectByName(teil.name)!);
  const modelle = new Map<string, { art: Art; objekt: T.Object3D; ruhe: T.Matrix4 }>();
  function merke(art: Art, objekt: T.Object3D) {
    objekt.name = 'Werkzeug-' + art;
    objekt.traverse(o => { if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true; });
    objekt.updateMatrix();
    modelle.set(art, { art, objekt, ruhe: objekt.matrix.clone() });
    tisch.add(objekt);
  }
  feile.position.set(.66, 0, .68 - FEILE.z);
  merke('feile', feile);
  await Promise.all((['hammer', 'saege'] as const).map(async art => {
    try {
      const modell = await lade(art);
      const [, x, y, z, winkel = 0] = stellplaetze('dorf-schmied').find(([name]) => name === art)!;
      modell.position.set(x, y, z);
      modell.rotation.y = winkel;
      merke(art, modell);
    } catch (e) {
      console.warn('Arbeitsabschnitt gesperrt, Werkzeug fehlt', art, e);
    }
  }));
  let hand: T.Object3D, aktiv: T.Object3D | undefined;
  const arbeit = new Map<string, { objekt: T.Object3D; lage: T.Matrix4 }>();
  function legeAb() {
    if (!aktiv) return;
    for (const { objekt, ruhe } of modelle.values()) if (objekt === aktiv) {
      tisch.add(objekt);
      ruhe.decompose(objekt.position, objekt.quaternion, objekt.scale);
    }
    aktiv = undefined;
  }
  return {
    erlaubt(name: string) {
      return !name.startsWith('62_') || (hand ? arbeit.has(name) : modelle.has(namen[name]));
    },
    binde(scene: T.Object3D, clips: T.AnimationClip[]) {
      hand = scene.getObjectByName('hand_r')!;
      tisch.rotation.y = Math.PI;
      scene.add(tisch);
      for (const clip of clips) {
        const modell = modelle.get(namen[clip.name]);
        if (!modell) continue;
        const { art, objekt } = modell;
        const dreh = einsatz(art, handbahn(scene, hand, clip));
        if (!dreh) continue;
        const lage = new T.Matrix4().makeRotationFromQuaternion(dreh)
          .setPosition(faust.clone().sub(anker[art].heft.clone().applyQuaternion(dreh)));
        // D1651 hat die GLBs mit einer eigenen Drehung hingelegt.
        const auflage = objekt.getObjectByName('Auflage');
        if (auflage) { auflage.updateMatrix(); lage.multiply(auflage.matrix.clone().invert()); }
        arbeit.set(clip.name, { objekt, lage });
      }
    },
    schritt(phase: Phase) {
      // CMU enthält keine Aufnahme des Werkzeugwechsels. Schnitt bei
      // vollständig geschlossenem Griff, keine frei erfundene Greifbewegung.
      const aktuell = phase.anteil >= 1 ? arbeit.get(phase.clip) : undefined;
      if (aktiv === aktuell?.objekt) return;
      legeAb();
      if (!aktuell) return;
      aktiv = aktuell.objekt;
      hand.add(aktiv);
      aktuell.lage.decompose(aktiv.position, aktiv.quaternion, aktiv.scale);
    },
    entsorge() {
      legeAb();
      tisch.removeFromParent();
      bau.loese();
    },
  };
}

export type Werkstatt = Awaited<ReturnType<typeof ladeWerkstatt>>;
