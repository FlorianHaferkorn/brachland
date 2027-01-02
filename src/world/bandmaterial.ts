/**
 * BRACHLAND — Materialien für Wasser und Wege
 *
 * Beide waren flache, einfarbige Bänder mit harter Kante — im Spiel las sich das als
 * „Platte auf der Landschaft", nicht als Bach oder Feldweg. Der Grund ist derselbe
 * wie beim Boden: Zwischen Geometrie und Farbe fehlt die Ebene, auf der ein Auge
 * Oberfläche erkennt. Und die Kante fehlt in der Natur ganz — ein Bach hat ein Ufer,
 * ein Weg einen ausgetretenen Rand.
 *
 * Beides kommt aus dem Shader und kostet **null Bytes**:
 * - `uv.x` läuft quer über das Band, -1 am linken, +1 am rechten Rand. Daraus wird
 *   die weiche Kante: außen durchsichtig, innen deckend.
 * - `uv.y` ist die Strecke in Metern flussabwärts. Daraus laufen die Wellen.
 */
import { FELDWEG_FERNE_GLSL, FELDWEG_SPURVERSATZ_GLSL } from './feldwegrelief.js';
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { wellenfrequenz } from '../engine/wasserphysik.js';
import { WIND_GLSL, WIND_FUNKTIONEN, WINDZEIT } from './windfeld.js';
import { FLUTKAMPF, SOGSTAERKE } from './flutkampf.js';
import { FELDOFFEN, FLUTPEGEL, LOCHWASSER } from './flutpegel.js';
import { BACHFEIN } from '../spiel/bachfein.js';
import { REGENDECKE, SPIEGELHIMMEL } from './regenlicht.js';
import { bachschaum, beckenwellenGlsl, bindeBachschaum } from './bachoberflaeche.js';
import { WEHRFARBE, WEHRWELLEN, WEHRABLAUF, WEHRGRUND } from './wehrstimmung.js';
import { bindeTropfenringe } from './regenmaterial.js';
import { BACHUNIFORMEN, BACHWEG_GLSL, BACHPEGEL_GLSL, BACHKONZENTRATION_GLSL } from './bachlicht.js';
import wildbach from '../../content/wildbach.json';
import { normalabfluss } from './wildbach.js';
import { WILDBACH_AN, BERGWIESE_AN, FLUT_AN, FLUTKAMPF_AN, WEHRZIEL_AN, WEGSAUM_AN, BACHPLATZ_AN, STAUBECKEN_AN, WEHRBETT_AN, WEGBRACHE_AN, KOLLAPS_AN, WELTLOOK_AN, BACH_ECHT, BELAG_ECHT, GEWAESSER_ECHT, MILBINGERBELAG_AN, MILBINGERSUBSTANZ_AN, STRASSENPROFIL_AN, STRASSENVERFALL_AN, WELLEN_ECHT, WEHRUFER_AN } from './echt.js';
import STAUWEHR_STROEMUNG from '../../content/stauwehr-stroemung.json';
import WEG_SCANS from '../../public/material/weg-scans.json';
import * as THREE from 'three';
import { BODEN_HIMMEL } from './bodenmaterial.js';
import { OBERFLAECHEN_GLSL } from './oberflaechen.js';
import { STRASSENALTERUNG_GLSL } from './strassenalterung.js';
import { STRASSENBRACHE_GLSL, RISSE_AN } from './strassenbrache.js';
import { rissKarte } from './strassenrisse.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import dorf from '../../content/dorfheute.json';
import type { Strassenalterung } from '../data/schema.js';
import { PALETTE } from './palette.js';
import { SPIEGELBILD, WEHR_SPIEGEL } from './spiegelbild.js';

/** Optionale lokale Echtzeitprobe; ohne sie bleibt der bisherige Shader unveraendert. */
export interface WasserReflexProbe {
  karte: { value: THREE.CubeTexture | null };
  mitte: { value: THREE.Vector3 };
  bereit: { value: number };
}

export const BAND_RAUSCHEN_GLSL = /* glsl */ `
float bandHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float bandRauschen(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bandHash(i), bandHash(i + vec2(1.0, 0.0)), f.x),
             mix(bandHash(i + vec2(0.0, 1.0)), bandHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Gefälle von bandRauschen, aus denselben vier Werten gerechnet statt aus drei Abfragen (D1314). */
vec2 bandGefaelle(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
  float a = bandHash(i), b = bandHash(i + vec2(1.0, 0.0)), c = bandHash(i + vec2(0.0, 1.0)), e = bandHash(i + vec2(1.0, 1.0));
  return d * vec2(mix(b - a, e - c, u.y), mix(c - a, e - b, u.x));
}
`;

export const ASPHALTRAND_GLSL = /* glsl */ `
float asphaltRandbreite(float korn) {
  return .038 + .030 * korn;
}
float asphaltAufbruch(float quer, float bucht, float kante, float verfall) {
  return verfall * smoothstep(.49, .82, quer)
    * smoothstep(.69, 1.00, quer * .58 + bucht * .55 + kante * .15);
}
`;

/**
 * Gischt am fallenden Wasser (Phase 3, D131).
 *
 * Ein Fall ist kein blaues Band, das schräg steht — was man von einem Fall sieht,
 * ist **Weiß**: Luft im Wasser, in Strähnen, die mit dem Wasser nach unten laufen.
 * Deshalb Strähnen aus demselben Rauschen wie die Wellen, quer schmal (`uv.x · 7`),
 * längs gestreckt und mit `uTempo` abwärts laufend; über der Schwelle wird die
 * Farbe zur Gischt gehoben und die Fläche deckender. Kein zweiter Pass, keine
 * Partikel — auf dem Handy wäre beides die Füllrate, die der Fall nicht hat.
 */
const GISCHT_GLSL = /* glsl */ `
  float straehne = bandRauschen(vec2(vBand.x * 7.0, vBand.y * 2.2 - zeit * uTempo * 0.9));
  float straehne2 = bandRauschen(vec2(vBand.x * 13.0 + 3.7, vBand.y * 4.5 - zeit * uTempo * 1.3));
  float gischt = smoothstep(0.50, 0.85, straehne * 0.65 + straehne2 * 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.85), gischt * 0.9);
  diffuseColor.a = max(diffuseColor.a, gischt * 0.95);
`;

/**
 * Himmelsspiegelung verdecken (D239, H-156c): Die Umgebungskarte ist nur Himmel, und
 * unter Kronen und Mauern spiegelte das Wasser deshalb vollen Himmel — im Blender-Render
 * steht dort das dunkle Spiegelbild der Bäume. Dasselbe Raster wie das Fülllicht des
 * Bodens (D171, `BODEN_HIMMEL`); ausserhalb eines Set-Pieces bleibt der Faktor 1.
 */
const VERDECKT_GLSL = /* glsl */ `
  if (uBodenRahmen.z > 0.0) {
    vec2 uvH = (vWasserPos.xz - uBodenRahmen.xy) * uBodenRahmen.zw;
    if (uvH.x > 0.0 && uvH.x < 1.0 && uvH.y > 0.0 && uvH.y < 1.0) {
      float kante = smoothstep(0.0, 0.03, min(min(uvH.x, 1.0 - uvH.x), min(uvH.y, 1.0 - uvH.y)));
      reflectedLight.indirectSpecular *= mix(1.0, texture2D(uBodenHimmel, uvH).r, kante);
    }
  }
`;

/** X/Z-Gefälle der Wellen und Luftanteil an einem überströmten Block.
 * Am Kopf steht die Bugwelle; hinter den Schultern wandern zwei schwankende
 * Scherbänder auseinander. Der Zwischenraum bleibt deutlich ruhiger. */
const FELSWASSER_GLSL = /* glsl */ `
vec3 felswasser(vec3 welt, vec4 block, vec3 lauf, float uhr) {
  vec2 relativ = welt.xz - block.xy;
  float radius = block.z;
  vec2 quer = vec2(-lauf.y, lauf.x);
  float s = dot(relativ, lauf.xy), q = dot(relativ, quer);
  if (s < -1.8*radius || s > 7.0*radius || abs(q) > 3.4*radius ||
      welt.y < block.w || welt.y > lauf.z + 0.22) return vec3(0.0);
  float kontakt = smoothstep(block.w, block.w + .18, welt.y)
      * (1.0 - smoothstep(lauf.z - .08, lauf.z + .22, welt.y));
  float abstand = length(relativ);
  float bug = (1.0 - smoothstep(.03,.41,abs(abstand - radius*1.09)))
      * (1.0-smoothstep(-radius*.24,radius*.44,s));
  float strom = max(0.0,s);
  float phase = strom*5.6 - uhr*3.8 + sin(uhr*.95-strom*.91)*.63 + q*.72;
  float breite = .23 + strom*.105;
  float linie = radius*.76 + strom*.21 + .16*sin(strom*1.35 - uhr*1.18 + sign(q)*1.7);
  float schulter = (1.0 - smoothstep(breite*.22, breite, abs(abs(q)-linie)))
      * smoothstep(-radius*.62, radius*.12,s) * (1.0-smoothstep(2.5*radius,7.0*radius,s));
  float kamm = sin(phase);
  vec2 neigung = relativ/max(abstand,.01)*bug*.16
      + (lauf.xy + quer*sign(q)*.52)*schulter*kamm*.15;
  float luft = .20*bug + .30*schulter*smoothstep(.18,.95,kamm);
  return vec3(neigung, luft)*kontakt;
}
`;

/**
 * Neigung der windbewegten Oberfläche in Weltkoordinaten. Wellenpakete
 * wechseln mit dem Windfeld zwischen glatten Spiegeln und gekräuseltem Wasser.
 * Bei Bächen folgen die kurzen Wellen den Stationen der kartierten Lauflinie.
 * Die Pixelgrundfläche blendet zu feine Wellen vor der Nyquist-Grenze aus.
 */
/** D1368, D1788: Farbe des aufgewühlten Schluffs, flach und tief. Eine Quelle für See, Bach hinter dem Wehr und Sturzbach. */
export const FLUTSCHLUFF = { flach: 'vec3(.060,.046,.027)', tief: 'vec3(.034,.027,.017)' } as const;
/** D1788: Hinter dem Wehr fliesst dasselbe trübe Wasser wie im See, es klärt sich erst weit unten. Am Fuss der Strahlen liegt weisses Wasser. */
const TALTRUEBUNG = `
  // Solange der See steht, dichtet das Holz die Felder: Dort gibt es keinen Abhang vom Seespiegel zum Bach (siehe TALFALL).
  if (vWasserPos.x > 1087.02 && vWasserPos.x < 1088.4 && abs(vWasserPos.z-859.) < 11. && flutPegel[1] < 1.2 && vWasserPos.y > (vWasserPos.z < 858. ? 43.24 : 42.42)+.12) discard;
  float wehrTal = smoothstep(1086.6,1087.6,vWasserPos.x)*(1.-smoothstep(1116.,1160.,vWasserPos.x))*(1.-smoothstep(26.,34.,abs(vWasserPos.z-857.))); if (!steht) trueb = max(trueb,.96*wehrTal);`;
/** D1788: Bis zum Bruch reicht der Bach als ebene Fläche bis unter das Holz. Vorher endete er 1,4 m davor mit einer geraden Kante. */
const TALFALL = `if (flutPegel[1] < 1.2 && wasserlauf.w < -.5 && wasserlauf.w > -1.99 && position.x > 1087.02 && position.x < 1088.4 && abs(position.z-859.) < 11.) flutFall = max(flutFall, position.y - (position.z < 858. ? 43.28 : 42.39));
`;
/**
 * D1788: Das Wasser unter den Strahlen. Geröll liegt in Kuppen bis dicht unter den Spiegel, dazwischen bleibt es tiefer; gerechnet wird weiter mit `wasserTiefe`.
 * `talschaum`: Blasenstreifen im Ring am Auftreffpunkt. `talwelle`: Unruhe der Fläche, ohne sie spiegelte sie das dunkle Holz wie Glas.
 */
const TALWASSER = `
  float talschaum = 0., talfilm = 0., restlauf = 0.; vec3 talwelle = vec3(0.);
  if (!steht && wehrTal > .01 && vWasserPos.x < 1112.) {
    vec2 wp = vWasserPos.xz; float ab = wp.x-1087.; bool sued = wp.y > 858.; vec2 lauf = sued ? vec2(.92,-.39) : vec2(1.,0.), quer = vec2(-lauf.y,lauf.x);
    float fern = length(fwidth(wp)), voll = 1.-smoothstep(.1,.7,flutPegel[1]), nah = 1.-smoothstep(14.,25.,ab);
    vec2 grund = texture2D(wehrGrund,(wp-vec2(1087.,847.))/vec2(16.,24.)).rg;
    // Der Film über den Kieskuppen ist optisch 3–10 cm tief. Die begehbare
    // Rinne und die Pegelrechnung bleiben erhalten.
    restlauf = smoothstep(1.4,2.6,flutPegel[1])*wehrTal*(1.-smoothstep(3.,6.,ab));
    talfilm = max(restlauf,voll*wehrTal*(1.-smoothstep(10.,15.,ab)));
    float tiefe = clamp(vWasserPos.y-(41.+5.1*grund.r),.03,.10);
    dicke = mix(dicke,min(dicke,tiefe),talfilm);
    trueb *= 1.-talfilm;
    vec4 orte = sued ? wehrWellen[0] : wehrWellen[1];
    float offen = sued ? wehrOffen[0] : wehrOffen[2];
    float zustrom = voll*(1.-smoothstep(.02,.20,offen));
    vec2 a = wp-orte.xy, b = wp-orte.zw;
    float abstand = min(length(a),length(b));
    // Nahbild D1847. Blasen nur im Ring zwischen 10 und 25 cm.
    float kessel = zustrom*smoothstep(.10,.14,abstand)*(1.-smoothstep(.19,.25,abstand));
    float querzug = (255.*grund.g-128.)/128.;
    vec2 o = vec2(dot(wp,lauf),dot(wp,quer)+querzug);
    float tempo = sued ? wehrAblauf.x : wehrAblauf.y;
    #define TALZUG(f) flutRauschen((o-vec2(tempo*zeit,.0))*(f))
    float flocke = smoothstep(.36,.64,TALZUG(vec2(8.,26.)));
    // Nach dem Auslaufen bleibt südlich eine dunkle Lache ohne Gefälle.
    // Nur an der nördlichen Stufenkante reißt der Restlauf Luft mit.
    float saum = 1.-smoothstep(.025,.11,abs(ab-1.5));
    float faden = smoothstep(.75,.91,TALZUG(vec2(.9,26.)))*smoothstep(1.5,1.8,ab);
    float schaum = sued ? .0 : restlauf*max(saum,faden);
    talschaum = max(kessel*.66,schaum*.55)*flocke*smoothstep(.0,.035,dicke);
    vec2 e = vec2(.11,0.); float h0 = TALZUG(vec2(1.6,3.2)); o += e.xy; float hx = TALZUG(vec2(1.6,3.2)); o += e.yx-e.xy; float hz = TALZUG(vec2(1.6,3.2)); vec2 g = lauf*(h0-hx)+quer*(h0-hz);
    talwelle = vec3(g.x,0.,g.y)*(.9+1.6*kessel)*nah*(1.-smoothstep(.06,.25,fern));
    // D1847: Kleine Ringwellen nur um die stärksten Treffer im Wasser. 20 cm
    // Wellenlänge (drei Kämme im Spritzbereich), Dispersion wie im Bach.
    if (voll > .0 && ab < 6. && fern < .10) {
      float staerke = zustrom*(1.-smoothstep(.04,.10,fern));
      for (int i = 0; i < 2; i++) {
        vec2 d = wp-(i == 0 ? orte.xy : orte.zw);
        float r = length(d);
        float welle = cos(31.41593*r-${wellenfrequenz(10 * Math.PI).toFixed(6)}*zeit);
        talwelle.xz += .08*staerke*welle*smoothstep(.0,.08,r)*(1.-smoothstep(.12,.60,r))*d/max(.001,r);
      }
    }
    #undef TALZUG
  }`;
/**
 * D1367: Hochwasser zieht. Die Kräuselung wandert als Ganzes mit dem Strom: Hätte jeder Ort seine eigene Drift, zerrisse das Muster mit der Zeit.
 * Dazwischen liegen glatte Quellkuppen und lange Fäden.
 */
const FLUTZUG = PHYSIK_AKTIV
  ? `vec2(${PHYSIK.flutOst.toFixed(6)},-${PHYSIK.flutNord.toFixed(6)})`
  : 'vec2(.17,-.075)';

/** Mit dem Strom laufende Wellen und Schaum. Bei örtlich wechselndem Tempo
 * würde ein unbeschränkt wachsender Zeitversatz die Oberfläche zerreißen.
 * Zwei überblendete Phasen begrenzen die Verformung auf eine Sekunde. */
const WASSERPHYSIK_GLSL = /* glsl */ `
vec3 wasserVersatz(float zeit, float tempo) {
  float t = fract(zeit);
  return vec3(t * tempo, fract(t + .5) * tempo, smoothstep(0.,1.,abs(2.*t-1.)));
}
float wasserWelle(float phase, float k, vec3 zug) {
  return mix(cos(phase-k*zug.x),cos(phase-k*zug.y),zug.z);
}
float wasserMuster(vec2 ort, vec2 tempo, float zeit) {
  vec3 zug = wasserVersatz(zeit,1.);
  return mix(bandRauschen(ort-tempo*zug.x),bandRauschen(ort-tempo*zug.y),zug.z);
}
`;
const omega = (k: number, alt: string) => PHYSIK_AKTIV ? wellenfrequenz(k).toFixed(6) : alt;
/**
 * D1787: Aufgewühlter Faulschlamm. Eisensulfid färbt schon in kleiner Menge schwarz und nimmt die Sicht nach wenigen Zentimetern. `flutkampf`: Radius der Wolke,
 * Stärke, Strom, Sog, Ort des Leibs und des Durchlasses (`world/flutkampf.ts`). Der Rand zerfasert in Schwaden, wie sich eine Wolke im stehenden Wasser ausbreitet.
 */
const SCHWARZWASSER_GLSL = /* glsl */ `if (flutkampf[1] > 0.) {
      vec2 zumLeib = vWasserPos.xz-vec2(flutkampf[4],flutkampf[5]); float weitab = length(zumLeib), schwade = flutRauschen(vWasserPos.xz*.17+vec2(zeit*.02,0.))*.62+flutRauschen(vWasserPos.xz*.61+zeit*.03)*.38;
      schwarz = flutkampf[1]*smoothstep(.0,1.,(flutkampf[0]-weitab+(schwade-.5)*min(14.,flutkampf[0]*.9))*.28)*clamp(trueb,0.,1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.0040,.0039,.0036),vec3(.0170,.0155,.0125),smoothstep(.3,.8,schwade)), schwarz*smoothstep(.0,.20,dicke));
    }`;
/**
 * D1787: Sog zum Durchlass, in dem er steckt; Stärke und Mitte wie in `flutpegel.ts`. In einer Senkenströmung gilt v = K/r, ein Teilchen war vor t Sekunden bei √(r²+2Kt). Das Schaummuster wandert auf genau dieser Bahn
 * und zieht sich dabei lang; zwei überblendete Läufe begrenzen die Dehnung.
 */
const SOG_GLSL = /* glsl */ `if (flutkampf[3] > 0.) {
      vec2 zur = wp-vec2(flutkampf[6],flutkampf[7]); float rr = max(.5,length(zur)), takt = zeit/7., sogfaden = 0.; vec2 hin = zur/rr;
      for (int i = 0; i < 2; i++) { float lauf = fract(takt+.5*float(i)), r0 = sqrt(rr*rr+2.*${SOGSTAERKE.toFixed(2)}*lauf*7.); vec2 p0 = hin*r0+float(i)*37.+floor(takt+.5*float(i))*13.;
        sogfaden += (1.-abs(2.*lauf-1.))*smoothstep(.56,.80,flutRauschen(p0*.55)*.55+flutRauschen(p0*2.3)*.45)*(.55+.45*flutRauschen(p0*9.)); }
      flutschaum = max(flutschaum, flutkampf[3]*sogfaden*(1.-smoothstep(16.,38.,rr))*smoothstep(.01,.12,dicke)*.75);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.120,.106,.082)*(.8+.4*flutRauschen(wp*2.3)),flutkampf[3]*sogfaden*(1.-smoothstep(16.,38.,rr))*.6);
    }`;
/** D1367: `bandHash` wiederholt sich alle 50 Gitterpunkte; im feinen Schaum stand das als Kachelmuster auf dem Wasser. */
const FLUTRAUSCHEN = `float flutHash(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float flutRauschen(vec2 p) { p = mat2(.79,.613,-.613,.79)*p; vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(flutHash(i),flutHash(i+vec2(1.,0.)),f.x),mix(flutHash(i+vec2(0.,1.)),flutHash(i+vec2(1.,1.)),f.x),f.y); }
`;
/** D1367: Beckenwasser trägt in `uv.x`, wie weit es hier fallen kann, bis der Bach wieder trägt. Hinter dem Riegel versiegt der Überlauf auf den Bachpegel. */
const FLUTFALL = `  float flutFall = 0.;
  if (flutPegel[1] > 0.) flutFall = wasserlauf.w < -1.99 ? min(flutPegel[1], uv.x) : wasserlauf.w < -.5 && position.x > 1086. && position.x < 1100. && position.y < flutPegel[0]+.1 ? min(flutPegel[1], max(0., position.y - (position.z < 858. ? 43.24 : 42.42))) : 0.;
  ${WEHRZIEL_AN ? TALFALL : ''}transformed.y -= flutFall;
`;
const FLUTWELLEN = `
        vec2 mit = wp - ${FLUTZUG}*zeit, zug = normalize(${FLUTZUG}), qzug = vec2(-zug.y,zug.x);
        float kuppe = smoothstep(.35,.75,bandRauschen(mit*.31+vec2(3.7,1.9)));
        neigung = (bandGefaelle(mit*.55)*.062 + bandGefaelle(mit*1.9+vec2(5.1,0.))*.062)*gross*(.25+.75*kuppe) + bandGefaelle(mit*5.2-vec2(.3,.2)*zeit)*.044*fein*(.3+.7*kuppe)
          + qzug*(bandRauschen(vec2(dot(mit,zug)*.22, dot(mit,qzug)*1.7))-.5)*.065*gross;`;

// D1636. vBand.y ist die Reisezeit eines Wasserteilchens, auch im
// beschleunigten Strahl. Gischt streut das vorhandene Licht vor der BRDF.
const BACHGANG = BACHFEIN.pegel || BACHFEIN.schaum;
const WILDBACH_LUFT = WILDBACH_AN ? /* glsl */ `
  float luft = 0.;
  vec3 bachwelle = vec3(0.);
  if (kaskade) {
    // Auf einer Stromlinie bleibt die Abwurfzeit konstant. Turbulenz
    // beim Austritt gibt Gruppen feiner Fäden eine Querkomponente mit.
    float quer = vBand.x, phase = vBand.y - zeit;
    float weg = max(0.,vWasserlauf.w-6.);
    float g = ${PHYSIK.schwerkraft.toFixed(4)};
    float saat = (vWasserPos.y + (strahl ? .5*g*vBand.y*vBand.y : weg*${wildbach.beckengefaelle.toFixed(5)}))*2.17;
    float zug = bandRauschen(vec2(quer*3.2+saat,phase*1.63));
    // Kleinste Blasenfelder unter der Pixelbreite verlieren ihren Kontrast.
    float aufloesung = 1.-smoothstep(.32,.92,length(fwidth(vBand*vec2(54.,19.))));
    if (strahl) {
      // Bei kritischer Anströmung ist Q/b = v³/g. Der Quotient aus
      // örtlicher und mittlerer Schichtdicke bildet die Lücke hinter dem Fels ab.
      float senkrecht = g*vBand.y;
      float film = dicke*g*length(vec2(tempoWasser,senkrecht))/max(.001,tempoWasser*tempoWasser*tempoWasser);
      float strahlkern = smoothstep(.025,.56,film) * (1.-smoothstep(.89,1.,abs(quer)));
      float aufbruch = smoothstep(.1,2.6,senkrecht);
      float rinne = bandRauschen(vec2(quer*5.7+saat,saat));
      float drift = (zug-.5)*vBand.y*.47;
      float buendel = bandRauschen(vec2((quer-drift)*11.4+saat,phase*4.3));
      float ader = (quer-drift)*37. + saat + (buendel-.5)*2.1;
      float riss = bandRauschen(vec2(ader,phase*8.2+rinne));
      float tropfen = bandRauschen(vec2(ader*1.81+buendel,phase*21.+riss));
      float faden = .17*rinne+.27*buendel+.37*riss+.19*mix(.5,tropfen,aufloesung);
      // Auf der Krone bleibt der Film klarer. Die Strähnen dazwischen
      // streuen mit zunehmendem Lufteintrag bis zum Aufprall mehr Licht.
      float zerfall = smoothstep(.34,.66,faden);
      float belueftet = mix(.09,.97,zerfall) * smoothstep(.05,.81,film);
      luft = belueftet * (.22+.78*aufbruch);
      diffuseColor.a = strahlkern*mix(1.,.62+.38*smoothstep(.18,.45,faden),aufbruch);
    } else {
      ${BACHFEIN.schaum ? bachschaum() : `// Die Walze bleibt am Einschlag. Mitgerissene dünne Ränder eines
      // Blasenfelds behalten überall dieselbe Zeitphase und zerfallen.
      float alter = vBand.y / ${wildbach.schaumSekunden.toFixed(3)};
      float wirbel = bandRauschen(vec2(quer*6.2+saat,phase*2.7+zug));
      vec2 spur = vec2(quer*21.+2.4*wirbel,phase*2.35+.91*zug);
      float flocke = bandRauschen(spur+vec2(saat,0.));
      float perlen = mix(.5,bandRauschen(spur*vec2(2.6,3.1)+wirbel),aufloesung);
      float saum = 1.-smoothstep(.018,.138,abs(flocke-.49+.17*(perlen-.5)));
      float spurlicht = saum*smoothstep(.23,.71,perlen+.26*zug)*(.64+.36*wirbel);
      // Das Mischgebiet wächst mit dem vertikalen Auftrefftempo sqrt(2gh).
      // Die Weißwasserlänge bei 1 m Fallhöhe ist eine Setzung in m.
      float laenge = ${wildbach.walzeMeter.toFixed(3)}*clamp(sqrt(max(0.,vBachwirbel.w)),.61,1.14);
      float walze = 1.-smoothstep(.09,1.,weg/laenge+.48*(wirbel-.5)+.29*(flocke-.5));
      float kern = 1.-smoothstep(.46,.96,abs(quer)+.29*(zug-.5)+.09*weg);
      // Große Fallhöhen mischen mehr Luft ein. Auch in der Walze
      // liegen zwischen den weißen Kämmen klare Rückströmungen.
      float gischt = smoothstep(.36,.66,.55*perlen+.45*flocke);
      float schaum = mix(.08,1.,max(saum*.85,gischt))*mix(.65,1.,smoothstep(.22,1.,vBachwirbel.w));
      float einschlag = (1.-smoothstep(.02,.31,weg))*(.63+.37*perlen);
      luft = kern*max(spurlicht*exp(-alter),max(einschlag,schaum*walze))*step(.001,vBachwirbel.w);
      if (vBachwirbel.z > .0) {
        // Im Wehr ist die Phase 5,6 s − 3,8 t (s in m, t in Sekunden).
        // Den Ortsanteil durch die Reisezeit ersetzen. Das lokale Tempo
        // mal Weltzeit zöge die Kämme an der Krone immer enger zusammen.
        vec2 strom = gewaesser.xy/max(.01,tempoWasser);
        float ab = dot(vWasserPos.xz-vBachwirbel.xy,strom);
        float normaltempo = ${normalabfluss(wildbach.abfluss,wildbach.beckenbreite,wildbach.beckengefaelle).tempo.toFixed(6)};
        float uhr = (max(0.,ab)-phase*normaltempo)*(5.6/3.8);
        bachwelle = felswasser(vWasserPos,vec4(vBachwirbel.xyz,vWasserPos.y-.20),
          vec3(strom,vWasserPos.y+.10),uhr);
        luft = max(luft, min(.94,bachwelle.z*(.7+2.7*perlen+1.4*saum)));
      }
      diffuseColor.a = smoothstep(.0,.105,dicke);`}
    }
    // Lineare Streufarben, an den offenen Flächen der drei Kolke
    // abgeglichen. Der helle Himmel kommt getrennt über die Spiegelung.
    ${BACHFEIN.licht ? `vec3 streu = mix(vec3(.028,.039,.041),vec3(.089,.071,.047),uBachTruebe);
    diffuseColor.rgb = mix(streu,vec3(.82),luft*luft);` :
    'diffuseColor.rgb = mix(vec3(.029,.053,.063),vec3(.76,.84,.91),luft*luft);'}
  }
` : '';

const WILDBACH_WELLEN = /* glsl */ `
  if (kaskade) {
    vec2 strom = gewaesser.xy / max(.01,tempoWasser);
    vec2 quer = vec2(-strom.y,strom.x);
    float laufzeit = vBand.y - zeit;
    // Die beiden Wellenfelder haben gegeneinander gedrehte Gitter.
    // Ihre Gefälle zurück in die Quer- und Längsrichtung drehen.
    mat2 dreh = mat2(.8,.6,-.6,.8);
    vec2 kraus = transpose(dreh)*bandGefaelle(dreh*vec2(vBand.x*9.+vWasserPos.y,laufzeit*5.));
    vec2 neigungswechsel = (quer*kraus.x*.079 + strom*kraus.y*.049)*fein;
    if (strahl) {
      // Tangente (v, -g t), damit keine waagerechten Facetten spiegeln.
      vec2 fall = strom * (${PHYSIK.schwerkraft.toFixed(4)}*vBand.y);
      normal = mat3(viewMatrix)*normalize(vec3(fall.x,tempoWasser,fall.y))*(gl_FrontFacing ? 1. : -1.);
    } else {
      ${BACHFEIN.licht ? beckenwellenGlsl() : `// Zwei versetzte Aufprallzonen. Die Richtung der Wellen folgt
      // dem Abstand zur jeweils näheren Zone am Fuß des geteilten Strahls.
      // Wellenlänge und Abklingstrecke sind Setzungen, Frequenz aus g k.
      float weg = vWasserlauf.w-6.;
      vec2 ort = vec2(weg,vBand.x*${(wildbach.beckenbreite / 2).toFixed(3)});
      ort.y -= clamp(ort.y*4.,-1.,1.)*.42;
      float radius = max(.01,length(ort));
      vec2 richtung = (strom*ort.x + quer*ort.y)/radius;
      float k = 18., omega = ${wellenfrequenz(18).toFixed(6)};
      float ring = cos(k*radius-omega*zeit+paket)*exp(-1.32*radius);
      vec2 rippel = dreh*bandGefaelle(transpose(dreh)*vec2(vBand.x*16.+paket,laufzeit*12.+kraus.x*.31));
      neigungswechsel += (richtung*ring*.31*gross + (strom*rippel.y*.075+quer*rippel.x*.035)*fein)
        * smoothstep(.02,.24,dicke);`}
    }
    neigung = neigungswechsel + bachwelle.xy*gross;
  }
`;

const gewaesserWellen = (wild: boolean) => /* glsl */ `
  vec2 wp = vWasserPos.xz;
  float pixel = max(length(dFdx(wp)),length(dFdy(wp)));
  vec2 wind = ${PHYSIK_AKTIV ? WIND_GLSL : 'vec2(.8944,.4472)'}, querwind = vec2(-wind.y,wind.x);
  float paket = bandRauschen(wp * .16 - wind * zeit * .055);
  float gross = 1.0-smoothstep(.15,.43,pixel);
  float fein = 1.0-smoothstep(.025,.095,pixel);
  vec2 neigung;
  ${wild ? WILDBACH_WELLEN + ' else ' : ''}if (tempoWasser > .01) {
    // Mittlere Wassernormale unterhalb der Brecher. Der Wechsel zwischen zwei
    // dreieckigen DEM-Facetten darf kein scharfes Himmelsband spiegeln.
    vec3 lot = mat3(viewMatrix) * vec3(0.0, gl_FrontFacing ? 1.0 : -1.0, 0.0);
    normal = normalize(mix(lot,normal,.22));
    vec2 strom = gewaesser.xy / tempoWasser;
    vec2 quer = vec2(-strom.y,strom.x);
    float rinne = .58+.42*(1.0-vBand.x*vBand.x);
    float riffle = smoothstep(.40,.81,paket+.22*(tempoWasser-.44));
    // Station in Spielmetern. Gleichbleibende Zeitphase hält die Oberfläche
    // an jedem Segmentende zusammen, auch wenn dort das Gefälle wechselt.
    float querlauf = dot(wp,querwind)*.28;
    ${PHYSIK_AKTIV ? `vec3 versatz = wasserVersatz(zeit,tempoWasser);
    float w = wasserWelle(vBand.y*4.4 + querlauf + paket*4.3 - zeit*${omega(4.4,'2.7')},4.4,versatz);
    float k = wasserWelle(vBand.y*15.3 - querlauf*2.1 + paket*5.7 - zeit*${omega(15.3,'9.4')},15.3,versatz);` : `float w = cos(vBand.y*4.4 + querlauf + paket*4.3 - zeit*2.7);
    float k = cos(vBand.y*15.3 - querlauf*2.1 + paket*5.7 - zeit*9.4);`}
    neigung = strom * rinne * (w*(.024+.060*riffle)*gross + k*.055*riffle*fein)
      + quer * sin(vBand.y*2.7 + vBand.x*3.4 - zeit*1.6)*.024*riffle*gross;
    neigung *= clamp(tempoWasser*1.7,.32,1.5);${BACHPLATZ_AN ? `
    neigung *= 1. + .9 * step(abs(wp.x+85.),36.)*step(abs(wp.y-22.),9.);` : ''}
    if (kiesarm${STAUBECKEN_AN ? ' && !steht' : ''}) {
      vec2 fluss = vec2(vBand.y,vBand.x*1.95+querlauf);
      float zug = bandRauschen(fluss*vec2(.89,2.4)-vec2(zeit*.64,0.));
      // Bruch der Querwellen in versetzten kurzen Zügen. Die feinen
      // Kapillarwellen gehen in der Ferne in die Rauheit ein.
      // In Flusskoordinaten bleibt auch nach langer Laufzeit ein zusammen-
      // hängendes Wellenfeld erhalten, wenn die lokale Richtung wechselt.
      float fase = bandRauschen(fluss*vec2(4.7,5.3)-vec2(zeit*1.63,0.));
      float kamm = cos(fluss.x*11.+zug*6.+paket*3.1-zeit*6.6+fase*3.2);
      neigung += quer*(fase-.5)*.136*fein;
      neigung = (.50+.62*zug)*neigung + (strom*.062+quer*.034)*kamm*gross*riffle;
      neigung *= smoothstep(.015,.24,dicke);
    }
      ${STAUBECKEN_AN ? `// D1314: Im gestauten Wasser gibt es keinen Lauf. Die Flusswellen standen dort als gerade Streifen quer über der Kiesbank; hier kräuselt es sich ohne Richtung.
      if (trueb > .01) {
        vec2 still = bandGefaelle(wp*.85+vec2(.11,.07)*zeit)*.032*gross + bandGefaelle(wp*2.7-vec2(.21,-.17)*zeit)*.0374*fein;
        neigung = steht ? still : mix(neigung,still,clamp(trueb,0.,1.));${FLUT_AN ? FLUTWELLEN : ''}
      }` : ''}
  } else {
    float windfeld = smoothstep(.27,.75,paket)*(.25+.75*smoothstep(.03,.93,ufer));
    float l = dot(wp,wind), q = dot(wp,querwind);
    float bogen = sin(q*1.63 + l*.32 - zeit*.34);
    neigung = wind * (cos(l*6.8 + bogen*1.85 - zeit*${omega(6.8,'2.9')})*.055*gross
      + cos(l*19.0 - q*.74 + bogen*2.6 - zeit*${omega(Math.hypot(19,.74),'6.5')})*.032*fein)
      + querwind * cos(q*3.1 + l*.93 + paket*2.8 - zeit*${omega(Math.hypot(3.1,.93),'1.2')})*.018*gross;
    neigung *= .12+.88*windfeld;${PHYSIK_AKTIV ? ' neigung *= windlast(wp);' : ''}
  }
  vec3 wellenNormale = vec3(neigung.x,0.0,neigung.y);
`;

/**
 * Wasser nach der Blender-Quelle `szenenbau.py:mat_wasser` (ADR-0006).
 *
 * Der Standard naehert Absorption durch transparente Abdunklung an und zeigt
 * direktes Glanzlicht mit IOR 1,333. WasserUmgebung liefert denselben Himmel wie
 * im Spiel als Reflexionskarte. Der Standard hat keine Brechung.
 * Der optionale physikalische Vergleichspfad nutzt Transmission: ein weiterer
 * Szenenpass, auf three r169 in voller Aufloesung. Seine Dicke von 0,4 m ist
 * eine Naeherung fuer das Band, kein gemessener Tiefenpuffer. Spiegelungen von
 * Baeumen erfordern in beiden Faellen zusaetzlich eine Szenenreflexion.
 *
 * Fallendes Wasser behaelt seine Gischt. Die weiche Uferkante und das Zeit-Uniform
 * bleiben fuer beide Pfade erhalten; glatte Normalen verhindern Bruchglas-Facetten.
 */
export function baueWasserMaterial(
  fallend = false,
  physikalisch = false,
  form: 'band' | 'becken' | 'weiher' = 'band',
  probe?: WasserReflexProbe | null,
  stauwehr = false,
): THREE.MeshStandardMaterial {
  const wehrUfer = WEHRUFER_AN && stauwehr && form === 'band' && !fallend && !physikalisch;
  const wehrFall = WEHRUFER_AN && stauwehr && fallend;
  const arm = WEHRBETT_AN && stauwehr && form==='band' && !fallend;
  const standort = (WELTLOOK_AN || arm) && GEWAESSER_ECHT && !physikalisch && !wehrFall;
  const stromschnelle = standort && fallend;
  const mitSpiegel = GEWAESSER_ECHT && (!fallend || stromschnelle);
  const mitFlussachse = standort && form === 'band';
  const wild = WILDBACH_AN && mitFlussachse && !fallend;
  const talwasser = WEHRZIEL_AN && mitFlussachse && !wehrFall && (!fallend || stromschnelle);
  const wehrsee = talwasser && !fallend;
  const material = fallend && !wehrFall && !stromschnelle ? new THREE.MeshStandardMaterial({
    color: PALETTE.wasser.fallend,
    // D131: Das Weiss kommt aus Gischt statt einem harten Sonnenfleck.
    roughness: 0.85, metalness: 0.05,
    transparent: true, opacity: 0.8,
    emissive: new THREE.Color(PALETTE.wasser.fallendGlanz),
    emissiveIntensity: 0.2,
    // Fallendes Wasser wird von beiden Seiten gesehen — man steht auch mal darunter.
    /**
     * Beidseitig, seit es ein Gewässerbett gibt.
     *
     * Vorher lag die Wasserfläche über dem Gelände — man sah sie immer von oben,
     * `FrontSide` reichte. Jetzt steht man **darin**: Die Kamera sitzt beim
     * Schwimmen unter dem Spiegel, und eine einseitige Fläche verschwindet von
     * unten vollständig. Im Weiher sah das aus wie ein dunkles Loch ohne Wasser.
     */
    side: THREE.DoubleSide,
  }) : new THREE.MeshPhysicalMaterial({
    // ADR-0006: die Farbe entsteht aus dem durchscheinenden Bett. Emission und
    // Metall hatten das Wasser selbst im Schatten tuerkis aufgehellt.
    // Quelle: szenenbau.py:mat_wasser (IOR 1,333, Transmission 1, Rauheit 0,03).
    // Ohne Transmission darf die durchsichtige Grundfarbe nicht als deckende
    // Albedo leuchten. Absorption wird dann als neutrales Abdunkeln geblendet;
    // der Farbton kommt vom sichtbaren Gewaesserbett, nicht von Selbstleuchten.
    // D280 (`?gewaesser=1`): dunkler, olivgrüner Wasserkörper (Streulicht im Wasser) statt schwarz.
    color: physikalisch ? new THREE.Color(PALETTE.wasser.durchsicht) : GEWAESSER_ECHT ? new THREE.Color(0.018, 0.03, 0.024) : new THREE.Color(0, 0, 0),
    roughness: wehrFall ? 0.17 : wehrUfer ? 0.075 : 0.03, metalness: 0, transmission: physikalisch ? 1 : 0, ior: 1.333,
    thickness: 0.4,
    attenuationColor: PALETTE.wasser.absorption,
    attenuationDistance: 1 / 0.6,
    // Der Himmel ist die einzige Umgebung in der Karte. Ohne die verdeckenden
    // Baeume des Blender-Renders darf er das Wasser nicht vollstaendig aufhellen.
    envMapIntensity: GEWAESSER_ECHT ? 0.6 : form === 'becken' ? 0.15 : form === 'weiher' ? 0.25 : 0.35,
    transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false,
    forceSinglePass: true,
  });

  const felsbloecke = stauwehr && form === 'band' && !fallend ? STAUWEHR_STROEMUNG.bloecke : [];
  const felsaufrufe = felsbloecke.map(b => {
    const block = [...b.mitte, b.halbbreite, b.unterkante].map(n => n.toFixed(3)).join(',');
    const lauf = [...b.richtung, b.oberkante].map(n => n.toFixed(5)).join(',');
    return `felswasser(vWasserPos, vec4(${block}), vec3(${lauf}), zeit)`;
  }).join(' + ');
  // Der Wasser-Batch enthält die gesamte sichtbare Region. Außerhalb des
  // Einflussbereichs entfallen auch die Projektionen in die beiden Flussachsen.
  const wasserfenster = (achse: number) => {
    const min = Math.min(...felsbloecke.map(b => b.mitte[achse]-8*b.halbbreite));
    const max = Math.max(...felsbloecke.map(b => b.mitte[achse]+8*b.halbbreite));
    return [((min+max)*.5).toFixed(3), ((max-min)*.5+.01).toFixed(3)];
  };
  const [mitteX, halbX] = felsbloecke.length ? wasserfenster(0) : [];
  const [mitteZ, halbZ] = felsbloecke.length ? wasserfenster(1) : [];
  const zeit = { value: 0 };
  material.userData.zeit = zeit;
  // Alle Wasserflaechen einschliesslich Becken/Faelle waehrend einer
  // Szenenaufnahme ausblenden: sonst Selbstreflexion und Target-Feedback.
  material.userData.istWasser = true;
  material.userData.spiegelEmpfang = mitSpiegel;
  // Nur dieser Pfad liest die Differenz zur Grundnormalen. Strömung und
  // Felsnachlauf addieren ausschließlich horizontale Weltkomponenten.
  // D577. Maximaler horizontaler Beitrag von gewaesserWellen am Wehr:
  // 1,12 · hypot(1,5 · (0,084+0,055), 1,5 · 0,024+0,068)
  // + hypot(0,062,0,034) < 0,34. Reserve bis 0,40. Pro Fels
  // zusätzlich 0,16 + 0,15 · hypot(1,0,52) < 0,34.
  if (standort && wehrUfer) {
    material.userData.spiegelNeigung = .40;
    material.userData.spiegelSteine = felsbloecke.map(b =>
      [b.mitte[0], b.mitte[1], 8*b.halbbreite+.02]);
  }
  material.userData.spiegelWellen = standort && wehrUfer ? 'fluss'
    : !standort && !wehrUfer ? 'normal' : undefined;

  /**
   * Uferfaktor 0…1 je Fläche. Band: Quer (`vBand.x` −1…1). Becken: Abstand zum Rechteckrand.
   * Weiher (D268): `uv.x` = halbe Tiefe in 0,5-m-Schritten, von `weiher.ts` je Ecke gesetzt.
   */
  const UFER_AUSDRUCK = form === 'becken' ? '2.0 * min(min(vBand.x, 1.0 - vBand.x), min(vBand.y, 1.0 - vBand.y))'
    : form === 'weiher' ? '2.0 * vBand.x' : '1.0 - abs(vBand.x)';
  // Wellen: auf Bändern längs/quer des Bandes; auf dem Weiher gibt es keine Laufrichtung — dort aus
  // der Weltposition, sonst stünde die Welle über die ganze Fläche gleich.
  const WELLE_Y = form === 'weiher' ? '(vWasserPos.x * 0.9 + vWasserPos.z * 0.5)' : 'vBand.y';
  const WELLE_X = form === 'weiher' ? '(vWasserPos.z * 0.8 - vWasserPos.x * 0.3)' : 'vBand.x';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.zeit = zeit;
    if (PHYSIK_AKTIV && standort) shader.uniforms.uWindzeit = WINDZEIT;
    if (FLUTKAMPF_AN) shader.uniforms.flutkampf = { value: FLUTKAMPF };
    if (FLUT_AN) { shader.uniforms.flutPegel = { value: FLUTPEGEL }; shader.uniforms.flutLoch = { value: LOCHWASSER }; shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n  vFlut.z = 0.;\n#endif'); }
    // Fallendes Wasser läuft schneller. Derselbe Shader, ein anderer Faktor.
    shader.uniforms.uTempo = { value: fallend ? 4.5 : 1 };
    shader.uniforms.uBodenHimmel = BODEN_HIMMEL.karte;
    shader.uniforms.uBodenRahmen = BODEN_HIMMEL.rahmen;
    if (mitSpiegel) {
      shader.uniforms.uSpiegelKarte = SPIEGELBILD.karte; shader.uniforms.uSpiegelMatrix = SPIEGELBILD.matrix;
      shader.uniforms.uSpiegelHoehe = SPIEGELBILD.hoehe; shader.uniforms.uSpiegelAn = SPIEGELBILD.an;
    }
    if (probe && !fallend) {
      shader.uniforms.uWehrReflex = probe.karte;
      shader.uniforms.uWehrMitte = probe.mitte;
      shader.uniforms.uWehrBereit = probe.bereit;
    }
    // D615. Bei MSAA kann die Pixelmitte außerhalb eines schmalen Uferdreiecks
    // liegen. Flusstiefe und Strömung dort nicht extrapolieren. Beide Shader
    // interpolieren dieses Attribut im bedeckten Teil des Pixels.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBand;\nvarying vec3 vWasserPos;'
        + (mitFlussachse ? '\nattribute vec4 wasserlauf; centroid varying vec4 vWasserlauf;' + (FLUT_AN ? ' uniform float flutPegel[2];' : '') : '')
        + (stromschnelle ? '\nattribute float fallsaum; varying float vFallsaum;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (FLUT_AN && mitFlussachse ? FLUTFALL : '') + '  vBand = uv;\n  vWasserPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        + (mitFlussachse ? `\n vWasserlauf = wasserlauf;${FLUT_AN ? ' vWasserlauf.z = max(.0, vWasserlauf.z - flutFall);' : ''}` : '')
        + (stromschnelle ? '\n vFallsaum = fallsaum;' : ''));

    if (talwasser) {
      shader.uniforms.wehrGrund = WEHRGRUND;
      shader.uniforms.wehrAblauf = { value: WEHRABLAUF };
      shader.uniforms.wehrWellen = { value: WEHRWELLEN };
      shader.uniforms.wehrOffen = { value: FELDOFFEN };
      shader.fragmentShader = 'uniform sampler2D wehrGrund; uniform vec2 wehrAblauf; uniform vec4 wehrWellen[2]; uniform float wehrOffen[3];\n' + shader.fragmentShader;
    }
    if (wehrsee && !(wild && BACHFEIN.schaum)) bindeBachschaum(shader);
    if (wehrsee && !(wild && BACHFEIN.licht)) bindeTropfenringe(shader);
    if (wild) {
      shader.vertexShader = 'attribute vec4 bachwirbel; varying vec4 vBachwirbel;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBachwirbel = bachwirbel;');
      shader.fragmentShader = 'varying vec4 vBachwirbel;\n' + shader.fragmentShader;
      if (BACHGANG || BACHFEIN.licht) {
        Object.assign(shader.uniforms, BACHUNIFORMEN);
        const werte = 'uniform float uBachHub, uBachTempo, uBachFluss, uBachTruebe;\n';
        shader.fragmentShader = werte + shader.fragmentShader;
        if (BACHGANG) {
          shader.vertexShader = werte + (BACHFEIN.pegel ? 'attribute vec4 bachprofil;\n' : '') +
            'attribute vec4 bachgang; varying vec4 vBachgang;\n' +
            shader.vertexShader.replace('#include <project_vertex>', `
              vBachgang = bachgang;
              ${BACHPEGEL_GLSL}
              ${BACHFEIN.schaum && BACHFEIN.pegel ? `if (wasserlauf.w >= 6.) {
                vBachgang.y *= exp((uv.y-vBand.y)/${wildbach.schaumSekunden.toFixed(3)});
              }` : ''}
              vWasserPos = (modelMatrix * vec4(transformed,1.)).xyz;
              #include <project_vertex>`);
          shader.fragmentShader = 'varying vec4 vBachgang;\n' + shader.fragmentShader;
        }
        if (BACHFEIN.schaum) bindeBachschaum(shader);
        if (BACHFEIN.licht) {
          bindeTropfenringe(shader);
          shader.uniforms.uBachDecke = REGENDECKE;
          shader.uniforms.uBachZenit = { value: SPIEGELHIMMEL.zenit };
          shader.uniforms.uBachHorizont = { value: SPIEGELHIMMEL.horizont };
          shader.fragmentShader = BACHWEG_GLSL +
            'uniform vec3 uBachZenit, uBachHorizont; uniform float uBachDecke;\n' + shader.fragmentShader;
        }
      }
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + (FLUT_AN ? 'uniform float flutLoch[1];\n' + FLUTRAUSCHEN : '') + (FLUTKAMPF_AN ? 'uniform float flutkampf[8];\n' : '') + 'uniform float zeit;\nuniform float uTempo;\nvarying vec2 vBand;\nvarying vec3 vWasserPos;\nuniform sampler2D uBodenHimmel;\nuniform vec4 uBodenRahmen;\n' + (mitFlussachse ? 'centroid varying vec4 vWasserlauf;\n' : '') + (stromschnelle ? 'varying float vFallsaum;\n' : '') + BAND_RAUSCHEN_GLSL + (PHYSIK_AKTIV && standort ? WIND_FUNKTIONEN + WASSERPHYSIK_GLSL : '') + (felsaufrufe || wild ? FELSWASSER_GLSL : '') + (probe && !fallend ? /* glsl */ `
uniform samplerCube uWehrReflex;
uniform vec3 uWehrMitte;
uniform float uWehrBereit;
float wehrAnteil(vec3 p) {
  // Unter Wasser keine oberseitige Luft-/Vegetationsaufnahme vortaeuschen.
  if (!gl_FrontFacing) return 0.0;
  float horizontal = 1.0 - smoothstep(25.0, 55.0, distance(p.xz, uWehrMitte.xz));
  float hoehe = 1.0 - smoothstep(2.0, 5.0, abs(p.y - uWehrMitte.y));
  return horizontal * hoehe * uWehrBereit;
}
` : ''))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + (probe && !fallend
        ? VERDECKT_GLSL.replace('reflectedLight.indirectSpecular *= mix(1.0, texture2D(uBodenHimmel, uvH).r, kante);',
          'reflectedLight.indirectSpecular *= mix(mix(1.0, texture2D(uBodenHimmel, uvH).r, kante), 1.0, wehrAnteil(vWasserPos));')
        : VERDECKT_GLSL))
      .replace('#include <color_fragment>', wehrFall ? /* glsl */ `#include <color_fragment>
  float ufer = ${UFER_AUSDRUCK};
  float dicke = mix(0.025, 0.42, smoothstep(0.12, 0.78, ufer));
  float strich = bandRauschen(vec2(vBand.x * 9.0, vBand.y * 2.8 - zeit * 1.8));
  float klein = bandRauschen(vec2(vBand.x * 21.0, vBand.y * 5.3 - zeit * 2.7));
  float gischt = smoothstep(0.52, 0.86, strich * 0.72 + klein * 0.28) * smoothstep(0.08, 0.48, ufer);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.47, 0.46), gischt);
  diffuseColor.a *= smoothstep(0.0, 0.30, ufer);
` : fallend && !stromschnelle ? /* glsl */ `#include <color_fragment>
  float ufer = ${UFER_AUSDRUCK};

  /* Tiefe.
   *
   * Ein Bach ist am Ufer knöcheltief und in der Mitte hüfttief, und man sieht das
   * an der Farbe, nicht an der Geometrie: Je mehr Wasser über dem Grund steht, desto
   * mehr rotes Licht ist weg. Deshalb läuft die Mitte ins Blaugrüne und wird
   * dunkler, das Ufer bleibt hell und sandig.
   *
   * Das ist billiger und robuster als echte Tiefenberechnung: Die bräuchte den
   * Tiefenpuffer der Szene, ein zweites Rendertarget und würde auf Handys genau die
   * Fuellrate kosten, die wir nicht haben. */
  float tiefe = smoothstep(0.0, 0.75, ufer);
  vec3 grund = vec3(0.44, 0.46, 0.42);
  vec3 tief  = diffuseColor.rgb * vec3(0.55, 0.85, 0.95);
  diffuseColor.rgb = mix(grund, tief, tiefe);
  // Über tiefem Wasser sieht man den Grund nicht mehr — Deckkraft steigt mit.
  float deckung = mix(0.72, 0.97, tiefe);
  // Weiche Uferkante statt Plattenrand.
  diffuseColor.a = deckung * smoothstep(0.0, 0.28, ufer);
` + GISCHT_GLSL : /* glsl */ `#include <color_fragment>
  float ufer = ${UFER_AUSDRUCK};
  ${FLUT_AN && standort && mitFlussachse ? '// D1813: Durch das offene Feld schiesst ein eigener Wasserkörper, kein flacher Spiegel.\n  { vec2 loch = vWasserPos.xz - vec2(1087.,859.); if (flutLoch[0] > .5 && vWasserlauf.w < -1.99 && loch.x > -5.3 && loch.x < 5. && abs(loch.y) < 2.5 + .62*max(0.,-1.-loch.x)) { discard; return; } }' : ''}
  ${standort ? `vec4 gewaesser = ${mitFlussachse ? 'vWasserlauf' : 'vec4(0.0,0.0,2.4,0.0)'};
  ${wild ? `bool kaskade = gewaesser.w > 3.5;
  bool strahl = kaskade && gewaesser.w < 5.5;
  if (kaskade) gewaesser.w = -1.;${BACHFEIN.pegel ? '\n  if (kaskade) gewaesser.z = max(0.,gewaesser.z);' : ''}` : ''}
  float torfgraben = step(1.5,gewaesser.w);
  bool kiesarm = gewaesser.w < -.5;
  ${STAUBECKEN_AN ? 'float trueb = clamp(-1.-gewaesser.w,0.,1.); bool steht = trueb > .995;' : ''}${WEHRZIEL_AN ? TALTRUEBUNG : ''}
  ${FLUT_AN ? 'float gewaesserW = gewaesser.w, flutdecke = 0.;' : ''}${wehrsee ? ' float seeSchaum = 0.;' : ''}
  ${FLUTKAMPF_AN ? 'float schwarz = 0.;' : ''}
  gewaesser.w = clamp(gewaesser.w,0.,1.);
  float tempoWasser = length(gewaesser.xy);` : ''}
  // Dichte .6 aus der Blender-Quelle; die Bandmitte ist nur eine Tiefennaeherung.
  ${felsaufrufe ? `vec3 nachlauf = vec3(0.0);
  if (all(lessThan(abs(vWasserPos.xz-vec2(${mitteX},${mitteZ})),vec2(${halbX},${halbZ})))) {
    nachlauf = (${felsaufrufe}) * smoothstep(.02,.38,ufer);
  }` : ''}
  ${standort ? `float dicke = kiesarm ? gewaesser.z : max(.018,gewaesser.z*sqrt(clamp(ufer,0.0,1.0)));${talwasser ? TALWASSER : ''}
  if (kiesarm) {
    // Flache Kiesinseln bleiben sichtbar. Kein dunkler Saum an der Uferkante.
    ufer = smoothstep(.005,.31,dicke);${talwasser ? ' ufer = mix(ufer,smoothstep(.0,.04,dicke),talfilm);' : ''}
    diffuseColor.rgb = mix(vec3(.069,.065,.044),vec3(.014,.045,.041),smoothstep(.07,.82,dicke));
    ${STAUBECKEN_AN ? `// D1314: Aufgewühlter Schluff streut graugrün zurück, der Grund verschwindet nach gut einem halben Meter. In Schlieren zieht klareres Wasser durch.
    ${FLUT_AN ? '// D1368: Läuft das Wasser wieder, setzt sich der Schlamm: dunkler, klarer, nicht mehr lehmgelb.\n    float flutKlar = smoothstep(.3,1.,flutPegel[1]/2.9); trueb *= 1.-.12*flutKlar;' : ''}
    trueb *= .78 + .44 * ${PHYSIK_AKTIV ? 'wasserMuster(vWasserPos.xz*.55,gewaesser.xy*.55,zeit)' : 'bandRauschen(vWasserPos.xz * .55 + gewaesser.xy * zeit * .3)'};
    diffuseColor.rgb = mix(diffuseColor.rgb,${FLUT_AN ? 'mix(mix(' + FLUTSCHLUFF.flach + ',' + FLUTSCHLUFF.tief + ',smoothstep(.2,1.8,dicke)),mix(vec3(.036,.031,.021),vec3(.022,.021,.014),smoothstep(.1,.9,dicke)),flutKlar)' : 'vec3(.078,.098,.084)'},clamp(trueb,0.,1.)*smoothstep(.0,.26,dicke));` : ''}
    ${FLUTKAMPF_AN ? SCHWARZWASSER_GLSL : ''}
  }
  diffuseColor.rgb *= mix(vec3(1.0),vec3(1.65,.83,.50),gewaesser.w);
  // Huminsäuren tönen den unteren Durchblick. Am flachen Rand scheint der Torf durch.
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.043,.026,.014),torfgraben);` : `float dicke = mix(${wehrUfer ? '0.035' : '0.08'}, ${GEWAESSER_ECHT ? (form === 'band' ? (wehrUfer ? '1.18' : '1.6') : '3.0') : '0.8'}, smoothstep(${wehrUfer ? '0.18, 0.84' : GEWAESSER_ECHT ? '0.0, 0.6' : '0.0, 0.75'}, ufer)); `}
  ${stromschnelle ? `// Luft dringt in Strähnen zwischen den schnellen Rinnen ein. Der Grund bleibt dazwischen sichtbar.
  float wirbel = ${PHYSIK_AKTIV ? 'wasserMuster(vec2(vBand.x*3.1 + vWasserPos.x*.09, vBand.y*.74),vec2(0.,tempoWasser*.74),zeit)' : 'bandRauschen(vec2(vBand.x*3.1 + vWasserPos.x*.09, vBand.y*.74 - zeit*.98))'};
  float schaum = smoothstep(.51,.81,wirbel) * smoothstep(.08,.58,ufer) * smoothstep(0.0,1.0,vFallsaum);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.39,.43,.42),schaum*.63);` : ''}
  diffuseColor.a *= smoothstep(0.0, 0.28, ufer);
  ${FLUT_AN && mitFlussachse ? `// D1367: Schaumfäden ziehen mit dem Strom. Am Verhau steht der Schaum, voll Laub und Rinde; \`wasserlauf.w\` unter −2 trägt diesen Anteil.
  if (steht) {
    vec2 wp = vWasserPos.xz, mit = wp - ${FLUTZUG}*zeit, zug = normalize(${FLUTZUG}), qzug = vec2(-zug.y,zug.x); float stau = clamp(-2.-gewaesserW,0.,1.);
    // Schlieren: verzogene Züge, in Flocken zerrissen. Am Verhau dreht sich der Schaum in Placken.
    float zieht = flutRauschen(vec2(dot(mit,zug)*.13, dot(mit,qzug)*1.15 + 2.4*flutRauschen(mit*.21))), nahsicht = 1.-smoothstep(.012,.05,length(fwidth(wp)))${wehrsee ? ';\n' : `, flocken = flutRauschen(mit*13.)*.5 + mix(.5,flutRauschen(mit*41.),nahsicht)*.5;
    ${WEHRZIEL_AN ? '// D1788: Flocken von 8 cm zerfielen in der Ferne in Punktreihen. Unter Bildpunktgrösse steht ihr Mittel.\n    flocken = mix(.5,flocken,1.-smoothstep(.02,.07,length(fwidth(wp))));\n    ' : ''}float faden = smoothstep(.72,.94,zieht)*smoothstep(.40,.68,flocken)*.50;
`}    vec2 dreh = wp + .5*vec2(sin(wp.y*.9+zeit*.11),cos(wp.x*.8-zeit*.09));
    float placken = flutRauschen(dreh*.62)*.52 + flutRauschen(dreh*2.1)*.28 + flutRauschen(dreh*9.)*.20;
${wehrsee ? `${FLUTKAMPF_AN ? '    // Braune Fäden zieht am See nur der Sog des Kampfes.\n    float flutschaum = 0.;\n' : ''}    // D1847: Rücklauf vor den verkeilten Stämmen (HAUFEN.vorn). Zwei
    // Strähnen je 5,4-m-Feld, mit dem Blasenfeld des Wildbachs verwirbelt.
    float weg = (1084.1-wp.x)/zug.x;
    float quelle = wp.y+weg*zug.y;
    bool sued = quelle > 859.;
    float quer = (quelle-(sued ? 866. : 852.))*zug.x;
    float rest = 1.-smoothstep(.02,.20,sued ? wehrOffen[0] : wehrOffen[2]);
    float spur = smoothstep(-.5,.0,weg)*(1.-smoothstep(16.,22.,weg))*rest;
    if (spur > .0 && abs(quer) < 2.7) {
      vec2 ort = vec2(quer,weg-length(${FLUTZUG})*zeit);
      ort.x += .56*(flutRauschen(ort*.68)-.5);
      vec4 blase = texture2D(uFlocken,ort/vec2(2.56,5.12));
      float abstand = abs(ort.x+.30*(blase.b-.5))-1.35;
      float radius = mix(.010,.032,blase.g);
      float pixel = max(.004,.5*fwidth(abstand));
      float faden = (1.-smoothstep(max(.0,radius-pixel),radius+pixel,abs(abstand)))*min(1.,radius/pixel);
      seeSchaum = spur*faden*smoothstep(.42,.64,blase.a)*(.55+.45*blase.r)*smoothstep(.01,.12,dicke);
    }` : `    float flutRuhe = 1.-.8*smoothstep(.3,1.,flutPegel[1]/2.9);
    float flutschaum = flutRuhe*max(faden, smoothstep(.78-${WEHRZIEL_AN ? '.24' : '.50'}*stau,.90-${WEHRZIEL_AN ? '.20' : '.42'}*stau,placken)*smoothstep(.02,.30,stau)*(.50+.50*mix(.5,flutRauschen(wp*47.),nahsicht))*.80)*smoothstep(.01,.12,dicke);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.165,.138,.098)*(.85+.3*flutRauschen(wp*2.3)),flutschaum*.85);`}
    // Laub und Rindenstücke, fingerlang; einzeln in den Schlieren, dicht im Schaum.
    float blatt = flutRauschen(mix(mit,wp,step(.3,stau))*vec2(43.,25.)), dichte = max(.55*smoothstep(.58,.82,zieht), smoothstep(.25,.85,stau)*smoothstep(${WEHRZIEL_AN ? '.52,.76' : '.35,.62'},placken));
    float laub = smoothstep(.94-.20*dichte,.98-.20*dichte,blatt)*step(.02,dichte)*nahsicht;
    diffuseColor.rgb = mix(diffuseColor.rgb,mix(vec3(.030,.020,.010),vec3(.085,.050,.018),flutRauschen(wp*5.)),laub*.9);
    ${FLUTKAMPF_AN ? SOG_GLSL : ''}
    flutdecke = clamp(${wehrsee && !FLUTKAMPF_AN ? 'laub' : 'max(flutschaum,laub)'}*smoothstep(.0,.05,dicke),0.,1.);
  }` : ''}
  ${talwasser ? `diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.50,.52,.49)*${WEHRFARBE.aufprall},talschaum);
  flutdecke = max(flutdecke,talschaum);` : ''}
  ${wild ? WILDBACH_LUFT : ''}
  ${mitFlussachse ? `// D1081: Schaum unter den Stufen; so schnell fließt nur stürzendes Wasser.
  if (kiesarm && ${talwasser ? 'talfilm < .01 && ' : ''}${wild && BACHFEIN.schaum ? '!kaskade && ' : ''}tempoWasser > 2.4) {
    vec2 lauf = gewaesser.xy / tempoWasser, ort = vec2(dot(vWasserPos.xz, lauf) * 3.1 - zeit * 2.6, dot(vWasserPos.xz, vec2(-lauf.y, lauf.x)) * 8.5);
    float schaum = smoothstep(2.4, 3.4, tempoWasser) * smoothstep(.40, .72, .65 * bandRauschen(ort) + .35 * bandRauschen(ort * 2.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .54, .52), schaum * .85);
    diffuseColor.a = max(diffuseColor.a, schaum * .8);
  }` : ''}
`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
  ${standort ? gewaesserWellen(wild) : `  // Zwei Wellenzüge unterschiedlicher Länge und Geschwindigkeit. Der zweite läuft
  // schräg, sonst entsteht ein sichtbares Streifenmuster.
  float w1 = sin(${WELLE_Y} * 2.3 - zeit * uTempo * 1.7 + ${WELLE_X} * 1.1);
  float w2 = sin(${WELLE_Y} * 5.9 - zeit * uTempo * 2.9 - ${WELLE_X} * 2.7);
  float kraus = bandRauschen(vec2(${WELLE_Y} * 1.7 - zeit * uTempo * 0.6, ${WELLE_X} * 3.0)) - 0.5;
  // normal liegt im Sichtraum. Die Weltwelle muss mitgedreht werden, sonst
  // aendert ein Kameraschwenk die Wasseroberflaeche selbst.
  vec3 wellenNormale = vec3(w2 * 0.10 + kraus * 0.16, 0.0, w1 * 0.14);
  ${GEWAESSER_ECHT && !fallend ? `
  // D280: Wellen aus drei Rauschlagen (5 m, 1,7 m, 0,5 m), die mit dem Wind treiben — kein Sinus-Streifen.
  // Normale aus dem Gefälle der Höhe (Differenzen); ruhig auf Teich und Weiher, bewegter im Bach.
  {
    vec2 wp = vWasserPos.xz;
    vec2 wind = vec2(0.35, 0.22) * zeit * uTempo;
    float e = 0.12;
    #define WH0(p) (bandRauschen((p) * 0.2 + wind * 0.25) * 0.55 + bandRauschen((p) * 0.6 - wind * 0.6) * 0.3 + bandRauschen((p) * 2.0 + wind * 1.4) * 0.15)
    ${wehrUfer ? `#define WH(p) (bandRauschen((p) * vec2(0.75, 1.45) - wind * .75) * .74 + bandRauschen((p) * 4.0 + wind * .4) * .26)` : WELLEN_ECHT ? `
    // D293 (Blender-Aufbau): Ringwelle um einen fernen Mittelpunkt, Phase mit Rauschen verzerrt (Distortion ~4,8),
    // Wellenlänge 1,3 m, läuft mit der Zeit nach aussen; dazu eine feine Lage (0,15 m) für das Glitzern. Mischung
    // 1:1 mit dem Rauschen wie im Mix-Knoten (Faktor 0,5).
    #define WRING(p) (0.5 + 0.5 * sin(length((p) - vec2(-180.0, 140.0)) * 4.83 + 4.8 * (bandRauschen((p) * 0.35 + wind * 0.1) - 0.5) * 2.0 - zeit * uTempo * 1.6))
    #define WH(p) (mix(WH0(p), WRING(p), 0.5) + bandRauschen((p) * 6.5 + wind * 2.0) * 0.06)` : '#define WH(p) WH0(p)'}
    float h0 = WH(wp), hx = WH(wp + vec2(e, 0.0)), hz = WH(wp + vec2(0.0, e));
    #undef WH0
    ${WELLEN_ECHT ? '#undef WRING' : ''}
    #undef WH
    wellenNormale = vec3(h0 - hx, 0.0, h0 - hz) / e;
  }` : ''}
`}
  ${talwasser ? 'wellenNormale += talwelle;' : ''}${wehrsee ? `
  // Derselbe Ring wie auf dem nassen Weg, mit der Strömung versetzt. Im flachen Blick ausblenden.
  float seePixel = length(fwidth(vWasserPos.xz)), seeRing = .0;
  if (steht) {
    // Kurze Wellen brechen das Spiegelbild, die großen Formen bleiben stehen.
    wellenNormale.xz += .055*bandGefaelle((vWasserPos.xz-${FLUTZUG}*zeit)*3.1)*(1.-smoothstep(.04,.14,seePixel));
  }
  if (steht && uSchauer > .001 && seePixel < .105) {
    vec2 regenOrt = vWasserPos.xz - ${FLUTZUG}*zeit;
    vec2 ring = tropfenring(regenOrt)*uSchauer*(1.-smoothstep(.025,.105,seePixel));
    wellenNormale.xz += ring;
    // Auch vor gleichförmigem Spiegelbild bleibt die helle und dunkle Flanke lesbar.
    seeRing = dot(ring,normalize(cameraPosition.xz-vWasserPos.xz+vec2(.0001)))/.105;
  }` : ''}
  ${felsaufrufe ? 'normal += mat3(viewMatrix) * vec3(nachlauf.x,0.0,nachlauf.y);' : ''}
  normal = normalize(normal + mat3(viewMatrix) * wellenNormale * ${standort ? '1.0' : wehrFall ? '0.42' : fallend ? '1.0' : GEWAESSER_ECHT ? (form === 'band' ? (wehrUfer ? '0.095' : '0.18') : WELLEN_ECHT ? '0.10' : '0.04') : '0.15'});
`);
    if (standort && mitFlussachse && !fallend) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (kiesarm) roughnessFactor = mix(.078,.132,smoothstep(.18,.8,tempoWasser));
        ${talwasser ? 'roughnessFactor = mix(roughnessFactor,.75,talschaum);' : ''}
        ${wild ? 'if (kaskade) roughnessFactor = mix(.115,.68,luft);' : ''}
      `);
    }
    if (BACH_ECHT && (!fallend || stromschnelle)) {
      // D267: Waldkante in der Spiegelung. Unter ihr liegt das gegenüberliegende Ufer mit Bäumen,
      // dunkel und grünbraun; darüber der Himmel. Weiche Kante, und die Wellennormale verzieht sie.
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  {
    vec3 spiegelWelt = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float ueberKante = smoothstep(0.12, 0.45, spiegelWelt.y);
    ${wild ? `if (kaskade) {
      // Offene Rinne. Die Umgebungsaufnahme bleibt auch knapp über dem
      // Horizont sichtbar. Die BRDF gewichtet Fresnel genau einmal.
      ${BACHFEIN.licht ? `// Die Himmelskarte folgt der Tageszeit. Bei Regen ändern sich
      // Horizont und Zenit nach der Aufnahme direkt an der Kuppel.
      vec3 decke = mix(uBachHorizont,uBachZenit,sqrt(clamp(spiegelWelt.y,0.,1.)));
      radiance = mix(radiance,decke*envMapIntensity,uBachDecke)
        *mix(.24,1.,smoothstep(-.09,.12,spiegelWelt.y));`
        : 'radiance *= mix(vec3(.23,.28,.31),vec3(1.18,1.35,1.59),smoothstep(-.09,.12,spiegelWelt.y));'}
    } else` : ''}
    radiance *= mix(${wehrUfer ? 'vec3(0.30, 0.36, 0.32)' : standort ? 'mix(vec3(.09,.115,.07),vec3(.55,.57,.53),torfgraben)' : 'vec3(.09,.115,.07)'}, vec3(1.0), ueberKante);
  }
  #endif
`);
    }
    if (mitSpiegel) {
      // D280: Spiegelbild der Szene (`spiegelbild.ts`) statt Himmelskarte, wo die Fläche auf der Spiegelhöhe
      // des nächsten Stillgewässers liegt. Die Wellennormale verzieht das Bild; am Bildrand weich zurück
      // zur Himmelskarte. Fresnel und BRDF macht three.js danach wie bisher.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uSpiegelKarte;\nuniform mat4 uSpiegelMatrix;\nuniform float uSpiegelHoehe;\nuniform float uSpiegelAn;')
        .replace('#include <lights_fragment_end>', /* glsl */ `
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  if (uSpiegelAn > 0.5 && gl_FrontFacing && abs(vWasserPos.y - uSpiegelHoehe) < ${wehrUfer ? WEHR_SPIEGEL.hoehenband : '0.6'}) {
    vec4 sp = uSpiegelMatrix * vec4(vWasserPos, 1.0);
    vec2 suv = sp.xy / sp.w + ${wehrUfer || standort ? `(normal.xy - nonPerturbedNormal.xy) * ${WEHR_SPIEGEL.normalenversatz}` : 'normal.xy * 0.03'};
    float imBild = smoothstep(0.0, 0.04, suv.x) * (1.0 - smoothstep(.96, 1.0, suv.x)) * smoothstep(0.0, 0.04, suv.y) * (1.0 - smoothstep(.96, 1.0, suv.y));
    ${wehrUfer || standort ? `imBild *= 1.0 - smoothstep(0.30, ${wehrUfer ? WEHR_SPIEGEL.hoehenband : '0.6'}, abs(vWasserPos.y - uSpiegelHoehe));` : ''}
    ${FLUT_AN ? 'vec4 spb = texture2D(uSpiegelKarte, suv); radiance = mix(radiance, spb.rgb, imBild * min(1., spb.a));' : 'radiance = mix(radiance, texture2D(uSpiegelKarte, suv).rgb, imBild);'}
  }
  #endif
  #include <lights_fragment_end>`);
    }
    if (probe && !fallend) {
      // PBR verarbeitet die lokale Strahlung ueber denselben Fresnel-/BRDF-Pfad
      // wie den Himmel. Keine additive Emission und kein globales environment.
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', /* glsl */ `
  #include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    float anteilWehr = wehrAnteil(vWasserPos);
    if (anteilWehr > 0.0) {
      vec3 spiegelRichtung = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
      vec3 wehrStrahlung = textureCube(uWehrReflex, spiegelRichtung).rgb * envMapIntensity;
      radiance = mix(radiance, wehrStrahlung, anteilWehr);
    }
  #endif
`);
    }
    if (wehrFall || ((!fallend || stromschnelle) && !physikalisch)) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
  // Klarwasser hat keine diffuse Albedo: outgoingLight enthaelt nur Reflexion.
  // Sie darf beim Alpha-Blenden nicht nochmals mit der Absorption skaliert werden.
  // F0 folgt IOR 1,333; Fresnel und Absorption begrenzen den sichtbaren Grund.
  float cosBlick = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float f0 = pow((1.333 - 1.0) / (1.333 + 1.0), 2.0);
  float reflexion = f0 + (1.0 - f0) * pow(1.0 - cosBlick, 5.0);
  float deckung = 1.0 - (1.0 - reflexion) * exp(-${standort ? 'mix(mix(.56,1.35,gewaesser.w),4.8,torfgraben)' : '0.6'} * dicke);
  ${wild ? `if (kaskade) {
    // D274 und der Kiesarm begrenzen Spitzlichter. Diffus an den Blasen
    // gestreutes Sonnen- und Himmelslicht bleibt davon ausgenommen.
    vec3 glanz = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    vec3 diffus = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    ${BACHFEIN.licht ? BACHKONZENTRATION_GLSL : `// Snellius, Blickweg im Wasser. Der Strahl ist quer zur Bahn dünn.
    float weg = dicke * inversesqrt(1.-(1.-cosBlick*cosBlick)/(1.333*1.333));
    // Grundlicht durchquert das Wasser zweimal. Senkrechter Einfall
    // als kürzester Hinweg, gebrochener Rückweg zum Auge. Effektiver
    // Verlust durch Streuung und Absorption in 1/m (Setzung).
    float lichtweg = strahl ? weg : dicke + weg;
    float durchlass = exp(-${wildbach.extinktion.toFixed(4)}*lichtweg)*(1.-luft);`}
    deckung = 1.-(1.-reflexion)*durchlass;
    diffus *= (1.-reflexion)*(1.-durchlass);
    diffus /= 1.+.38*diffus;
    outgoingLight = glanz/(1.+.58*glanz) + diffus;
  } else {` : ''}
${BACH_ECHT ? `  // D274: Spitzen der Spiegelung weich begrenzen (Reinhard auf die Reflexion). Sonne und heller Himmel
  // spiegelten als harte weisse Platte mit Streifenmuster; die Spiegelung bleibt, brennt aber nicht aus.
  outgoingLight = outgoingLight / (1.0 + 0.6 * outgoingLight);
` : ''}  ${wehrUfer ? `// Lichtstreuung im Wasserkörper wächst mit dem optischen Weg.
  outgoingLight += reflectedLight.indirectDiffuse * (1.0 - exp(-0.6 * dicke)) * 0.48;` : ''}
  ${standort ? `if (kiesarm) {
    // Nur helle Reflexe abrollen. Das Spiegelbild im Schatten behält
    // seine Zeichnung, eine helle Lichtung wird nicht zum weißen Band.
    float spitze = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
${BACHPLATZ_AN ? `    // D1081: Am Bachplatz liegt der Bach frei unter dem Himmel; dort darf er spiegeln, sonst liest er sich als trockener Kies.
    float amPlatz = step(abs(vWasserPos.x+85.),36.)*step(abs(vWasserPos.z-22.),9.);
    outgoingLight /= 1.+mix(6.2,1.5,amPlatz)*max(0.,spitze-.075);` : FLUT_AN ? '    outgoingLight /= 1.+mix(6.2,1.1,trueb)*max(0.,spitze-.075-.15*trueb);' : '    outgoingLight /= 1.+6.2*max(0.,spitze-.075);'}
${FLUTKAMPF_AN ? '    // D1787: Über Schwarz fehlt jedes Licht aus der Tiefe, der Himmel steht allein auf dem Spiegel. Benannte Abweichung: bei trübem Licht bis 1,7-fach heller als nach Fresnel, sonst läse es sich als Loch; helle Spiegelungen bleiben, wie sie sind.\n    outgoingLight *= 1.+.7*schwarz*(1.-smoothstep(.04,.20,spitze));\n' : ''}    float streuung = 1.0-exp(-1.18*dicke);
    outgoingLight += reflectedLight.indirectDiffuse * streuung * ${FLUT_AN ? `mix(.8,.34,trueb)${FLUTKAMPF_AN ? '*(1.-.6*schwarz)' : ''}` : '.8'};
    deckung = 1.-(1.-reflexion)*exp(-${STAUBECKEN_AN ? FLUT_AN ? `(.90+3.6*trueb${FLUTKAMPF_AN ? '+9.*schwarz' : ''})` : '(.90+8.5*trueb)' : '.90'}*dicke);${FLUT_AN ? ' deckung = max(deckung, flutdecke*.9);' : ''}
  }` : ''}
  ${wild ? '}' : ''}
  ${talwasser ? `if (talfilm > .0) {
    // Optische Weglänge durch den Film. Nur an den Schaumkämmen und
    // bei streifendem Blick überwiegt das Licht von der Oberfläche.
    float film = 1.-(1.-reflexion)*exp(-.90*dicke);
    float decke = max(film,talschaum);
    outgoingLight = mix(outgoingLight,outgoingLight*decke,talfilm);
    deckung = mix(deckung,decke,talfilm);
  }
  ` : ''}${wehrsee ? `// Die Spiegelkarte trägt den Kontrast. Vom warmen Abend im
  // Zielbild nur die halbe Differenz zur Aufnahme der Leitung übernehmen.
  if (steht) {
    vec3 spiegellicht = reflectedLight.indirectSpecular;
    // Bei flachem Blick tritt die Reflexion hervor, die diffuse
    // Streuung im Schluff nimmt im selben Verhältnis ab.
    // Runde 15. Im Ziel reicht das Wasser von .033 (P10) bis .375 (P98),
    // zuletzt stand es zwischen .060 und .119: Die Streuung im Schluff
    // überdeckte das Spiegelbild. Tiefes Wasser gibt nur noch 40 % davon zurück.
    outgoingLight = mix(outgoingLight*.40,spiegellicht,reflexion)+spiegellicht*.82;
    outgoingLight *= ${WEHRFARBE.see}*mix(vec3(1.09,1.30,1.24),vec3(1.30),max(reflexion,flutdecke));
    outgoingLight.r = clamp(outgoingLight.r,1.05*outgoingLight.g,1.20*outgoingLight.g);
    float ferne = smoothstep(6.,21.,distance(cameraPosition,vWasserPos));
    outgoingLight *= mix(${WEHRFARBE.nah},${WEHRFARBE.fern},ferne);
    // Nur helle Reflexe der Himmelsöffnung auf den Wellenkämmen.
    // Die vorhandene Spiegelkarte bestimmt Richtung und Abschattung.
    float himmelslicht = dot(spiegellicht,vec3(.2126,.7152,.0722));
    float bahn = smoothstep(.034,.070,himmelslicht)*(1.-.5*ferne);
    outgoingLight += bahn*spiegellicht*(.28/.079-1.54);
    outgoingLight *= 1.+.85*clamp(seeRing,-1.,1.);
    float wasserhell = dot(outgoingLight,vec3(.2126,.7152,.0722));
    outgoingLight = mix(outgoingLight,vec3(2.5*wasserhell),seeSchaum);
  }
  ` : ''}outgoingLight /= max(deckung, 0.0001);
  ${talwasser ? `if (talfilm > .0) outgoingLight = min(outgoingLight,vec3(.35));
  if (restlauf > .0) {
    outgoingLight = mix(outgoingLight,mix(min(outgoingLight,vec3(.052,.049,.043)),vec3(.35),talschaum),restlauf);
    deckung = mix(deckung,.24+talschaum,restlauf);
  }` : ''}
  diffuseColor.a *= ${wehrFall ? 'mix(deckung, 0.79, gischt)' : 'deckung'};
  #include <opaque_fragment>
`);
    }
    if (felsaufrufe) {
      // Eingemischte Luft streut das vorhandene Licht auch im Baumschatten.
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>',
        'material.diffuseColor = mix(material.diffuseColor, vec3(.48,.54,.49), nachlauf.z);\n#include <lights_fragment_begin>');
    }
  };
  if (wild && BACHFEIN.licht) material.userData.bachlicht = true;
  const fein = wild && (BACHFEIN.licht || BACHGANG) ? `-fein${+BACHFEIN.licht}${+BACHFEIN.schaum}${+BACHFEIN.pegel}` : '';
  material.customProgramCacheKey = () => `${fein}${standort ? 'standort-' : ''}brachland-wasser-v9${wild ? '-wildbach-r5' : ''}${PHYSIK_AKTIV ? '-physik' : ''}${wehrFall ? '-wehrfall' : ''}${wehrUfer ? '-wehrufer' : ''}${felsaufrufe ? '-felsnachlauf' : ''}${GEWAESSER_ECHT ? '-gewaesser' : ''}${WELLEN_ECHT ? '-wellen' : ''}-${form}-${fallend ? 'fall' : physikalisch ? 'physikalisch' : 'lauf'}${probe && !fallend ? '-wehrprobe-v1' : ''}${BACH_ECHT && !fallend ? '-bach' : ''}`;
  return material;
}

/** D1367: Eine Fläche auf dem Beckenspiegel (Attribut `senkbar`) fällt mit dem Wasser. Ohne `?flut=1` bleibt das Material, wie es ist. */
export function flutfallMaterial<T extends THREE.Material>(m: T): T {
  if (!FLUT_AN) return m;
  m.customProgramCacheKey = () => 'flutfall';
  m.onBeforeCompile = sh => { sh.uniforms.flutPegel = { value: FLUTPEGEL }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float flutPegel[2]; attribute float senkbar;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.y -= min(flutPegel[1], senkbar);'); };
  return m;
}

/** D1360: So viele Meter unter dem Spiegel liegt der Deckel. Tiefer als das tiefste Wellental am Flussvater (0,27 m), sonst stünde er in der Mulde. */
export const DECKEL_SINKT = .4;
/** D1360: Näher am Spiegel schneidet die Nahebene (0,2 m) das Wasser vor dem Auge auf; dann ruht der Deckel, sonst stünde er als dunkle Fläche im Bild. */
export const DECKEL_AUGE = .4;
/**
 * D1360: Deckel unter dem trüben Beckenwasser. Er ist fast umsonst und verdeckt den teuren Boden, den man durch das Wasser nicht sieht.
 *
 * Er bleibt im Bild genau dort, wo die undurchsichtige Wasserfläche liegt, und rückt nur in der Tiefe zurück: Jeder Punkt wandert auf seinem Sehstrahl
 * vom Auge weg, bis er 0,4 m unter dem Spiegel liegt. Einfach abgesenkt sähe man ihn bei flachem Blick durch das klare Wasser am Rand. Von unten ist er nicht da.
 */
export function baueDeckelMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: FLUT_AN ? '#241c12' : '#232821', fog: false });
  m.customProgramCacheKey = () => 'beckendeckel';
  flutfallMaterial(m); const davor = m.onBeforeCompile;
  m.onBeforeCompile = (sh, gl) => { davor.call(m, sh, gl); sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  float augenhoehe = cameraPosition.y - (modelMatrix * vec4(transformed, 1.)).y;
  gl_Position = augenhoehe < ${DECKEL_AUGE.toFixed(2)} ? vec4(0., 0., 2., 1.) : projectionMatrix * vec4(mvPosition.xyz * (1. + ${DECKEL_SINKT.toFixed(2)} / augenhoehe), 1.);`); };
  return m;
}

/**
 * Feldwege und Straßen.
 *
 * Gleiche Idee, ruhiger eingestellt: ausgefranster Rand statt weicher Uferverlauf,
 * Spurrinnen über `uv.x`, Flecken über die Weltposition. Ein Weg soll ausgetreten
 * wirken, nicht gestreichelt.
 */
/**
 * D285: Wegscans (`tools/hausscans.py weg`): 2 × 2-Atlas Asphalt, Schotter, Erdpfad, Graspfad — Farbe als
 * Modulation (Mittel 0,5 → ×2), der Ton bleibt `WEGBELAG`. Welcher Scan, folgt aus dem Belag: Randschärfe
 * (`vBelag.y`) unter 0,3 Asphalt, bis 0,8 Schotter, darüber Erdpfad; Feldwege mit Spurrinnen (`vBelag.x` > 0,4)
 * tragen zwischen den Spuren den Graspfad. Projektion von oben in Weltmetern.
 */
function ladeWegScans() {
  if (typeof document === 'undefined') return null;
  const lade = (pfad: string) => {
    const t = new THREE.TextureLoader().load(pfad);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    return t;
  };
  return { farbe: lade('/material/weg-scans.webp'), normal: lade('/material/weg-scans-nor.webp') };
}
let wegScans = BELAG_ECHT || MILBINGERBELAG_AN ? ladeWegScans() : null;
const WEG_METER = new THREE.Vector4(...(WEG_SCANS as { rollen: { meter: number }[] }).rollen.map(r => r.meter) as [number, number, number, number]);
const WEG_SCAN_GLSL = /* glsl */ `
uniform sampler2D uWegFarbe;
uniform sampler2D uWegNormal;
uniform vec4 uWegMeter;
vec4 wegLiesAn(sampler2D t, float r, vec2 ort) {
  float m = r < 0.5 ? uWegMeter.x : r < 1.5 ? uWegMeter.y : r < 2.5 ? uWegMeter.z : uWegMeter.w;
  vec2 p = ort / m;
  vec2 off = vec2(mod(r, 2.0), 1.0 - floor(r / 2.0)) * 0.5;
  vec2 uv = off + (fract(p) * 0.996 + 0.002) * 0.5;
  return textureGrad(t, uv, dFdx(p) * 0.5, dFdy(p) * 0.5);
}
vec4 wegLies(sampler2D t, float r) {
  return wegLiesAn(t, r, vWeltPos.xz);
}
`;

const QUERSCHNITT_DETAIL_GLSL = /* glsl */ `
  // Schmale Betonstöße, mit Streuung pro Stein. Im Fernbild klingt die Fuge aus.
  float beton = (1.0 - asphalt) * (1.0 - zufahrt);
  float feldlaenge = mix(2.6, 1.0, bord);
  float stoss = station / feldlaenge + .06 * korn;
  float feld = floor(stoss + .5);
  float fugenversatz = (bandHash(vec2(feld, bord + step(0.5, quer))) - .5) * .16;
  float fugendistanz = abs(stoss - feld + fugenversatz) * feldlaenge;
  float fugenpixel = fwidth(station);
  float fuge = beton * (1.0 - smoothstep(.003 + korn * .008, .014 + fugenpixel, fugendistanz))
    * (1.0 - smoothstep(.028, .11, fugenpixel)) * mix(.26, .49, bord);
  float steinton = bandHash(vec2(floor(stoss + fugenversatz), bord + step(0.5, quer)));
  diffuseColor.rgb *= 1.0 - fuge * alter;
  diffuseColor.rgb *= mix(1.0, .91 + .15 * steinton, beton);

  // Sand und organisches Material sammeln sich am Rinnstein und stückweise in den Stößen.
  float saum = 1.0 - smoothstep(.025, .12 + .28 * fleck, rand);
  float ablagerung = smoothstep(.42, .76, fleck * .64 + korn * .36);
  float dunkel = (.53 * saum + .44 * fuge) * ablagerung * alter;
  vec3 sediment = mix(vec3(.106, .092, .065), vec3(.059, .075, .041),
    smoothstep(.43, .69, fleck * .46 + korn * .54));
  diffuseColor.rgb = mix(diffuseColor.rgb, sediment, dunkel);

  // Feiner heller Splitt tritt nur in den ausgewaschenen Rändern zu Tage.
  float klein = mix(.5, bandRauschen(scanOrt * 20.0), 1.0 - smoothstep(.23, .8, length(fwidth(scanOrt)) * 20.0));
  float abrieb = smoothstep(.58, .79, klein * .68 + .32 * korn);
  diffuseColor.rgb *= 1.0 + abrieb * alter * (.30 * zufahrt + .15 * saum + .23 * beton);
`;

const QUERSCHNITT_RANDVERFALL_GLSL = /* glsl */ `
  // Die Erde sitzt in abgesenkten Außenecken und breitet sich fleckenweise auf dem Beton aus.
  float randSchaden = vAbriebkante.y;
  float randBoden = bandRauschen(welt * 2.8 + vec2(14.6, 2.3));
  float randKorn = bandRauschen(welt * 13.1);
  randKorn = mix(randKorn, .5, smoothstep(.20,.62,length(fwidth(welt))*13.1));
  float erdFleck = smoothstep(.32,.71, randBoden*.73 + randKorn*.27);
  float randSaum = (1.0 - smoothstep(.025,.27 + .58*randBoden, vAbriebkante.x))
    * randSchaden * (1.0 - max(asphalt, max(zufahrt,bord)));
  float ausbruch = randSaum * smoothstep(.30,.66, randBoden*.65 + randKorn*.35);
  vec3 erdton = mix(vec3(.098,.081,.054), vec3(.057,.071,.033), erdFleck);
  diffuseColor.rgb = mix(diffuseColor.rgb, erdton * (.76 + .59*randKorn), min(.95, 1.52*ausbruch));

  // Geplatzter Betonzuschlag ist in trockeneren Taschen am Bruchrand heller als die feuchte Erde.
  float kies = randSaum * smoothstep(.58,.81, randKorn + .14*randBoden) * (1.0 - erdFleck);
  diffuseColor.rgb += kies * vec3(.071,.063,.050);
  float bordAusbruch = smoothstep(.43,.88,randSchaden) * bord;
  diffuseColor.rgb = mix(diffuseColor.rgb, erdton * 1.62, bordAusbruch * smoothstep(.29,.76,randBoden));

  // Wasser und Feinsediment sammeln sich am straßenseitigen Rinnstein. Verzweigungen
  // verlieren sich im Bereich der Reifen und an den Zufahrten.
  float rinntiefe = .09 + .29 * randBoden + .30 * fleck;
  float rinnenSchmutz = (1.0 - smoothstep(.035,rinntiefe,rand))
    * smoothstep(.28,.67, .58*fleck + .42*randBoden) * alter;
  float verzweigt = abs(fract((bruch - .28*rand + .24*randBoden) * .28 + .17) - .48) / .28;
  float nebenriss = (1.0 - smoothstep(.005,.013 + pixelbreite*.54,verzweigt))
    * (1.0 - smoothstep(.025,.13,pixelbreite)) * smoothstep(.10,.37,rand)
    * (1.0 - smoothstep(.53,1.08,rand)) * smoothstep(.39,.71,fleck);
  diffuseColor.rgb = mix(diffuseColor.rgb, erdton * .72, asphalt*rinnenSchmutz*.72);
  diffuseColor.rgb *= 1.0 - asphalt * (nebenriss*.51 + riss*rinnenSchmutz*.31);
  float nasseKante = max(asphalt*rinnenSchmutz, ausbruch * erdFleck);
`;

const querschnittSubstrat = (mitSchotterspuren: boolean) => /* glsl */ `
  float substratPixel = max(length(dFdx(welt)), length(dFdy(welt)));
  float einfahrtKies = ${mitSchotterspuren ? 'step(.001,vSchotterspur.z) * smoothstep(.01,.19,vSchotterspur.y)' : '0.0'};
  float schotter = min(1.0, einfahrtKies + randSaum*.69);
  float feinteil = asphalt * rinnenSchmutz * (1.0 - smoothstep(.45,.81,randBoden));
  float packung = 0.0;
  if (schotter > 0.0) {
    float grobkies = substratKiesel(welt,substratPixel,12.5);
    vec2 gedreht = mat2(.71,-.71,.71,.71)*welt;
    float feinkies = substratKiesel(gedreht + vec2(6.3,8.7),substratPixel,22.7);
    packung = .73*grobkies + .47*feinkies;
  }
  vec2 sand = feinteil > 0.0 ? substratSand(welt,substratPixel) : vec2(0.0);
  float verdichtet = mix(1.0,.63,spur*asphalt);
  float bindemittel = substratKorn(welt,substratPixel,mix(21.0,36.0,asphalt))-.5;
  float substratBeton = (1.0-asphalt)*(1.0-einfahrtKies);
  float substratHoehe = (.004*bindemittel - .009*riss - .011*nebenriss)*asphalt*verdichtet
    + .020*packung*schotter + sand.x*feinteil + .010*bindemittel*substratBeton;
  vec3 kiesbett = diffuseColor.rgb*(.75 + .40*packung);
  vec3 zuschlag = vec3(.251,.227,.191) * (.67 + .67*randBoden);
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(kiesbett,zuschlag,packung*.69),schotter);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.147,.119,.083)*sand.y,feinteil*.59);
  float erdansaum = asphalt*(1.0 - smoothstep(.012,.074 + .28*randBoden,rand))
    * smoothstep(.30,.75,.58*randBoden + .42*randKorn);
  diffuseColor.rgb = mix(diffuseColor.rgb,erdton*(.82 + .43*randKorn),erdansaum*.58);
  diffuseColor.rgb *= 1.0 + bindemittel*(asphalt*.26 + substratBeton*.42);
`;

/** Asphalt, Bord und Zufahrt liegen im selben Mesh und verwenden den vorhandenen Wegatlas. */
export function baueQuerschnittMaterial(
  mitSchotterspuren = false, mitStrassendetail = false, mitRandverfall = false,
  alterung?: Strassenalterung, mitHofzufahrt = false, mitWuchs = false,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
  const scans = BELAG_ECHT || MILBINGERBELAG_AN ? wegScans : null;
  const substrat = mitRandverfall && MILBINGERSUBSTANZ_AN;
  const endzustand = mitRandverfall ? alterung : undefined;
  // Das Saumband liegt wenige Millimeter über der bereits gezeichneten Wiese.
  // Die stetige Materialdeckung erhält im HDR-Ziel auch Zwischenwerte zwischen
  // den MSAA-Stufen. Bei voller Deckung liefert die Mischung exakt die Straßenfarbe.
  if (endzustand) {
    material.blending = THREE.CustomBlending;
    material.blendSrc = THREE.SrcAlphaFactor;
    material.blendDst = THREE.OneMinusSrcAlphaFactor;
    material.blendSrcAlpha = THREE.OneFactor;
    material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  }
  if (endzustand) material.defines = {
    ...material.defines,
    FARBRESTE: endzustand.farbreste.length,
    SCHLAGLOECHER: endzustand.ausbrueche.length,
    RINNENROSTE: endzustand.ablaeufe.length,
    ...(endzustand.schachtdeckel ? { SCHACHTDECKEL: 1 } : {}),
  };
  material.onBeforeCompile = shader => {
    if (RISSE_AN && KOLLAPS_AN) shader.uniforms.uStrassenrisse = { value: ladeStrassenrisse() };
    if (scans) {
      shader.uniforms.uWegFarbe = { value: scans.farbe };
      shader.uniforms.uWegNormal = { value: scans.normal };
      shader.uniforms.uWegMeter = { value: WEG_METER };
    }
    if (endzustand) {
      shader.uniforms.uFarbrest = { value: endzustand.farbreste.map(m => new THREE.Vector4(m.von,m.bis,m.quer,m.breite)) };
      shader.uniforms.uSchlagloch = { value: endzustand.ausbrueche.map(m => new THREE.Vector4(m.station,m.quer,m.laenge/2,m.breite/2)) };
      shader.uniforms.uRinnenrost = { value: endzustand.ablaeufe.map(a => new THREE.Vector2(a.station,a.seite)) };
      const deckel = endzustand.schachtdeckel;
      if (deckel) shader.uniforms.uSchachtdeckel = { value: new THREE.Vector3(deckel.station,deckel.quer,deckel.durchmesser/2) };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 querprofil;
attribute float rolle;
${mitWuchs ? 'attribute float aufgabe; varying float vAufgabe;' : ''}
varying vec4 vQuerprofil;
varying float vRolle;
varying vec3 vWeltPos;
${mitStrassendetail ? 'varying float vProfilNormalY;' : ''}
${endzustand ? 'attribute float auslauf; varying float vAuslauf;' : ''}
${mitRandverfall ? 'attribute vec2 abriebkante; varying vec2 vAbriebkante;' : ''}
${mitSchotterspuren ? 'attribute vec4 schotterspur; varying vec4 vSchotterspur;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vQuerprofil = querprofil;
${mitWuchs ? 'vAufgabe = aufgabe;' : ''}
vRolle = rolle;
vWeltPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
${mitStrassendetail ? 'vProfilNormalY = normal.y;' : ''}
${endzustand ? 'vAuslauf = auslauf;' : ''}
${mitRandverfall ? 'vAbriebkante = abriebkante;' : ''}
${mitSchotterspuren ? 'vSchotterspur = schotterspur;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${mitWuchs ? 'varying float vAufgabe;' : ''}
varying vec4 vQuerprofil;
varying float vRolle;
varying vec3 vWeltPos;
${mitStrassendetail ? 'varying float vProfilNormalY;' : ''}
${endzustand ? /* glsl */ `
varying float vAuslauf;
#if FARBRESTE > 0
uniform vec4 uFarbrest[FARBRESTE];
#endif
#if SCHLAGLOECHER > 0
uniform vec4 uSchlagloch[SCHLAGLOECHER];
#endif
#if RINNENROSTE > 0
uniform vec2 uRinnenrost[RINNENROSTE];
#endif
#ifdef SCHACHTDECKEL
uniform vec3 uSchachtdeckel;
#endif
` : ''}
${mitRandverfall ? 'varying vec2 vAbriebkante;' : ''}
${mitSchotterspuren ? 'varying vec4 vSchotterspur;' : ''}` + BAND_RAUSCHEN_GLSL + (scans ? WEG_SCAN_GLSL : '')
        + (substrat || endzustand || KOLLAPS_AN ? OBERFLAECHEN_GLSL : '') + (KOLLAPS_AN ? STRASSENBRACHE_GLSL : ''))
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  float asphalt = 1.0 - step(.5, vRolle);
  float bord = step(1.5, vRolle) * (1.0 - step(2.5, vRolle));
  float zufahrt = step(2.5, vRolle);
  float quer = vQuerprofil.y / (vQuerprofil.y - vQuerprofil.z);
  float rand = abs(min(vQuerprofil.y, -vQuerprofil.z));
  float alter = vQuerprofil.w;
  float station = vQuerprofil.x;
  vec2 welt = vWeltPos.xz;
  float fleck = bandRauschen(welt * .63);
  float korn = bandRauschen(welt * 4.6);
  float fugendreck = (1.0 - smoothstep(.03, .44 + fleck * .38, rand))
    * smoothstep(.19, .67, fleck * .51 + korn * .49);
  float belagTon = ${mitStrassendetail ? 'mix(.57 + zufahrt * .32 + bord * .05, 1.03, asphalt)' : 'mix(.74 + zufahrt * .18, 1.10, asphalt)'};
  diffuseColor.rgb *= belagTon * (.87 + .24 * fleck + .09 * korn);
  ${mitStrassendetail ? /* glsl */ `
  // Seitenfläche in Stationsmetern und Höhe abbilden, damit sie nicht auf einen Texelstreifen fällt.
  float stirn = 1.0 - step(.55, abs(vProfilNormalY));
  vec2 scanOrt = mix(welt, vec2(station, vWeltPos.y), stirn);
  scanOrt *= mix(1.65, 1.0, max(asphalt, zufahrt));` : ''}
  ${scans ? `float scanRolle = zufahrt;
  vec3 scanFarbe = ${mitStrassendetail ? 'wegLiesAn(uWegFarbe, scanRolle, scanOrt)' : 'wegLies(uWegFarbe, scanRolle)'}.rgb;
  diffuseColor.rgb *= mix(vec3(1.0), scanFarbe * 2.0, mix(${mitStrassendetail ? '.78 + bord * .05' : '.49 - bord * .17'}, .94, max(asphalt, zufahrt)));
  vec3 scanNormale = ${mitStrassendetail ? 'wegLiesAn(uWegNormal, scanRolle, scanOrt)' : 'wegLies(uWegNormal, scanRolle)'}.xyz * 2.0 - 1.0;` : ''}

  // Die Risse starten an der Kante und verlieren sich vor der befahrenen Mitte.
  float querMeter = (vQuerprofil.y + vQuerprofil.z) * .5;
  float periode = floor(station * .28);
  float bruch = station + .49 * querMeter
    ${mitStrassendetail ? '+ (bandHash(vec2(periode, step(0.5, quer))) - .5) * 1.4' : ''}
    + .46 * bandRauschen(vec2(querMeter * 3.0, periode));
  float linie = abs(fract(bruch * .28 + .17) - .48) / .28;
  float pixelbreite = fwidth(bruch);
  float riss = (1.0 - smoothstep(.009, .017 + pixelbreite * .65, linie))
    * (1.0 - smoothstep(.045, .15, pixelbreite)) * (1.0 - smoothstep(.38, 1.38 + .55 * fleck, rand));
  ${mitStrassendetail ? 'riss *= smoothstep(.24, .66, fleck * .59 + korn * .41);' : ''}
  float spurabstand = min(abs(quer - .29), abs(quer - .71));
  float spur = 1.0 - smoothstep(.05, .16, spurabstand);
  float reparatur = smoothstep(.64, .78, bandRauschen(welt * .27) + korn * .11);
  diffuseColor.rgb *= 1.0 - alter * asphalt * (.17 * spur + .22 * reparatur + .62 * riss);
  vec3 feuchte = mix(vec3(.097, .074, .045), vec3(.047, .065, .026), smoothstep(.42, .67, korn * .58 + fleck * .42));
  diffuseColor.rgb = mix(diffuseColor.rgb, feuchte, fugendreck * alter * mix(.87, .64, asphalt));
${mitSchotterspuren ? /* glsl */ `
  if (vSchotterspur.z > 0.0) {
    float tiefe = vSchotterspur.y;
    float seite = vSchotterspur.x + (fleck - .5) * .20 + (korn - .5) * .13;
    float spurDistanz = abs(abs(seite) - vSchotterspur.z);
    float verdichtet = (1.0 - smoothstep(.13, .37, spurDistanz))
      * smoothstep(.015, .23, tiefe) * (1.0 - .42 * smoothstep(.84, 1.0, tiefe));
    float randabstand = min(vSchotterspur.w - abs(seite), (1.0 - tiefe) * 4.0);
    float abtrag = (1.0 - smoothstep(.035, .66, randabstand))
      * smoothstep(.25, .81, fleck * .61 + korn * .39);
    vec3 schotter = diffuseColor.rgb * vec3(1.40, 1.31, 1.12);
    schotter *= mix(1.0, .55 + .12 * fleck, verdichtet);
    schotter = mix(schotter, feuchte * 1.58, abtrag * .76);
    diffuseColor.rgb = mix(diffuseColor.rgb, schotter, smoothstep(0.0, .18, tiefe));
  }
` : ''}
${mitStrassendetail ? QUERSCHNITT_DETAIL_GLSL : ''}
${mitRandverfall ? QUERSCHNITT_RANDVERFALL_GLSL : ''}
${substrat ? querschnittSubstrat(mitSchotterspuren) : ''}
${endzustand && mitHofzufahrt && mitSchotterspuren ? /* glsl */ `
  if (vSchotterspur.w > 0.0) {
    // Humus sammelt sich seitlich und zwischen den verdichteten Radspuren.
    // Der hintere Rand verliert die Deckung, bis das örtliche Gelände durchkommt.
    float x = vSchotterspur.x, t = vSchotterspur.y;
    float phase = (station - x) * .27;
    float tasche = smoothstep(.25,.76,.72 * fleck + .28 * korn);
    float spurmitte = vSchotterspur.z > 0.0 ? vSchotterspur.z : .77;
    float radabstand = abs(abs(x - .09*sin(t*4.3+phase)) - spurmitte);
    float rad = (1.0 - smoothstep(.11,.32,radabstand + .07*(korn-.5))) * smoothstep(.015,.19,t);
    float seitensaum = 1.0-smoothstep(.07,.49+.53*tasche, vSchotterspur.w-abs(x));
    float zunge = (1.0-smoothstep(.06,.31+.16*tasche,abs(x-.10*sin(t*5.2+phase))))
      * smoothstep(.26+.16*sin(phase),.74,t);
    float hinterrand = smoothstep(.66+.11*sin(2.1*x+phase)+.09*rad,.98,
      t+.13*(fleck-.5)+.052*(korn-.5));
    float substratAnteil = max(max(seitensaum*smoothstep(.02,.22,t),zunge),hinterrand);
    float bruchOrt = x*.73 + t*2.21 + .55*fleck + .15*korn + phase;
    float spalt = abs(fract(bruchOrt)-.5);
    float bruch = (1.0-smoothstep(.006,.023+min(.035,fwidth(bruchOrt)),spalt))
      * smoothstep(.22,.65,fleck)*smoothstep(.17,.48,t)*(1.0-rad*.86);
    vec3 humus = mix(vec3(.064,.041,.022),vec3(.083,.10,.032),tasche);
    diffuseColor.rgb *= (vec3(.85,.77,.63)+.19*fleck) * (1.0-rad*(.22+.21*tasche));
    diffuseColor.rgb = mix(diffuseColor.rgb,humus*(.62+.69*korn),
      clamp(.12*tasche + .85*substratAnteil*(1.0-rad*.55)+.68*bruch,0.0,.96));
    float aufsiedlung = smoothstep(.69,.96,t+.16*(fleck-.5)+.085*sin(x*2.31+phase)
      +.06*(korn-.5)-.14*rad);
    // Die bereits gezeichnete Wiese bleibt unter der dünnen Streu sichtbar.
    diffuseColor.a *= 1.0 - max(aufsiedlung, .50*seitensaum*tasche*smoothstep(.24,.7,t));
    if (diffuseColor.a < .025) discard;
  }
` : ''}
${endzustand ? STRASSENALTERUNG_GLSL + /* glsl */ `
  // Im Raster folgt dieselbe auslaufende Schicht der Geländeoberfläche.
  float auslaufOrt = vAuslauf + (randKorn-.5)*.31 + (randBoden-.5)*.38;
  float auslaufSchmutz = smoothstep(.10,.78,auslaufOrt)*smoothstep(0.0,.30,vAuslauf);
  vec3 auslaufBoden = mix(vec3(.071,.055,.037),vec3(.048,.063,.031),
    smoothstep(.33,.78,randBoden*.66 + randKorn*.34));
  diffuseColor.rgb = mix(diffuseColor.rgb,auslaufBoden*(.82+.33*randKorn),auslaufSchmutz*.57);
  float auslaufDeckung = 1.0 - smoothstep(.21,.88,auslaufOrt)*smoothstep(0.0,.34,vAuslauf);
  diffuseColor.a *= auslaufDeckung;
  if (auslaufDeckung < .025) discard;
` : ''}
${KOLLAPS_AN ? `float aufgegebeneDecke = asphalt * ${mitWuchs ? 'vAufgabe' : 'clamp(alter, 0.0, 1.0)'};
  vec3 schotterScan = vec3(.5);
  ${scans ? (RISSE_AN ? 'schotterScan = scanFarbe;' : 'if (aufgegebeneDecke > .005) schotterScan = wegLiesAn(uWegFarbe, 1., welt).rgb;') : ''}
  vec3 strassenbruch = altereStrassenbelag(diffuseColor, vWeltPos, abs(2.0 * quer - 1.0), aufgegebeneDecke, .25, schotterScan, false${DORFHEUTE_AN ? ', asphalt > .5, 0.' : ''}${RISSE_AN ? ', vec2(station, 2.0 * quer - 1.0)' : ''});` : ''}
`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
${mitStrassendetail ? 'roughnessFactor = clamp(mix(.98, .78, dunkel * 1.6 + spur * asphalt * .35) + .04 * (korn - .5), .76, .99);' : ''}
${mitRandverfall ? 'roughnessFactor = mix(roughnessFactor, .71, nasseKante * .65);' : ''}
${substrat ? 'roughnessFactor = mix(mix(roughnessFactor,.94,schotter*.77),.86,feinteil);' : ''}
${KOLLAPS_AN ? 'roughnessFactor = mix(roughnessFactor, .71, strassenbruch.z);' : ''}
${endzustand ? 'roughnessFactor = mix(mix(roughnessFactor,.88,farbRest),.42,stehendesWasser*.72);' : ''}`)
      .replace('#include <normal_fragment_maps>', scans ? /* glsl */ `#include <normal_fragment_maps>
  vec3 belagNormal = inverseTransformDirection(normal, viewMatrix);
${mitStrassendetail ? /* glsl */ `
  vec3 seitentangente = normalize(vec3(belagNormal.z, 0.0, -belagNormal.x) + vec3(.0001, 0.0, 0.0));
  vec3 scanRelief = mix(vec3(scanNormale.x, 0.0, scanNormale.y),
    seitentangente * scanNormale.x + vec3(0.0, scanNormale.y, 0.0), stirn);
  belagNormal = normalize(belagNormal + scanRelief * mix(.41, .50, max(asphalt, zufahrt)));
` : /* glsl */ `
  float relief = smoothstep(.55, .93, belagNormal.y) * mix(.26, .48, max(asphalt, zufahrt));
  belagNormal = normalize(belagNormal + vec3(scanNormale.x, 0.0, scanNormale.y) * relief);
`}
  normal = normalize((viewMatrix * vec4(belagNormal, 0.0)).xyz);
` : '#include <normal_fragment_maps>');
    if (substrat) shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', /* glsl */ `#include <normal_fragment_begin>
        normal = substratNormale(normal, vViewPosition,
          substratHoehe * (1.0 - smoothstep(9.0,32.0,length(vViewPosition))), faceDirection);`);
    if (endzustand) shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor,ablaufMetall);')
      .replace('#include <normal_fragment_begin>', /* glsl */ `#include <normal_fragment_begin>
        normal = substratNormale(normal, vViewPosition,
          fahrbahnRelief * (1.0 - smoothstep(13.0,38.0,length(vViewPosition))), faceDirection);`);
    if (KOLLAPS_AN) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal = substratNormale(normal, vViewPosition, strassenbruch.y, faceDirection);');
  };
  material.customProgramCacheKey = () => 'brachland-querschnitt' + (DORFHEUTE_AN ? '-dorf' : '') + (RISSE_AN ? '-risse' : '') + (mitWuchs ? '-wuchs' : '') + (scans ? '-scans' : '')
    + (mitSchotterspuren ? '-schotterspuren' : '') + (mitStrassendetail ? '-strassendetail' : '')
    + (mitRandverfall ? '-randverfall' : '') + (substrat ? '-substrat' : '')
    + (endzustand ? '-strassenalterung' : '') + (mitHofzufahrt ? '-einfahrtsaum' : '') + (KOLLAPS_AN ? '-kollaps' : '');
  return material;
}

/**
 * D1086: Eine befestigte Decke läuft nicht aus, sie bricht. Außen liegt eine Handbreit bis eine Elle Splitt und Erde, darin
 * einzelne Körner bis in die Narbe. Maße in Metern aus den Bildableitungen; in der Ferne mittelt die Filterbreite.
 */
const wegsaumGlsl = (mitScan: boolean) => /* glsl */ `
  {
    vec2 sOrt = vWeltPos.xz, sDx = dFdx(sOrt), sDy = dFdy(sOrt);
    float sQx = dFdx(quer), sQy = dFdy(quer);
    float sHalb = clamp(abs(sDx.x * sDy.y - sDx.y * sDy.x) / max(length(sQx * sDy - sQy * sDx), 1e-8), .5, 5.0);
    float sPixel = max(length(sDx), length(sDy)), sRand = rand * sHalb;
    if (vBelag.y <= .62 ${WEGBRACHE_AN ? '&& vBruchschicht < .5' : ''} && sRand < 1.1) {
      float sBucht = bandRauschen(sOrt * 1.3 + 7.1), sEcke = bandRauschen(sOrt * 6.1), sKorn = bandRauschen(sOrt * 27.0);
      float sKante = max(.09, .15 + .36 * smoothstep(.22, .80, sBucht) + .24 * (sEcke - .5) + .07 * (sKorn - .5));
      float sDecke = smoothstep(-.010 - .6 * sPixel, .010 + .6 * sPixel, sRand - sKante);
      vec3 sScan = ${mitScan ? 'nebenFarbe' : 'vec3(.5)'};
      float sHell = clamp((dot(sScan, vec3(.299, .587, .114)) - .5) * 8.0, -.50, .62);
      vec3 sErde = mix(vec3(.118, .092, .060), vec3(.074, .062, .040), sEcke);
      vec3 sBett = mix(sErde, vec3(.176, .168, .150), clamp(.38 + .9 * sHell + .5 * (sKorn - .5), 0.0, 1.0)) * (1.0 + .45 * sHell);
      // Unter der Bruchlippe liegt ein schmaler Schatten, auf der Decke angespülter Boden.
      sBett *= 1.0 - .38 * (1.0 - smoothstep(0.0, .030, sKante - sRand)) * (1.0 - smoothstep(.012, .05, sPixel));
      float sSpuelung = (1.0 - smoothstep(0.0, .16 + .55 * sBucht, sRand - sKante)) * smoothstep(.30, .72, .6 * sEcke + .4 * sKorn);
      float sLage = smoothstep(-.12 - 3.0 * sPixel, .12 + 3.0 * sPixel, sRand / sKante - .46 + 1.0 * (sKorn - .5) + .7 * (sEcke - .5));
      // Am Netzrand liegt nichts mehr, sonst zeichnet das Polygon eine gerade Kante.
      sLage *= smoothstep(.005, .06 + sPixel, sRand);
      diffuseColor.rgb = mix(sBett, mix(diffuseColor.rgb, sErde, .55 * sSpuelung), sDecke);
      diffuseColor.a = mix(sLage, diffuseColor.a, sDecke);
      ${mitScan ? 'wegNt = mix(mix(wegNt, nebenNt, .45), wegNt, sDecke);' : ''}
    }
  }
`;

let strassenrisse: THREE.DataTexture | undefined;
/** D1852: Risskarte aus der Saat, dieselben Werte wie bei den Graswurzeln. */
function ladeStrassenrisse() {
  if (strassenrisse) return strassenrisse;
  const { daten, breite, hoehe } = rissKarte(), karte = new THREE.DataTexture(daten, breite, hoehe);
  karte.wrapS = THREE.RepeatWrapping; karte.magFilter = THREE.LinearFilter; karte.minFilter = THREE.LinearMipmapLinearFilter;
  karte.generateMipmaps = true; karte.anisotropy = 8; karte.needsUpdate = true;
  return strassenrisse = karte;
}
let asphaltKorn: THREE.Texture | undefined;
function ladeAsphaltKorn() {
  if (asphaltKorn) return asphaltKorn;
  const karte = new THREE.TextureLoader().load('/material/asphalt-korn.webp');
  karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
  karte.anisotropy = 8;
  asphaltKorn = karte;
  return karte;
}

export function baueWegMaterial(moor = false, talwege = false, feldweghub = false, werkstatthof = false): THREE.MeshStandardMaterial {
  // `vertexColors` statt einer festen Farbe: In den Weltdaten stehen neun
  // OSM-Klassen über 170,5 km, von 8 m Asphalt bis 1,6 m Trampelpfad. Sie
  // unterschieden sich bis jetzt nur in der Breite. Farbe, Spurrinne und
  // Randschärfe kommen jetzt je Vertex aus `WEGBELAG` — ein Material, ein
  // Draw Call, neun Beläge.
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', vertexColors: true, roughness: 1, metalness: 0, transparent: true,
  });
  const pfadsaum = moor || talwege;
  const feldwegwuchs = talwege || feldweghub;
  const belagTyp = STRASSENVERFALL_AN ? 'vec3' : 'vec2';
  const scans = BELAG_ECHT || pfadsaum ? (wegScans ??= ladeWegScans()) : null;
  const kornkarte = scans && WEGBRACHE_AN ? ladeAsphaltKorn() : null;
  const erdsaum = pfadsaum || WELTLOOK_AN;
  const hof = DORFHEUTE_AN && werkstatthof && WEGBRACHE_AN;

  material.onBeforeCompile = (shader) => {
    if (RISSE_AN && WEGBRACHE_AN) shader.uniforms.uStrassenrisse = { value: ladeStrassenrisse() };
    if (kornkarte) shader.uniforms.uAsphaltKorn = { value: kornkarte };
    if (scans) {
      shader.uniforms.uWegFarbe = { value: scans.farbe };
      shader.uniforms.uWegNormal = { value: scans.normal };
      shader.uniforms.uWegMeter = { value: WEG_METER };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',
        `#include <common>\nattribute ${belagTyp} belag;\nvarying vec2 vBand;\nvarying ${belagTyp} vBelag;\nvarying vec3 vWeltPos;`
        + (hof ? '\nattribute float hofweg; varying float vHofweg;' : '')
        + (pfadsaum ? '\nattribute vec3 pfadprofil; varying vec3 vPfadprofil;' : '')
        + (WEGBRACHE_AN ? '\nattribute float aufgabe; attribute float bruchschicht; varying float vAufgabe; varying float vBruchschicht;' : ''))
      .replace('#include <begin_vertex>',
        '#include <begin_vertex>\n  vBand = uv;\n  vBelag = belag;\n  vWeltPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        + (hof ? '\nvHofweg = hofweg;' : '')
        + (pfadsaum ? '\nvPfadprofil = pfadprofil;' : '')
        + (WEGBRACHE_AN ? '\nvAufgabe = aufgabe; vBruchschicht = bruchschicht;' : ''));

    if (feldweghub) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFeldwegHub;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+FELDWEG_FERNE_GLSL);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vBand;\nvarying ${belagTyp} vBelag;\nvarying vec3 vWeltPos;\n`
        + (hof ? 'varying float vHofweg;\n' : '')
        + (pfadsaum ? 'varying vec3 vPfadprofil;\n' : '')
        + BAND_RAUSCHEN_GLSL + (WEGBRACHE_AN ? 'varying float vAufgabe; varying float vBruchschicht;\n' + OBERFLAECHEN_GLSL + STRASSENBRACHE_GLSL : '')
        + (kornkarte ? 'uniform sampler2D uAsphaltKorn;\n' : '')
        + (STRASSENPROFIL_AN ? ASPHALTRAND_GLSL : '') + (scans ? WEG_SCAN_GLSL : ''))
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  float quer = abs(vBand.x);
  float rand = 1.0 - quer;

  /* Spurrinnen nur dort, wo Raeder auf losem Grund fahren.
   *
   * vBelag.x ist die Staerke aus WEGBELAG: Asphalt 0, Feldweg 0,55. Vorher
   * bekam jeder Weg dieselben zwei Rinnen — auch die Staatsstrasse. */
  float rinne = exp(-pow((quer - 0.55) * 5.5, 2.0)) * vBelag.x;
  diffuseColor.rgb *= 1.0 + rinne * 0.40;

  // Flecken aus der Weltposition, damit benachbarte Segmente zusammenpassen.
  // Gebundene Decke fleckt weniger als Schotter.
  float fleck = bandRauschen(vWeltPos.xz * 0.85);
  float unruhe = 0.10 + 0.26 * clamp(vBelag.y, 0.0, 1.2);
  diffuseColor.rgb *= (1.0 - unruhe * 0.5) + fleck * unruhe;

  /* Ausgefranster Rand. vBelag.y entscheidet, wie weich die Kante ist:
   * Asphalt hat eine gebaute Kante (0,15), ein Trampelpfad gar keine (1,2). */
  float franse = bandRauschen(vec2(vBand.y * 1.4, vBand.x * 2.0)) * 0.22 * vBelag.y;
  float randbreite = 0.12 + 0.28 * vBelag.y + franse;
${STRASSENPROFIL_AN ? `
  if (vBelag.z > 0.0 && vBelag.y < .30) randbreite = asphaltRandbreite(fleck);
` : ''}
  ${WEGSAUM_AN ? 'if (vBelag.y > .62) ' : ''}diffuseColor.a *= smoothstep(0.0, randbreite, rand);
${erdsaum ? `
  // Feuchte Mulden und nach innen verzahnte Erdkrümel am nicht befestigten Rand.
  float schlick = smoothstep(.33, .77, fleck * .62 + bandRauschen(vWeltPos.xz * 3.2) * .38);
  float unbefestigt = smoothstep(.70, .98, vBelag.y);
  float einwuchs = unbefestigt * smoothstep(.43, .95, quer + .16 * (fleck - .5));
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.83,.78,.64), vec3(.54,.51,.43), schlick), unbefestigt);
  diffuseColor.a *= 1.0 - einwuchs * (.14 + .42 * schlick);
  ${WELTLOOK_AN ? `
  // Abtrag auf gebundener Decke sammelt sich am Rand und in breiten Rissen.
  float deckeAlt = 1.0 - smoothstep(.22,.45,vBelag.y);
  float randboden = deckeAlt * smoothstep(.57,.98,quer + .21*(fleck-.5)) * (.19 + .52*schlick);
  vec3 ablagerung = mix(vec3(.095,.076,.054),vec3(.075,.087,.051),schlick);
  diffuseColor.rgb = mix(diffuseColor.rgb,ablagerung,randboden);
  ${WEGSAUM_AN ? '' : 'diffuseColor.a *= 1.0 - randboden*.40;'}
  ` : ''}
` : ''}
${scans ? `
  // D285: Scan nach Belag; Feldweg zwischen den Spuren Graspfad.
  float wegR = vBelag.y < 0.3 ? 0.0 : vBelag.y < 0.8 ? 1.0 : 2.0;
  float wegGras = step(0.4, vBelag.x) * (1.0 - smoothstep(0.22, 0.38, quer));
  ${pfadsaum ? `float pfadSpurtiefe = 0.0;
  if (vPfadprofil.x > 0.0) {
    // Abgetragene Radläufe oder eine einzelne Fußspur zwischen Streu und Altgras.
    // In der Mitte und am Saum wird der echte, ortsfeste Untergrund sichtbar.
    vec2 ort = vWeltPos.xz;
    float lage = bandRauschen(ort * .32);
    float pixel = length(fwidth(ort));
    float kleinteil = (fleck - .5) * (1.0 - smoothstep(.16, .55, pixel));
    float versatz = .22 * (lage - .5) + .09 * kleinteil;
    ${feldwegwuchs ? `if (vBelag.x > .53) versatz = ${FELDWEG_SPURVERSATZ_GLSL};` : ''}
    float seite = vBand.x * vPfadprofil.x;
    float radabstand = min(.73, .52 * vPfadprofil.x);
    float rad = abs(abs(seite + versatz) - radabstand);
    float brei = .13 + .15 * lage + .065 * schlick;
    float radlauf = 1.0 - smoothstep(brei, brei + .17 + min(.24, pixel), rad);
    float fuss = 1.0 - smoothstep(.15, max(.35,.91*vPfadprofil.x), abs(seite + versatz));
    float spur = vBelag.x >= .4 ? radlauf : fuss;
    float torf = smoothstep(.19,.76,.62*lage + .38*schlick);
    float offen = mix(.055 * torf, .73 + .24*torf, spur);
    ${talwege ? `
    // Tragfähiger Kies bleibt auch zwischen benutzten Radläufen liegen.
    // Auf Erde und aufgegebenen Wegen kommt die örtliche Bodenauflage weiter hinein.
    float kies = 1.0 - smoothstep(.72, .82, vBelag.y);
    float nutzung = ${WEGBRACHE_AN ? '1.0 - vAufgabe' : '.5'};
    float zwischen = mix(.06 + .14 * nutzung, .38 + .47 * nutzung, kies);
    offen = mix(zwischen * (.84 + .16 * lage), .80 + .16 * nutzung, spur);
    ` : ''}
    ${feldwegwuchs ? `
    if (vBelag.x > .53) {
      // Zum selben ortsfesten Grasnest wie in feldwegNarbe gehören der
      // durchwurzelte Mittelrücken und die abschnittsweise zugewachsene Radspur.
      float narbe = smoothstep(.29, .71, .72 * bandRauschen(ort * .11) + .28 * lage);
      float insel = smoothstep(.17, .71, narbe);
      float einwuchs = ${WEGBRACHE_AN ? 'vAufgabe' : '1.0'} * mix(.71, 1.0, smoothstep(.72, .82, vBelag.y));
      offen *= 1.0 - .88 * insel * einwuchs;
      spur *= 1.0 - insel * einwuchs;
    }
    ` : ''}
    float auslauf = .86 + .78*lage + .35*quer;
    if (vPfadprofil.y >= 0.0) offen *= smoothstep(0.0, auslauf, vBand.y);
    if (vPfadprofil.z >= 0.0) offen *= smoothstep(0.0, auslauf, vPfadprofil.z - vBand.y);
    diffuseColor.a *= offen;
    ${talwege ? `
    diffuseColor.rgb *= mix(vec3(.89,.82,.72), vec3(.71,.64,.54), spur*schlick*(1.0-kies));
    ${BERGWIESE_AN ? `// D1461: Festgetretener Lehm mit Humus ist graubraun; das Rot kam aus Grundton mal Scan.
    diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.35, .5, .15)) * vec3(1.42, 1.08, .74), .72 * (1.0 - kies));` : ''}
    pfadSpurtiefe = -mix(.022,.007,kies) * spur * (.52 + .48*schlick);
    ` : `
    diffuseColor.rgb *= mix(vec3(.79,.71,.64), vec3(.55,.46,.39), spur*torf);
    pfadSpurtiefe = -.024 * spur * (.45 + .55*torf);
    `}
    // Unter der transparenten Spur liefert das Terrain den lokalen Wald- oder
    // Wiesenboden. Ein gesonderter Graspfadscan würde beide wieder grün tönen.
    wegGras = 0.0;
  }` : ''}
  // Auf Asphalt dient der zweite bestehende Atlaszugriff der freigelegten Tragschicht.
  float nebenRolle = ${WEGBRACHE_AN ? 'wegR < .5 ? 1.0 : 3.0' : '3.0'};
  vec3 nebenFarbe = wegLies(uWegFarbe, nebenRolle).rgb;
  vec2 scanOrt = vWeltPos.xz;
  ${kornkarte ? `float kornRauheit = 1.0;
  float asphaltAnteil = step(-.5, vBruchschicht) * (1.0 - step(.5, vBruchschicht));
  vec4 kornPbr = vec4(.5, .65, .88, .32);
  if (asphaltAnteil > .5) {
    // Farbe, Porenschatten, Rauheit und Höhe stammen aus derselben 2-m-Aufnahme.
    // In der Nähe verschiebt sich der Blick in die Poren beim Vorbeigehen.
    vec2 kornUv = scanOrt / uWegMeter.x;
    vec2 kornDx = dFdx(kornUv), kornDy = dFdy(kornUv);
    kornPbr = textureGrad(uAsphaltKorn, kornUv, kornDx, kornDy);
    vec3 oben = normalize(cross(dFdx(vWeltPos), dFdy(vWeltPos)));
    float nah = 1.0 - smoothstep(.015, .07, max(length(kornDx), length(kornDy)) * uWegMeter.x);
    // Bei gleichem Abtastort enthält die erste Probe bereits alle vier Kanäle.
    if (nah > 0.0) {
      vec3 sicht = normalize(cameraPosition - vWeltPos);
      oben *= sign(oben.y);
      float winkel = dot(oben, sicht);
      vec2 entlang = (sicht - winkel * oben).xz / max(.24, winkel);
      scanOrt += entlang * ((kornPbr.a - .32) * .028 * nah);
      kornPbr = textureGrad(uAsphaltKorn, scanOrt / uWegMeter.x, kornDx, kornDy);
    }
    kornRauheit = kornPbr.b;
  }` : ''}
${RISSE_AN && kornkarte ? `  // Das Korn liefert die Farbe des Asphalts schon; die hier gesparte Probe liest die Risskarte.
  vec3 wegFarbprobe = vec3(.5);
  if (asphaltAnteil < .5 || wegR > .5) wegFarbprobe = wegLiesAn(uWegFarbe, wegR, scanOrt).rgb;
  vec3 wegScan = mix(wegFarbprobe, nebenFarbe, wegGras) * 2.0;` : `  vec3 wegScan = mix(wegLiesAn(uWegFarbe, wegR, scanOrt).rgb, nebenFarbe, wegGras) * 2.0;`}
  ${kornkarte ? `if (asphaltAnteil > .5) {
    // Offene Poren schlucken Licht, die hellen Splittkanten ragen aus dem Bindemittel.
    float splitt = clamp(1.0 + 2.9 * (kornPbr.r - .50), .45, 2.15);
    wegScan = vec3(splitt * (.57 + .62 * kornPbr.g)) * mix(vec3(1.), wegScan, .17);
  }` : ''}
  // Alter Asphalt ist grau, nicht schwarz: die Palette bleibt der Ton, der Belag hellt um 30 % auf.
  diffuseColor.rgb *= wegScan * (wegR < 0.5 ? 1.3 : 1.0);
  vec3 nebenNt = wegLies(uWegNormal, nebenRolle).xyz * 2.0 - 1.0;
  vec3 wegNt = mix(wegLiesAn(uWegNormal, wegR, scanOrt).xyz * 2.0 - 1.0, nebenNt, wegGras);` : ''}
${STRASSENVERFALL_AN ? /* glsl */ `
  if (vBelag.z > 0.0) {
    // Meterfeste, versetzte Frostaufbrüche am Rand. Hohe Verfallswerte lassen
    // Boden durchscheinen. Die Laufspur in der Mitte bleibt durchgängig.
    float bucht = bandRauschen(vWeltPos.xz * .29);
    float kante = bandRauschen(vWeltPos.xz * 2.1);
    float spur = smoothstep(.32, .53, quer);
    float aufbruch = spur * vBelag.z *
      smoothstep(.37, .69, quer * .65 + bucht * .43 + kante * .17);
${STRASSENPROFIL_AN ? /* glsl */ `
    if (vBelag.y < .30) {
      // Ausgebleichte Deckschicht und freigefahrener, dichterer Asphalt.
      aufbruch = asphaltAufbruch(quer, bucht, kante, vBelag.z);
      float helligkeit = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      vec3 decke = vec3(.96, 1.015, 1.065) * helligkeit;
      float spurabstand = (quer - .44) * 5.4;
      float poliert = exp(-spurabstand * spurabstand);
      float reparatur = smoothstep(.57, .80, bucht * .77 + kante * .23);
      diffuseColor.rgb = mix(diffuseColor.rgb, decke, .95)
        * (1.08 + .18 * kante - .26 * poliert - .32 * reparatur);
    }
  ` : ''}
    vec3 erde = vec3(.14, .103, .049) * (.78 + .54 * kante);
    diffuseColor.rgb = mix(diffuseColor.rgb, erde, aufbruch * .88);
    diffuseColor.a *= 1.0 - aufbruch * .92;
  }
` : ''}
${WEGBRACHE_AN ? /* glsl */ `
  // Nach Jahrzehnten stehen Deckenreste zwischen freigelegtem Untergrund.
  // Ein schmaler durchgehender Kern bleibt als begehbare Spur erkennbar.
  float aufgabe = vAufgabe * (1.0 - smoothstep(.49, .85, vBelag.y));
  ${hof ? `float hofweg = vHofweg*(1.-smoothstep(.72, .87, distance(vWeltPos.xz, vec2(${dorf.muster.wrack})) / ${dorf.muster.strassenRadiusM.toFixed(3)}));` : ''}
  vec3 strassenbruch = altereStrassenbelag(diffuseColor, vWeltPos, quer, aufgabe, .96, ${scans ? 'nebenFarbe' : 'vec3(.5)'}, true${DORFHEUTE_AN ? ', abs(vBruchschicht) < .5, ' + (hof ? 'hofweg' : '0.') : ''}${RISSE_AN ? ', vec2(vBand.y, vBand.x)' : ''});
  // Heller gebrochener Splitt steckt auch in der Flanke. Der lockere Grund
  // enthält kantige Körner mit Feinmaterial in den Zwischenräumen.
  if (vBruchschicht > .5) {
    vec2 kiesOrt = vWeltPos.xz;
    float kiesPixel = max(length(dFdx(kiesOrt)), length(dFdy(kiesOrt)));
    float brocken = substratKiesel(kiesOrt, kiesPixel, 12.5);
    ${scans ? `float kiesTon = dot(nebenFarbe, vec3(.299, .587, .114));
    float scanKorn = clamp((kiesTon - .5) * 8.0, -.54, .74);` : 'float scanKorn = 0.0;'}
    vec3 feinboden = mix(vec3(.109, .098, .081), vec3(.064, .059, .050), strassenbruch.z);
    vec3 mineral = vec3(.169, .171, .163);
    vec3 bett = mix(feinboden, mineral, clamp(.30 + scanKorn * .5 + .95 * brocken, 0.0, 1.0));
    vec3 flanke = mix(vec3(.085, .083, .077), mineral, smoothstep(-.3, .46, scanKorn));
    diffuseColor.rgb = (vBruchschicht < 1.5 ? flanke : bett) * (1.0 + .62 * scanKorn);
    diffuseColor.a = 1.0;
    strassenbruch = vec3(1.0, .009 * brocken, strassenbruch.z);
  }
  ${scans ? 'if (wegR < .5) wegNt = mix(wegNt, nebenNt, strassenbruch.x);' : ''}
` : ''}
${WEGSAUM_AN ? wegsaumGlsl(!!scans) : ''}
${hof ? `  float hoffilm = 0.;
  // Nur auf den beiden Asphaltbändern am Lager. Auslaufende Erde und
  // Kraut zwischen den Schollen brechen den geraden Rand zur Grasnarbe.
  vec3 ebene = cross(dFdx(vWeltPos),dFdy(vWeltPos));
  if (hofweg > 0. && abs(vBruchschicht) < .5) {
    float saum = smoothstep(.57, .97, quer + .24*(fleck-.5)) * hofweg;
    diffuseColor.a *= 1. - .67*saum;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07,.063,.029), .42*saum);
    // Ausgefahrener Topf, optisch 57 mm tief, auf einer einzelnen
    // Straßenfacette. Wasserstand 30 mm unter der ursprünglichen Mitte.
    // Die Projektion auf die Tangentialebene berücksichtigt das Gefälle.
    vec2 delta = vWeltPos.xz - vec2(${dorf.muster.pfuetze});
    if (dot(delta,delta)<1. && abs(ebene.y)>1.e-8) {
      vec2 uvMulde = vec2(dot(delta,vec2(.8,.6))/.82,dot(delta,vec2(-.6,.8))/.36);
      float tiefe = .057 * max(0.,1. - dot(uvMulde,uvMulde) + .36*(bandRauschen(delta*7.)-.5));
      float pegel = tiefe - .030 + dot(ebene.xz/ebene.y,delta);
      hoffilm = smoothstep(.002,.012,tiefe) * smoothstep(-.004,.004,pegel);
      strassenbruch.y = mix(strassenbruch.y-tiefe,0.,hoffilm);
      diffuseColor.rgb *= 1.-.49*smoothstep(.001,.02,tiefe);
    }
  }` : ''}
`)
      .replace('#include <normal_fragment_maps>', scans ? `#include <normal_fragment_maps>
  {
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    wn = normalize(wn + vec3(wegNt.x, 0.0, wegNt.y) * 0.8);
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  }` : '#include <normal_fragment_maps>');
    if (WEGBRACHE_AN) shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(' + (kornkarte ? 'mix(roughnessFactor, kornRauheit, asphaltAnteil * (1.0 - strassenbruch.x))' : 'roughnessFactor') + ', .71, strassenbruch.z);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = substratNormale(normal, vViewPosition, strassenbruch.y' + (pfadsaum ? ' + pfadSpurtiefe' : '') + ', faceDirection);');
    if (hof) shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,.16,hoffilm);')
      .replace('#include <lights_physical_fragment>', `
        normal = normalize(mix(normal, viewMatrix[1].xyz, hoffilm));
        #include <lights_physical_fragment>
        material.specularColor = mix(material.specularColor,vec3(.02037),hoffilm);
        material.specularColorBlended = mix(material.specularColorBlended,vec3(.02037),hoffilm);`)
      .replace('#include <opaque_fragment>', `
        // Wasser mit n=1,333 wie beim Bach. Annäherung des gespiegelten
        // Himmels durch das vorhandene indirekte Licht, kein Reflexionspass.
        #ifdef RE_IndirectDiffuse
          float streiflicht = pow(1.-clamp(normalize(cameraPosition-vWeltPos).y,0.,1.),5.);
          outgoingLight = mix(outgoingLight,irradiance*RECIPROCAL_PI,hoffilm*(.02037+.97963*streiflicht));
        #endif
        #include <opaque_fragment>`);
  };

  material.customProgramCacheKey = () => 'brachland-weg-v3' + (hof ? '-werkstatthof' : '') + (WEGSAUM_AN ? '-saum' : '') + (feldweghub ? '-radrelief' : '') + (talwege ? '-talpfade' : moor ? '-moorpfade' : '') + (feldwegwuchs ? '-narbe' : '') + (scans ? '-scans' : '') + (erdsaum ? '-erdsaum' : '') + (WELTLOOK_AN ? '-deckschicht' : '')
    + (STRASSENVERFALL_AN ? '-verfall' : '') + (STRASSENPROFIL_AN ? '-profil' : '') + (WEGBRACHE_AN ? '-kollaps' : '') + (DORFHEUTE_AN ? '-dorf' : '') + (RISSE_AN ? '-risse' : '');
  return material;
}
