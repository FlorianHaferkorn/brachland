/**
 * BRACHLAND — Kreaturvorkommen in der Welt
 *
 * Kreaturen werden nicht platziert, sie folgen aus den Kartendaten: `baueSpawns`
 * liefert je Kreatur die Rasterzellen, die zu ihrem OSM-Tag und ihrem Höhenband
 * passen. Hier wird daraus eine konkrete, **deterministische** Menge von Vorkommen.
 *
 * Deterministisch heißt: gleicher Seed, gleiche Welt, gleiche Kreaturen an gleicher
 * Stelle — über Sitzungen und Geräte hinweg. Gespeichert wird deshalb nur, was der
 * Spieler *getan* hat (gefangen, besiegt), nie wo etwas steht. Das ist dieselbe
 * Rechnung wie bei den Props: 155.000 Positionen zu speichern wäre für eine
 * Offline-PWA absurd, sie neu zu würfeln wäre nicht wiedererkennbar.
 */
import { baueSpawns, type Weltdaten } from './osm.js';
import { mulberry } from './props.js';
import { wildStufe, mutationBei } from '../spiel/fortschritt.js';

export interface Vorkommen {
  /** Stabil über Sitzungen — Schlüssel für „schon gefangen“. */
  id: string;
  kreatur: string;
  /**
   * Erfahrungsstufe 1…40. Die Mutation folgt daraus.
   *
   * Höhere Stufen stehen weiter draußen — Schwierigkeit folgt dem Weg, nicht dem
   * Würfel (Ledger D33).
   */
  stufe: number;
  /** Mutation 0…2, abgeleitet aus Stufe und Länge der Linie. Für die Gestalt. */
  mutation: number;
  position: [number, number, number];
  drehung: number;
  /** Geht nicht umher. */
  ruht?: boolean;
}

/**
 * Kreaturen je Quadratkilometer geeigneten Geländes.
 *
 * Bewusst als **Flächendichte**, nicht als Anteil der Rasterzellen: Sonst hängt die
 * Zahl der Kreaturen an der Auflösung des Weltrasters. Beim Wechsel von 96 auf 256
 * Zellen wären aus 1.000 Kreaturen über Nacht 7.000 geworden — dieselbe Region,
 * dieselbe Regel, siebenfacher Besatz.
 *
 * 55 je km² im Wald heißt: im Schnitt alle ~130 m eine. Dichter wirkt wie ein Zoo,
 * dünner findet man beim Spielen nichts.
 */
const JE_KM2: Record<string, number> = {
  haeufig: 55, gelegentlich: 28, selten: 11, fest: 0,
};

/**
 * Innerhalb dieses Radius um die Regionsmitte steht ausschliesslich Stufe 1.
 *
 * Ohne harte Grenze bleibt eine Restwahrscheinlichkeit — und die traf beim Messen
 * ausgerechnet die naechstgelegene Kreatur (Hallenbrut S3 in 96 m). Der Startbereich
 * ist der einzige Ort, an dem eine Ausnahme den ganzen Einstieg kaputtmacht.
 */
const STARTBEREICH = 150;

/**
 * Die Erfahrungsstufe folgt der Entfernung (`wildStufe`), die Mutation folgt der
 * Stufe. Beides läuft damit über **eine** Regel statt über zwei Würfe, und der
 * frühere Sonderfall „Mutation 3 direkt neben dem Startpunkt" kann nicht mehr
 * auftreten.
 */

export interface KreaturSpawn {
  id: string;
  stufen: unknown[];
  spawn: {
    osmTag?: string; minHoehe?: number; maxHoehe?: number;
    haeufigkeit: string; position?: [number, number];
  };
}

export function verteileKreaturen(
  welt: Weltdaten,
  kreaturen: KreaturSpawn[],
  rasterZuWelt: (i: number, j: number) => [number, number],
  hoeheAn: (x: number, z: number) => number,
  breiteMeter: number,
  tiefeMeter: number,
  seed = 7,
): Vorkommen[] {
  const zonen = baueSpawns(welt, kreaturen);
  const nachId = new Map(kreaturen.map(k => [k.id, k]));
  const zellBreite = breiteMeter / (welt.aufloesung - 1);
  const zellTiefe = tiefeMeter / (welt.aufloesung - 1);

  const zufall = mulberry(seed);
  const festZufall = mulberry(seed + 1);
  const raus: Vorkommen[] = [];

  for (const zone of zonen) {
    const k = nachId.get(zone.kreatur);
    if (!k) continue;
    /**
     * Feste Kreaturen stehen an ihrem Ort (G-130). Vorher lief die Schleife
     * unten ueber `zone.zellen`, und die ist bei `fest` leer — der Trafomarder
     * hatte seit D124 ein Modell, seit D128 einen Anbau und stand nie in der
     * Welt. Stufe und Mutation folgen wie sonst der Entfernung zur Mitte.
     */
    if (zone.haeufigkeit === 'fest') {
      if (!zone.position) continue;
      const [sued, west, nord, ost] = welt.bbox;
      const [lat, lon] = zone.position;
      const x = ((lon - west) / (ost - west) - 0.5) * breiteMeter;
      const z = ((nord - lat) / (nord - sued) - 0.5) * tiefeMeter;
      // Eigener Wuerfel: Der Hauptwuerfel darf sich nicht verschieben, sonst
      // stuende jede Kreatur nach dieser Zone woanders als gestern.
      const stufe = wildStufe(Math.hypot(x, z), festZufall());
      raus.push({
        id: `${zone.kreatur}:fest`, kreatur: zone.kreatur, stufe,
        mutation: mutationBei(stufe, k.stufen.length),
        position: [x, hoeheAn(x, z), z], drehung: festZufall() * Math.PI * 2,
      });
      continue;
    }
    const zellFlaecheKm2 = (zellBreite * zellTiefe) / 1e6;
    const anteil = zone.haeufigkeit === 'fest'
      ? 1
      : Math.min(1, (JE_KM2[zone.haeufigkeit] ?? 28) * zellFlaecheKm2);

    for (const [i, j] of zone.zellen) {
      if (zufall() >= anteil) continue;
      const [zx, zz] = rasterZuWelt(i, j);
      // Innerhalb der Zelle versetzen, sonst stehen alle auf einem Gitter.
      const x = zx + (zufall() - 0.5) * zellBreite;
      const z = zz + (zufall() - 0.5) * zellTiefe;
      const abstand = Math.hypot(x, z);
      // Im Startbereich bleibt es bei den untersten Stufen — dort entscheidet die
      // erste Begegnung, ob jemand weiterspielt.
      const stufe = abstand < STARTBEREICH
        ? Math.max(1, Math.min(5, Math.round(2 + zufall() * 3)))
        : wildStufe(abstand, zufall());
      raus.push({
        id: `${zone.kreatur}:${i}:${j}`,
        kreatur: zone.kreatur,
        stufe,
        mutation: mutationBei(stufe, k.stufen.length),
        position: [x, hoeheAn(x, z), z],
        drehung: zufall() * Math.PI * 2,
      });
    }
  }
  return raus;
}

/** Abstand der Rückkehrer zum Regentenort: nicht im Wels, nicht ausser Sicht. */
const RUECKKEHR_RING: [number, number] = [14, 38];

/**
 * Vorkommen, die erst nach der Heilung da sind (D241): Die Arten aus `regent.nachHeilung`
 * kehren an den Regentenort zurück — im Ring um ihn, deterministisch wie alles hier. Die Ids
 * (`<art>:heil:<n>`) sind eigene, damit „gefangen“ und „besiegt“ sie getrennt führen.
 */
export function rueckkehrVorkommen(
  rueckkehr: readonly { kreatur: string; anzahl: number }[],
  ort: [number, number],
  stufenZahl: (kreatur: string) => number,
  hoeheAn: (x: number, z: number) => number,
  seed = 11,
): Vorkommen[] {
  const zufall = mulberry(seed);
  const raus: Vorkommen[] = [];
  for (const { kreatur, anzahl } of rueckkehr) {
    for (let n = 0; n < anzahl; n++) {
      const winkel = zufall() * Math.PI * 2;
      const r = RUECKKEHR_RING[0] + zufall() * (RUECKKEHR_RING[1] - RUECKKEHR_RING[0]);
      const x = ort[0] + Math.cos(winkel) * r, z = ort[1] + Math.sin(winkel) * r;
      const stufe = wildStufe(Math.hypot(x, z), zufall());
      raus.push({
        id: `${kreatur}:heil:${n}`, kreatur, stufe,
        mutation: mutationBei(stufe, stufenZahl(kreatur)),
        position: [x, hoeheAn(x, z), z], drehung: zufall() * Math.PI * 2,
      });
    }
  }
  return raus;
}

/** Ein Tier an festem Platz (D809), Meter und Bogenmass. */
export interface Einzeltier { id: string; kreatur: string; stufe: number; x: number; z: number; drehung: number; /** Bleibt an seinem Platz (D868). */ ruht?: boolean }

export function einzelvorkommen(
  tiere: readonly Einzeltier[] | undefined, stufenZahl: (kreatur: string) => number, hoeheAn: (x: number, z: number) => number,
): Vorkommen[] {
  return (tiere ?? []).map(({ id, kreatur, stufe, x, z, drehung, ruht }) => ({
    id, kreatur, stufe, mutation: mutationBei(stufe, stufenZahl(kreatur)), position: [x, hoeheAn(x, z), z], drehung, ...(ruht && { ruht }),
  }));
}
