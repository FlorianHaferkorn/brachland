/** D1544–D1546: Vorübungen und sichtbare Streckentiere. Keine eigenen Kampfwerte. */
import roh from '../../content/strecken/weg-nach-brannburg/lernbogen.json';
import { LernbogenDaten, type Lektion } from '../data/schema.js';
import { blickAuf, vorwaerts, SPIELERIN, WAFFEN, type Kaempfer, type Treffer } from '../kampf/echtzeit.js';
import { GEGNER_ARTEN, type GegnerArt } from '../kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../kampf/kampfende.js';
import type { Einzeltier } from '../world/vorkommen.js';
import { istKleintier } from './kleintiere.js';
import { WEG } from './lehrstrecke.js';
import { schalterAn } from './region.js';

type Punkt = { x: number; z: number };
type Streckentier = Einzeltier & { station: string; art?: GegnerArt };
type Meter = (ort: [number, number]) => [number, number];
export type Lernbogen = NonNullable<ReturnType<typeof baueLernbogen>>;

export function baueLernbogen(region: string, meter: Meter, suche?: string) {
  if (region !== WEG.region || !schalterAn('lernbogen', suche)) return undefined;
  const d = LernbogenDaten.parse(roh);
  const start = WEG.stationen[0];
  const hof = WEG.stationen.find(s => s.id === d.hof.station);
  if (start.id !== d.talweg.station || !hof || !istKleintier(d.kleintier.kreatur, region)) throw Error('Vorübung passt nicht zur Strecke');
  const [x, z] = meter(start.ort);
  const [vx, vz] = vorwaerts(WEG.start.blick * Math.PI / 180);
  const hahn: Streckentier = {
    station: start.id, kreatur: d.kleintier.kreatur, id: `${d.kleintier.kreatur}:lernbogen:${start.id}`,
    x: x + vx * d.kleintier.vorlaufM, z: z + vz * d.kleintier.vorlaufM,
    stufe: d.stufe, drehung: blickAuf(vx, vz, 0, 0), ruht: true,
  };
  const tiere = [hahn];
  for (const [i, station] of WEG.stationen.entries()) {
    if (!station.gegner.length) continue;
    const [sx, sz] = meter(station.ort);
    const blick = blickAuf(sx, sz, ...meter(WEG.stationen[i - 1].ort));
    const arten = station.gegner.flatMap(g => Array<string>(g.anzahl).fill(g.art));
    if (arten.length > 3) throw Error('Zu viele Gegner an ' + station.id);
    for (const [platz, name] of arten.entries()) {
      const art = GEGNER_ARTEN.find(a => a === name);
      if (!art || !KREATUR_DER_ART[art]) throw Error('Kein Streckentier für ' + name);
      const kreatur = KREATUR_DER_ART[art];
      // D396: Der Wolf an der Furt hat kein Auftragspräfix für „Die Runde“.
      const id = (d.ohneAuftrag.includes(station.id) ? '' : kreatur + ':') + `lernbogen:${station.id}:${platz + 1}`;
      const quer = (platz - (arten.length - 1) / 2) * d.rudelabstandM;
      tiere.push({ id, kreatur, station: station.id, art, stufe: d.stufe, ruht: true, drehung: blick,
        x: sx + Math.cos(blick) * quer, z: sz - Math.sin(blick) * quer });
    }
  }
  const nachId = new Map(tiere.map(t => [t.id, t]));
  const fuchs = tiere.find(t => t.station === hof.id);
  if (!fuchs?.art) throw Error('Am Hof fehlt der erste Gegner');

  // Vorübungen ergänzen den Plan. Die erste Reinigung unter Angriff bleibt am Steigfuß.
  const vorlauf = new Map([d.talweg, d.hof].map(v => [v.station, v.voruebungen]));

  function kampf(id: string, befallen: (id: string) => boolean, fort: ReadonlySet<string>) {
    const tier = nachId.get(id);
    if (!tier?.art || !befallen(id) || fort.has(id)) return undefined;
    // Auch nach einer Niederlage nur die noch lebenden, befallenen Tiere übernehmen.
    const plaetze = tiere.filter((t): t is Streckentier & { art: GegnerArt } =>
      t.station === tier.station && !!t.art && !fort.has(t.id) && befallen(t.id));
    return { plaetze, aufstellung: plaetze.map(t => t.art) };
  }

  // Nur tatsächlich begonnene Aktionen quittieren. Kein Tastendruck im Menü oder bei leerer Ausdauer zählt.
  const geuebt = new Set<Lektion>();
  let abgewehrt = false;
  function beobachte(s: Kaempfer, treffer: readonly Treffer[]) {
    if (s.phase === 'vorlauf' && WAFFEN[s.waffe ?? 'klinge'].leicht.includes(s.schlag)) geuebt.add('leichter-angriff');
    if (s.phase === 'rolle') {
      // Seitlich, wenn die Querkomponente größer ist als die in Blickrichtung.
      const quer = s.rolleX * Math.cos(s.blick) - s.rolleZ * Math.sin(s.blick);
      if (Math.abs(quer) > Math.SQRT1_2) geuebt.add('rolle');
    }
    if (s.phase === 'block') geuebt.add('block');
    if (treffer.some(t => t.auf === s.id && t.geblockt && !t.gebrochen && (s.ohneLinien || t.linie === 'unten'))) abgewehrt = true;
  }

  // Tastensymbole nach D396. Die Deckung im Freien und die erste abgewehrte Linie sind zwei Schritte.
  const probe = (p: Punkt, kampfId?: string): 'talweg' | 'hof' | 'schnappen' | undefined => {
    if (kampfId) return kampfId === fuchs.id ? 'schnappen' : undefined;
    if (Math.hypot(p.x - x, p.z - z) <= d.uebungsradiusM) return 'talweg';
    if (Math.hypot(p.x - fuchs.x, p.z - fuchs.z) <= d.uebungsradiusM) return 'hof';
    return undefined;
  };
  function zeichen(lage: ReturnType<typeof probe>, taste: (aktion: string) => string, richtung: boolean) {
    if (!lage) return '';
    if (lage === 'schnappen') {
      if (abgewehrt) return '';
      return richtung ? taste('linie_unten') + ' + ' + taste('block') : taste('block');
    }
    const symbole: string[] = [];
    for (const regel of d[lage].voruebungen) {
      if (geuebt.has(regel)) continue;
      if (regel === 'leichter-angriff') symbole.push(taste('angriff_leicht'));
      if (regel === 'rolle') symbole.push(taste('links') + ' + ' + taste('rolle'));
      if (regel === 'block') symbole.push(taste('block'));
    }
    return symbole.join(' · ');
  }
  return { tiere, nachId, reserve: SPIELERIN.rolle.kosten, vorlauf, kampf, beobachte, probe, zeichen, fuchs };
}
