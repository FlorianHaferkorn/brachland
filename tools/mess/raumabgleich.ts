/**
 * D1763: Raum gegen Zielbild, gerechnet statt nach Augenmaß (Ablauf: `docs/VERFAHREN_ORT.md`, Abschnitt „Innenräume“).
 *
 *   node --import tsx tools/mess/raumabgleich.ts <ort> messen            Kamera für `ANSICHT` und Ort und Größe jedes Dings in m
 *   node --import tsx tools/mess/raumabgleich.ts <ort> lage              gebauter Raum gegen Zielkästen, ohne Browser
 *   node --import tsx tools/mess/raumabgleich.ts <ort> aufnahme <ordner> Bild des Raums, 1920 × 1080 (Entwicklungsserver auf ADRESSE)
 *   node --import tsx tools/mess/raumabgleich.ts <ort> ton <ordner>      Helligkeit und Farbe je Ding, dazu Bildpaar und Lagenblatt
 *
 * Eingabe ist die Raumakte `tools/raum/<ort>.json`. Bildpunkte zählen im Zielbild, ab links oben. Der Raum liegt wie im Spiel:
 * x nach rechts, y nach oben, z zum Betrachter. Exitcode 1, wenn ein Ding fehlt oder die Grenze überschreitet.
 */
import * as THREE from 'three';
import { mkdirSync, rmSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { ANSICHT, RAUM } from '../../src/world/stube.js';
import { stelleStubenkamera, WIRTSBLICK } from '../../src/world/stubenbild.js';
import { WIRTSRAUM } from '../../src/world/wirtsstube.js';
import { SAAL, stelleSaalkamera } from '../../src/world/saal.js';
import { LANGSAAL, ortsakte, raumteile } from './stubenstuecke.js';

type Kasten = [links: number, oben: number, rechts: number, unten: number];
interface Ding {
  name: string; /** Sichtbarer Umriss im Zielbild. */ kasten: Kasten;
  /** Gebaute Stücke: `aushang#1` ist der erste Aufruf im Raum, `raum/pritsche#2` das zweite Modell; `-` heißt mit Grund nicht gebaut. */ stueck: string | string[];
  /** Woran die Entfernung hängt: Rückwand, Fußpunkt am Boden oder Abstand vom Auge in m. */ steht: 'wand' | 'boden' | number;
  /** Nur diese Seiten vergleichen (l o r u), der Rest ist verdeckt oder angeschnitten. */ seiten?: string;
  /** Woraus es gebaut wird. */ stamm?: string; /** Bewusste Abweichung vom Zielbild mit Grund. */ grund?: string;
  /** Eigene Grenze in Bildpunkten, nur mit `grund`. */ grenze?: number; /** Die Grenze folgt dem gemessenen Stand und war keine Vorgabe. Solche Stücke zählen nicht als bestanden. */ gesetzt?: 'nach Messung'; /** Grund, warum der Ton hier nichts sagt oder bewusst abweicht. */ tonGrund?: string;
}
/** Freies Stück Wand, Decke oder Boden, auf dem in beiden Bildern nichts steht: nur für den Ton. */
interface Flaeche { name: string; kasten: Kasten; tonGrund?: string }
interface Raumakte { id: string; /** Sitzt das Zielbild mittig im 16:9-Bild: so viele seiner Bildpunkte zeigt das Spiel links davon zusätzlich. Negativ: So viel vom linken Bildrand liegt im Spiel außerhalb. */ rand?: number; flaechen: Flaeche[]; bild: string; /** Augenhöhe in m. */ auge: number; /** Fluchtpunkt im Bild. */ flucht: [x: number, y: number]; /** Brennweite in Bildpunkten des Zielbilds. */ brennweite: number; /** Rechter oder linker Rand der Rückwand im Bild: legt den Raum quer fest. */ ecke: { seite: 'links' | 'rechts'; x: number }; /** Bildzeile, in der Boden und Rückwand sich treffen. */ boden: number; dinge: Ding[] }

/** Lage: 2 % der Bildbreite. Ton: 8 von 100 Stufen Helligkeit, 10 im Farbabstand. */
const GRENZE = { lage: .02, hell: 8, farbe: 10 };
const [id, was = 'lage', ordner = 'abgleich'] = process.argv.slice(2);
if (!id) { console.error('Aufruf: raumabgleich.ts <ort> messen|lage|aufnahme|ton [ordner]'); process.exit(2); }
const akte: Raumakte = JSON.parse(readFileSync(`tools/raum/${id}.json`, 'utf8')), { width: B = 0, height: H = 0 } = await sharp(akte.bild).metadata();
const raum = RAUM[ortsakte(id).innen as keyof typeof RAUM], wirt = id === 'dorf-wirt', lang = id === LANGSAAL, ansicht = ANSICHT[id], WAND = wirt ? WIRTSRAUM.hinten : lang ? -SAAL.t / 2 : -raum.t / 2 + .06, [fx, fy] = akte.flucht;
const AUS = `.cache/bilder/raum/${id}`, FILM = 35;
const RAND = akte.rand ?? 0;
let rot = 0;

/** Das Zielbild als Kamera: waagrecht blickend, Bild nur verschoben. */
const jeMeter = (akte.boden - fy) / akte.auge, weit = akte.brennweite / jeMeter;
const mitte = lang ? (akte.ecke.seite === 'rechts' ? 1 : -1) * SAAL.b / 2 - (akte.ecke.x - fx) / jeMeter : wirt ? (akte.ecke.seite === 'rechts' ? WIRTSRAUM.rechts : WIRTSRAUM.links) - (akte.ecke.x - fx) / jeMeter : akte.ecke.seite === 'rechts' ? raum.b / 2 - (akte.ecke.x - fx) / jeMeter : -raum.b / 2 - (ansicht?.anbau ?? 0) - (akte.ecke.x - fx) / jeMeter;
const auge = new THREE.Vector3(mitte, akte.auge, WAND + weit);
/** Bildpunkt in Entfernung `d` vor dem Auge → Raumpunkt. */
const raumpunkt = (px: number, py: number, d: number) => new THREE.Vector3(auge.x + (px - fx) * d / akte.brennweite, auge.y - (py - fy) * d / akte.brennweite, auge.z - d);
const tiefe = (g: Ding) => g.steht === 'wand' ? weit : g.steht === 'boden' ? akte.auge * akte.brennweite / (g.kasten[3] - fy) : g.steht;

if (was === 'messen') {
  const r = (x: number) => Number(x.toFixed(3)), fov = 2 * Math.atan(H / 2 / akte.brennweite), nick = Math.atan((H / 2 - fy) / akte.brennweite);
  console.log(`== ${id}: Rückwand ${weit.toFixed(2)} m entfernt, ${jeMeter.toFixed(1)} Bildpunkte je m`);
  console.log(`${wirt ? `WIRTSBLICK ${JSON.stringify(WIRTSBLICK)}, gerechnet` : 'ANSICHT'}: { kamera: { ort: [${r(auge.x)}, ${r(auge.y)}, ${r(auge.z)}], ziel: [${r(auge.x)}, ${r(auge.y - weit * Math.tan(nick))}, ${r(WAND)}], fov: ${r(THREE.MathUtils.radToDeg(fov))}, versatz: ${r((960 - fx * 1080 / H) / (akte.brennweite * 1080 / H) * FILM)} } }`);
  for (const g of akte.dinge) { const d = tiefe(g), a = raumpunkt(g.kasten[0], g.kasten[1], d), c = raumpunkt(g.kasten[2], g.kasten[3], d);
    console.log(`${g.name.padEnd(26)} x ${a.x.toFixed(2)} … ${c.x.toFixed(2)}  y ${c.y.toFixed(2)} … ${a.y.toFixed(2)}  z ${a.z.toFixed(2)}  ${(c.x - a.x).toFixed(2)} × ${(a.y - c.y).toFixed(2)} m${g.stamm ? '  aus ' + g.stamm : ''}${g.grund ? '  ABWEICHUNG ' + g.grund : ''}`); }
  process.exit(0);
}

/** Die Kamera des Spiels, wie `Stube.tsx` sie stellt, auf Bildpunkte des Zielbilds umgerechnet. */
if (!ansicht && !wirt && !lang) throw new Error(`ANSICHT['${id}'] fehlt in src/world/stube.ts, erst „messen“`);
const kamera = new THREE.PerspectiveCamera(ansicht?.kamera.fov, 1920 / 1080, .1, 60);
if (ansicht) { kamera.position.set(...ansicht.kamera.ort); kamera.lookAt(...ansicht.kamera.ziel); kamera.filmOffset = ansicht.kamera.versatz; kamera.updateProjectionMatrix(); } else if (lang) stelleSaalkamera(kamera, 1920 / 1080); else stelleStubenkamera(kamera, id, 1920 / 1080, 0);
kamera.updateMatrixWorld(true);
const insBild = (p: THREE.Vector3) => { p.project(kamera); return [(p.x + 1) * 960 * H / 1080 - RAND, (1 - p.y) * H / 2] as const; };

if (was === 'lage') {
  // Zeile und Spalte des Aufrufs werden zur Nummer in Baureihenfolge, damit die Akte beim Weiterbauen gültig bleibt.
  const umriss = new Map<string, Kasten>(), nummer = new Map<string, string>(), zahl = new Map<string, number>(), v = new THREE.Vector3();
  for (const { name, geo, lage } of await raumteile(id)) {
    if (!nummer.has(name)) { const art = name.replace(/^MODELL /, '').replace(/[@#].*$/, ''), n = (zahl.get(art) ?? 0) + 1; zahl.set(art, n); nummer.set(name, `${art}#${n}`); }
    const k = umriss.get(nummer.get(name)!) ?? [1e9, 1e9, -1e9, -1e9], p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(lage); if (v.z > kamera.position.z - .2) continue; const [x, y] = insBild(v); k[0] = Math.min(k[0], x); k[1] = Math.min(k[1], y); k[2] = Math.max(k[2], x); k[3] = Math.max(k[3], y); }
    umriss.set(nummer.get(name)!, k);
  }
  const benutzt = new Set<string>(['raum#1']);
  console.log(`== ${id}: Lage in Bildpunkten des Zielbilds (${B} × ${H}), Grenze ${(GRENZE.lage * B).toFixed(0)}`);
  for (const g of akte.dinge) {
    if (g.stueck === '-') { console.log(`  weg      ${g.name}: ${g.grund ?? 'OHNE GRUND'}`); if (!g.grund) rot++; continue; }
    const namen = [g.stueck].flat(), da = namen.map(n => umriss.get(n)); namen.forEach(n => benutzt.add(n));
    if (da.some(k => !k)) { rot++; console.log(`  FEHLT    ${g.name}: ${namen.filter((_, i) => !da[i]).join(', ')}`); continue; }
    const k = (da as Kasten[]).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
    const seiten = g.seiten ?? 'loru', ab = [...'loru'].map((s, i) => seiten.includes(s) ? Math.round(k[i]! - g.kasten[i]!) : null), schlimm = Math.max(...ab.map(x => Math.abs(x ?? 0)));
    const grenze = g.grund && g.grenze ? g.grenze : GRENZE.lage * B, gut = schlimm <= grenze; if (!gut) rot++;
    console.log(`  ${gut ? 'gut     ' : 'DANEBEN '} ${g.name.padEnd(26)} ${ab.map((x, i) => `${'loru'[i]} ${x ?? '–'}`).join('  ')}${g.grund ? '  · ' + g.grund : ''}${g.gesetzt ? `  · Grenze ${g.grenze} ${g.gesetzt} gesetzt` : ''}`);
  }
  const nachher = akte.dinge.filter(g => g.gesetzt).length; if (nachher) console.log(`  HINWEIS  ${nachher} Grenzen nach Messung gesetzt: Sie halten den Stand fest, sie belegen nicht, dass das Zielbild getroffen ist.`);
  const fremd = [...umriss].filter(([n, k]) => !benutzt.has(n) && !n.startsWith('ohne:') && k[2] > 0 && k[0] < B && k[3] > 0 && k[1] < H).map(([n]) => n);
  if (fremd.length) { rot++; console.log(`  ZU VIEL  nicht im Zielbild: ${fremd.join(', ')}`); }
}

if (was === 'aufnahme') {
  // @ts-expect-error js
  const { playwright } = await import('./pw.mjs'), { chromium } = await playwright();
  const b = await chromium.launch({ channel: 'chrome', args: process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] : ['--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e: Error) => { rot++; console.log('SEITENFEHLER', e.message); }); p.on('console', (m: any) => { if (/Stube|Saal|rror/.test(m.text())) console.log(m.text().slice(0, 400)); });
  // Ein altes Bild darf nie als neues durchgehen. Der erste Aufruf eines frischen Servers dauert.
  rmSync(`${AUS}/${ordner}/raum.png`, { force: true }); mkdirSync(`${AUS}/${ordner}`, { recursive: true }); p.setDefaultTimeout(120_000);
  await p.goto(`${process.env.ADRESSE ?? 'http://127.0.0.1:5199'}/tools/mess/raumbild.html?stube=${lang ? 'terrasse-saal' : id}&zeit=${process.env.ZEIT ?? (wirt ? '0.5' : '0.79')}&${wirt ? 'wirtsstube=1&blick=weit' : lang ? 'saal=1' : 'einrichtung=1'}`, { waitUntil: 'domcontentloaded' });
  // Schwarz heißt: noch nicht da.
  for (let i = 0; i < 20; i++) { await p.waitForTimeout(700); if ((await p.screenshot({ type: 'jpeg', quality: 40 })).length > 14000) break; }
  await p.waitForTimeout(1500); await p.screenshot({ path: `${AUS}/${ordner}/raum.png` }); await b.close(); console.log(`${AUS}/${ordner}/raum.png`);
}

if (was === 'ton') {
  const links = Math.max(0, -RAND), breit = Math.min(B - links, Math.round(1920 * H / 1080) - Math.max(0, RAND)), flaeche = { left: links, top: 0, width: breit, height: H };
  // Alle Kästen zählen ab dem sichtbaren linken Rand; was ganz daneben liegt, wird nicht gemessen.
  for (const g of [...akte.flaechen, ...akte.dinge]) { g.kasten = [g.kasten[0] - links, g.kasten[1], g.kasten[2] - links, g.kasten[3]]; }
  akte.dinge = akte.dinge.filter(g => g.kasten[2] > 8);
  const ziel = await sharp(akte.bild).removeAlpha().extract(flaeche).toBuffer(), spiel = await sharp(await sharp(`${AUS}/${ordner}/raum.png`).removeAlpha().resize({ height: H, width: Math.round(1920 * H / 1080), fit: 'fill' }).toBuffer()).extract({ ...flaeche, left: Math.max(0, RAND) }).toBuffer();
  const roh = await Promise.all([ziel, spiel].map(q => sharp(q).toColourspace('lab').raw({ depth: 'float' }).toBuffer())), bild = roh.map(q => new Float32Array(q.buffer, q.byteOffset, q.length / 4));
  const mass = (q: Float32Array, [l, o, r, u]: Kasten) => { let n = 0, L = 0, a = 0, c = 0, LL = 0; for (let y = Math.max(0, o); y < Math.min(H, u); y += 2) for (let x = Math.max(0, l); x < Math.min(breit, r); x += 2) { const i = (y * breit + x) * 3; n++; L += q[i]!; LL += q[i]! ** 2; a += q[i + 1]!; c += q[i + 2]!; } return { L: L / n, a: a / n, c: c / n, streu: Math.sqrt(Math.max(0, LL / n - (L / n) ** 2)) }; };
  console.log(`== ${id}: Ton je Ding, Zielbild → Spiel (Helligkeit 0 bis 100; Zeichnung = Streuung der Helligkeit)`);
  for (const g of [{ name: 'Ganzes Bild', kasten: [0, 0, breit, H] as Kasten, tonGrund: undefined }, ...akte.flaechen, ...akte.dinge.filter(g => g.stueck !== '-')]) {
    const [z, s] = bild.map(q => mass(q, g.kasten)), dL = s!.L - z!.L, dF = Math.hypot(s!.a - z!.a, s!.c - z!.c), gut = Math.abs(dL) <= GRENZE.hell && dF <= GRENZE.farbe, frei = !gut && g.tonGrund; if (!gut && !frei) rot++;
    console.log(`  ${gut ? 'gut     ' : frei ? 'BEGRÜNDET' : dL > GRENZE.hell ? 'ZU HELL ' : dL < -GRENZE.hell ? 'ZU DUNKEL' : 'FARBE   '} ${g.name.padEnd(26)} hell ${z!.L.toFixed(0)} → ${s!.L.toFixed(0)}  Farbabstand ${dF.toFixed(0)} (rot ${(s!.a - z!.a).toFixed(0)}, gelb ${(s!.c - z!.c).toFixed(0)})  Zeichnung ${z!.streu.toFixed(0)} → ${s!.streu.toFixed(0)}${frei ? '  · ' + frei : ''}`);
  }
  // Lagenblatt: beide Bilder mit denselben Zielkästen. Was nicht im Kasten sitzt, sieht man sofort.
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${breit}" height="${H}">${akte.dinge.map((g, i) => `<rect x="${g.kasten[0]}" y="${g.kasten[1]}" width="${g.kasten[2] - g.kasten[0]}" height="${g.kasten[3] - g.kasten[1]}" fill="none" stroke="#3fe0d0" stroke-width="1.5"/><text x="${Math.max(2, g.kasten[0] + 3)}" y="${Math.max(16, g.kasten[1] + 16)}" font-family="sans-serif" font-size="15" fill="#3fe0d0">${i + 1}</text>`).join('')}</svg>`);
  const blatt = async (name: string, mit: boolean) => { const [a, c] = await Promise.all([ziel, spiel].map(q => mit ? sharp(q).gamma(1.6).composite([{ input: svg }]).toBuffer() : q)); await sharp({ create: { width: breit * 2 + 10, height: H, channels: 3, background: '#121212' } }).composite([{ input: a!, left: 0, top: 0 }, { input: c!, left: breit + 10, top: 0 }]).jpeg({ quality: 90 }).toFile(`${AUS}/${ordner}/${name}.jpg`); };
  await Promise.all([blatt('paar', false), blatt('lagen', true)]); console.log(`${AUS}/${ordner}/paar.jpg, lagen.jpg`);
}
console.log(rot ? `${rot} offen` : 'nichts offen'); process.exit(rot ? 1 : 0);
