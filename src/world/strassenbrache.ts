/** ADR-0017: Nutzung hält Zugänge und die Straßen ihrer unmittelbaren Umgebung frei. */
export function strassenpflege(bewohnt: readonly (readonly [number, number])[]) {
  return (x: number, z: number) => {
    let abstandQ = 74 ** 2;
    for (const [bx, bz] of bewohnt) abstandQ = Math.min(abstandQ, (x - bx) ** 2 + (z - bz) ** 2);
    return 1 - weich(55, 74, Math.sqrt(abstandQ));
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

/** Die Wuchsmaske nutzt dieselben aufgebrochenen Buchten wie der Belag. */
export function strassenaufbruch(x: number, z: number, quer: number): number {
  const bucht = rauschen(f32(f32(f32(x) * f32(.23)) + f32(31.7)), f32(f32(f32(z) * f32(.23)) - f32(19.3)));
  const scholle = rauschen(f32(f32(f32(x) * f32(.91)) + f32(7.3)), f32(f32(f32(z) * f32(.91)) + f32(13.1)));
  return weich(.48, .85, quer * .64 + bucht * .36 + scholle * .17);
}

export function strassenrandWaechst(x: number, z: number, quer: number, pflege: number): boolean {
  return quer > .46 && strassenaufbruch(x, z, quer) * (1 - pflege) > .47;
}

export const STRASSENBRACHE_GLSL = /* glsl */ `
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
                          float deckungsAbtrag, vec3 kiesScan, bool offenesBankett) {
  vec2 ort = welt.xz;
  float pixel = length(fwidth(ort));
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
  decke *= 1.0 - .64 * riss;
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
  return vec3(freigelegt, relief, feucht) * aufgabe;
}
`;
