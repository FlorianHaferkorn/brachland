/** D1241 · Nur der erste Hieb aus der Hut. CMU liefert weder Griff noch Waffenbahn. */
import { Vector3, type Object3D } from 'three';
import type { Kaempfer } from '../kampf/echtzeit.js';
import { zweiKnochen } from '../spieler/fussik.js';
import { RIG_MENSCH } from './ebenen.js';
import { sohlenpunkte } from './fortbewegung.js';
import { GEGNERBILD } from './gegnerwerte.js';
import { FIGUR } from './werte.js';

const probe = GEGNERBILD.klingenprobe;
const anteil = (u: number) => Math.min(1, Math.max(0, u));
function spur(a: number[], u: number, von = 0, bis = a.length - 1): number {
  const x = von + (bis - von) * anteil(u), i = Math.min(Math.floor(x), bis - 1);
  return a[i] + (a[i + 1] - a[i]) * (x - i);
}

/** 378 ist die Vorstreckung des Handgelenks, 438 der seitliche Ausschlag. Der Kontakt
 * selbst kommt aus der Spielregel. Ausgang und Rückkehr treffen genau den Originalclip. */
export function klingenQuer(g: Kaempfer): number {
  const { quer, kontakt, durchzug } = probe, s = g.schlag;
  if (g.phase === 'vorlauf') return spur(quer, g.zeit / s.vorlauf, 0, kontakt);
  if (g.phase === 'aktiv') return spur(quer, g.zeit / s.aktiv, kontakt, durchzug);
  if (g.phase === 'erholung') return spur(quer, g.zeit / s.erholung, durchzug);
  return 0;
}

/** Nach Geländeanpassung, vor PosenTraegheit.ende: Der Mixer bekommt nie die IK zurück.
 * Der Elternknoten übersetzt die seitliche Bewegung ins gedrehte Skelett. */
export function baueKlingenprobe(obj: Object3D) {
  const becken = obj.getObjectByName(RIG_MENSCH.becken);
  if (!becken?.parent) return;
  const beine = RIG_MENSCH.beine.flatMap(b => {
    const ober = obj.getObjectByName(b.ober), unter = obj.getObjectByName(b.unter);
    const fuss = obj.getObjectByName(b.fuss), ballen = b.ballen && obj.getObjectByName(b.ballen);
    if (!ober || !unter || !fuss || !ballen) return [];
    const bahn = b.fuss === 'foot_l' ? probe.links : probe.rechts;
    return [{ ober, unter, fuss, ballen, bahn, stand: new Vector3(), fest: false }];
  });
  const links = beine.find(b => b.bahn === probe.links);
  if (!links || beine.length !== 2) return;
  const vorn = new Vector3(), rechts = new Vector3(), ziel = new Vector3(), ort = new Vector3();
  const knoechel = Object.assign(new Vector3(), { t: 0 }), ballen = Object.assign(new Vector3(), { t: 0 });
  const sohle = sohlenpunkte(knoechel, ballen, FIGUR.gang.sohle);
  const antritt = new Vector3();
  let zuletzt: Kaempfer | undefined, schwung = -1;
  return (g: Kaempfer, clip: string, boden: (x: number, z: number) => number) => {
    if (clip !== 'Gegner_Hieb_B' || g.schlagLinie !== 'rechts' || g.schlag !== g.werte.schlag ||
      (g.phase !== 'vorlauf' && g.phase !== 'aktiv' && g.phase !== 'erholung')) return;
    const s = g.schlag, ein = GEGNERBILD.uebergang.angriff;
    const mischung = g.phase === 'vorlauf' ? anteil(g.zeit / ein)
      : g.phase === 'erholung' ? anteil((s.erholung - g.zeit) / ein) : 1;
    if (zuletzt !== g || schwung !== g.schwung) {
      for (const b of beine) b.fest = false;
      links.fuss.getWorldPosition(antritt);
      zuletzt = g; schwung = g.schwung;
    }
    const u = g.phase === 'vorlauf' ? anteil(g.zeit / s.vorlauf) : 1;
    const wechsel = GEGNERBILD.kampfbild.spannen;
    // schrittKaempfer trägt die Gruppe ab dem letzten Vorlaufdrittel vorwärts.
    // Diesen Weg aus dem Standfuß herausrechnen, sonst gleitet er beim Treffer.
    const schritt = s.schritt ?? 0;
    const zeit = g.phase === 'vorlauf' ? g.zeit - s.vorlauf : g.phase === 'aktiv' ? g.zeit : s.aktiv;
    const vor = schritt * anteil((zeit + s.vorlauf / 3) / (s.aktiv + s.vorlauf / 3));
    rechts.set(Math.cos(g.blick), 0, -Math.sin(g.blick));
    vorn.set(rechts.z, 0, -rechts.x);
    becken.getWorldPosition(ort).addScaledVector(rechts, klingenQuer(g));
    becken.position.copy(becken.parent!.worldToLocal(ort));
    for (const b of beine) {
      const { start, ende, hub, weg } = b.bahn;
      const t = b.bahn === probe.rechts ? u / wechsel : (u - wechsel) / (1 - wechsel);
      const w = spur(weg, t);
      b.fuss.getWorldPosition(knoechel);
      b.ballen.getWorldPosition(ballen);
      sohlenpunkte(knoechel, ballen, FIGUR.gang.sohle, sohle);
      ziel.set(g.x, 0, g.z).addScaledVector(rechts, ende[0]).addScaledVector(vorn, schritt - vor - ende[1]);
      // Das linke Bein trägt den Eintritt aus Stand oder Gang. Erst beim
      // Vorschritt löst es sich von seinem tatsächlichen Aufsetzpunkt.
      if (b === links) ziel.lerp(antritt, 1 - w);
      else ziel.lerp(ort.set(g.x, 0, g.z).addScaledVector(rechts, start[0]).addScaledVector(vorn, -start[1]), 1 - w);
      // Nach dem Aufsetzen den Ballen halten. Ein fester Knöchel lässt die Sohle
      // beim Nachdrehen wandern, besonders wenn eine Wand den Vorschritt kürzt.
      if (t < 1) b.fest = false;
      else {
        const dx = sohle.ballen.x - knoechel.x, dz = sohle.ballen.z - knoechel.z;
        if (b.fest) ziel.set(b.stand.x - dx, 0, b.stand.z - dz);
        else { b.stand.set(ziel.x + dx, 0, ziel.z + dz); b.fest = true; }
      }
      // Nur den horizontalen Anschluss mischen. Die Knöchel der Kettenpose
      // liegen auf m-bauer höher als auf dem Skelett der Clipbank.
      if (g.phase === 'erholung' || b.bahn === probe.rechts) ziel.lerp(knoechel, 1 - mischung);
      const punkt = sohle.ballen.y < sohle.ferse.y ? sohle.ballen : sohle.ferse;
      ziel.y = boden(ziel.x + punkt.x - knoechel.x, ziel.z + punkt.z - knoechel.z) + knoechel.y - punkt.y + spur(hub, t);
      zweiKnochen(b.ober, b.unter, b.fuss, ziel, vorn);
      // Bei gekürztem Vorschritt kann nach der großen Kniekorrektur ein Rest
      // bleiben. Nur außerhalb der Sohlen-Toleranz nochmals zum selben Ziel.
      if (b.fuss.getWorldPosition(ort).distanceTo(ziel) > FIGUR.gang.sohle.toleranz) {
        zweiKnochen(b.ober, b.unter, b.fuss, ziel, vorn);
      }
    }
  };
}
