/**
 * D763/D764: Tiere mit Gelenken in Welt und Kampf. Eine Instanz führt Clips und Bodenlage; Geometrie und Material teilen sich
 * alle Tiere einer Art. Der Gang folgt dem zurückgelegten Weg, nicht der Uhr — deshalb rutschen die Füsse bei keinem Tempo.
 */
import { AnimationMixer, Group, Mesh, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import { clone as klonSkelett } from 'three/addons/utils/SkeletonUtils.js';

/** D840: `?tierfein=1` zeigt die Tiere mit gebackenen Karten (`tools/tiere/*fein.mjs`). Vorgabe wird das erst nach Bildabnahme. */
export const TIERFEIN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tierfein') === '1';

export interface Gelenkart {
  name: string;
  datei: string;
  /** Netze der Nahstufe ohne Befall; dazu gehören `<erstes>_fern`, `Befall` und `Befall_fern`. */
  koerper: readonly string[];
  /** Meter Weg je Umlauf des Schritts. */
  schritt: number;
  /** Ab diesem Tempo (m/s) läuft das Tier mit eigenem Clip und eigener Weite. */
  lauf?: { clip: string; ab: number; weite: number };
  /** D841: Clip, in dem ein befallenes Tier steht. Geheilt richtet es sich auf (`Idle`). */
  lauer?: string;
  /** Halbe Standlänge und -breite zwischen den Füssen, für die Lage am Hang. */
  stand: { lang: number; breit: number };
  /** Abstand in Metern, ab dem die Fernstufe genügt. */
  fernAb: number;
}
export interface Tierlage { x: number; y: number; z: number; kurs: number }
type Vorlage = { scene: Object3D; animations: readonly AnimationClip[] };
const NEIGUNG_MAX = .6;
const BLENDE = .18;

export function baueGelenktier(art: Gelenkart, vorlage: Vorlage, hoeheAn: (x: number, z: number) => number, befallen = true) {
  const objekt = new Group(), modell = klonSkelett(vorlage.scene);
  objekt.name = art.name; objekt.rotation.order = 'YXZ'; objekt.add(modell);
  const teile: Record<string, Object3D> = {};
  modell.traverse(o => {
    if (!(o instanceof Mesh)) return;
    // Fellkarten werfen keinen Schatten; die Kontur im Schatten trägt der Körper darunter.
    o.castShadow = o.name !== 'Haare'; o.receiveShadow = true; o.frustumCulled = false;
    teile[o.name] = o;
  });
  const weit = art.koerper[0] + '_fern';
  for (const n of [...art.koerper, 'Befall', weit, 'Befall_fern']) if (!teile[n]) throw new Error(`Netz fehlt (${art.name}): ${n}`);
  let krank = befallen, fern = false;
  const zeige = () => {
    for (const n of art.koerper) teile[n].visible = !fern;
    teile[weit].visible = fern;
    teile.Befall.visible = krank && !fern; teile.Befall_fern.visible = krank && fern;
  };
  zeige();
  const mixer = new AnimationMixer(modell), aktionen = new Map<string, AnimationAction>();
  for (const c of vorlage.animations) {
    const a = mixer.clipAction(c); a.play(); a.weight = 0; a.paused = true; aktionen.set(c.name, a);
  }
  for (const n of ['Idle', 'Walk', 'Attack', 'Idle_HitReact_Left', 'Idle_HitReact_Right', 'Death', ...(art.lauf ? [art.lauf.clip] : []), ...(art.lauer ? [art.lauer] : [])]) if (!aktionen.has(n)) throw new Error(`Clip fehlt (${art.name}): ${n}`);
  let phase = 0, uhr = 0, tempo = 0, rennt = false, nick = 0, roll = 0, neu = true;
  const zuvor = { x: 0, z: 0 };
  return {
    objekt,
    setzeBefall(an: boolean) { if (an !== krank) { krank = an; zeige(); } },
    /** Abstand zur Kamera in Metern. Der Übergang hat zwei Meter Spiel, damit er an der Grenze nicht flackert. */
    setzeAbstand(d: number) { const f = d > (fern ? art.fernAb - 2 : art.fernAb); if (f !== fern) { fern = f; zeige(); } },
    /** `tat` mit `zeit` in Anteilen des Clips führt der Kampf; ohne Angabe entscheidet der Weg zwischen Stehen und Gehen. */
    zeichne(l: Readonly<Tierlage>, dt: number, tat?: string, zeit = 0, skala = 1) {
      const weg = neu ? 0 : Math.hypot(l.x - zuvor.x, l.z - zuvor.z), sprung = weg > .5;
      zuvor.x = l.x; zuvor.z = l.z; uhr += dt;
      const geht = !sprung && dt > 0 && weg / dt > .05;
      // Geglättetes Tempo und Spiel an der Schwelle, sonst wechselt die Gangart im Takt der Bildzeit.
      if (!sprung && dt > 0) tempo += (weg / dt - tempo) * Math.min(1, dt * 8);
      if (art.lauf) rennt = tempo > art.lauf.ab * (rennt ? .85 : 1);
      if (!sprung) phase = (phase + weg / ((rennt ? art.lauf!.weite : art.schritt) * skala)) % 1;
      const ziel = tat ?? (geht ? rennt ? art.lauf!.clip : 'Walk' : krank && art.lauer ? art.lauer : 'Idle');
      // Eine Tat des Kampfes wirkt sofort nach ihrer Uhr, nur das Gewicht blendet.
      const schritt = neu ? 1 : Math.min(1, dt / BLENDE);
      let summe = 0;
      for (const [name, a] of aktionen) { a.weight += Math.sign((name === ziel ? 1 : 0) - a.weight) * Math.min(schritt, Math.abs((name === ziel ? 1 : 0) - a.weight)); summe += a.weight; }
      for (const [name, a] of aktionen) {
        a.setEffectiveWeight(a.weight / summe);
        const dauer = a.getClip().duration;
        if (name === 'Walk' || name === art.lauf?.clip) a.time = phase * dauer;
        else if (name === 'Idle' || name === art.lauer) a.time = uhr % dauer;
        else if (name === tat) a.time = Math.min(.9999, Math.max(0, zeit)) * dauer;
      }
      mixer.update(0);
      const s = Math.sin(l.kurs), c = Math.cos(l.kurs), h = (v: number, r: number) => hoeheAn(l.x - s * v + c * r, l.z - c * v - s * r);
      const vorn = h(art.stand.lang, 0), hinten = h(-art.stand.lang, 0), rechts = h(0, art.stand.breit), links = h(0, -art.stand.breit);
      const grenze = (w: number) => Math.max(-NEIGUNG_MAX, Math.min(NEIGUNG_MAX, w)), glatt = neu || sprung ? 1 : Math.min(1, dt * 10);
      nick += (grenze(Math.atan2(vorn - hinten, 2 * art.stand.lang)) - nick) * glatt; roll += (grenze(Math.atan2(rechts - links, 2 * art.stand.breit)) - roll) * glatt;
      objekt.position.set(l.x, (vorn + hinten + rechts + links) / 4, l.z); objekt.rotation.set(nick, l.kurs, roll);
      objekt.scale.setScalar(skala);
      neu = false;
    },
    loese() { mixer.stopAllAction(); mixer.uncacheRoot(modell); objekt.removeFromParent(); },
  };
}
