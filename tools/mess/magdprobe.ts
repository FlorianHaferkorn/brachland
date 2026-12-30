/**
 * D920: Die feine Magd am Bach im gebauten Spiel (`?stueck=1&heldfein=1&tierfein=1`).
 *
 *   m1-sperre.sh node --import tsx tools/mess/magdprobe.ts <ziel> [taten,wechsel,bildzeit] [--dist dist]
 *
 * taten     Bilder von Nahem aus eigener Kamera an der Figur: schöpfen, kosten, tragen, waschen; dazu Bilderfolgen für die Bewegung
 * wechsel   nah gegen fern bei gleicher Kamera und Haltung, 18 m entfernt (Grenze in `src/scenes/nahfigur.ts`), mit Unterschied in Prozent
 * ruckeln     derselbe Lauf am Bildschirmtakt
 * stau        einzelne Grafikschritte im stehenden Spiel; programme: Shader, die erst beim Zeigen entstehen
 * ladeprofil  derselbe Lauf mit Laufzeitprofil: was in den langen Bildern rechnet
 * gruppe    Übergabe am Bach (D930), zweimal ohne und zweimal mit feinen Figuren: aus 70 m auf Magd, Alte, Bursche und Wolf zurennen, jedes Bild aufgezeichnet; danach Dreiecke, Aufrufe, Texturen der Gruppe
 * wechselrest  wie `wechsel` für Bursche und Alte am Bach (D929)
 * paar      Bursche, Alte und Wirt im Spiel ohne und mit den neuen Modellen, gleiche Kamera (D929)
 * kanten    Haar von Magd, Bursche und Alter ohne Glättung, mit `?kanten=msaa4` und `smaa` (D739); kantenzeit misst die Bildzeit dazu
 * haarrand  harter gegen weichen Haarrand (D932): Bilder, Kriechen der Kanten nur mit der Figur im Bild, Bildzeit
 * gang      Gehen und Rennen der Brachgängerin, alte gegen neue Kleidung; `--held=` ist hier die alte Fassung (D923)
 * haardiag  Hinterkopf je `--wer=` mit Sonne im Rücken, Varianten des Haarmaterials über `--shader=`; flimmern misst seine Unruhe bei kleinen Kameraschritten, spielkamera filmt die Brachgängerin von hinten; `--als=` benennt einen früheren Stand (D1229)
 * tafel     alle fünf Figuren ganz, vorn und im Profil, gleiche Kamera, `klartag`; der Wirt in seiner Stube (D932)
 * vergleich alle fünf Köpfe für die Entscheidung über den Schalter (D1239): Gesprächsabstand und Spielkamera, je Aufruf eine Seite, erst `--als=ohne --mehr=heldfein=0&straehnen=0&tierfein=0`, dann `--als=mit --mehr=straehnen=1&tierfein=0` mit denselben Kameras; vergleichfilm: Kopfdrehung, Lidschlag, Gang; schalterzeit: Bildzeit, Ladezeit, Downloads, ein Paar je Aufruf (`--als=mit` beginnt mit dem Schalter); anteile: Bildzeit in der langsamsten Richtung am Waldrand, je Bauteil der Figuren einmal ohne (D1345); frisuren: die übrigen Frisuren der Spielfigur; `--mann` nimmt in jedem Fall den Brachgänger als Spielfigur (D1343)
 * ansatz    Haaransatz je `--wer=` mit der Sonne schräg hinter der Figur, `--shader=` wie bei haardiag (D1239); mit `--seitlich` steht sie seitlich, für die Schattengrenze auf der Haut (D1349)
 * lider     Augen offen, halb und zu je `--wer=`, dazu der Lidschlag als Film (D1238)
 * mimik     jede Gesichtsform einzeln bei Magd, Alter, Bursche und Wirt (D934)
 * gespraech Gespräch mit der Magd ohne und mit `?gespraechsnah=1`: Bilder und Film von der Hinfahrt bis zum Weggehen (D933); gespraechzeit misst die Bildzeit dazu
 * wirthaar  Haar des Wirts draussen (D1226): Portraits rundum in der Sonne und ohne sie, Gesprächsabstand, nah gegen fern; wirtstube: am Tresen; wirtfilm: Kopfdrehung und Wechsel nah/fern, wirtgang: Gehen als Film; wirtzeit: Bildzeit am Kopf; wirtfarbe: Haar gegen Haut je Farbkanal. `--wirt=<pfad ohne -fein.glb>` ist die frühere Fassung
 * ortzeit   Bildzeit mit und ohne Einzelsträhnen an langsamen Orten; uebergang prüft das Haar beim Näherkommen auf Sprünge (D1233)
 * kopfzeit  Spielkamera und Nahsicht am Bach mit sichtbarer Umgebung, Gerätepixeldichte 2
 * kopfbogen 49 feste Kamerawinkel um die Brachgängerin von −30 bis 90 Grad, mit --als= und --mehr=kopflicht=1
 * neutral   Kopf wie im Foto: weisses Licht, grauer Grund, gleiche Blickrichtung, Augen offen, zum Farbvergleich (D1236)
 * dorfneu   Förster und Schmiedin (`--wer=foerster|schmied --mehr=dorfneu=1`): Portraits, ganze Figur, Spielkamera, Gespräch als Film; dorfneuzeit: Bildzeit mit und ohne `?dorfneu=1` (D1353, D1354)
 * netz      welche Dateien ohne und mit `?straehnen=1` geladen werden (D1233)
 * bildzeit  Brachgängerin, Magd und feiner Wolf zusammen im Bild, ohne Bildschirmtakt: ohne, mit, mit, ohne feine Magd. „Ohne“ sperrt nur ihre Datei
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, spielbar } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
// @ts-expect-error ebenso
import { warteAufSpielszene } from './spielabnahme-offline.mjs';
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { Stueck } from '../../src/data/schema.js';
import { merke, NEUES_GEDAECHTNIS } from '../../src/bewohner/gedaechtnis.js';

type Page = any;
const [ziel = '.cache/bilder/D920/spiel', faelle = 'taten,wechsel,bildzeit'] = process.argv.slice(2).filter(a => !a.startsWith('--')), dist = process.argv.find(a => a.startsWith('--dist='))?.slice(7) ?? 'dist';
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, 270_000).unref();
mkdirSync(ziel, { recursive: true });
const SCHALTER = 'stueck=1&heldfein=1&tierfein=1', FEIN = 'w-magd-fein.glb', S = [schluessel(1, 'aktuell'), schluessel(1, 'rast')];
const STUECK = Stueck.parse(JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8'))), held = { ...JSON.parse(readFileSync('tests/staende/v2-oental-mit-wild.json', 'utf8')).spiel.held, haar: 'Long', haarfarbe: '#423325' /* Vorgabe der feinen Fassung seit D1341 */, ...(process.argv.includes('--mann') ? { geschlecht: 'm', koerper: 'm' } : {}) /* `--mann`: Brachgänger statt Brachgängerin (D1343) */ };
const kennt = (...m: string[]) => m.reduce((g, x) => merke(g, x, .7), { ...NEUES_GEDAECHTNIS, gespraeche: 2 });
const stand = (uhr: number, ort: [number, number], g = kennt(), mehr: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, held, region: 'oental', position: ort, ...mehr, bewohner: { uhr, je: { 'dorf-magd': g } } });
const { chromium } = await playwright(), server = await bereitstellen(dist, false, 0);
const melde = (...t: unknown[]) => console.log(t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
const starte = (frei: boolean) => chromium.launch({ args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', ...(frei ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });

/** Ersatzmodell der Spielfigur für den Vergleich, ohne die Datei im Spiel anzufassen (`--held=<glb>`). */
const HELDNEU = process.argv.find(a => a.startsWith('--held='))?.slice(7); let ersatz: string | null = null;
/** Schalter der früheren Fassung für `gespraechzeit`, etwa `--gegen=selbstschatten=0`: derselbe Bau, nur der Schalter wechselt (D1221). */
const GEGEN = process.argv.find(a => a.startsWith('--gegen='))?.slice(8);
/** Frühere Fassung der Magd (`--magd=<glb>`): `gespraechzeit` misst sie im Wechsel gegen die jetzige, mit `--held=` ebenso die Spielfigur (D939). */
const MAGDALT = process.argv.find(a => a.startsWith('--magd='))?.slice(7); let magdalt = false;
/** Frühere Fassung des Wirts (`--wirt=<pfad>` für `<pfad>-fein.glb` und `<pfad>-fern.glb`, D1226). */
const WIRTALT = process.argv.find(a => a.startsWith('--wirt='))?.slice(7); let wirtalt = false;
/** D1228: frühere Fassungen aller feinen Köpfe (`--vorher=<ordner>` mit gleich benannten GLB) samt früherer Haarfarben. `--wer=` wählt die Figuren für `haarbilder` und `haarfilm`. */
const VORHER = process.argv.find(a => a.startsWith('--vorher='))?.slice(9), WER = (process.argv.find(a => a.startsWith('--wer='))?.slice(6) ?? 'bursche,alte,magd,held').split(','); let vorher = false;
/** `--als=<name>`: Bildname statt `nachher`, wenn `--dist=` auf den Bau eines früheren Stands zeigt (D1229). */
const ALS = process.argv.find(a => a.startsWith('--als='))?.slice(6) ?? 'nachher';
/** `--mehr=straehnen=1`: weitere Schalter für jeden Aufruf (D1230). */
const MEHR = process.argv.find(a => a.startsWith('--mehr='))?.slice(7);
const FRUEHER: [string, string][] = [['#403a33', '#252223'], ['#625644', '#453b31'], ['#857f76', '#8d867a']];
/** Textersatz im gebauten Spiel, siehe `wirtfarbe`. */
let tausch: [string, string][] = [];
async function lade(b: any, s: Spielstand, ohneFein = false, zusatz = '', retina = false): Promise<Page> {
  const kontext = await b.newContext({ ...(retina ? {viewport:{width:1152,height:768},deviceScaleFactor:2} : {viewport:{width:1440,height:900}}), serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [], indexedDB: [{ name: 'brachland', version: 1,
    stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: S.map(key => ({ key, value: verpacke(s) })) }] }] }] } });
  kontext.setDefaultTimeout(60_000);
  await kontext.addInitScript('globalThis.__name = f => f');
  // Jeder Grafikaufruf über 5 ms: Name, Größe, Dauer, Zeitpunkt.
  await kontext.addInitScript(() => { const w = window as any, P = WebGL2RenderingContext.prototype as any; w.__zaeh = []; for (const n of ['texSubImage2D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'generateMipmap', 'getProgramInfoLog', 'getProgramParameter', 'linkProgram', 'bufferData', 'drawElements', 'getParameter']) { const alt = P[n]; P[n] = function (...a: any[]) { const t = performance.now(), r = alt.apply(this, a), d = performance.now() - t; if (d > 5) { const q = a[a.length - 1]; w.__zaeh.push([Math.round(t), n, +d.toFixed(1), q?.width ? `${q.constructor.name} ${q.width}x${q.height}` : q?.byteLength ? `${q.byteLength} Byte` : a.filter(x => typeof x === 'number').slice(0, 5).join('/')]); } return r; }; } });
  if (faelle.includes('kopfbogen')) await kontext.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype, link = gl.linkProgram;
    gl.linkProgram = function(p: WebGLProgram) {
      link.call(this,p);
      for (const sh of this.getAttachedShaders(p) ?? []) {
        const code = this.getShaderSource(sh) ?? '';
        if (!code.includes('rueckwurf')) continue;
        const fehler = !this.getProgramParameter(p,this.LINK_STATUS);
        const info = this.getShaderInfoLog(sh);
        (window as any).__kopfshader = fehler ? (info || this.getProgramInfoLog(p) || 'Linkfehler') : 'ok';
        if (fehler) console.error('Shader', info);
      }
    };
  });
  const seite = await kontext.newPage(); seite.on('pageerror', (e: Error) => melde('SEITENFEHLER', String(e.stack ?? e.message).split('\n').slice(0, 6).join(' < ')));
  seite.on('console', (m: any) => { if (m.type()==='error' && /shader|webgl/i.test(m.text())) melde('GRAFIKFEHLER',m.text().slice(0,2400)); });
  seite.on('request', (r: any) => (globalThis as any).__netz?.push(r.url())); let geladen = 0; seite.on('response', (r: any) => { if (r.url().includes(FEIN)) geladen++; }); seite.geladen = () => geladen;
  if (ersatz) { const pfad = ersatz; await kontext.route('**/w-waldlaeufer-fein.glb', (r: any) => r.fulfill({ path: pfad, contentType: 'model/gltf-binary' })); }
  if (magdalt) await kontext.route('**/w-magd-fein.glb', (r: any) => r.fulfill({ path: MAGDALT!, contentType: 'model/gltf-binary' }));
  if (wirtalt) for (const t of ['fein', 'fern']) await kontext.route(`**/m-wirt-${t}.glb`, (r: any) => r.fulfill({ path: `${WIRTALT}-${t}.glb`, contentType: 'model/gltf-binary' }));
  if (vorher) for (const d of readdirSync(VORHER!)) await kontext.route('**/held/' + d, (r: any) => r.fulfill({ path: `${VORHER}/${d}`, contentType: 'model/gltf-binary' }));
  if (tausch.length) await kontext.route('**/*.js', async (r: any) => { const a = await r.fetch(); let t = await a.text(); for (const [x, y] of tausch) if (t.includes(x)) { t = t.replaceAll(x, y); melde('getauscht', x.slice(0, 40)); } await r.fulfill({ response: a, body: t }); });
  if (ohneFein) await kontext.route('**/' + FEIN, (r: any) => r.abort());
  await seite.goto(server.ursprung + '/?' + (MEHR ? MEHR + '&' : '') + zusatz.replace(/^&(.*)$/, '$1&') + SCHALTER /* Der erste Wert eines Schalters gilt. */, { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
  await seite.waitForFunction(() => (window as any).__szene?.getObjectByName('bewohner:dorf-magd'));
  // Eigene Kamera an der Magd: `__blick` = Weg (rechts, hoch, vorn der Figur), Blickhöhe, Abstand. `null` lässt die Spielkamera.
  await seite.evaluate(() => {
    const w = window as any, szene = w.__szene, vor = szene.onBeforeRender; let haupt: any;
    w.__figur = (wer = 'magd') => wer === 'held' ? szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)).children[0] : szene.getObjectByName('bewohner:dorf-' + wer);
    szene.onBeforeRender = function (r: any, sz: any, k: any, ...x: any[]) {
      vor?.call(this, r, sz, k, ...x); w.__r = r;
      // `__starr` hält alle Knochen und Netze der Magd auf der Lage des ersten Bildes fest.
      if (w.__starr) { const l = w.__starr.l ??= (() => { const l: any[] = []; w.__figur(w.__starr.wer).traverse((o: any) => l.push([o, o.matrixWorld.clone()])); return l; })(); for (const [o, m] of l) { o.matrixWorld.copy(m); if (o.isSkinnedMesh && o.bindMode === 'attached') o.bindMatrixInverse.copy(m).invert(); }
        // `__starr.dreh` dreht den Kopf samt Haar um seine Hochachse, Grad als Funktion der Sekunden (D1226).
        if (w.__starr.dreh) { const kopf = w.__figur(w.__starr.wer).getObjectByName('Head'), m = l.find(([o]: any) => o === kopf)[1], V = kopf.position.constructor, p = new V().setFromMatrixPosition(m), achse = new V().setFromMatrixColumn(m, 1).normalize(), M = m.constructor, d = new M().makeTranslation(p).multiply(new M().makeRotationAxis(achse, w.__starr.dreh((performance.now() - w.__starr.ab) / 1000) * Math.PI / 180)).multiply(new M().makeTranslation(p.clone().negate())); kopf.traverse((o: any) => { if (!o.isSkinnedMesh) o.matrixWorld.premultiply(d); }); } }
      if (w.__eng && k === haupt && !w.__blick?.fov) { k.fov = w.__fov0; k.updateProjectionMatrix(); w.__eng = false; }
      if (!w.__blick || !k.isPerspectiveCamera) return; haupt ??= k; if (k !== haupt) return; if (!w.__eng) w.__fov0 = k.fov;
      if (w.__blick.kopf) { // Kamera am Kopfgelenk: Dort zeigt das Gesicht nach +z, rechts der Figur ist −x. So passt das Bild auch zu einem geneigten Kopf.
        const kopf = w.__figur(w.__blick.wer).getObjectByName('Head').matrixWorld.elements, h = w.__blick.fest ? (w.__blick.lage ??= [...kopf]) : kopf, { weg, ab, fov } = w.__blick, l = Math.hypot(...weg as number[]), n = [0, 4, 8].map(j => Math.hypot(h[j], h[j + 1], h[j + 2])) as [number, number, number];
        const p = [0, 1, 2].map(i => h[12 + i] + h[4 + i] / n[1] * .075 + h[8 + i] / n[2] * .04) as [number, number, number];
        k.position.set(...[0, 1, 2].map(i => p[i]! + (-h[i] / n[0] * weg[0] + h[4 + i] / n[1] * weg[1] + h[8 + i] / n[2] * weg[2]) / l * ab)); k.lookAt(...p); k.updateMatrixWorld(true); k.fov = fov; k.updateProjectionMatrix(); w.__eng = true; return;
      }
      if (w.__blick.um) { // Fester Punkt, Blickrichtung in Grad (D1233): Die Kamera steht ihr gegenüber und schaut über den Punkt hinweg in die Landschaft.
        const { um: p, gier, ab, hoch = .15 } = w.__blick, a = gier * Math.PI / 180; k.position.set(p[0] - Math.sin(a) * ab, p[1] + hoch * ab, p[2] - Math.cos(a) * ab); k.lookAt(p[0], p[1], p[2]); k.updateMatrixWorld(true); if (w.__blick.fov) { k.fov = w.__blick.fov; k.updateProjectionMatrix(); w.__eng = true; } return;
      }
      if (w.__blick.beide) { // Quer auf die Mitte zwischen zwei Köpfen, damit beide im Bild sind (D1232).
        const [m, h] = w.__blick.beide.map((n: string) => w.__figur(n).getObjectByName('Head').matrixWorld.elements), q = [h[14] - m[14], m[12] - h[12]], l = Math.hypot(q[0], q[1]) || 1, p = [12, 13, 14].map(i => (m[i] + h[i]) / 2) as [number, number, number];
        k.position.set(p[0] + q[0] / l * w.__blick.ab, p[1] + .1, p[2] + q[1] / l * w.__blick.ab); k.lookAt(...p); k.updateMatrixWorld(true); w.__kopfabstand = Math.hypot(m[12] - h[12], m[13] - h[13], m[14] - h[14]); return;
      }
      const e = w.__figur(w.__blick.wer).matrixWorld.elements, { weg, hoch, ab, fest } = w.__blick, l = Math.hypot(...weg as number[]), a = (w.__blick.lage ??= fest ? [...e] : null) ?? e, p = [a[12], a[13] + hoch, a[14]];
      k.position.set(...[0, 1, 2].map(i => p[i] + (a[i] * weg[0] + a[4 + i] * weg[1] - a[8 + i] * weg[2]) / l * ab)); k.lookAt(p[0], p[1], p[2]); k.updateMatrixWorld(true); if (w.__blick.fov) { k.fov = w.__blick.fov; k.updateProjectionMatrix(); w.__eng = true; }
    };
  });
  return seite;
}
const leinwand = (s: Page) => s.evaluate(() => { const c = document.createElement('style'); c.textContent = '*{visibility:hidden!important}canvas{visibility:visible!important}'; document.body.appendChild(c); (window as any).__szene.traverse((o: any) => { if (o.isSprite) o.visible = false; }); });
const blicke = (s: Page, b: unknown) => s.evaluate((b: unknown) => { (window as any).__blick = b; }, b);
/** Was die Magd gerade spielt: die Aktion mit dem grössten Gewicht verrät die Knochenlage nicht, also zählt die Höhe von Kopf und Händen. */
const haltung = (s: Page) => s.evaluate(() => { const g = (window as any).__szene.getObjectByName('bewohner:dorf-magd'), y = (n: string) => g.getObjectByName(n).matrixWorld.elements[13] - g.matrixWorld.elements[13], nah = g.getObjectByName('Nahfigur');
  return { kopf: +y('Head').toFixed(2), rechts: +y('hand_r').toFixed(2), links: +y('hand_l').toFixed(2), mund: +Math.max(...['hand_l', 'hand_r'].map(n => { const m = (o: any) => o.matrixWorld.elements, h = m(g.getObjectByName(n)), k = m(g.getObjectByName('Head')); return Math.hypot(h[12] - k[12], h[13] - k[13], h[14] - k[14]); })).toFixed(2), nah: !!nah?.visible, x: +g.matrixWorld.elements[12].toFixed(2), z: +g.matrixWorld.elements[14].toFixed(2) }; });
const warteNah = (s: Page) => s.waitForFunction(() => (window as any).__szene.getObjectByName('Nahfigur')?.visible, undefined, { timeout: 25_000 });

/** Setzt sich zum Wirt in die Stube und blendet das Fenster aus. Kamera über `__stube`, eine einzelne Gesichtsform über `__form`. */
async function stube(b: Awaited<ReturnType<typeof starte>>): Promise<Page> {
  const wirt = meter(JSON.parse(readFileSync('content/orte/dorf-wirt.json', 'utf8')).ort), w = await lade(b, stand(.45, [wirt[0] + 1, wirt[1] + 1])); await w.waitForTimeout(3000);
  // Die Stube hat eine eigene Szene. Alle Szenen teilen den Prototyp, darüber lässt sich auch ihre Kamera stellen.
  await w.evaluate(() => { const g = window as any; Object.getPrototypeOf(g.__szene).onBeforeRender = function (_r: any, sz: any, k: any) {
    if (!g.__stube || !k.isPerspectiveCamera) return; g.__stubenszene = sz; let kopf: any; sz.traverse((o: any) => { if (o.isBone && o.name === 'Head') kopf ??= o; }); if (!kopf) return; if (g.__form) sz.traverse((o: any) => { if (o.name === 'Kopf' && o.morphTargetDictionary) { o.morphTargetInfluences.fill(0); const i = o.morphTargetDictionary[g.__form]; if (i !== undefined) o.morphTargetInfluences[i] = 1; } }); kopf.updateWorldMatrix(true, false);
    const h = kopf.matrixWorld.elements, { weg, ab, fov, tief = 0 } = g.__stube, n = Math.hypot(h[8], h[10]), v = [h[8] / n, h[10] / n], l = Math.hypot(...weg as number[]), p = [h[12] + v[0]! * .04, h[13] + .075 - tief, h[14] + v[1]! * .04];
    k.position.set(p[0]! + (v[0]! * weg[2] - v[1]! * weg[0]) / l * ab, p[1]! + weg[1] / l * ab, p[2]! + (v[1]! * weg[2] + v[0]! * weg[0]) / l * ab); k.fov = fov; k.filmOffset = 0; k.clearViewOffset(); /* Die Stube rückt das Bild neben das Gesprächsfenster. */ k.lookAt(...p as [number, number, number]); k.updateMatrixWorld(true); }; });
  await w.keyboard.press('KeyF'); await w.waitForTimeout(6000);
  await w.evaluate(() => { const c = [...document.querySelectorAll('canvas')].at(-1)!; for (const e of document.querySelectorAll<HTMLElement>('body *')) if (!e.contains(c) && e !== c) e.style.visibility = 'hidden'; else { e.style.filter = 'none'; e.style.backdropFilter = 'none'; } c.style.visibility = 'visible'; });
  return w;
}

/** Selbstschatten einer Figur im laufenden Spiel an oder aus, gibt die Zahl der Köpfe mit Eckfeld zurück (D1221). */
const schalteSchatten = (s: Page, wer: string, an: boolean) => s.evaluate(([wer, an]: any) => { let n = 0; const w = window as any; (wer === 'wirt' ? w.__stubenszene : w.__figur(wer)).traverse((o: any) => { const a = o.name === 'Kopf' && o.geometry?.getAttribute('_frei'); if (!a) return; const g = o.geometry.userData, v = g.frei ??= a.array.slice(); if (an) a.array.set(v); else a.array.fill(0); a.needsUpdate = true; n++; }); return n; }, [wer, an]);
async function wirtsschatten(b: Awaited<ReturnType<typeof starte>>): Promise<void> {
  const w = await stube(b);
  for (const [n, weg] of [...PORTRAET, ['andere', [-.7, 0, .7]]] as const) { await w.evaluate((b: unknown) => { (window as any).__stube = b; }, { weg, ab: .8, fov: 24 }); await w.waitForTimeout(500);
    for (const an of [false, true]) { const z = await schalteSchatten(w, 'wirt', an); await w.waitForTimeout(350); await w.locator('canvas').last().screenshot({ path: `${ziel}/selbst-wirt-${n}-${an ? 'mit' : 'ohne'}.png` }); if (!z) melde('Eckfeld fehlt', 'wirt'); } }
}

/** Nimmt die Spielleinwand in Echtzeit auf und legt einen Film (webm, 30 B/s) ab. `letzte`: die oberste Leinwand, in der Stube steht die Welt darunter still. */
async function film(s: Page, name: string, sekunden: number, letzte = false): Promise<void> {
  const roh: string = await s.evaluate(async ([sek, letzte]: [number, boolean]) => {
    const alle = [...document.querySelectorAll('canvas')], c = letzte ? alle.at(-1)! : alle.sort((a, b) => b.width * b.height - a.width * a.height)[0]!, teile: Blob[] = [];
    const m = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 24_000_000 }); m.ondataavailable = e => teile.push(e.data);
    const fertig = new Promise(ok => { m.onstop = ok; }); m.start(500); await new Promise(ok => setTimeout(ok, sek * 1000)); m.stop(); await fertig;
    return new Promise<string>(ok => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1]!); l.readAsDataURL(new Blob(teile)); });
  }, [sekunden, letzte]);
  writeFileSync(`${ziel}/${name}.webm`, Buffer.from(roh, 'base64')); melde('Film', name, (roh.length * .75 / 1e6).toFixed(1), 'MB');
}
/** Ausschnitt und Blickwinkel von `docs/bilder/zielbild/g150-magd-vorn-01.jpg` und `-profil-01.jpg` (das zweite ist rund 65 Grad gedreht, kein volles Profil). */
const PORTRAET = [['vorn', [0, 0, 1]], ['profil', [.91, 0, .42]]] as const;

const meter = (ort: readonly number[]): [number, number] => { const [su, w, no, o] = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')).bbox as [number, number, number, number], [la, lo] = ort as [number, number]; return [((lo - w) / (o - w) - .5) * (o - w) * 111320 * Math.cos((su + no) / 2 * Math.PI / 180), ((no - la) / (no - su) - .5) * (no - su) * 111320]; };
/** Aufrufe, Dreiecke und Texturen eines ganzen Bildes über alle Durchgänge. */
const bildlast = (s: Page) => s.evaluate(() => new Promise(ok => { const r = (window as any).__r, war = r.info.autoReset; requestAnimationFrame(() => { r.info.autoReset = false; r.info.reset(); requestAnimationFrame(() => { const { calls, triangles } = r.info.render, m = { ...r.info.memory }; r.info.autoReset = war; ok({ aufrufe: calls, dreiecke: triangles, texturen: m.textures, geometrien: m.geometries }); }); }); }));

/** Spielstand nach dem Wolf: Magd, Alte und Bursche stehen am Bach beisammen. */
const amBach = (versatz: [number, number]) => { const wolf = meter(STUECK.wolf.bach.ort); return stand(.6, [wolf[0] + versatz[0], wolf[1] + versatz[1]], kennt('mulde-zugesagt'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' } }); };
/** Neben dem Wirt vor seiner Tür, klarer Tag, die feine Fassung zu sehen (D1226). Dort liegt der Schatten des Hauses. */
async function beimWirt(b: any, unterwegs = false): Promise<Page> {
  const { plaetze, wege } = JSON.parse(readFileSync('content/bewohner/dorf-wirt.json', 'utf8')), o = meter(unterwegs ? wege[0].punkte[1] : plaetze.tuer.ort), s = await lade(b, stand(unterwegs ? .088 : .45, [o[0] + 4, o[1] - 6]), false, unterwegs ? '&belichtung=9' : '&stimmung=klartag'); // `stimmung` hält die Bewohner am Vormittag fest. Unterwegs ist er nur in der Früh, da ist es noch dunkel.
  if (unterwegs) { await s.waitForTimeout(4000); melde('Wirt', (await s.evaluate(() => { const e = (window as any).__figur('wirt').matrixWorld.elements; return [e[12], e[14]]; })).map((v: number, i: number) => +(v - o[i]!).toFixed(1)), 'm neben dem Wegpunkt'); }
  await s.waitForFunction(() => (window as any).__figur('wirt')?.getObjectByName('Nahfigur')?.visible, undefined, { timeout: 25_000 }); await s.waitForTimeout(1500); return s;
}
/** Stellt die Spielfigur `ab` Meter vor einen Bewohner an seinen Platz bei klarem Tag (D1353). Erst ein Ladegang, um zu sehen, wo er wirklich steht. */
async function vorDerTuer(b: any, wer: string, ab: number, zusatz = '', platz?: [number, number]): Promise<{ s: Page; platz: [number, number] }> {
  const { plaetze } = JSON.parse(readFileSync(`content/bewohner/dorf-${wer}.json`, 'utf8')), o = meter((plaetze.haus ?? plaetze.werkstatt).ort), da = async (s: Page) => { await s.waitForFunction((wer: string) => (window as any).__figur(wer), wer, { timeout: 25_000 }); await s.waitForTimeout(3500); };
  if (!platz) { const s = await lade(b, stand(.45, [o[0] + 3, o[1] + 3]), false, '&stimmung=klartag' + zusatz); await da(s); platz = await s.evaluate(([wer, ab]: [string, number]) => { const e = (window as any).__figur(wer).matrixWorld.elements; return [e[12] - e[8] * ab, e[14] - e[10] * ab]; }, [wer, ab]) as [number, number]; await s.context().close(); }
  const s = await lade(b, stand(.45, platz), false, '&stimmung=klartag' + zusatz); await da(s); return { s, platz };
}
/** Hält den Wirt an und dreht ihn um `grad` neben die Sonne; alles andere verschwindet samt Schatten. So steht er wie auf freiem Feld. */
const freiInDerSonne = (s: Page, grad = 35, wer = 'wirt') => s.evaluate(([grad, wer]: [number, string]) => new Promise<void>(ok => {
  const w = window as any, f = w.__figur(wer), da = new Set(); f.traverse((o: any) => da.add(o)); let sonne: any;
  w.__szene.traverse((o: any) => { if (o.isDirectionalLight) sonne ??= o; if (o.isMesh || o.isPoints || o.isSprite || o.isLine) { o.__maske ??= o.layers.mask; o.layers.mask = da.has(o) ? o.__maske : 0; } });
  w.__starr = { wer }; const warte = () => { if (!w.__starr.l) return requestAnimationFrame(warte);
    const m = w.__starr.l.find(([o]: any) => o === f)[1], e = m.elements, M = m.constructor, V = f.position.constructor, p = new V().setFromMatrixPosition(m), z = new V().setFromMatrixPosition(sonne.matrixWorld).sub(new V().setFromMatrixPosition(sonne.target.matrixWorld));
    const winkel = Math.atan2(z.x, z.z) - Math.atan2(-e[8], -e[10]) + grad * Math.PI / 180, d = new M().makeTranslation(p).multiply(new M().makeRotationY(winkel)).multiply(new M().makeTranslation(p.clone().negate()));
    for (const [, q] of w.__starr.l) q.premultiply(d); ok(); }; warte();
}), [grad, wer]);
/** Die Spielfigur wie in `STANDARD_HELD`, ohne getönte Kleidung (D1239). */
const vorgabe = (s: Spielstand) => ({ ...s, held: { ...s.held!, haut: .4, kleidfarbe: undefined } }) as Spielstand;
/** Zeiten von `n` Bildern in ms, aufsteigend. */
const bilder = (s: Page, n: number): Promise<number[]> => s.evaluate((n: number) => new Promise(ok => { const t: number[] = []; let v = 0; const f = (z: number) => { if (v) t.push(z - v); v = z; if (t.length < n) requestAnimationFrame(f); else ok(t.sort((x, y) => x - y)); }; requestAnimationFrame(f); }), n);
const FEINE = ['magd', 'bursche', 'alte'], KANTEN = ['', 'msaa4', 'smaa'];

/** Aus 70 m auf Magd, Alte und Bursche zurennen und jedes Bild aufzeichnen; danach Last der Gruppe nah gegen fern. */
async function zurennen(arten: string[], profil: boolean, frei = true, frisch = false): Promise<void> {
  const wolf = meter(STUECK.wolf.bach.ort), leute = ['magd', 'alte', 'bursche'];
  let b = await starte(frei);
  for (const [nr, zusatz] of arten.entries()) {
    if (frisch && nr) { await b.close(); b = await starte(frei); }
    melde('Auslagerung', execFileSync('sysctl', ['-n', 'vm.swapusage'], { encoding: 'utf8' }).trim());
    const s = await lade(b, amBach([-55, 43]), false, zusatz); await s.waitForTimeout(4000); melde('--', zusatz || 'neu');
    const cdp = profil ? await s.context().newCDPSession(s) : null; let marke = 0;
    if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); marke = await s.evaluate('(function markeStart() { const t = performance.now(); while (performance.now() - t < 25); return t; })()'); }
    const p = await s.evaluate((leute: string[]) => { const w = window as any, o = w.__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)), g = leute.map(n => w.__szene.getObjectByName('bewohner:dorf-' + n)); let kam: any; w.__szene.traverse((q: any) => { if (q.isPerspectiveCamera) kam ??= q; }); w.__lauf = []; let v = performance.now(), an = true; w.__laufAus = () => { an = false; };
      const f = (n: number) => { w.__lauf.push([n - v, v, ...g.map((q: any) => { const e = q?.matrixWorld.elements, fein = q?.getObjectByName('Nahfigur'); return [e ? Math.hypot(e[12] - o.position.x, e[14] - o.position.z) : -1, !fein ? 0 : fein.visible ? 2 : 1]; })]); v = n; if (an) requestAnimationFrame(f); }; requestAnimationFrame(f);
      return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; }, leute);
    const weg = await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] - 3, wolf[1] + 3.4]] } as any, { zeitlimitMs: 45_000 } as any).then((x: any) => x.fehler ?? 'angekommen'); await s.waitForTimeout(3000);
    const l: [number, number, ...[number, number][]][] = await s.evaluate(() => { (window as any).__laufAus(); return (window as any).__lauf; }); const z = l.slice(5).map(x => x[0]).sort((x, y) => x - y); melde('Weg', weg, l.length, 'Bilder, Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms');
    if (!zusatz) leute.forEach((n, i) => { const bei = (k: number) => { const q = l.findIndex(x => (x[2 + i] as [number, number])[1] >= k); return q < 0 ? 'nie' : `${(l[q]![2 + i] as [number, number])[0].toFixed(0)} m`; }; melde(n, 'geladen bei', bei(1), 'gezeigt bei', bei(2), 'Abstand zur Spielfigur, die Kamera steht dahinter'); });
    melde('langsame Grafikaufrufe unterwegs:', JSON.stringify(await s.evaluate((ab: number) => (window as any).__zaeh.filter((z: any) => z[0] > ab), l[5]![1])));
    const lang = l.map((x, i) => [x[0], i] as const).slice(5).filter(x => x[0] > 30); melde('Bilder über 30 ms (ms, Bild, Stand der drei, Meter zur Magd):', lang.map(([ms, i]) => `${ms.toFixed(0)}@${i}[${l[i]!.slice(2).map(q => (q as number[])[1]).join('')}]${(l[i]![2] as number[])[0]!.toFixed(0)}m`).join(' ')); melde('über 50 ms:', lang.filter(x => x[0] > 50).length);
    if (cdp) {
      const { profile } = await cdp.send('Profiler.stop') as any, knoten = new Map<number, any>(profile.nodes.map((n: any) => [n.id, n])), eltern = new Map<number, number>(); for (const n of profile.nodes) for (const k of n.children ?? []) eltern.set(k, n.id);
      const name = (n: any) => `${n.callFrame.functionName || '(namenlos)'}:${n.callFrame.lineNumber}`, kette = (id: number) => { const a: string[] = []; for (let k: number | undefined = id; k; k = eltern.get(k)) a.push(name(knoten.get(k))); return a; };
      let zeit = profile.startTime, null0 = 0; const proben: [number, number, number][] = profile.samples.map((id: number, i: number) => { const d = profile.timeDeltas[i]; zeit += d; if (!null0 && kette(id).some(x => x.startsWith('markeStart'))) null0 = zeit; return [zeit, d, id]; });
      if (!null0) melde('ACHTUNG Zeitmarke fehlt im Profil');
      for (const [ms, i] of lang.filter(x => x[0] > 80)) { const von = null0 + (l[i]![1] - marke) * 1000 - 2000, bis = von + ms * 1000 + 4000, selbst = new Map<string, number>(), ganz = new Map<string, number>();
        for (const [t, d, id] of proben) { if (t < von || t > bis) continue; const k = kette(id); selbst.set(k[0]!, (selbst.get(k[0]!) ?? 0) + d); for (const x of new Set(k)) ganz.set(x, (ganz.get(x) ?? 0) + d); }
        const top = (m: Map<string, number>, n: number) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`).join(' | '); melde(`# ${ms.toFixed(0)} ms @${i} selbst:`, top(selbst, 14)); melde('  ganz:', top(ganz, 34)); }
    }
    if (!profil && !zusatz) { await s.screenshot({ path: `${ziel}/gruppe.png` }); const mit = await bildlast(s) as any; await s.evaluate((leute: string[]) => { for (const n of leute) (window as any).__szene.getObjectByName('bewohner:dorf-' + n)?.traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = false; if (o.name === 'Fernfigur_Feet') o.visible = true; }); }, leute); const fern = await bildlast(s) as any;
      melde('Gruppe fein', mit); melde('dieselben als Fernfiguren', fern); melde('Unterschied: Aufrufe', mit.aufrufe - fern.aufrufe, 'Dreiecke', mit.dreiecke - fern.dreiecke); }
    await s.context().close();
  }
  await b.close();
}

const FAELLE: Record<string, () => Promise<void>> = {
  /** D739 am Haar: gleiche Haltung, gleiche Kamera, ohne Glättung, MSAA 4× und SMAA. Kopf formatfüllend und aus Gesprächsweite, dazu das Kriechen der Kanten bei ruhig wandernder Kamera. */
  async kanten() {
    const b = await starte(false);
    for (const art of KANTEN) {
      const s = await lade(b, amBach([5, 5]), false, art && '&kanten=' + art); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => (window as any).__szene.getObjectByName('bewohner:dorf-' + n)?.getObjectByName('Nahfigur')?.visible), FEINE, { timeout: 25_000 }).catch(() => melde('ACHTUNG', art, 'nicht alle fein')); await s.waitForTimeout(1500);
      for (const wer of FEINE) {
        await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
        await blicke(s, { wer, kopf: true, weg: [-.7, .1, 1], ab: 1.8, fov: 16 }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/kanten-${art || 'aus'}-${wer}-nah.png` });
        // Gesprächsweite mit der Brennweite des Spiels; je Bild ein Zehntelgrad weiter. Der zweite Unterschied der Helligkeit misst, was springt statt wandert.
        const reihe: Buffer[] = []; for (let i = 0; i < 9; i++) { const a = -.6 + i * .00175; await blicke(s, { wer, kopf: true, weg: [Math.sin(a), .12, Math.cos(a)], ab: 3.6, fov: 45 }); await s.waitForTimeout(90); reihe.push(await s.screenshot()); }
        writeFileSync(`${ziel}/kanten-${art || 'aus'}-${wer}-weit.png`, reihe[0]!); const roh = await Promise.all(reihe.map(q => sharp(q).extract({ left: 675, top: 385, width: 90, height: 90 }).greyscale().raw().toBuffer())); let sum = 0, stark = 0, n = 0;
        for (let k = 1; k < 8; k++) for (let i = 0; i < roh[0]!.length; i++) { const d = Math.abs(roh[k - 1]![i]! - 2 * roh[k]![i]! + roh[k + 1]![i]!); sum += d; if (d > 40) stark++; n++; }
        melde('Kanten', art || 'aus', wer, 'Kriechen', (sum / n).toFixed(2), 'springende Punkte', (100 * stark / n).toFixed(2) + ' %'); await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
      }
      await s.context().close();
    }
    await b.close();
  },
  /** Bildpaar D929 im Spiel: dieselben Leute ohne und mit den neuen Modellen, gleiche Kamera, gleiche Uhr. */
  async paar() {
    const b = await starte(false), wirt = meter(JSON.parse(readFileSync('content/orte/dorf-wirt.json', 'utf8')).ort);
    for (const [art, zusatz] of [['alt', '&heldfein=0'], ['neu', '']] as const) {
      const s = await lade(b, amBach([5, 5]), false, zusatz); await leinwand(s); await s.waitForTimeout(6000);
      const foto = async (q: Page, wer: string) => { for (const [name, blick] of [['ganz', { weg: [-.55, .1, 1], hoch: .95, ab: 3.4 }], ['kopf', { weg: [-.55, .05, 1], kopf: true, ab: 1.8, fov: 18 }], ['ruecken', { weg: [.4, .15, -1], hoch: .95, ab: 3.4 }]] as const) { await blicke(q, { wer, ...blick }); await q.waitForTimeout(500); await q.screenshot({ path: `${ziel}/paar-${wer}-${name}-${art}.png` }); } await blicke(q, null); };
      await foto(s, 'bursche'); await foto(s, 'alte'); await s.context().close();
      // Der Wirt steht in seiner Stube, einem eigenen Raum hinter dem Ortsfenster.
      const w = await lade(b, stand(.6, [wirt[0] + 1, wirt[1] + 1]), false, zusatz); await w.waitForTimeout(3000); const vor = await w.locator('canvas').count(); await w.keyboard.press('KeyF'); await w.waitForTimeout(6000);
      melde('Stube', art, 'Leinwände', vor, 'danach', await w.locator('canvas').count()); await w.screenshot({ path: `${ziel}/paar-wirt-stube-${art}.png` }); // Ohne Dialog und Weichzeichner davor, sonst sieht man die Figur nicht scharf.
      await w.evaluate(() => { const c = [...document.querySelectorAll('canvas')].at(-1)!; for (const e of document.querySelectorAll<HTMLElement>('body *')) if (!e.contains(c) && e !== c) e.style.visibility = 'hidden'; else { e.style.filter = 'none'; e.style.backdropFilter = 'none'; } c.style.visibility = 'visible'; }); await w.waitForTimeout(400); await w.screenshot({ path: `${ziel}/paar-wirt-klar-${art}.png` }); await w.context().close();
    }
    await b.close();
  },
  /** D923: Kleidung der Spielfigur alt gegen neu (`--held=<glb>`): vorn, Rücken, Porträt in Vorgabelicht und klarem Tag, ein Lauf mit der Spielkamera, danach die Bildzeit ungedeckelt im Wechsel. */
  async heldkleid() {
    if (!HELDNEU) throw new Error('--held=<glb> fehlt');
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort);
    for (const art of ['alt', 'neu']) for (const licht of ['', 'klartag']) {
      ersatz = art === 'neu' ? HELDNEU : null; const s = await lade(b, amBach([-14, 12]), false, licht && '&stimmung=' + licht); await leinwand(s); await s.waitForTimeout(4000); const n = `held-${licht || 'vorgabe'}`;
      for (const [name, blick] of [['vorn', { weg: [-.55, .12, 1], hoch: .95, ab: 3.2 }], ['ruecken', { weg: [.5, .15, -1], hoch: .95, ab: 3.2 }], ['oben', { weg: [-.6, .1, 1], hoch: 1.3, ab: 1.7, fov: 34 }]] as const) { await blicke(s, { wer: 'held', ...blick }); await s.waitForTimeout(700); await s.screenshot({ path: `${ziel}/${n}-${name}-${art}.png` }); }
      await blicke(s, null); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/${n}-spiel-${art}.png` });
      if (licht) { const p = await s.evaluate(() => { const g = (window as any).__figur('held'); return { x: g.parent.position.x, z: g.parent.position.z, gier: g.rotation.y }; });
        const lauf = laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] + 4, wolf[1] + 3.4]] } as any, { zeitlimitMs: 20_000 } as any).then((x: any) => x.fehler ?? 'angekommen', (f: Error) => f.message); for (let i = 0; i < 4; i++) { await s.waitForTimeout(450); await s.screenshot({ path: `${ziel}/held-lauf${i}-${art}.png` }); } melde('Lauf', art, await lauf); }
      await s.context().close();
    }
    await b.close(); const c = await starte(true);
    for (const art of ['alt', 'neu', 'neu', 'alt']) { ersatz = art === 'neu' ? HELDNEU : null; const s = await lade(c, amBach([-14, 12])); await s.waitForTimeout(5000);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 700) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); }));
      melde('Bildzeit', art, 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms', await bildlast(s)); await s.context().close(); }
    ersatz = null; await c.close();
  },
  /** D932: Kleidung der Spielfigur im Gehen und Rennen, klarer Tag, Kamera läuft schräg hinten und seitlich mit. `--held=<glb>` ist hier die alte Fassung. */
  async gang() {
    if (!HELDNEU) throw new Error('--held=<glb> (alte Fassung) fehlt');
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort);
    for (const art of ['alt', 'neu']) {
      ersatz = art === 'alt' ? HELDNEU : null;
      // Auf der offenen Wiese beginnen, im Wald davor war die Figur schwarz.
      for (const [gangart, weg, start] of [['gehen', [.75, .12, -1], [-32, 25]], ['rennen', [1, .1, -.25], [-46, 36]]] as const) {
      const s = await lade(b, amBach([...start]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForTimeout(4000);
      const ort = () => s.evaluate(() => { const g = (window as any).__figur('held'); return { x: g.parent.position.x, z: g.parent.position.z, gier: g.rotation.y }; });
        const p = await ort(); if (gangart === 'rennen') await s.keyboard.down('ShiftLeft'); await blicke(s, { wer: 'held', weg, hoch: .95, ab: 3 });
        const lauf = laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] - 3, wolf[1] + 3.4]] } as any, { zeitlimitMs: 7000 } as any).then((x: any) => x.fehler ?? 'angekommen', (f: Error) => f.message);
        await s.waitForTimeout(1200); const v = await ort(), t = Date.now(); await film(s, `gang-${gangart}-${art}`, 4); const n = await ort(); melde(gangart, art, (Math.hypot(n.x - v.x, n.z - v.z) / (Date.now() - t) * 1000).toFixed(2), 'm/s', String(await lauf).slice(0, 80)); if (gangart === 'rennen') await s.keyboard.up('ShiftLeft'); await s.context().close();
      }
    }
    ersatz = null; await b.close();
  },
  /** D932: die fünf feinen Figuren im klaren Tag aus der Sicht ihrer Vorlagen: ganze Figur, Gesicht von vorn und im Halbprofil. Der Wirt steht in seiner Stube mit deren Licht. */
  async tafel() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForTimeout(6000);
    await s.evaluate(() => (window as any).__szene.traverse((o: any) => { if (o.userData.tier) o.traverse((q: any) => { q.visible = false; }); })); // Der Wolf stand vor dem Burschen.
    for (const wer of ['held', ...FEINE]) {
      await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
      await blicke(s, { wer, weg: [0, .03, 1], hoch: .88, ab: 5.4, fov: 22 }); await s.waitForTimeout(500); await s.screenshot({ path: `${ziel}/tafel-${wer}-ganz.png` });
      for (const [n, weg] of PORTRAET) { await blicke(s, { wer, kopf: true, weg, ab: 1.8, fov: 18 }); await s.waitForTimeout(350); await s.screenshot({ path: `${ziel}/tafel-${wer}-${n}.png` }); }
      await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
    }
    await s.context().close(); const w = await stube(b);
    for (const [n, blick] of [['ganz', { weg: [0, .03, 1], ab: 2.6, fov: 40, tief: .5 }], ...PORTRAET.map(([n, weg]) => [n, { weg, ab: 1.3, fov: 25 }] as const)] as const) { await w.evaluate((b: unknown) => { (window as any).__stube = b; }, blick); await w.waitForTimeout(600); await w.locator('canvas').last().screenshot({ path: `${ziel}/tafel-wirt-${n}.png` }); }
    await b.close();
  },
  /** D1221: Woher kommen die Lichtlinien an Lid und Ohr im Schatten? Dieselben Gesichter, je eine Lichtquelle abgeschaltet: Sonne, Umgebung, Glanz der Umgebung (volle Rauheit). */
  async lichtlinien() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s); await s.waitForTimeout(6000);
    for (const wer of ['held', 'alte']) {
      await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
      for (const [n, weg] of PORTRAET) {
        await blicke(s, { wer, kopf: true, weg, ab: .6, fov: 20 });
        for (const art of ['jetzt', 'ohne-sonne', 'ohne-umgebung', 'ohne-glanz']) {
          const was = await s.evaluate(([wer, art]: any) => {
            const w = window as any, fest = (o: any, k: string) => { const alt = o[k]; Object.defineProperty(o, k, { get: () => 0, set() {}, configurable: true, enumerable: true }); w.__los.push(() => { delete o[k]; o[k] = alt; }); };
            for (const f of w.__los ?? []) f(); w.__los = []; const liste: string[] = [];
            if (art === 'ohne-sonne') w.__szene.traverse((o: any) => { if (o.isDirectionalLight) { fest(o, 'intensity'); liste.push(o.name || 'Sonne'); } });
            if (art === 'ohne-umgebung') { fest(w.__szene, 'environmentIntensity'); w.__szene.traverse((o: any) => { if (o.isHemisphereLight || o.isAmbientLight || o.isLightProbe) { fest(o, 'intensity'); liste.push(o.type); } }); liste.push('Umgebung ' + !!w.__szene.environment); }
            if (art === 'ohne-glanz') w.__figur(wer).traverse((o: any) => { if (o.name !== 'Kopf') return; const m = o.material, r = m.roughness, k = m.roughnessMap; m.roughness = 30; w.__los.push(() => { m.roughness = r; m.roughnessMap = k; }); liste.push(m.name + ' rau ' + r); });
            return liste.join(', ');
          }, [wer, art]);
          await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/licht-${wer}-${n}-${art}.png` }); if (n === 'vorn') melde(wer, art, was);
        }
      }
      await s.evaluate(() => { const w = window as any; for (const f of w.__los) f(); w.__los = []; w.__starr = null; }); await blicke(s, null);
    }
    await b.close();
  },
  /** D1221: Selbstschatten der Köpfe an und aus im selben Bild: Das Eckfeld `_frei` auf null lässt alles offen, wie `?selbstschatten=0`. */
  async selbstschatten() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await warteNah(s); await s.waitForTimeout(6000);
    await s.evaluate(() => (window as any).__szene.traverse((o: any) => { if (o.userData.tier) o.traverse((q: any) => { q.visible = false; }); }));
    for (const wer of ['held', 'magd', 'alte', 'bursche']) {
      await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
      for (const [n, weg] of [...PORTRAET, ['andere', [-.7, 0, .7]]] as [string, [number, number, number]][]) {
        await blicke(s, { wer, kopf: true, weg, ab: .8, fov: 24 });
        for (const an of [false, true]) { const z = await schalteSchatten(s, wer, an); await s.waitForTimeout(350); await s.screenshot({ path: `${ziel}/selbst-${wer}-${n}-${an ? 'mit' : 'ohne'}.png` }); if (n === 'vorn' && !z) melde('Eckfeld fehlt', wer); }
      }
      await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
    }
    await s.context().close(); await wirtsschatten(b); await b.close();
  },
  /** D1222: Augen aus der Nähe, je Figur mit mehreren Stärken der Himmelsspiegelung (`mat.userData.augenhimmel`); ohne diesen Wert (früherer Bau) ein Bild. */
  async augen() {
    const stelle = (s: Page, wer: string, v: number) => s.evaluate(([wer, v]: any) => { const w = window as any; let da = false; (wer === 'wirt' ? w.__stubenszene : w.__figur(wer)).traverse((o: any) => { const u = o.name === 'Kopf' && o.material?.userData.augenhimmel; if (u) { u.value = v; da = true; } }); return da; }, [wer, v]);
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await warteNah(s); await s.waitForTimeout(6000);
    const reihe = async (p: Page, wer: string, n: string, bild: (pfad: string) => Promise<unknown>) => { for (const v of [0, 6, 12]) { const da = await stelle(p, wer, v); await p.waitForTimeout(300); await bild(`${ziel}/auge-${wer}-${n}-${v}.png`); if (!da) return; } };
    for (const wer of ['held', 'magd', 'alte', 'bursche']) {
      await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
      for (const [n, weg] of [['vorn', [0, 0, 1]], ['schraeg', [.6, 0, .8]]] as [string, [number, number, number]][]) { await blicke(s, { wer, kopf: true, weg, ab: .5, fov: 24 }); await s.waitForTimeout(250); await reihe(s, wer, n, pfad => s.screenshot({ path: pfad })); }
      await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
    }
    await s.context().close(); const w = await stube(b); await w.evaluate(() => { (window as any).__stube = { weg: [0, 0, 1], ab: .5, fov: 24 }; }); await w.waitForTimeout(500); await reihe(w, 'wirt', 'vorn', pfad => w.locator('canvas').last().screenshot({ path: pfad })); await b.close();
  },
  /** D1221: nur der Wirt in seiner Stube. */
  async selbstwirt() { const b = await starte(false); await wirtsschatten(b); await b.close(); },
  /** D1238: Lider je `--wer=` von vorn, offen, halb und zu, dazu ein Film: zwei Lidschläge im Spieltempo, zwei fünfmal langsamer. Der Wirt in seiner Stube. */
  async vergleich() {
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort), datei = `${ziel}/kamera.json`, kam: Record<string, any> = ALS === 'ohne' ? {} : JSON.parse(readFileSync(datei, 'utf8'));
    const lage = (s: Page, wer: string) => s.evaluate((wer: string) => { const f = (window as any).__figur(wer), e = f.matrixWorld.elements, k = f.getObjectByName('Head').matrixWorld.elements, l = Math.hypot(e[8], e[10]); return { x: e[12], z: e[14], vx: -e[8] / l, vz: -e[10] / l, kopf: [k[12], k[13] + .075, k[14]] }; }, wer);
    let s = await lade(b, vorgabe(amBach([5, 5]))); await leinwand(s); await s.waitForTimeout(9000);
    await s.evaluate(() => (window as any).__szene.traverse((o: any) => { if (o.userData.tier) o.traverse((q: any) => { q.visible = false; }); }));
    for (const wer of ['held', ...FEINE]) {
      await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(200); // Die Alte bewegt sich, zwischen Messung und Bild war sie weiter.
      const l = await lage(s, wer); if (ALS === 'ohne') { const d = [l.vx + .55 * l.vz, l.vz - .55 * l.vx]; kam[wer] = { ...l, gier: Math.atan2(-d[0]!, -d[1]!) * 180 / Math.PI }; } const k = kam[wer];
      melde(wer, 'Kopf gegen die andere Seite versetzt um', l.kopf.map((v: number, i: number) => +((v - k.kopf[i]) * 100).toFixed(1)), 'cm, fein:', await s.evaluate((wer: string) => { let n = ''; (window as any).__figur(wer).traverse((o: any) => { if (/^(Nahfigur|Straehnen|Wimpern|Kopf)$/.test(o.name) && !n.includes(o.name)) n += o.name + ' '; }); return n; }, wer));
      await blicke(s, { um: l.kopf, gier: k.gier, ab: 1.5, hoch: .04, fov: 22 }); await s.waitForTimeout(700); await s.screenshot({ path: `${ziel}/${ALS}-nah-${wer}.png` }); await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
    }
    await s.context().close();
    const o = meter(JSON.parse(readFileSync('content/bewohner/dorf-wirt.json', 'utf8')).plaetze.tuer.ort);
    for (const wer of ['held', ...FEINE, 'wirt']) {
      if (wer === 'wirt' && ALS === 'ohne') { s = await lade(b, vorgabe(stand(.45, [o[0] + 4, o[1] - 6]))); await s.waitForTimeout(3000); kam.wirt = await lage(s, wer); await s.context().close(); }
      const k = kam[wer === 'held' ? 'bursche' : wer], seite = wer === 'held' ? 4.5 : 1.1, vor = (m: number) => [k.x + k.vx * m - k.vz * seite, k.z + k.vz * m + k.vx * seite] as [number, number], [x, z] = vor(6), ziel2 = vor(2.8); // Seitlich vorbei, sonst verdeckt die Spielfigur die andere.
      s = await lade(b, vorgabe(wer === 'wirt' ? stand(.45, [x, z]) : amBach([x - wolf[0], z - wolf[1]]))); await leinwand(s); await s.waitForTimeout(2500);
      const p = await s.evaluate(() => { const g = (window as any).__figur('held'); return { x: g.parent.position.x, z: g.parent.position.z, gier: g.rotation.y }; });
      const weg = await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], ziel2] } as any, { zeitlimitMs: 12_000 } as any).then((q: any) => q.fehler ?? 'angekommen', (e: Error) => e.message); await s.waitForTimeout(3500);
      const n = await lage(s, 'held'); melde('Spielkamera', wer, String(weg).slice(0, 100), 'steht', Math.hypot(n.x - ziel2[0]!, n.z - ziel2[1]!).toFixed(2), 'm neben dem Ziel'); await s.screenshot({ path: `${ziel}/${ALS}-spiel-${wer}.png` }); await s.context().close();
    }
    if (ALS === 'ohne') writeFileSync(datei, JSON.stringify(kam));
    const w = await stube(b); await w.evaluate(() => { (window as any).__stube = { weg: [-.55, .05, 1], ab: 1.5, fov: 22 }; }); await w.waitForTimeout(700); await w.locator('canvas').last().screenshot({ path: `${ziel}/${ALS}-nah-wirt.png` }); await b.close();
  },
  async vergleichfilm() {
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort);
    const dreh = async (s: Page, wer: string) => {
      await s.evaluate((wer: string) => { const w = window as any, ab = performance.now(); w.__starr = { wer, ab, dreh: (t: number) => 38 * Math.sin(Math.max(0, t - .8) * 1.45) };
        w.__figur(wer).traverse((o: any) => { const i = o.name === 'Kopf' ? o.morphTargetDictionary?.Lidschluss : undefined; if (i === undefined) return; const schlag = (t: number) => t < 0 ? 0 : t < .08 ? t / .08 : t < .12 ? 1 : t < .3 ? 1 - (t - .12) / .18 : 0; o.onBeforeRender = () => { const t = (performance.now() - ab) / 1000; o.morphTargetInfluences.fill(0); o.morphTargetInfluences[i] = Math.max(schlag(t - 1), schlag(t - 3), schlag(t - 5.1)); }; }); }, wer);
      await blicke(s, { wer, weg: [-.25, .04, 1], hoch: 1.55, ab: 1.5, fov: 26, fest: true }); await s.waitForTimeout(350); await film(s, `${ALS}-film-${wer}`, 5); await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null);
    };
    let s = await lade(b, vorgabe(amBach([5, 5]))); const nur = (n: string) => WER.length < 2 && WER[0] === 'magd' || WER.includes(n); await leinwand(s); await s.waitForTimeout(9000); await s.evaluate(() => (window as any).__szene.traverse((o: any) => { if (o.userData.tier) o.traverse((q: any) => { q.visible = false; }); }));
    for (const wer of ['held', ...FEINE]) if (nur(wer)) await dreh(s, wer); await s.context().close();
    if (!nur('wirt')) { await b.close(); return; }
    const o = meter(JSON.parse(readFileSync('content/bewohner/dorf-wirt.json', 'utf8')).plaetze.tuer.ort); s = await lade(b, vorgabe(stand(.45, [o[0] + 4, o[1] - 6]))); await leinwand(s); await s.waitForTimeout(8000); await dreh(s, 'wirt'); await s.context().close();
    s = await lade(b, vorgabe(amBach([-32, 25]))); await leinwand(s); await s.waitForTimeout(4000); const p = await s.evaluate(() => { const g = (window as any).__figur('held'); return { x: g.parent.position.x, z: g.parent.position.z, gier: g.rotation.y }; });
    await blicke(s, { wer: 'held', weg: [.75, .1, .8], hoch: .95, ab: 3.2 }); const weg = laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] - 3, wolf[1] + 3.4]] } as any, { zeitlimitMs: 7500 } as any).then((x: any) => x.fehler ?? 'angekommen', (e: Error) => e.message); await s.waitForTimeout(1300); await film(s, `${ALS}-film-gang`, 5); melde('Gang', String(await weg).slice(0, 80)); await b.close();
  },
  async schalterzeit() {
    const wolf = meter(STUECK.wolf.bach.ort), datei = `${ziel}/zeitort.json`; let ort: any = null; try { ort = JSON.parse(readFileSync(datei, 'utf8')); } catch { /* erster Lauf */ }
    for (const art of ALS === 'mit' ? ['mit', 'ohne'] : ['ohne', 'mit']) {
      const zusatz = art === 'mit' ? '&straehnen=1&tierfein=0&stimmung=klartag' : '&heldfein=0&straehnen=0&tierfein=0&stimmung=klartag', b = await starte(true);
      if (!ort) { const s = await lade(b, vorgabe(amBach([5, 5])), false, zusatz); await s.waitForTimeout(3000); const [x, z] = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; ort = { x, z }; await s.context().close(); }
      const netz = (globalThis as any).__netz = [] as string[], t0 = Date.now(), s = await lade(b, vorgabe(amBach([ort.x - wolf[0], ort.z - wolf[1]])), false, zusatz), spielbarMs = Date.now() - t0;
      if (art === 'mit') await s.waitForFunction(() => { const w = window as any; let n = 0; w.__figur('magd').traverse((o: any) => { if (o.name === 'Straehnen') n++; }); return n && ['magd', 'bursche', 'alte'].every(k => w.__figur(k)?.getObjectByName('Nahfigur')?.visible); }, undefined, { timeout: 60_000 });
      const feinMs = Date.now() - t0; await s.waitForTimeout(7000);
      const gross = (u: string) => { try { return readFileSync(dist + decodeURIComponent(new URL(u).pathname)).length; } catch { return 0; } }, wege = [...new Set(netz.filter(u => u.startsWith('http')).map(u => u.split('?')[0]!))], figuren = wege.filter(u => u.includes('/figuren/'));
      melde('Laden', art, 'spielbar', (spielbarMs / 1000).toFixed(1), 's, alle Köpfe', (feinMs / 1000).toFixed(1), 's, Dateien', wege.length, 'gesamt', (wege.reduce((a, u) => a + gross(u), 0) / 1e6).toFixed(1), 'MB, Figuren', (figuren.reduce((a, u) => a + gross(u), 0) / 1e6).toFixed(2), 'MB:', figuren.map(u => `${u.split('/').pop()} ${(gross(u) / 1000).toFixed(0)}`).join(', '));
      for (let i = 0; i < 3; i++) { melde('Haltung', art, await s.evaluate(() => ['held', 'magd', 'bursche', 'alte'].map(n => { const f = (window as any).__figur(n), e = f.matrixWorld.elements, k = f.getObjectByName('Head').matrixWorld.elements, b = f.getObjectByName('pelvis')?.matrixWorld.elements; return `${n} Ort ${e[12].toFixed(2)}/${e[14].toFixed(2)} Kopf ${(k[13] - e[13]).toFixed(2)} Becken ${b ? (b[13] - e[13]).toFixed(2) : '?'}`; }))); await s.waitForTimeout(700); }
      const mitte = await s.evaluate(() => { const [m, h] = ['magd', 'held'].map(n => (window as any).__figur(n).getObjectByName('Head').matrixWorld.elements); return [0, 1, 2].map(i => (h[12 + i] + m[12 + i]) / 2); });
      if (ort.gier === undefined && art === 'mit') { const rund: [number, number][] = []; for (let g = 0; g < 360; g += 30) { await blicke(s, { um: mitte, gier: g, ab: 1.6 }); await s.waitForTimeout(250); rund.push([g, (await bilder(s, 40))[20]!]); } ort.gier = [...rund].sort((x, y) => y[1] - x[1])[0]![0]; melde('Rundum 1,6 m', rund.map(([g, t]) => `${g}°:${t.toFixed(1)}`).join(' ')); writeFileSync(datei, JSON.stringify(ort)); }
      const orte: [string, any][] = [['Spielkamera', null]]; if (ort.gier !== undefined) orte.push(['langsamste Richtung 1,6 m', { um: mitte, gier: ort.gier, ab: 1.6 }], ['langsamste Richtung 1 m', { um: mitte, gier: ort.gier, ab: 1 }]);
      for (const [name, blick] of orte) { await blicke(s, blick); await s.waitForTimeout(800); const z = await bilder(s, 400); melde('Zeit', art, name, 'Median', z[200]!.toFixed(1), '95 %', z[380]!.toFixed(1), 'ms', await bildlast(s)); }
      await blicke(s, null); await s.keyboard.press('KeyF'); await s.waitForTimeout(3500); const offen = await s.evaluate(() => !!document.querySelector('[role="dialog"][data-knoten]')), z = await bilder(s, 400); melde('Zeit', art, 'Gespräch', offen ? '' : 'FENSTER ZU', 'Median', z[200]!.toFixed(1), '95 %', z[380]!.toFixed(1), 'ms'); await b.close();
    }
    (globalThis as any).__netz = undefined;
  },
  /** Bildzeit in der langsamsten Nahrichtung am Waldrand, aufgeteilt: je Lauf ist ein Bauteil von Spielfigur und Magd nicht gezeichnet (D1345). */
  async anteile() {
    const wolf = meter(STUECK.wolf.bach.ort), datei = `${ziel}/zeitort.json`; let ort: any = null; try { ort = JSON.parse(readFileSync(datei, 'utf8')); } catch { /* erster Lauf */ }
    const zusatz = '&heldfein=1&straehnen=1&tierfein=0&stimmung=klartag', b = await starte(true);
    if (!ort) { const s = await lade(b, vorgabe(amBach([5, 5])), false, zusatz); await s.waitForTimeout(3000); const [x, z] = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; ort = { x, z }; await s.context().close(); }
    const s = await lade(b, vorgabe(amBach([ort.x - wolf[0], ort.z - wolf[1]])), false, zusatz);
    await s.waitForFunction(() => { let n = 0; for (const k of ['magd', 'held']) { let f: any = null; try { f = (window as any).__figur(k); } catch { /* lädt noch */ } f?.traverse((o: any) => { if (o.name === 'Straehnen') n++; }); } return n === 2; }, undefined, { timeout: 60_000 }); await s.waitForTimeout(6000);
    const mitte = await s.evaluate(() => { const [m, h] = ['magd', 'held'].map(n => (window as any).__figur(n).getObjectByName('Head').matrixWorld.elements); return [0, 1, 2].map(i => (h[12 + i] + m[12 + i]) / 2); });
    if (ort.gier === undefined) { const rund: [number, number][] = []; for (let g = 0; g < 360; g += 30) { await blicke(s, { um: mitte, gier: g, ab: 1.6 }); await s.waitForTimeout(250); rund.push([g, (await bilder(s, 40))[20]!]); } ort.gier = [...rund].sort((x, y) => y[1] - x[1])[0]![0]; melde('Rundum 1,6 m', rund.map(([g, t]) => `${g}°:${t.toFixed(1)}`).join(' ')); writeFileSync(datei, JSON.stringify(ort)); }
    await blicke(s, { um: mitte, gier: ort.gier, ab: 1.6 }); await s.waitForTimeout(800); await s.screenshot({ path: `${ziel}/anteile-blick.png` });
    for (const weg of ['', '#rand' /* nur der weiche Haarrand (D1404) */, '^Straehnen$', '^Wimpern', '^Haar_', '^Kopf$', '_Feet$', '', '.', '^(Straehnen|Haar_)', '', '@.5', '@.3', '']) {
      const teil = weg.startsWith('@') ? +weg.slice(1) : 1;
      await s.evaluate((f: number) => { for (const k of ['magd', 'held']) (window as any).__figur(k).traverse((o: any) => { if (o.name !== 'Straehnen') return; const alt = o.__alt ??= o.onBeforeRender; o.onBeforeRender = (...a: any[]) => { alt.apply(o, a); if (f < 1) { o.geometry.setDrawRange(o.geometry.drawRange.start, Math.floor(o.geometry.drawRange.count * f / 6) * 6); o.material.userData.werte.uBreite.value /= f; } }; }); }, teil);
      await s.evaluate((m: string) => { const r = m && !/^[@#]/.test(m) ? new RegExp(m) : null; for (const k of ['magd', 'held']) (window as any).__figur(k).traverse((o: any) => { if (o.isMesh && !/huelle/i.test(o.name)) for (const q of [o.material].flat()) q.visible = !r?.test(o.name) && !(m === '#rand' && q.userData.haarrand); }); }, weg);
      await s.waitForTimeout(300); const z = await bilder(s, 160); if (teil < 1 || !weg) await s.screenshot({ path: `${ziel}/anteile-${teil}.png` }); melde('Zeit ohne', weg || 'nichts', 'Median', z[80]!.toFixed(1), '90 %', z[144]!.toFixed(1), 'ms', await bildlast(s));
    }
    await b.close();
  },
  async frisuren() {
    const b = await starte(false), st = amBach([5, 5]);
    for (const haar of ['SimpleParted', 'Buns', 'Buzzed', 'Kahl']) { const s = await lade(b, { ...st, held: { ...st.held!, haut: .4, kleidfarbe: undefined, haar } } as Spielstand, false, '&straehnen=1&stimmung=klartag'); await leinwand(s); await s.waitForTimeout(3500); await blicke(s, { wer: 'held', weg: [-.7, .08, 1], kopf: true, ab: 1.5, fov: 24 }); await s.waitForTimeout(500); await s.screenshot({ path: `${ziel}/frisur-${haar}.png` }); await s.context().close(); }
    await b.close();
  },
  async lider() {
    const b = await starte(false), setze = (p: Page, wer: string, wert: number | 'film') => p.evaluate(([wer, wert]: any) => {
      const w = window as any; w.__form = null; (wer === 'wirt' ? w.__stubenszene : w.__figur(wer)).traverse((o: any) => {
        if (o.name !== 'Kopf' || o.morphTargetDictionary?.Lidschluss === undefined) return; const ab = performance.now(), i = o.morphTargetDictionary.Lidschluss;
        const schlag = (t: number) => t < 0 ? 0 : t < .08 ? t / .08 : t < .12 ? 1 : t < .3 ? 1 - (t - .12) / .18 : 0;
        o.onBeforeRender = () => { const t = (performance.now() - ab) / 1000; o.morphTargetInfluences.fill(0); o.morphTargetInfluences[i] = wert === 'film' ? Math.max(schlag(t - .5), schlag(t - 1.3), schlag((t - 2.2) / 5), schlag((t - 4.2) / 5)) : wert; };
      });
    }, [wer, wert]);
    const reihe = async (p: Page, wer: string) => { for (const [n, v] of [['offen', 0], ['halb', .5], ['zu', 1]] as const) { await setze(p, wer, v); await p.waitForTimeout(250); await (wer === 'wirt' ? p.locator('canvas').last() : p).screenshot({ path: `${ziel}/${ALS}-lid-${wer}-${n}.png` }); } await setze(p, wer, 'film'); await film(p, `${ALS}-lidschlag-${wer}`, 6.2, wer === 'wirt'); };
    const draussen = WER.filter(w => w !== 'wirt'); if (draussen.length) {
      const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), draussen, { timeout: 40_000 }); await s.waitForTimeout(3000);
      for (const wer of draussen) { await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100); await blicke(s, { wer, kopf: true, weg: [.18, 0, 1], ab: .5, fov: 20 }); await s.waitForTimeout(250); await reihe(s, wer); await s.evaluate(() => { (window as any).__starr = null; }); await blicke(s, null); }
      await s.context().close();
    }
    if (WER.includes('wirt')) { const w = await stube(b); await w.evaluate(() => { (window as any).__stube = { weg: [.18, 0, 1], ab: .5, fov: 20 }; }); await w.waitForTimeout(500); await reihe(w, 'wirt'); }
    await b.close();
  },
  /** D934: Jede Form des Gesichts einzeln, voll ausgeschlagen, aus der Nähe. Gesetzt unmittelbar vor dem Zeichnen, sonst überschriebe sie der Lidschlag. */
  async mimik() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s); await s.waitForTimeout(6000);
    for (const wer of ['magd', 'alte', 'bursche']) {
      await blicke(s, { wer, kopf: true, weg: [-.45, 0, 1], ab: .62, fov: 32 });
      for (const form of ['Ruhe', 'Lidschluss', 'Laecheln', 'Ernst', 'Sorge', 'Lippen', 'Offen', 'Rund']) {
        const da = await s.evaluate(([w, f]: string[]) => { let k: any; (window as any).__figur(w).getObjectByName('Nahfigur')?.traverse((o: any) => { if (o.name === 'Kopf') k = o; }); if (!k) return false; k.onBeforeRender = () => { k.morphTargetInfluences.fill(0); const i = k.morphTargetDictionary[f!]; if (i !== undefined) k.morphTargetInfluences[i] = 1; }; return f === 'Ruhe' || f! in k.morphTargetDictionary; }, [wer, form]);
        if (!da) { melde('fehlt', wer, form); continue; } await s.waitForTimeout(180); await s.screenshot({ path: `${ziel}/mimik-${wer}-${form}.png`, clip: { x: 420, y: 120, width: 600, height: 660 } });
      }
    }
    await s.context().close(); const w = await stube(b); await w.evaluate(() => { (window as any).__stube = { weg: [-.45, 0, 1], ab: .62, fov: 32 }; });
    for (const form of ['Ruhe', 'Lidschluss', 'Laecheln', 'Ernst', 'Sorge', 'Offen', 'Rund']) { await w.evaluate((f: string) => { (window as any).__form = f; }, form); await w.waitForTimeout(250); await w.locator('canvas').last().screenshot({ path: `${ziel}/mimik-wirt-${form}.png` }); }
    await b.close();
  },
  /** D933: Bildzeit im offenen Gespräch ohne Bildschirmtakt, Spielkamera gegen Nahkamera, hin und zurück. */
  async gespraechzeit() {
    const wolf = meter(STUECK.wolf.bach.ort); let ort: [number, number] | null = null;
    for (const art of MAGDALT || HELDNEU || GEGEN ? ['jetzt', 'frueher', 'frueher', 'jetzt'] : ['alt', 'nah', 'nah', 'alt']) {
      magdalt = !!MAGDALT && art === 'frueher'; ersatz = art === 'frueher' ? HELDNEU ?? null : null; const b = await starte(true); if (!ort) { const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s); ort = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; await s.context().close(); }
      const s = await lade(b, amBach([ort[0] - wolf[0], ort[1] - wolf[1]]), false, '&stimmung=klartag' + (art === 'nah' || GEGEN ? '&gespraechsnah=1' : '') + (GEGEN && art === 'frueher' ? '&' + GEGEN : '')); await warteNah(s); await s.waitForTimeout(2500); await s.keyboard.press('KeyF'); await s.waitForTimeout(3500);
      const offen = await s.evaluate(() => !!document.querySelector('[role="dialog"][data-knoten]')), z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 400) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); }));
      melde('Bildzeit im Gespräch', art, offen ? '' : 'FENSTER ZU', 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms'); await b.close();
    }
    ersatz = null; magdalt = false;
  },
  /** D933: Gespräch mit der Magd, erst wie bisher, dann mit `?gespraechsnah=1`: Bilder mit Fenster vor, während und nach dem Gespräch, dazu ein Film von der Hinfahrt bis zum Weggehen und die Bildzeit am Bildschirmtakt. */
  async gespraech() {
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort); let s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s);
    const [x, z] = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; await s.context().close();
    for (const [art, zusatz] of [['alt', ''], ['nah', '&gespraechsnah=1']] as const) {
      s = await lade(b, amBach([x - wolf[0], z - wolf[1]]), false, '&stimmung=klartag' + zusatz); await warteNah(s); await s.waitForTimeout(2500);
      const lage = () => s.evaluate(() => { let k: any; (window as any).__szene.traverse((q: any) => { if (q.isPerspectiveCamera) k ??= q; }); const h = (window as any).__figur('magd').getObjectByName('Head').matrixWorld.elements; return { fenster: !!document.querySelector('[role="dialog"][data-knoten]'), kopf: h.slice(12, 15).map((v: number) => +v.toFixed(2)), kamera: k && [k.position.x, k.position.y, k.position.z, k.fov].map((v: number) => +v.toFixed(2)) }; });
      await s.screenshot({ path: `${ziel}/kamera-${art}-0.png` }); const f = film(s, `kamera-${art}`, 13); await s.waitForTimeout(400); await s.keyboard.press('KeyF');
      for (const [i, w] of [[1, 450], [2, 450], [3, 1600]] as const) { await s.waitForTimeout(w); await s.screenshot({ path: `${ziel}/kamera-${art}-${i}.png` }); } melde(art, await lage());
      await s.keyboard.press('Enter'); await s.waitForTimeout(1200); await s.screenshot({ path: `${ziel}/kamera-${art}-4.png` }); await s.waitForTimeout(2600); await s.keyboard.press('Escape'); await s.waitForTimeout(2000); await s.screenshot({ path: `${ziel}/kamera-${art}-5.png` }); melde(art, 'danach', await lage()); await f; await s.context().close();
    }
    await b.close();
  },
  /** D932: weicher Haarrand aus und an, ohne Kantenglättung, klarer Tag. Gesicht formatfüllend und aus Gesprächsweite, dazu das Kriechen bei wandernder Kamera (Mass wie in `kanten`) und die Bildzeit am Gesicht. */
  async haarrand() {
    for (const [art, zusatz] of [['hart', '&haarrand=0&stimmung=klartag'], ['weich', '&stimmung=klartag']] as const) {
      const b = await starte(false), s = await lade(b, amBach([5, 5]), false, zusatz); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => (window as any).__szene.getObjectByName('bewohner:dorf-' + n)?.getObjectByName('Nahfigur')?.visible), FEINE, { timeout: 25_000 }).catch(() => melde('ACHTUNG', art, 'nicht alle fein')); await s.waitForTimeout(1500);
      for (const wer of ['held', ...FEINE]) {
        await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(100);
        for (const [n, weg] of PORTRAET) { await blicke(s, { wer, kopf: true, weg, ab: 1.8, fov: 14 }); await s.waitForTimeout(350); await s.screenshot({ path: `${ziel}/rand-${art}-${wer}-${n}.png` }); }
        // Nur die Figur vor gleichem Grund: Hinter der Magd stand Wald, dessen Laub kroch stärker als ihr Haar.
        await s.evaluate((wer: string) => { const w = window as any, f = w.__figur(wer), da = new Set(); f.traverse((o: any) => da.add(o)); w.__weg = []; w.__szene.traverse((o: any) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !da.has(o)) { w.__weg.push([o, o.layers.mask]); o.layers.mask = 0; } }); }, wer);
        const reihe: Buffer[] = []; for (let i = 0; i < 9; i++) { const a = -.6 + i * .00175; await blicke(s, { wer, kopf: true, weg: [Math.sin(a), .12, Math.cos(a)], ab: 3.6, fov: 45 }); await s.waitForTimeout(90); reihe.push(await s.screenshot()); }
        writeFileSync(`${ziel}/rand-${art}-${wer}-weit.png`, reihe[0]!); const roh = await Promise.all(reihe.map(q => sharp(q).extract({ left: 675, top: 385, width: 90, height: 90 }).greyscale().raw().toBuffer())); let sum = 0, stark = 0, n = 0;
        for (let k = 1; k < 8; k++) for (let i = 0; i < roh[0]!.length; i++) { const d = Math.abs(roh[k - 1]![i]! - 2 * roh[k]![i]! + roh[k + 1]![i]!); sum += d; if (d > 40) stark++; n++; }
        melde('Haarrand', art, wer, 'Kriechen', (sum / n).toFixed(2), 'springende Punkte', (100 * stark / n).toFixed(2) + ' %'); await s.evaluate(() => { const w = window as any; w.__starr = null; for (const [o, m] of w.__weg) o.layers.mask = m; }); await blicke(s, null);
      }
      await b.close();
    }
    const messe = async (art: string, zusatz: string) => { const b = await starte(true), s = await lade(b, amBach([5, 5]), false, zusatz); await warteNah(s); await blicke(s, { wer: 'magd', kopf: true, weg: [-.55, .1, 1], ab: 1.2, fov: 45 }); await s.waitForTimeout(4000);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 600) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); })); melde('Bildzeit am Gesicht', art, 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms'); await b.close(); };
    for (const art of ['hart', 'weich', 'weich', 'hart']) await messe(art, art === 'hart' ? '&haarrand=0' : '');
  },
  /** Nah gegen fern bei 17,5 m für die übrigen Bewohner, jede Figur für das Bildpaar angehalten. */
  async wechselrest() {
    const b = await starte(false);
    for (const [leute, s] of [[['bursche', 'alte', 'magd'], await lade(b, amBach([5, 5]))]] as const) { await leinwand(s); await s.waitForTimeout(6000);
      for (const wer of leute) for (const [name, weg] of [['schraeg', [-.8, .12, 1]], ['ruecken', [.3, .12, -1]]] as const) {
        await blicke(s, { wer, weg, hoch: 1, ab: 17.5 }); await s.waitForTimeout(2000); await s.evaluate((wer: string) => { (window as any).__starr = { wer }; }, wer); await s.waitForTimeout(120); const bild: Buffer[] = [];
        for (const art of ['nah', 'nah2', 'fern']) { const da = await s.evaluate(({ nah, wer }: any) => { let n = 0; (window as any).__szene.getObjectByName('bewohner:dorf-' + wer).traverse((o: any) => { if (o.name === 'Nahfigur') { o.visible = nah; n |= 1; } if (o.name === 'Fernfigur_Feet') { o.visible = !nah; n |= 2; } }); return n; }, { nah: art !== 'fern', wer }); if (da !== 3) melde('ACHTUNG', wer, 'Fassungen da:', da); await s.waitForTimeout(80); bild.push(await s.screenshot({ path: `${ziel}/wechsel-${wer}-${name}-${art}.png` })); }
        await s.evaluate(() => { (window as any).__starr = null; }); const roh = await Promise.all(bild.map(q => sharp(q).extract({ left: 640, top: 370, width: 160, height: 160 }).removeAlpha().raw().toBuffer()));
        melde('Wechsel', wer, name, ...[1, 2].map(k => { let sum = 0; for (let i = 0; i < roh[0]!.length; i++) sum += Math.abs(roh[0]![i]! - roh[k]![i]!); return `${k === 1 ? 'Ruhe' : 'nah gegen fern'} ${(sum / roh[0]!.length).toFixed(1)}`; })); await blicke(s, null);
      }
    }
    await b.close();
  },
  /** Retina am Bach mit sichtbarer Umgebung. Für das Paar nur --mehr=kopflicht=0/1 wechseln. */
  async kopfzeit() {
    const b = await starte(false);
    try {
      const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag', true);
      await s.waitForFunction(() => (window as any).__figur('held')?.getObjectByName('Head'));
      await s.waitForTimeout(9000);
      for (const [name, blick] of [['spiel',null],['nah',{wer:'held',kopf:true,weg:[.4,0,1],ab:1.8,fov:14}]] as const) {
        await blicke(s, blick);
        await s.waitForTimeout(2000);
        const probe = await s.evaluate(async () => {
          const w = window as any, r = w.__r, c = r.domElement;
          let material: any;
          w.__figur('held').traverse((o: any) => { if (o.material?.name?.endsWith('Kopfatlas')) material = o.material; });
          if (!material?.name.endsWith('Kopfatlas')) throw Error('Feiner Kopf fehlt');
          const takt = () => new Promise<number>(ok => requestAnimationFrame(ok));
          const start = await takt(), zeiten: number[] = [];
          let vorher = start;
          do { const jetzt = await takt(); zeiten.push(jetzt-vorher); vorher = jetzt; } while (vorher-start < 8000);
          const sortiert = [...zeiten].sort((a,b) => a-b);
          return { name:material.customProgramCacheKey(), dpr:devicePixelRatio, breite:c.width, hoehe:c.height,
            fps:1000*zeiten.length/(vorher-start), p95:sortiert[Math.ceil(.95*zeiten.length)-1],
            ueber50:zeiten.filter(t=>t>50).length, zeiten };
        });
        if (probe.dpr!==2 || probe.name.includes('kopflicht') !== (MEHR?.includes('kopflicht=1') ?? false)) throw Error('Falsche Stufe ' + probe.name);
        writeFileSync(ziel+'/'+ALS+'-'+name+'.json',JSON.stringify(probe));
        melde(name, {...probe, zeiten:probe.zeiten.length});
        await s.screenshot({path:ziel+'/'+ALS+'-'+name+'.png'});
      }
    } finally { await b.close(); }
  },
  /** Gleicher Kamerabogen um die unbewegte Figur. Kein Eingriff in Licht und Material. */
  async kopfbogen() {
    const b = await starte(false);
    try {
      const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag');
      await leinwand(s);
      await s.waitForFunction(() => (window as any).__figur('held')?.getObjectByName('Head'));
      await s.waitForTimeout(3500);
      await freiInDerSonne(s, 35, 'held');
      const teile = await s.evaluate(() => {
        const w = window as any, z = w.__szene, alt = z.onBeforeRender, namen: string[] = [];
        const held = w.__figur('held'), netze = new Set<any>();
        held.traverse((o: any) => { if (o.isMesh) { netze.add(o); namen.push(o.material.name); } });
        // Gleiche Augenöffnung auf allen Einzelbildern, auch beim langsamen Aufnehmen.
        z.onBeforeRender = (...a: any[]) => {
          alt.apply(z, a);
          for (const o of netze) {
            const lid = o.morphTargetDictionary?.Lidschluss;
            if (lid !== undefined) o.morphTargetInfluences[lid] = 0;
          }
        };
        return namen;
      });
      melde('Kopf', teile.filter((t: string) => /Kopfatlas/i.test(t)));
      const status = await s.evaluate(() => (window as any).__kopfshader);
      if (MEHR?.includes('kopflicht=1') && status !== 'ok') throw Error('Kopfshader: '+status);
      if (!teile.some((n: string) => /Kopfatlas/i.test(n))) throw Error('Feiner Kopf fehlt');
      for (let i = 0; i <= 48; i++) {
        const winkel = (i - 12) * Math.PI / 72;
        await blicke(s, { wer: 'held', kopf: true, weg: [Math.sin(winkel), 0, Math.cos(winkel)], ab: 1.8, fov: 10.6 });
        await s.evaluate(() => new Promise<void>(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
        await s.screenshot({path: ziel + '/' + ALS + '-' + String(i).padStart(3,'0') + '.png', clip: {x:270,y:0,width:900,height:900}});
      }
    } finally { await b.close(); }
  },
  /** D1228: Köpfe rundum, jeder allein auf freiem Feld: in der Sonne und mit ihr im Rücken. Mit `--vorher=` dieselben Kameras für die frühere Fassung. */
  async haarbilder() {
    const zeige = (s: Page) => s.evaluate(() => { let n: any; (window as any).__szene.traverse((o: any) => { if (o.name === 'Straehnen' && (!n || Number.isFinite(o.geometry.drawRange.count))) n = o; }); return n ? { gezeichnet: n.geometry.drawRange.count / 3, breite: n.material.userData.werte.uBreite.value, hoehe: n.material.userData.werte.uHoehe.value, sichtbar: n.visible } : 'keine'; });
    const b = await starte(false), RUNDUM = [['vorn', [0, 0, 1]], ['halb', [.8, .03, .6]], ['seite', [-1, .03, .1]], ['hinten', [0, .05, -1]], ['oben', [0, 1.5, .9]], ['schlaefe', [.85, .28, .75], 8], ['schlaefe2', [-.95, .2, .5], 8]] as const;
    for (const art of VORHER ? ['vorher', 'nachher'] : [ALS]) {
      vorher = art === 'vorher'; tausch = vorher ? FRUEHER : []; const st = amBach([5, 5]); if (vorher) st.held = { ...held, haarfarbe: '#2a1d15' } as any;
      const s = await lade(b, st, false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), WER, { timeout: 40_000 }); await s.waitForTimeout(3000);
      for (const wer of WER) for (const [licht, grad] of [['sonne', 35], ['schatten', 190]] as const) {
        await freiInDerSonne(s, grad, wer); for (const [n, weg, fov = 14] of RUNDUM) { await blicke(s, { wer, kopf: true, weg, ab: 1.8, fov }); await s.waitForTimeout(300); await s.screenshot({ path: `${ziel}/${art}-${wer}-${licht}-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } }); }
      }
      if (WER.includes('held')) melde('Einzelsträhnen', await zeige(s));
      await s.context().close();
    }
    vorher = false; tausch = []; await b.close();
  },
  /** D1236: Köpfe wie im Foto: weisses, weiches Licht vor grauem Grund, gleiche Blickrichtung, Augen offen. Haarfarbe lässt sich nur so vergleichen, das Spiellicht ist wärmer. */
  async neutral() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), WER, { timeout: 40_000 }); await s.waitForTimeout(3000);
    for (const wer of WER) {
      await freiInDerSonne(s, 25, wer);
      const da = await s.evaluate(() => { const w = window as any, z = w.__szene, l: string[] = [], alt = z.onBeforeRender, F = (() => { let c: any; z.traverse((o: any) => { if (o.isLight) c ??= o.color.constructor; }); return c; })();
        z.traverse((o: any) => { if (o.isLight) l.push(`${o.type} ${o.intensity.toFixed(2)} #${o.color.getHexString()}`); }); l.push('Umgebung ' + !!z.environment + ' ' + z.environmentIntensity);
        // Vor jedem Zeichnen, sonst schriebe die Tageszeit ihre Farben wieder hinein. Die Umgebungskarte ist gefärbt, dafür füllt die Halbkugel mehr.
        const f = w.__starr.l, da = new Set(f.map(([o]: any) => o));
        z.onBeforeRender = (...a: any[]) => { alt.apply(z, a); z.traverse((o: any) => { const lid = o.morphTargetDictionary?.Lidschluss; if (lid !== undefined && da.has(o)) o.morphTargetInfluences[lid] = 0; if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !da.has(o) && o.name !== 'Straehnen') o.layers.mask = 0; }); z.fog = null; z.environment = null; z.background = new F(.205, .205, .205); z.traverse((o: any) => { if (!o.isLight) return; o.color.setRGB(1, 1, 1); if (o.isHemisphereLight) { o.groundColor.setRGB(.6, .6, .6); o.intensity = 1.5; } else if (o.isDirectionalLight) o.intensity = 1.3; else o.intensity = 0; }); }; return l; }); melde('Lichter vorher', da.join(', '));
      for (const [n, weg] of [['vorn', [0, 0, 1]], ['profil', [.9, .02, .44]]] as const) {
        await blicke(s, { wer, kopf: true, weg, ab: 1.8, fov: 8.6 }); await s.waitForTimeout(400);
        await s.screenshot({ path: `${ziel}/${ALS}-${wer}-neutral-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } });
      }
    }
    await b.close();
  },
  /** D1228: Kopfdrehung je Figur als Film, die Kamera halb schräg: Haar gegen Hals und Kragen in Bewegung. */
  async haarfilm() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), WER, { timeout: 40_000 }); await s.waitForTimeout(3000);
    for (const wer of WER) { await freiInDerSonne(s, 20, wer); await s.evaluate(() => { Object.assign((window as any).__starr, { ab: performance.now(), dreh: (t: number) => 55 * Math.sin(t * 1.4) }); }); await blicke(s, { wer, kopf: true, weg: [.45, .06, 1], ab: 1.5, fov: 22, fest: true }); await s.waitForTimeout(300); await film(s, 'kopfdrehung-' + wer, 6); }
    await b.close();
  },
  /** D1226: siehe Kopf der Datei. */
  async wirthaar() {
    const b = await starte(false), RUNDUM = [['vorn', [0, 0, 1]], ['halb', [-.62, .03, .78]], ['seite', [-1, .03, .1]], ['hinten', [0, .05, -1]], ['oben', [0, 1.5, .9]]] as const;
    for (const art of WIRTALT ? ['vorher', 'nachher'] : ['nachher']) {
      wirtalt = art === 'vorher'; const s = await beimWirt(b); await leinwand(s); await s.waitForTimeout(3000);
      await s.evaluate(() => { (window as any).__starr = { wer: 'wirt' }; }); await s.waitForTimeout(100);
      for (const licht of ['schatten', 'sonne']) {
        if (licht === 'sonne') { await freiInDerSonne(s); await s.waitForTimeout(1200); }
        for (const [n, weg] of RUNDUM) { await blicke(s, { wer: 'wirt', kopf: true, weg, ab: 1.8, fov: 14 }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/${art}-${licht}-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } }); }
        await blicke(s, { wer: 'wirt', kopf: true, weg: [-.3, .02, 1], ab: 1.6, fov: 40 }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/${art}-${licht}-gespraech.png` });
      }
      for (const [n, weg] of [['vorn', [-.5, .12, 1]], ['ruecken', [.3, .12, -1]]] as const) {
        await blicke(s, { wer: 'wirt', weg, hoch: 1.2, ab: 18, fov: 45 }); const bild: Buffer[] = [];
        for (const nah of [true, true, false]) { await s.evaluate((nah: boolean) => { (window as any).__figur('wirt').traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = nah; if (o.name === 'Fernfigur_Feet') o.visible = !nah; }); }, nah); await s.waitForTimeout(120); bild.push(await s.screenshot(nah && bild.length ? {} : { path: `${ziel}/${art}-18m-${n}-${nah ? 'nah' : 'fern'}.png` })); }
        const roh = await Promise.all(bild.map(q => sharp(q).extract({ left: 690, top: 385, width: 60, height: 60 }).removeAlpha().raw().toBuffer())); melde('Kopf bei 18 m', art, n, ...[1, 2].map(k => { let sum = 0; for (let i = 0; i < roh[0]!.length; i++) sum += Math.abs(roh[0]![i]! - roh[k]![i]!); return `${k === 1 ? 'Ruhe' : 'nah gegen fern'} ${(sum / roh[0]!.length).toFixed(1)}`; }));
      }
      await s.context().close();
    }
    wirtalt = false; await b.close();
  },
  /** Farbe des Haars gegen Stirn und Nacken je Kanal, in der Sonne und im Schatten. `--shader=name:alt=>neu&&alt2=>neu2¦name2:…` tauscht Text im gebauten Spiel, so lässt sich ein Anteil abschalten, ohne neu zu bauen (D1227). */
  async wirtfarbe() {
    const lin = (v: number) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, FELDER = { vorn: { haar: [390, 202, 110, 28], stirn: [390, 265, 110, 70] }, hinten: { haar: [320, 260, 260, 230], nacken: [400, 590, 110, 40] } } as const, b = await starte(false);
    for (const v of ['jetzt', ...(process.argv.find(a => a.startsWith('--shader='))?.slice(9).split('¦') ?? [])]) {
      const i = v.indexOf(':'), name = i < 0 ? v : v.slice(0, i); tausch = i < 0 ? [] : v.slice(i + 1).split('&&').map(t => t.split('=>') as [string, string]);
      const s = await beimWirt(b); await leinwand(s); await s.waitForTimeout(2500); await s.evaluate(() => { (window as any).__starr = { wer: 'wirt' }; }); await s.waitForTimeout(100);
      for (const licht of ['schatten', 'sonne']) {
        if (licht === 'sonne') { await freiInDerSonne(s); await s.waitForTimeout(1200); } const m: Record<string, number[]> = {};
        for (const [n, weg] of [['vorn', [0, 0, 1]], ['hinten', [0, .05, -1]]] as const) {
          await blicke(s, { wer: 'wirt', kopf: true, weg, ab: 1.8, fov: 14 }); await s.waitForTimeout(400); const bild = await s.screenshot({ path: `${ziel}/farbe-${name}-${licht}-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } });
          for (const [k, [left, top, width, height]] of Object.entries(FELDER[n]) as any) { const d = await sharp(bild).extract({ left, top, width, height }).removeAlpha().raw().toBuffer(), z = [0, 0, 0]; d.forEach((x, j) => { z[j % 3]! += lin(x); }); m[n + ' ' + k] = z.map(x => x / d.length * 3); }
        }
        for (const [k, haut] of [['vorn haar', 'vorn stirn'], ['hinten haar', 'hinten nacken']] as const) { const st = m[haut]!, h = m[k]!; melde(name.padEnd(12), licht.padEnd(9), k.padEnd(12), 'Haar', h.map(x => x.toFixed(3)).join(' '), 'R/B', (h[0]! / h[2]!).toFixed(2), 'je Haut', h.map((x, j) => (x / st[j]!).toFixed(2)).join(' ')); }
      }
      await s.context().close();
    }
    tausch = []; await b.close();
  },
  /** D1229: Hinterkopf je Figur (`--wer=`), Sonne im Rücken und schräg. `--shader=` wie bei `wirtfarbe`: schaltet einzelne Anteile ab und zeigt, woher helle Karten kommen. */
  async haardiag() {
    const b = await starte(false);
    for (const v of ['jetzt', ...(process.argv.find(a => a.startsWith('--shader='))?.slice(9).split('¦') ?? [])]) {
      const i = v.indexOf(':'), name = i < 0 ? v : v.slice(0, i); tausch = i < 0 ? [] : v.slice(i + 1).split('&&').map(t => t.split('=>') as [string, string]);
      const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), WER, { timeout: 40_000 }); await s.waitForTimeout(3000);
      for (const wer of WER) { await freiInDerSonne(s, 190, wer); for (const [n, weg] of [['hinten', [0, .05, -1]], ['schraeg', [-.8, .15, -.6]]] as const) { await blicke(s, { wer, kopf: true, weg, ab: 1.8, fov: 11 }); await s.waitForTimeout(300); await s.screenshot({ path: `${ziel}/${name}-${wer}-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } }); } }
      await s.context().close();
    }
    tausch = []; await b.close();
  },
  /** D1239: Haaransatz mit der Sonne schräg hinter der Figur, dort läuft die Schattengrenze über die Stirn. `--shader=` wie oben. */
  async ansatz() {
    const b = await starte(false), wege = process.argv.includes('--seitlich') ? [60, 90, 120] : [150, 180, 210];
    for (const v of ['jetzt', ...(process.argv.find(a => a.startsWith('--shader='))?.slice(9).split('¦') ?? [])]) {
      const i = v.indexOf(':'), name = i < 0 ? v : v.slice(0, i); tausch = i < 0 ? [] : v.slice(i + 1).split('&&').map(t => t.split('=>') as [string, string]);
      const nimm = async (s: Page, wer: string) => { for (const grad of wege) { await freiInDerSonne(s, grad, wer); await blicke(s, { wer, kopf: true, weg: [0, .25, 1], ab: 1.2, fov: 13 }); await s.waitForTimeout(300); await s.screenshot({ path: `${ziel}/${ALS}-${name}-${wer}-${grad}.png`, clip: { x: 270, y: 0, width: 900, height: 700 } }); await s.evaluate(() => { const w = window as any; w.__starr = null; }); await s.waitForTimeout(120); } };
      const draussen = WER.filter(w => w !== 'wirt'); if (draussen.length) { const s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), draussen, { timeout: 40_000 }); await s.waitForTimeout(3000); for (const wer of draussen) await nimm(s, wer); await s.context().close(); }
      if (WER.includes('wirt')) { const s = await beimWirt(b); await leinwand(s); await s.waitForTimeout(2000); await nimm(s, 'wirt'); await s.context().close(); }
    }
    tausch = []; await b.close();
  },
  /** D1229: Flimmern am Hinterkopf ohne Filmkompression: Figur starr, Kamera in 48 Schritten von 0,1 Grad um sie herum, einmal so weit weg wie im Spiel (Kopf rund 28 Bildpunkte) und einmal nah. `Unruhe` = mittlere zweite Ableitung je Bildpunkt, `Blitz` = Punkte, die nur ein Bild lang mehr als 14 Stufen heller sind. */
  async flimmern() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForFunction((l: string[]) => l.every(n => n === 'held' || (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), WER, { timeout: 40_000 }); await s.waitForTimeout(3000);
    for (const wer of WER) for (const [licht, grad] of [['Sonne im Rücken', 190], ['Rücken im Schatten', 20]] as const) for (const [weit, ab, halb] of [['Spielabstand', 7.5, 9], ['nah', 2.4, 28]] as const) {
      await freiInDerSonne(s, grad, wer); const l: Buffer[] = [];
      for (let i = 0; i < 48; i++) { const w = (i - 24) * .1 * Math.PI / 180; await blicke(s, { wer, kopf: true, weg: [Math.sin(w), .22, -Math.cos(w)], ab, fov: 50 }); await s.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))); l.push(await sharp(await s.screenshot({ clip: { x: 720 - 2 * halb, y: 450 - 2 * halb, width: 4 * halb, height: 4 * halb } })).greyscale().raw().toBuffer()); }
      const B = 4 * halb, n = l[0]!.length / B / B; let unruhe = 0, blitz = 0, hell = 0, z = 0;
      for (let i = 1; i < l.length - 1; i++) for (let y = Math.round(1.3 * halb); y < 2.7 * halb; y++) for (let x = Math.round(1.3 * halb); x < 2.7 * halb; x++) { const p = (y * B + x) * n, a = l[i - 1]![p]!, m = l[i]![p]!, c = l[i + 1]![p]!; unruhe += Math.abs(a - 2 * m + c); if (m - a > 14 && m - c > 14) blitz++; hell += m; z++; }
      melde('Flimmern', ALS, wer, licht, weit, 'Unruhe', (unruhe / z).toFixed(2), 'Blitz je 1000', (1000 * blitz / z).toFixed(2), 'Helligkeit', (hell / z).toFixed(0)); await sharp(l[24]!, { raw: { width: B, height: B, channels: n as 1 } }).resize(360, 360, { kernel: 'nearest' }).png().toFile(`${ziel}/flimmern-${ALS}-${wer}-${grad}-${weit}.png`);
    }
    await b.close();
  },
  /** D1229: Brachgängerin in der gewöhnlichen Spielkamera von hinten: erst stehend, dann hin und zurück laufend, so steht die Sonne einmal vor und einmal hinter ihr. */
  async spielkamera() {
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort), s = await lade(b, amBach([-40, 30]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForTimeout(5000);
    const p = await s.evaluate(() => { const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)); return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; });
    await film(s, `spiel-stehen-${ALS}`, 3); const fern = [wolf[0] - 3, wolf[1] + 3.4], l = Math.hypot(fern[0]! - p.x, fern[1]! - p.z), k = Math.min(1, 16 / l), ziel2 = [p.x + (fern[0]! - p.x) * k, p.z + (fern[1]! - p.z) * k];
    const weg = laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], ziel2, [p.x, p.z]] } as any, { zeitlimitMs: 30_000 } as any).then((x: any) => x.fehler ?? 'angekommen', (e: Error) => e.message); await s.waitForTimeout(400); await film(s, `spiel-laufen-${ALS}`, 9); melde('Lauf', String(await weg).slice(0, 160)); await b.close();
  },
  /**
   * D1353, D1354: Förster und Schmiedin vor ihrer Tür (`--wer=foerster` oder `schmied`, `--mehr=dorfneu=1`, `--als=` benennt den Stand): Köpfe wie in der Vorlage von vorn, schräg und im Profil,
   * ganze Figur, Spielkamera, Gespräch mit naher Kamera als Bild und Film.
   */
  async dorfneu() {
    for (const wer of WER) {
      const b = await starte(false), ort = await vorDerTuer(b, wer, 2.6); let s = ort.s;
      await s.screenshot({ path: `${ziel}/${ALS}-${wer}-spielkamera.png` }); melde(wer, 'Einzelsträhnen', await s.evaluate((wer: string) => { let n = 0; (window as any).__figur(wer).traverse((o: any) => { if (o.name === 'Straehnen') n++; }); return n; }, wer));
      await leinwand(s); await freiInDerSonne(s, 30, wer);
      for (const [n, weg, ab, fov] of [['vorn', [0, 0, 1], 1.8, 11.5], ['schraeg', [.62, .04, .78], 1.8, 11.5], ['profil', [.91, 0, .42], 1.8, 11.5], ['hinten', [-.5, .1, -.85], 1.8, 11.5]] as const) { await blicke(s, { wer, kopf: true, weg, ab, fov }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/${ALS}-${wer}-${n}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } }); }
      for (const [n, weg] of [['ganz', [0, .05, 1]], ['ganzschraeg', [.6, .05, .8]]] as const) { await blicke(s, { wer, weg, hoch: .92, ab: 5.2, fov: 21 }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/${ALS}-${wer}-${n}.png`, clip: { x: 420, y: 0, width: 600, height: 900 } }); }
      await s.context().close(); s = (await vorDerTuer(b, wer, 1.35, '&gespraechsnah=1')).s; await s.keyboard.press('KeyF'); await s.waitForTimeout(6000); await s.screenshot({ path: `${ziel}/${ALS}-${wer}-gespraech.png` }); const f = film(s, `${ALS}-${wer}-gespraech`, 8, true); // Beide sprechen im Ortsfenster mit Stube, deren Leinwand ist die letzte und liegt ohne Schleier im Film.
      melde(wer, 'Fenster', await s.evaluate(() => !!document.querySelector('[role="dialog"]'))); await f; await b.close();
    }
  },
  /** Bildzeit dazu ohne Bildschirmtakt: mit, ohne, ohne, mit `?dorfneu=1`, je vor der Figur in der Spielkamera und im nahen Gespräch. Eine Figur je Aufruf. */
  async dorfneuzeit() {
    const wer = WER[0]!; let platz: [number, number] | undefined;
    for (const an of [1, 0, 0, 1]) {
      const b = await starte(true), o = await vorDerTuer(b, wer, 1.35, `&dorfneu=${an}&gespraechsnah=1`, platz), s = o.s; platz ??= o.platz; await s.waitForTimeout(5000);
      const miss = () => s.evaluate(() => new Promise<number[]>(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 400) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); })), zeig = (z: number[]) => [z[z.length >> 1]!, z[Math.floor(z.length * .95)]!].map(v => +v.toFixed(1));
      const spiel = zeig(await miss()), last = await bildlast(s); await s.keyboard.press('KeyF'); await s.waitForTimeout(6000); const offen = await s.evaluate(() => !!document.querySelector('[role="dialog"]'));
      melde('Bildzeit', wer, an ? 'neu' : 'bisher', 'Spielkamera', spiel, offen ? 'Gespräch' : 'FENSTER ZU', zeig(await miss()), 'ms (Median, 95 %), Bild gesamt', last); await b.close();
    }
  },
  /** Am Tresen: Bild der Gesprächskamera, danach Kopf halb schräg. */
  async wirtstube() {
    for (const art of WIRTALT ? ['vorher', 'nachher'] : ['nachher']) { wirtalt = art === 'vorher'; const b = await starte(false), w = await stube(b); await w.locator('canvas').last().screenshot({ path: `${ziel}/${art}-stube-gespraech.png` }); await w.evaluate(() => { (window as any).__stube = { weg: [-.6, .05, .8], ab: 1.1, fov: 24 }; }); await w.waitForTimeout(600); await w.locator('canvas').last().screenshot({ path: `${ziel}/${art}-stube-halb.png` }); await b.close(); }
    wirtalt = false;
  },
  async wirtfilm() {
    const b = await starte(false); let s = await beimWirt(b); await leinwand(s); await s.waitForTimeout(2500);
    await freiInDerSonne(s, 20); await s.evaluate(() => { Object.assign((window as any).__starr, { ab: performance.now(), dreh: (t: number) => 55 * Math.sin(t * 1.4) }); });
    await blicke(s, { wer: 'wirt', weg: [0, .06, 1], hoch: 1.62, ab: 1.5, fov: 22, fest: true }); await s.waitForTimeout(300); await film(s, 'kopfdrehung', 5);
    // Bei 18 m, wo das Spiel wechselt, jede Sekunde nah gegen fern, Blickwinkel wie im Spiel.
    await s.evaluate(() => { const w = window as any; w.__starr.dreh = null; w.__blick = { wer: 'wirt', weg: [-.6, .12, 1], hoch: 1.45, ab: 18, fov: 45, fest: true }; let an = true; w.__takt = setInterval(() => { an = !an; w.__figur('wirt').traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = an; if (o.name === 'Fernfigur_Feet') o.visible = !an; }); }, 1000); }); await s.waitForTimeout(400); await film(s, 'wechsel', 7);
    await s.context().close();
    await b.close();
  },
  async wirtgang() {
    const b = await starte(false), s = await beimWirt(b, true); await leinwand(s); const ort = () => s.evaluate(() => { const e = (window as any).__figur('wirt').matrixWorld.elements; return [e[12], e[14]]; });
    let v = await ort(); for (let i = 0; i < 60; i++) { await s.waitForTimeout(500); const n = await ort(); const d = Math.hypot(n[0]! - v[0]!, n[1]! - v[1]!); v = n; if (d > .25) break; }
    await blicke(s, { wer: 'wirt', weg: [-.75, .08, .8], hoch: 1.5, ab: 1.9, fov: 30 }); await s.waitForTimeout(400); v = await ort(); await film(s, 'gehen', 6); const n = await ort(); melde('gegangen', Math.hypot(n[0]! - v[0]!, n[1]! - v[1]!).toFixed(1), 'm'); await b.close();
  },
  /** D1228: Wange, Ohr und Hals des Wirts in praller Sonne, beide Seiten; mit `--wirt=` auch die frühere Fassung. */
  async wirtwange() {
    const b = await starte(false);
    for (const art of WIRTALT ? ['vorher', 'nachher'] : ['nachher']) {
      wirtalt = art === 'vorher'; const s = await beimWirt(b); await leinwand(s); await s.waitForTimeout(2500);
      for (const [n, seite] of [['rechts', 1], ['links', -1]] as const) { await freiInDerSonne(s, 40 * seite); await s.waitForTimeout(800); for (const [k, g] of [['a', 1], ['b', -1]] as const) { await blicke(s, { wer: 'wirt', kopf: true, weg: [.72 * seite * g, -.05, .7], ab: 1.3, fov: 14 }); await s.waitForTimeout(400); await s.screenshot({ path: `${ziel}/wange-${art}-${n}-${k}.png`, clip: { x: 270, y: 0, width: 900, height: 900 } }); } }
      await s.context().close();
    }
    wirtalt = false; await b.close();
  },
  /** D1228: Bildzeit am Bach, alle feinen Köpfe im Bild, frühere (`--vorher=`) gegen jetzige Fassung. */
  async gruppenzeit() {
    for (const art of ['nachher', 'vorher', 'vorher', 'nachher']) {
      vorher = art === 'vorher'; const b = await starte(true), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await s.waitForFunction(() => ['magd', 'bursche', 'alte'].every(n => (window as any).__figur(n)?.getObjectByName('Nahfigur')?.visible), undefined, { timeout: 40_000 }); await s.waitForTimeout(4000); await blicke(s, { wer: 'magd', weg: [-.7, .15, 1], hoch: 1.3, ab: 4 }); await s.waitForTimeout(800);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 600) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); })); melde('Bildzeit Gruppe', art, 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms', await bildlast(s)); await b.close();
    }
    vorher = false;
  },
  /** D1228: Die Brachgängerin läuft, die Kamera schräg hinter ihr: Knoten und lose Strähnen in Bewegung. */
  async heldlauf() {
    const b = await starte(false), wolf = meter(STUECK.wolf.bach.ort), s = await lade(b, amBach([-40, 30]), false, '&stimmung=klartag'); await leinwand(s); await s.waitForTimeout(4000);
    const p = await s.evaluate(() => { const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)); return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; });
    const weg = laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] - 3, wolf[1] + 3.4]] } as any, { zeitlimitMs: 30_000 } as any).then((x: any) => x.fehler ?? 'angekommen', (e: Error) => e.message); await s.waitForTimeout(900); await blicke(s, { wer: 'held', weg: [.8, .15, .7], hoch: 1.55, ab: 1.7, fov: 30 }); await film(s, 'gehen-held', 6); melde('Lauf', String(await weg).slice(0, 120)); await b.close();
  },
  /** D1230: Bildzeit der Einzelsträhnen ohne Bildschirmtakt: im selben Spiel abwechselnd mit und ohne ihr Netz, je Abstand sechs Blöcke. Braucht `--mehr=straehnen=1`. */
  async straehnenzeit() {
    const b = await starte(true), wolf = meter(STUECK.wolf.bach.ort); let s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s);
    // Die Brachgängerin steht wie im Gespräch 1,3 m vor der Magd, beide Köpfe sind im Bild (D1232).
    const [x, z] = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; await s.context().close();
    s = await lade(b, amBach([x - wolf[0], z - wolf[1]]), false, '&stimmung=klartag'); await warteNah(s); await s.waitForFunction(() => { let n = 0; (window as any).__figur('magd').traverse((o: any) => { if (o.name === 'Straehnen') n++; }); return n; }, undefined, { timeout: 40_000 }); await s.waitForTimeout(3000);
    for (const [name, blick] of [['Spielkamera', null], ['beide Köpfe 1,6 m', { beide: ['magd', 'held'], ab: 1.6 }], ['beide Köpfe 1,2 m', { beide: ['magd', 'held'], ab: 1.2 }], ['Magd 0,6 m', { wer: 'magd', weg: [.4, .05, 1], hoch: 1.56, ab: .6 }]] as const) {
      await blicke(s, blick); await s.waitForTimeout(700);
      const r = await s.evaluate(async () => { const w = window as any, netze: any[] = [], t: Record<string, number[]> = { mit: [], ohne: [] }; w.__szene.traverse((o: any) => { if (o.name === 'Straehnen') netze.push(o); });
        const gezeichnet = new Set<any>(); for (const n of netze) { const alt = n.onBeforeRender; n.onBeforeRender = (...a: any[]) => { gezeichnet.add(n); alt.apply(n, a); }; n.userData.alt = alt; }
        for (const art of ['mit', 'ohne', 'ohne', 'mit', 'mit', 'ohne']) { for (const n of netze) n.visible = art === 'mit'; await new Promise<void>(ok => { let v = 0, i = 0; const f = (n: number) => { if (i++ > 15) t[art]!.push(n - v); v = n; if (i < 170) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); }); }
        for (const n of netze) { n.visible = true; n.onBeforeRender = n.userData.alt; } const q = (l: number[], p: number) => +l.sort((x, y) => x - y)[Math.floor(l.length * p)]!.toFixed(2); return { mit: [q(t.mit!, .5), q(t.mit!, .95)], ohne: [q(t.ohne!, .5), q(t.ohne!, .95)], dreiecke: [...gezeichnet].map(n => n.geometry.drawRange.count / 3) }; });
      melde('Bildzeit Strähnen', name, 'mit', r.mit, 'ohne', r.ohne, 'ms (Median, 95 %)', r.dreiecke, 'Dreiecke je Figur', 'Kopfabstand', await s.evaluate(() => +((window as any).__kopfabstand ?? 0).toFixed(2))); await s.screenshot({ path: `${ziel}/zeit-${name.replace(/[^a-z0-9]+/gi, '-')}.png` });
    }
    await b.close();
  },
  /**
   * D1233: Bildzeit an langsamen Orten, mit und ohne Einzelsträhnen im selben Spiel abwechselnd. Erst wird rundum die langsamste Blickrichtung gesucht, dann dort gemessen:
   * am Bach vor dem Wald mit Magd, Alter, Bursche und Wolf, im Dorf vor dem Wirtshaus. Braucht `--mehr=straehnen=1`. „Ohne“ blendet nur das Strähnennetz aus, die Karten bleiben ausgedünnt.
   */
  async ortzeit() {
    const wolf = meter(STUECK.wolf.bach.ort), tuer = meter(JSON.parse(readFileSync('content/bewohner/dorf-wirt.json', 'utf8')).plaetze.tuer.ort);
    for (const ort of ['bach', 'dorf']) {
      const b = await starte(true); let s: Page;
      if (ort === 'bach') { s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await warteNah(s); const [x, z] = await s.evaluate(() => { const e = (window as any).__figur('magd').matrixWorld.elements; return [e[12] + e[8] * -1.3, e[14] + e[10] * -1.3]; }) as [number, number]; await s.context().close(); s = await lade(b, amBach([x - wolf[0], z - wolf[1]]), false, '&stimmung=klartag'); await warteNah(s); }
      else s = await lade(b, stand(.45, [tuer[0] + 1.2, tuer[1] - 1.4]), false, '&stimmung=klartag');
      await s.waitForTimeout(9000);
      const da = await s.evaluate(() => { const w = window as any, h = w.__figur('held').getObjectByName('Head').matrixWorld.elements, l: string[] = []; w.__szene.traverse((o: any) => { if (o.name.startsWith('bewohner:')) { const e = o.matrixWorld.elements, d = Math.hypot(e[12] - h[12], e[14] - h[14]); if (d < 25) l.push(`${o.name.slice(14)} ${d.toFixed(1)} m${o.getObjectByName('Nahfigur')?.visible ? ' fein' : ''}${o.getObjectByName('Straehnen') ? ' Strähnen' : ''}`); } }); w.__mitte = [h[12], h[13], h[14]]; return l; }); melde('Ort', ort, 'im Umkreis von 25 m:', da);
      const mitte = await s.evaluate((ort: string) => { const w = window as any, h = w.__mitte; if (ort !== 'bach') return h; const m = w.__figur('magd').getObjectByName('Head').matrixWorld.elements; return [0, 1, 2].map(i => (h[i] + m[12 + i]) / 2); }, ort);
      const rund: [number, number][] = []; for (let g = 0; g < 360; g += 30) { await blicke(s, { um: mitte, gier: g, ab: 3 }); await s.waitForTimeout(250); rund.push([g, await s.evaluate(() => new Promise<number>(ok => { const t: number[] = []; let v = 0; const f = (n: number) => { if (v) t.push(n - v); v = n; if (t.length < 40) requestAnimationFrame(f); else ok(t.sort((x, y) => x - y)[20]!); }; requestAnimationFrame(f); }))]); }
      melde('Rundum', ort, rund.map(([g, t]) => `${g}°:${t.toFixed(1)}`).join(' ')); const gier = [...rund].sort((x, y) => y[1] - x[1])[0]![0];
      for (const [name, blick] of [['Spielkamera', null], ['langsamste Richtung 3 m', { um: mitte, gier, ab: 3 }], ['langsamste Richtung 1,6 m', { um: mitte, gier, ab: 1.6 }], ['langsamste Richtung 1 m', { um: mitte, gier, ab: 1 }]] as const) {
        await blicke(s, blick); await s.waitForTimeout(500);
        const r = await s.evaluate(async () => { const w = window as any, netze: any[] = [], t: Record<string, number[]> = { mit: [], ohne: [] }; w.__szene.traverse((o: any) => { if (o.name === 'Straehnen') netze.push(o); }); const gez = new Map<any, number>();
          for (const n of netze) { const alt = n.onBeforeRender; n.userData.alt = alt; n.onBeforeRender = (...a: any[]) => { alt.apply(n, a); gez.set(n, n.geometry.drawRange.count / 3); }; }
          for (const art of ['mit', 'ohne', 'ohne', 'mit', 'mit', 'ohne', 'ohne', 'mit']) { for (const n of netze) n.visible = art === 'mit'; await new Promise<void>(ok => { let v = 0, i = 0; const f = (n: number) => { if (i++ > 15) t[art]!.push(n - v); v = n; if (i < 145) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); }); }
          for (const n of netze) { n.visible = true; n.onBeforeRender = n.userData.alt; } const q = (l: number[], p: number) => +l.sort((x, y) => x - y)[Math.floor(l.length * p)]!.toFixed(1); return { mit: [q(t.mit!, .5), q(t.mit!, .95)], ohne: [q(t.ohne!, .5), q(t.ohne!, .95)], dreiecke: [...gez.values()] }; });
        melde('Ortzeit', ort, name, blick ? `${gier}°` : '', 'mit', r.mit, 'ohne', r.ohne, 'ms (Median, 95 %), Strähnendreiecke', r.dreiecke, 'Bild gesamt', await bildlast(s)); await s.screenshot({ path: `${ziel}/ort-${ort}-${name.replace(/[^a-z0-9]+/gi, '-')}.png` });
      }
      await b.close();
    }
  },
  /** D1233: Springt das Haar beim Näherkommen? Figur steht still, die Kamera fährt in kleinen Schritten von 22 auf 1 m, der Kopf bleibt gleich gross im Bild. Der Unterschied je Schritt zeigt Sprünge; dazu ein Film mit der Brennweite des Spiels. */
  async uebergang() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), false, '&stimmung=klartag'); await leinwand(s); await warteNah(s); await s.waitForTimeout(3000); await freiInDerSonne(s, 190, 'magd'); const weg = [-.6, .1, -1];
    const stell = async (ab: number) => { await blicke(s, { wer: 'magd', kopf: true, weg, ab, fov: 2 * Math.atan(.2 / ab) * 180 / Math.PI }); await s.evaluate((nah: boolean) => (window as any).__figur('magd').traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = nah; if (o.name === 'Fernfigur_Feet') o.visible = !nah; }), ab < 18); await s.waitForTimeout(60); return sharp(await s.screenshot({ clip: { x: 360, y: 90, width: 720, height: 720 } })).resize(240).greyscale().raw().toBuffer(); };
    const wege: number[] = []; for (let ab = 22; ab > 1; ab /= 1.06) wege.push(ab); let alt: Buffer | null = null; const r: [number, number, number][] = [];
    for (const ab of wege) { const q = await stell(ab); if (alt) { let d = 0, h = 0; for (let i = 0; i < q.length; i++) { d += Math.abs(q[i]! - alt[i]!); h += q[i]! - alt[i]!; } r.push([+ab.toFixed(1), +(d / q.length).toFixed(2), +(h / q.length).toFixed(2)]); } alt = q; }
    melde('Übergang', ALS, 'Abstand: Unterschied (Helligkeit)', r.map(([a, d, h]) => `${a}:${d}(${h})`).join(' '));
    await s.evaluate((weg: number[]) => { const w = window as any, t0 = performance.now(); w.__faehrt = true; const f = () => { if (!w.__faehrt) return; const u = Math.min(1, (performance.now() - t0) / 9000), ab = 22 * (1.2 / 22) ** u; w.__blick = { wer: 'magd', kopf: true, weg, ab, fov: 45 }; w.__figur('magd').traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = ab < 18; if (o.name === 'Fernfigur_Feet') o.visible = ab >= 18; }); requestAnimationFrame(f); }; f(); }, weg); await film(s, 'uebergang-' + ALS, 9.5); await s.evaluate(() => { (window as any).__faehrt = false; }); await b.close();
  },
  /** D1233: Netzprotokoll. Ohne Schalter darf keine Strähnendatei geladen werden, mit ihm genau die der gezeigten Figuren. */
  async netz() {
    const b = await starte(false);
    for (const zusatz of ['', '&straehnen=0', '&straehnen=1']) {
      const k0 = (globalThis as any).__netz = [] as string[], s = await lade(b, amBach([5, 5]), false, zusatz); await warteNah(s); await s.waitForTimeout(6000);
      const da = await s.evaluate(() => { let n = 0; (window as any).__szene.traverse((o: any) => { if (o.name === 'Straehnen') n++; }); return n; });
      melde('Netz', zusatz || '(ohne Schalter)', k0.length, 'Anfragen, feine Magd', k0.filter(u => u.includes(FEIN)).length, 'Strähnendateien', k0.filter(u => u.includes('straehnen.bin')).map(u => u.split('/').pop()), 'Strähnennetze in der Szene', da); await s.context().close();
    }
    await b.close();
  },
  async wirtzeit() {
    for (const art of ['nachher', 'vorher', 'vorher', 'nachher']) {
      wirtalt = art === 'vorher'; const b = await starte(true), s = await beimWirt(b); await blicke(s, { wer: 'wirt', kopf: true, weg: [-.55, .05, 1], ab: .9, fov: 40 }); await s.waitForTimeout(4000);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 600) requestAnimationFrame(f); else ok(t.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); })); melde('Bildzeit am Wirt', art, 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms'); await b.close();
    }
    wirtalt = false;
  },
  /** Bildzeit derselben Gruppe je Kantenglättung, hin und zurück gemessen. */
  async kantenzeit() {
    const b = await starte(true), werte: Record<string, number[]> = {};
    for (const art of [...KANTEN, ...[...KANTEN].reverse()]) {
      const s = await lade(b, amBach([5, 5]), false, art && '&kanten=' + art); await warteNah(s); await s.waitForTimeout(5000); await blicke(s, { wer: 'magd', weg: [-.7, .15, 1], hoch: 1.2, ab: 4.5 }); await s.waitForTimeout(600);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 700) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }));
      z.sort((x, y) => x - y); (werte[art || 'aus'] ??= []).push(z[z.length >> 1]!); melde('Bildzeit', art || 'aus', 'Median', z[z.length >> 1]!.toFixed(2), 'ms, 95 %', z[Math.floor(z.length * .95)]!.toFixed(2), 'ms'); await s.context().close();
    }
    melde('Mittel der Mediane', Object.entries(werte).map(([k, v]) => `${k} ${(v.reduce((x, y) => x + y) / v.length).toFixed(2)} ms`).join(', ')); await b.close();
  },
  async gruppe() { await zurennen(['&heldfein=0', '', '&heldfein=0', ''], false); },
  /** Wo die langen Bilder beim Zurennen herkommen: Laufzeitprofil, am besten mit einem Spielbau ohne Verkleinerung (`vite build --minify false`). */
  /** Derselbe Lauf am Bildschirmtakt (60 B/s), so wie man spielt: Ungedeckelt läuft die Karte rund 230 ms hinterher, jeder Upload wartet das mit ab. */
  async ruckeln() { await zurennen(['&heldfein=0', '', '&heldfein=0', ''], false, false); },
  /** Dasselbe mit frischem Browser je Lauf und getauschter Reihenfolge: trennt die Figuren von Speicherdruck und Reihenfolge. */
  async tausch() { await zurennen(['', '&heldfein=0', '&heldfein=0', ''], false, false, true); },
  /** Woran hängt die Grafikkarte beim Laden? Jeder Schritt einzeln im stehenden Spiel, `getError` wartet auf den Grafikprozess. */
  async stau() {
    const b = await starte(true), s = await lade(b, amBach([-120, 90]), true); await s.waitForTimeout(3000);
    const zeilen: string[] = await s.evaluate(async () => {
      const r = (window as any).__r, gl = r.getContext() as WebGL2RenderingContext, aus: string[] = [], bildw = () => new Promise(ok => requestAnimationFrame(ok));
      const sync = () => { const t = performance.now(); gl.getError(); return +(performance.now() - t).toFixed(1); }, ruhe = async () => { for (let i = 0; i < 20; i++) await bildw(); return sync(); };
      const probe = async (name: string, intern: number, b: number, stufen: number, daten: (i: number) => Uint8Array | ImageBitmap) => {
        const vor = await ruhe(), t = gl.createTexture()!, z: (number | string)[] = []; r.state.bindTexture(gl.TEXTURE_2D, t);
        for (const [k, w] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_ALIGNMENT, 4]] as [number, number][]) r.state.pixelStorei(k, w);
        gl.texStorage2D(gl.TEXTURE_2D, stufen, intern, b, b); z.push('Platz', sync());
        for (let i = 0; i < b / 256; i++) { const d = daten(i); if (d instanceof ImageBitmap) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); z.push('Bild', sync()); break; } gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 256 * i, b, 256, gl.RGBA, gl.UNSIGNED_BYTE, d); z.push(sync()); }
        if (stufen > 1) { gl.generateMipmap(gl.TEXTURE_2D); z.push('Stufen', sync()); } r.state.unbindTexture(); await bildw(); r.state.bindTexture(gl.TEXTURE_2D, null); gl.deleteTexture(t); aus.push(`${name}: vorher ${vor} | ${z.join(' ')}`);
      };
      const leer = new Uint8Array(2048 * 256 * 4).fill(120);
      for (const n of [1, 2]) { await probe(`RGBA8 ${n}`, gl.RGBA8, 2048, 12, () => leer); await probe(`SRGB8 ${n}`, gl.SRGB8_ALPHA8, 2048, 12, () => leer); }
      await probe('SRGB8 ohne Stufen', gl.SRGB8_ALPHA8, 2048, 1, () => leer); await probe('SRGB8 1024', gl.SRGB8_ALPHA8, 1024, 11, () => leer);
      // Entpacken der sieben Bilder wie im Lader, danach je Bild ein Warten auf den Grafikprozess.
      const glb = await (await fetch('/figuren/held/m-bursche-fein.glb')).arrayBuffer(), v = new DataView(glb), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))), teile: Blob[] = j.images.map((i: any) => { const q = j.bufferViews[i.bufferView]; return new Blob([new Uint8Array(glb, 28 + n + (q.byteOffset ?? 0), q.byteLength)], { type: i.mimeType }); });
      const wahl: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, horch = async (name: string, tun: () => Promise<unknown>) => { await ruhe(); const t0 = performance.now(), l: string[] = []; let da = 0; void tun().then(() => { da = performance.now() - t0; }); for (let i = 0; i < 70; i++) { const a = performance.now(); await bildw(); const w = performance.now() - a, q = sync(); if (w > 25 || q > 5) l.push(`${(performance.now() - t0).toFixed(0)}: Bild ${w.toFixed(0)} warten ${q}`); } aus.push(`${name}: fertig nach ${da.toFixed(0)} ms | ${l.join(' ; ') || 'kein Halt'}`); };
      const fertig: ImageBitmap[] = []; await horch('alle sieben entpacken', async () => { fertig.push(...await Promise.all(teile.map(t => createImageBitmap(t, wahl)))); }); await horch('noch einmal', () => Promise.all(teile.map(t => createImageBitmap(t, wahl))));
      for (const [i, art] of [[0, gl.SRGB8_ALPHA8], [1, gl.RGBA8], [0, gl.RGBA8], [1, gl.SRGB8_ALPHA8]] as const) await probe(`Bild ${i} ${art === gl.RGBA8 ? 'RGBA8' : 'SRGB8'}`, art, 2048, 12, () => fertig[i]!);
      { const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const q = c.getContext('2d', { willReadFrequently: true })!, z: string[] = []; const neu = await createImageBitmap(teile[0]!, wahl); await ruhe(); for (let i = 0; i < 4; i++) { const t = performance.now(); q.drawImage(neu, 0, 256 * i, 2048, 256, 0, 0, 2048, 256); const u = performance.now(); q.getImageData(0, 0, 2048, 256); z.push(`${(u - t).toFixed(1)}+${(performance.now() - u).toFixed(1)}/${sync()}`); } aus.push('Leinwand zeichnen+lesen/warten: ' + z.join(' ')); }
      return aus;
    });
    for (const z of zeilen) melde(z); await b.close();
  },
  /** Welcher Weg bringt ein Bild auf die Karte, ohne auf deren Rückstand zu warten? Am Bildschirmtakt, je Weg drei Durchgänge nach einer Sekunde Ruhe; die Zahl ist die Zeit im Hauptfaden. */
  async wege() {
    const b = await starte(false), s = await lade(b, amBach([5, 5]), true); await s.waitForTimeout(4000);
    const zeilen: string[] = await s.evaluate(async () => {
      const r = (window as any).__r, gl = r.getContext() as WebGL2RenderingContext, aus: string[] = [], bildw = () => new Promise(ok => requestAnimationFrame(ok)), ruhe = async () => { for (let i = 0; i < 60; i++) await bildw(); };
      const glb = await (await fetch('/figuren/held/m-bursche-fein.glb')).arrayBuffer(), v = new DataView(glb), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))), q = j.bufferViews[j.images[0].bufferView], blob = new Blob([new Uint8Array(glb, 28 + n + (q.byteOffset ?? 0), q.byteLength)], { type: 'image/webp' });
      const wahl: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, code = `onmessage = async e => { const b = await createImageBitmap(e.data, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = new OffscreenCanvas(b.width, b.height), s = c.getContext('2d', { alpha: false }); s.drawImage(b, 0, 0); const z = c.transferToImageBitmap(); postMessage(z, [z]); }`;
      const arbeiter = new Worker(URL.createObjectURL(new Blob([code]))), vomArbeiter = () => new Promise<ImageBitmap>(ok => { arbeiter.onmessage = e => ok(e.data); arbeiter.postMessage(blob); });
      const karte = async () => { const b = await createImageBitmap(blob, wahl), c = new OffscreenCanvas(2048, 2048), k = c.getContext('2d', { alpha: false })!; k.drawImage(b, 0, 0); return c.transferToImageBitmap(); };
      const uhr = (tun: () => void) => { const t = performance.now(); tun(); return performance.now() - t; };
      const messe = async (name: string, quelle: () => Promise<ImageBitmap | Uint8Array>, zeilen: number, intern: number) => {
        const erst: number[] = [], rest: number[] = [], bilder: number[] = []; let mitte = '';
        for (let d = 0; d < 3; d++) {
          const daten = await quelle(); await ruhe(); const t = gl.createTexture()!; let v = await bildw() as number; const teile = daten instanceof ImageBitmap ? 1 : 2048 / zeilen, nur = Math.min(teile, 8);
          for (let i = 0; i < nur + 4; i++) {
            if (i < nur) { const ms = uhr(() => { r.state.bindTexture(gl.TEXTURE_2D, t); for (const [k, w] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_ALIGNMENT, 4]] as [number, number][]) r.state.pixelStorei(k, w); if (!i) gl.texStorage2D(gl.TEXTURE_2D, 12, intern, 2048, 2048); if (daten instanceof ImageBitmap) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, daten); gl.generateMipmap(gl.TEXTURE_2D); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * zeilen, 2048, zeilen, gl.RGBA, gl.UNSIGNED_BYTE, daten); r.state.unbindTexture(); }); (i ? rest : erst).push(ms); }
            const jetzt = await bildw() as number; bilder.push(jetzt - v); v = jetzt;
          }
          if (daten instanceof ImageBitmap) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const p = new Uint8Array(4); gl.readPixels(700, 700, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); mitte = ' Punkt ' + [...p].join('/'); gl.deleteFramebuffer(f); r.resetState(); }
          await bildw(); gl.deleteTexture(t);
        }
        aus.push(`${name}: erster Aufruf ${erst.map(x => x.toFixed(1)).join(' ')} | weitere höchstens ${rest.length ? Math.max(...rest).toFixed(1) : '-'} | längstes Bild ${Math.max(...bilder).toFixed(0)} ms${mitte}`);
      };
      { const z: number[] = []; for (let d = 0; d < 3; d++) { await ruhe(); z.push(uhr(() => gl.getError())); } aus.push('Rückstand (leeres Warten): ' + z.map(x => x.toFixed(0)).join(' ')); }
      const S = gl.SRGB8_ALPHA8, R = gl.RGBA8, direkt = () => createImageBitmap(blob, wahl), roh = (z: number) => async () => new Uint8Array(2048 * z * 4).fill(120);
      await messe('Bild wie bisher sRGB', direkt, 0, S); await messe('Bild wie bisher RGBA8', direkt, 0, R); await messe('Bild von der Karte sRGB', karte, 0, S); await messe('Bild vom Arbeiter sRGB', vomArbeiter, 0, S); await messe('Bild vom Arbeiter RGBA8', vomArbeiter, 0, R);
      for (const z of [8, 32, 64, 128, 256]) await messe(`roh ${z * 8} KB sRGB`, roh(z), z, S);
      return aus;
    });
    for (const z of zeilen) melde(z); await b.close();
  },
  /** Kommt das Gesichtsbild über den Nebenprozess Punkt für Punkt an, und stehen die Figuren nach einem verlorenen Grafikkontext wieder da? */
  async kontext() {
    const b = await starte(false), s = await lade(b, amBach([5, 5])), da = () => s.waitForFunction((l: string[]) => l.every(n => (window as any).__szene.getObjectByName('bewohner:dorf-' + n)?.getObjectByName('Nahfigur')?.visible), FEINE, { timeout: 40_000 }).then(() => true, () => false);
    melde('feine Figuren da', await da());
    const gleich = () => s.evaluate(async () => { // Karte zurücklesen und mit der Datei vergleichen.
      const w = window as any, r = w.__r, gl = r.getContext() as WebGL2RenderingContext, glb = await (await fetch('/figuren/held/m-bursche-fein.glb')).arrayBuffer(), v = new DataView(glb), n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))), aus: string[] = []; let stoff: any;
      w.__szene.getObjectByName('bewohner:dorf-bursche').getObjectByName('Nahfigur').traverse((o: any) => { for (const m of [o.material].flat()) if (m?.name?.endsWith('Kopfatlas')) stoff = m; });
      for (const [k, nr] of [['map', 0], ['normalMap', 1], ['roughnessMap', 2]] as const) {
        const q = j.bufferViews[j.images[nr].bufferView], bild = await createImageBitmap(new Blob([new Uint8Array(glb, 28 + n + (q.byteOffset ?? 0), q.byteLength)]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = bild.width; c.height = bild.height; const z = c.getContext('2d', { willReadFrequently: true })!; z.drawImage(bild, 0, 0); const soll = z.getImageData(0, 0, c.width, c.height).data;
        const f = gl.createFramebuffer(), ist = new Uint8Array(soll.length); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.properties.get(stoff[k]).__webglTexture, 0); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, ist); gl.deleteFramebuffer(f); r.resetState();
        let groesste = 0, anders = 0; for (let i = 0; i < soll.length; i++) { const d = Math.abs(soll[i]! - ist[i]!); if (d) anders++; if (d > groesste) groesste = d; } aus.push(`${k} ${c.width}: größte Abweichung ${groesste}, ${(100 * anders / soll.length).toFixed(2)} % der Werte`); }
      return aus; });
    melde('gegen die Datei', await gleich());
    await s.evaluate(async () => { const e = (window as any).__r.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); await new Promise(ok => setTimeout(ok, 1500)); e.restoreContext(); }); await s.waitForTimeout(1000);
    melde('nach dem Kontextverlust wieder da', await da(), await gleich().catch((e: Error) => e.message)); await blicke(s, { wer: 'bursche', kopf: true, weg: [-.7, .1, 1], ab: 1.8, fov: 16 }); await s.waitForTimeout(600); await s.screenshot({ path: `${ziel}/kontext-bursche.png` }); await b.close();
  },
  /** Welche Programme entstehen erst beim Zeigen, und worin unterscheiden sie sich von den vorab übersetzten? */
  async programme() {
    const wolf = meter(STUECK.wolf.bach.ort), b = await starte(true), s = await lade(b, amBach([-55, 43]), false); await s.waitForTimeout(3000);
    const p = await s.evaluate(() => { const w = window as any, o = w.__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)), da = new Map<string, number>(); w.__neu = []; let n = 0;
      const f = () => { n++; for (const q of w.__r.info.programs) if (!da.has(q.cacheKey)) { da.set(q.cacheKey, n); if (n > 1) { const t = q.cacheKey.split(','); let best = [1e9, '', 0] as [number, string, number]; for (const [k, wann] of da) { if (k === q.cacheKey) continue; const u = k.split(','); if (u.length !== t.length) continue; const d = t.map((x: string, i: number) => x === u[i] ? '' : `${i}:${u[i].slice(0, 60)}→${x.slice(0, 60)}`).filter(Boolean); if (d.length < best[0]) best = [d.length, d.slice(0, 8).join(' '), wann]; } const g = ['magd', 'alte', 'bursche'].map(x => w.__szene.getObjectByName('bewohner:dorf-' + x)?.getObjectByName('Nahfigur')); w.__neu.push(`Bild ${n} [${g.map((x: any) => !x ? 0 : x.visible ? 2 : 1).join('')}] ${q.name} ${t.at(-1).slice(0, 70)} | nächstes aus Bild ${best[2]}, ${best[0]} anders: ${best[1]}`); } } w.__h = requestAnimationFrame(f); }; f(); return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; });
    await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] - 3, wolf[1] + 3.4]] } as any, { zeitlimitMs: 45_000 } as any); await s.waitForTimeout(1500);
    for (const z of await s.evaluate(() => (window as any).__neu) as string[]) melde(z); await b.close();
  },
  async ladeprofil() { await zurennen([''], true); },
  /** Ihre vier Handgriffe nach dem Tagesablauf (`content/bewohner/dorf-magd.json`), je als Folge, dazu Gesicht vorn und im Profil. */
  async taten() {
    const b = await starte(false);
    const nimm = async (s: Page, tat: string) => {
      const h = await haltung(s); melde(tat, h);
      // Erst der Film, solange der Handgriff läuft; Standbilder holt `ffmpeg` daraus.
      await blicke(s, { weg: tat === 'waschen' ? [.7, .22, .9] : [-.75, .22, 1], hoch: h.kopf < 1.25 ? .6 : .85, ab: h.kopf < 1.25 ? 2.6 : 3.1 }); await film(s, tat, 7);
      for (const [name, weg] of PORTRAET) { await blicke(s, { weg, kopf: true, ab: 1.8, fov: 14 }); await s.waitForTimeout(150); await s.screenshot({ path: `${ziel}/${tat}-${name}.png` }); }
      await blicke(s, null); if (!(await haltung(s)).nah) melde('ACHTUNG', tat, 'ohne feine Fassung aufgenommen');
    };
    const bis = async (s: Page, tat: string, gilt: (h: Awaited<ReturnType<typeof haltung>>, geht: boolean) => boolean, ms: number) => {
      const t0 = Date.now(); let vor = await haltung(s);
      while (Date.now() - t0 < ms) { await s.waitForTimeout(300); const h = await haltung(s), geht = Math.hypot(h.x - vor.x, h.z - vor.z) > .15; vor = h; if (h.nah && gilt(h, geht)) { await nimm(s, tat); return; } }
      melde('NICHT GESEHEN', tat, vor);
    };
    // Jede Szene für sich: Kommt eine nicht zustande, laufen die anderen trotzdem.
    const szene = async (uhr: number, g: ReturnType<typeof kennt>, tue: (s: Page) => Promise<void>) => { const s = await lade(b, stand(uhr, [-57.5, 14.5], g)); try { await leinwand(s); await warteNah(s); await tue(s); } catch (e) { fehler++; melde('FEHLER', uhr, (e as Error).message.slice(0, 200), await haltung(s).catch(() => 'nicht da')); } await s.context().close(); };
    // Merker entstehen bei Uhr 0,7: Wer sie braucht, startet am Tag danach. Schöpfen spielt sie zu Beginn eines Blocks, danach trägt sie, und nach dem Rückweg kostet sie.
    await szene(1.3, kennt('mulde-zugesagt', 'wolf-tot'), s => bis(s, 'waschen', h => h.kopf < 1.25, 20_000));
    await szene(.362, kennt(), async s => { await bis(s, 'schoepfen', h => h.kopf < 1.25, 20_000); await bis(s, 'tragen', (h, geht) => geht && Math.max(h.rechts, h.links) < .95, 45_000); /* Zurück am Bach: Sie bleibt stehen und kostet sofort. */ await bis(s, 'kosten', (h, geht) => !geht && Math.hypot(h.x + 62, h.z - 20.5) < 2.5, 110_000); });
    await b.close();
  },
  async wechsel() {
    const b = await starte(false), s = await lade(b, stand(.27, [-57.5, 14.5])); await leinwand(s); await warteNah(s);
    for (const [name, weg] of [['schraeg', [-.8, .12, 1]], ['ruecken', [.3, .12, -1]]] as const) {
      await blicke(s, { weg, hoch: 1, ab: 17.5, fest: true }); await s.waitForTimeout(2500) /* Bäume im neuen Blickfeld laden nach */; const bild: Buffer[] = [];
      // Die Magd steht still, Gras und Wasser nicht: Das zweite Nahbild zeigt, wie viel davon kommt.
      await s.evaluate(() => { (window as any).__starr = {}; }); await s.waitForTimeout(120);
      for (const art of ['nah', 'nah2', 'fern']) { await s.evaluate((nah: boolean) => { const g = (window as any).__szene.getObjectByName('bewohner:dorf-magd'); g.traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = nah; if (o.name === 'Fernfigur_Feet') o.visible = !nah; }); }, art !== 'fern'); await s.waitForTimeout(80); bild.push(await s.screenshot({ path: `${ziel}/wechsel-${name}-${art}.png` })); }
      await s.evaluate(() => { (window as any).__starr = null; });
      const roh = await Promise.all(bild.map(q => sharp(q).extract({ left: 640, top: 370, width: 160, height: 160 }).removeAlpha().raw().toBuffer()));
      for (const [wer, b] of [['Ruhe', 1], ['nah gegen fern', 2]] as const) { let sum = 0, stark = 0;
        for (let i = 0; i < roh[0]!.length; i += 3) { const d = Math.max(...[0, 1, 2].map(k => Math.abs(roh[0]![i + k]! - roh[b]![i + k]!))); sum += d; if (d > 40) stark++; }
        melde('Wechsel', name, wer, 'mittlerer Unterschied', (sum / (roh[0]!.length / 3)).toFixed(1), 'von 255, stark verändert', stark, 'von', roh[0]!.length / 3, 'Bildpunkten'); }
      // Fahrt von 25 auf 7 m: Bei 18 m tauscht das Netz wie im Spiel, der Film zeigt, ob man es sieht. Kamera und Magd bleiben an ihrem Ort, sonst schwenkt die Fahrt mit, wenn sie sich umdreht.
      if (name === 'schraeg') { await blicke(s, { weg: [weg[0], .32, weg[2]], hoch: 1, ab: 25, fov: 22, fest: true }); await s.evaluate(() => { (window as any).__starr = {}; }); await s.evaluate(() => { const w = window as any, g = w.__szene.getObjectByName('bewohner:dorf-magd'), t0 = performance.now(); const f = () => { const ab = 25 - 18 * Math.min(1, (performance.now() - t0) / 7000); if (!w.__blick) return; w.__blick.ab = ab; g.traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = ab < 18; if (o.name === 'Fernfigur_Feet') o.visible = ab >= 18; }); requestAnimationFrame(f); }; f(); }); await film(s, 'fahrt', 7); await s.evaluate(() => { (window as any).__starr = null; }); }
      await blicke(s, null); await s.waitForTimeout(300);
    }
    await b.close();
  },
  async bildzeit() {
    const [su, w, no, o] = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')).bbox as [number, number, number, number], m = ([la, lo]: readonly number[]): [number, number] => [((lo! - w) / (o - w) - .5) * (o - w) * 111320 * Math.cos((su + no) / 2 * Math.PI / 180), ((no - la!) / (no - su) - .5) * (no - su) * 111320];
    const wolf = m(STUECK.wolf.bach.ort), b = await starte(true), werte: Record<string, number[][]> = { ohne: [], mit: [] };
    for (const art of ['ohne', 'mit', 'mit', 'ohne']) {
      const s = await lade(b, stand(.6, [wolf[0] + 7, wolf[1] + 6], kennt('mulde-zugesagt'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' } }), art === 'ohne');
      if (art === 'mit') await warteNah(s); await s.waitForTimeout(3000);
      const p = await s.evaluate(() => { const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)); return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; });
      const weg = await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] + 4, wolf[1] + 3.4]] } as any, { zeitlimitMs: 20_000 } as any).then((x: any) => x.fehler ?? 'angekommen'); await s.waitForTimeout(3500);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 800) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }));
      z.sort((x, y) => x - y); const q = (a: number) => z[Math.floor(z.length * a)]!; werte[art]!.push([q(.5), q(.95), z.at(-1)!]);
      melde('Bildzeit', art, 'Median', q(.5).toFixed(2), 'ms, 95 %', q(.95).toFixed(2), 'ms, grösste', z.at(-1)!.toFixed(1), 'ms,', weg, await haltung(s));
      if (werte[art]!.length === 1) await s.screenshot({ path: `${ziel}/bildzeit-${art}.png` }); await s.context().close();
    }
    const mitte = (a: string) => werte[a]!.reduce((x, y) => x + y[0]!, 0) / werte[a]!.length; melde('Mehrkosten der feinen Magd im Median', (mitte('mit') - mitte('ohne')).toFixed(2), 'ms'); writeFileSync(`${ziel}/bildzeit.json`, JSON.stringify(werte)); await b.close();
  },
};
let fehler = 0;
for (const f of faelle.split(',')) { melde('==', f); try { await FAELLE[f]!(); } catch (e) { fehler++; melde('FEHLER', f, (e as Error).message.slice(0, 400)); } }
await server.schliesse(); process.exit(fehler ? 1 : 0);
