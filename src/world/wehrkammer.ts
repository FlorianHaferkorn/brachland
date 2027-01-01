/**
 * BRACHLAND: Drei feste Raumbilder unter der Hütte am Wehr (D1786, D1808)
 *
 * Hütte, Vorraum, Kammer. Nicht begehbar: Das Spiel kennt je Stelle nur eine Bodenhöhe, der Vorraum (44,40) läge unter dem
 * Hüttenboden (46,70) und unter dem Damm. Zielbild der Kammer: `docs/bilder/zielbild/raum-wehrkammer.jpg`.
 *
 * Alle Maße in m. Ursprung ist die Schwelle der Stahltür: x zum See hin, y über dem Boden des Raums, z nach Norden zur
 * Treppe. In Spielmetern: ab = .2 − x, Süd = 844,1 − z. Die Hütte hat denselben Grundriss, ihr Boden liegt 2,30 m höher.
 * Nur die Technik ist von 2026, darüber fünfzig Jahre Verfall.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { amStueck } from './stubenbau.js';
import { mulberry } from './wandschaden.js';

export type Punkt = readonly [number, number, number];
export type Raumname = 'huette' | 'vorraum' | 'kammer';
export const STOFFE = ['beton', 'putz', 'platte', 'epoxid', 'blech', 'stahl', 'schwarz', 'kunst', 'holz', 'rost', 'leitung', 'schutt', 'chrom', 'aus',
  'tafel', 'schirm', 'riss', 'welle', 'ring', 'diode', 'schleier', 'gewebe', 'see', 'hang', 'naesse'] as const;
export type Raumstoff = typeof STOFFE[number];

/** Kammer 3,6 × 3,2 × 2,10 m, Vorraum 2,0 m tief, Stahltür in der Trennwand. */
export const KAMMER = { halb: 1.8, tief: 3.2, hoch: 2.1, wand: .2, vorraum: 2, tuer: { x: -1.3, breit: .9, hoch: 1.95 } } as const;
/** Zwölf Steigungen zu 19,2 cm auf 1,38 m: 59 Grad. Die zwölfte ist der Boden. */
export const STIEGE = { stufen: 12, hoehe: .192, auftritt: .115, x0: -1.1, z0: 1.35, lang: 1.5, breit: .8, gelaender: .9 } as const;
/** Lage auf der Glastafel, Anteile von links und von oben. Ein Schema, kein Lageplan: Die Linien zeigen, wer an wem hängt. */
export const STANDORTE = { wehr: [.186, .64], moor: [.47, .69], hauptwerk: [.576, .22] } as const;
export const TAFEL = { x: 0, y: 1.46, breit: 2.3, hoch: .94, z: -3.155 } as const;

export interface Raumteil { stoff: Raumstoff; form: THREE.BufferGeometry }
export interface Blick { auge: Punkt; ziel: Punkt; fov: number; schub: readonly [number, number] }
/** `schub` schiebt den Fluchtpunkt wie eine Fachkamera, die Senkrechten bleiben gerade. Kammer am Zielbild gemessen: 276 px je m an der Rückwand. */
export const BLICKE: Record<Raumname, Blick> = {
  huette: { auge: [-.1, 1.62, -2.35], ziel: [.3, .78, 1.75], fov: 62, schub: [0, 0] },
  vorraum: { auge: [-.42, 1.5, 1.32], ziel: [-1.16, 1.12, .2], fov: 66, schub: [0, 0] },
  kammer: { auge: [-.98, 1.2, .06], ziel: [-.98, 1.2, -3], fov: 60, schub: [.17, .17] },
};

/** Wo die Kamera an einem Übergang herkommt oder hinfährt, je Raum und Nachbar. Augenhöhe 1,5 bis 1,75 m, Weg in Gehrichtung, höchstens gut 2 m. */
export const SCHWELLEN: Record<Raumname, Partial<Record<Raumname | 'draussen', Pick<Blick, 'auge' | 'ziel'>>>> = {
  huette: { draussen: { auge: [1.45, 1.62, -1.7], ziel: [-1.2, 1.2, -1.2] }, vorraum: { auge: [-.62, 1.55, -.75], ziel: [-.4, -.7, 1.7] } },
  vorraum: { huette: { auge: [.62, 1.75, 1.55], ziel: [-.7, .7, .7] }, kammer: { auge: [-1.1, 1.45, .8], ziel: [-1.25, 1.2, -.4] } },
  kammer: { vorraum: { auge: [-1.2, 1.32, .55], ziel: [-1.2, 1.32, -3] } },
};
/** Dauer eines Übergangs in s: hinaus und hinein. Flo über die Leitung, 31.12.2026: höchstens rund eine Sekunde. */
export const FAHRT = { aus: .30, ein: .32 } as const;

class Raumbau {
  readonly teile = new Map<Raumstoff, THREE.BufferGeometry[]>();
  lage = new THREE.Matrix4();
  readonly zufall: () => number;
  constructor(saat: number) { this.zufall = mulberry(saat); }
  form(stoff: Raumstoff, g: THREE.BufferGeometry, ton = stoff === 'schwarz' ? '#131516' : '#ffffff', eigen = false) {
    const t = g.index ? g.toNonIndexed() : g; t.applyMatrix4(this.lage);
    const p = t.attributes.position!, n = t.attributes.normal!, c = new THREE.Color(ton), farbe = new Float32Array(3 * p.count), uv = new Float32Array(2 * p.count);
    for (let i = 0; i < p.count; i++) { c.toArray(farbe, 3 * i); const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y > x && y > z) { uv[2 * i] = p.getX(i); uv[2 * i + 1] = p.getZ(i); } else { uv[2 * i] = x > z ? p.getZ(i) : p.getX(i); uv[2 * i + 1] = p.getY(i); } }
    t.setAttribute('color', new THREE.BufferAttribute(farbe, 3)); if (!eigen) t.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const k of Object.keys(t.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) t.deleteAttribute(k);
    if (!this.teile.has(stoff)) this.teile.set(stoff, []); this.teile.get(stoff)!.push(t);
  }
  /** Quader zwischen zwei Ecken. */
  quader(stoff: Raumstoff, [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], ton?: string) {
    this.form(stoff, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ton);
  }
  stange(stoff: Raumstoff, a: Punkt, b: Punkt, r: number, ton?: string, n = 8, r1 = r) {
    const v = new THREE.Vector3(...a), w = new THREE.Vector3(...b), d = w.clone().sub(v), g = new THREE.CylinderGeometry(r1, r, d.length(), n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(...v.add(w).multiplyScalar(.5).toArray()); this.form(stoff, g, ton);
  }
  zug(stoff: Raumstoff, punkte: readonly Punkt[], r: number, ton?: string, je = 7) {
    this.form(stoff, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p))), je * (punkte.length - 1), r, 5), ton);
  }
  /** Fläche mit Bild: links unten, Breite, Höhe. */
  bild(stoff: Raumstoff, mitte: Punkt, breit: number, hoch: number, dreh = 0, neig = 0) {
    this.form(stoff, new THREE.PlaneGeometry(breit, hoch).rotateX(neig).rotateY(dreh).translate(...mitte), '#ffffff', true);
  }
  mit(lage: THREE.Matrix4, tu: () => void) { const alt = this.lage; this.lage = alt.clone().multiply(lage); tu(); this.lage = alt; }
  *schluss(): Generator<void, Raumteil[]> { const r: Raumteil[] = []; for (const [stoff, g] of this.teile) { const form = mergeGeometries(g)!; for (const x of g) x.dispose(); form.computeBoundingBox(); r.push({ stoff, form }); yield; } return r; }
  fertig(): Raumteil[] { return amStueck(this.schluss()); }
}

const m4 = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

/** Wand mit einer Öffnung in x, sonst voll. */
function trennwand(b: Raumbau, z: readonly [number, number]) {
  const { halb, hoch, tuer } = KAMMER, l = tuer.x - tuer.breit / 2, r = tuer.x + tuer.breit / 2;
  b.quader('beton', [-halb, l], [0, hoch], z); b.quader('beton', [r, halb], [0, hoch], z); b.quader('beton', [l, r], [tuer.hoch, hoch], z);
}

/** Stahltür: glattes graues Blatt, 5 cm, blaue Welle in Augenhöhe, Drücker am freien Rand. Ursprung am Band, Blatt nach +x, Außenseite +z. */
function stahltuer(b: Raumbau) {
  const { breit, hoch } = KAMMER.tuer, w = breit - .02;
  b.quader('blech', [.01, w], [.012, hoch - .015], [-.05, 0]); for (const [x, y] of [[[.01, .022], [.02, hoch - .03]], [[w - .012, w], [.02, hoch - .03]]] as const) b.quader('rost', x, y, [-.051, .0012], '#5a3a26');
  for (const [y, h] of [[.012, .05], [.3, .012]] as const) b.quader('rost', [.02, w - .01], [y, y + h], [.0002, .0014], '#6a4630');
  b.bild('welle', [w * .46, 1.5, .0025], .34, .255);
  // Schmales Schild mit Drücker, darunter der Zylinder.
  b.quader('chrom', [w - .085, w - .045], [.9, 1.16], [0, .007]); b.stange('chrom', [w - .065, 1.07, 0], [w - .065, 1.07, .055], .01); b.stange('chrom', [w - .058, 1.07, .055], [w - .19, 1.065, .055], .0095); b.stange('schwarz', [w - .065, .95, .004], [w - .065, .95, .011], .009);
  for (const y of [.25, 1.68]) b.stange('chrom', [.004, y, .008], [.004, y + .11, .008], .009);
}

function vorraumhuelle(b: Raumbau) {
  const { halb, hoch, wand, vorraum } = KAMMER, z1 = wand + vorraum;
  b.quader('beton', [-halb - .1, -halb], [0, hoch], [wand, z1]); b.quader('beton', [halb, halb + .1], [0, hoch], [wand, z1]); b.quader('beton', [-halb, halb], [0, hoch], [z1, z1 + .1]);
}

export const baueVorraum = (): Raumteil[] => amStueck(vorraumschritte());
/** Dieselbe Rechnung in Schritten, für `inHaeppchen`. */
export function* vorraumschritte(): Generator<void, Raumteil[]> {
  const b = new Raumbau(1808), { halb, hoch, wand, vorraum, tuer } = KAMMER, S = STIEGE, l = tuer.x - tuer.breit / 2, r = tuer.x + tuer.breit / 2;
  vorraumhuelle(b); trennwand(b, [0, wand]);
  b.quader('epoxid', [-halb, halb], [-.05, 0], [0, wand + vorraum], '#8d8f8b');
  yield;
  // Decke mit der Öffnung zur Hütte.
  const x1 = S.x0 + S.lang, z1 = S.z0 + S.breit; b.quader('beton', [-halb, halb], [hoch, hoch + .2], [0, S.z0]); b.quader('beton', [-halb, S.x0], [hoch, hoch + .2], [S.z0, z1]); b.quader('beton', [x1, halb], [hoch, hoch + .2], [S.z0, z1]);
  yield;
  // Zarge und geschlossenes Blatt.
  for (const [a, c, y0, y1] of [[l - .05, l + .012, 0, tuer.hoch + .05], [r - .012, r + .05, 0, tuer.hoch + .05], [l, r, tuer.hoch - .012, tuer.hoch + .05]] as const) b.quader('blech', [a, c], [y0, y1], [wand - .12, wand + .018], '#8b908e');
  b.mit(m4(l + .01, .004, wand - .004), () => stahltuer(b));
  yield;
  // Lesegerät mit blauem Ring neben dem Drücker, das Kabel im Rohr zur Decke.
  b.quader('kunst', [r + .11, r + .19], [1.0, 1.22], [wand, wand + .032], '#17191b'); b.bild('ring', [r + .15, 1.13, wand + .0335], .05, .05); b.stange('stahl', [r + .15, 1.22, wand + .014], [r + .15, hoch, wand + .014], .01, '#7a7d7c');
  yield;
  // Leitungen an der Decke, eine tote Leuchte, Rinnsal und Schutt am Wandfuss.
  for (const [dx, t] of [[0, '#2a4f78'], [.03, '#1b1d1e'], [.055, '#2a4f78']] as const) b.zug('leitung', [[-halb, hoch - .05, wand + .08 + dx], [-.6, hoch - .06 - dx * .4, wand + .08 + dx], [.3, hoch - .05, wand + .09 + dx], [halb, hoch - .06, wand + .08 + dx]], .008, t);
  b.quader('aus', [-1.5, -.6], [hoch - .055, hoch - .01], [.72, .83]); b.quader('blech', [-1.52, -.58], [hoch - .012, hoch], [.7, .85], '#77797a');
  schutt(b, 46, [-halb + .03, -halb + .3], [wand + .05, 1.9]); schutt(b, 40, [r + .15, halb - .1], [wand + .03, wand + .22]);
  b.bild('naesse', [r + .72, hoch / 2, wand + .004], 1.3, hoch); b.bild('naesse', [-halb + .004, hoch / 2, 1.1], 1.9, hoch, Math.PI / 2);
  stiege(b, 0); yield; return yield* b.schluss();
}

/** Steile Stahltreppe, Austritt im Osten, unten zum See hin. `y0`: Boden des Vorraums im Bild. */
function stiege(b: Raumbau, y0: number) {
  const S = STIEGE, oben = y0 + S.stufen * S.hoehe, zi = [S.z0 + .05, S.z0 + S.breit - .05] as const, lauf = (S.stufen - 1) * S.auftritt;
  for (let i = 1; i < S.stufen; i++) { const y = oben - i * S.hoehe, x = S.x0 + (i - 1) * S.auftritt; b.quader('stahl', [x, x + .17], [y - .03, y], [zi[0], zi[1]], '#6b6a66'); b.quader('rost', [x, x + .012], [y - .031, y + .002], [zi[0], zi[1]], '#4d3324'); for (let k = 1; k < 6; k++) b.quader('schwarz', [x + .02 + .025 * k - .004, x + .02 + .025 * k + .004], [y - .001, y + .0015], [zi[0] + .03, zi[1] - .03], '#1c1c1b'); }
  for (const z of zi) { const g = new THREE.BoxGeometry(Math.hypot(lauf, S.stufen * S.hoehe) + .05, .16, .012), w = Math.atan2(-S.stufen * S.hoehe, lauf); g.rotateZ(w).translate(S.x0 + lauf / 2 + .08, y0 + S.stufen * S.hoehe / 2 - .02, z); b.form('stahl', g, '#5c5b57');
    // Handlauf beidseitig, 90 cm über der Vorderkante, oben in die Waagerechte geführt.
    const h = S.gelaender; b.zug('stahl', [[S.x0 - .12, oben + h, z], [S.x0 + .02, oben + h - .02, z], [S.x0 + lauf * .5, y0 + S.stufen * S.hoehe / 2 + h, z], [S.x0 + lauf + .1, y0 + h + .02, z]], .017, '#6d6b66'); for (const t of [.08, .5, .94]) b.stange('stahl', [S.x0 + lauf * t + .06, oben - S.stufen * S.hoehe * t - .05, z], [S.x0 + lauf * t + .06, oben - S.stufen * S.hoehe * t + h - .06, z], .013, '#625f5a'); }
}

function schutt(b: Raumbau, n: number, x: readonly [number, number], z: readonly [number, number], y = 0) {
  for (let i = 0; i < n; i++) { const r = .006 + .022 * b.zufall() ** 2, g = new THREE.IcosahedronGeometry(r, 0).scale(1 + b.zufall(), .35 + .4 * b.zufall(), 1).rotateY(6 * b.zufall()).translate(x[0] + (x[1] - x[0]) * b.zufall(), y + r * .3, z[0] + (z[1] - z[0]) * b.zufall()); b.form('schutt', g, ['#5d5a53', '#77736a', '#48453f'][i % 3]); }
}

/** Hütte innen, gesehen von der Außentür: Anzeige von 2026, Bodenöffnung mit Geländer, Stahltreppe. Kein eigenes Zielbild. */
export interface Huettenplan { sued: number; traufe: number; boden: number; fenster: Offen; hinterfenster: Offen; tuer: Offen; anzeige: { ab: number; z: number; y: number; breit: number; hoch: number } }
export const baueHuettenraum = (plan: Huettenplan): Raumteil[] => amStueck(huettenschritte(plan));
export function* huettenschritte(plan: Huettenplan): Generator<void, Raumteil[]> {
  const b = new Raumbau(1786), S = STIEGE, x0 = -1.8, x1 = 2, z1 = 2.2, z0 = 844.1 - plan.sued, h = plan.traufe - plan.boden, X = (ab: number) => .2 - ab, Z = (z: number) => 844.1 - z, sx = S.x0 + S.lang, sz = S.z0 + S.breit, tief = -S.stufen * S.hoehe;
  yield;
  // Boden um die Öffnung, der Schacht darunter.
  const boden = (x: readonly [number, number], z: readonly [number, number]) => b.quader('beton', x, [-.2, 0], z, '#8a867c');
  boden([x0, x1], [z0, S.z0]); boden([x0, S.x0], [S.z0, z1]); boden([sx, x1], [S.z0, z1]); boden([S.x0, sx], [sz, z1]);
  b.quader('beton', [x0, x1], [tief, -.2], [z1, z1 + .1], '#77756e'); b.quader('beton', [x1 - .1, x1], [tief, -.2], [.2, z1], '#6d6b65'); b.quader('epoxid', [x0, x1], [tief - .05, tief], [.2, z1], '#7f817d'); b.quader('beton', [x0, x1], [tief, -.2], [.1, .2], '#66645e');
  const wand = (x: readonly [number, number], offen: readonly Offen[]) => { let z = z1; for (const o of [...offen].sort((p, q) => p.z - q.z)) { const a = Z(o.z) + o.breit / 2, c = Z(o.z) - o.breit / 2, u = o.unten - plan.boden; b.quader('putz', x, [0, h], [a, z]); if (u > .02) b.quader('putz', x, [0, u], [c, a]); b.quader('putz', x, [u + o.hoch, h], [c, a]); z = c; } b.quader('putz', x, [0, h], [z0, z]); };
  wand([x1, x1 + .3], [plan.fenster, plan.tuer]); wand([x0 - .3, x0], [plan.hinterfenster]); b.quader('putz', [x0 - .3, x1 + .3], [0, h], [z1, z1 + .3]); b.quader('putz', [x0 - .3, x1 + .3], [0, h], [z0 - .3, z0]);
  yield;
  // Balkendecke mit Schalung.
  for (let z = z0; z < z1; z += .19) b.quader('holz', [x0, x1], [h, h + .025], [z, Math.min(z + .183, z1)], ['#4a4036', '#554a3e', '#41382f'][Math.floor(3 * b.zufall())]); for (let z = z0 + .5; z < z1; z += 1.05) b.quader('holz', [x0, x1], [h - .14, h], [z - .06, z + .06], '#3f352b');
  for (const [o, x, sp, re] of [[plan.fenster, x1 + .16, 3, 4], [plan.hinterfenster, x0 - .16, 2, 3]] as const) { const u = o.unten - plan.boden, z = Z(o.z), l = z - o.breit / 2, q = z + o.breit / 2; // Vier Meter hinter der Scheibe hängt der gemalte Ausblick, der Horizont auf Augenhöhe. So wandert er bei der Fahrt mit.
    b.bild(x > 0 ? 'see' : 'hang', [x + Math.sign(x) * 4, 1.62, z + 1.5], 14, 7, x > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (const [y0, y1, a, c] of [[u, u + .06, l, q], [u + o.hoch - .06, u + o.hoch, l, q], [u, u + o.hoch, l, l + .06], [u, u + o.hoch, q - .06, q]] as const) b.quader('holz', [x - .035, x + .035], [y0, y1], [a, c], '#5b5f58'); for (let i = 1; i < sp; i++) b.quader('holz', [x - .013, x + .013], [u, u + o.hoch], [l + o.breit * i / sp - .015, l + o.breit * i / sp + .015], '#5b5f58'); for (let i = 1; i < re; i++) b.quader('holz', [x - .013, x + .013], [u + o.hoch * i / re - .013, u + o.hoch * i / re + .013], [l, q], '#5b5f58'); }
  yield;
  // Schaltschrank und Bildschirm von hinten, der Kabelkanal zur Rückwand.
  { const a = plan.anzeige, xv = X(a.ab), z = Z(a.z), y0 = a.y - plan.boden - a.hoch / 2, y1 = y0 + a.hoch, oben = y0 - .07; b.quader('blech', [xv - .43, xv - .03], [.1, oben], [z - a.breit / 2 - .02, z + a.breit / 2 + .02], '#7f847f'); b.quader('schwarz', [xv - .41, xv - .06], [0, .1], [z - a.breit / 2, z + a.breit / 2]);
    b.quader('kunst', [xv - .055, xv - .006], [y0 - .018, y1 + .018], [z - a.breit / 2 - .018, z + a.breit / 2 + .018], '#1b1e1e'); b.quader('kunst', [xv - .1, xv - .055], [oben, (y0 + y1) / 2 + .08], [z - .05, z + .05], '#202423'); for (let i = 0; i < 7; i++) b.quader('schwarz', [xv - .0562, xv - .0545], [y0 + .05 + i * .02, y0 + .058 + i * .02], [z - .25, z - .08]);
    const u = z - a.breit / 2; b.quader('blech', [x0, xv - .43], [.12, .2], [u, u + .12], '#8b908a'); b.quader('blech', [x0, x0 + .06], [.12, h - .04], [u, u + .12], '#8b908a'); b.zug('leitung', [[x0 + .07, h - .3, u + .05], [x0 + .2, h - .62, u + .02], [x0 + .08, h - .9, u + .06]], .009, '#17191a'); b.zug('leitung', [[xv - .07, (y0 + y1) / 2, z + .06], [xv - .16, oben + .03, z + .13], [xv - .28, oben + .005, z + .16]], .007, '#17191a'); }
  yield;
  // Geländer 90 cm an Süd- und Westkante, offen nach Osten zum Austritt.
  { const g = S.gelaender, a = S.z0 - .03, w = sx + .03, ecken: Punkt[] = [[S.x0, 0, a], [S.x0 + S.lang / 2, 0, a], [w, 0, a], [w, 0, S.z0 + S.breit / 2], [w, 0, sz]]; for (const [x, , z] of ecken) { b.stange('stahl', [x, 0, z], [x, g, z], .019, '#6d6a64'); b.quader('stahl', [x - .045, x + .045], [0, .008], [z - .045, z + .045], '#5e5b55'); }
    for (const [y, r] of [[g, .021], [g * .5, .015]] as const) { b.stange('stahl', [S.x0, y, a], [w, y, a], r, '#706d67'); b.stange('stahl', [w, y, a], [w, y, sz], r, '#706d67'); } b.quader('stahl', [S.x0, w], [0, .1], [a - .004, a + .004], '#64605a'); b.quader('stahl', [w - .004, w + .004], [0, .1], [a, sz], '#64605a'); for (const [x, z] of [[[S.x0, sx], [S.z0, S.z0 + .04]], [[S.x0, sx], [sz - .04, sz]], [[S.x0, S.x0 + .04], [S.z0, sz]], [[sx - .04, sx], [S.z0, sz]]] as const) b.quader('rost', x, [-.05, .004], z, '#5f4534'); }
  b.mit(m4(0, tief, 0), () => stiege(b, 0));
  schutt(b, 70, [x0 + .05, x1 - .1], [z0 + .1, 1.2]); schutt(b, 50, [x0 + .02, x0 + .3], [-.4, .9]); for (const [x, z, br] of [[-1.72, -1.4, 1.5], [x1 - .004, -.6, 1.1]] as const) b.bild('naesse', [x < 0 ? x0 + .004 : x, h / 2, z], br, h, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  yield; return yield* b.schluss();
}
export interface Offen { z: number; breit: number; unten: number; hoch: number }

export const baueKammer = (): Raumteil[] => amStueck(kammerschritte());
export function* kammerschritte(): Generator<void, Raumteil[]> {
  const b = new Raumbau(18080), { halb, tief, hoch, tuer } = KAMMER, zr = -tief, T = TAFEL;
  b.quader('beton', [-halb, halb], [0, hoch], [zr - .1, zr]); b.quader('beton', [-halb - .1, -halb], [0, hoch], [zr, 0]); b.quader('beton', [halb, halb + .1], [0, hoch], [zr, 0]); b.quader('beton', [-halb, halb], [hoch, hoch + .1], [zr, 0], '#8f8d86'); trennwand(b, [0, KAMMER.wand]);
  yield;
  // Hellgraue Wandplatten bis 89 cm, Stoßfugen, eine lose rechts.
  for (let i = 0; i < 3; i++) b.quader('platte', [-halb + 1.2 * i + .004, -halb + 1.2 * (i + 1) - .004], [.03, .89], [zr, zr + .012], ['#b4b5b0', '#aeb0ab', '#a7a9a4'][i]);
  b.quader('platte', [halb - .012, halb], [.03, .89], [zr + .02, zr + 1.18], '#8f8f86'); b.mit(m4(halb - .012, .03, zr + 1.2, 0, 0, .045), () => b.quader('platte', [-.012, 0], [0, .86], [0, 1.06], '#a9aba6')); b.quader('platte', [halb - .012, halb], [.03, .89], [zr + 2.3, -.02], '#b0b2ad');
  yield;
  // Rinne mit Schlitzrost im Boden, 1,17 m rechts der Mitte.
  { const x = 1.17; b.quader('stahl', [x - .065, x + .065], [-.004, .003], [zr + .55, -.02], '#4a4b49'); for (let z = zr + .58; z < -.06; z += .032) b.quader('schwarz', [x - .045, x + .045], [.002, .0042], [z, z + .015], '#070808'); }
  yield;
  // Gitterrinne aus Draht unter der Decke, an der Rückwand und rechts weiter, mit blauen Netzwerkkabeln.
  const rinne = (von: Punkt, bis: Punkt, quer: Punkt) => { const v = (t: number, q: number, y: number): Punkt => [von[0] + (bis[0] - von[0]) * t + quer[0] * q, von[1] + y, von[2] + (bis[2] - von[2]) * t + quer[2] * q], lang = Math.hypot(bis[0] - von[0], bis[2] - von[2]);
    for (const [q, y] of [[0, 0], [.1, 0], [.2, 0], [0, .06], [.2, .06]] as const) b.stange('stahl', v(0, q, y), v(1, q, y), .0028, '#8a8d8c', 4); for (let s = 0; s <= lang; s += .1) { const t = s / lang; b.stange('stahl', v(t, 0, 0), v(t, .2, 0), .0025, '#858887', 4); for (const q of [0, .2]) b.stange('stahl', v(t, q, 0), v(t, q, .062), .0025, '#858887', 4); }
    for (let k = 0; k < 9; k++) { const q = .02 + .16 * b.zufall(), y = .008 + .03 * b.zufall(); b.zug('leitung', [0, .25, .5, .75, 1].map(t => v(t, q + .03 * (b.zufall() - .5), y + .012 * b.zufall())), .0045, k % 4 === 3 ? '#1a1c1d' : k % 2 ? '#2c5688' : '#23466f', 6); }
    for (let s = .35; s < lang; s += 1.05) { const t = s / lang; b.quader('stahl', [v(t, .1, 0)[0] - .012, v(t, .1, 0)[0] + .012], [von[1] - .004, hoch], [v(t, .1, 0)[2] - .012, v(t, .1, 0)[2] + .012], '#6f7271'); } };
  const yr = 1.945; rinne([-halb, yr, zr + .06], [halb, yr, zr + .06], [0, 0, 1]); rinne([halb - .06, yr, zr + .28], [halb - .06, yr, -.05], [-1, 0, 0]);
  for (const [x, t, br] of [[-.55, .16, .34], [.62, .13, .3], [1.2, .2, .26], [.95, .42, .1]] as const) b.zug('leitung', [[x, yr + .01, zr + .24], [x + br * .3, yr - t * .8, zr + .25], [x + br * .65, yr - t, zr + .24], [x + br, yr + .01, zr + .22]], .007, '#141617'); b.zug('leitung', [[1.3, yr, zr + .24], [1.34, yr - .3, zr + .22], [1.31, yr - .62, zr + .23]], .006, '#141617'); b.zug('leitung', [[.5, hoch, zr + .9], [.52, hoch - .2, zr + .92], [.6, hoch - .3, zr + .8], [.58, yr + .02, zr + .3]], .006, '#141617');
  yield;
  // Tote LED-Leiste.
  b.quader('blech', [-.65, .72], [hoch - .03, hoch], [zr + .92, zr + 1.03], '#7c7f80'); b.quader('aus', [-.64, .71], [hoch - .062, hoch - .03], [zr + .93, zr + 1.02]);
  yield;
  // Große Glastafel vor dem Beton, 4 cm stark.
  b.quader('schwarz', [T.x - T.breit / 2 - .018, T.x + T.breit / 2 + .018], [T.y - T.hoch / 2 - .018, T.y + T.hoch / 2 + .018], [zr, T.z - .002], '#0c0e10'); b.bild('tafel', [T.x, T.y, T.z], T.breit, T.hoch);
  leitpult(b, zr); yield; netzschrank(b, zr); yield; netzstuhl(b); yield; schleier(b, zr);
  yield;
  // Offene Stahltür, 65 Grad nach innen, rechts daneben gemessen: Blattende am linken Bildrand.
  const l = tuer.x - tuer.breit / 2; b.mit(m4(l + .01, .004, -.004, 0, 67 * Math.PI / 180), () => stahltuer(b));
  b.bild('naesse', [halb - .014, hoch / 2 + .3, -1.6], 3.1, hoch - .55, -Math.PI / 2); b.bild('naesse', [-.2, 1.5, zr + .003], 3.2, 1.2);
  schutt(b, 70, [halb - .4, halb - .02], [zr + .05, -.4]); schutt(b, 60, [-halb + .02, -1.05], [-2.55, -1.1]); schutt(b, 40, [-1.1, 1.2], [zr + .02, zr + .35]);
  yield; return yield* b.schluss();
}

/** Schreibtisch 2,1 × 0,7 m, 74 cm hoch, mit zwei Bildschirmen, Tastatur, Maus, Funkgerät und Becher. */
function leitpult(b: Raumbau, zr: number) {
  const x0 = -1.17, x1 = .93, z0 = zr + .06, z1 = z0 + .7, y = .74, hell = '#b3b1aa';
  b.quader('platte', [x0, x1], [y - .028, y], [z0, z1], hell); b.quader('holz', [x0 + .9, x1 - .12], [y - .034, y - .02], [z1 - .012, z1 + .002], '#6b5644');
  for (let i = 0; i < 26; i++) { const x = .1 + .75 * b.zufall(), g = new THREE.CircleGeometry(.02 + .05 * b.zufall(), 6).rotateX(-Math.PI / 2 + .5 * b.zufall()).rotateY(6 * b.zufall()).translate(x, y - .012 + .01 * b.zufall(), z1 - .02 + .03 * b.zufall()); b.form('holz', g, ['#8a7763', '#a99c88', '#5a4838'][i % 3]); }
  // Rollcontainer links, Stahlfuß rechts.
  b.quader('blech', [x0 + .03, x0 + .47], [.03, y - .03], [z0 + .05, z1 - .04], '#a9aaa6'); for (let i = 0; i < 3; i++) { const u = .05 + i * .22; b.quader('blech', [x0 + .035, x0 + .465], [u, u + .208], [z1 - .04, z1 - .024], '#b2b3af'); b.quader('chrom', [x0 + .17, x0 + .33], [u + .15, u + .162], [z1 - .024, z1 - .006]); }
  b.quader('blech', [x1 - .1, x1 - .04], [.03, y - .03], [z0 + .3, z0 + .38], '#9a9c99'); b.quader('blech', [x1 - .11, x1 - .03], [0, .03], [z0 + .02, z1 - .01], '#9a9c99'); b.quader('blech', [x0 + .47, x1 - .1], [y - .09, y - .03], [z0 + .3, z0 + .34], '#8e908d');
  // Zwei 24-Zoll-Schirme an einem Arm, links gesprungen, rechts glimmend.
  b.quader('schwarz', [-.075, .035], [y, y + .02], [z0 + .12, z0 + .24]); b.stange('kunst', [-.02, y, z0 + .18], [-.02, y + .3, z0 + .18], .016, '#202223');
  for (const [x, d, s] of [[-.31, .1, 'riss'], [.29, -.06, 'schirm']] as const) { b.stange('kunst', [-.02, y + .24, z0 + .18], [x, y + .27, z0 + .2], .013, '#202223'); b.mit(m4(x, y + .285, z0 + .25, -.03, d), () => { b.quader('kunst', [-.275, .275], [-.165, .165], [-.03, 0], '#141617'); b.bild(s, [0, .004, .0012], .53, .3); }); }
  // Tastatur mit Tasten, Maus, Funkgerät in der Ladeschale, Thermobecher.
  b.mit(m4(-.16, y, z1 - .19, .03), () => { b.quader('kunst', [-.225, .225], [0, .016], [-.065, .065], '#1d1f20'); for (let r = 0; r < 5; r++) for (let k = 0; k < 17; k++) b.quader('kunst', [-.216 + k * .0254, -.194 + k * .0254], [.016, .0225], [-.056 + r * .023, -.037 + r * .023], b.zufall() < .3 ? '#4b4944' : '#33342f'); });
  b.form('kunst', new THREE.SphereGeometry(1, 14, 8).scale(.032, .02, .055).rotateY(.35).translate(.29, y + .014, z1 - .2), '#26282a');
  b.quader('kunst', [.58, .68], [y, y + .045], [z1 - .33, z1 - .23], '#1a1c1d'); b.quader('kunst', [.6, .66], [y + .03, y + .16], [z1 - .3, z1 - .262], '#202324'); b.stange('kunst', [.643, y + .16, z1 - .28], [.643, y + .29, z1 - .28], .0055, '#131515', 6, .003); b.quader('chrom', [.607, .653], [y + .115, y + .14], [z1 - .262, z1 - .26], '#4c5652'); for (let i = 0; i < 6; i++) b.quader('schwarz', [.609 + (i % 3) * .016, .62 + (i % 3) * .016], [y + .06 + Math.floor(i / 3) * .02, y + .071 + Math.floor(i / 3) * .02], [z1 - .262, z1 - .26]);
  b.stange('chrom', [-.76, y, z1 - .24], [-.76, y + .155, z1 - .24], .036, '#a4a5a2', 22, .041); b.stange('kunst', [-.76, y + .155, z1 - .24], [-.76, y + .185, z1 - .24], .043, '#1a1b1c', 22, .04);
  for (let i = 0; i < 60; i++) { const x = -1.12 + 2 * b.zufall() ** 1.4, g = new THREE.CircleGeometry(.006 + .02 * b.zufall() ** 2, 5).rotateX(-Math.PI / 2).rotateY(6 * b.zufall()).translate(x, y + .002 + .003 * b.zufall(), z0 + .3 + .38 * b.zufall()); b.form('schutt', g, ['#8d877b', '#6b655b', '#a39d90'][i % 3]); }
  b.zug('leitung', [[.2, y - .03, z0 + .1], [.22, .4, z0 + .06], [.3, .15, z0 + .1], [.7, .012, z0 + .4], [1.0, .01, z0 + .55]], .006, '#131516'); b.zug('leitung', [[.26, y - .03, z0 + .1], [.27, .35, z0 + .08], [.42, .1, z0 + .12], [.78, .012, z0 + .5], [1.05, .01, z0 + .7]], .006, '#131516'); b.zug('leitung', [[-.55, y - .03, z0 + .1], [-.57, .42, z0 + .06], [-.62, .2, z0 + .1]], .006, '#131516'); b.quader('kunst', [.16, .29], [.42, .52], [zr + .012, zr + .05], '#2a2d2e');
}

/** Offener Netzwerkschrank links hinten, 60 × 60 × 190 cm, die Tür zum Betrachter aufgeschlagen. */
function netzschrank(b: Raumbau, zr: number) {
  const x0 = -1.785, x1 = -1.185, z0 = zr + .02, z1 = z0 + .6, h = 1.9, f = '#a7a8a4';
  b.quader('blech', [x0, x0 + .02], [.03, h], [z0, z1], f); b.quader('blech', [x1 - .02, x1], [.03, h], [z0, z1], f); b.quader('blech', [x0, x1], [h - .02, h], [z0, z1], f); b.quader('blech', [x0, x1], [0, .07], [z0, z1], '#8d8f8b'); b.quader('schwarz', [x0, x1], [.03, h], [z0, z0 + .01], '#101213'); for (const x of [x0 + .02, x1 - .055]) b.quader('stahl', [x, x + .035], [.07, h - .02], [z1 - .09, z1 - .06], '#6f7270');
  for (const x of [x0 + .037, x1 - .037]) for (let y = .12; y < h - .05; y += .05) b.quader('schwarz', [x - .006, x + .006], [y, y + .012], [z1 - .061, z1 - .0585], '#0a0b0b');
  for (const [u, dick, ton] of [[1.52, .088, '#5e6262'], [1.36, .088, '#6b6f6f'], [1.12, .044, '#4d5151'], [.72, .088, '#65696a'], [.44, .044, '#565a5a'], [.24, .03, '#777a79']] as const) { b.quader('blech', [x0 + .055, x1 - .055], [u, u + dick], [z0 + .1, z1 - .055], ton); for (let i = 0; i < 12; i++) b.quader('schwarz', [x0 + .09 + i * .034, x0 + .112 + i * .034], [u + dick * .28, u + dick * .62], [z1 - .056, z1 - .0535], '#0c0e0e'); }
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) b.quader('diode', [x0 + .185 + i * .022, x0 + .195 + i * .022], [1.553 + j * .02, 1.563 + j * .02], [z1 - .0535, z1 - .05]);
  for (let k = 0; k < 9; k++) { const u = [1.55, 1.4, 1.14, .76][k % 4]!, x = x0 + .1 + .36 * b.zufall(), t = .25 + .5 * b.zufall(); b.zug('leitung', [[x, u, z1 - .052], [x + .02, u - .06, z1 + .01], [x + .07 * (b.zufall() - .3), u - t, z1 + .035 + .04 * b.zufall()], [x + .16 * b.zufall(), u - t * .55, z1 + .02], [x0 + .12 + .36 * b.zufall(), Math.max(.3, u - .3), z1 - .052]], .0036, k % 4 === 2 ? '#191b1c' : '#2f62a0'); }
  b.mit(m4(x1, 0, z1, 0, -98 * Math.PI / 180), () => { b.quader('blech', [-.6, 0], [.07, h - .01], [-.018, 0], '#b1b2ae'); b.quader('blech', [-.57, -.03], [.1, h - .04], [0, .004], '#a1a29e'); b.quader('kunst', [-.585, -.555], [.95, 1.07], [-.03, -.018], '#2a2c2c'); });
  for (let i = 0; i < 50; i++) { const g = new THREE.CircleGeometry(.015 + .03 * b.zufall(), 5).rotateX(-1.2 - .6 * b.zufall()).rotateY(6 * b.zufall()).translate(x0 + .08 + .44 * b.zufall(), .075 + .05 * b.zufall() ** 2, z1 - .35 + .3 * b.zufall()); b.form('schutt', g, ['#8b8578', '#6d675c', '#a19a8c'][i % 3]); }
}

/** Umgekippter Netzstuhl: aufrecht gebaut, dann auf die Seite gelegt und auf den Boden gesetzt. */
function netzstuhl(b: Raumbau) {
  const s = new Raumbau(77), g = '#1f2122';
  for (let i = 0; i < 5; i++) { const w = i * 2 * Math.PI / 5 + .2, c = Math.cos(w), t = Math.sin(w); s.stange('kunst', [.03 * c, .115, .03 * t], [.31 * c, .085, .31 * t], .024, g, 8, .015); s.stange('kunst', [.31 * c - .022 * t, .032, .31 * t + .022 * c], [.31 * c + .022 * t, .032, .31 * t - .022 * c], .032, '#141516', 14); s.stange('kunst', [.31 * c, .03, .31 * t], [.31 * c, .085, .31 * t], .01, g); }
  s.stange('kunst', [0, .1, 0], [0, .26, 0], .03, g, 12); s.stange('chrom', [0, .26, 0], [0, .4, 0], .014, '#8c8d8b', 10); s.quader('kunst', [-.1, .1], [.39, .43], [-.13, .13], g);
  s.form('kunst', new THREE.SphereGeometry(1, 22, 12).scale(.25, .045, .24).translate(0, .47, .01), '#2b2c2d'); s.form('kunst', new THREE.CylinderGeometry(.247, .235, .03, 22).scale(1, 1, .96).translate(0, .45, .01), g);
  const bogen = (y: number): number => -.235 - .05 * Math.sin((y - .55) * 4.2), rand: Punkt[] = []; for (const [x, y] of [[-.13, .56], [-.21, .64], [-.225, .85], [-.21, 1.03], [-.15, 1.09], [0, 1.1], [.15, 1.09], [.21, 1.03], [.225, .85], [.21, .64], [.13, .56], [0, .54], [-.13, .56]] as const) rand.push([x, y, bogen(y)]);
  s.zug('kunst', rand, .013, g, 5); s.zug('kunst', [[0, .41, -.1], [0, .42, -.23], [0, .55, -.27], [0, .74, -.3]], .018, g);
  const netz = new THREE.PlaneGeometry(.42, .52, 6, 8).translate(0, .82, 0), p = netz.attributes.position!; for (let i = 0; i < p.count; i++) p.setZ(i, bogen(p.getY(i)) + .012 * Math.cos(p.getX(i) * 7)); netz.computeVertexNormals(); s.form('gewebe', netz, '#ffffff', true);
  const teile = s.fertig(), lage = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.32, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2 - .07)).multiply(new THREE.Matrix4().makeRotationY(.35)); let unten = Infinity; for (const t of teile) { t.form.applyMatrix4(lage); t.form.computeBoundingBox(); unten = Math.min(unten, t.form.boundingBox!.min.y); }
  b.mit(m4(-.86, -unten, -1.96), () => { for (const t of teile) { const c = t.form.attributes.color!.clone(), stoff = t.stoff; b.form(stoff, t.form, '#ffffff', stoff === 'gewebe'); if (stoff !== 'gewebe') b.teile.get(stoff)!.at(-1)!.setAttribute('color', c); } });
}

/** Verrottetes Gewebe und Kalkfahnen in der nassen Ecke rechts. */
function schleier(b: Raumbau, zr: number) {
  for (const [x, y, z, br, h, d] of [[1.35, 1.72, zr + .42, .8, .62, -.35], [1.52, 1.8, zr + 1.05, .7, .5, -1.0], [1.62, 1.86, zr + 1.7, .6, .36, -1.35]] as const) b.bild('schleier', [x, y, z], br, h, d);
  // Was herunterfiel, liegt als Haufen in der Ecke: zerknitterte Lappen, unten breit, oben wenige.
  for (let i = 0; i < 90; i++) { const q = b.zufall() ** .7, w = b.zufall() * Math.PI / 2, hoch = .2 * (1 - q) * b.zufall(), r = .025 + .055 * b.zufall(), g = new THREE.CircleGeometry(r, 7), p = g.attributes.position!; for (let k = 1; k < p.count; k++) p.setZ(k, r * .7 * (b.zufall() - .5));
    g.rotateX(-Math.PI / 2 + 1.1 * (b.zufall() - .5)).rotateY(6 * b.zufall()).translate(KAMMER.halb - .03 - .52 * q * Math.sin(w), .012 + hoch, zr + .04 + .62 * q * Math.cos(w)); g.computeVertexNormals(); b.form('schutt', g, ['#8c8574', '#787263', '#9b9482', '#625d51'][i % 4]); }
}

/** Rechteck der Tafel im Bild, Anteile von links oben: für die Probe, dass kein Knopf die leuchtenden Punkte verdeckt. */
export function imBild(p: Punkt, raum: Raumname, seite: number): [number, number] {
  const { auge, fov, schub } = BLICKE[raum], t = Math.tan(fov * Math.PI / 360), d = auge[2] - p[2];
  return [.5 + (p[0] - auge[0]) / d / (2 * t * seite) - schub[0], .5 - (p[1] - auge[1]) / d / (2 * t) - schub[1]];
}
