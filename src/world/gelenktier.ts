/**
 * D763/D764: Tiere mit Gelenken in Welt und Kampf. Eine Instanz führt Clips und Bodenlage; Geometrie und Material teilen sich
 * alle Tiere einer Art. Der Gang folgt dem zurückgelegten Weg, nicht der Uhr — deshalb rutschen die Füsse bei keinem Tempo.
 */
import { AnimationMixer, Group, Mesh, Quaternion, SkinnedMesh, Vector3, type Skeleton, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import { clone as klonSkelett } from 'three/addons/utils/SkeletonUtils.js';
import { befallSchwund, brichBefall } from './befallschwund.js';
import { beschmutze, type Schmutzmass } from './fellschmutz.js';
import { ziehHaare } from './haarzug.js';
import { fusswechsel, type Auftritt } from '../spiel/fussspuren.js';
import { bauePfotenhalt, type Lauf } from './pfotenhalt.js';
import tierbiegung from '../../content/tierbiegung.json' with { type: 'json' };
import { baueBiegung, type Biegewerte } from './tierbogen.js';
import { legeBiegung, type Biegeknochen } from './tierbiegung.js';
import { baueGangprobe, KRALLENFREI, type Gangprobe } from './gangprobe.js';
import type { baueWolfkontakt } from './wolfkontakt.js';
import { baueUmsehen } from './tierblick.js';
import type { Spiegel } from './tierwasser.js';

/** D1815: Biegen in die Kurve und eigene Bodenhöhe je Fuß, Vorgabe aus. */
export const TIERGANG_AN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tiergang') === '1';
/** D1815: So weit darf ein Fuß über oder unter der gemittelten Fläche stehen, in Metern bei Skala 1. */
const STUFE = .22;
/** D840: `?tierfein=1` zeigt die Tiere mit gebackenen Karten (`tools/tiere/*fein.mjs`). Vorgabe wird das erst nach Bildabnahme. */
export const TIERFEIN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tierfein') === '1';

/** Eine Gangart gilt ab `ab` m/s; `weite` ist der Weg je Umlauf des Clips in Metern.
 *  D852 `streck`: Zwischen `von` und `bis` m/s mischt sie sich in einen Clip mit gleicher Fussfolge und grösserer Weite. Schneller heisst dann weiter springen, nicht öfter. */
export interface Gangart { clip: string; ab: number; weite: number; streck?: { clip: string; weite: number; von: number; bis: number } }
export interface Gelenkart {
  /** D953: Datei mit Clips, die gleichnamige aus `datei` ersetzen. */
  clips?: string;
  /** Fußgelenke eines Modells ohne Pfotenhalt, Höhe in Standlage einschließlich Toleranz. */
  auflage?: { namen: string[]; stand: number };
  name: string;
  datei: string;
  /** Netze der Nahstufe ohne Befall; dazu gehören `<erstes>_fern`, `Befall` und `Befall_fern`. */
  koerper: readonly string[];
  /** Meter Weg je Umlauf des Schritts. */
  schritt: number;
  /** D1057: Stützfenster des ausgelieferten Walk-Clips, nur zur Gangprobe. */
  schrittKontakt?: { stand: number; start: Record<string, number> };
  /** Nur die Gangprobe am passenden Nahnetz kennt die Sohlenflächen. */
  sohlen?: typeof baueWolfkontakt;
  /** Ab diesem Tempo (m/s) läuft das Tier mit eigenem Clip und eigener Weite. */
  lauf?: Gangart;
  /** D845: Eigene Gangarten für befallene und gesunde Tiere, aufsteigend nach Tempo, dazu der Rückwärtsgang. Ersetzt `schritt` und `lauf`. */
  gaenge?: { krank: readonly Gangart[]; gesund: readonly Gangart[]; rueck: Gangart };
  /** D845: Clips für geducktes Stehen vor jemandem und für das Schütteln nach der Reinigung. */
  scheu?: string; erwacht?: string;
  /** D845: Nase am Boden: im Schritt ein Clip mit derselben Fussfolge, im Stehen der Ausschnitt eines Clips um `mitte` Sekunden
   *  (zu 80 %, denn beim Trinken liegt die Schnauze unter dem Boden, auf dem es steht). */
  spur?: { geht: string; steht: string; mitte: number };
  /** D857: Hinsetzen. Der Clip läuft einmal bis `ab` Sekunden, von da an im Kreis. */
  sitz?: { clip: string; ab: number };
  /** D845: Gelenke, die Kopf und Ohren tragen, von hinten nach vorn. Ohne sie kein Blick und kein Umsehen. */
  hals?: readonly string[];
  /** D845: Läufe, deren Pfoten am Boden ihren Ort halten. */
  laeufe?: readonly Lauf[];
  /** D1815: Gelenke, die sich in die Kurve biegen. Werte je Art in `content/tierbiegung.json`. */
  biegt?: Biegeknochen;
  /** D1815: Die Datei hat nur Stehen und Gehen; im Kampf führt `Kampfplatz.tsx` die Art selbst. */
  ohneKampf?: true;
  /** D1005: Eingriff in die Stoffe der geladenen Datei, einmal vor dem ersten Bild. */
  stoff?: (vorlage: Object3D) => void;
  /** D1052: Schlamm am befallenen Tier; beim Reinigen fällt er mit dem Befall ab. */
  schmutz?: Schmutzmass;
  /** D1310: Schwimmen, wo das Wasser tiefer ist als `ab`; so tief liegt der Bauch unter dem Spiegel. Bei Skala 1, `weite` je Umlauf. */
  schwimmt?: { clip: string; weite: number; ab: number; tiefgang: number };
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
/** Umläufe des Schwimmclips je Sekunde, wenn das Tier auf der Stelle bleibt. */
const TREIBEN = .22;
/** Unter diesem Tempo macht ein gesundes Tier kürzere Schritte statt langsamerer; so steht es beim Anhalten schon fast. */
const VOLLER_SCHRITT = .9;
/** Ab diesem Tempo (m/s) gilt ein Ortswechsel als Umsetzen. Eine feste Strecke hielte den Galopp bei langsamen Bildern für einen Sprung. */
const SPRUNGTEMPO = 16;
/** So weit dreht es den Kopf zur Seite, hebt und senkt ihn (Bogenmass). */
const BLICK = { gier: 1.15, hoch: .4, tief: .5 };
const OBEN = new Vector3(0, 1, 0), achse = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion();
const klemme = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

let zaehler = 0;

/** Zwei Meter Spiel an der Grenze, damit die Stufe nicht flackert. */
const istFern = (d: number, fern: boolean, ab: number) => d > (fern ? ab - 2 : ab);
/**
 * D853: Nah- und Fernstufe für ein Tier, das nicht über `baueGelenktier` läuft (Kampfplatz). `d` ist der Abstand zur Kamera;
 * mit `halten` bleibt die Stufe, wie sie ist: Kein Netz wechselt, während das Tier ausholt, zubeisst oder am Boden liegt.
 */
export function baueStufen(art: Gelenkart, wurzel: Object3D) {
  const finde = (n: string) => { const o = wurzel.getObjectByName(n); if (!o) throw new Error(`Netz fehlt (${art.name}): ${n}`); return o; };
  const nah = art.koerper.map(finde), weit = finde(art.koerper[0] + '_fern'), befall = finde('Befall'), befallWeit = finde('Befall_fern');
  let fern = false;
  const schlamm = art.schmutz ? beschmutze(wurzel, art.schmutz, 1, false) : null;   // Der Kampfplatz gibt jedem Tier schon ein eigenes Material.
  return (d: number, halten: boolean, krank: boolean) => {
    schlamm?.setze(krank ? 1 : 0);
    if (!halten) fern = istFern(d, fern, art.fernAb);
    for (const o of nah) o.visible = !fern;
    weit.visible = fern; befall.visible = krank && !fern; befallWeit.visible = krank && fern;
    return fern;
  };
}

/**
 * D858: `SkeletonUtils.clone` gibt jedem Netz ein eigenes Skelett mit eigener Knochentextur, der Wolf trägt sechs gleiche. Netze ohne
 * Schatten (Haarkarten) laden ihre erst mitten im Hauptbild hoch. Gleiche Knochen und Bindung teilen sich deshalb ein Skelett; am Bild ändert das nichts.
 */
export function teileSkelett(wurzel: Object3D) {
  const eins: Skeleton[] = [];
  wurzel.traverse(o => {
    if (!(o instanceof SkinnedMesh)) return;
    const s = o.skeleton, gleich = eins.find(e => e.bones.length === s.bones.length && e.bones.every((b, i) => b === s.bones[i] && e.boneInverses[i].equals(s.boneInverses[i])));
    if (gleich) o.skeleton = gleich; else eins.push(s);
  });
  return eins.length;
}

export function baueGelenktier(art: Gelenkart, vorlage: Vorlage, hoeheAn: (x: number, z: number) => number, befallen = true, tiergangAn = TIERGANG_AN) {
  ziehHaare(vorlage.scene); art.stoff?.(vorlage.scene);
  const objekt = new Group(), modell = klonSkelett(vorlage.scene);
  objekt.name = art.name; objekt.rotation.order = 'YXZ'; objekt.add(modell); teileSkelett(modell);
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
  const schlamm = art.schmutz ? beschmutze(modell, art.schmutz, krank ? 1 : 0) : null;
  const zeige = () => {
    for (const n of art.koerper) teile[n].visible = !fern;
    teile[weit].visible = fern;
    teile.Befall.visible = krank && !fern; teile.Befall_fern.visible = krank && fern;
  };
  zeige();
  // Zerlegt wird beim Laden (rund 20 ms je Vorlage), nicht mitten im Spiel.
  if (art.erwacht && befallen) brichBefall((teile.Befall as Mesh).geometry);
  const mixer = new AnimationMixer(modell), aktionen = new Map<string, AnimationAction>();
  for (const c of vorlage.animations) {
    const a = mixer.clipAction(c); a.play(); a.weight = 0; a.paused = true; aktionen.set(c.name, a);
  }
  const einfach: Gangart[] = [{ clip: 'Walk', ab: 0, weite: art.schritt }, ...(art.lauf ? [art.lauf] : [])], G = art.gaenge ?? { krank: einfach, gesund: einfach, rueck: null };
  const gangclips = new Set([...G.krank, ...G.gesund, ...(G.rueck ? [G.rueck] : []), ...(art.schwimmt ? [{ ...art.schwimmt, ab: 0 } as Gangart] : [])].flatMap(g => (g.streck ? [g.clip, g.streck.clip] : [g.clip])));
  for (const n of ['Idle', ...(art.ohneKampf ? [] : ['Attack', 'Idle_HitReact_Left', 'Idle_HitReact_Right', 'Death']), ...gangclips, ...[art.lauer, art.scheu, art.erwacht, art.spur?.geht, art.spur?.steht, art.sitz?.clip].filter(n => n !== undefined)]) if (!aktionen.has(n)) throw new Error(`Clip fehlt (${art.name}): ${n}`);
  let phase = 0, uhr = 0, tempo = 0, stufe = 0, scheu = false, rueckwaerts = false, nick = 0, roll = 0, neu = true, zuletzt = '';
  // Stehclip von aussen (`AmWasser`), Blickziel, Verwandlung nach der Reinigung.
  let stand: string | null = null, standAb = 0, ort: { x: number; y?: number; z: number } | null = null, wandel = -1, schwund: ReturnType<typeof befallSchwund> | null = null;
  let spiegelAn: Spiegel | null = null, schwimmt = false, pegel = 0, nass = false, trag = 0, pegelAb = 0;
  const hals = (art.hals ?? []).map(n => { const o = modell.getObjectByName(n); if (!o) throw new Error(`Gelenk fehlt (${art.name}): ${n}`); return { o, ruhe: o.quaternion.clone() }; });
  const pfoten = art.laeufe ? bauePfotenhalt(objekt, art.laeufe, tiergangAn) : null;
  const biegewerte = (tierbiegung.arten as Record<string, Biegewerte>)[art.name], bogen = tiergangAn && art.biegt && biegewerte ? baueBiegung(biegewerte) : null, biegung = bogen ? legeBiegung(modell, art.biegt!) : null; let fuehrt = 1; const fusshoehe = [0, 0, 0, 0];
  const umsehen = baueUmsehen(Math.imul(++zaehler, 0x9e3779b1)), kopf = { gier: 0, nick: 0, nase: 0 };
  const zielwert = new Map<string, number>();
  /** Dreht den Hals im Raum des Tiers: erst nicken, dann gieren, verteilt auf alle Halsgelenke. */
  const drehe = () => {
    let gier = 0;
    hals.forEach(({ o }, i) => {
      const t = i ? 1 / hals.length + .02 : 1 / hals.length - .02 * (hals.length - 1), g = kopf.gier * t; gier += g;
      // Beim Schnuppern zuckt die Schnauze gut viermal je Sekunde.
      const n = kopf.nick * t + (i === hals.length - 1 ? kopf.nase * .035 * Math.sin(uhr * 27) : 0);
      qa.identity(); for (let e = o.parent; e && e !== modell; e = e.parent) qa.premultiply(e.quaternion);
      qb.setFromAxisAngle(achse.set(Math.cos(gier), 0, -Math.sin(gier)), n).multiply(qc.setFromAxisAngle(OBEN, g));
      o.quaternion.premultiply(qb.multiply(qa)).premultiply(qa.invert());
    });
  };
  const zuvor = { x: 0, z: 0 };
  let messung: ReturnType<typeof baueGangprobe> | undefined;
  let sohlen: ReturnType<typeof baueWolfkontakt> | undefined;
  const tier = {
    objekt,
    pruefeGang(modus: Gangprobe, krallenfrei = KRALLENFREI) {
      const namen = art.laeufe?.map(l => l.pfote) ?? art.auflage?.namen;
      const rumpf = modell.getObjectByName('Body') ?? modell.getObjectByName('Becken');
      if (!rumpf || !namen?.length) return;
      if (art.laeufe) sohlen = art.sohlen?.(objekt, art.laeufe, hoeheAn,
        modus === '1' && krallenfrei && art.schrittKontakt
          ? { vorlage: vorlage.scene, clip: aktionen.get('Walk')!.getClip(), start: art.schrittKontakt.start }
          : undefined);
      return messung = baueGangprobe(objekt, rumpf, namen.map(n => modell.getObjectByName(n)!), aktionen, modus);
    },
    /** D1450: Nur die laufenden Welttiere hängen einen Empfänger an, nie Vorlauf oder Kampftiere. */
    spur(auftritt: Auftritt) {
      const namen = art.laeufe?.map(l => l.pfote) ?? art.auflage?.namen ?? [];
      const fuesse = namen.map(n => objekt.getObjectByName(n)!);
      const wechsel = fusswechsel(), ort = new Vector3(), lokal = new Vector3();
      return (geht: boolean, kurs: number, skala: number) => {
        if (!geht || schwimmt || fern) { wechsel.loese(); return; }
        for (let i = 0; i < fuesse.length; i++) {
          const fuss = fuesse[i];
          const steht = pfoten ? pfoten.steht(i) : objekt.worldToLocal(fuss.getWorldPosition(lokal)).y <= art.auflage!.stand;
          if (!wechsel.aufgesetzt(i, steht)) continue;
          fuss.getWorldPosition(ort);
          auftritt(ort.x, ort.z, kurs, Math.sign(objekt.worldToLocal(lokal.copy(ort)).x), skala);
        }
      };
    },
    /** D845: Fällt der Befall während des Spiels weg, schüttelt sich das Tier und verliert ihn dabei; ein schon geheiltes Tier erscheint gleich ohne. */
    setzeBefall(an: boolean) {
      if (an === krank) return;
      krank = an; schwund?.loese(); schwund = null; wandel = !an && !neu && art.erwacht ? 0 : -1;
      if (wandel < 0) { zeige(); schlamm?.setze(krank ? 1 : 0); }
    },
    /** D845: Clip, in dem ein gesundes Tier steht, etwa `AmWasser`. Beginnt beim Setzen von vorn. */
    setzeStand(clip: string | null) { if (clip !== stand) { if (clip && !aktionen.has(clip)) throw new Error(`Clip fehlt (${art.name}): ${clip}`); stand = clip; standAb = uhr; } },
    /** D845: Wohin es schaut (Weltkoordinaten), auch im Gehen. `null` überlässt es sich selbst. */
    setzeBlick(ziel: { x: number; y?: number; z: number } | null) { ort = ziel; },
    /** D844: Geduckt stehen, auch geheilt (vor jemandem, den das Tier scheut). Ohne eigenen Clip bleibt es beim Stehen. */
    setzeScheu(an: boolean) { scheu = an; },
    /** D1310: Höhe des Wassers an einem Ort, an Land `undefined`. Wirkt nur bei Arten, die schwimmen. */
    setzeWasser(f: Spiegel | null) { if (f) spiegelAn = f; else { spiegelAn = null; nass = false; trag = 0; } },
    /** Abstand zur Kamera in Metern. Der Übergang hat zwei Meter Spiel, damit er an der Grenze nicht flackert. */
    setzeAbstand(d: number) { const f = istFern(d, fern, art.fernAb); if (f !== fern) { fern = f; zeige(); } },
    /** `tat` mit `zeit` in Anteilen des Clips führt der Kampf; ohne Angabe entscheidet der Weg zwischen Stehen und Gehen. */
    zeichne(l: Readonly<Tierlage>, dt: number, tat?: string, zeit = 0, skala = 1, spur?: (geht: boolean, kurs: number, skala: number) => void) {
      if (tat && !aktionen.has(tat)) tat = undefined;
      const weg = neu ? 0 : Math.hypot(l.x - zuvor.x, l.z - zuvor.z), sprung = weg > Math.max(.5, SPRUNGTEMPO * dt);
      // D844: Geht es gegen seine Blickrichtung, laufen die Läufe rückwärts.
      const zurueck = (l.x - zuvor.x) * Math.sin(l.kurs) + (l.z - zuvor.z) * Math.cos(l.kurs) > weg * .5;
      zuvor.x = l.x; zuvor.z = l.z; uhr += dt;
      const geht = !sprung && dt > 0 && weg / dt > .05;
      // Geglättetes Tempo und Spiel an der Schwelle, sonst wechselt die Gangart im Takt der Bildzeit.
      if (!sprung && dt > 0) tempo += (weg / dt - tempo) * Math.min(1, dt * 8);
      // D1310: Wo es ihn trägt, schwimmt er. Ein Zehntel Spiel an der Grenze; wer im Wasser steht, hält sich mit ruhigen Schlägen.
      // Eine Abfrage kostet rund 10 µs: im Wasser eine je Bild, an Land fünfmal je Sekunde, auch ein Stück voraus und zurück.
      const S = art.schwimmt;
      if (S && spiegelAn && (nass || sprung || neu || uhr >= pegelAb)) {
        pegelAb = uhr + .2; const v = art.stand.lang * skala, vx = Math.sin(l.kurs) * v, vz = Math.cos(l.kurs) * v;
        const w = spiegelAn(l.x, l.z) ?? spiegelAn(l.x - vx, l.z - vz) ?? spiegelAn(l.x + vx, l.z + vz); nass = w !== undefined; if (w !== undefined) pegel = w;
      }
      // Am Bachrand beginnt das Wasser gleich tief: Der Auftrieb kommt und geht deshalb über 0,4 s.
      trag = neu || sprung ? +nass : klemme(trag + (nass ? dt : -dt) / .4, 0, 1);
      schwimmt = !!S && !tat && nass && pegel - hoeheAn(l.x, l.z) > S.ab * skala * (schwimmt ? .9 : 1);
      const reihe = krank ? G.krank : G.gesund, nachHinten = geht && zurueck && !!G.rueck;
      stufe = zurueck ? 0 : reihe.reduce((s, g, i) => (tempo > g.ab * (stufe >= i ? .85 : 1) ? i : s), 0);
      const gang = schwimmt ? { ...S!, streck: undefined } : nachHinten ? G.rueck! : reihe[stufe], kurz = !schwimmt && art.gaenge && !krank && !stufe && !nachHinten ? klemme(tempo / VOLLER_SCHRITT, .3, 1) : 1;
      const st = gang.streck, weit = st ? klemme((tempo - st.von) / (st.bis - st.von), 0, 1) : 0, weite = st ? gang.weite + (st.weite - gang.weite) * weit : gang.weite;
      const rigprobe = !!messung && messung.modus !== 'vergleich';
      const antritt = rigprobe && zuletzt === 'Idle' && phase === 0 && !zurueck;
      // Der Rückwärtsgang beginnt immer mit demselben Lauf und endet nach einem Umlauf in der Ausgangsstellung.
      if (nachHinten && !rueckwaerts && geht) phase = 0; if (geht) rueckwaerts = nachHinten;
      if (!geht && scheu) rueckwaerts = false;
      if (!sprung) phase = (phase + 1 + (zurueck && !nachHinten ? -1 : 1) * (weg / (weite * kurz * skala)) % 1) % 1;
      if (schwimmt && !geht) phase = (phase + dt * TREIBEN) % 1;
      if (wandel >= 0) {
        const dauer = aktionen.get(art.erwacht!)!.getClip().duration; wandel += dt; const u = wandel / dauer;
        if (!fern && u > .2) (schwund ??= befallSchwund(teile.Befall as Mesh, hoeheAn)).setze(1 - klemme((u - .2) / .6, 0, 1));
        schlamm?.setze(1 - klemme((u - .2) / .6, 0, 1));
        if (u >= 1) { wandel = -1; schwund?.setze(0); zeige(); }
      }
      // Die Brocken fallen und liegen in Weltmassen; das Tier geht weiter, sie bleiben zurück.
      if (schwund && !schwund.schritt(dt)) { schwund.loese(); schwund = null; }
      const steht = scheu && art.scheu ? art.scheu : (krank || scheu) && art.lauer ? art.lauer : wandel >= 0 ? art.erwacht! : stand ?? 'Idle';
      const ziel = tat ?? (geht || schwimmt ? gang.clip : steht);
      // Kommt es aus einer anderen Bewegung zurück, setzt es sich neu hin oder beugt sich neu zum Wasser.
      if (ziel === stand && zuletzt !== stand) standAb = uhr; zuletzt = ziel;
      zielwert.clear(); zielwert.set(ziel, 1); if (!tat && geht && kurz < 1) { zielwert.set(ziel, kurz); zielwert.set('Idle', 1 - kurz); }
      if (!tat && geht && st && weit) { zielwert.set(ziel, 1 - weit); zielwert.set(st.clip, weit); }
      if (!tat && art.spur && kopf.nase > .01) for (const [von, nach, tief] of [[art.gaenge?.gesund[0].clip, art.spur.geht, 1], ['Idle', art.spur.steht, .8]] as const) { const w = von && zielwert.get(von); if (von && w && nach !== stand) { zielwert.set(von, w * (1 - kopf.nase * tief)); zielwert.set(nach, w * kopf.nase * tief); } }
      // Eine Tat des Kampfes wirkt sofort nach ihrer Uhr, nur das Gewicht blendet.
      // Aus dem Sitzen steht es in einer halben Sekunde auf.
      const auf = !tat && !!art.sitz && ziel !== art.sitz.clip && aktionen.get(art.sitz.clip)!.weight > 0;
      const schritt = neu ? 1 : Math.min(1, dt / (auf ? .5 : art.gaenge && !tat ? .25 : BLENDE));
      let summe = 0;
      for (const [name, a] of aktionen) { const soll = zielwert.get(name) ?? 0; a.weight += Math.sign(soll - a.weight) * Math.min(schritt, Math.abs(soll - a.weight)); summe += a.weight; }
      for (const [name, a] of aktionen) {
        a.setEffectiveWeight(a.weight / summe);
        const dauer = a.getClip().duration;
        if (name === tat) a.time = Math.min(.9999, Math.max(0, zeit)) * dauer;
        else if (gangclips.has(name) || name === art.spur?.geht) a.time = phase * dauer;
        else if (name === art.erwacht) { if (wandel >= 0) a.time = Math.min(.9999, wandel / dauer) * dauer; }
        else if (name === stand) { const u = uhr - standAb, ab = name === art.sitz?.clip ? art.sitz.ab : 0; a.time = u < ab ? u : ab + (u - ab) % (dauer - ab); }
        else if (name === art.spur?.steht) a.time = art.spur.mitte + 1.6 * Math.sin(uhr * .6);
        else if (name === 'Idle' || name === art.lauer || name === art.scheu) a.time = uhr % dauer;
      }
      // Der Mischer schreibt nur, was sich geändert hat: Den Hals erst auf seinen Stand ohne Blick zurücksetzen.
      pfoten?.zuruck(); biegung?.zuruck();
      for (const g of hals) g.o.quaternion.copy(g.ruhe);
      mixer.update(0);
      if (hals.length) {
        for (const g of hals) g.ruhe.copy(g.o.quaternion);
        let gier = 0, neig = 0, nase = 0;
        if (tat) { /* Im Kampf führt der Clip den Kopf. */ }
        else if (ort) {
          const dx = ort.x - l.x, dz = ort.z - l.z, d = Math.hypot(dx, dz), w = Math.atan2(-dx, -dz) - l.kurs;
          if (d > .3) { gier = klemme(Math.atan2(Math.sin(w), Math.cos(w)), -BLICK.gier, BLICK.gier); if (ort.y !== undefined) neig = klemme(Math.atan2(ort.y - l.y - .75 * skala, d), -BLICK.tief, BLICK.hoch); }
        } else if (!krank && !scheu && wandel < 0 && (geht || ziel === 'Idle' || ziel === art.sitz?.clip)) { const u = umsehen.schau(dt, stufe === 0); gier = u.gier; neig = u.nick; nase = ziel === art.sitz?.clip ? 0 : u.nase; }
        // Krank dreht der Kopf mit fester Geschwindigkeit, gesund schnell an und weich aus.
        const folge = (ist: number, soll: number, rate: number) => (neu ? soll : krank ? ist + klemme(soll - ist, -1.6 * dt, 1.6 * dt) : ist + klemme((soll - ist) * Math.min(1, dt * rate), -4 * dt, 4 * dt));
        kopf.gier = folge(kopf.gier, gier, 6); kopf.nick = folge(kopf.nick, neig, 6); kopf.nase = folge(kopf.nase, nase, 3.2);
        if (Math.abs(kopf.gier) + Math.abs(kopf.nick) + kopf.nase > .002) drehe();
      }
      if (bogen) {
        // Im Angriff, beim Aufschrecken und im Tod führt der Clip den ganzen Leib.
        if (neu || sprung) bogen.ruhe(); fuehrt = neu ? 1 : klemme(fuehrt + (tat ? -dt : dt) / .2, 0, 1);
        biegung!.biege(bogen.schritt(l.kurs, (zurueck ? -weg : weg) / skala, dt), fuehrt * fuehrt * (3 - 2 * fuehrt));
      }
      const s = Math.sin(l.kurs), c = Math.cos(l.kurs), h = (v: number, r: number) => {
        // Am Ufer watet er, bis ihn das Wasser hebt.
        const y = hoeheAn(l.x - s * v + c * r, l.z - c * v - s * r); return S && trag ? y + Math.max(0, pegel - S.tiefgang * skala - y) * trag : y;
      };
      const vorn = h(art.stand.lang, 0), hinten = h(-art.stand.lang, 0), rechts = h(0, art.stand.breit), links = h(0, -art.stand.breit);
      const grenze = (w: number) => Math.max(-NEIGUNG_MAX, Math.min(NEIGUNG_MAX, w)), glatt = neu || sprung ? 1 : Math.min(1, dt * 10);
      nick += (grenze(Math.atan2(vorn - hinten, 2 * art.stand.lang)) - nick) * glatt; roll += (grenze(Math.atan2(rechts - links, 2 * art.stand.breit)) - roll) * glatt;
      objekt.position.set(l.x, (vorn + hinten + rechts + links) / 4, l.z); objekt.rotation.set(nick, l.kurs, roll);
      objekt.scale.setScalar(skala);
      const messen = messung && !fern && !schwimmt && !tat && !sprung ? messung : undefined;
      messen?.vorher();
      const kontakt = messen && geht && ziel === 'Walk' && art.schrittKontakt;
      const stuetze = kontakt ? art.laeufe?.map(l => (phase - kontakt.start[l.pfote] + 1) % 1 < kontakt.stand) : undefined;
      const halten = !schwimmt && !tat && !sprung && !neu && !fern;
      // Vor dem ersten IK-Eingriff. Keine Übernahme aus Mischbildern.
      const hub = kontakt && sohlen?.cliphub && aktionen.get('Walk')!.getEffectiveWeight() === 1
        ? sohlen.cliphub() : undefined;
      pfoten?.halte(dt, geht, halten, skala, halten, rigprobe && kontakt && stuetze
        ? { stuetze, phase, antritt, start: kontakt.start, stand: kontakt.stand } : undefined);
      // D1815: Der Leib liegt auf der gemittelten Fläche, jeder Fuß auf seinem eigenen Boden. Ein stehender Fuß liegt genau auf, ein fliegender gleitet zur nächsten Höhe.
      if (bogen && pfoten && halten) art.laeufe!.forEach((lauf, i) => {
        objekt.getObjectByName(lauf.pfote)!.getWorldPosition(achse); const boden = hoeheAn(achse.x, achse.z); objekt.worldToLocal(achse); achse.y = 0; objekt.localToWorld(achse);
        const soll = klemme(boden - achse.y, -STUFE * skala, STUFE * skala); fusshoehe[i] += (soll - fusshoehe[i]) * (neu ? 1 : 1 - Math.exp(-dt * (pfoten.steht(i) ? 30 : 12)));
        if (Math.abs(fusshoehe[i]) > .002) pfoten.setzeHoehe(i, fusshoehe[i]);
      });
      // Auch die Rückblende vom Walk bis in Idle prüfen. Keine Übernahme
      // eines Kontaktpunkts über Fernstufe, Sprung oder Gangwechsel.
      const netz = sohlen && pfoten && messen && (ziel === 'Walk' || ziel === 'Idle')
        ? sohlen.bild(pfoten, dt, stuetze, halten ? messen.modus : 'vergleich', phase, kontakt || undefined, hub) : undefined;
      if (!netz) sohlen?.pause();
      if (messen) {
        // Clipstütze unabhängig vom Nachsetzen auswerten. Ohne Maske gilt
        // die Kontaktdefinition der Spuren, beim alten Molch die Fußhöhe.
        messen.nachher(dt, l.kurs, (i, fuss) => stuetze?.[i] ?? pfoten?.steht(i) ??
          (objekt.worldToLocal(fuss.getWorldPosition(achse)).y <= art.auflage!.stand),
          geht ? { name: gang.clip, phase } : undefined, pfoten?.steht, netz);
      } else messung?.pause();
      spur?.(geht && !tat, l.kurs, skala);
      neu = false;
    },
    loese() { schwund?.loese(); schwund = null; schlamm?.loese(); mixer.stopAllAction(); mixer.uncacheRoot(modell); objekt.removeFromParent(); },
  };
  objekt.userData.tier = tier;   // Griff für Messläufe über `window.__szene`
  return tier;
}
