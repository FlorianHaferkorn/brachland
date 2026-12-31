/** D1544–D1546, D1553–D1555: Vorübungen und sichtbare Streckentiere. Keine eigenen Kampfwerte. */
import roh from '../../content/strecken/weg-nach-brannburg/lernbogen.json';
import { LernbogenDaten, type Lektion } from '../data/schema.js';
import { blickAuf, vorwaerts, winkelDiff, naechsterSchlag, GEGNER_KI, randAbstand, SPIELERIN, gefuehrteWaffe, type Kampfwelt, type Treffer } from '../kampf/echtzeit.js';
import { GEGNER_ARTEN, type GegnerArt } from '../kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../kampf/kampfende.js';
import type { Einzeltier } from '../world/vorkommen.js';
import { istKleintier } from './kleintiere.js';
import { WEG } from './lehrstrecke.js';
import { schalterAn } from './region.js';
import { satzfassung } from './saetze.js';

// Die vier Bewegungsrichtungen folgen dem Blick wie in Spieler.
function richtungZu(p: Punkt, blick: number, x: number, z: number) {
  const dx = x - p.x, dz = z - p.z;
  const vor = -dx * Math.sin(blick) - dz * Math.cos(blick);
  const quer = dx * Math.cos(blick) - dz * Math.sin(blick);
  return Math.abs(vor) >= Math.abs(quer) ? (vor >= 0 ? 'vor' : 'zurueck') : (quer >= 0 ? 'rechts' : 'links');
}

type Punkt = { x: number; z: number };
type Streckentier = Einzeltier & { station: string; art?: GegnerArt };
type Meter = (ort: [number, number]) => [number, number];
export type Lernbogen = NonNullable<ReturnType<typeof baueLernbogen>>;

export function baueLernbogen(region: string, meter: Meter, suche?: string) {
  if (region !== WEG.region || !schalterAn('lernbogen', suche)) return undefined;
  const d = LernbogenDaten.parse(satzfassung('content/strecken/weg-nach-brannburg/lernbogen.json', roh));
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
  if (fuchs?.art !== 'fuchs') throw Error('Am Hof fehlt der erste Gegner');

  // Vorübungen ergänzen den Plan. Die erste Reinigung unter Angriff bleibt am Steigfuß.
  const vorlauf = new Map<string, readonly (Lektion | 'schwimmen')[]>([d.talweg, d.hof].map(v => [v.station, v.voruebungen]));
  const weiher = d.weiher, abzweig = WEG.stationen.find(s => s.id === weiher.station);
  if (!abzweig?.zuflucht) throw Error('Der Weiherabzweig braucht eine Zuflucht');
  vorlauf.set(abzweig.id, ['schwimmen']);

  function kampf(id: string, befallen: (id: string) => boolean, fort: ReadonlySet<string>) {
    const tier = nachId.get(id);
    if (!tier?.art || !befallen(id) || fort.has(id)) return undefined;
    // Auch nach einer Niederlage nur die noch lebenden, befallenen Tiere übernehmen.
    const plaetze = tiere.filter((t): t is Streckentier & { art: GegnerArt } =>
      t.station === tier.station && !!t.art && !fort.has(t.id) && befallen(t.id));
    return { plaetze, aufstellung: plaetze.map(t => t.art) };
  }

  const geuebt = new Set<Lektion>();
  const wort = d.woerter;
  // Ab der Remise um das Haus herum. Die Stützpunkte sind nur Richtungen, keine neuen Orte.
  const weg = [meter(abzweig.ort), ...weiher.zugang, weiher.ufer];
  const [ux, uz] = weiher.ufer, [wx, wz] = weiher.wende;
  let wasser: [string, string] | undefined;
  let dreht = false;
  function fuehre(p: Punkt, blick: number, x: number, z: number, aktion: string, rueckweg = false) {
    // Gleicher Blick beim Rückweg. Wer sich umdreht, kann auch vorwärts aussteigen.
    let winkel = winkelDiff(blick, blickAuf(p.x, p.z, x, z));
    const rueckwaerts = rueckweg && Math.abs(winkel) > Math.PI / 2;
    if (rueckwaerts) winkel = winkelDiff(Math.PI, winkel);
    dreht = Math.abs(winkel) * 180 / Math.PI > (dreht ? weiher.geradeAbGrad : weiher.drehenAbGrad);
    wasser = dreht ? [winkel > 0 ? 'drehen_links' : 'drehen_rechts', wort.drehen]
      : [rueckwaerts ? 'zurueck' : 'vor', aktion];
  }
  let gang: 'zugang' | 'waten' | 'hinaus' | 'zurueck' | 'fertig' = 'zugang';
  function wasserprobe(p: Punkt, blick: number, lage: 'land' | 'waten' | 'schwimmen' | 'uebergang' | undefined) {
    wasser = undefined;
    if (!lage || gang === 'fertig') return;
    const zumUfer = Math.hypot(p.x - ux, p.z - uz);
    if (zumUfer <= weiher.zielradiusM && gang === 'zugang') gang = 'waten';
    if (gang !== 'zugang' && zumUfer > d.uebungsradiusM) gang = 'zugang';
    if (gang === 'zugang') {
      // Vom letzten Abschnitt rückwärts suchen, damit der Hinweis an einer Ecke weiterschaltet.
      for (let i = weg.length - 1; i > 0; i--) {
        const [ax, az] = weg[i - 1], dx = weg[i][0] - ax, dz = weg[i][1] - az;
        const laenge = Math.hypot(dx, dz);
        const entlang = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (laenge * laenge)));
        if (Math.hypot(p.x - ax - entlang * dx, p.z - az - entlang * dz) > weiher.wegbreiteM / 2) continue;
        if (i > 1 && !entlang && Math.hypot(p.x - ax, p.z - az) > weiher.zielradiusM) continue;
        const ziel = Math.min(1, entlang + weiher.wegbreiteM / (2 * laenge));
        fuehre(p, blick, ax + ziel * dx, az + ziel * dz, wort.weiher);
        return;
      }
      return;
    }
    // Der Watbach auf dem Zuweg zählt nicht. Erst die echten Bewegungszustände am Weiher zählen.
    if (gang === 'waten' && lage === 'waten') gang = 'hinaus';
    if (gang === 'hinaus' && lage === 'schwimmen' && Math.hypot(p.x - wx, p.z - wz) <= weiher.zielradiusM) gang = 'zurueck';
    if (gang === 'zurueck') {
      if (lage === 'land') gang = 'fertig';
      else fuehre(p, blick, ux, uz, wort.ausstieg, true);
    } else fuehre(p, blick, wx, wz, gang === 'waten' ? wort.waten : wort.schwimmen);
  }

  let abwehr = false, abgewehrt = false;
  let angriff: [string, string] | undefined;

  // Nur der einzelne Hoffuchs wartet. Außer Wachweite muss der normale Rückzug möglich bleiben.
  function wartet(w: Kampfwelt) {
    const s = w.spielerin, g = w.gegner[0];
    if (s.phase === 'block') abwehr = true; // Wer von sich aus deckt, wählt gleich die Bissprobe.
    return !abwehr && Math.hypot(s.x - g.x, s.z - g.z) <= GEGNER_KI.wachAb;
  }

  // Nur begonnene Aktionen quittieren. Die Haltungsprobe braucht einen echten, überlebten Bruch.
  function beobachte(w: Kampfwelt, treffer: readonly Treffer[]) {
    const s = w.spielerin, g = w.gegner[0], waffe = gefuehrteWaffe(s);
    if (g) {
      if (treffer.some(t => t.von === s.id && t.auf === g.id && t.gebrochen && !t.geblockt && !t.toedlich)) abwehr = true;
      if (treffer.some(t => t.auf === s.id && t.geblockt && !t.gebrochen && (s.ohneLinien || t.linie === 'unten'))) abgewehrt = true;
      angriff = undefined;
      if (abwehr || g.phase === 'gefallen' || s.phase !== 'bereit') return;
      // Kein tödlicher Rat bei der Axt, nach einem leichten Treffer oder mit geschärfter Klinge.
      const faktor = s.schadenFaktor ?? 1;
      const schwer = waffe.schwer.schaden * faktor < g.leben;
      const schlag = schwer ? waffe.schwer : naechsterSchlag(s, 'leicht').schlag;
      if (schlag.schaden * faktor >= g.leben) return;
      angriff = randAbstand(s, g) > schlag.reichweite ? [richtungZu(s, s.blick, g.x, g.z), wort.naehern]
        : [schwer ? 'angriff_schwer' : 'angriff_leicht', schlag.name ?? wort.hieb];
      return;
    }
    if (Math.hypot(s.x - x, s.z - z) > d.uebungsradiusM) return;
    if (s.phase === 'vorlauf' && waffe.leicht.includes(s.schlag)) geuebt.add('leichter-angriff');
    if (s.phase === 'rolle') {
      // Seitlich, wenn die Querkomponente größer ist als die in Blickrichtung.
      const quer = s.rolleX * Math.cos(s.blick) - s.rolleZ * Math.sin(s.blick);
      if (Math.abs(quer) > Math.SQRT1_2) geuebt.add('rolle');
    }
    if (s.phase === 'block') geuebt.add('block');
  }

  const probe = (p: Punkt, kampfId?: string): 'talweg' | 'hof' | 'schnappen' | 'weiher' | undefined => {
    if (kampfId) return kampfId === fuchs.id ? 'schnappen' : undefined;
    if (wasser) return 'weiher';
    if (Math.hypot(p.x - x, p.z - z) <= d.uebungsradiusM) return 'talweg';
    if (Math.hypot(p.x - fuchs.x, p.z - fuchs.z) <= d.uebungsradiusM) return 'hof';
    return undefined;
  };
  function zeichen(lage: ReturnType<typeof probe>, taste: (aktion: string) => string, richtung: boolean) {
    if (!lage) return '';
    if (lage === 'weiher') return wasser ? taste(wasser[0]) + ' ' + wasser[1] : '';
    if (lage === 'schnappen') {
      if (!abwehr) return angriff ? taste(angriff[0]) + ' ' + angriff[1] : '';
      if (abgewehrt) return '';
      return (richtung ? taste('linie_unten') + '+' : '') + taste('block') + ' ' + wort.block;
    }
    if (lage === 'hof') return '';
    for (const regel of d.talweg.voruebungen) {
      if (geuebt.has(regel)) continue;
      if (regel === 'leichter-angriff') return taste('angriff_leicht') + ' ' + wort.hieb;
      if (regel === 'rolle') return taste('links') + '+' + taste('rolle') + ' ' + wort.rolle;
      if (regel === 'block') return taste('block') + ' ' + wort.block;
    }
    return '';
  }
  return { tiere, nachId, reserve: SPIELERIN.rolle.kosten, vorlauf, kampf, wartet, beobachte, wasserprobe, probe, zeichen, fuchs };
}
