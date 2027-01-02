/**
 * Die Hauptfigur (D175): Wahl aus dem Charakter-Editor und wie sie auf das Modell kommt.
 *
 * Modelle aus `tools/heldbau.py` (Quaternius Universal Base Characters + Modular Outfits, CC0):
 * eine Datei je Gestalt (Körper × Kleidung) unter `/figuren/held/`, alle Frisuren darin als
 * versteckte Netze `Haar_*`, die Clips gemeinsam in `held-clips.glb`.
 *
 * **Geschlecht und Körper sind getrennt.** Das Paket hat zwei Körper; wer „neutral" wählt, wählt den
 * Körper frei, und das Spiel spricht die Figur ohne Pronomen an. Männlich/weiblich setzen nur die
 * Vorgabe für den Körper — umstellen darf man ihn trotzdem.
 */
import { entwurf, FIGURENEDITOR, massstab, type Figurenform } from './figurenwahl.js';
import { formeGesicht, formeRumpf } from './gesichtsform.js';
import { drehtMit } from './unterarm.js';
import { FOERSTERSTOFF_STUFE, KOERPER_AN, menschlicheMasse } from './koerpermass.js';
import { faerbeOberteil, lagenShader } from './lagenstoff.js';
import { SCHNEIDER_AN, SCHNEIDER_FIGUREN, SCHNEIDER_TOENE, schneiderShader } from './schneiderstoff.js';
import { webShader } from './webstoff.js';
import * as THREE from 'three';
import { augenmitte, hautart, HAUTREZEPT_AN, HAUT_BILD_FARBE, HAUT_BILD_KOPF, HAUT_BILD_RELIEF, HAUT_ECKE, HAUT_ECKE_KOPF, HAUT_LICHT } from './hautrezept.js';
import { legeGesichtsformAn, type Gesichtsprofil } from './bewohnergesicht.js';
import { saumRadius } from './kleiderfall.js';
import { useSyncExternalStore } from 'react';
import { legeStraehnen, STRAEHNEN_AN, STRAEHNEN_DATEI } from './straehnen.js';
import { legeWimpern } from './wimpern.js';

export type Geschlecht = 'm' | 'w' | 'n';
export type Koerper = 'm' | 'w';
export type Kleid = 'waldlaeufer' | 'bauer';
export const HAARE = ['Buzzed', 'BuzzedFemale', 'SimpleParted', 'Long', 'Buns', 'Kahl'] as const;
export type Haar = typeof HAARE[number];

export interface HeldWahl {
  form?: Figurenform;
  name: string;
  geschlecht: Geschlecht;
  koerper: Koerper;
  kleid: Kleid;
  haar: Haar;
  bart: boolean;
  /** 0 = hell … 1 = dunkel. */
  haut: number;
  /** Haarfarbe als CSS-Farbe. */
  haarfarbe: string;
  /** Tönung der Kleidung (D177, Bewohner aus `farben.oberteil`); ohne Angabe die Textur. */
  kleidfarbe?: string;
  /** Nur die Bewohner tragen ein festes, ortsgebundenes Profil. */
  gesichtsprofil?: Gesichtsprofil;
  /** Eigenes Modell eines Bewohners (`FEINE_BEWOHNER`), mit `?heldfein=0` leer. */
  eigen?: string;
}

export const HAARNAMEN: Record<Haar, string> = {
  Buzzed: 'kurz geschoren', BuzzedFemale: 'kurz, weich', SimpleParted: 'gescheitelt', Long: 'lang',
  Buns: 'hochgesteckt', Kahl: 'kahl',
};
/** D1355: Der feine Kopf trägt unter `Long` das zurückgebundene Haar mit Knoten, kein offenes langes. */
export const haarname = (h: Haar, w: Pick<HeldWahl, 'koerper' | 'kleid'>): string => h === 'Long' && gestaltPfad(w).endsWith('-fein.glb') ? 'zurückgebunden' : HAARNAMEN[h];
export const KLEIDNAMEN: Record<Kleid, string> = { waldlaeufer: 'Waldläufer', bauer: 'Landvolk' };
export const HAARFARBEN = ['#2a1d15', '#4a3020', '#7a5230', '#a8763f', '#c9a36a', '#8a8580', '#6b2a1c', '#423325'];

const BEWOHNER_GESTALT: Record<string, { koerper: 'm' | 'w'; kleid: 'waldlaeufer' | 'bauer'; alt?: boolean }> = {
  alte: { koerper: 'w', kleid: 'bauer', alt: true }, arbeiter: { koerper: 'm', kleid: 'bauer' },
  baeuerin: { koerper: 'w', kleid: 'bauer' }, bauer: { koerper: 'm', kleid: 'bauer' },
  bursche: { koerper: 'm', kleid: 'waldlaeufer' }, foerster: { koerper: 'm', kleid: 'waldlaeufer' },
  magd: { koerper: 'w', kleid: 'bauer' }, wanderer: { koerper: 'm', kleid: 'waldlaeufer' },
  werkfrau: { koerper: 'w', kleid: 'waldlaeufer' }, wirt: { koerper: 'm', kleid: 'bauer' },
};
/**
 * Bewohner mit eigenem Modell (nicht mit `?heldfein=0`), nach Ort (D920, D929): `<datei>-fein.glb` für die Nähe, `<datei>-fern.glb` für die Ferne.
 * Haut und Haar stammen aus der Vorlage; `tools/fernfigur.mjs` backt dieselben Werte in die Fernstufe.
 */
const FEINE_BEWOHNER: Partial<Record<string, { figur: string; datei: string; haut: number; haarfarbe: string }>> = {
  'dorf-magd': { figur: 'magd', datei: 'w-magd', haut: .28, haarfarbe: '#403a33' },
  'dorf-bursche': { figur: 'bursche', datei: 'm-bursche', haut: .28, haarfarbe: '#625644' },
  'dorf-wirt': { figur: 'wirt', datei: 'm-wirt', haut: .28, haarfarbe: '#5e5146' },
  'dorf-alte': { figur: 'alte', datei: 'w-alte', haut: .28, haarfarbe: '#857f76' },
  // D1353, D1354: Förster und Schmiedin, Vorgabe seit 26.12.2026 (Freigabe Flo), `?dorfneu=0` zeigt die alten.
  ...(typeof location === 'undefined' || new URLSearchParams(location.search).get('dorfneu') !== '0' ? {
    'dorf-foerster': { figur: 'foerster', datei: 'm-foerster', haut: .28, haarfarbe: '#a8a294' },
    'dorf-schmied': { figur: 'werkfrau', datei: 'w-schmiedin', haut: .28, haarfarbe: '#35302c' },
  } : {}),
};
/**
 * Bewohner als leichte Gestalt (D176): Körper und Kleid je Figur, Haar und Hautton aus einer Saat
 * aus Figur und Blick — dieselbe Person draussen (`RegionsSzene`) und drinnen (`ui/Stube`, D242).
 */
export function bewohnerWahl(figur: string, blick: number, farben?: Partial<Record<string, string>>, ortId?: string): HeldWahl | null {
  const g = BEWOHNER_GESTALT[figur];
  if (!g) return null;
  const saat = Math.abs(Math.round(blick * 7919 + figur.length * 104729)), ort = HELDFEIN && ortId ? FEINE_BEWOHNER[ortId] : undefined, fein = ort?.figur === figur ? ort : undefined;
  const haare: Haar[] = g.koerper === 'm' ? ['Buzzed', 'SimpleParted', 'Kahl', 'Long'] : ['Long', 'Buns', 'BuzzedFemale', 'SimpleParted'];
  return {
    name: figur, geschlecht: g.koerper, koerper: g.koerper, kleid: g.kleid,
    haar: fein ? 'Long' : haare[saat % haare.length], bart: g.koerper === 'm' && saat % 3 === 0,
    haut: fein?.haut ?? ((saat >> 3) % 10) / 12, haarfarbe: fein ? fein.haarfarbe : g.alt ? '#8a8580' : farben?.haar ?? HAARFARBEN[(saat >> 5) % 5],
    // D177: die Jackenfarbe aus dem Inhalt tönt die Kleidung — jeder Bewohner bleibt erkennbar.
    kleidfarbe: farben?.oberteil,
    gesichtsprofil: ortId === 'dorf-magd' && figur === 'magd' ? 'magd'
      : ortId === 'dorf-wirt' && figur === 'wirt' ? 'wirt'
      : ortId === 'steinbruch-wart' && figur === 'arbeiter' ? 'wart' : undefined,
    eigen: fein?.datei,
  };
}

/** Die feinen Figuren sind seit D1346 Vorgabe, `?heldfein=0` zeigt die alten. */
const HELDFEIN = typeof location === 'undefined' || new URLSearchParams(location.search).get('heldfein') !== '0';

const KOPFLICHT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kopflicht') === '1';

/** D1822: Ihr Dunkelbraun, am Hinterkopf gegen `g150-brachgaengerin-vorn-02` gemessen: #423325 lag dort 30 % zu dunkel und fast grau (Rot zu Blau 1,45 statt 2,0), #4f3927 trifft beides. Erst mit `?gangkleid=1`, gespeicherte Figuren eingeschlossen. */
export const haarbraun = (w: Pick<HeldWahl, 'koerper' | 'haarfarbe' | 'eigen'>, gangkleid = GANGKLEID_AN): string => gangkleid && w.koerper === 'w' && !w.eigen && w.haarfarbe === '#423325' ? '#4f3927' : w.haarfarbe;

/** D939: Die feine Brachgängerin startet mit dem dunklen Braun der Vorlage; mit dem alten Strähnenbild musste es #2a1d15 sein, seit D1228 (`Haarfoto rein`) traf #4a3020 die Helligkeit des Fotos. D1341: Rot zu Blau lag damit bei 4,3 statt 2,0, #423325 ist gleich hell und liegt dazwischen: Ein noch kühlerer Ton (#3d342a) stand im Spiel schwarzgrau da. Eine gespeicherte Wahl bleibt, wie sie ist. */
export const STANDARD_HELD: HeldWahl = {
  name: 'Wanderin', geschlecht: 'w', koerper: 'w', kleid: 'waldlaeufer', haar: 'Long', bart: false,
  haut: 0.4, haarfarbe: '#423325',
};

/** D176: Bewohner tragen die leichten Gestalten. Die aus `FEINE_BEWOHNER` haben ihr eigenes leichtes Modell (D920, `tools/fernfigur.mjs`), die Magd samt ihren Bewegungen. */
export function bewohnerPfad(w: Pick<HeldWahl, 'koerper' | 'kleid' | 'eigen'>, schneider = SCHNEIDER_AN): string {
  if (schneider && SCHNEIDER_FIGUREN.has(w.eigen ?? '')) return `/figuren/held/${w.eigen}-schneider-fern.glb`;
  return w.eigen ? `/figuren/held/${w.eigen}-fern.glb` : `/figuren/held/${w.koerper}-${w.kleid}-leicht.glb`;
}
/** D920: feine Fassung für die Nähe (`src/scenes/nahfigur.ts`, Stube). `null` heisst, das leichte Modell gilt überall. */
export function bewohnerNahPfad(w: Pick<HeldWahl, 'eigen'> | null, stoffprobe: boolean | 4 | 5 = FOERSTERSTOFF_STUFE, schneider = SCHNEIDER_AN): string | null {
  if (schneider && SCHNEIDER_FIGUREN.has(w?.eigen ?? '')) return `/figuren/held/${w!.eigen}-schneider.glb`;
  // D1575: Lokaler Vite-Pfad, ausserhalb von Auslieferung und Precache.
  if (stoffprobe && w?.eigen === 'm-foerster') return `/.cache/d1575-foerster-${stoffprobe === 5 ? 5 : 4}.glb`;
  return w?.eigen ? `/figuren/held/${w.eigen}-fein.glb` : null;
}
/** D1825: Zur neu geschneiderten Brachgängerin gehört der hellere, lockere Dutt. */
export const straehnenFigur = (w: Pick<HeldWahl, 'koerper' | 'kleid'>, gangkleid = GANGKLEID_AN): string => `${gangkleid && w.koerper === 'w' && w.kleid === 'waldlaeufer' ? 'gangkleid/' : ''}${w.koerper}-${w.kleid}`;
/** D1818: `?gangkleid=1` zeigt die Brachgängerin mit neu geschneiderter Hose und geformten Ärmeln. Vorgabe aus, bis Flo den Vergleich gesehen hat. */
export const gangkleidGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('gangkleid') === '1';
const GANGKLEID_AN = typeof location !== 'undefined' && gangkleidGewaehlt(location.search);
/** D760: Die Brachgängerin (Waldläuferin) hat ein eigenes Modell aus `tools/heldfein.mjs`, seit D1343 auch der Brachgänger. */
export function gestaltPfad(w: Pick<HeldWahl, 'koerper' | 'kleid'>, gangkleid = GANGKLEID_AN): string {
  const fein = HELDFEIN && w.kleid === 'waldlaeufer' ? '-fein' : '';
  // Gleicher Dateiname im Unterordner: Skelett, Griffe, Haar und Waffenhalter hängen am Namen und gelten für beide Fassungen.
  return `/figuren/held/${gangkleid && fein && w.koerper === 'w' ? 'gangkleid/' : ''}${w.koerper}-${w.kleid}${fein}.glb`;
}
/** D1340: Auf dem feinen Kopf sitzt bisher nur das zurückgebundene Haar sauber, die alten Blöcke (auch der Bart) passen nicht auf ihn. */
const FEINE_FRISUREN: readonly Haar[] = ['Long'];
/** Frisuren, die der Editor zu dieser Gestalt anbietet. */
export const frisuren = (w: Pick<HeldWahl, 'koerper' | 'kleid'>): readonly Haar[] => gestaltPfad(w).endsWith('-fein.glb') ? FEINE_FRISUREN : HAARE;
/** Bart gibt es nur, wo ein passendes Netz dazu gehört. */
export const bartMoeglich = (w: Pick<HeldWahl, 'koerper' | 'kleid'>): boolean => !gestaltPfad(w).endsWith('-fein.glb');
/**
 * Was die Figur wirklich trägt. Die Wahl im Spielstand bleibt unangetastet: Wer die Kleidung oder den Körper wechselt, findet seine alte Frisur wieder.
 * `fein` = das Modell trägt den feinen Kopf, erkannt am Modell selbst, damit Nah- und Fernfassung nicht verwechselt werden.
 */
export const gezeigteFrisur = (w: Pick<HeldWahl, 'haar' | 'bart'>, fein: boolean): { haar: Haar; bart: boolean } => fein ? { haar: FEINE_FRISUREN.includes(w.haar) ? w.haar : FEINE_FRISUREN[0]!, bart: false } : { haar: w.haar, bart: w.bart };
const istFein = (obj: THREE.Object3D): boolean => { let fein = false; obj.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) if (x.name.endsWith('Kopfatlas')) fein = true; }); return fein; };
export const HELD_CLIPS = '/figuren/held/held-clips.glb';

/** Anrede ohne Pronomen für „neutral" — die Texte des Spiels nehmen den Namen. */
export function pronomen(g: Geschlecht): { er: string; sein: string } {
  return g === 'm' ? { er: 'er', sein: 'sein' } : g === 'w' ? { er: 'sie', sein: 'ihr' } : { er: '', sein: '' };
}

/** Knochen des neuen Skeletts für Sitzpose und Waffen (UE-Mannequin). */
export const HELD_KNOCHEN = {
  hand: 'hand_r',
  // D429: die linke Hand — an der Fällaxt hält sie das Stielende (`gleiteAmStiel`, `src/kampf/waffenhand.ts`).
  handL: 'hand_l',
  ol: 'thigh_l', or: 'thigh_r', ul: 'calf_l', ur: 'calf_r', fl: 'foot_l', fr: 'foot_r',
  al: 'upperarm_l', ar: 'upperarm_r', el: 'lowerarm_l', er: 'lowerarm_r',
} as const;

/**
 * Hautton (D176): nicht mehr als Tönung (die mittlere Textur liess sich nur abdunkeln — helle Töne
 * wurden flau), sondern im Shader: Die Helligkeit der Textur bleibt als Zeichnung, der Farbton kommt
 * von hier. Farben linear, von hell (#e8bda0) bis dunkel (#4e3224).
 */
export function hautFarbe(haut: number): THREE.Color {
  const hell = new THREE.Color('#e8bda0'), dunkel = new THREE.Color('#4e3224');
  return hell.lerp(dunkel, Math.max(0, Math.min(1, haut)));
}
/** Mittlere Leuchtdichte der Hauttexturen (linear), gemessen im Editorbild — die Zeichnung um 1. */
const HAUT_MITTEL = 0.22;
/** Farbausgleich der Kopfatlanten (D925): Sie sind gegen das Zielbild im kühlen Licht des Prüfstands gemischt und dadurch zu rot
 * (Rückstrahlung Grün zu Rot 0,33 und 0,36). Im Spiel stand die Haut im Schatten ziegelrot. Mit diesem Faktor sind es 0,43 und 0,46;
 * echte helle Haut liegt um 0,55, dort kippt sie in der Sonne unter der Tonwertkurve ins Sandige. `tools/fernfigur.mjs` rechnet gleich. */
export const HAUT_AUSGLEICH = [1, 1.28, 1.42] as const;

/** Wie weit Licht in der Haut hinter die Schattengrenze läuft, je Farbe, als Anteil des Krümmungsradius (D925). Rot streut am weitesten, einige Millimeter; auf Wange und
 * Stirn mit gut 3 cm Radius sind das rund 0,1. Die Werte sind am Bild eingestellt, eine Messquelle liegt nicht vor. Vorher stand Rot auf 0,34: So weit reicht es höchstens an der
 * Nasenspitze, und die halbe Wange glühte rot, sobald der Streifen nicht mehr abgeschnitten war. */
const STREUWEITE = [.1, .062, .045];
/** D1349: Was in der Haut streut, verwischt ihr Relief, Rot am stärksten. Anteil der glatten Fläche (ohne Normalenkarte) je Farbe. Vorher las auch das Rot jede Pore, und der Saum
 * an der Schattengrenze zerfiel in rote Flecken. Am Bild eingestellt. */
const GLATT = [.85, .7, .6];
/** So viel ihrer Farbigkeit behält Haut im Umgebungslicht (D928). Die Tonwertkurve steigert dunkle Farben: Auf der verschatteten Wange der Magd standen Rot zu Grün 5,2 zu 1, auf der Vorlage 3,0, bei gleichem
 * Haarton in Sonne und Schatten. Das ist ein Ausgleich fürs Bild, in der Haut selbst passiert es nicht. */
const SCHATTENFARBE = .72;
/** D1222: Himmel im Auge, als Vielfaches der mittleren Himmelshelligkeit: Gespiegelt wird der helle Himmel über dem Horizont, nicht das Mittel der
 * Halbkugel. 0 schaltet ab, ebenso `?augenhimmel=0`. */
const AUGENHIMMEL = { value: typeof location !== 'undefined' && new URLSearchParams(location.search).get('augenhimmel') === '0' ? 0 : 6 };
/** D1221: Gesichter beschatten sich selbst (`tools/selbstschatten.mjs`, Eckfeld `_frei`). `?selbstschatten=0` zeigt den alten Stand zum Vergleich. */
const SELBSTSCHATTEN = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('selbstschatten') === '0');
/** Bedingung aus `kuerzeSonnenlicht` (`../scenes/sonnenschatten.ts`), die das Hautlicht für seinen Streulichtstreifen erweitert. */
export const SONNENSEITE = 'dot(geometryNormal, directLight.direction) > 0.0';
/** Stoffanteil, Erdsaum. Die Metallic-Karte schützt Schnallen und Beschläge. */
function kleiderwerte(name: string): THREE.Vector2 {
  if (name.includes('_Feet')) return new THREE.Vector2(.12, 1);
  if (name.includes('_Legs')) return new THREE.Vector2(1, .42);
  if (/_Belt(?:_|$)|_Bracer|_Pauldron/.test(name)) return new THREE.Vector2(.08, 0);
  return new THREE.Vector2(1, 0);
}

const KLEIDER_GLSL = /* glsl */ `
varying vec3 vKleiderPos;
uniform vec2 uKleiderwerte;

float kleiderFleck(vec3 p) {
  p = sin(p * vec3(2.11, 2.73, 1.93) + p.yzx * vec3(.87, .56, 1.31));
  return .5 + .5 * p.x * p.y * p.z;
}
`;

const KLEIDER_ALTERUNG_GLSL = /* glsl */ `
  float faser = uKleiderwerte.x;
  float lederStoff = 1.0 - smoothstep(.06, .42, metalnessFactor);
  float fleck = kleiderFleck(vKleiderPos * 6.3);
  float aufgeraut = smoothstep(.46, .86, fleck * .76 + .24 * kleiderFleck(vKleiderPos * 19.0));
  // Die eingebettete Albedo behält die Konturen von Nähten, Säumen und Schnallen.
  vec3 getragen = diffuseColor.rgb * mix(vec3(1.10, 1.09, 1.06), vec3(.76, .78, .74), fleck);
  getragen = mix(getragen, vec3(dot(getragen, vec3(.2126, .7152, .0722))), .16 + .13 * aufgeraut);
  #ifdef USE_MAP
    // Fadenkreuzung im Stoff. Vor der Subpixelgrenze ausblenden.
    vec2 fadenuv = vMapUv * 248.0;
    vec2 faden = cos(fadenuv * 6.2831853);
    float fadendeckung = 1.0 - smoothstep(.22, .58, max(fwidth(fadenuv.x), fwidth(fadenuv.y)));
    getragen *= 1.0 + faser * fadendeckung * (.034 * faden.x + .022 * faden.y + .014 * faden.x * faden.y);
  #endif
  // Im Modell jedes Schuhs bzw. Hosenbeins liegt der Saum am unteren Rand der Bindepose.
  float erde = (1.0 - smoothstep(-.84, -.27 + .38 * fleck, vKleiderPos.y)) * uKleiderwerte.y;
  vec3 staubig = mix(getragen * vec3(.78, .74, .65), vec3(.15, .107, .067), .37 + .11 * aufgeraut);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(getragen, staubig, erde * (.50 + .48 * fleck)), lederStoff);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, .69 + .20 * faser + .08 * aufgeraut), lederStoff);
`;

// Mikrorelief über der vorhandenen Normalenkarte. Die UVs bewegen sich mit
// dem Kleid. Bei kleinen Bildflächen bleibt nur die gebackene Normalenkarte.
const KLEIDER_OBERFLAECHE_GLSL = /* glsl */ `
#ifdef USE_MAP
  vec2 stoffUV = vMapUv * vec2(192.0, 224.0);
  vec2 lederUV = mat2(.8, -.6, .6, .8) * vMapUv * 132.0;
  vec2 fadengang = cos(stoffUV * 6.2831853);
  float gewebe = dot(fadengang, vec2(.5, .35)) + .15 * fadengang.x * fadengang.y;
  float narbung = sin(lederUV.x * 6.2831853 + .8 * sin(lederUV.y * 6.2831853))
                * cos(lederUV.y * 6.2831853 + .55 * sin(lederUV.x * 3.1415927));
  float stoff = uKleiderwerte.x;
  vec2 stoffbreite = fwidth(stoffUV);
  vec2 lederbreite = fwidth(lederUV);
  float fadenSicht = 1.0 - smoothstep(.18, .45, max(stoffbreite.x, stoffbreite.y));
  float narbenSicht = 1.0 - smoothstep(.18, .45, max(lederbreite.x, lederbreite.y));
  vec2 relief = mix(vec2(dFdx(narbung), dFdy(narbung)) * (.000045 * narbenSicht),
                    vec2(dFdx(gewebe), dFdy(gewebe)) * (.000065 * fadenSicht), stoff);
  float organisch = 1.0 - smoothstep(.06, .42, metalnessFactor);
  vec3 dxKleid = dFdx(-vViewPosition);
  vec3 dyKleid = dFdy(-vViewPosition);
  vec3 rxKleid = cross(dyKleid, normal);
  vec3 ryKleid = cross(normal, dxKleid);
  float detKleid = dot(dxKleid, rxKleid) * faceDirection;
  vec3 neigung = sign(detKleid) * (relief.x * rxKleid + relief.y * ryKleid)
               / max(abs(detKleid), 1e-10);
  neigung *= organisch * (.20 / max(.20, length(neigung)));
  normal = normalize(normal - neigung);
  // Leder zeigt breitere Glanzunterschiede, Gewebe bleibt matter. Die
  // gebackene Rauheit bleibt der dominierende Beitrag, Metall bleibt frei.
  float zielRau = mix(.60 + .06 * narbung * narbenSicht, .86 + .04 * gewebe * fadenSicht, stoff);
  roughnessFactor = mix(roughnessFactor, zielRau, .35 * organisch);
#endif
`;

const brauen = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Vertikale Brauenstärke im Binderaum reduzieren, dem gemessenen Bogen folgen. */
function schmalereBrauen(basis: THREE.BufferGeometry): THREE.BufferGeometry {
  const alt = brauen.get(basis);
  if (alt) return alt;
  // Beide Exporte vereinen Wimpern und Brauen. Der Zwischenraum liegt in
  // quantisierten Modellkoordinaten bei −0,085 (breit) bzw. 0 (schmal).
  const anzahl = basis.getAttribute('position').count;
  if (anzahl !== 646 && anzahl !== 912) return basis;
  const grenze = anzahl === 646 ? -.085 : 0;
  const geo = basis.clone();
  const p = geo.getAttribute('position');
  const felder = Array.from({ length: 12 }, () => ({ unten: Infinity, oben: -Infinity }));
  const feld = (x: number) => Math.min(felder.length - 1, Math.floor(Math.abs(x) * felder.length));
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= grenze) continue;
    const f = felder[feld(p.getX(i))], y = p.getY(i);
    f.unten = Math.min(f.unten, y);
    f.oben = Math.max(f.oben, y);
  }
  const mitte = (i: number, ersatz: number) => {
    const f = felder[i];
    return f && Number.isFinite(f.unten) ? (f.unten + f.oben) / 2 : ersatz;
  };
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= grenze) continue;
    const x = Math.abs(p.getX(i)), y = p.getY(i);
    const lage = x * felder.length - 0.5;
    const links = Math.floor(lage);
    const standard = mitte(feld(x), y);
    const a = mitte(links, standard), b = mitte(links + 1, standard);
    const bogen = a + (b - a) * (lage - links);
    const band = felder[feld(x)];
    const m = Math.max(band.unten, Math.min(band.oben, bogen));
    const staerke = 0.59 + 0.16 * Math.sin(Math.PI * Math.min(x, 1));
    p.setY(i, m + (y - m) * staerke);
  }
  p.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  brauen.set(basis, geo);
  brauen.set(geo, geo);
  return geo;
}

/** Hautzeichnung und Stoffabrieb verändern die Oberflächeneigenschaften vor der
 * PBR-Beleuchtung. Die Gestalten beziehen Licht, Schatten und Reflexe aus der Spielszene. */
/**
 * D1226: Glanz entlang der Strähne. Ein Haar ist ein Zylinder und spiegelt quer zu seiner Richtung, deshalb liegt der Glanz als
 * Band über dem Kopf: ein schmaler Streif in Lichtfarbe, zur Wurzel versetzt, und ein breiterer in Haarfarbe zur Spitze hin
 * (nach Kajiya/Kay und Marschner, vereinfacht). Jede Strähne versetzt das Band ein wenig, sonst stünde es als glatter Reif da.
 */
const STRICHGLANZ = `#include <lights_physical_pars_fragment>
        varying vec3 vHaarStrich; vec3 haarStrich; float haarVersatz, haarHell, haarGruen;
        float haarBand(const in vec3 t, const in vec3 h, const in float schaerfe) { float c = dot(t, h); return pow(max(0., 1. - c * c), schaerfe); }
        void haarlicht(const in IncidentLight licht, const in vec3 ort, const in vec3 n, const in vec3 blick, const in vec3 lack, const in PhysicalMaterial roh, inout ReflectedLight aus) {
          PhysicalMaterial stoff = roh; stoff.diffuseContribution.g *= haarGruen;
          RE_Direct_Physical(licht, ort, n, blick, lack, stoff, aus);
          // D1229: An der Schattengrenze null. Vorher lief die Streuung über sie hinaus, die Schattenkarte schnitt sie als harte Linie quer über den Kopf ab.
          float auf = clamp(dot(n, licht.direction), 0., 1.);
          aus.directDiffuse += licht.color * BRDF_Lambert(stoff.diffuseContribution) * (.46 * auf * (1.5 - .5 * auf) - auf);
          vec3 h = normalize(licht.direction + blick);
          float offen = min(1., 1.4 * auf);
          vec3 band = vec3(.035) * haarBand(normalize(haarStrich + n * (haarVersatz - .07)), h, 50.) + stoff.diffuseContribution * .2 * haarBand(normalize(haarStrich + n * (haarVersatz + .12)), h, 12.);
          aus.directSpecular += licht.color * offen * haarHell * band;
        }
        void haarstreuung(const in vec3 licht, const in vec3 ort, const in vec3 n, const in vec3 blick, const in vec3 lack, const in PhysicalMaterial roh, inout ReflectedLight aus) {
          PhysicalMaterial stoff = roh; stoff.diffuseContribution.g *= .5 + .5 * haarGruen; // Im kühlen Himmelslicht stand Graubraun sonst pflaumenfarben.
          RE_IndirectDiffuse_Physical(licht * 1.4, ort, n, blick, lack, stoff, aus);
        }
        #undef RE_Direct
        #define RE_Direct haarlicht
        #undef RE_IndirectDiffuse
        #define RE_IndirectDiffuse haarstreuung`;
function figurShader(mat: THREE.MeshStandardMaterial, ton: THREE.Color | null, kleid: THREE.Vector2 | null = null, oberflaeche = false, haar = false, brauenton: THREE.Color | null = null, kopflicht = false): void {
  if (ton) {
    const u = (mat.userData.haut ??= { value: ton.clone() }) as { value: THREE.Color };
    u.value.copy(ton);
    mat.color.set(1, 1, 1);
  }
  if (brauenton) ((mat.userData.brauen ??= { value: new THREE.Color() }) as { value: THREE.Color }).value.copy(brauenton);
  const haut = !!ton;
  /** D1226: Nur das Strähnenbild `Haarfoto` läuft auf jeder Karte von der Wurzel zur Spitze (`tools/haarfoto.mjs`), dort glänzt das Haar entlang der Strähne. */
  const strich = haar && !!mat.alphaTest && !!mat.map?.name.startsWith('Haarfoto');
  const rezept = !!brauenton && !!mat.userData.hautMitte;
  const schluessel = (rezept ? 'haut1819-' : '') + (kopflicht ? 'brachland-brachgaengerin-kopflicht-v3' : haar ? (strich ? 'brachland-haar-strich-v7' : mat.alphaTest ? 'brachland-haar-karten-v6' : 'brachland-haar-v1') + (mat.userData.haarrand ? '-rand' : '') : haut ? (brauenton ? 'brachland-figur-kopfatlas-v10' : 'brachland-figur-haut-v3') : kleid ? (oberflaeche ? 'brachland-figur-kleidung-oberflaeche' : 'brachland-figur-kleidung-v2') : 'brachland-figur-v2');
  if (mat.userData.figurShader === schluessel) return;
  mat.userData.figurShader = schluessel;
  const rand = !!mat.userData.haarrand;
  mat.onBeforeCompile = sh => {
    let f = sh.fragmentShader;
    if (haar) {
      // Haarkarten sind glatte Flächen: Im Streiflicht glänzten sie am Scheitel silbern, wo echte Strähnen einander verdecken.
      // Die geschlossene Kopfhaut darunter (letztes Achtel des Strähnenbilds) glänzt noch weniger (D922).
      const karten = mat.alphaTest ? '(vMapUv.x > .875 ? .06 : .3)' : '.74';
      // Strähnen im Binderaum. Zwei ungleich breite, geschwungene Lagen.
      // Unterhalb der Pixelauflösung beide Lagen getrennt ausblenden.
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHaarPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaarPos = position;');
      f = f.replace('#include <common>', `#include <common>
        varying vec3 vHaarPos;
        float haarFaser(float phase) {
          return cos(6.2831853 * phase) * (1.0 - smoothstep(.18, .46, fwidth(phase)));
        }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            vec3 p = vHaarPos;
            // Der Umfang um die Kopfmitte bleibt auch im Profil quer zur Wuchsrichtung.
            // Ganze Umläufe halten die Naht am Hinterkopf geschlossen.
            float radius = length(p.xz);
            float winkel = atan(p.x, p.z + .0001);
            float umfang = winkel * .159154943 + .003 * sin(7. * winkel + 2. * p.y);
            float deckung = smoothstep(.16, .43, radius);
            float strich = umfang * 133. + .44 * sin(207.34512 * umfang + 2. * p.y);
            diffuseColor.rgb *= 1. + deckung * (.057 * haarFaser(strich) + .038 * haarFaser(243. * umfang + .8 * sin(119.38052 * umfang)));
          }`)
        // D929: Helles Haar streut das Licht mehrfach, zwischen seinen Strähnen wird es kaum dunkel. Ohne das stand weisses Haar als Drahtgeflecht auf grauen Flächen. Dunkles Haar bleibt unverändert.
        .replace('#include <map_fragment>', mat.alphaTest ? `#include <map_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * .46, ${strich ? '.22' : '.55'} * smoothstep(.5, .9, (diffuse.r + diffuse.g + diffuse.b) / 3.));` : '#include <map_fragment>')
        // Karten hinter dem Scheitel zeigen ihre Unterseite. Umgedreht wären ihre Normalen schwarz (D922), die Wölbung des Kopfs trägt das Licht.
        .replace('#include <normal_fragment_begin>', mat.alphaTest ? '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif' : '#include <normal_fragment_begin>')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          material.specularColor *= ${karten};
          material.specularColorBlended *= ${karten};
          material.specularF90 *= ${karten};`);
      // D1404: Deckende Stellen hat der harte Durchgang schon beleuchtet. Der weiche rechnete sie ein zweites Mal und legte dieselbe Farbe über sich selbst.
      if (rand) f = f.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (diffuseColor.a > .8) discard;');
      if (strich) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _strich;\nvarying vec3 vHaarStrich;').replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
          vHaarStrich = _strich.xyz;
          #ifdef USE_SKINNING
            vHaarStrich = (skinMatrix * vec4(vHaarStrich, 0.)).xyz;
          #endif
          vHaarStrich = normalMatrix * vHaarStrich;`);
      if (strich) f = f.replace('#include <lights_physical_pars_fragment>', () => STRICHGLANZ).replace('#include <lights_physical_fragment>', () => `
          // D1229: Zwischen den Strähnen läuft das Licht mehrfach durch Farbstoff, der Grün stärker schluckt als Rot. Ohne das stand Braun in der Sonne 2 bis 6 Grad gelber als im Foto. Graues Haar hat kaum Farbstoff.
          haarGruen = 1. - .16 * clamp(1. - diffuse.b / max(diffuse.r, .001), 0., 1.);
          #include <lights_physical_fragment>
          {
            vec3 t = vHaarStrich; // D1229: Aus den Bildableitungen war die Richtung je Dreieck eine andere, einzelne Kartenstücke leuchteten auf.
            haarStrich = dot(t, t) > 0. ? normalize(t) : vec3(0.);
            haarVersatz = .3 * (sampledDiffuseColor.g - .3); haarHell = smoothstep(.04, .5, sampledDiffuseColor.g);
          }`);
    }
    if (kleid) {
      sh.uniforms.uKleiderwerte = { value: kleid };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vKleiderPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKleiderPos = position;');
      f = f.replace('#include <common>', '#include <common>\n' + KLEIDER_GLSL)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + KLEIDER_ALTERUNG_GLSL);
      if (oberflaeche) {
        f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + KLEIDER_OBERFLAECHE_GLSL);
      }
    }
    if (haut) {
      sh.uniforms.hautTon = mat.userData.haut;
      if (brauenton) { sh.uniforms.brauenTon = mat.userData.brauen as { value: THREE.Color }; sh.uniforms.augenhimmel = mat.userData.augenhimmel = AUGENHIMMEL; }
      f = (brauenton ? 'uniform vec3 brauenTon;\nuniform float augenhimmel;\n' : '') + 'uniform vec3 hautTon;\n' + f.replace('#include <map_fragment>', `#include <map_fragment>
      ${brauenton ? 'vec3 bildfarbe = diffuseColor.rgb;' : ''}
      float hautL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      // Lokale Farbabweichungen der Vorlage erhalten, die Helligkeit des
      // gewählten Hauttons bleibt dabei unabhängig von der Lippenfarbe.
      vec3 zeichnung = diffuseColor.rgb / max(hautL, 0.015);
      vec3 ton = hautTon * mix(vec3(1.), clamp(zeichnung / vec3(1.70, .85, .46), ${brauenton ? '.0, 3.' : '.44, 1.65'}), .80);
      ${brauenton ? `ton *= vec3(${HAUT_AUSGLEICH.map(v => v.toFixed(2)).join(', ')});` : ''}
      ${kopflicht ? `// D1239: erste Insel von INSELN, Stirn links, Kinn rechts. Zu den Nähten auslaufen.
      vec2 atlas = vMapUv * 2048.;
      float seitlich = abs(atlas.y - 965.);
      gesicht = vColor.a > .75 ? (1. - smoothstep(780., 1016., atlas.x)) * (1. - smoothstep(260., 500., seitlich)) : 0.;
      // D922: Wange R/G 1,46 gegen 1,39. Grün und Blau gemeinsam, vor dem Helligkeitsausgleich.
      // Die Weißlichtprobe ist bereits kühler als das Ziel. Nur den warmen
      // Anteil der gerichteten Quelle ausgleichen (siehe hautlicht).
      // augenbild (menschhaut.mjs) und Editor verwenden dieselben Übergänge in mm.
      // heldfein.mjs legt 26 mm auf 440 Pixel. Die Hornhaut hat eine eigene Maske.
      float augenabstandMm = length(atlas - vec2(1284.,1060.)) * (26. / 440.);
      float irisFasern = vColor.a > .25 && vColor.a < .75 ?
        smoothstep(1.8, 2.1, augenabstandMm) * (1. - smoothstep(5.6, 6.4, augenabstandMm)) : 0.;
      // G150 frontal gegen Weißlichtprobe, Median im Faserring, sRGB nach linear.
      bildfarbe *= mix(vec3(1.), vec3(1.30, 1.36, 1.52), irisFasern);` : ''}
      float helligkeit = dot(hautTon, vec3(.2126, .7152, .0722));
      ton *= helligkeit / max(dot(ton, vec3(.2126, .7152, .0722)), .001);
      diffuseColor.rgb = ton * clamp(hautL / ${HAUT_MITTEL.toFixed(3)}, ${brauenton ? '0.04' : '0.35'}, 1.8);
      ${brauenton ? `// D760: Der Kopfatlas trägt Haut (1), Augen und Mund (0,5) und Brauen (0) in einem Netz.
      diffuseColor.rgb = vColor.a > .75 ? diffuseColor.rgb : vColor.a > .25 ? bildfarbe : brauenTon;
      // D922: Haarwurzeln und Stoppeln sind auf die Haut gemalt. Zwischen ihnen glänzt nichts, sonst steht am Ansatz im Streiflicht ein heller Streif.
      // D1401: Zwischen .8 und 1 trägt die Deckkraft den Glanz: Stirn, Nase und Lippe fettig, die Wange matt. Ältere Köpfe stehen überall auf 1.
      float hautglanz = vColor.a > .75 ? mix(.4, 1., smoothstep(.8, 1., vColor.a)) * mix(.12, 1., smoothstep(.22, .62, hautL / ${HAUT_MITTEL.toFixed(3)})) : 1.;` : ''}${rezept ? HAUT_BILD_FARBE : ''}`);
      if (rezept) {
        sh.uniforms.hautMitte = { value: mat.userData.hautMitte }; sh.uniforms.hautArt = { value: mat.userData.hautArt };
        f = HAUT_BILD_KOPF + '\n' + f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + HAUT_BILD_RELIEF);
        sh.vertexShader = HAUT_ECKE_KOPF + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + HAUT_ECKE);
      }
      if (brauenton) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor *= hautglanz; material.specularColorBlended *= hautglanz; material.specularF90 *= hautglanz;`);
    }
    if (kopflicht) {
      // Die eingebackene Verdeckung (heldfein.mjs) gehört zum Himmelslicht. Um die Lider
      // verdunkelte sie auch die Sonne, die schon mit _frei und Schlagschatten ankommt.
      f = f.replace('#include <color_fragment>', `
        float lid = gesicht * (1. - smoothstep(32., 80., abs(atlas.x - 575.)))
          * (1. - smoothstep(56., 96., abs(seitlich - 96.)));
        // D922: Nur dunkle, bereits im Atlas vorhandene Wurzeln bis vor die Braue.
        float wurzelHell = hautL / ${HAUT_MITTEL.toFixed(3)};
        float wurzel = gesicht * (1. - smoothstep(400., 500., atlas.x))
          * (1. - smoothstep(.22, .62, wurzelHell));
        // Unterhalb der vollen Maskendeckung löschte der feste Mindestton
        // dunkle Strähnen aus. Dort die Helligkeitsverhältnisse des Atlas erhalten.
        vec3 wurzelTon = brauenTon * min(1., wurzelHell / .22);
        diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, wurzelTon), wurzel);
        // Ein diffuser Rückwurf von benachbarter Haut, angenähert mit lokaler
        // Rückstrahlung und verdecktem Raumwinkel. Ohne Himmelslicht bleibt er null.
        vec3 rueckwurf = lid * (1. - vColor.rgb) * min(diffuseColor.rgb, vec3(1.));
        #include <color_fragment>`)
        .replace('#include <normal_fragment_maps>', () => THREE.ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1. + .14 * gesicht);'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.directDiffuse *= mix(vec3(1.), 1. / max(vColor.rgb, vec3(.001)), lid);
          reflectedLight.indirectDiffuse *= 1. + rueckwurf;`);
    }
    if (brauenton) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _frei;\nvarying vec4 vFrei;')
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
          vFrei = _frei;
          #ifdef USE_SKINNING
            vFrei.xyz = (skinMatrix * vec4(vFrei.xyz, 0.)).xyz;
          #endif
          vFrei.xyz = normalMatrix * vFrei.xyz;`);
      // D771: Streulicht in der Haut. Rot läuft an der Schattengrenze weiter als Grün und Blau, die Wange endet sonst hart wie Ton.
      // Nur Richtungslicht mit seinem Schlagschatten; Umgebungslicht bleibt das des Standardmaterials, sonst hellte der Schatten auf (D343).
      f = f.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        varying vec4 vFrei;
        vec3 hautglatt;
        ${kopflicht ? 'float gesicht;' : ''}
        void hautlicht(const in IncidentLight quelle, const in vec3 ort, const in vec3 n, const in vec3 blick, const in vec3 lack, const in PhysicalMaterial stoff, inout ReflectedLight aus) {
          IncidentLight licht = quelle;
          // D1221: Was Nase, Braue oder Kinn verdecken, erreicht diese Quelle nicht. Ohne das Eckfeld (Länge null) bleibt alles offen.
          float weite = length(vFrei.xyz);
          if (${SELBSTSCHATTEN} && weite > .1) licht.color *= smoothstep(vFrei.w - .1, vFrei.w + .1, dot(vFrei.xyz, licht.direction) / weite);
          ${kopflicht ? `if (vColor.a > .75) {
            float warm = max(0., licht.color.r - licht.color.g);
            licht.color.gb += gesicht * min(licht.color.gb * .11, vec2(warm));
          }` : ''}
          RE_Direct_Physical(licht, ort, n, blick, lack, stoff, aus);
          ${rezept ? HAUT_LICHT : ''}
          if (vColor.a > .75) {
            const vec3 WEITE = vec3(${STREUWEITE.join(', ')});
            float nl = dot(n, licht.direction);
            vec3 grenze = mix(vec3(nl), vec3(dot(hautglatt, licht.direction)), vec3(${GLATT.join(', ')}));
            // Durch (1 + Weite) geteilt bleibt die Lichtmenge über die Kugel gleich: Die Lichtseite verliert, was die Grenze gewinnt.
            vec3 weich = clamp((grenze + WEITE) / ((1. + WEITE) * (1. + WEITE)), 0., 1.) - clamp(nl, 0., 1.);
            aus.directDiffuse = max(aus.directDiffuse + licht.color * weich * BRDF_Lambert(stoff.diffuseContribution), vec3(0.));
          }
        }
        #undef RE_Direct
        #define RE_Direct hautlicht`);
      // `kuerzeSonnenlicht` lässt Flächen aus, die von der Sonne wegzeigen. Das Rot läuft aber gerade dort aus: Ohne diesen Streifen
      // brach es an der Schattengrenze ab und stand als gezackter, orangeroter Saum auf Wange und Nase.
      f = f.replace('#include <lights_fragment_begin>', () => 'hautglatt = normalize(nonPerturbedNormal);\n' + THREE.ShaderChunk.lights_fragment_begin.replace(SONNENSEITE, `(vColor.a > .75 ? max(dot(geometryNormal, directLight.direction), dot(hautglatt, directLight.direction)) > -${STREUWEITE[0]} : dot(geometryNormal, directLight.direction) > 0.0)`));
    }
    if (brauenton) f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (vColor.a > .25) reflectedLight.indirectDiffuse = mix(vec3(dot(reflectedLight.indirectDiffuse, vec3(.2126, .7152, .0722))), reflectedLight.indirectDiffuse, ${SCHATTENFARBE});
      #if NUM_HEMI_LIGHTS > 0
      float hornhaut = vColor.a > .25 && vColor.a < .75 ? 1. - smoothstep(88., 106., length(vMapUv * 2048. * vec2(float(textureSize(map, 0).x) / float(textureSize(map, 0).y), 1.) - vec2(1284., 1060.))) : 0.; // Pupille im Kopfatlas (tools/heldfein.mjs), 17 Punkte je mm
      if (hornhaut > 0.) {
        // D1222: Der Tränenfilm spiegelt den Himmel. Die normale Spielstufe hat keine Umgebungskarte, deshalb aus dem Himmelslicht; Lider und Braue verdecken über vFrei.
        // Nur auf der Hornhaut: Das schmale Tränenband am Unterlid liegt fast waagerecht und stand sonst als weisser Balken im Auge, ebenso die Winkel.
        vec3 spiegel = reflect(-geometryViewDir, geometryNormal);
        // baueAugen liefert bereits eine gewölbte Hornhaut mit 8,1 mm Radius.
        float hoch = ${kopflicht ? '' : '1.56 * '}dot(spiegel, hemisphereLights[0].direction), weite = length(vFrei.xyz);
        float frei = weite > .1 ? smoothstep(vFrei.w - .2, vFrei.w + .1, dot(vFrei.xyz, spiegel) / weite) : 1.;
        float rand = 1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.);
        ${kopflicht ? `// Der helle Himmelssektor folgt der Hauptrichtung des Tageslichts.
        // G150: Reflexradius 6 px bei 23 px Irisradius, Halbwert bei ca. 23°.
        // Kosinus hoch 8 mit Mittelwert 1/18 über die Kugel. Nur umverteilen.
        #if NUM_DIR_LIGHTS > 0
          vec3 tag = directionalLights[0].color;
          float anteil = dot(tag, vec3(.2126, .7152, .0722));
          float sektor = max(0., dot(spiegel, directionalLights[0].direction));
          float verteilung = mix(1., 18. * pow4(sektor) * pow4(sektor), anteil / (1. + anteil));
        #else
          float verteilung = 1.;
        #endif` : ''}
        reflectedLight.indirectSpecular += hemisphereLights[0].skyColor * RECIPROCAL_PI * min(.05, .025 + .975 * rand * rand * rand * rand * rand) * augenhimmel * smoothstep(.1, .6, hoch) * frei * hornhaut${kopflicht ? ' * verteilung' : ''};
      }
      #endif`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => schluessel;
  mat.needsUpdate = true;
}

/** Konservative Hülle der gerade gespielten Skelettpose (D481). Jeder gewichtete Eckpunkt
 * liegt in der konvexen Hülle seiner Knochenbeiträge. So dürfen Haupt- und Schattenkamera
 * dieselbe Figur unabhängig prüfen; Tagesroutine, Mixer und Fußsetzung laufen weiter. */
export function begrenzeBewohner(obj: THREE.Object3D): () => void {
  const ecke = new THREE.Vector3(), box = new THREE.Box3();
  const minima = new Float64Array(3), maxima = new Float64Array(3);
  const teile: { mesh: THREE.SkinnedMesh; alt: THREE.Sphere; pruefte: boolean; knochen: { index: number; radius: number }[] }[] = [];
  obj.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh) || !o.visible) return;
    const saum = saumRadius.get(o.geometry) ?? 0;
    if (o.geometry.morphAttributes.position?.length && !saum) return;
    const pos = o.geometry.getAttribute('position'), ind = o.geometry.getAttribute('skinIndex');
    const gew = o.geometry.getAttribute('skinWeight');
    if (!pos || !ind || !gew) return;
    const radien = new Map<number, number>();
    for (let i = 0; i < pos.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (gew.getComponent(i, j) <= 0) continue;
        const k = ind.getComponent(i, j);
        ecke.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[k]);
        // Saumformen werden vor dem Skinning addiert; die maximale Binderaum-Auslenkung
        // bleibt auch bei voller Drehung am Frustumrand in der Knochenhülle.
        const radius = saum ? ecke.length() + saum * o.bindMatrix.getMaxScaleOnAxis() * o.skeleton.boneInverses[k].getMaxScaleOnAxis() : 0;
        radien.set(k, Math.max(radien.get(k) ?? 0, saum ? radius * radius : ecke.lengthSq()));
      }
    }
    if (!radien.size) return;
    teile.push({ mesh: o, alt: o.boundingSphere, pruefte: o.frustumCulled, knochen: [...radien].map(([index, r]) => ({ index, radius: Math.sqrt(r) })) });
    o.boundingSphere = new THREE.Sphere();
    o.frustumCulled = true;
  });
  const fortschreiben = obj.updateMatrixWorld;
  obj.updateMatrixWorld = function (force) {
    fortschreiben.call(this, force);
    // Nach den Kindmatrizen rechnen: Die Füße können im laufenden Bild bereits aufgesetzt haben.
    for (const { mesh, knochen } of teile) {
      minima.fill(Infinity); maxima.fill(-Infinity);
      const bind = mesh.bindMatrixInverse.elements;
      for (let i = 0; i < knochen.length; i++) {
        const { index, radius } = knochen[i];
        const welt = mesh.skeleton.bones[index].matrixWorld.elements;
        // Affine Zeile von Bindinverse × Knochenwelt: Translation ist die Mitte,
        // die Länge der ersten drei Komponenten die Ausdehnung je Radius.
        for (let achse = 0; achse < 3; achse++) {
          const a = bind[achse], b = bind[achse + 4], c = bind[achse + 8];
          const x = a * welt[0] + b * welt[1] + c * welt[2];
          const y = a * welt[4] + b * welt[5] + c * welt[6];
          const z = a * welt[8] + b * welt[9] + c * welt[10];
          const mitte = a * welt[12] + b * welt[13] + c * welt[14] + bind[achse + 12];
          const halb = radius * Math.sqrt(x * x + y * y + z * z);
          minima[achse] = Math.min(minima[achse], mitte - halb);
          maxima[achse] = Math.max(maxima[achse], mitte + halb);
        }
      }
      box.min.fromArray(minima); box.max.fromArray(maxima);
      box.getBoundingSphere(mesh.boundingSphere!);
    }
  };
  return () => {
    obj.updateMatrixWorld = fortschreiben;
    for (const { mesh, alt, pruefte } of teile) { mesh.frustumCulled = pruefte; mesh.boundingSphere = alt; }
  };
}

/** Meshopt legt jeden Körperteil in einen eigenen lokalen Zahlenbereich. Ein
 * gemeinsamer rechter Faktor aller Bindematrizen kann in die Bindung des Meshs:
 * Knochenwelt × Inverse(i) × Bindung liefert dann dieselbe Hautposition. */
function teileKnochenpalette(mesh: THREE.SkinnedMesh, skelette: THREE.Skeleton[]): void {
  const eigen = mesh.skeleton;
  if (skelette.includes(eigen) || mesh.bindMode !== THREE.AttachedBindMode || !eigen.bones.length) return;
  for (const s of skelette) {
    if (s.bones.length !== eigen.bones.length || !s.bones.every((b,i) => b === eigen.bones[i])) continue;
    const faktor = s.boneInverses[0].clone().invert().multiply(eigen.boneInverses[0]);
    const produkt = new THREE.Matrix4();
    // Float32-Inversen aus dem GLB. Jede Komponente jedes Knochens muss passen.
    if (!s.boneInverses.every((inv,i) => produkt.multiplyMatrices(inv, faktor).elements.every(
      (v,j) => Math.abs(v - eigen.boneInverses[i].elements[j]) <= 1e-6))) continue;
    mesh.bindMatrix.premultiply(faktor);
    mesh.skeleton = s;
    return;
  }
  skelette.push(eigen);
}

/**
 * D920: Netze eines zweiten Modells mit demselben Skelett an die Knochen von `traeger` hängen. Beide bewegen sich dann
 * gleich. Die Bindematrizen bleiben die des Netzes, die Lage der Gruppe spielt beim Skinning keine Rolle. `null`, wenn Knochen fehlen.
 */
export function bindeAnSkelett(quelle: THREE.Object3D, traeger: THREE.Object3D): THREE.Group | null {
  const netze: THREE.SkinnedMesh[] = [], neu = new Map<THREE.Skeleton, THREE.Skeleton>(), knochen = new Map<string, THREE.Bone>(), aus = new THREE.Group();
  traeger.traverse(o => { if (o instanceof THREE.Bone) knochen.set(o.name, o); });
  quelle.traverse(o => { if (o instanceof THREE.SkinnedMesh) netze.push(o); });
  for (const m of netze) {
    if (!neu.has(m.skeleton)) {
      const ziel = m.skeleton.bones.map(b => knochen.get(b.name));
      if (ziel.some(b => !b)) return null;
      neu.set(m.skeleton, new THREE.Skeleton(ziel as THREE.Bone[], m.skeleton.boneInverses));
    }
    m.skeleton = neu.get(m.skeleton)!;
    aus.add(m);
  }
  return netze.length ? aus : null;
}

/** Unbewegte Hautteile liegen direkt im Raum ihres Elternknotens. Dessen Weltinverse
 * gilt für jedes solche Blatt, einschließlich der Frisuren im Charaktereditor. */
function teileBinderaum(mesh: THREE.SkinnedMesh, raeume: Map<THREE.Object3D, { welt: THREE.Matrix4; invers: THREE.Matrix4 }>): void {
  const eltern = mesh.parent;
  if (!eltern || mesh.children.length || mesh.updateMatrixWorld !== THREE.SkinnedMesh.prototype.updateMatrixWorld) return;
  let raum = raeume.get(eltern);
  if (!raum) {
    raum = { welt: eltern.matrixWorld.clone(), invers: eltern.matrixWorld.clone().invert() };
    raeume.set(eltern, raum);
  }
  const gemeinsam = raum, normal = mesh.updateMatrixWorld;
  mesh.updateMatrixWorld = function (force) {
    const p = this.position, q = this.quaternion, s = this.scale;
    if (this.parent !== eltern || this.children.length || !this.matrixAutoUpdate || !this.matrixWorldAutoUpdate ||
        this.bindMode !== THREE.AttachedBindMode || p.x !== 0 || p.y !== 0 || p.z !== 0 ||
        q.x !== 0 || q.y !== 0 || q.z !== 0 || q.w !== 1 ||
        s.x !== 1 || s.y !== 1 || s.z !== 1) {
      normal.call(this, force);
      return;
    }
    if (!gemeinsam.welt.equals(eltern.matrixWorld)) {
      gemeinsam.welt.copy(eltern.matrixWorld);
      gemeinsam.invers.copy(gemeinsam.welt).invert();
    }
    this.matrix.identity();
    this.matrixWorld.copy(gemeinsam.welt);
    this.bindMatrixInverse.copy(gemeinsam.invers);
    this.matrixWorldNeedsUpdate = false;
  };
}

/**
 * D760: Die grobe Hülle wirft den Schatten anstelle der sichtbaren Netze. `ebene` sieht nur die Schattenkamera der Szene;
 * ohne diesen Aufruf (Editor, Stube) bleibt die Hülle aus und die sichtbaren Netze werfen selbst.
 */
export function nutzeSchattenhuelle(obj: THREE.Object3D, ebene: number): boolean {
  const huelle = obj.getObjectByName('Schattenhuelle');
  if (!(huelle instanceof THREE.SkinnedMesh)) return false;
  obj.traverse(o => { if (o instanceof THREE.SkinnedMesh && o.skeleton.bones[0] === huelle.skeleton.bones[0]) o.castShadow = false; });
  huelle.userData.schattenhuelle = true;
  huelle.visible = huelle.castShadow = true;
  huelle.receiveShadow = huelle.frustumCulled = false;
  huelle.layers.set(ebene);
  return true;
}

/**
 * Menschliche Maße (D1400) und Zwischenknochen im Unterarm (D1351, sie messen am neuen Unterarm). Beides ändert die Netze, und die teilen sich alle Kopien
 * einer Figur. Eine neue Kopie braucht es deshalb sofort, nicht erst im Effekt nach dem ersten Bild: Sonst zeigen ihre Ecken auf Knochen, die sie noch nicht hat,
 * und das Bild bricht ab („reading 'matrixWorld'“, beim Öffnen des Ortsfensters). Mehrfach aufgerufen geschieht nichts.
 */
export function bereiteSkelett<T extends THREE.Object3D>(obj: T, koerper: HeldWahl['koerper']): T {
  if (KOERPER_AN) menschlicheMasse(obj, koerper);
  if (UNTERARM_DREHT) drehtMit(obj);
  return obj;
}

/** Das Gesichtsdetail liegt vor dem Zusammenlegen der Knochenpaletten.
 * Die reine Wahl lässt die Bindepose der Vorlage unverändert. */
export function legeGestaltAn(obj: THREE.Object3D, w: HeldWahl, mitKleiderdetail: boolean | 'oberflaeche' = false): void {
  obj.traverse(o => {
    if (o instanceof THREE.SkinnedMesh && !(FIGURENEDITOR && w.form && o.userData.heldEigen) && /^Eyebrows(?:_\d+)?$/.test(o.name)) o.geometry = schmalereBrauen(o.geometry);
  });
  bereiteSkelett(obj, w.koerper); // vor dem Zusammenlegen der Skelette
  legeWahlAn(obj, w, mitKleiderdetail);
  if (FIGURENEDITOR && w.form) {
    obj.scale.setScalar(massstab(w));
    formeRumpf(obj, w.form.statur);
    formeGesicht(obj, w);
  }
}
/** D1351: `?unterarm=0` zeigt den starren Unterarm zum Vergleich. */
const UNTERARM_DREHT = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('unterarm') === '0');

/**
 * D932: Haarkarten enden hart an ihrer Deckschwelle und stehen ohne Kantenglättung als Treppen da. Ein zweiter Durchgang
 * derselben Karten zeichnet die dünnen Ränder darüber, halbdurchsichtig und ohne Tiefe: Die harte Fläche verdeckt weiter
 * richtig, die Spitzen laufen aus. `?haarrand=0` zeigt den harten Rand zum Vergleich.
 */
function weicherHaarrand(m: THREE.Mesh, hart: THREE.MeshStandardMaterial): void {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('haarrand') === '0') return;
  const weich = hart.clone();
  weich.userData = { haarrand: true };
  weich.transparent = true; weich.depthWrite = false; weich.forceSinglePass = true;
  weich.alphaTest = .03; weich.alphaToCoverage = false; hart.alphaTest = HAARSCHWELLE;
  figurShader(weich, null, null, false, true);
  const anzahl = m.geometry.index?.count ?? m.geometry.getAttribute('position').count;
  m.geometry.clearGroups(); m.geometry.addGroup(0, anzahl, 0); m.geometry.addGroup(0, anzahl, 1);
  m.material = [hart, weich];
}
/** Ab dieser Deckung zählt eine Haarkarte als feste Fläche, darunter als weicher Rand. */
const HAARSCHWELLE = .5;

/**
 * Wahl auf ein geladenes Gestalt-Modell legen: Frisur/Bart sichtbar, Haut und Haar getönt. Klont
 * die Materialien beim ersten Mal — mehrere Figuren aus derselben Datei teilen sonst die Farbe.
 */
export function legeWahlAn(obj: THREE.Object3D, w: HeldWahl, mitKleiderdetail: boolean | 'oberflaeche' = false): void {
  const haut = hautFarbe(w.haut), haar = new THREE.Color(haarbraun(w));
  const frisur = gezeigteFrisur(w, istFein(obj));
  const skelette: THREE.Skeleton[] = [];
  const raeume = new Map<THREE.Object3D, { welt: THREE.Matrix4; invers: THREE.Matrix4 }>();
  obj.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'Straehnen' || m.name === 'Wimpern') return; // eigenes Material, siehe `straehnen.ts` und `wimpern.ts`
    if (m instanceof THREE.SkinnedMesh) {
      legeGesichtsformAn(m, w.gesichtsprofil);
      teileKnochenpalette(m, skelette);
      teileBinderaum(m, raeume);
    }
    if (!m.userData.heldEigen) {
      m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone();
      m.userData.heldEigen = true;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    }
    const n = m.name.replace(/_\d+$/, '');
    if (n === 'Schattenhuelle') { if (!m.userData.schattenhuelle) m.visible = false; return; }
    if (n.startsWith('Haar_')) {
      const art = n.slice(5);
      m.visible = art === 'Beard' ? frisur.bart : art === frisur.haar;
      if (STRAEHNEN_AN && HELDFEIN && art === 'Long' && m instanceof THREE.SkinnedMesh) { const datei = STRAEHNEN_DATEI[w.eigen ?? straehnenFigur(w)]; if (datei) legeStraehnen(m, haar.clone().multiplyScalar(4.3), STRICHGLANZ, datei); }
    }
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
      const mn = mat.name;
      if (SCHNEIDER_AN && mn === 'Schneider') { schneiderShader(mat, undefined, SCHNEIDER_TOENE[w.eigen ?? '']); continue; }
      if (mn === 'Brachland Lagenstoff') { lagenShader(mat,!!m.geometry.attributes._schoss,!!m.geometry.attributes._sprint_l); faerbeOberteil(mat, w.eigen ?? `${w.koerper}-${w.kleid}`, w.kleidfarbe); continue; }
      if (/Superhero|Regular/.test(mn)) {
        const kopflicht = KOPFLICHT && HELDFEIN && !w.eigen && w.koerper === 'w' && w.kleid === 'waldlaeufer'
          && n === 'Kopf' && mn === 'MI_Superhero_Kopfatlas';
        if (HAUTREZEPT_AN && HELDFEIN && mn.endsWith('Kopfatlas') && m instanceof THREE.SkinnedMesh) {
          const mitte = augenmitte(m), art = hautart(w.eigen ?? `${w.koerper}-${w.kleid}`);
          if (mitte) { mat.userData.hautMitte = mitte; mat.userData.hautArt = new THREE.Vector3(art.blut, art.fett, art.poren); }
        }
        figurShader(mat, haut, null, false, false, mn.endsWith('Kopfatlas') ? haar : null, kopflicht);
        if (HELDFEIN && mn.endsWith('Kopfatlas') && m instanceof THREE.SkinnedMesh) legeWimpern(m, haar, STRICHGLANZ);
        continue;
      }
      if (/Hair/.test(mn)) {
        mat.color.copy(haar);
        if (n.startsWith('Haar_')) {
          if (mat.userData.haarrand) { mat.color.multiplyScalar(4.3); figurShader(mat, null, null, false, true); continue; }
          mat.roughness = Math.max(mat.roughness, mat.alphaTest ? .74 : .79);
          // D760: Haarkarten der feinen Fassung. Die Deckung glättet ihre Kanten mit dem vorhandenen MSAA.
          mat.alphaToCoverage = mat.alphaTest > 0;
          // Das Strähnenbild trägt nur Helligkeit und mittelt linear rund 0,4. Ohne Ausgleich läge das Haar weit unter der gewählten Farbe.
          if (mat.alphaTest) mat.color.multiplyScalar(4.3);
          figurShader(mat, null, null, false, true);
          if (mat.alphaTest && !Array.isArray(m.material)) weicherHaarrand(m, mat);
          continue;
        }
      }
      const kleidung = /Peasant|Ranger/.test(mn);
      if (kleidung || mn === 'Brachland Segeltuch und Loden') mat.color.set(1, 1, 1).lerp(new THREE.Color(w.kleidfarbe ?? '#ffffff'), w.kleidfarbe ? 0.45 : 0).multiplyScalar(w.kleidfarbe ? 1.25 : 1);
      figurShader(mat, null, kleidung && mitKleiderdetail ? kleiderwerte(n) : null, mitKleiderdetail === 'oberflaeche');
      if (mn === 'Brachland Segeltuch und Loden') webShader(mat);
    }
  });
}

// ---- Ein kleiner Speicher, damit Szene und Editor dieselbe Wahl sehen, ohne sie durchzureichen.
let aktuell: HeldWahl | null = null;
const hoerer = new Set<() => void>();
export function setzeHeldWahl(w: HeldWahl): void { aktuell = FIGURENEDITOR ? entwurf({ ...STANDARD_HELD, ...w }) : w; hoerer.forEach(f => f()); }
export function heldWahl(): HeldWahl | null { return aktuell; }
export function abonniereHeld(f: () => void): () => void { hoerer.add(f); return () => { hoerer.delete(f); }; }
export function useHeldWahl(): HeldWahl | null {
  return useSyncExternalStore(abonniereHeld, heldWahl, heldWahl);
}
