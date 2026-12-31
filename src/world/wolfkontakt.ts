/** D1057 · K7-Nahnetz aus wolfbau.mjs. Auf einer Ebene liegt auch der
 * tiefste Ort jedes verformten Dreiecks an mindestens einer seiner Ecken.
 * Am unebenen Boden sind die Abstände an den Ecken eine Näherung. */
import { AnimationMixer, Vector3, type AnimationClip, type Object3D, type SkinnedMesh } from 'three';
import type { Gangprobe } from './gangprobe.js';
import type { Lauf, bauePfotenhalt } from './pfotenhalt.js';

type Teil = 'ballen' | 'kralle' | 'fell';
type Ecke = { netz: SkinnedMesh; index: number; teil: Teil };
type Boden = (x: number, z: number) => number;
const toleranz = .0001; // D859 und Kontaktbilanz, in Weltmetern
type Ort = [number, number, number];
const ortVon = (v: Vector3): Ort => [v.x, v.y, v.z];
export interface Sohlenbild {
  /** Kleinster signierter Bodenabstand je Teil in m. Ballen und Zehen
   * sind bei K7 eine gemeinsame Haut ohne gesondertes Ballennetz. */
  ballen: number; kralle: number; fell: number;
  teil: Teil; index: number; ort: Ort;
  /** Horizontaler Weg der zuvor tiefsten festen Ecke bis zu diesem Bild.
   * Beim Abrollen zählt kein Sprung zwischen zwei verschiedenen Ecken. */
  weg: number;
  /** Abstand derselben Ecke im Folgebild. */
  abstandFolge?: number;
  /** Vor der zweiten Führung, in Weltmetern. Der zweite Anker würde
   * diese X/Z-Korrektur verlangen, auch wenn nur die Höhe geführt wird. */
  rigVor: Ort; zweiterAnker?: [number, number];
  /** B-Probe im freien Walk. Abstände vor dem Zusatzhub und dessen
   * tatsächlich erreichter Betrag am Zehenknoten, alles in Weltmetern. */
  schwungfrei?: { cliphub: number; ballen: number; kralle: number; hub: number };
  hautIndex: number; hautOrt: Ort;
  /** Dieselbe Hautstelle im Folgebild. Abstand zum Boden an genau
   * dieser Ecke, auch wenn inzwischen eine andere die tiefste ist.
   * Starr = mit dem Zehenknoten mitgedrehter Ort ohne Hautverformung. */
  hautFolge?: { index: number; ort: Ort; starr: Ort; abstand: number };
}

/** Die tiefste feste Ecke von a wird in b erneut verformt und am dortigen
 * Boden geprüft. Auch bei einem Wechsel der tiefsten Ecke gilt ihr Index. */
export function krallenKontakt(a: Sohlenbild, b: Sohlenbild) {
  return a.teil === 'kralle' && Math.abs(a.kralle) <= toleranz &&
    b.abstandFolge != null && Math.abs(b.abstandFolge) <= toleranz &&
    Math.min(a.ballen, b.ballen, b.kralle) >= -toleranz;
}

/** Die größte Zusammenhangskomponente von Fell ist die Haut. Strähnen
 * sind einzeln angebaut, auch unterhalb der Sohle. Keine Höhenschwelle. */
function haut(fell: SkinnedMesh) {
  const idx = fell.geometry.index!.array;
  const gruppe = Int32Array.from({ length: fell.geometry.attributes.position.count }, (_, i) => i);
  const wurzel = (i: number): number => gruppe[i] === i ? i : (gruppe[i] = wurzel(gruppe[i]));
  for (let i = 0; i < idx.length; i += 3) {
    gruppe[wurzel(idx[i + 1])] = wurzel(idx[i]);
    gruppe[wurzel(idx[i + 2])] = wurzel(idx[i]);
  }
  const zahl = new Int32Array(gruppe.length);
  let rumpf = 0;
  for (let i = 0; i < gruppe.length; i++) {
    const k = wurzel(i);
    if (++zahl[k] > zahl[rumpf]) rumpf = k;
  }
  return (i: number) => gruppe[i] === rumpf;
}

function ecken(objekt: Object3D, laeufe: readonly Lauf[]) {
  const fell = objekt.getObjectByName('Fell') as SkinnedMesh;
  const glanz = objekt.getObjectByName('Glanz') as SkinnedMesh;
  const istHaut = haut(fell);
  const listen = laeufe.map((): Ecke[] => []);
  for (const netz of [fell, glanz]) {
    const { skinIndex, skinWeight } = netz.geometry.attributes;
    // Auch Mischgewichte und die Rückseite bis zum unteren Lauf erfassen.
    const lauf = netz.skeleton.bones.map(b => laeufe.findIndex(l =>
      b.name === l.pfote || b.name === l.fuss || b.name === l.gelenke.at(-1)));
    for (let i = 0; i < skinIndex.count; i++) {
      for (let j = 0; j < skinIndex.itemSize; j++) {
        const k = lauf[skinIndex.getComponent(i, j)];
        if (k < 0 || !skinWeight.getComponent(i, j)) continue;
        listen[k].push({ netz, index: i, teil: netz === glanz ? 'kralle' : istHaut(i) ? 'ballen' : 'fell' });
        break;
      }
    }
  }
  return listen;
}

function pfote(ecken: Ecke[], boden: Boden, rig: Object3D) {
  const v = new Vector3(), ort = new Vector3(), ab = new Vector3(), anker = new Vector3(), vorher = new Vector3();
  const hautOrt = new Vector3(), lokal = new Vector3();
  const punkt = (e: Ecke) => e.netz.getVertexPosition(e.index, v).applyMatrix4(e.netz.matrixWorld);
  let tief = ecken[0], hautTief = ecken[0], spalt = Infinity;
  const min = { fell: Infinity, kralle: Infinity, ballen: Infinity };
  function lies() {
    spalt = min.fell = min.kralle = min.ballen = Infinity;
    for (const e of ecken) {
      punkt(e);
      const h = v.y - boden(v.x, v.z);
      if (e.teil === 'ballen' && h < min.ballen) { hautTief = e; hautOrt.copy(v); }
      min[e.teil] = Math.min(min[e.teil], h);
      // Fellspitzen werden mitgemessen. Sie tragen kein Skelettgewicht.
      if (e.teil !== 'fell' && h < spalt) { spalt = h; tief = e; ort.copy(v); }
    }
  }
  const hautAmRig = new Vector3();
  let rest = 1, schleift = false;
  let zuletzt: Ecke | undefined, hautZuletzt: Ecke | undefined, fest = false, hautTrug = false;
  return {
    loese() { zuletzt = hautZuletzt = undefined; fest = hautTrug = schleift = false; rest = 1; ab.setScalar(0); },
    bild(i: number, halt: ReturnType<typeof bauePfotenhalt>, dt: number, steht: boolean, modus: Gangprobe, schwung: number, cliphub?: number): Sohlenbild {
      lies();
      const rigVor = ortVon(v.setFromMatrixPosition(rig.matrixWorld));
      let schwungfrei: Sohlenbild['schwungfrei'];
      if (cliphub === undefined) schleift = false;
      let zweiterAnker: [number, number] | undefined;
      if (steht && fest && zuletzt) {
        punkt(zuletzt);
        zweiterAnker = [anker.x - v.x, anker.z - v.z];
      }
      if (modus === '1' || modus === 'hoehe') {
        // Auch ohne Hub das letzte Glied aus der Ruhelänge lösen.
        // Nur im festen Stand schließen, im Schwung nur gegen Schnitt.
        const dy = steht ? -spalt : Math.max(0, -spalt);
        let krallenschnitt = dy > 0 && tief.teil === 'kralle';
        halt.setzeHoehe(i, dy);
        lies();
        if (modus === '1') {
          // Nur den Weg derselben aufliegenden Hautstelle relativ zum
          // Rig ausgleichen. Beim Wechsel zur Kralle keinen weiteren
          // Gegenweg fordern. Der Nachsatz bleibt beim Pfotenhalt.
          if (steht && !fest) ab.setScalar(0);
          if (steht && hautTrug && hautZuletzt && spalt >= -toleranz) {
            punkt(hautZuletzt);
            if (Math.abs(v.y - boden(v.x, v.z)) <= toleranz) {
              ab.set(hautAmRig.x - (v.x - rigVor[0]), 0, hautAmRig.z - (v.z - rigVor[2]));
            }
          }
          // Rückkehr im selben Schwung wie der Walk. Beim Abbruch
          // ohne Schwung gilt die vorhandene Lösung des Pfotenhalts.
          const anteil = 1 - schwung * schwung * (3 - 2 * schwung);
          if (schwung && anteil < rest) ab.multiplyScalar(anteil / rest);
          else if (!steht) halt.loeseVersatz(ab, dt);
          rest = anteil;
          if (ab.lengthSq() > 1e-16) {
            if (halt.setzeHoehe(i, 0, ab)) lies();
            else ab.setScalar(0);
          }
        }
        // Mischgewichte und Boden am erreichten Ort erneut auswerten.
        if (spalt < -1e-6 || (steht && spalt > 1e-6)) {
          if (spalt < 0 && tief.teil === 'kralle') krallenschnitt = true;
          halt.setzeHoehe(i, -spalt);
          lies();
        }
        if (cliphub !== undefined && modus === '1') {
          // Bei Schnitt klemmt -spalt die Spitze auf null. Nur nach
          // solchem Kontakt den Originalhub auf die Kralle übertragen,
          // höchstens bis zur bereits freien Haut. Beim Freikommen den
          // schon vorhandenen Abstand abziehen, nie nach unten ziehen.
          const y = v.setFromMatrixPosition(rig.matrixWorld).y;
          if (krallenschnitt && y > rigVor[1] && Math.abs(min.kralle) <= toleranz && min.ballen > toleranz) schleift = true;
          const fehlt = Math.min(cliphub, min.ballen) - min.kralle;
          if (fehlt <= 0) schleift = false;
          schwungfrei = { cliphub, ballen: min.ballen, kralle: min.kralle, hub: 0 };
          if (schleift && halt.setzeHoehe(i, fehlt)) {
            lies();
            schwungfrei.hub = v.setFromMatrixPosition(rig.matrixWorld).y - y;
          }
        }
        hautTrug = steht && Math.abs(min.ballen) <= toleranz && spalt >= -toleranz;
        hautAmRig.set(hautOrt.x - rigVor[0], 0, hautOrt.z - rigVor[2]);
      } else if (modus === 'doppelt') {
        // Den Ort der belasteten Ecke erhalten, auch wenn der Fuß im
        // Walk um den höher liegenden Rigpunkt kippt. Beim Nachsetzen
        // bzw. Abheben wie beim Pfotenhalt aus dem Versatz lösen.
        if (zweiterAnker) ab.set(zweiterAnker[0], 0, zweiterAnker[1]);
        else halt.loeseVersatz(ab, dt);
        vorher.copy(ort);
        const ecke = tief;
        // Auch beim Abheben, Anhalten und im Schwung gegen den Boden
        // prüfen. Nur die feste Stütze darf einen Spalt schließen.
        ab.y = steht ? -spalt : Math.max(0, -spalt);
        if (ab.lengthSq() > 1e-16) {
          halt.setzeAuf(i, ab);
          lies();
          // Mischgewichte und der Boden am versetzten Ort können einen
          // Rest hinterlassen. Nur tatsächliche Durchdringung nachlösen.
          if (spalt < -1e-6) {
            halt.setzeAuf(i, ab.set(0, -spalt, 0));
            lies();
          }
        }
        ab.copy(punkt(ecke)).sub(vorher).setY(0);
      }
      if (zuletzt) punkt(zuletzt);
      const weg = zuletzt ? Math.hypot(v.x - anker.x, v.z - anker.z) : 0;
      const abstandFolge = zuletzt ? v.y - boden(v.x, v.z) : undefined;
      let hautFolge: Sohlenbild['hautFolge'];
      if (hautZuletzt) {
        punkt(hautZuletzt);
        hautFolge = { index: hautZuletzt.index, ort: ortVon(v),
          starr: ortVon(lokal.applyMatrix4(rig.matrixWorld)), abstand: v.y - boden(v.x, v.z) };
      }
      hautZuletzt = hautTief;
      rig.worldToLocal(lokal.copy(hautOrt));
      zuletzt = tief;
      anker.copy(ort);
      fest = steht;
      return { ...min, teil: tief.teil, index: tief.index, ort: ortVon(ort), weg, abstandFolge,
        rigVor, zweiterAnker, hautIndex: hautTief.index, hautOrt: ortVon(hautOrt), hautFolge, schwungfrei };
    },
  };
}

type Walk = { vorlage: Object3D; clip: AnimationClip; start: Record<string, number> };

/** Die Bindepose der Haut und der Stützbeginn im gepackten Walk haben
 * verschiedene Zehenhöhen. Einmal je Pfote die ganze Kette einschließlich
 * der Knotenmatrizen in Modellmetern auswerten, getrennt vom Spielmischer. */
function aufsetzhoehen({ vorlage, clip, start }: Walk, laeufe: readonly Lauf[]) {
  const modell = vorlage.clone(), mischer = new AnimationMixer(modell), punkt = new Vector3();
  mischer.clipAction(clip).play();
  return laeufe.map(({ pfote }) => {
    mischer.setTime(start[pfote] * clip.duration);
    return modell.getObjectByName(pfote)!.getWorldPosition(punkt).y;
  });
}

export function baueWolfkontakt(objekt: Object3D, laeufe: readonly Lauf[], boden: Boden, walk?: Walk) {
  const zehen = laeufe.map(l => objekt.getObjectByName(l.pfote)!);
  const pfoten = ecken(objekt, laeufe).map((liste, i) => pfote(liste, boden, zehen[i]));
  const aufsetzen = walk && aufsetzhoehen(walk, laeufe);
  const punkt = new Vector3();
  return {
    cliphub: aufsetzen ? () => zehen.map((z, i) => {
      // Vor dem Pfotenhalt lokal abziehen, dann den Hub einmal auf Welt-Y projizieren.
      const y = objekt.worldToLocal(z.getWorldPosition(punkt)).y;
      return Math.max(0, (y - aufsetzen[i]) * objekt.matrixWorld.elements[5]);
    }) : undefined,
    pause() { for (const p of pfoten) p.loese(); },
    bild(halt: ReturnType<typeof bauePfotenhalt>, dt: number, stuetze: boolean[] | undefined, modus: Gangprobe,
      phase: number, kontakt?: { start: Record<string, number>; stand: number }, hub?: number[]) {
      objekt.updateMatrixWorld(true);
      return pfoten.map((p, i) => {
        const q = kontakt ? (phase - kontakt.start[laeufe[i].pfote] + 1) % 1 : 0;
        const schwung = kontakt && q > kontakt.stand ? (q - kontakt.stand) / (1 - kontakt.stand) : 0;
        const fest = halt.steht(i);
        return p.bild(i, halt, dt, (stuetze?.[i] ?? true) && fest, modus, schwung,
          schwung > 0 && !fest ? hub?.[i] : undefined);
      });
    },
  };
}
