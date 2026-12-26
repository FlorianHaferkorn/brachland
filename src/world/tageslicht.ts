/** D1532. Die Spieluhr steuert den Bestand, die Sonnenhöhe das Kalenderlicht. */
import { PHYSIK } from '../engine/physik.js';
import { ATMOSPHAERE_VORGABE, hexLinear, mischeAtmosphaere, mitLeuchtdichte } from './atmosphaere.js';
import { MITTAG_AN, SONNENLAUF_AN } from './echt.js';
import { himmelslicht } from './sonnenlauf.js';
import { HEMI_BODEN, STIMMUNG, type Stimmung } from './stimmung.js';

/**
 * D203: Bedeckung, wenn die Stimmung nichts sagt. Ein Himmel ohne eine einzige Wolke las sich an
 * den Vergleichskameras als Fläche; Soulframe-Himmel (ADR-0012) tragen fast immer Schichten.
 */
export const WOLKEN_VORGABE = 0.45;

/**
 * Schlüsselbilder auf der Zeitachse 0…1. Der Lauf ist zyklisch: 1 ist wieder 0.
 */
const TAGESLAUF: { zeit: number; name: string }[] = [
  { zeit: 0.00, name: 'nacht' },
  { zeit: 0.26, name: 'daemmerung' },
  // D168: das Licht des Renders als eigener Schlüssel im Tageslauf (ADR-0006 Stufe 3). Sonne
  // 13° hoch im Nordosten — ein Vormittag, deshalb zwischen Dämmerung und Nebelmorgen.
  { zeit: 0.39, name: 'tag' },
  { zeit: 0.52, name: 'nebelmorgen' },
  { zeit: 0.78, name: 'abendrot' },
];
if (MITTAG_AN) TAGESLAUF.splice(2, 2, { zeit: .31, name: 'nebelmorgen' }, { zeit: .39, name: 'tag' },
  { zeit: .53, name: 'mittag' }, { zeit: .68, name: 'nachmittag' });

/** Zeitpunkt eines Schlüsselbilds — für die Schnellwahl in der Oberfläche. */
export const TAGESZEITEN = TAGESLAUF.map(k => ({ name: k.name, zeit: k.zeit }));

const licht = PHYSIK.licht;
const hoehen = [
  { grad: licht.nacht, name: 'nacht' }, { grad: licht.daemmerung, name: 'daemmerung' },
  { grad: licht.morgen, name: 'nebelmorgen' }, { grad: licht.tag, name: 'tag' },
  { grad: licht.mittag, name: 'mittag' },
];

/** Die Stützfarben sind Setzungen. Unter dem Horizont beleuchtet der Himmel
 * beide Halbkugeln. Seine Farbe bleibt von der Richtung des Mondes unabhängig. */
function kalenderanteile(grad: number) {
  let i = 0;
  while (i < hoehen.length - 2 && grad > hoehen[i + 1].grad) i++;
  const a = hoehen[i], b = hoehen[i + 1];
  const f = Math.max(0, Math.min(1, (grad - a.grad) / (b.grad - a.grad)));
  return { A: STIMMUNG[a.name], B: STIMMUNG[b.name], f };
}

function uhranteile(t: number) {
  let i = 0;
  for (let k = 0; k < TAGESLAUF.length; k++) if (t >= TAGESLAUF[k].zeit) i = k;
  const a = TAGESLAUF[i];
  const b = TAGESLAUF[(i + 1) % TAGESLAUF.length];
  const spanne = (b.zeit > a.zeit ? b.zeit : b.zeit + 1) - a.zeit;
  const f = spanne > 0 ? (t - a.zeit) / spanne : 0;

  const A = STIMMUNG[a.name], B = STIMMUNG[b.name];
  return { A, B, f };
}

/** Die Szene gibt ihre bisherige lineare Farbmischung mit. */
export function tageslicht(zeit: number, tag: number, mischeFarbe: (a: string, b: string, f: number) => string): Stimmung {
  const t = ((zeit % 1) + 1) % 1;
  const lauf = SONNENLAUF_AN ? himmelslicht(t + tag) : null;
  const sonne = lauf?.sonne;
  const { A, B, f } = sonne ? kalenderanteile(sonne.hoehe) : uhranteile(t);
  const z = (x: number, y: number) => x + (y - x) * f;
  const s: Stimmung = {
    himmel: mischeFarbe(A.himmel, B.himmel, f),
    nebel: mischeFarbe(A.nebel, B.nebel, f),
    nebelNah: z(A.nebelNah, B.nebelNah),
    nebelFern: z(A.nebelFern, B.nebelFern),
    sonne: mischeFarbe(A.sonne, B.sonne, f),
    sonneStaerke: z(A.sonneStaerke, B.sonneStaerke) * (lauf?.staerke ?? 1),
    umgebung: mischeFarbe(A.umgebung, B.umgebung, f),
    umgebungStaerke: z(A.umgebungStaerke, B.umgebungStaerke),
    // Der Sonnenstand wandert mit — das ist der Teil, den man als Bewegung sieht.
    sonnenstand: lauf?.stand ?? [
      z(A.sonnenstand[0], B.sonnenstand[0]),
      z(A.sonnenstand[1], B.sonnenstand[1]),
      z(A.sonnenstand[2], B.sonnenstand[2]),
    ] as const,
    belichtung: z(A.belichtung, B.belichtung),
    schatten: z(A.schatten ?? 1, B.schatten ?? 1),
    fenster: z(A.fenster ?? 0, B.fenster ?? 0),
    zenit: mischeFarbe(A.zenit, B.zenit, f),
    horizont: mischeFarbe(A.horizont, B.horizont, f),
    scheibe: lauf?.sonne ? lauf.scheibe : z(A.scheibe, B.scheibe) * (lauf?.scheibe ?? 1),
    hof: z(A.hof, B.hof),
    randFarbe: mischeFarbe(A.randFarbe, B.randFarbe, f),
    randStaerke: z(A.randStaerke, B.randStaerke),
    hemiBoden: mischeFarbe(A.hemiBoden ?? HEMI_BODEN, B.hemiBoden ?? HEMI_BODEN, f),
    himmelAnteil: z(A.himmelAnteil ?? 0.7, B.himmelAnteil ?? 0.7),
    // D746: Ohne eigenen Wert auf beiden Seiten bleibt die Vorgabe des Himmels.
    wolken: A.wolken === undefined && B.wolken === undefined ? undefined : z(A.wolken ?? WOLKEN_VORGABE, B.wolken ?? WOLKEN_VORGABE),
    klarverlauf: z(A.klarverlauf ?? 0, B.klarverlauf ?? 0),
    // D368: die Luft wandert mit (nur `?himmel=physik` liest sie).
    atmosphaere: mischeAtmosphaere(A.atmosphaere ?? ATMOSPHAERE_VORGABE, B.atmosphaere ?? ATMOSPHAERE_VORGABE, f),
  };
  if (!sonne || !lauf) return s;

  // Die Helligkeiten der gemischten Vorlagen bleiben erhalten. Nur der schmale
  // Saum zur Sonne bekommt Abendrot, auch wenn das Richtlicht schon beim Mond ist.
  const h = sonne.hoehe, azimut = sonne.azimut * Math.PI / 180;
  const kuehl = Math.max(0, Math.min(1, 1 - h / licht.morgen));
  const blau = hexLinear(STIMMUNG.nacht.sonne);
  const streulicht = (farbe: string) => mischeFarbe(farbe, mitLeuchtdichte(blau, farbe), kuehl);
  s.nebel = streulicht(s.nebel);
  s.himmel = streulicht(s.himmel);
  s.umgebung = streulicht(s.umgebung);
  s.hemiBoden = streulicht(s.hemiBoden ?? HEMI_BODEN);
  s.horizont = mischeFarbe(s.horizont, s.nebel, kuehl);
  s.kalender = {
    ost: Math.sin(azimut), sued: -Math.cos(azimut),
    saum: kuehl * Math.max(0, Math.min(1, (h - licht.nacht) / (licht.daemmerung - licht.nacht))),
  };
  if (lauf.mond) {
    // Die Stärke des Mondes bezieht sich auf Vollmond, nie auf die Tagessonne.
    s.sonne = STIMMUNG.nacht.sonne;
    s.sonneStaerke = STIMMUNG.nacht.sonneStaerke * lauf.staerke;
    s.hof = STIMMUNG.nacht.hof;
  }
  return s;
}
