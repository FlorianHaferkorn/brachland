import { DORFHEUTE_AN, DORFSTRASSE } from './dorfheute.js';
import { WILDWUCHS_AN } from './wildwuchs.js';
import { STRASSENRISSE_AN } from './echt.js';
import { RISSKARTE_GLSL, rissBei } from './strassenrisse.js';
import wild from '../../content/wildwuchs.json';

/** Stellwinkel des Kombis relativ zur Senkrechten auf die Zufahrt.
 * Setzung in rad. Der Vorbau zeigt zur Straße. */
export const KOMBI_SCHRAEGE = -.38;

/** Aufstand des achslosen CC0-Pkw an zwei gegenüberliegenden
 * Schwellerecken. Abmessungen in m am Modell, Neigung wie die
 * Instanz (YXZ). Die höhere tragende Diagonale setzt zuerst auf.
 * Überstehende Erde bedeckt das Blech wie bisher um weitere 25 mm. */
export function schwellerauflage(x: number, z: number, gier: number, nick: number, roll: number,
  boden: (x: number, z: number) => number) {
  const sitz = (u: number, v: number) => {
    const quer = u*Math.cos(roll), hoch = u*Math.sin(roll);
    const laengs = hoch*Math.sin(nick) + v*Math.cos(nick);
    return boden(x + quer*Math.cos(gier) + laengs*Math.sin(gier),
      z - quer*Math.sin(gier) + laengs*Math.cos(gier)) - hoch*Math.cos(nick) + v*Math.sin(nick);
  };
  return Math.max(Math.min(sitz(.873,.805), sitz(-.875,-.810)),
    Math.min(sitz(-.873,.805), sitz(.875,-.810)));
}

/** ADR-0017: Nutzung hält Zugänge und die Straßen ihrer unmittelbaren Umgebung frei. */
export function strassenpflege(bewohnt: readonly (readonly [number, number])[], radiusM = 55) {
  const ende = radiusM + 19;
  return (x: number, z: number) => {
    let abstandQ = ende ** 2;
    for (const [bx, bz] of bewohnt) abstandQ = Math.min(abstandQ, (x - bx) ** 2 + (z - bz) ** 2);
    return 1 - weich(radiusM, ende, Math.sqrt(abstandQ));
  };
}

const bruchteil = (x: number) => x - Math.floor(x);
const weich = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const misch = (a: number, b: number, t: number) => a + (b - a) * t;

// xz liegt im Shader in highp (Float32). Vor dem fract müssen insbesondere
// die hohen Zellkoordinaten genauso gerundet werden, sonst liegen die Buchten
// Hunderte Meter vom Regionsursprung in anderen Zellen als das Gras.
const f32 = Math.fround;
function bandHash(a: number, b: number) {
  const u = bruchteil(f32(a * f32(123.34))), v = bruchteil(f32(b * f32(456.21)));
  const d = f32(f32(u * f32(u + f32(45.32))) + f32(v * f32(v + f32(45.32))));
  return bruchteil(f32(f32(u + d) * f32(v + d)));
}
function rauschen(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z);
  const u = weich(0, 1, bruchteil(x)), v = weich(0, 1, bruchteil(z));
  return misch(misch(bandHash(i, j), bandHash(i + 1, j), u), misch(bandHash(i, j + 1), bandHash(i + 1, j + 1), u), v);
}

/** Lückige Pionierflur und geschlossene Grasnarbe entlang alter Fahrspuren.
 * Beide Skalen sind an den Weltboden gebunden, auch an Kachelgrenzen und Kehren.
 * Das Wegmaterial nimmt dieselben Rauschproben für die offenen Bodenstellen. */
export function feldwegNarbe(x: number, z: number): number {
  const altgras = rauschen(f32(f32(x) * f32(.11)), f32(f32(z) * f32(.11)));
  const nest = rauschen(f32(f32(x) * f32(.32)), f32(f32(z) * f32(.32)));
  return weich(.29, .71, .72 * altgras + .28 * nest);
}

const buchtBei = (x: number, z: number) => rauschen(f32(f32(f32(x) * f32(.23)) + f32(31.7)), f32(f32(f32(z) * f32(.23)) - f32(19.3)));
const scholleBei = (x: number, z: number) => rauschen(f32(f32(f32(x) * f32(.91)) + f32(7.3)), f32(f32(f32(z) * f32(.91)) + f32(13.1)));

/** Die Wuchsmaske nutzt dieselben aufgebrochenen Buchten wie der Belag. */
export function strassenaufbruch(x: number, z: number, quer: number): number {
  const bucht = buchtBei(x,z), scholle = scholleBei(x,z);
  return weich(.48, .85, quer * .64 + bucht * .36 + scholle * .17);
}

export function strassenrandWaechst(x: number, z: number, quer: number, pflege: number): boolean {
  return quer > .46 && strassenaufbruch(x, z, quer) * (1 - pflege) > .47;
}

/** Schollen aus ortsfesten Keimen. Die Mittelsenkrechte
 * der zwei nächsten Keime ergibt den örtlichen Fugenabstand in m.
 * Dieselbe Näherung im Shader. Nur der nah gezeichnete Bruchrand
 * splittert um einige Millimeter, ohne die Halmwurzeln zu versetzen. */
export function fugenabstand(x: number, z: number, bucht = buchtBei(x,z), scholle = scholleBei(x,z)): number {
  // Meterbreite Tafeln, von zusammenhängenden Setzungsrissen ausgelenkt.
  return abstandImRaster(x + .47 * bucht + .19 * scholle, z - .29 * bucht + .26 * scholle);
}

/** Die Fahrspur ist stark verdichtet. Nur wo sich Wasser sammelt
 * oder Wurzeln vom Rand vordringen, bricht die Naht wieder auf.
 * Gleiche Ortsproben und Schwellen wie im Hofabschnitt des Shaders. */
export function offeneHoffuge(x: number, z: number, quer: number): number {
  const rand = weich(DORFSTRASSE.fahrspurAnteil, .83, quer);
  return weich(.42,.64,.52*scholleBei(x,z) + .36*buchtBei(x,z) + .21*rand);
}

function abstandImRaster(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  let a = Infinity, b = Infinity, ax = 0, az = 0, bx = 0, bz = 0;
  for (let i = ix-1; i <= ix+1; i++) for (let j = iz-1; j <= iz+1; j++) {
    const saat = bandHash(i,j);
    const u = i + .16 + .68*saat - x, v = j + .16 + .68*bruchteil(saat*17) - z;
    const d = u*u + v*v;
    if (d < a) {
      b = a; bx = ax; bz = az;
      a = d; ax = u; az = v;
    } else if (d < b) {
      b = d; bx = u; bz = v;
    }
  }
  return (b-a) / (2 * Math.hypot(ax-bx, az-bz));
}

/** In der Enklave bleibt der Kern kurz, außerhalb wurzelt auch
 * zwischen den Radläufen Gras. Gehölze bleiben auf ihren alten Plätzen. */
export function fugengras(x: number, z: number, quer: number, aufgabe: number): number {
  const rand = weich(DORFSTRASSE.fahrspurAnteil, .83, quer);
  const ruhe = misch(rand, 1, aufgabe);
  if (!ruhe) return 0;
  const bucht = buchtBei(x,z), scholle = scholleBei(x,z);
  const ausbruch = weich(.48, .85, quer * .64 + bucht * .36 + scholle * .17);
  const breite = DORFSTRASSE.fugenbreiteM * (.68 + ausbruch);
  const fuge = 1 - weich(.2*breite, breite, fugenabstand(x,z,bucht,scholle));
  return ruhe * Math.max(fuge, weich(.20, .73, ausbruch) * (.6 + .4 * bucht));
}

/** D1852: Die neue Risskarte gehört zum Dorf von heute, sonst gibt es keine Fugen. */
export const RISSE_AN = STRASSENRISSE_AN && DORFHEUTE_AN;
/** Wie `fugengras`, aber in den weit klaffenden Rissen: Gras braucht Erde, ein Haarriss trägt keins. */
export function rissgras(x: number, z: number, station: number, quer: number, halbeBreite: number, aufgabe: number): number {
  const anteil = Math.abs(quer), rand = weich(DORFSTRASSE.fahrspurAnteil, .83, anteil), ruhe = misch(rand, 1, aufgabe);
  if (!ruhe) return 0;
  const bucht = buchtBei(x,z), ausbruch = weich(.48, .85, anteil * .64 + bucht * .36 + scholleBei(x,z) * .17);
  const riss = rissBei(station, quer * halbeBreite, halbeBreite);
  return ruhe * Math.max(riss.weit * weich(-.012, .002, riss.tiefe), weich(.20, .73, ausbruch) * (.6 + .4 * bucht));
}

/** Nächste weit offene Stelle eines langen Risses quer zur Straße, als Weltort. Wurzeln rücken dorthin, statt auf heiler Decke zu stehen. */
export function zumRiss(weg: { station?: number; halbbreite: number; rand: number; nx?: number; nz?: number; seite?: number }, x: number, z: number, reichweite = .35): [number, number] | undefined {
  const { station, nx, nz } = weg; if (station === undefined || nx === undefined || nz === undefined) return undefined;
  const seite = weg.seite ?? 1, v = seite * (weg.halbbreite + weg.rand); let beste = .3, zug: number | undefined;
  for (let d = 0; d <= reichweite; d += .01) for (const w of d ? [d, -d] : [0]) {
    const riss = rissBei(station, v + w, weg.halbbreite), gut = riss.tiefe > 0 ? riss.weit - .5 * d : 0;
    if (gut > beste) { beste = gut; zug = w; }
  }
  return zug === undefined ? undefined : [x + nx * seite * zug, z + nz * seite * zug];
}

const SCHOLLEN_GLSL = /* glsl */ `
// Abstand, Alterston der nächsten Scholle und Normale quer zur Fuge.
vec4 schollenfuge(vec2 ort) {
  vec2 raster = floor(ort), a = vec2(0.), b = vec2(0.);
  float da = 12., db = 12., ton = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 k = raster + vec2(float(i),float(j));
    float saat = bandHash(k);
    vec2 p = (k - ort) + .16 + .68 * vec2(saat, fract(17.*saat));
    float d = dot(p,p);
    if (d < da) { b = a; db = da; a = p; da = d; ton = saat; }
    else if (d < db) { b = p; db = d; }
  }
  float l = length(a-b);
  return vec4((db-da)*.5/l, ton, (a-b)/l);
}
`;

export const STRASSENBRACHE_GLSL = /* glsl */ `
${RISSE_AN ? RISSKARTE_GLSL : DORFHEUTE_AN ? SCHOLLEN_GLSL : ''}
// Linear zwischen den drei unregelmäßigen Eckwerten interpolieren. Die
// Bruchlinie wechselt an Dreieckskanten die Richtung. Der langsame Versatz
// verzieht das Raster, seine Kanten werden selbst nie eingefärbt.
vec3 bruchFacette(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  bool rechts = f.x > f.y;
  vec2 ecke = rechts ? vec2(1., 0.) : vec2(0., 1.);
  float a = bandHash(i), b = bandHash(i + ecke), c = bandHash(i + 1.0);
  vec2 gefaelle = rechts ? vec2(b-a, c-b) : vec2(c-b, b-a);
  return vec3(a + dot(gefaelle, f), gefaelle);
}
// x = freier Zuschlag, y = optisches Relief in Metern, z = feuchte Feinanteile.
vec3 altereStrassenbelag(inout vec4 farbe, vec3 welt, float quer, float aufgabe,
                          float deckungsAbtrag, vec3 kiesScan, bool offenesBankett${DORFHEUTE_AN ? ', bool asphaltdecke, float hofweg' : ''}${RISSE_AN ? ', vec2 bahn' : ''}) {
  vec2 ort = welt.xz;
  float pixel = length(fwidth(ort));
${DORFHEUTE_AN ? `${WILDWUCHS_AN ? '  float ungepflegt = aufgabe;' : ''}
  float ruhe = mix(smoothstep(${DORFSTRASSE.fahrspurAnteil}, .83, quer), 1., aufgabe);
  // Auch eine gekehrte Spur hat Frostschäden, nur die Fugen bleiben frei.
  if (asphaltdecke) aufgabe = .52 + .48*ruhe;` : ''}
  if (aufgabe <= .005) return vec3(0.);
  float bucht = bandRauschen(ort * .23 + vec2(31.7, -19.3));
  float scholle = bandRauschen(ort * .91 + vec2(7.3, 13.1));
  float aufbruch = smoothstep(.48, .85, quer * .64 + bucht * .36 + scholle * .17);
  vec2 bruchOrt = mat2(.89, -.54, .38, 1.13) * ort
                + vec2(bucht * 1.36 + .23 * scholle, scholle * .54 - .47 * bucht);
  vec3 facette = bruchFacette(bruchOrt * 1.34);
  float tafel = facette.x;
  float nah = 1.0 - smoothstep(.08, .24, pixel);
  float kies = dot(kiesScan, vec3(.299, .587, .114));
  // Im alten Radlauf lösen sich ganze Nester aus der dünnen Decke. Der
  // wechselnde Wasserzulauf verbindet mehrere Ausbrüche mit dem Bankett.
  float radlauf = 1.0 - smoothstep(.08, .37, abs(quer - .46));
  float zulauf = bandRauschen(mat2(.63, -.32, .39, .77) * ort + vec2(8.7, 24.9));
  float verbund = .39 * scholle + .31 * zulauf + .18 * bucht + .12 * tafel;
  float schaden = verbund + .085 * radlauf + .14 * aufbruch;
  float mulde = smoothstep(.54, .72, schaden);
  // Eine intakte Deckscholle endet an einer Scherkante. Die kleineren
  // Facetten brechen Abschnitte dieser Kante in 10–30 cm langen Stücken.
  float brocken = bandRauschen(bruchOrt * 3.8 + vec2(5.1, -3.4));
  float randzerfall = aufbruch + .20 * (scholle - .5);
  float trennwert = max(schaden - .644, (randzerfall - .61) * .34)
    + .047 * (brocken - .5) + .075 * (kies - .5);
  // Die Steilheit des Schadensfelds variiert. Den Randabstand in Metern
  // bestimmen, damit in flachen Bereichen kein breiter schwarzer Saum entsteht.
  vec2 dx = dFdx(ort), dy = dFdy(ort);
  float flaeche = max(abs(dx.x * dy.y - dx.y * dy.x), 1e-8);
${WILDWUCHS_AN && DORFHEUTE_AN ? `  // Wie am Bankett aus dem Gradienten in Weltmeter zurückrechnen.
  float achsabstand = quer * flaeche / max(length(dFdx(quer)*dy - dFdy(quer)*dx), 1e-8);` : ''}
  vec2 hang = dFdx(trennwert) * dy - dFdy(trennwert) * dx;
  float randMeter = trennwert / max(.035, length(hang) / flaeche);
  float saum = .035 + min(.12, pixel * .5);
  float freigelegt = smoothstep(-saum, saum, randMeter);
  float zerfall = smoothstep(.46, .74, schaden);
  float feucht = mulde * smoothstep(.45, .68, bucht + .20 * (zulauf - .5));
  // Der CC0-Schotterscan ist um 0,5 normiert und sehr kontrastarm. Seine
  // Kiesel und Zwischenräume trennen, die Mittelwerte der Mips erhalten.
  float kornwert = clamp((kies - .5) * 11.0, -.62, .68);
  vec3 mineral = vec3(.114, .120, .121) * (1.0 + kornwert)
    * mix(vec3(1.), 2.0 * kiesScan, .40);
  vec3 bodensatz = vec3(.067, .055, .042) * (1.0 + .50 * kornwert);
  vec3 bett = mix(mineral, bodensatz, .47 * feucht + .13 * aufbruch);
  // Unter der rauen Bruchlippe liegt eine dunklere, örtlich unterhöhlte
  // Steilkante. Zur Mitte der Mulde bleibt der Zuschlag heller sichtbar.
  float lippe = smoothstep(.35, .68, .68 * scholle + .32 * zulauf);
  float steilwand = (1.0 - smoothstep(.012, .050 + saum, randMeter)) * freigelegt * lippe * nah;
  bett *= 1.0 - .24 * steilwand;
  float hell = dot(farbe.rgb, vec3(.2126, .7152, .0722));
  vec3 ausgelaugt = hell * vec3(1.05, 1.04, 1.02) + vec3(.016, .016, .015);
  vec3 decke = mix(farbe.rgb, ausgelaugt, .25 + .65 * zerfall);
  float abrieb = smoothstep(-.075 - saum, -.015, randMeter) * (1.0 - freigelegt);
  decke *= 1.0 + .09 * abrieb * (.4 + .6 * tafel) * nah;
  // Thermische Risse setzen nur im geschwächten Material durch. Die
  // metrische Filterbreite begrenzt den Kontrast unterhalb einer Pixelbreite.
  float gefaelle = length(facette.yz) * 1.34;
  float spalt = abs(tafel - (.43 + .12 * bucht)) / max(gefaelle, .001);
  float halbspalt = mix(.004, .016, zerfall);
  float filterbreite = max(.001, pixel * .5);
  float riss = (1.0 - smoothstep(max(0.0, halbspalt - filterbreite), halbspalt + filterbreite, spalt))
    * min(1.0, halbspalt / filterbreite) * smoothstep(.04, .20, gefaelle) * zerfall * nah;
${RISSE_AN ? '  if (asphaltdecke) riss = 0.;\n' : ''}  decke *= 1.0 - .64 * riss;
  farbe.rgb = mix(farbe.rgb, mix(decke, bett, freigelegt), aufgabe);
  farbe.a *= 1.0 - aufgabe * deckungsAbtrag * smoothstep(.72, .98, aufbruch + .10 * (zulauf - .5));
  // Das Höhenfeld wird im Beleuchtungspass abgeleitet. Es hängt deshalb
  // nur am ortsfesten Schadensfeld, unabhängig von Pixelbreite und Blick.
  float relief = -.021 * mulde - (.013 + .019 * lippe) * smoothstep(-.035, .045, trennwert);
  if (offenesBankett) {
    // Metrischer Abstand zur Außenkante. Die um 90° gedrehten Gradienten
    // haben dasselbe Skalarprodukt wie die Gradienten im Weltkoordinatensystem.
    vec2 querHang = dFdx(quer) * dy - dFdy(quer) * dx;
    float querLaenge = max(length(querHang), 1e-8);
    float randAbstand = (1.0 - quer) * flaeche / querLaenge;
    vec2 hoehenHang = dFdx(welt.y) * dy - dFdy(welt.y) * dx;
    float hangEintrag = smoothstep(-.05, .13, dot(hoehenHang, querHang / querLaenge) / flaeche);
    // Material vom höher liegenden Hang bleibt in Buchten liegen. Einzelne
    // Schotterzungen reichen vom Bankett in die beschädigte Fahrbahn hinein.
    float fracht = smoothstep(.29, .73, .55 * zulauf + .45 * bucht);
    float reichweite = (.08 + .78 * fracht) * (.42 + .58 * hangEintrag);
    float zunge = reichweite - randAbstand + .17 * (scholle - .5) + .09 * (brocken - .5);
    float randfilter = .055 + min(.18, pixel);
    float anlandung = smoothstep(-randfilter, randfilter, zunge) * fracht;
    float kiesel = substratKiesel(bruchOrt + vec2(3.2, 1.8), pixel, 9.0);
    vec3 feinboden = mix(vec3(.166, .125, .080), vec3(.098, .077, .054), feucht);
    vec3 schuettung = mix(feinboden * (1.0 + .50 * kornwert),
      mineral * 1.56, clamp(.17 + .30 * brocken + 1.45 * kiesel, 0.0, 1.0));
    farbe.rgb = mix(farbe.rgb, schuettung, aufgabe * anlandung);
    // Auf dem losen Material liegen wieder sichtbare Körner. Ganz außen
    // läuft auch diese Schicht in den bereits gezeichneten Boden aus.
    farbe.a = max(farbe.a, aufgabe * anlandung * smoothstep(.012, .12, randAbstand + .08 * (brocken - .5)));
    relief += anlandung * (.013 + .019 * kiesel);
    freigelegt = max(freigelegt, anlandung);
  }
${RISSE_AN ? `  if (asphaltdecke && pixel < 1.4) {
    vec2 bx = dFdx(bahn), by = dFdy(bahn);
    float halb = flaeche / max(length(bx.y*dy - by.y*dx), 1e-8);
    vec4 k = rissprobe(bahn, bx, by, halb);
    float sichtbar = 1.-smoothstep(.42,1.4,pixel);
    // Nah zählt der Abstand zur Kante, quer zum Riss gefiltert. In der Ferne die gemittelte
    // Deckung derselben Karte: Haarrisse werden blasser, statt zu flimmern.
    Rissstelle r = rissstelle(k);
    float kantenabstand = r.tief + r.weit*(.011*(brocken-.5) + .006*kornwert);
    float zelle = clamp(.5*min(length(dx),length(dy)), .0012, .02);
    float scharf = smoothstep(-zelle, zelle, kantenabstand);
    float fern = smoothstep(.010,.034,min(length(dx),length(dy)));
    float haupt = mix(scharf, r.deckung, fern);
    // Vor der Halle fährt noch jemand: Feinanteile schließen einen Teil der Risse wieder.
    float offen = mix(1., .62+.38*smoothstep(.42,.64, .52*scholle+.36*bucht+.21*ruhe), hofweg);
    haupt *= offen*sichtbar;
    // Abgestoßene Kanten nur an weit klaffenden Rissen, dort liegt das helle Korn frei.
    float kante = r.weit*offen*sichtbar*(1.-fern)*(1.-haupt)*smoothstep(-.020,-.003,r.tief);
    // Moos und Feinboden halten sich nur, wo der Riss weit ist und Wasser steht.
    float feuchtstelle = smoothstep(.36,.62,.6*bucht+.4*scholle);
    float moos = ruhe*r.weit*haupt*feuchtstelle;
${WILDWUCHS_AN ? `    float tritt = ${(wild.freiraum.wechselM/2).toFixed(3)};
    float ruhezone = ungepflegt*smoothstep(tritt,tritt+.35,achsabstand)*sichtbar;
    float einwuchs = smoothstep(.62,1.,quer + .32*(bucht-.5) + .22*(brocken-.5));
    moos = max(moos, ruhezone*max(einwuchs, .8*kante*feuchtstelle)*smoothstep(.18,.64,.65*brocken+.35*bucht));` : `    moos = max(moos, ruhe*smoothstep(.20,.73,aufbruch)*(.6+.4*bucht)*smoothstep(.6,.95,quer));`}
    vec3 grund = mix(vec3(.030,.025,.019), vec3(.013,.012,.010), feucht);
    // Trockene weite Stellen sind mit Splitt gefüllt.
    grund = mix(grund, mineral*.46, r.weit*(1.-feuchtstelle)*smoothstep(.45,.75,brocken)*.7);
    vec3 bodengruen = mix(vec3(.091,.090,.034), vec3(.042,.057,.024), bucht);
    farbe.rgb *= 1. + .20*kante*(brocken-.25);
    farbe.rgb = mix(farbe.rgb, grund, mix(.80,.93,r.weit)*haupt*(1.-.6*freigelegt));
    farbe.rgb = mix(farbe.rgb, bodengruen*(.47+brocken), moos*.85);
    relief -= ((.004+.024*r.weit)*haupt*(1.-.8*moos) + .006*kante)*(1.-fern);
    feucht = max(feucht, haupt*r.weit*bucht);
  }` : DORFHEUTE_AN ? `  if (asphaltdecke && pixel < 1.4) {
    vec4 f = schollenfuge(ort + vec2(.47,-.29)*bucht + vec2(.19,.26)*scholle);
    // Bei flachem Blick nur quer zur Fuge filtern. Die lange Pixelachse
    // entlang eines Risses darf ihn im Mittelgrund nicht auslöschen.
    float raster = max(.003, .5*(abs(dot(dx,f.zw)) + abs(dot(dy,f.zw))));
    float sichtbar = 1.-smoothstep(.42,1.4,pixel);
    float breite = ${DORFSTRASSE.fugenbreiteM} * (.68 + aufbruch);
    float abstand = f.x + .042*(brocken-.5);
    // Vor der Halle schließen Feinanteile einen Teil der Risse wieder.
    // Längere offene Nähte bleiben dort, wo Wasser und Wurzeln eindringen.
    float offen = mix(1., smoothstep(.42,.64, .52*scholle+.36*bucht+.21*ruhe), hofweg);
    float kern = breite * (.42+.35*ruhe) * mix(1., .14+.63*offen, hofweg);
    abstand += hofweg * (.026*(brocken-.5) + .025*kornwert);
    float fuge = (1.-smoothstep(kern-raster,kern+raster,abstand))
      * min(1.,kern/raster) * sichtbar;
    float kante = (1.-smoothstep(.012,.065+raster,abs(abstand-kern)))
      * min(1.,.07/raster) * sichtbar;
    // Bei verfüllten Abschnitten auch Relief und Farbsprung auslaufen
    // lassen. Ein Restgrat entlang jeder Zelle ergäbe ein Pflastermuster.
    fuge *= offen;
    kante *= offen;
    float moos = ruhe * max(fuge, smoothstep(.20,.73,aufbruch)*(.6+.4*bucht));
${WILDWUCHS_AN ? `    // Auch im Tritt liegt verdichteter Feinboden. Moos und Grashorste
    // folgen erst neben der Spur. Körnung und Feuchte kommen aus dem Belag.
    float tritt = ${(wild.freiraum.wechselM/2).toFixed(3)};
    float ruhezone = ungepflegt * smoothstep(tritt,tritt+.35,achsabstand) * sichtbar;
    float polster = 1.-smoothstep(kern,kern+.08+.14*aufbruch+raster,abstand);
    float einwuchs = smoothstep(.46,.93,quer + .32*(bucht-.5) + .22*(brocken-.5));
    float wurzelfilz = ruhezone * max(polster, einwuchs) * smoothstep(.18,.64,.65*brocken+.35*bucht);
    moos = moos * (1.-ungepflegt*sichtbar) + wurzelfilz;
    kante *= 1.-ungepflegt;
    // Setzung in m: Füllung unter der Platte, volles Polster gleich weit
    // darüber. Nur das optische Relief variiert.
    float fugentiefe = mix(.043, ${wild.brachensaum.restfugeM.toFixed(5)}*(1.-2.*moos), ungepflegt);` : ''}
    vec3 nasseErde = mix(vec3(.026,.019,.012), vec3(.011,.010,.008), feucht);${WILDWUCHS_AN ? '\n    nasseErde = mix(nasseErde, bodensatz, ungepflegt);' : ''}
    vec3 bodengruen = mix(vec3(.091,.090,.034), vec3(.042,.057,.024), bucht);
    farbe.rgb *= 1. + (1.-hofweg)*(.42*(f.y-.5) + .28*kante)*sichtbar*(1.-freigelegt);
    farbe.rgb = mix(farbe.rgb, nasseErde, .96*fuge*(.38+.62*offen));
    farbe.rgb = mix(farbe.rgb, bodengruen*(.47+brocken), moos*.85);
    relief += (.009*kante - ${WILDWUCHS_AN ? 'fugentiefe' : '.043'}*fuge) * (.22+.78*offen);
    feucht = max(feucht, fuge*bucht);
  }` : ''}
  return vec3(freigelegt, relief, feucht) * aufgabe;
}
`;
