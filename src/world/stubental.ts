/** D1646. Spielaufnahme für Fenster und Tor, gemalte Ersatzkulisse und Moorblick. */
import * as THREE from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';
import { MILBINGERKLAR_AN } from './echt.js';
import { heileStimmung, STIMMUNG } from './stimmung.js';
import { tageslicht, WOLKEN_VORGABE } from './tageslicht.js';
import { amStueck, inHaeppchen } from './stubenbau.js';
import { datei } from './stubendatei.js';
import { mulberry } from './wandschaden.js';

export function stubenlicht(zeit: number, tag: number, geheilt: boolean) {
  const klar = geheilt || ORTSPARAMETER.get('geheilt') === '1';
  const wahl = ORTSPARAMETER.get('stimmung');
  const basis = wahl && Object.hasOwn(STIMMUNG, wahl) ? STIMMUNG[wahl]
    : tageslicht(zeit, tag, (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString());
  const s = klar ? heileStimmung(basis) : basis;
  const decke = !klar && !MILBINGERKLAR_AN;
  const wolken = Math.max(decke ? .78 : .12, s.wolken ?? WOLKEN_VORGABE);
  const nacht = s.fenster ?? 0;
  // Belichtung für den Innenraum, Setzung. Fenster und Wangen fallen gemeinsam ins kühle Nachtlicht.
  const farbe = new THREE.Color(s.sonne).lerp(new THREE.Color(0xdce9f5), wolken * .6)
    .lerp(new THREE.Color(0x829ed4), nacht);
  return { s, wolken, nacht, farbe, licht: (1 - .68 * nacht) * (1 - .32 * wolken) };
}

/** Die Leitung erzeugt die optionale 2:1-Aufnahme mit tools/menueausblick.mjs.
 * Die Leinwand bleibt beim Laden stehen. Nacht als Farbfilter (Setzung),
 * da die einzelne Aufnahme keine eigene Uhr oder veränderliche Wolken hat.
 * Fehlt sie, holt ein aufgeschobenes `talbild` seine Malerei jetzt in Schritten nach. */
export async function ladeTalaufnahme(karte: THREE.CanvasTexture, nacht: number, signal: AbortSignal) {
  let bild: ImageBitmap;
  try {
    bild = await createImageBitmap(await (await datei('/material/dorf-menueausblick.webp', signal)).blob());
  } catch {
    // Noch nicht erzeugt, offline, ungültiges Bild oder Raum bereits geschlossen.
    return maleNach(karte, signal);
  }
  try {
    if (signal.aborted) return;
    if (bild.width !== 2 * bild.height) return await maleNach(karte, signal);
    AUFGESCHOBEN.delete(karte);
    const tafel: HTMLCanvasElement = karte.image;
    const ctx = tafel.getContext('2d')!;
    ctx.drawImage(bild, 0, 0, tafel.width, tafel.height);
    if (nacht > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = nacht;
      ctx.fillStyle = '#384560';
      ctx.fillRect(0, 0, tafel.width, tafel.height);
      ctx.restore();
    }
    karte.needsUpdate = true;
  } finally {
    bild.close();
  }
}

/** Angefangene Ersatzkulissen, die erst gemalt werden, wenn die Aufnahme ausbleibt. */
const AUFGESCHOBEN = new WeakMap<THREE.Texture, Generator<THREE.CanvasTexture, THREE.CanvasTexture>>();
async function maleNach(karte: THREE.CanvasTexture, signal: AbortSignal) {
  const malen = AUFGESCHOBEN.get(karte); AUFGESCHOBEN.delete(karte); if (!malen) return;
  if (signal.aborted) return;
  await inHaeppchen(malen, signal);
  if (!signal.aborted) karte.needsUpdate = true;
}

/** D1620. Mond am ruhenden Rastbild, durch das fehlende Wandbrett gesehen.
 * Setzungen: 0,52° Scheibendurchmesser, Leinwand 12 × 6 m bei z = −8 m.
 * Der Mond bleibt Teil der Ferne und wirft keinen Schatten auf den Stadel. */
export function moornacht(auge: THREE.Vector3, spalt: THREE.Vector3) {
  const weg = spalt.clone().sub(auge);
  const mitte = auge.clone().addScaledVector(weg, (-8 - auge.z) / weg.z);
  const radius = auge.distanceTo(mitte) * Math.tan(THREE.MathUtils.degToRad(.26));
  return talbild({ s: STIMMUNG.nacht, wolken: .26, nacht: 1, farbe: new THREE.Color(0x99baf2), licht: 0 },
    true, { x: mitte.x, y: mitte.y, radius });
}

/** Bildwinkel ca. 53°. Ferne Grate, Schneefelder, Waldstaffeln, Kirche und Wiesen.
 * Dunst und Wolken liegen vor den Gipfeln, die nahe Waldkante bleibt dunkel.
 *
 * Ganz gemalt kostet die Kulisse rund eine halbe Sekunde am Stück, und die Aufnahme deckt sie danach zu. `aufschub` malt darum nur den
 * Himmel und überlässt den Rest `ladeTalaufnahme`. Nur für Räume, die verborgen entstehen: Bis dahin fehlen die Berge. */
export function talbild(licht: ReturnType<typeof stubenlicht>, moor: boolean, mond?: { x: number; y: number; radius: number }, aufschub = false) {
  const malen = talschritte(licht, moor, mond); if (!aufschub) return amStueck(malen);
  const karte = malen.next().value; AUFGESCHOBEN.set(karte, malen); return karte;
}
/** Dieselbe Kulisse in Schritten: Jeder gibt die Textur heraus, der erste trägt schon den Himmel. Mit `inHaeppchen` auf Bilder verteilen,
 * am Ende einmal `needsUpdate` setzen. */
export function* talschritte({ s, wolken, nacht, farbe }: ReturnType<typeof stubenlicht>, moor: boolean,
  mond?: { x: number; y: number; radius: number }): Generator<THREE.CanvasTexture, THREE.CanvasTexture> {
  const canvas = document.createElement('canvas'), karte = new THREE.CanvasTexture(canvas); karte.colorSpace = THREE.SRGBColorSpace;
  const w = canvas.width = 1536, h = canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  const zufall = mulberry(moor ? 1430 : 1646);
  const wolkenwurf = mulberry(1650);
  const dunst = new THREE.Color(s.nebel).lerp(farbe, .42);
  const ton = (hex: number, tiefe: number) => new THREE.Color(hex).multiply(farbe)
    .lerp(dunst, tiefe * (.56 + .4 * wolken)).multiplyScalar(1 - .86 * nacht).getStyle();
  const himmel = ctx.createLinearGradient(0, 60, 0, 433);
  himmel.addColorStop(0, new THREE.Color(s.zenit).lerp(farbe, .32).multiplyScalar(1 - .8 * nacht).getStyle());
  himmel.addColorStop(1, ton(0xffefd5, .15));
  ctx.fillStyle = himmel;
  ctx.fillRect(0, 0, w, h);
  if (mond) {
    const x = w * (.5 + mond.x / 12), y = h * (.5 - (mond.y - 1.66) / 6), r = w * mond.radius / 12;
    const hof = ctx.createRadialGradient(x, y, r, x, y, 14 * r);
    hof.addColorStop(0, '#9ab9e55c');
    hof.addColorStop(.24, '#729ad52a');
    hof.addColorStop(1, '#729ad500');
    ctx.fillStyle = hof;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#edece2';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function* schleier(anzahl: number, y: number, streuung: number) {
    for (let i = 0; i < anzahl; i++) {
      if (i % 20 === 0) yield karte;
      const x = w * wolkenwurf(), mitte = y + streuung * (wolkenwurf() - .5);
      const feld = ctx.createRadialGradient(x, mitte, 0, x, mitte, 1);
      feld.addColorStop(0, ton(wolkenwurf() < .6 ? 0x7d848a : 0xf3efeb, .22));
      feld.addColorStop(1, 'transparent');
      ctx.save();
      ctx.translate(x, mitte);
      ctx.scale(40 + 170 * wolkenwurf(), 9 + 32 * wolkenwurf());
      ctx.translate(-x, -mitte);
      ctx.fillStyle = feld;
      ctx.globalAlpha = .12 + wolken * .28;
      ctx.fillRect(x - 1, mitte - 1, 2, 2);
      ctx.restore();
    }
  }
  yield karte;
  yield* schleier(Math.round(530 * wolken), 195, 335);
  for (let i = 0; i < 5; i++) {
    const tiefe = .88 - i * .15;
    const schatten = ton(i < 2 ? 0x394251 : 0x172720, tiefe);
    const sonne = ton(i < 2 ? 0x807d76 : 0x555539, tiefe);
    const schnee = ton(0xece9df, tiefe);
    let riss = 0;
    for (let x = 0; x < w; x++) {
      if (x % 96 === 0) yield karte;
      riss = .95 * riss + (zufall() - .5) * 5;
      const grat = (mond ? 360 : 282) + i * 53 + (berglinie(i, x) + riss) * (1 - i * .16);
      ctx.fillStyle = schatten;
      ctx.fillRect(x, grat, 1, h - grat);
      ctx.fillStyle = grat < (mond ? 348 : 270) && i < 2 ? schnee : sonne;
      ctx.fillRect(x, grat, 1, Math.max(0, riss + 7 * Math.sin(x / 9) + 10 * Math.sin(x / 16 - i)) * 1.65);
      if (i > 1) {
        ctx.fillStyle = schatten;
        const spitze = zufall() * (i * 3);
        ctx.beginPath();
        ctx.moveTo(x, grat - spitze);
        ctx.lineTo(x - 2, grat + 3);
        ctx.lineTo(x + 2, grat + 3);
        ctx.fill();
      }
    }
    if (i === 1) yield* schleier(Math.round(wolken * 145), 323, 90);
  }
  function berglinie(i: number, x: number) {
    return 40 * Math.sin(x / 113 + i * 2) + 18 * Math.sin(x / 42 - i) + 9 * Math.sin(x / 16 + i);
  }
  for (let i = 0; i < 26; i++) {
    if (i % 4 === 0) yield karte;
    ctx.fillStyle = ton(i % 4 === 1 ? 0x505c36 : 0x998549, .2 + zufall() * .28);
    ctx.beginPath();
    ctx.moveTo(0, 518 + i * 10);
    ctx.quadraticCurveTo(730, 460 + i * 11 + zufall() * 45, w, 520 + i * 11);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  }
  if (!moor) {
    for (let i = 0; i < 32; i++) {
      const x = i === 0 ? 487 : 330 + 540 * zufall(), y = i === 0 ? 499 : 516 + 34 * zufall();
      ctx.fillStyle = ton(0xeee1c5, .4);
      ctx.fillRect(x, y, 13, i ? 8 : 35);
      ctx.fillStyle = ton(0x3e3029, .3);
      ctx.beginPath();
      ctx.moveTo(x - 2, y);
      ctx.lineTo(x + 6, y - (i ? 7 : 34));
      ctx.lineTo(x + 15, y);
      ctx.fill();
    }
  }
  // Einzelne Fichten am nahen Hang. Unterschiedliche Astlängen je Quirl.
  for (let i = 0; i < 250; i++) {
    if (i % 12 === 0) yield karte;
    const x = w * zufall();
    const h = 42 + zufall() * 143, y = 604 + 54 * Math.sin(x / 113) + 52 * zufall();
    ctx.fillStyle = ton(i % 3 ? 0x213430 : 0x32473b, .09 + zufall() * .18);
    ctx.fillRect(x - 1.2, y - h, 2.4, h);
    for (let k = 1; k < 15; k++) {
      const ast = k * h / 120, spitze = y - h + k * h / 18;
      ctx.beginPath();
      ctx.moveTo(x, spitze - 9);
      ctx.lineTo(x + ast * (.7 + .6 * zufall()), spitze + .6 * ast);
      ctx.lineTo(x, spitze + .37 * ast);
      ctx.lineTo(x - ast * (.8 + .5 * zufall()), spitze + .66 * ast);
      ctx.fill();
    }
  }
  if (!moor) {
    // Auch beim Ersatzbild liegt der Hang außerhalb der Schärfeebene.
    ctx.filter = 'blur(3px) brightness(80%)';
    ctx.drawImage(canvas, -6, -6, w + 12, h + 12);
    ctx.filter = 'none';
  }
  return karte;
}

/** Blaue Stunde: Der graue Tageshimmel der Aufnahme wird oben violett und über dem Grat rötlich, das Land dunkel. Größte Wirkung kurz nach Sonnenuntergang und vor Sonnenaufgang. */
export const blaueStunde = (nacht: number) => Math.exp(-(((nacht - .46) / .13) ** 2));
const TAL = [[0, '#5d5b86'], [.26, '#8b7396'], [.4, '#d99c8c'], [.5, '#a0808c'], [.6, '#3c3f4c'], [1, '#2b2d33']] as const;
export function daemmere(karte: THREE.CanvasTexture, nacht: number) {
  const d = blaueStunde(nacht); if (d < .02) return;
  const { width: w, height: h } = karte.image as HTMLCanvasElement, ctx = (karte.image as HTMLCanvasElement).getContext('2d')!, g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, f] of TAL) g.addColorStop(o, f);
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = d; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore(); karte.needsUpdate = true;
}
