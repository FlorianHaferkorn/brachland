/**
 * BRACHLAND — Regenstimmung am Betonwehr (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Himmel mit Zeichnung, nasses dunkles Grün und hellere Schatten gelten nur bei Regen und nur um das Wehr. Die allgemeine Stimmung bleibt, wie sie ist.
 */
import beckenplan from '../../content/staubecken.json';
import { WEHRZIEL_AN } from './echt.js';

/** Wie stark sie gerade gilt, 0 bis 1: Regendecke mal Nähe der Kamera. Dieselbe Liste liegt als Uniform im Himmel und im Nebelbaustein. */
export const WEHRSTIMMUNG = new Float32Array(1);
/** Mitte des Wehrs; bis `voll` Meter gilt sie ganz, bei `ende` nicht mehr. */
export const STIMMUNGSORT = { x: 1087, z: 860, voll: 55, ende: 95 } as const;
export function setzeWehrstimmung(x: number, z: number, decke: number): void {
  const t = Math.max(0, Math.min(1, (Math.hypot(x - STIMMUNGSORT.x, z - STIMMUNGSORT.z) - STIMMUNGSORT.voll) / (STIMMUNGSORT.ende - STIMMUNGSORT.voll)));
  WEHRSTIMMUNG[0] = decke * (1 - t * t * (3 - 2 * t));
}

/** Im Himmelsshader als `wehrSonne`: Richtung zur Sonne (x Ost, z Süd) und Stärke des warmen Spalts unter der Wolkendecke, dazu der Faktor für die Himmelskugel (`WEHRLICHT`). */
export const WEHRSONNE = new Float32Array(4);
const stufe = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Nur bei niedriger Sonne: voll bis 6° Höhe, weg ab 14°; nach dem Untergang bis -2° voll, ab -6° weg. Richtung und Höhe vom wahren Stand der Sonne, in Grad. */
export function setzeWehrsonne({ azimut, hoehe }: { azimut: number; hoehe: number }, himmel: number): void {
  const a = azimut * Math.PI / 180;
  WEHRSONNE[0] = Math.sin(a); WEHRSONNE[1] = -Math.cos(a); WEHRSONNE[2] = stufe(-6, -2, hoehe) * (1 - stufe(6, 14, hoehe)); WEHRSONNE[3] = himmel;
}

/** D1788, Versuch P1: Rund ums Wehr entfällt die Kantenschattierung auf hellen Flächen wie im Ortslicht, sonst reiht sie dunkle Punkte an den Wasserfuß.
 * Anteil 0 bis 1 nach dem Abstand der Kamera zu diesem Rechteck, weich über 12 m wie `ortsnaehe`; ohne `wehrziel=1` null. Gilt bei jedem Wetter. */
export const KANTENORT = { x0: 1060, x1: 1108, z0: 830, z1: 882, rand: 12 } as const;
export function wehrkantenlicht(x: number, z: number, an: boolean = WEHRZIEL_AN): number {
  const K = KANTENORT, t = Math.min(1, Math.hypot(Math.max(K.x0 - x, 0, x - K.x1), Math.max(K.z0 - z, 0, z - K.z1)) / K.rand);
  return an ? 1 - t * t * (3 - 2 * t) : 0;
}

/** M1, Talbild unten Mitte. Die nasse Sohle trägt den mittleren Kiesfarbton,
 * durch die Wasserhaut bleibt der helle Himmelsreflex sichtbar. */
export function kieslicht(anteil: string) {
  return `float kiesGrau = dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
  float kiesGlanz = smoothstep(.095,.346,kiesGrau);
  gl_FragColor.rgb = mix(gl_FragColor.rgb,kiesGrau*mix(vec3(.093,.0765,.0625)/.079,vec3(1.),kiesGlanz),${anteil});
  #include <tonemapping_fragment>`;
}
/** D1847: Lineare M1-Werte aus dem Auftrag. Die letzten Faktoren je Zeile
 * beziehen sich auf die Aufnahme der vierten Runde. */
export const WEHRFARBE = {
  see: 'vec3(1.731,1.425,1.297)',
  // Das Referenzlicht und der ferne See bleiben erhalten.
  kies: 'vec3(.55)',
  strahl: '(vec3(.63,.63,.57)*vec3(1.29,1.43,1.46))',
  aufprall: '(vec3(.59,.53,.46)*vec3(1.40,1.43,1.42))',
  nah: '(vec3(.70,.69,.66)*vec3(1.52,1.54,1.60))',
  fern: 'vec3(.43,.47,.47)',
  gischt: 'vec3(1.59,1.56,1.50)',
};

/** Weltkoordinaten der zwei stärksten, getrennten Einschläge je Bacharm (x,z,x,z).
 * Das Wasserband liest nur beim Wehr dieselbe Liste wie das Strahlnetz. */
export const WEHRWELLEN = new Float32Array(8);
/** Höhen und Steinversatz für Dunst und Schaum, Senken für Regenwasser. */
export const WEHRGRUND = { value: null as import('three').DataTexture | null };
/** Mittlere Geschwindigkeit im Kiesbett je Arm (Süd, Nord), m/s. */
export const WEHRABLAUF = new Float32Array(2);

/** Derselbe konvexe Umriss für Schuttscan und Steinfüße. Abstand von der nächsten Kante in m.
 * Nur der Saum ist vereinfacht, die ausgefranste Nässe liefert weiterhin feld.nass. */
export function wehrkiesGlsl(): string {
  const { umriss, saum } = beckenplan.flut.wehr.ziel.umgebung.kiesbett;
  const kanten = umriss.map((p, i) => {
    const q = umriss[(i + 1) % umriss.length]!, x = p[1]! - q[1]!, z = q[0]! - p[0]!, l = Math.hypot(x, z);
    return `d = min(d, dot(p - vec2(${p[0]!.toFixed(2)},${p[1]!.toFixed(2)}), vec2(${(x / l).toFixed(6)},${(z / l).toFixed(6)})));`;
  });
  const xs = umriss.map(p => p[0]!), zs = umriss.map(p => p[1]!);
  return `float wehrKiesbett(vec2 p) {
    if (p.x < ${Math.min(...xs).toFixed(3)} || p.x > ${Math.max(...xs).toFixed(3)} || p.y < ${Math.min(...zs).toFixed(3)} || p.y > ${Math.max(...zs).toFixed(3)}) return 0.;
    float d = ${saum.toFixed(3)};
    ${kanten.join('\n    ')}
    return smoothstep(0.,${saum.toFixed(3)},d);
  }\n`;
}

/** Schlammweg im Bodenshader: getretene Rinne auf der kartierten Linie, darin Trittlöcher mit Regenwasser, zum Gras hin ausgefranst. */
export function schlammwegGlsl(text: string, grasfern: boolean): string {
  const { linie, breit } = beckenplan.flut.wehr.ziel.umgebung.schlammweg, f = (v: number) => v.toFixed(3), xs = linie.map(p => p[0]!), zs = linie.map(p => p[1]!), rand = breit * 2;
  const strecken = linie.slice(1).map((b, i) => `wegAbstand = min(wegAbstand, wehrStrecke(o, vec2(${f(linie[i]![0]!)},${f(linie[i]![1]!)}), vec2(${f(b[0]!)},${f(b[1]!)})));`).join(' ');
  return text.replace(' * kiesbett;', ' * kiesbett; geschiebe = max(geschiebe,wehrKiesbett(vWeltPos.xz));')
    .replace('#include <common>', wehrkiesGlsl() + 'uniform sampler2D uWehrSchlamm, uWehrGrund;\n#include <common>\nfloat wehrStrecke(vec2 p, vec2 a, vec2 b) { vec2 d = b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }')
    .replace('#include <tonemapping_fragment>', kieslicht('wehrbett'))
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  // D1847: Auch die Regen- und Ortslichtschicht lesen diese Maske.
  float wehrlache = 0., wehrbett = wehrKiesbett(vWeltPos.xz)*smoothstep(.45,.9,vNass);
  // Am Haus haftet Kies bis an den Sockel. Dort fehlen tiefe Lachen.
  float hausbank = (1.-smoothstep(848.5,850.,vWeltPos.z))*wehrKiesbett(vWeltPos.xz);
  wehrbett = max(wehrbett,hausbank);
  float kiesHoehe = .0;
  if (wehrbett > 0.) {
    // Gleicher Maßstab an der Sohle und in der Böschung. Die Höhe
    // desselben Scans liefert das Relief unabhängig von der Blickrichtung.
    vec3 wKies = pow(abs(normalize(vWeltNormal)),vec3(4.));
    wKies /= dot(wKies,vec3(1.));
    // D1847. Gleiche UV für Höhe und Mittel: Mip 7 des 1024er
    // Scans fasst 25 cm zusammen, Mip 8 der zweiten Lage rund 36 cm.
    vec2 kiesOrt = vWeltPos.xz*.5, kiesQuer = scanZweit(kiesOrt*1.37);
    float wechsel = smoothstep(.28,.72,bodenRauschen(vWeltPos.xz/4.5));
    vec4 kiesA = texture2D(uSchuttFarbe,kiesOrt);
    vec4 kiesB = texture2D(uSchuttFarbe,kiesQuer);
    kiesA.a += .46-textureLod(uSchuttFarbe,kiesOrt,7.).a;
    kiesB.a += .46-textureLod(uSchuttFarbe,kiesQuer,8.).a;
    vec4 kiesScan = mix(kiesA,kiesB,wechsel)*wKies.y;
    if (wKies.y < .999) {
      vec2 seite = vWeltPos.zy*.5, stirn = vWeltPos.xy*.5;
      vec4 a = texture2D(uSchuttFarbe,seite), b = texture2D(uSchuttFarbe,stirn);
      a.a += .46-textureLod(uSchuttFarbe,seite,7.).a;
      b.a += .46-textureLod(uSchuttFarbe,stirn,7.).a;
      kiesScan += wKies.x*a+wKies.z*b;
    }
    kiesHoehe = clamp(kiesScan.a,.0,1.);
    // Talbild, zwischen den Steinen: Die Senken im 2-m-Schuttscan füllen sich auf flachen Bänken.
    // Optischer Film wie in den Trittlöchern, keine neue Watfläche. Lichtkanten bleiben ungefärbt.
    float becken = texture2D(uWehrGrund,(vWeltPos.xz-vec2(1087.,847.))/vec2(16.,24.)).b;
    float senke = becken*(1.-smoothstep(.49,.70,kiesHoehe));
    wehrlache = wehrbett*(1.-hausbank)*senke*smoothstep(.975,.998,vWeltNormal.y);
    // Bis zur Böschung dasselbe Geschiebe wie im Schuttscan am Mauerfuß.
    // Auf dem überfluteten Grund bleibt die Korngrenze durch den Film sichtbar.
    float tonKies = dot(kiesScan.rgb,vec3(.2126,.7152,.0722));
    vec3 geschiebeNass = vec3(.14)*(.36+1.48*tonKies)*mix(.53,1.30,smoothstep(.28,.68,kiesHoehe));
    diffuseColor.rgb = mix(diffuseColor.rgb,geschiebeNass*${WEHRFARBE.kies},wehrbett);
    diffuseColor.rgb *= 1.-.55*wehrlache;
    roughnessFactor = mix(mix(roughnessFactor,mix(.45,.25,smoothstep(.42,.71,kiesHoehe)),wehrbett),.07,wehrlache);${grasfern ? '\n    grasLicht *= 1.-wehrbett;' : ''}
  }
  // Bei abgelassenem See werden die abgesenkten Schwellen und die
  // anschließenden Böschungsdreiecke in den Außenfeldern sichtbar.
  float arm = abs(abs(vWeltPos.z-859.)-7.);
  float sohle = (1.-smoothstep(3.35,3.65,arm))*(1.-smoothstep(2.3,4.,abs(vWeltPos.x-1086.6)))
    *(1.-smoothstep(45.8,46.6,vWeltPos.y));
  if (sohle>.0) {
    vec3 n = pow(abs(normalize(vWeltNormal)),vec3(4.));
    n /= dot(n,vec3(1.));
    vec3 schlamm = n.x*texture2D(uWehrSchlamm,vWeltPos.zy*.5).rgb
      + n.y*texture2D(uWehrSchlamm,vWeltPos.xz*.5).rgb + n.z*texture2D(uWehrSchlamm,vWeltPos.xy*.5).rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.044,.037,.026)+.55*schlamm,sohle);
    roughnessFactor = mix(roughnessFactor,.38,sohle);
  }
  if (vWeltPos.x > ${f(Math.min(...xs) - rand)} && vWeltPos.x < ${f(Math.max(...xs) + rand)} && vWeltPos.z > ${f(Math.min(...zs) - rand)} && vWeltPos.z < ${f(Math.max(...zs) + rand)}) {
    vec2 o = vWeltPos.xz; float wegAbstand = 99.; ${strecken}
    float grob = bodenRauschen(o*.9), mittel = bodenRauschen(o*3.1), fein = bodenRauschen(o*12.), lage = wegAbstand + .55*(grob-.5) + .30*(mittel-.5);
    float schlamm = 1.-smoothstep(${f(breit * .72)}, ${f(breit * 1.25)}, lage);
    wehrlache = (1.-smoothstep(${f(breit * .35)}, ${f(breit * .75)}, lage))*smoothstep(.54,.62,.6*bodenRauschen(o*.75+7.)+.4*mittel);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.092,.066,.042)*(.55+.55*mittel+.35*fein), schlamm);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.026,.022,.016), wehrlache);
    roughnessFactor = mix(mix(roughnessFactor,.55,schlamm),.07,wehrlache);${grasfern ? '\n    grasLicht *= 1.-schlamm;' : ''}
  }`)
    .replace('#include <lights_physical_fragment>', `if (wehrbett > .0) {
    vec3 dxK = dFdx(-vViewPosition), dyK = dFdy(-vViewPosition);
    vec3 nK = normalize(mat3(viewMatrix)*vWeltNormal);
    vec3 aK = cross(dyK,nK), bK = cross(nK,dxK);
    float detK = dot(dxK,aK);
    vec3 steinN = normalize(max(abs(detK),.00000001)*nK - .024*sign(detK)*(aK*dFdx(kiesHoehe)+bK*dFdy(kiesHoehe)));
    normal = normalize(mix(normal,steinN,wehrbett));
  }
  normal = normalize(mix(normal, viewMatrix[1].xyz, wehrlache*(1.-.22*wehrbett)));
  #include <lights_physical_fragment>`)
    .replace('#include <opaque_fragment>', `
  // Wasser in den Trittlöchern spiegelt den Himmel nach Fresnel, n = 1,333; angenähert durch das indirekte Licht, abgesenkt auf den dunklen Himmel über dem Hang.
  #ifdef RE_IndirectDiffuse
    vec3 blickKies = normalize(cameraPosition-vWeltPos);
    float spiegelKies = .02037+.97963*pow(1.-clamp(blickKies.y,0.,1.),5.);
    // Der helle Ausläufer der M1-Verteilung gehört zu den Kuppen.
    // Die Lachen spiegeln nur den zum Horizont offenen Himmelsanteil.
    float streiflicht = 1.-smoothstep(.12,.38,abs(blickKies.y));
    vec3 himmelKies = irradiance*RECIPROCAL_PI*.55;
    float kappen = wehrbett*(1.-wehrlache)*smoothstep(.54,.77,kiesHoehe);
    float lichtkante = pow(max(.0,dot(normal,viewMatrix[1].xyz)),8.);
    outgoingLight += kappen*lichtkante*reflectedLight.indirectDiffuse*.52;
    outgoingLight = mix(outgoingLight,himmelKies,wehrlache*spiegelKies*mix(1.,streiflicht,wehrbett));
  #endif
  #include <opaque_fragment>`);
}
