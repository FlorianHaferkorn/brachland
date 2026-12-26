/** D720. Ungedeckelte Bildzeiten auf fünf festen Strecken im regulären Spiel (Weltstandard, ohne Ortsprofil).
 * node tools/mess/strecken.mjs --port 4181 [--strecke wehr]… [--variante "name=&schalter=wert"]… [--dichte 2] [--laeufe 1]
 *   [--spieler] [--gedeckelt] [--fenster] [--bilder <ordner>] [--json <datei>] [--vorlauf 20] [--dauer 20]
 * Der Gang endet am letzten Punkt oder nach --dauer Sekunden. Der Vorlauf endet, wenn Programme, Texturen und Netze 3 s gleich bleiben.
 * Mehrere Varianten laufen je Strecke abwechselnd (A B, dann B A). Zeiten aus rAF, CPU aus der Bildschleife von fiber.
 * Die letzte Spalte nennt Akkustand und Netzteil. --fenster misst im sichtbaren Browserfenster statt ohne Fenster.
 * --spieler ist die Messvorschrift (D1061): Google Chrome im sichtbaren Fenster mit Bildschirmtakt, ohne Sonderschalter. Dann zählt das Mittel;
 *   der Median springt zwischen 60, 30 und 20 B/s. Ohne --spieler stapelt der Browser bis zu 30 Bilder: „CPU ms“ ist dann vor allem Warten.
 * --bilder nimmt nach dem Lauf in einem eigenen Durchgang Standbilder am Start auf (nie während der Messung).
 * --profil misst statt der Bildzeiten: GPU- und CPU-Zeit je Durchgang im Stand (nach jedem Durchgang wird auf die GPU
 *   gewartet) und das JavaScript-Profil im Gang. Für lesbare Namen mit `vite build --sourcemap` bauen und --bau <ordner> angeben.
 *   Die Aufteilung trennt Warten auf die Grafikkarte von echter Arbeit (Schatten, Zeichenaufrufe, Szene, Spiel, React).
 * --profil --gruppen 14 schaltet statt des Gangs die 14 dreiecksreichsten Gruppen einzeln ab und trennt Geometrie von Fläche.
 *   Mit --geometrie laufen dabei alle Gruppen in einem Ausschnitt von einem Pixel: Es zählen nur Eckpunkte, Aufrufe und Schatten.
 *   Der Zusatz &messaniso=N in einer Variante stellt die anisotrope Filterung aller Bodenscans zur Laufzeit um.
 * --profil --rang --sonde misst echte Bildzeiten im Stand ohne Zwischenwarten: ohne je eine Familie, Boden abgewandelt, volles Bild und ein Bildpunkt.
 *   --profil --zerlege trennt die Bildzeit nach Durchgängen und Familien, in voller Auflösung und bei einem Zehntel davon (nur Geometrie und feste Kosten bleiben).
 *   Mit --kurz nur Durchgänge in voller Größe, für alt gegen neu.
 *   Mit --probe werden einzelne Stellen der Vollbildpässe abgeschaltet, je sechsmal im Wechsel mit dem Original: Was kostet dort wirklich? Mit --boden --ersatz <json> dasselbe für das Bodenprogramm.
 *   --ab <n> beginnt am n-ten Wegpunkt der Strecke.
 *   Mit --boden --ersatz <json> gehen eigene Fälle [[Name, [alt, neu], …], …] ins Bodenprogramm, jeder achtmal im Wechsel mit einer unveränderten Kopie.
 *   ["#filter", N] als Paar stellt dazu die anisotrope Filterung der Bodenscans auf N.
 *   Mit --boden dazu das Bodenprogramm, das an immer späteren Stellen endet. Frühe Zeilen fallen zu niedrig aus, solange die Grafikkarte kalt ist.
 * --profil --fest liest die Zeitmesser der Grafikkarte je Durchgang und die Skriptzeit: wie im Spiel, bei einem Bildpunkt, bei einem Dreieck je Aufruf,
 *   ohne Schatten, ohne Spiegel und ohne je eine Familie. Die Zeitmesser der Durchgänge überlappen sich: nicht addieren, nur Zeilen vergleichen.
 * --profil --rang ordnet die Netze nach Familien (Boden, Gras, Laub, Häuser, Bauten, Figuren …) und misst bei einem Pixel je Familie dreimal:
 *   ohne sie, sie allein, und alle übrigen Netze mit einem einfachen Programm. Dazu Eckpunkte, Dreiecke und Varyings im Blick.
 * --profil --stand lässt den Gang weg: Durchgänge im Stand je Variante, zum Vergleich einzelner Schalter.
 * --durchsicht sucht statt der Bildzeiten Löcher im Gelände (G-155): Boden, Zwischenland und Fernland allein, alle 5 Bilder in
 *   vier Blickrichtungen. Über einem Höhenfeld liegt in jeder Bildspalte Himmel nur oben; Himmel unter Gelände ist ein Loch.
 * --flimmer schwenkt die Kamera am Start auf der Stelle (0; 0,1; 0,4 Grad je Bild), rechnet jedes Bild auf das vorige zurück und meldet
 *   die mittlere Abweichung der Helligkeit (0–255). Übrig bleiben Flimmern und Wind; nur Varianten desselben Orts vergleichen.
 *   Mit --kalt baut der Grafiktreiber alle Programme neu, wie beim ersten Start; sonst kommen sie aus dem Zwischenspeicher von macOS und Ruckler fehlen.
 *   Mit --ruckler <ordner> ordnet ein Lauf Bilder über 90 ms ihrer Ursache zu (siehe ruckler.mjs).
 *   Mit --windstill steht dabei die Uhr: So trennt man Wind von Fehlern des Verfahrens.
 *   Mit --windstill --wahrheit legt die Variante in voller Auflösung daneben `…-wahr.png` ab: 64 versetzte Aufnahmen gemittelt, der Maßstab für Kantenglättung und Hochskalierung.
 *   Mit --bilder liegt je Variante ein Ausschnitt aus dem laufenden Schwenk in voller Auflösung daneben.
 * --film <ordner> nimmt den Gang mit festem Zeitschritt auf (`&film=40` in der Variante = 40 B/s, sonst 30): je Bild die Mitte des Bildschirms, 1280 × 800 echte
 *   Bildpunkte. Beide Fassungen zeigen so denselben Weg bei ihrer eigenen Bildrate; über das Tempo sagt der Film nichts.
 * Immer über m1-sperre.sh starten; --strecke teilt lange Reihen auf, damit die Sperre kurz bleibt. */
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { playwright, messSpeicher, strom, stromText } from './pw.mjs';
import { bildzeiten } from './bildzeiten.mjs';
import { bereiteSpielweg, laufeSpielweg, messroute } from './hofwestroute.mjs';
import { SPURARTEN, berichteSeite, rucklerspur, werteSpurAus } from './ruckler.mjs';

const json = pfad => JSON.parse(readFileSync(new URL(pfad, import.meta.url), 'utf8'));
const antritt = json('./oental-antritt-punkte.json').punkte;
const wehrAb = antritt.findIndex(([x, z]) => x === 1040 && z === 820);
/** Punkte in Weltmetern (x, z). Gehen mit W, Blick folgt dem Weg über denselben Mauspfad wie im Spiel. */
export const STRECKEN = {
  wehr: { region: 'oental', punkte: [...antritt.slice(wehrAb, wehrAb + 2), [1072, 868], [1076, 880], [1076, 908], [1084, 920], [1104, 944]] },
  hof: { region: 'oental', punkte: messroute('hofwest').punkte },
  talweg: { region: 'oental', punkte: antritt.slice(0, 7) },
  // Bis 23.12.2026 ab −814/597,2; dort steht seit D945 fester Fels.
  felsmulde: { region: 'oental', punkte: [[-808, 601], [-775, 602], [-800, 601.2], [-775, 602]] },
  fahlmoos: { region: 'fahlmoos', punkte: messroute('ort:fahlmoos').punkte },
  // „Das Stück“ (`content/stueck/der-eimer.json`, D809): Schöpfstelle am Bach → Felsmulde → zurück, gemessen in drei Abschnitten.
  // Der Wolf steht bei −790/594, also auf `stueck-mulde`; Leute, Wolf und Hasen erscheinen nur mit `--variante "stueck=&stueck=1"`.
  'stueck-bach': { region: 'oental', punkte: [[-63, 33], [-103, 63], [-135, 91]] },
  'stueck-weg': { region: 'oental', punkte: [[-485, 461], [-491, 501], [-495, 515], [-523, 535]] },
  'stueck-mulde': { region: 'oental', punkte: [[-723, 585], [-763, 585], [-801, 585], [-811, 595]] },
  // Dorf beim Wirt: gehört nicht zum Stück, war am 22.12.2026 Messort für D727 bis D731.
  'stueck-dorf': { region: 'oental', punkte: [[696.3, -656.8], [689, -663], [685, -663], [645, -623], [621, -599]] },
};

const { values: w } = parseArgs({ options: {
  port: { type: 'string', default: '4181' }, strecke: { type: 'string', multiple: true }, variante: { type: 'string', multiple: true },
  dichte: { type: 'string', default: '2' }, laeufe: { type: 'string', default: '1' }, vorlauf: { type: 'string', default: '20' }, dauer: { type: 'string', default: '20' },
  spieler: { type: 'boolean' }, speicher: { type: 'boolean' }, skelette: { type: 'boolean' }, zerlege: { type: 'boolean' }, kurz: { type: 'boolean' }, probe: { type: 'boolean' }, ab: { type: 'string', default: '0' }, gedeckelt: { type: 'boolean' }, fenster: { type: 'boolean' }, bilder: { type: 'string' }, json: { type: 'string' }, profil: { type: 'boolean' }, durchsicht: { type: 'boolean' }, stand: { type: 'boolean' }, rang: { type: 'boolean' }, sonde: { type: 'boolean' }, fest: { type: 'boolean' }, ersatz: { type: 'string' }, film: { type: 'string' }, ruckler: { type: 'string' }, kalt: { type: 'boolean' }, windstill: { type: 'boolean' }, wahrheit: { type: 'boolean' }, flimmer: { type: 'boolean' }, boden: { type: 'boolean', default: false }, geometrie: { type: 'boolean' }, gruppen: { type: 'string', default: '0' }, bau: { type: 'string', default: 'dist' },
} });
const namen = w.strecke ?? Object.keys(STRECKEN);
for (const n of namen) if (!STRECKEN[n]) throw Error('Unbekannte Strecke ' + n);
const varianten = (w.variante ?? ['basis=']).map(v => { const i = v.indexOf('='); return [v.slice(0, i), v.slice(i + 1)]; });
const dichte = Number(w.dichte), vorlauf = Number(w.vorlauf) * 1000;
const gelesen = readdirSync(new URL('../../content/fragmente', import.meta.url)).filter(f => f.endsWith('.json'))
  .flatMap(f => { const d = json('../../content/fragmente/' + f); return (Array.isArray(d) ? d : d.fragmente ?? [d]).map(e => e.id).filter(Boolean); })
  // Fundtexte des Stücks: Mit `stueck=1` öffnet der große Eimer sonst am Start der Strecke `felsmulde` und hält den Bau an.
  .concat(readdirSync(new URL('../../content/stueck', import.meta.url)).filter(f => f.endsWith('.json'))
    .flatMap(f => (json('../../content/stueck/' + f).fragmente ?? []).map(e => e.id)));

const { chromium } = await playwright();
const browser = await chromium.launch(w.spieler ? { headless: false, channel: 'chrome' } : { headless: !w.fenster, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
  '--disable-background-networking', ...(w.gedeckelt ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])] });

/** Im Browser: wartet, bis 3 s lang nichts mehr nachgeladen wird, höchstens `grenze` ms. */
async function ruhig(grenze) {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const { info } = wurzel.getState().gl, anfang = performance.now();
  let alt = '', seit = anfang;
  while (performance.now() - anfang < grenze) {
    const neu = [info.programs?.length, info.memory.textures, info.memory.geometries].join();
    if (neu !== alt) { alt = neu; seit = performance.now(); } else if (performance.now() - seit > 3000) return;
    await new Promise(f => setTimeout(f, 200));
  }
}

/** D1109: Speicher von Seite und Grafikprozess in MiB, wie ihn die Aktivitätsanzeige zählt (samt ausgelagertem Teil). `top` kostet Rechenzeit, deshalb nie während des Laufs. */
async function prozessspeicher() {
  const sys = await browser.newBrowserCDPSession(), aus = { renderer: 0, GPU: 0 };
  const { processInfo } = await sys.send('SystemInfo.getProcessInfo'); await sys.detach();
  const art = new Map(processInfo.map(p => [String(p.id), p.type]));
  const text = await new Promise(f => execFile('top', ['-l', '1', '-stats', 'pid,mem', ...[...art].filter(([, a]) => a in aus).flatMap(([id]) => ['-pid', id])], { encoding: 'utf8' }, (_, t) => f(t ?? '')));
  for (const m of text.matchAll(/^(\d+)\S*\s+(\d+)([KMG])/gm)) { const a = art.get(m[1]); if (a in aus) aus[a] += Number(m[2]) * { K: 1 / 1024, M: 1, G: 1024 }[m[3]]; }
  return aus;
}
/** Höchstwerte alle 2 s, bis `halt` gerufen wird. */
function speicherwacht() {
  const hoch = { renderer: 0, GPU: 0, beide: 0 }; let offen = true;
  const lauf = (async () => { while (offen) { const p = await prozessspeicher().catch(() => null); if (p) { hoch.renderer = Math.max(hoch.renderer, p.renderer); hoch.GPU = Math.max(hoch.GPU, p.GPU); hoch.beide = Math.max(hoch.beide, p.renderer + p.GPU); } await new Promise(f => setTimeout(f, 2000)); } })();
  return async () => { offen = false; await lauf; return hoch; };
}

/** Anteil der CPU-Zeit aller Kerne, die zwischen zwei Ablesungen belegt war. Fremdlast verfälscht jeden Lauf. */
const kerne = () => cpus().reduce((n, { times: t }) => [n[0] + t.idle, n[1] + t.idle + t.user + t.nice + t.sys + t.irq], [0, 0]);
const belegt = (a, b) => 1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1]);

/** Im Browser: 40 Bilder im Stand. Nach jedem Durchgang liest ein Pixel das Ziel zurück, die GPU ist damit fertig. */
async function durchgaenge([gruppen, geometrie, bodenteile, rang, sonde, fest, ersatz, spieler]) {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), r = s.gl, gl = r.getContext(), info = r.info.render, pixel = new Uint8Array(4), halb = new Float32Array(4);
  let aktiv = false, bilder = 0, zeiten = {}, ohnePixel = false, amHimmel = false, kante = 1, ohneRaster = false, mitSchatten = false, frei = false;
  const warte = () => { const t = performance.now(); [1015, 1016].includes(r.getRenderTarget()?.texture.type) ? gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, halb) : gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
  const buche = (name, cpu, gpu, aufrufe, dreiecke) => { const z = zeiten[name] ??= { cpu: 0, gpu: 0, aufrufe: 0, dreiecke: 0 }; z.cpu += cpu; z.gpu += gpu; z.aufrufe += aufrufe; z.dreiecke += dreiecke; };
  const nenne = (szene, kamera) => {
    if (szene === window.__szene) return kamera === s.camera ? 'Hauptbild' : 'Spiegel';
    const u = szene.children[0]?.material?.uniforms ?? {};
    return u.uRadius ? 'Verdeckung' : u.uSchwelleHell ? 'Lichter' : u.uRichtung ? 'Weichzeichnen' : u.tHell ? 'Lichtschacht' : u.uKasten ? 'Volumennebel'
      : u.uVorherVP ? 'Verlauf' : u.tBloom ? 'Komposition' : u.tQuelle ? 'Ausgabe' : u.tTiefe && Object.keys(u).length === 3 ? 'Grobe Tiefe' : 'Sonstiges';
  };
  // gl.finish() wartet in Chrome nicht auf die GPU; nur ein Rücklesen tut es. Dafür ein eigenes Ziel mit einem Bildpunkt.
  const leseziel = gl.createFramebuffer(), lesebild = gl.createRenderbuffer(), altesBild = gl.getParameter(gl.RENDERBUFFER_BINDING), altesZiel = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  gl.bindRenderbuffer(gl.RENDERBUFFER, lesebild); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, leseziel);
  gl.framebufferRenderbuffer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, lesebild); gl.bindRenderbuffer(gl.RENDERBUFFER, altesBild); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, altesZiel);
  const warteAufGpu = () => { const t = performance.now(), alt = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, leseziel); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, alt); return performance.now() - t; };
  const zeichne = r.render, schatten = r.shadowMap.render; let innen = null, ohnePass = null;
  r.shadowMap.render = function (...a) {
    if ((ohnePixel || frei) && !mitSchatten) return;
    if (!aktiv || !a[0].length) return schatten.apply(this, a);
    const c = info.calls, d = info.triangles, t = performance.now(); schatten.apply(this, a);
    const cpu = performance.now() - t, gpu = warteAufGpu();
    if (info.calls > c) { buche('Schatten', cpu, gpu, info.calls - c, info.triangles - d); innen = { ms: cpu + gpu, aufrufe: info.calls - c, dreiecke: info.triangles - d }; }
  };
  r.render = function (szene, kamera) {
    if (frei && ohnePass?.(nenne(szene, kamera))) return;
    if (frei && szene === window.__szene && kamera === s.camera && kante !== null) { // ohne Zwischenwarten: nur die Schere setzen
      const z = r.getRenderTarget(); if (z) { const alt = z.scissor.clone(), an = z.scissorTest; z.scissor.set(0, 0, kante, kante); z.scissorTest = true; r.setRenderTarget(z); zeichne.call(this, szene, kamera); z.scissor.copy(alt); z.scissorTest = an; r.setRenderTarget(z); return; } }
    if (!aktiv) return zeichne.call(this, szene, kamera);
    // Schere auf 1 Pixel: Eckpunkte und Aufrufe bleiben, die Flächenarbeit entfällt.
    const ziel = ohnePixel && szene === window.__szene ? r.getRenderTarget() : null, schere = ziel && [ziel.scissor.clone(), ziel.scissorTest];
    if (ziel) { ziel.scissor.set(0, amHimmel ? ziel.height - 1 : 0, kante, kante); ziel.scissorTest = true; r.setRenderTarget(ziel); }
    innen = null; const c = info.calls, d = info.triangles, t = performance.now(); if (ziel && ohneRaster) gl.enable(gl.RASTERIZER_DISCARD); zeichne.call(this, szene, kamera); if (ziel && ohneRaster) gl.disable(gl.RASTERIZER_DISCARD);
    const cpu = performance.now() - t; const gpu = warte();
    buche(nenne(szene, kamera), cpu - (innen?.ms ?? 0), gpu, info.calls - c - (innen?.aufrufe ?? 0), info.triangles - d - (innen?.dreiecke ?? 0));
    if (ziel) { ziel.scissor.copy(schere[0]); ziel.scissorTest = schere[1]; r.setRenderTarget(ziel); }
  };
  let anfang = 0, summe = 0, ende, soll = 0;
  const pass = s.internal.subscribers.find(e => e.priority === 1);
  const ab1 = s.internal.subscribe({ current: () => { aktiv = bilder < soll; if (aktiv) { gl.finish(); anfang = performance.now(); } } }, -5000, pass.store);
  const ab2 = s.internal.subscribe({ current: () => { if (!aktiv) return; summe += performance.now() - anfang; aktiv = false; if (++bilder === soll) ende(); } }, 5000, pass.store);
  let abbruch = '', seitenfehler = ''; window.addEventListener('error', e => { seitenfehler ||= e.message; });
  /** Die ersten Bilder nach einem Umschalten zählen nicht (Programme, Bündel). Wirft ein Messfall beim Zeichnen, käme `ende` nie: höchstens 20 s. */
  async function messe(anzahl) {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    zeiten = {}; bilder = 0; summe = 0; const fertig = new Promise((f, zuSpaet) => { ende = f; setTimeout(() => zuSpaet(Error(`keine ${anzahl} Bilder in 20 s ${seitenfehler}`)), 20000); });
    soll = anzahl; await fertig; soll = 0;
    for (const z of Object.values(zeiten)) for (const k in z) z[k] /= anzahl;
    return { bildMs: summe / anzahl, zeiten };
  }
  const gesamt = await messe(40), zeilen = [];
  let familien = [];
  if (rang) try {
    // Einzeln abgeschaltet spart keine Gruppe so viel, wie sie allein kostet. Darum drei Maße: ohne sie, sie allein, sie als einzige mit echtem Programm.
    const familie = o => { const m = [].concat(o.material)[0]; let namen = ''; for (let e = o; e; e = e.parent) namen += '/' + (e.name || '');
      const t = `${m.name} ${namen} ${m.customProgramCacheKey().slice(0, 90)}`;
      return o.isSkinnedMesh || /MI_|Eyes|Haar/.test(t) ? 'Figuren' : /brachland-(boden|weg)|Straßenkörper|Zwischenland|Fernland/.test(t) ? 'Boden' : /brachland-haus|Milbinger|Siedlungsrest/.test(t) ? 'Häuser'
        : /Wald(Laub|Nadeln|Holz)|Weide|baum|laub|efeu|strauch|ez-/i.test(t) ? 'Bäume und Laub' : /gras|halm|Bewuchs|Schilf|segge|Farn|streu|kraut|pflanze/i.test(t) ? 'Gras und Kraut' : /wasser-v|gewaesser-wellen/.test(t) ? 'Wasser'
        : /Wehr|Steg|Wasserbloecke|holz_|Uferholz|Ufergeschiebe|fels|prop/i.test(t) ? 'Bauten, Fels, Kleinteile' : 'Übriges'; };
    const alle = []; window.__szene.traverseVisible(o => { if (o.isMesh && o.layers.mask) alle.push([o, o.layers.mask, o.material]); });
    const fam = new Map(); for (const [o] of alle) { const k = familie(o); fam.set(k, [...fam.get(k) ?? [], o]); }
    const uebersetzer = gl.getExtension('WEBGL_debug_shaders'), projektion = s.camera.projectionMatrix.clone().multiply(s.camera.matrixWorldInverse);
    const kegel = alle.find(([o]) => o.geometry.boundingSphere)?.[0].geometry.boundingSphere;
    const ebenen = (() => { const e = projektion.elements, z = i => [e[i], e[4 + i], e[8 + i], e[12 + i]], w4 = z(3); return [0, 1, 2].flatMap(i => [1, -1].map(v => w4.map((q, k) => q + v * z(i)[k]))).map(p => { const l = Math.hypot(p[0], p[1], p[2]); return p.map(q => q / l); }); })();
    const imBlick = o => { if (!o.frustumCulled || !kegel) return true; const quelle = o.boundingSphere ?? o.geometry.boundingSphere; if (!quelle) return true; const k = quelle.clone().applyMatrix4(o.matrixWorld);
      return ebenen.every(p => p[0] * k.center.x + p[1] * k.center.y + p[2] * k.center.z + p[3] >= -k.radius); };
    familien = [...fam].map(([k, netze]) => {
      const z = { name: k, netze: netze.length, gesehen: 0, ecken: 0, dreiecke: 0, varyings: {}, attribute: 0, beispiele: [...new Set(netze.map(o => (o.name || [].concat(o.material)[0].name || [].concat(o.material)[0].customProgramCacheKey().slice(0, 40)).replace(/\s+/g, ' ')))].slice(0, 8).join(', ') };
      for (const o of netze) { if (!imBlick(o)) continue; const g = o.geometry, mal = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(g.instanceCount, 1e7) : 1, ecken = (g.attributes.position?.count ?? 0) * mal;
        const m = [].concat(o.material)[0], p = r.properties.get(m).currentProgram;
        z.gesehen++; z.ecken += ecken; z.dreiecke += Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position?.count ?? 0) / 3 * mal;
        z.attribute += ecken * Object.values(g.attributes).reduce((n, a) => n + (a.isInstancedBufferAttribute ? 0 : a.itemSize * (a.array ?? a.data.array).BYTES_PER_ELEMENT), 0);
        if (p) { p.__varyings ??= (() => { 
            // three gibt die Shader nach dem Binden frei; der mitgeschriebene Text wird darum neu übersetzt.
            const h = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(h, window.__shadertext?.get(p.vertexShader) ?? ''); gl.compileShader(h); const text = uebersetzer?.getTranslatedShaderSource(h) ?? ''; gl.deleteShader(h); const b = /struct\s+\w*VertexOut\w*\s*\{([\s\S]*?)\}/.exec(text)?.[1] ?? text;
            let n = 0; for (const [, art, breite, spalten] of b.matchAll(/\b(float|half|int|uint)([234]?)(?:x([234]))?\s+\w+/g)) n += (Number(breite) || 1) * (Number(spalten) || 1); return [n, b.slice(0, 1500)]; })();
          const v = z.varyings[p.__varyings[0]] ??= { ecken: 0, text: p.__varyings[1], programm: m.customProgramCacheKey().replace(/\s+/g, ' ').slice(0, 70) }; v.ecken += ecken; } }
      return z; });
    const zeile = (name, netze, e) => { const z = e.zeiten.Hauptbild ?? { cpu: 0, gpu: 0, aufrufe: 0, dreiecke: 0 }; zeilen.push([name, netze, z.cpu + z.gpu, z.aufrufe, z.dreiecke / 1e3, z.cpu]); };
    const schlicht = alle.map(([, , m]) => [].concat(m)[0]).find(m => m.type === 'MeshBasicMaterial').clone(); schlicht.map = null; schlicht.transparent = false; schlicht.onBeforeCompile = () => {}; schlicht.customProgramCacheKey = () => 'messung-schlicht';
    const vereinfache = drin => { for (const [o, , m] of alle) if (drin(o) && ![].concat(m).some(x => x.isShaderMaterial)) o.material = Array.isArray(m) ? m.map(() => schlicht) : schlicht; };
    const zurueck = () => { for (const [o, maske, m] of alle) { o.layers.mask = maske; o.material = m; } amHimmel = ohneRaster = mitSchatten = false; kante = frei ? null : 1; };
    const faelle = [['alles', () => {}], ['alle einfach', () => vereinfache(() => true)], ['keine Netze', () => { for (const [o] of alle) o.layers.mask = 0; }]];
    for (const [k, netze] of fam) { const drin = new Set(netze);
      faelle.push(['ohne ' + k, () => { for (const o of netze) o.layers.mask = 0; }], ['nur ' + k, () => { for (const [o] of alle) if (!drin.has(o)) o.layers.mask = 0; }],
        ['übrige einfach, echt: ' + k, () => vereinfache(o => !drin.has(o))], ['einfach: ' + k, () => vereinfache(o => drin.has(o))]); }
    // Eckpunkte oder Fläche? Dasselbe Material mit leerem Fragmentprogramm, und mit vollem Fragmentprogramm, aber allen Ecken außerhalb des Bildes.
    const teilklone = new Map(), abgewandelt = (m, art) => { if (m.isShaderMaterial) return m; const key = art + m.uuid; if (teilklone.has(key)) return teilklone.get(key);
      const n = m.clone(); n.defines = { ...m.defines }; n.onBeforeCompile = (sh, g) => { m.onBeforeCompile(sh, g); if (art === 'kopie') return; if (art === 'leer') sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, '$&\n  gl_FragColor = vec4(.4); if (true) return;\n');
        else if (art === 'frueh') sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, '$&\n  if (gl_FragCoord.x > -1.0) { gl_FragColor = vec4(.4); return; }\n'); // nicht wegkürzbar: Varyings und Eckpunktarbeit bleiben
        else sh.vertexShader = sh.vertexShader.replace(/\}\s*$/, '  gl_Position = vec4(2., 2., 2., 1.);\n}'); };
      n.onBeforeRender = m.onBeforeRender; n.customProgramCacheKey = () => `messung-${art}-${m.customProgramCacheKey()}`; teilklone.set(key, n); return n; };
    for (const k of ['Boden', 'Häuser', 'Bäume und Laub']) { const drin = new Set(fam.get(k) ?? []); if (!drin.size) continue;
      for (const [titel, art] of [['leeres Fragmentprogramm', 'leer'], ['Fragment bricht sofort ab', 'frueh'], ['Ecken außerhalb', 'weg']]) faelle.push([`nur ${k}, ${titel}`, () => { for (const [o, , m] of alle) if (!drin.has(o)) o.layers.mask = 0; else o.material = Array.isArray(m) ? m.map(x => abgewandelt(x, art)) : abgewandelt(m, art); }]); }
    // Liegt der eine Bildpunkt auf teurem Boden, zählt seine Fläche mit. Gegenprobe mit einem Bildpunkt am oberen Rand.
    for (const k of ['alles', 'alle einfach', 'keine Netze', 'nur Boden', 'nur Häuser', 'nur Bäume und Laub', 'nur Gras und Kraut']) { const f = faelle.find(([n]) => n === k); if (f) faelle.push([`${k === 'alles' || k === 'alle einfach' || k === 'keine Netze' ? 'nur zum Vergleich ' : ''}${k}, Bildpunkt oben`, () => { f[1](); amHimmel = true; }]); }
    if (sonde) { // Echte Bildzeit ohne Zwischenwarten. Rücklesen zwischen den Durchgängen wartet je nach Ziel verschieden und verschiebt Kosten.
      const boden = new Set((fam.get('Boden') ?? []).filter(o => ![].concat(o.material).some(m => m.isShaderMaterial))), tausche = (drin, art) => { for (const [o, , m] of alle) if (drin.has(o)) o.material = Array.isArray(m) ? m.map(x => abgewandelt(x, art)) : abgewandelt(m, art); };
      const merkLage = new Map(), stelleZurueck = () => { for (const [o, l] of merkLage) o.renderOrder = l; merkLage.clear(); nachher?.(); zurueck(); };
      let nachher;
      const aus = drin => { for (const o of drin) o.layers.mask = 0; }, nurDie = drin => { for (const [o] of alle) if (!drin.has(o)) o.layers.mask = 0; };
      const faelle2 = [['wie im Spiel', () => {}], ['ohne Schattenpass', () => { mitSchatten = false; }], ['ohne Netze', () => aus(alle.map(([o]) => o))], ...[...fam].map(([k, netze]) => [`ohne ${k}`, () => aus(netze)]), ['nur Boden', () => nurDie(boden)],
        ['Boden unverändert kopiert', () => tausche(boden, 'kopie')], ['Boden bricht sofort ab', () => tausche(boden, 'frueh')], ['Boden leeres Fragmentprogramm', () => tausche(boden, 'leer')], ['Boden Ecken außerhalb', () => tausche(boden, 'weg')], ['Boden einfach', () => vereinfache(o => boden.has(o))],
        ...[['Boden zuletzt', 900], ['Boden nach Häusern, vor Pflanzen', .4], ['Boden zuerst', -400]].map(([n, lage]) => [n, () => { for (const o of boden) { merkLage.set(o, o.renderOrder); o.renderOrder = lage; } }]),
        ['Himmel, Fernland, Zwischenland zuletzt', () => { for (const [o] of alle) if (o.renderOrder <= -499) { merkLage.set(o, o.renderOrder); o.renderOrder = 950; } }]];
      let paare2 = null;
      if (bodenteile) { // Woraus besteht die Bodenfläche? Nur die Kacheln mit dem großen Bodenprogramm.
        const kacheln = new Set([...boden].filter(o => /brachland-boden/.test([].concat(o.material)[0].customProgramCacheKey()))), umbau = new Map();
        let falle = 0; const mit = (f, fall = falle++) => () => { for (const o of kacheln) { const m = o.material, key = `${fall}|${m.uuid}`; /* je Fall eigen: gleicher Funktionstext hieß früher gleiches Programm */ if (!umbau.has(key)) { const n = m.clone(), nr = umbau.size; n.onBeforeRender = m.onBeforeRender; n.defines = { ...m.defines }; n.onBeforeCompile = (sh, g) => { m.onBeforeCompile(sh, g); sh.fragmentShader = f(sh.fragmentShader); }; n.customProgramCacheKey = () => `bodenteil-${nr}-${m.customProgramCacheKey()}`; umbau.set(key, n); } o.material = umbau.get(key); } };
        const teil = (von, bis) => f => { const a = f.indexOf(von), b = f.indexOf(bis, a); if (a < 0 || b < 0) throw Error(`Shaderteil fehlt: ${von}`); return f.slice(0, a) + f.slice(b); };
        const scan = ergebnis => f => `vec4 messScan(sampler2D t, vec2 u, vec2 a, vec2 b) { return ${ergebnis}; }\n` + f.replace(/textureGrad\s*\(/g, 'messScan(');
        const bilder = new Set(), filter = gl.getExtension('EXT_texture_filter_anisotropic'); for (const o of kacheln) for (const u of Object.values(r.properties.get(o.material).uniforms ?? {})) if (u?.value?.isTexture && u.value.anisotropy > 1) bilder.add(u.value);
        const stelle = n => { for (const t of bilder) { r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(t).__webglTexture); gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, n); } gefiltert = n !== 8; }; let gefiltert = false;
        nachher = () => { if (gefiltert) stelle(8); for (const o of kacheln) o.receiveShadow = true; };
        console.log('gefilterte Bilder', bilder.size, 'Kacheln', kacheln.size);
        const ersetze = paare => mit(f => paare.reduce((s, [alt, neu]) => { if (!s.includes(alt)) throw Error('Stelle im Shader fehlt: ' + alt); return s.replaceAll(alt, () => neu); }, f));
        if (ersatz) { const kopie = ersetze([]); paare2 = [['ohne Bodenkacheln', () => aus(kacheln), kopie], ['unverändert (Streuung)', ersetze([]), kopie], ...ersatz.map(([n, ...paare]) => { const filter = paare.find(q => q[0] === '#filter'), f = ersetze(paare.filter(q => q !== filter)); return [n, () => { f(); if (filter) stelle(filter[1]); }, kopie]; })]; faelle2.length = 1; }
        else faelle2.splice(1, Infinity, ['ohne Bodenkacheln', () => aus(kacheln)], ['zuletzt gezeichnet', () => { for (const o of kacheln) { merkLage.set(o, o.renderOrder); o.renderOrder = 900; } }], ['unverändert kopiert', mit(f => f)],
          ...[4, 2, 1].map(n => [`Filterung ${n} statt 8`, () => stelle(n)]), ['Scans ohne eigene Ableitung', mit(scan('texture(t, u)'))], ['Scans einfarbig', mit(scan('vec4(.5, .5, .9, .5)'))],
          ['ohne Detailnormalen', mit(teil('float detailNah', 'normal = normalize(normal);'))], ['ohne Kornrelief', mit(teil('vec2 kornOrt', 'float detailNah'))],
          ['ohne Parallaxen', mit(f => f.replace('if (pomGewicht > 0.01', 'if (false && pomGewicht > 0.01').replace('if (fpGewicht > 0.01)', 'if (false)'))],
          ['ohne Schattenempfang', () => { for (const o of kacheln) o.receiveShadow = false; }], ['ohne Licht', mit(f => f.replace('#include <lights_fragment_begin>', 'reflectedLight.indirectDiffuse = diffuseColor.rgb;').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', ''))],
          ['einfaches Material', () => { for (const o of kacheln) o.material = schlicht; }],
          // Das Programm endet an immer späteren Stellen; der Zuwachs von Zeile zu Zeile ist der Preis des Abschnitts dazwischen.
          ...[['Beginn', '#include <map_fragment>', 'vec3(.3)'], ['Rauschen und Biomton', '  vec2 uvWiese = ', 'diffuseColor.rgb'], ['Relief-Suche', '#ifdef BODENSCAN_FARBE', 'diffuseColor.rgb + .001 * vec3(uvWiese, uvWald.x)'],
            ['Farbscans', '  vec4 scanHoehe = ', 'diffuseColor.rgb * (sWiese + sWald + sSchutt + sFels).rgb'], ['Mischung und Narbe', '#include <alphamap_fragment>', 'diffuseColor.rgb'], ['Grundnormale', '  vec2 kornOrt = ', 'diffuseColor.rgb + .1 * normal'],
            ['Kornrelief', '  float detailNah = ', 'diffuseColor.rgb + .1 * normal'], ['Detailnormalen', '#include <lights_physical_fragment>', 'diffuseColor.rgb + .1 * normal'], ['Sonne und Schatten', '#include <lights_fragment_maps>', 'reflectedLight.directDiffuse + reflectedLight.directSpecular'],
            ['Umgebungslicht', '#include <opaque_fragment>', 'outgoingLight'], ['Nebel und Tonwert', null, '']].map(([n, stelle, farbe]) => [`endet nach: ${n}`, mit(f => { if (!stelle) return f; if (f.split(stelle).length !== 2) throw Error('Stelle im Shader fehlt: ' + stelle);
              return f.replace(stelle, () => `\n  gl_FragColor = vec4(${farbe}, 1.); if (true) return;\n${stelle}`); })])); }
      // Ohne Bildschirmtakt warten bis zu 30 Bilder (D1061). Wer früher zu zählen beginnt, misst noch den vorigen Fall.
      const intervall = async anzahl => { for (let i = 0; i < (spieler ? 8 : 36); i++) await new Promise(requestAnimationFrame); const t = performance.now(); for (let i = 0; i < anzahl; i++) await new Promise(requestAnimationFrame); return (performance.now() - t) / anzahl; }; // Mittel: Bei wenig CPU-Arbeit kommen Bilder stoßweise
      const liste = (bodenteile ? [null] : [null, 1]).flatMap(k => faelle2.filter(([n]) => k === null || /^(wie|ohne (Schatten|Netze|Figuren|Bäume|Häuser|Gras))/.test(n)).map(([n, f]) => [`${k === null ? 'volles Bild' : 'ein Bildpunkt'} | ${n}`, () => { mitSchatten = true; kante = k; f(); }]));
      if (/^zerlege/.test(sonde)) { // Was hängt an Bildpunkten, was an Geometrie, was an den Durchgängen? Jeder Fall lässt etwas weg; die Ersparnisse überlappen und addieren sich nicht.
        const wirft = alle.map(([o]) => [o, o.castShadow]), dichte = s.viewport.dpr, neben = Object.keys(gesamt.zeiten).filter(n => !/^(Hauptbild|Schatten|Spiegel)$/.test(n));
        const ruhe = () => { ohnePass = null; for (const [o, an] of wirft) o.castShadow = an; stelleZurueck(); mitSchatten = true; }, nurHaupt = () => { ohnePass = n => n !== 'Hauptbild'; mitSchatten = false; };
        const grob = [['wie im Spiel', () => {}], ['gar nichts gezeichnet', () => { ohnePass = () => true; mitSchatten = false; }], ['ohne Schattenpass', () => { mitSchatten = false; }], ['ohne Hauptbild', () => { ohnePass = n => n === 'Hauptbild'; }],
          ['ohne Nachbearbeitung', () => { ohnePass = n => neben.includes(n); }], ['nur Hauptbild', nurHaupt], ['nur Hauptbild ohne Netze', () => { nurHaupt(); aus(alle.map(([o]) => o)); }],
          ['ohne Boden und Nachbearbeitung', () => { ohnePass = n => neben.includes(n); aus(fam.get('Boden') ?? []); }], ['ohne Boden, Nachbearbeitung und Schattenpass', () => { ohnePass = n => neben.includes(n); mitSchatten = false; aus(fam.get('Boden') ?? []); }],
          ['Basis, zweites Mal', () => {}]];
        const je = [...fam].flatMap(([k, netze]) => [[`ohne ${k}`, () => aus(netze)], [`nur Hauptbild, nur ${k}`, () => { nurHaupt(); nurDie(new Set(netze)); }]]);
        const voll = sonde === 'zerlege-kurz' ? [...grob, ...neben.map(n => [`ohne ${n}`, () => { ohnePass = q => q === n; }]), ...grob.slice(0, 1)] : [...grob, ...(gesamt.zeiten.Spiegel ? [['ohne Spiegel', () => { ohnePass = n => n === 'Spiegel'; }]] : []), ...neben.map(n => [`ohne ${n}`, () => { ohnePass = q => q === n; }]), ...je,
          ...[...fam].filter(([, netze]) => netze.some(o => o.castShadow)).map(([k, netze]) => [`${k} ohne Schattenwurf`, () => { for (const o of netze) o.castShadow = false; }])];
        const kurz = grob.filter(([n]) => /^(wie|Basis|nur Hauptbild$)/.test(n)), stufen = sonde === 'zerlege-kurz' ? [[1, voll]] : [[1, voll], [.7, kurz], [.5, kurz], [.1, [...grob, ...je]]];
        // Eigener Antrieb statt Bildschleife: Der Browser taktet leere Bilder selbst (25 ms), und ohne Takt warten 30 Bilder. Höchstens zwei Bilder sind unterwegs (wie D1062);
        // gezählt wird, was die Grafikkarte fertig meldet. Mitte aus vier Blöcken, damit eine Störung nicht den ganzen Fall verschiebt.
        const unterwegs = [], fertig = [], kanal = new MessageChannel(); let eng = true; s.internal.active = false;
        kanal.port1.onmessage = () => { while (unterwegs.length && gl.getSyncParameter(unterwegs[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(unterwegs.shift()); fertig.push(performance.now()); }
          if (!eng) return; if (unterwegs.length < 2) { wurzel.getState().advance(performance.now()); unterwegs.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush(); } kanal.port2.postMessage(0); }; kanal.port2.postMessage(0);
        const bis = async n => { const ziel = fertig.length + n; while (fertig.length < ziel) await new Promise(f => setTimeout(f, 4)); };
        const takte = async (vor, n) => { await bis(vor); const a = fertig.length - 1; await bis(n); const z = fertig.slice(a, a + n + 1), k = n / 4, bl = [0, 1, 2, 3].map(i => (z[(i + 1) * k] - z[i * k]) / k).sort((x, y) => x - y); return (bl[1] + bl[2]) / 2; };
        const stelleDichte = async x => { wurzel.setState({ setDpr: urDpr }); wurzel.getState().setDpr(x); wurzel.setState({ setDpr: () => {} }); await new Promise(f => setTimeout(f, 2000)); }, urDpr = s.setDpr; // sonst setzt die Leinwand die Dichte beim nächsten Rendern zurück
        if (sonde === 'zerlege-probe') { // Einzelne Stellen der Vollbildpässe am laufenden Programm ersetzen, je sechsmal im Wechsel mit dem Original.
          const stoff = {}, ziele = {}, huelle = r.render, geaendert = new Map(), umgestellt = new Map();
          r.render = function (sz, k) { const n = nenne(sz, k); if (n !== 'Spiegel') { if (n !== 'Hauptbild') stoff[n] = sz.children[0].material; const z = r.getRenderTarget(); if (z) (ziele[n] ??= new Set()).add(z); } return huelle.call(this, sz, k); };
          const ersetzt = (n, ...paare) => () => { const m = stoff[n]; if (!m) throw Error(`Durchgang fehlt: ${n}`); geaendert.set(m, m.fragmentShader); for (const [a, b] of paare) { if (!m.fragmentShader.includes(a)) throw Error(`Stelle fehlt: ${a}`); m.fragmentShader = m.fragmentShader.replace(a, () => b); } m.needsUpdate = true; };
          const schmal = n => () => { for (const z of ziele[n]) { umgestellt.set(z, [z.texture.type, z.texture.format]); z.texture.type = 35899; z.texture.format = 1022; z.dispose(); } }; // R11F_G11F_B10F, halb so breit wie RGBA mit 16 Bit
          const heil = () => { for (const [m, text] of geaendert) { m.fragmentShader = text; m.needsUpdate = true; } geaendert.clear(); for (const [z, [art, format]] of umgestellt) { z.texture.type = art; z.texture.format = format; z.dispose(); } umgestellt.clear(); ruhe(); };
          const einfarbig = ['void main() {', 'void main() {\n gl_FragColor = vec4(.3, .3, .3, 5.); if (true) return;'], ohne = regel => () => { ohnePass = n => regel.test(n); };
          frei = true; await bis(6);
          let paar = null;
          if (stoff['Grobe Tiefe']) { // Beide Fassungen aus demselben Bild: gleiche Tiefe, gleiche Farbe, nur die Verdeckung neu gerechnet.
            const B = gl.drawingBufferWidth, H = gl.drawingBufferHeight, bilder = []; let aoSzene, aoKamera, aoZiel; const davor = r.render;
            const lies = () => { const p = new Uint8Array(B * H * 4); gl.readPixels(0, 0, B, H, gl.RGBA, gl.UNSIGNED_BYTE, p); bilder.push(p); };
            r.render = function (sz, k) { const n = nenne(sz, k), z = r.getRenderTarget(); if (n === 'Verdeckung') { aoSzene = sz; aoKamera = k; aoZiel = z; } davor.call(this, sz, k);
              if (n !== 'Komposition' || bilder.length) return; lies(); for (const grob of [true, false]) { if (!grob) ersetzt('Verdeckung', ['texture2D(tGrob, suv).x', 'meter(suv)'])(); r.setRenderTarget(aoZiel); davor.call(this, aoSzene, aoKamera); r.setRenderTarget(z); davor.call(this, sz, k); lies(); } };
            await bis(4); r.render = davor; heil();
            const [grob, nochmal, voll] = bilder, alsBild = p => { const l = document.createElement('canvas'); l.width = B; l.height = H; const c = l.getContext('2d'), d = c.createImageData(B, H); for (let y = 0; y < H; y++) d.data.set(p.subarray((H - 1 - y) * B * 4, (H - y) * B * 4), y * B * 4); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; c.putImageData(d, 0, 0); return l.toDataURL('image/png'); };
            const abstand = (a, b) => { let summe = 0, ueber4 = 0, ueber12 = 0, max = 0, hell = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); summe += d; ueber4 += d > 4; ueber12 += d > 12; max = Math.max(max, d); hell += a[i + 1] - b[i + 1]; } const n = a.length / 4; return `mittel ${(summe / n).toFixed(3)}, über 4: ${(ueber4 / n * 100).toFixed(2)} %, über 12: ${(ueber12 / n * 100).toFixed(3)} %, höchstens ${max}, Helligkeit ${(hell / n).toFixed(3)}`; };
            const diff = grob.map((x, i) => i % 4 === 3 ? 255 : Math.min(255, Math.abs(x - voll[i]) * 8)); console.log(`§ Bildabstand grob gegen grob: ${abstand(grob, nochmal)}`); console.log(`§ Bildabstand grob gegen voll: ${abstand(grob, voll)}`); paar = { grob: alsBild(grob), voll: alsBild(voll), 'unterschied-mal-8': alsBild(diff) }; }
          const proben = paar && fest ? [] : paare2 ?? [['nichts geändert (Streuung)', () => {}], ['Verdeckung weg', ohne(/^(Verdeckung|Grobe Tiefe)$/)], ...(stoff['Grobe Tiefe'] ? [['Verdeckung: volle statt grober Tiefe', () => { ersetzt('Verdeckung', ['texture2D(tGrob, suv).x', 'meter(suv)'])(); ohnePass = n => n === 'Grobe Tiefe'; }]] : []), ['Verdeckung: 6 statt 12 Proben', ersetzt('Verdeckung', ['i < 12', 'i < 6'])], ['Verdeckung: 1 statt 12 Proben', ersetzt('Verdeckung', ['i < 12', 'i < 1'])],
            ['Verdeckung: 12 Proben dicht beisammen', ersetzt('Verdeckung', ['float r = uRadius', 'float r = .01 * uRadius'])], ['Komposition einfarbig', ersetzt('Komposition', einfarbig)], ['Hauptbild: Ziel mit 32 statt 64 Bit', schmal('Hauptbild')],
            ['Lichter, Schacht, Weichzeichnen weg', ohne(/^(Lichter|Lichtschacht|Weichzeichnen)$/)],
            ...(stoff.Verlauf ? [['Verlauf einfarbig', ersetzt('Verlauf', einfarbig)], ['Verlauf: 1 statt 9 Nachbarn', ersetzt('Verlauf', ['int j = -1; j <= 1', 'int j = 0; j <= 0'], ['int i = -1; i <= 1', 'int i = 0; i <= 0'])],
              ['Verlauf: 5 statt 9 Nachbarn', ersetzt('Verlauf', ['ivec2 p = clamp(kern', 'if (i * j != 0) continue; ivec2 p = clamp(kern'])], ['Verlauf: Tiefe nur in der Mitte', ersetzt('Verlauf', ['nah = min(nah, texelFetch(tTiefe, p, 0).x);', 'if (i == 0 && j == 0) nah = texelFetch(tTiefe, p, 0).x;'])], ['Verlauf: Vorbild mit 1 statt 5 Abgriffen', ersetzt('Verlauf', ['vec3 alt = liesVerlauf(vorUv);', 'vec3 alt = texture2D(tVerlauf, vorUv).rgb;'])],
              ['Verlauf: Ziele mit 32 statt 64 Bit', schmal('Verlauf')], ['Ausgabe ohne Schärfung', ersetzt('Ausgabe', ['schaerfe(tQuelle, vUv, mitte)', 'mitte'])], ['Ausgabe einfarbig', ersetzt('Ausgabe', einfarbig)]] : [])];
          for (const [n, f, basis] of proben) { const gewinn = [], grund = [], mitte = l => (l[2] + l[3]) / 2;
            try { for (let i = 0; i < 6; i++) { const z = {}; for (const k of i % 2 ? ['alt', 'neu'] : ['neu', 'alt']) { heil(); (k === 'neu' ? f : basis)?.(); z[k] = await takte(5, 12); } gewinn.push(z.alt - z.neu); grund.push(z.alt); } }
            catch (e) { console.log(`§ Probe | ${n} | FEHLER ${e.message}`); continue; }
            gewinn.sort((a, b) => a - b); grund.sort((a, b) => a - b); const text = `Probe | ${n} | Basis ${mitte(grund).toFixed(1)} | spart ${mitte(gewinn).toFixed(1)} (${gewinn[1].toFixed(1)} … ${gewinn[4].toFixed(1)})`; zeilen.push([text, 0, mitte(gewinn), 0, 0, 0]); console.log('§ ' + text); }
          heil(); r.render = huelle; frei = eng = false; s.internal.active = true; s.invalidate(); return { ...gesamt, zeilen, abbruch, familien, paar }; }
        frei = true; for (const [, f] of voll) { ruhe(); f(); await bis(2); }
        for (const runde of [stufen, [...stufen].reverse()]) for (const [anteil, faelle3] of runde) { ruhe(); await stelleDichte(dichte * anteil);
          for (const [n, f] of runde === stufen ? faelle3 : [...faelle3].reverse()) { ruhe(); f(); const ms = await takte(5, 24), z = [`${gl.drawingBufferWidth}×${gl.drawingBufferHeight} | ${n}`, 0, ms, info.calls, info.triangles / 1e3, 0]; zeilen.push(z); console.log('§ ' + z.join(' | ')); } }
        ruhe(); await stelleDichte(dichte); wurzel.setState({ setDpr: urDpr }); frei = eng = false; s.internal.active = true; s.invalidate(); for (const n of teilklone.values()) n.dispose(); schlicht.dispose(); return { ...gesamt, zeilen, abbruch, familien }; }
      if (fest) { // GPU-Zeit je Durchgang mit Zeitmessern der Grafikkarte, dazu Skriptzeit. Kein Zwischenwarten.
        const uhr = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!uhr) throw Error('Browser bietet keinen GPU-Zeitmesser');
        let weg = {}, js = 0, beginn = 0, gezaehlt = 0, offen = null, laeuft = ''; const huelle = r.render, dunkel = r.shadowMap.render;
        const zu = () => { if (laeuft) gl.endQuery(uhr.TIME_ELAPSED_EXT); const n = laeuft; laeuft = ''; return n; };
        const auf = n => { if (!offen || !n) return; const q = gl.createQuery(); gl.beginQuery(uhr.TIME_ELAPSED_EXT, q); laeuft = n; offen.push([n, q]); };
        r.render = function (sz, k) { if (weg.spiegel && sz === window.__szene && k !== s.camera) return; const n = zu(); auf(nenne(sz, k)); try { return huelle.call(this, sz, k); } finally { zu(); auf(n); } };
        r.shadowMap.render = function (...a) { const n = zu(); auf('Schatten'); try { return dunkel.apply(this, a); } finally { zu(); auf(n); } };
        const kuerze = (ziel, name, stelle, mal) => { const q = ziel?.[name]; if (!q) return; ziel[name] = function (...a) { if (weg.dreieck) { a[stelle] = Math.min(a[stelle], 3); if (mal) a[mal] = Math.min(a[mal], 1); } return q.apply(ziel, a); }; };
        kuerze(gl, 'drawArrays', 2); kuerze(gl, 'drawElements', 1); kuerze(gl, 'drawArraysInstanced', 2, 3); kuerze(gl, 'drawElementsInstanced', 1, 4);
        const viele = gl.getExtension('WEBGL_multi_draw'), drei = new Int32Array(4096).fill(3);
        for (const [name, anzahl] of [['multiDrawElementsWEBGL', 6], ['multiDrawArraysWEBGL', 5]]) { const q = viele?.[name]; if (q) viele[name] = function (...a) { if (weg.dreieck) { a[name === 'multiDrawElementsWEBGL' ? 1 : 3] = drei; a[anzahl] = Math.min(a[anzahl], 1); } return q.apply(viele, a); }; }
        s.internal.subscribe({ current: () => { beginn = performance.now(); if (offen) gezaehlt++; } }, -6000, pass.store); s.internal.subscribe({ current: () => { js += performance.now() - beginn; } }, 6000, pass.store);
        const netzeVon = [...fam], stufen = [['wie im Spiel', {}], ['ein Bildpunkt', { punkt: 1 }], ['ein Bildpunkt, ein Dreieck je Aufruf', { punkt: 1, dreieck: 1 }], ['ohne Schattenpass', { schatten: 1 }], ['ohne Spiegel', { spiegel: 1 }],
          ...netzeVon.map(([k, netze]) => [`ohne ${k}`, {}, netze]), ...netzeVon.map(([k, netze]) => [`ein Bildpunkt, ohne ${k}`, { punkt: 1 }, netze])];
        const naechstes = () => new Promise(requestAnimationFrame);
        const lies = async f => { const [name, was, ohne] = f; weg = was; mitSchatten = !was.schatten; kante = was.punkt ? 1 : null; if (ohne) aus(ohne); for (let i = 0; i < 8; i++) await naechstes();
          js = 0; const t = performance.now(); for (let i = 0; i < 24; i++) await naechstes(); const wand = (performance.now() - t) / 24, skript = js / 24;
          offen = []; gezaehlt = 0; for (let i = 0; i < 12; i++) await naechstes(); const fragen = offen; offen = null; const ab = performance.now(), gpu = {};
          for (const [n, q] of fragen) { while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (performance.now() - ab > 8000) throw Error('GPU-Zeitmesser antwortet nicht'); await naechstes(); } gpu[n] = (gpu[n] ?? 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / gezaehlt; gl.deleteQuery(q); }
          weg = {}; zurueck(); return { name, wand, skript, gpu, gestoert: gl.getParameter(uhr.GPU_DISJOINT_EXT) }; };
        const tafel = []; frei = true; for (const runde of [stufen, [...stufen].reverse()]) for (const f of runde) tafel.push(await lies(f)); frei = false;
        r.render = huelle; r.shadowMap.render = dunkel; schlicht.dispose(); return { ...gesamt, zeilen, abbruch, familien, tafel }; }
      frei = true; for (const [, f] of liste) { f(); await intervall(2); stelleZurueck(); }
      for (const runde of [liste, [...liste].reverse()]) for (const [n, f] of runde) { f(); zeilen.push([`Bildzeit | ${n}`, 0, await intervall(32), 0, 0, 0]); stelleZurueck(); }
      const paare = []; // Fall und Kopie direkt im Wechsel (AB, BA, …): Erwärmung und Fremdlast treffen beide gleich.
      if (paare2) { for (const [, f] of paare2) { f(); await intervall(2); stelleZurueck(); }
        for (const [n, f, kopie] of paare2) { const werte = []; for (let i = 0; i < 8; i++) { const z = {}; for (const k of i % 2 ? ['alt', 'neu'] : ['neu', 'alt']) { (k === 'neu' ? f : kopie)(); z[k] = await intervall(20); stelleZurueck(); } werte.push(z); } paare.push([n, werte]); } }
      frei = false; for (const n of teilklone.values()) n.dispose(); schlicht.dispose(); return { ...gesamt, zeilen, abbruch, familien, paare }; }
    // Was lädt jedes Bild nach?
    const last = {}; for (const f of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'bufferData', 'bufferSubData', 'generateMipmap', 'useProgram', 'uniformMatrix4fv']) { const q = gl[f]; gl[f] = function (...a) { if (aktiv) { const e = last[f] ??= [0, 0]; e[0]++; const d = a.find(x => x?.byteLength); if (d) e[1] += d.byteLength; } return q.apply(this, a); }; }
    ohnePixel = true;
    const nachladen = {}; for (const n of ['alles', 'nur Boden']) { for (const f in last) delete last[f]; faelle.find(([x]) => x === n)[1](); await messe(12); zurueck(); nachladen[n] = Object.entries(last).map(([f, [zahl, b]]) => `${f} ${(zahl / 12).toFixed(1)}×${b ? ' ' + (b / 12288).toFixed(1) + ' KB' : ''}`).join(', '); }
    familien.nachladen = nachladen;
    for (const [, schalte] of faelle.filter(([n]) => /einfach|, /.test(n))) { schalte(); await messe(2); zurueck(); } // Programme übersetzen, zählt nicht
    for (const runde of [faelle, [...faelle].reverse()]) for (const [name, schalte] of runde) { schalte(); zeile(name, 0, await messe(12)); zurueck(); }
    ohnePixel = false; schlicht.dispose(); for (const n of teilklone.values()) n.dispose();
  } catch (f) { abbruch = `Rangliste nach „${zeilen.at(-1)?.[0]}“: ${f.message}`; }
  else if (bodenteile) try {
    // Was im Bodenprogramm kostet? Teile am fertigen Shadertext austauschen, sonst bleibt alles gleich.
    const netze = []; window.__szene.traverseVisible(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.customProgramCacheKey().includes('brachland-boden')) netze.push(o); });
    const zeile = (name, e) => { const z = e.zeiten.Hauptbild; zeilen.push([name, netze.length, z.cpu + z.gpu, z.aufrufe, z.dreiecke / 1e3]); };
    const tausche = async (name, bearbeite, schatten = true) => {
      const alt = netze.map(o => [o.material, o.receiveShadow]), neu = new Map();
      for (const o of netze) {
        const m = o.material;
        if (!neu.has(m)) { const n = m.clone(), key = m.customProgramCacheKey(); if (bearbeite) n.defines = { ...m.defines };
          n.onBeforeCompile = (shader, gl) => { if (!bearbeite) return; m.onBeforeCompile(shader, gl); shader.fragmentShader = bearbeite(shader.fragmentShader); };
          n.customProgramCacheKey = () => `messung-${name}-${key}`; neu.set(m, n); }
        o.material = neu.get(m); o.receiveShadow = schatten && o.receiveShadow;
      }
      zeile(name, await messe(16)); netze.forEach((o, i) => { [o.material, o.receiveShadow] = alt[i]; }); for (const n of neu.values()) n.dispose();
    };
    const ohneTeil = kapitel => f => { const a = f.indexOf(`#include <${kapitel}>`) + kapitel.length + 11, b = f.slice(a).search(/#include <|vec3 totalDiffuse/) + a; return f.slice(0, a) + '\n' + f.slice(b); };
    zeile('Boden, unverändert', gesamt);
    const ersetze = (alt, neu) => f => { if (!f.includes(alt)) throw Error(`Shaderteil fehlt: ${alt}`); return f.replace(alt, neu); };
    const ohneBlock = (von, bis) => f => { const a = f.indexOf(von), b = f.indexOf(bis, a); if (a < 0 || b < 0) throw Error(`Shaderteil fehlt: ${von}`); return f.slice(0, a) + f.slice(b); };
    const faelle = [['Boden, geklont', f => f],
      ['ohne Relief und Detailnormalen', ohneTeil('normal_fragment_maps')],
      ['ohne Kornrelief', ohneBlock('vec2 kornOrt', 'float detailNah')],
      ['ohne Detailnormalen', ohneBlock('float detailNah', 'normal = normalize(normal);')],
      ['Detailnormalen ohne Fels', ersetze('if (detailNah > 0.0 && scanGewicht.w > 0.0)', 'if (false)')],
      ['ohne Bodenparallaxe', ersetze('if (pomGewicht > 0.01', 'if (false && pomGewicht > 0.01')],
      ['ohne beide Parallaxen', f => f.replace('if (pomGewicht > 0.01', 'if (false && pomGewicht > 0.01').replace('if (fpGewicht > 0.01)', 'if (false)')],
      ['Lagenwechsel schmal', ersetze('smoothstep(.38, .62,', 'smoothstep(.47, .53,')],
      ['Normalen erst ab 6 % Gewicht', ersetze('if (gewicht == 0.0 || nah == 0.0)', 'if (gewicht < 0.06 || nah == 0.0)')],
      ['schmal und ab 6 %', f => f.replace('smoothstep(.38, .62,', 'smoothstep(.47, .53,').replace('if (gewicht == 0.0 || nah == 0.0)', 'if (gewicht < 0.06 || nah == 0.0)')],
      ['nur Standardmaterial', null]];
    for (const [name, bearbeite, schatten] of faelle) await tausche(name, bearbeite, schatten); zeilen.splice(1); // Aufwärmen, zählt nicht
    for (const runde of [faelle, [...faelle].reverse()]) for (const [name, bearbeite, schatten] of runde) await tausche(name, bearbeite, schatten);
    const masken = netze.map(o => o.layers.mask); for (const o of netze) o.layers.mask = 0;
    zeile('ohne Boden', await messe(16)); netze.forEach((o, i) => { o.layers.mask = masken[i]; });
    zeile('Boden, zweite Ablesung', await messe(16));
  } catch (f) { abbruch = `nach „${zeilen.at(-1)?.[0]}“: ${f.message}`; }
  else if (gruppen) try {
    const mengen = new Map(), nenneNetz = o => { const m = [].concat(o.material)[0]; let e = o; while (e && !e.name) e = e.parent; const n = (e?.name || '').replace(/[\d_.:-]+.*$/, '');
      // Namenlose Netze (Boden, Teppich, Bänder) unterscheidet nur der Programmschlüssel des Materials.
      return n ? `${m.name || m.type}/${n}` : `${m.name || m.type}/?${m.customProgramCacheKey().replace(/\s+/g, ' ').slice(0, 60)}${m.map ? '+Karte' : ''}${o.isInstancedMesh ? '+Instanzen' : ''}`; };
    window.__szene.traverseVisible(o => { if (!o.isMesh || !o.layers.mask) return; const g = o.geometry, n = (g.index?.count ?? g.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1);
      const k = nenneNetz(o), e = mengen.get(k) ?? { netze: [], n: 0 }; e.netze.push(o); e.n += n; mengen.set(k, e); });
    const zeile = (name, netze, e) => zeilen.push([name, netze, ...['Hauptbild', 'Schatten'].flatMap(k => { const z = e.zeiten[k] ?? { cpu: 0, gpu: 0, aufrufe: 0, dreiecke: 0 }; return [z.cpu + z.gpu, z.aufrufe, z.dreiecke / 1e3]; }), e.zeiten.Hauptbild?.cpu ?? 0]);
    zeile('alles', 0, gesamt);
    ohnePixel = true; zeile('nur Geometrie (Schere 1 Pixel)', 0, await messe(16)); ohnePixel = !!geometrie;
    const spaet = []; window.__szene.traverse(o => { if (o.isMesh && o.renderOrder <= -400) spaet.push([o, o.renderOrder]); });
    for (const [o, n] of spaet) o.renderOrder = 2000 + n; zeile('Himmel und Fernland zuletzt', spaet.length, await messe(16)); for (const [o, n] of spaet) o.renderOrder = n;
    const liste = [...mengen].sort((a, b) => !geometrie && b[0].includes('/?') - a[0].includes('/?') || b[1].n - a[1].n);
    for (const [k, e] of liste.slice(0, gruppen)) {
      const masken = e.netze.map(o => o.layers.mask); for (const o of e.netze) o.layers.mask = 0;
      zeile('ohne ' + k, e.netze.length, await messe(16)); e.netze.forEach((o, i) => { o.layers.mask = masken[i]; });
    }
    if (geometrie) {
      const schattenAn = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; zeile('ohne Schattenpass', 0, await messe(16)); r.shadowMap.autoUpdate = schattenAn;
      const alle = [...mengen.values()].flatMap(e => e.netze).map(o => [o, o.layers.mask]);
      // Hängt die Zeit an Aufrufen oder an Dreiecken? Erst jedes zweite Netz weg, dann nur die kleinen, dann alle Netze mit einem einzigen einfachen Programm.
      const groesse = o => (o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1);
      const ohneNetze = async (titel, weg) => { for (const [o] of weg) o.layers.mask = 0; zeile(titel, weg.length, await messe(16)); for (const [o, m] of weg) o.layers.mask = m; };
      await ohneNetze('ohne jedes zweite Netz', alle.filter((_, i) => i % 2)); await ohneNetze('ohne Netze unter 2000 Dreiecken', alle.filter(([o]) => groesse(o) < 2000));
      await ohneNetze('ohne Netze ab 2000 Dreiecken', alle.filter(([o]) => groesse(o) >= 2000));
      const einfach = alle.map(([o]) => [].concat(o.material)[0]).find(m => m.type === 'MeshBasicMaterial')?.clone();
      if (einfach) { einfach.map = null; einfach.transparent = false; window.__szene.overrideMaterial = einfach; zeile('alle Netze, ein einfaches Programm', alle.length, await messe(16)); window.__szene.overrideMaterial = null; einfach.dispose(); }
      // Das einfache Programm je Gruppe: Wessen Shader ist teuer? Eigene ShaderMaterial-Netze setzen je Bild ihre Uniforms und bleiben, wie sie sind.
      const schlicht = alle.map(([o]) => [].concat(o.material)[0]).find(m => m.type === 'MeshBasicMaterial')?.clone();
      if (schlicht) {
        schlicht.map = null; schlicht.transparent = false; schlicht.onBeforeCompile = () => {}; schlicht.customProgramCacheKey = () => 'messung-schlicht';
        const einfachFuer = async (titel, netze) => { const alt = netze.map(o => o.material); for (const o of netze) o.material = Array.isArray(o.material) ? o.material.map(() => schlicht) : schlicht;
          zeile(titel, netze.length, await messe(16)); netze.forEach((o, i) => { o.material = alt[i]; }); };
        await einfachFuer('einfach: Netze ab 2000 Dreiecken', alle.map(([o]) => o).filter(o => groesse(o) >= 2000));
        for (const [k, e] of liste.filter(([k]) => !k.startsWith("ShaderMaterial")).slice(0, 40)) await einfachFuer('einfach: ' + k, e.netze);
        const boden = liste.find(([k]) => k.includes('brachland-boden')); if (boden) await einfachFuer('einfach: Boden', boden[1].netze);
        schlicht.dispose();
      }
      for (const [o] of alle) o.layers.mask = 0;
      zeile('ohne alle Netze', alle.length, await messe(16)); for (const [o, m] of alle) o.layers.mask = m;
    }
    zeile('alles, zweite Ablesung', 0, await messe(16)); ohnePixel = false;
  } catch (f) { abbruch = `nach „${zeilen.at(-1)?.[0]}“: ${f.message}`; }
  ab1(); ab2(); r.render = zeichne; r.shadowMap.render = schatten;
  return { ...gesamt, zeilen, abbruch, familien, nachladen: familien.nachladen };
}

async function profil(seite, name, punkte, blick, fehler) {
  const d = await seite.evaluate(durchgaenge, [Number(w.gruppen), w.geometrie, w.boden, w.rang || w.fest || w.zerlege, w.zerlege ? w.probe ? 'zerlege-probe' : w.kurz ? 'zerlege-kurz' : 'zerlege' : w.sonde || w.fest, w.fest, w.ersatz ? JSON.parse(readFileSync(w.ersatz, 'utf8')) : null, !!w.spieler]);
  console.log(`${name}: Bildschleife im Stand mit Warten ${d.bildMs.toFixed(1)} ms\nDurchgang | CPU ms | GPU-Rest ms | Aufrufe | Tsd. Dreiecke`);
  for (const [n, z] of Object.entries(d.zeiten)) console.log([n, z.cpu.toFixed(2), z.gpu.toFixed(2), z.aufrufe.toFixed(0), (z.dreiecke / 1e3).toFixed(0)].join(' | '));
  if (w.stand) return;
  if (w.zerlege) {
    if (d.paar && w.bilder) for (const [n, url] of Object.entries(d.paar)) writeFileSync(`${w.bilder}/${name}-${n}.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log('Familie | Netze im Blick | Tsd. Eckpunkte | Tsd. Dreiecke | Beispiele'); for (const f of d.familien.sort((a, b) => b.dreiecke - a.dreiecke)) console.log([f.name, f.gesehen, (f.ecken / 1e3).toFixed(0), (f.dreiecke / 1e3).toFixed(0), f.beispiele].join(' | '));
    console.log('Bildgröße | Fall | ms je Bild (zwei Ablesungen) | Aufrufe | Tsd. Dreiecke');
    for (const n of [...new Set(d.zeilen.map(z => z[0]))]) { const l = d.zeilen.filter(z => z[0] === n); console.log(`${n} | ${l.map(z => z[2].toFixed(1)).join(' / ')} | ${l[0][3]} | ${l[0][4].toFixed(0)}`); }
    if (w.json) writeFileSync(w.json, JSON.stringify({ zeiten: d.zeiten, familien: d.familien, zeilen: d.zeilen }, null, 1));
    if (fehler.length) console.log(`UNGÜLTIG, Fehler auf der Seite: ${[...new Set(fehler)].slice(0, 3).map(t => t.slice(0, 500)).join('\n')}`);
    if (d.abbruch) { process.exitCode = 1; console.log(`ABGEBROCHEN ${d.abbruch}`); }
    return;
  }
  if (w.rang || w.fest) {
    const wert = n => { const t = d.zeilen.filter(z => z[0] === n).map(z => z[2]); return t.length ? t.map(x => x.toFixed(1)).join(' / ') : '–'; }, zahl = n => (n / 1e3).toFixed(0);
    console.log(`Ein Pixel, ms Hauptbild (zwei Ablesungen): alles ${wert('alles')}; alle Netze einfach ${wert('alle einfach')}; keine Netze ${wert('keine Netze')}`);
    console.log('Familie | Netze | im Blick | Tsd. Eckpunkte | Tsd. Dreiecke | MB Eckdaten | Varyings (Skalare, nach Eckpunkten gewichtet) | allein | ohne sie | übrige einfach | nur sie einfach | Beispiele');
    for (const f of d.familien.sort((a, b) => b.ecken - a.ecken)) { const v = Object.entries(f.varyings), n = v.reduce((q, [, x]) => q + x.ecken, 0) || 1;
      console.log([f.name, f.netze, f.gesehen, zahl(f.ecken), zahl(f.dreiecke), (f.attribute / 1048576).toFixed(0), v.reduce((q, [k, x]) => q + k * x.ecken, 0) / n | 0, wert('nur ' + f.name), wert('ohne ' + f.name), wert('übrige einfach, echt: ' + f.name), wert('einfach: ' + f.name), f.beispiele].join(' | ')); }
    for (const n of [...new Set(d.zeilen.map(z => z[0]))].filter(n => n.startsWith('nur '))) console.log(`${n}: ${wert(n)} ms, davon CPU ${d.zeilen.filter(z => z[0] === n).map(z => z[5].toFixed(1)).join(' / ')}, Aufrufe ${d.zeilen.find(z => z[0] === n)[3].toFixed(0)}, Tsd. Dreiecke ${d.zeilen.find(z => z[0] === n)[4].toFixed(0)}`);
    for (const n of [...new Set(d.zeilen.map(z => z[0]))].filter(n => n.startsWith('Bildzeit'))) console.log(`${n} | ${wert(n)} ms`);
    if (d.paare?.length) { const mitte = l => { const s = [...l].sort((a, b) => a - b); return (s[s.length - 1 >> 1] + s[s.length >> 1]) / 2; };
      console.log('Paarvergleich am Boden | Kopie ms | Fall ms | Gewinn ms (Median der 8 Paare) | mittlere sechs Paare von … bis');
      for (const [n, l] of d.paare) { const g = l.map(z => z.alt - z.neu).sort((a, b) => a - b); console.log([n, mitte(l.map(z => z.alt)).toFixed(1), mitte(l.map(z => z.neu)).toFixed(1), mitte(g).toFixed(1), `${g[1].toFixed(1)} … ${g[6].toFixed(1)}`].join(' | ')); } }
    if (d.tafel) { const gaenge = [...new Set(d.tafel.flatMap(z => Object.keys(z.gpu)))], paar = (n, f) => d.tafel.filter(z => z.name === n).map(z => (f(z) ?? 0).toFixed(1)).join(' / ');
      console.log(`GPU-Laufzeit ms (überlappt, nicht addieren) | ${gaenge.join(' | ')} | Skript | Bildzeit`);
      for (const n of new Set(d.tafel.map(z => z.name))) console.log([n, ...gaenge.map(g => paar(n, z => z.gpu[g])), paar(n, z => z.skript), paar(n, z => z.wand)].join(' | '));
      if (d.tafel.some(z => z.gestoert)) console.log('Warnung: Der Zeitmesser meldet eine Störung.'); }
    for (const [n, t] of Object.entries(d.nachladen ?? {})) console.log(`je Bild, ${n}: ${t}`);
    if (w.json) writeFileSync(w.json.replace(/\.json$/, '-rang.json'), JSON.stringify(d, null, 1));
    if (fehler.length) console.log(`UNGÜLTIG, Fehler auf der Seite: ${[...new Set(fehler)].slice(0, 3).map(t => t.slice(0, 500)).join('\n')}`);
    if (d.abbruch) { process.exitCode = 1; console.log(`ABGEBROCHEN ${d.abbruch}`); }
    return;
  }
  if (d.zeilen.length) {
    console.log('Gruppe | Netze | Hauptbild ms | Aufrufe | Tsd. Dreiecke | Schatten ms | Aufrufe | Tsd. Dreiecke | Hauptbild davon CPU ms');
    for (const [n, k, ...z] of d.zeilen) console.log([n, k, ...z.map((x, i) => (x ?? 0).toFixed(i % 3 ? 0 : 1))].join(' | '));
    if (fehler.length) console.log(`UNGÜLTIG, Fehler auf der Seite: ${[...new Set(fehler)].slice(0, 3).map(t => t.slice(0, 500)).join('\n')}`);
    if (d.abbruch) { process.exitCode = 1; console.log(`ABGEBROCHEN ${d.abbruch}`); }
    return;
  }
  const cdp = await seite.context().newCDPSession(seite);
  await bereiteSpielweg(seite, { punkte, blick, fahrbahnAb: 1 }, Number(w.dauer) * 1000);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  const route = await laufeSpielweg(seite, 65000), { profile } = await cdp.send('Profiler.stop');
  const { TraceMap, originalPositionFor } = await import('@jridgewell/trace-mapping');
  const karten = new Map(), quelle = f => {
    const datei = f.url.split('/').pop()?.split('?')[0];
    if (!datei?.endsWith('.js')) return f.functionName || '(anonym)';
    if (!karten.has(datei)) { try { karten.set(datei, new TraceMap(readFileSync(`${w.bau}/assets/${datei}.map`, 'utf8'))); } catch { karten.set(datei, null); } }
    const o = karten.get(datei) && originalPositionFor(karten.get(datei), { line: f.lineNumber + 1, column: f.columnNumber });
    return o?.source ? `${o.name ?? f.functionName} ${o.source.replace(/^.*\/(node_modules|src)\//, '')}:${o.line}` : `${f.functionName} ${datei}:${f.columnNumber}`;
  };
  const eigen = new Map(), gesamt = new Map(), knoten = new Map(profile.nodes.map(n => [n.id, n])), eltern = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) eltern.set(c, n.id);
  const namen = new Map(profile.nodes.map(n => [n.id, quelle(n.callFrame)]));
  profile.samples.forEach((id, i) => {
    const ms = profile.timeDeltas[i] / 1000, gesehen = new Set(); eigen.set(namen.get(id), (eigen.get(namen.get(id)) ?? 0) + ms);
    for (let k = id; knoten.has(k); k = eltern.get(k)) { const n = namen.get(k); if (!gesehen.has(n)) { gesehen.add(n); gesamt.set(n, (gesamt.get(n) ?? 0) + ms); } }
  });
  teileAuf(profile, namen, eltern, route.bilder.length);
  const bilder = route.bilder.length, zeige = (titel, m, n) => { console.log(titel); for (const [k, ms] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`  ${(ms / bilder).toFixed(2)}  ${k}`); };
  // Lange Bilder einzeln: Ein Bild reicht von einem Aufruf der Spielschleife bis zum nächsten, samt allem dazwischen.
  const inSchleife = new Map(), schleife = id => { if (!inSchleife.has(id)) { const n = namen.get(id) ?? '', e = eltern.get(id); inSchleife.set(id, /^loop @react-three/.test(n) || (e !== undefined && schleife(e))); } return inSchleife.get(id); };
  const stuecke = [[]]; let innen = false; profile.samples.forEach((id, i) => { const jetzt = schleife(id); if (jetzt && !innen) stuecke.push([]); innen = jetzt; stuecke.at(-1).push([id, profile.timeDeltas[i] / 1000]); });
  for (const [n, t] of stuecke.entries()) { const ms = t.reduce((a, [, d]) => a + d, 0); if (n < 2 || ms < 85) continue;
    const e = new Map(), g = new Map(); for (const [id, d] of t) { e.set(namen.get(id), (e.get(namen.get(id)) ?? 0) + d); const da = new Set(); for (let k = id; knoten.has(k); k = eltern.get(k)) { const f = namen.get(k); if (!da.has(f)) { da.add(f); g.set(f, (g.get(f) ?? 0) + d); } } }
    const top = (m, z) => [...m].sort((a, b) => b[1] - a[1]).filter(([k]) => !/^\(root|^loop |^update @react-three/.test(k)).slice(0, z).map(([k, d]) => `${d.toFixed(0)} ${k}`).join(' · ');
    console.log(`Bild ${n}: ${ms.toFixed(0)} ms\n  selbst: ${top(e, 6)}\n  gesamt: ${top(g, 16)}`); }
  zeige(`Eigenzeit je Bild (ms), ${bilder} Bilder`, eigen, 28); zeige('Gesamtzeit je Bild (ms)', gesamt, 45);
}

/** D734. Teilt die Skriptzeit im Gang auf. Ein einfacher WebGL-Aufruf, der länger als 1,5 ms am Stück steht, rechnet nicht, sondern wartet auf die Grafikkarte. */
function teileAuf(profile, namen, eltern, bilder) {
  const NATIV = /^(uniform|bind|active|draw|tex|buffer|enable|disable|clear|blit|vertexAttrib|useProgram|viewport|scissor|depth|blend|color|cull|frontFace|framebuffer|invalidate|generateMipmap|copy|stencil|polygonOffset|pixelStorei|delete|create)\w*$/;
  const UEBERSETZEN = /^(getProgram|getShader|linkProgram|compileShader|getUniform|getActive|getAttrib)\w*$/, art = new Map(), summe = new Map();
  const bereich = id => { if (art.has(id)) return art.get(id);
    const kette = []; for (let k = id; k !== undefined; k = eltern.get(k)) kette.push(namen.get(k) ?? '');
    const hat = r => kette.some(n => r.test(n)), schleife = kette.findIndex(n => /^update @react-three/.test(n)), abnehmer = schleife > 0 ? kette[schleife - 1] : '';
    const selbst = kette[0];
    const a = selbst === '(idle)' ? 'Leerlauf' : /^\((program|garbage)/.test(selbst) ? 'Browser und Speicher' : UEBERSETZEN.test(selbst) ? 'Programme übersetzen'
      : hat(/^render three\/build\/three\.module\.js:8937$/) ? 'Schatten' : hat(/world\/felsmuldenbecken/) ? 'Beckenspiegel'
      : hat(/^projectObject /) ? 'Szene durchsehen' : hat(/^updateMatrixWorld /) ? 'Lagen rechnen' : hat(/^renderObjects? /) ? 'Zeichenaufrufe absetzen' : hat(/scenes\/Kontur/) ? 'Übriges Hauptbild und Nachbearbeitung'
      : hat(/react-dom|scheduler|react-reconciler/) ? 'React' : abnehmer ? 'Spiel: ' + abnehmer.replace(/^.*?((?:scenes|world|spieler|spiel|kampf|bewohner|tiere|ui)\/[\w.-]+).*$/, '$1') : 'Sonstiges';
    art.set(id, a); return a; };
  const dazu = (a, ms) => summe.set(a, (summe.get(a) ?? 0) + ms), lauf = profile.samples;
  for (let i = 0; i < lauf.length;) { let j = i, ms = 0; while (j < lauf.length && lauf[j] === lauf[i]) ms += profile.timeDeltas[j++] / 1000;
    dazu(NATIV.test(namen.get(lauf[i]) ?? '') && ms > 1.5 ? 'Warten auf die Grafikkarte' : bereich(lauf[i]), ms); i = j; }
  console.log(`Aufteilung im Gang je Bild (ms), ${bilder} Bilder`);
  for (const [a, ms] of [...summe].sort((x, y) => y[1] - x[1])) if (ms / bilder >= .02) console.log(`  ${(ms / bilder).toFixed(2)}  ${a}`);
}

/** Im Browser: gleichmäßiger Schwenk ohne Ortswechsel. Reine Drehung lässt sich ohne Tiefe exakt zurückrechnen. */
async function flimmern([grad, wahrheit]) {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), gl = s.gl.getContext(), pass = s.internal.subscribers.find(e => e.priority === 1), k = s.camera;
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, B = 1280, T = 800, x0 = (W - B) >> 1, y0 = (H - T) >> 1, ANZAHL = 40, AB = 16;
  const ort = k.position.clone(), basis = k.quaternion.clone(), achse = k.position.clone().set(0, 1, 0), bilder = [], lagen = [];
  const probe = new Uint8Array(B * T * 4), licht = new Float32Array(wahrheit ? B * T * 4 : 0), LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
  let nr = 0, fertig; const ende = new Promise(f => { fertig = f; });
  const ab1 = s.internal.subscribe({ current: () => { k.position.copy(ort); k.quaternion.copy(basis).premultiply(basis.clone().setFromAxisAngle(achse, Math.min(nr, ANZAHL - 1) * grad * Math.PI / 180)); k.updateMatrixWorld(true); if (nr >= ANZAHL) { const i = nr - ANZAHL; k.setViewOffset(W, H, (i % 8 + .5) / 8 - .5, ((i >> 3) + .5) / 8 - .5, W, H); } } }, .95, pass.store);
  const ab2 = s.internal.subscribe({ current: () => {
    if (nr >= AB && nr < ANZAHL) { const d = new Uint8Array(B * T * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); s.gl.state.reset(); gl.readPixels(x0, y0, B, T, gl.RGBA, gl.UNSIGNED_BYTE, d); bilder.push(d); lagen.push(k.quaternion.clone()); }
    // Wahrheit: 8 × 8 Teilbildstellungen der letzten Lage in voller Auflösung, im Licht gemittelt. Nur mit angehaltener Uhr sinnvoll.
    if (nr >= ANZAHL) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); s.gl.state.reset(); gl.readPixels(x0, y0, B, T, gl.RGBA, gl.UNSIGNED_BYTE, probe); for (let i = 0; i < licht.length; i++) licht[i] += LINEAR[probe[i]]; }
    if (++nr === ANZAHL + (wahrheit ? 64 : 0)) fertig();
  } }, 5000, pass.store);
  await ende; ab1(); ab2(); if (wahrheit) k.clearViewOffset();
  const th = Math.tan(k.fov * Math.PI / 360), tw = th * k.aspect, hell = bilder.map(d => { const l = new Float32Array(B * T); for (let i = 0; i < l.length; i++) l[i] = .2126 * d[i * 4] + .7152 * d[i * 4 + 1] + .0722 * d[i * 4 + 2]; return l; });
  let summe = 0, zahl = 0, stark = 0; const v = ort.clone();
  for (let n = 1; n < hell.length; n++) { const zurueck = lagen[n - 1].clone().invert().multiply(lagen[n]);
    for (let y = 2; y < T - 2; y += 2) for (let x = 2; x < B - 2; x += 2) {
      v.set(((x0 + x + .5) / W * 2 - 1) * tw, ((y0 + y + .5) / H * 2 - 1) * th, -1).applyQuaternion(zurueck);
      const u = (v.x / -v.z / tw + 1) / 2 * W - x0 - .5, w = (v.y / -v.z / th + 1) / 2 * H - y0 - .5, i = Math.floor(u), j = Math.floor(w);
      if (i < 0 || j < 0 || i >= B - 1 || j >= T - 1) continue;
      const a = u - i, b = w - j, l = hell[n - 1], q = j * B + i, alt = (l[q] * (1 - a) + l[q + 1] * a) * (1 - b) + (l[q + B] * (1 - a) + l[q + B + 1] * a) * b;
      const d = Math.abs(hell[n][y * B + x] - alt); summe += d; zahl++; if (d > 24) stark++;
    } }
  const c = document.createElement('canvas'); c.width = B; c.height = T; const x = c.getContext('2d'), bild = x.createImageData(B, T), d = bilder.at(-1);
  for (let y = 0; y < T; y++) bild.data.set(d.subarray((T - 1 - y) * B * 4, (T - y) * B * 4), y * B * 4);
  for (let i = 3; i < bild.data.length; i += 4) bild.data[i] = 255;
  x.putImageData(bild, 0, 0); const url = c.toDataURL(); let wahr = null;
  if (wahrheit) { for (let y = 0; y < T; y++) for (let i = 0; i < B * 4; i++) bild.data[y * B * 4 + i] = i % 4 === 3 ? 255 : Math.round((licht[(T - 1 - y) * B * 4 + i] / 64) ** (1 / 2.2) * 255); x.putImageData(bild, 0, 0); wahr = c.toDataURL(); }
  return { mittel: summe / zahl, stark: stark / zahl, url, wahr };
}

/** Im Browser: hängt die Lochsuche ans Ende der Bildschleife. */
function lochsuche() {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), r = s.gl, szene = window.__szene, pass = s.internal.subscribers.find(e => e.priority === 1);
  const B = 720, H = 450, daten = new Uint8Array(B * H * 4), seiten = new Map();
  const quelle = (() => { let m; szene.traverse(o => { if (!m && o.isMesh && [].concat(o.material)[0].isMeshStandardMaterial) m = o; }); return m; })();
  const Basis = quelle.material.constructor;
  const schlicht = seite => { if (!seiten.has(seite)) { const m = new Basis({ side: seite, fog: false }); seiten.set(seite, m);
    // Rot und Grün tragen die Weltlage innerhalb einer 64-m-Kachel, Blau die Entfernung bis 2,5 km. So zeigt der Nachbar eines Lochs, wo es liegt.
    m.onBeforeCompile = q => { q.vertexShader = 'varying vec3 vOrt;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvOrt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      q.fragmentShader = 'varying vec3 vOrt;\n' + q.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor = vec4(fract(vOrt.xz / 64.), clamp(length(vViewPosition) / 2550., 0., 1.), 1.);'); };
    m.customProgramCacheKey = () => 'lochsuche'; } return seiten.get(seite); };
  // Die Zielklasse steckt in der Schattenkarte der Sonne; three liegt nicht als globales Modul vor.
  let Ziel, ziel; szene.traverse(o => { Ziel ??= o.isLight && o.shadow?.map?.constructor; });
  const m = window.__loch = { geprueft: 0, faelle: [], bild: null };
  let nr = 0;
  s.internal.subscribe({ current: () => {
    if (nr++ % 5) return;
    const netze = [], versteckt = [], gelaende = o => o.isMesh && ((o.renderOrder <= -400 && o.renderOrder > -1000) || /brachland-boden-v/.test([].concat(o.material)[0].customProgramCacheKey()));
    szene.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; if (gelaende(o)) { netze.push([o, o.material]); o.material = schlicht([].concat(o.material)[0].side); } else { versteckt.push([o, o.layers.mask]); o.layers.mask = 0; } });
    const altZiel = r.getRenderTarget(), farbe = r.getClearColor(quelle.material.color.clone()), alpha = r.getClearAlpha(), grund = szene.background, nebel = szene.fog, auto = r.shadowMap.autoUpdate;
    ziel ??= new Ziel(B, H);
    szene.background = null; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0);
    const k = s.camera.clone(); k.clearViewOffset(); k.aspect = B / H; k.updateProjectionMatrix();
    const p = s.camera.getWorldPosition(k.position.clone()), v = s.camera.getWorldDirection(k.position.clone()), gier = Math.atan2(v.x, v.z), nick = Math.max(-.35, Math.min(.35, Math.asin(v.y)));
    k.parent = null; k.up.set(0, 1, 0);
    for (let i = 0; i < 4; i++) {
      const g = gier + i * Math.PI / 2; k.position.copy(p); k.lookAt(p.x + Math.sin(g) * Math.cos(nick), p.y + Math.sin(nick), p.z + Math.cos(g) * Math.cos(nick)); k.updateMatrixWorld(true);
      r.setRenderTarget(ziel); r.clear(); r.render(szene, k); r.readRenderTargetPixels(ziel, 0, 0, B, H, daten);
      let pixel = 0, tiefste = H, spalte = -1;
      for (let x = 0; x < B; x++) { let land = false; for (let y = H - 1; y >= 0; y--) { if (daten[(y * B + x) * 4 + 3] > 127) land = true; else if (land) { pixel++; if (y < tiefste) { tiefste = y; spalte = x; } } } }
      m.geprueft++;
      if (pixel) { m.faelle.push([+p.x.toFixed(1), +p.z.toFixed(1), +(g * 180 / Math.PI % 360).toFixed(0), pixel, spalte, H - tiefste, [-1, 1].map(d => { const a = ((tiefste + d) * B + spalte) * 4; return [daten[a] / 4, daten[a + 1] / 4, daten[a + 2] * 10].map(q => q.toFixed(0)).join('/'); }).join(' und ')]);
        if (!m.bild || pixel > m.bild.pixel) { const c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d'), b = x.createImageData(B, H);
          for (let y = 0; y < H; y++) for (let q = 0; q < B; q++) { const a = (y * B + q) * 4, z = ((H - 1 - y) * B + q) * 4, da = daten[a + 3] > 127; b.data.set(da ? [40, 60, 40, 255] : [255, 0, 255, 255], z); }
          x.putImageData(b, 0, 0); m.bild = { pixel, url: c.toDataURL() }; } }
    }
    r.setRenderTarget(altZiel); r.setClearColor(farbe, alpha); szene.background = grund; szene.fog = nebel; r.shadowMap.autoUpdate = auto;
    for (const [o, q] of netze) o.material = q; for (const [o, q] of versteckt) o.layers.mask = q;
  } }, 5000, pass.store);
}

/** Im Browser, vor allem anderen: Ab `window.__film = { t, dt }` geht die Uhr je gezeichnetem Bild um `dt` weiter statt mit der Wirklichkeit. */
function kaltstart(marke) {
  // macOS merkt sich übersetzte Grafikprogramme über Läufe hinweg. Ein neuer Name je Lauf erzwingt den Bau wie beim ersten Start eines Spielers.
  const alt = WebGL2RenderingContext.prototype.shaderSource;
  WebGL2RenderingContext.prototype.shaderSource = function (s, q) { return alt.call(this, s, q.replace(/\b(pc_fragColor|vViewPosition|vUv|transformed)\b/g, '$1_' + marke)); };
}
function filmuhr() {
  const echt = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); let bild = 0;
  performance.now = () => window.__film?.t ?? echt();
  window.requestAnimationFrame = f => raf(z => { const q = window.__film; if (q && z !== bild) { bild = z; q.t += q.dt; } f(q?.t ?? z); });
}
/** Im Browser: hält alle Zeitwerte der Shader auf 100 s. Eine stehende Uhr genügt nicht: Wind und Wasser zählen seit dem Laden, Gras und Schatten stünden sonst in jedem Lauf anders. */
function haltWind() {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), pass = s.internal.subscribers.find(e => e.priority === 1), werte = new Set(); let nr = 0;
  const sammle = m => { if (!m) return; for (const quelle of [s.gl.properties.get(m).uniforms, m.uniforms, m.userData]) for (const [k, u] of Object.entries(quelle ?? {})) if (/zeit$/i.test(k) && typeof u?.value === 'number') werte.add(u); };
  s.internal.subscribe({ current: () => {
    if (nr++ % 10 === 0) window.__szene.traverse(o => { for (const m of [].concat(o.material ?? [], o.customDepthMaterial ?? [])) sammle(m); });
    for (const u of werte) u.value = 100;
  } }, .94, pass.store);
  return new Promise(f => setTimeout(() => f(werte.size), 2500));
}
/** Im Browser: schickt je Bild den mittleren Ausschnitt als JPEG. */
function filme(rate) {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), gl = s.gl.getContext(), pass = s.internal.subscribers.find(e => e.priority === 1), B = 1280, T = 800;
  const x0 = (gl.drawingBufferWidth - B) >> 1, y0 = (gl.drawingBufferHeight - T) >> 1; let nr = 0; window.__filmpost = [];
  window.__film = { t: performance.now(), dt: 1000 / rate };
  s.internal.subscribe({ current: () => {
    if (!window.__hofwestroute?.startMs || window.__hofwestroute.fertig) return;
    const d = new Uint8Array(B * T * 4), n = nr++; gl.bindFramebuffer(gl.FRAMEBUFFER, null); s.gl.state.reset(); gl.readPixels(x0, y0, B, T, gl.RGBA, gl.UNSIGNED_BYTE, d);
    const c = new OffscreenCanvas(B, T), x = c.getContext('2d'), b = x.createImageData(B, T);
    for (let y = 0; y < T; y++) b.data.set(d.subarray((T - 1 - y) * B * 4, (T - y) * B * 4), y * B * 4);
    for (let i = 3; i < b.data.length; i += 4) b.data[i] = 255;
    x.putImageData(b, 0, 0);
    window.__filmpost.push(c.convertToBlob({ type: 'image/jpeg', quality: .95 }).then(q => new Promise(f => { const l = new FileReader(); l.onload = () => f(l.result); l.readAsDataURL(q); })).then(u => window.__filmbild(n, u)));
  } }, 5000, pass.store);
}

async function lauf(name, zusatz, bild, variante = '') {
  const { region } = STRECKEN[name], punkte = STRECKEN[name].punkte.slice(Number(w.ab));
  const [a, b] = punkte, blick = Math.atan2(a[0] - b[0], a[1] - b[1]);
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dichte,
    serviceWorkers: 'block', storageState: await messSpeicher(w.port, gelesen) });
  try {
    const seite = await kontext.newPage(), fehler = [];
  if (w.film || w.windstill) await seite.addInitScript(filmuhr);
  if (w.kalt) await seite.addInitScript(kaltstart, `k${Date.now().toString(36)}`);
  if (w.rang || w.zerlege) await seite.addInitScript(() => { const q = WebGL2RenderingContext.prototype.shaderSource, merk = window.__shadertext = new WeakMap(); WebGL2RenderingContext.prototype.shaderSource = function (h, t) { merk.set(h, t); return q.call(this, h, t); }; });
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type() === 'error' && !/favicon\.ico$/.test(m.location().url)) fehler.push(m.text()); });
    if (w.zerlege) seite.on('console', m => { if (m.text().startsWith('§')) appendFileSync((w.json ?? '.cache/zerlege.json').replace(/\.json$/, '.roh.txt'), m.text() + '\n'); });
    const adresse = `http://127.0.0.1:${w.port}/?region=${region}&absetzen=${a.join(',')},${blick * 180 / Math.PI}&zeit=.26${zusatz}`;
    const halt = w.speicher ? speicherwacht() : null;
    await seite.goto(adresse, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
    const ladezeit = Number((await seite.evaluate(() => /Ladezeit ([\d.]+) s/.exec(document.body.textContent)?.[1])) ?? NaN);
    await seite.evaluate(ruhig, vorlauf);
    const spitze = halt ? await halt() : null, stand = halt ? await prozessspeicher() : null;
    const aniso = /[&?]messaniso=(\d+)/.exec(zusatz)?.[1];
    if (aniso) await seite.evaluate(n => { let wurzel; const karten = new Set(); window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
      const { gl } = wurzel.getState(); window.__szene.traverse(o => { for (const m of [].concat(o.material ?? [])) for (const [k, u] of Object.entries(gl.properties.get(m).uniforms ?? {}))
        if (/^u(Wiese|Waldboden|Schutt|Fels)(Farbe|Normal)$/.test(k) && u.value?.isTexture) karten.add(u.value); });
      for (const t of karten) { t.anisotropy = n; t.needsUpdate = true; } return new Promise(f => setTimeout(() => f(karten.size), 1500)); }, Number(aniso)).then(n => console.log(`  Filterung ${aniso} auf ${n} Karten`));
    if (bild) { await seite.screenshot({ path: bild }); return null; }
    if (w.flimmer) {
      if (w.windstill) await seite.evaluate(() => { window.__film = { t: performance.now(), dt: .001 }; }).then(() => seite.evaluate(haltWind)).then(n => console.log(`  ${n} Zeitwerte angehalten`));
      for (const grad of [0, .1, .4]) { const f = await seite.evaluate(flimmern, [grad, w.wahrheit && !/skala|kanten/.test(zusatz)]);
        console.log(`${name} | ${variante} | ${grad}° je Bild | Abweichung ${f.mittel.toFixed(2)} | über 24: ${(f.stark * 100).toFixed(2)} %`);
        if (w.bilder) writeFileSync(`${w.bilder}/${name}-schwenk${String(grad).replace('.', '')}-${variante}.png`, Buffer.from(f.url.split(',')[1], 'base64'));
        if (f.wahr) writeFileSync(`${w.bilder}/${name}-schwenk${String(grad).replace('.', '')}-wahr.png`, Buffer.from(f.wahr.split(',')[1], 'base64')); }
      if (fehler.length) throw Error([...new Set(fehler)].slice(0, 3).join('\n'));
      return null;
    }
    if (w.durchsicht) {
      await seite.evaluate(lochsuche); await bereiteSpielweg(seite, { punkte, blick, fahrbahnAb: 1 }, Number(w.dauer) * 1000); await laufeSpielweg(seite, 65000);
      const { geprueft, faelle, bild: b } = await seite.evaluate(() => window.__loch);
      if (fehler.length) throw Error([...new Set(fehler)].slice(0, 3).join('\n'));
      console.log(`${name}${zusatz}: ${geprueft} Blicke, ${faelle.length} mit Durchsicht`);
      for (const f of faelle.sort((p, q) => q[3] - p[3]).slice(0, 12)) console.log(`  x ${f[0]} z ${f[1]} Blick ${f[2]}°: ${f[3]} Pixel, tiefste Stelle Spalte ${f[4]}/720, Zeile ${f[5]}/450, daneben Kachelmeter x/z/Abstand ${f[6]}`);
      if (b && w.bilder) writeFileSync(`${w.bilder}/${name}-durchsicht.png`, Buffer.from(b.url.split(',')[1], 'base64'));
      return null;
    }
    if (w.film) {
      const ordner = `${w.film}/${name}-${variante}`, rate = Number(/[&?]film=(\d+)/.exec(zusatz)?.[1] ?? 30); mkdirSync(ordner, { recursive: true });
      await seite.exposeFunction('__filmbild', (n, url) => writeFileSync(`${ordner}/${String(n).padStart(4, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64')));
      await bereiteSpielweg(seite, { punkte, blick, fahrbahnAb: 1 }, Number(w.dauer) * 1000); await seite.evaluate(filme, rate);
      const route = await laufeSpielweg(seite, 180000), bilder = await seite.evaluate(async () => (await Promise.all(window.__filmpost)).length);
      if (fehler.length || (route.fehler && !/unvollständig/.test(route.fehler))) throw Error([route.fehler, ...new Set(fehler)].slice(0, 3).join('\n'));
      console.log(`${name} | ${variante} | ${bilder} Bilder bei ${rate} B/s in ${ordner}`); return null;
    }
    if (w.skelette) { const k = await seite.evaluate(skelettzahl); console.log(`${name} | ${variante} | ${k.netze} Netze mit Haut, ${k.skelette} Skelette, je Bild ${k.jeBild.toFixed(1)} gerechnet in ${k.ms.toFixed(2)} ms | mehrfach an denselben Knochen: ${k.tote.join(' ; ') || 'keine'}`); return null; }
    if (w.profil) { await profil(seite, name + (zusatz && ' ' + zusatz), punkte, blick, fehler); return null; }
    await seite.evaluate(() => {
      let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
      const s = wurzel.getState(), pass = s.internal.subscribers.find(e => e.priority === 1), info = s.gl.info.render;
      const m = window.__strecke = { cpu: [], zahlen: [], programme: new Map(s.gl.info.programs.map(p => [p, 0])), neu: [], puffer: [s.gl.domElement.width, s.gl.domElement.height] };
      let t = 0;
      s.internal.subscribe({ current: () => { t = performance.now(); } }, -5000, pass.store);
      s.internal.subscribe({ current: () => { const ms = performance.now() - t; m.cpu.push(ms); m.zahlen.push([info.calls, info.triangles]);
        // Unterwegs übersetzte Programme halten das Bild an; der Schlüssel endet mit dem Namen aus customProgramCacheKey.
        for (const p of s.gl.info.programs) if (!m.programme.has(p)) {
          m.programme.set(p, 1); const wer = new Set();
          window.__szene.traverse(o => { for (const q of [].concat(o.material ?? [])) if (s.gl.properties.get(q).programs?.has(p.cacheKey)) {
            let e = o; while (e && !e.name) e = e.parent; wer.add(`${q.name || q.type}/${o.name || '-'}/${e?.name || '-'}${o.isInstancedMesh ? ' Instanzen' : ''}${o.castShadow ? ' wirft' : ''}`); } });
          m.neu.push([+ms.toFixed(0), p.name, p.cacheKey.slice(-90), [...wer].slice(0, 5)]);
        } } }, 5000, pass.store);
    });
    await bereiteSpielweg(seite, { punkte, blick, fahrbahnAb: 1 }, Number(w.dauer) * 1000);
    if (w.spieler) { await seite.bringToFront(); await seite.evaluate(() => { window.__verdeckt = document.hidden; document.addEventListener('visibilitychange', () => { window.__verdeckt = true; }); }); }
    if (w.ruckler) { mkdirSync(w.ruckler, { recursive: true }); await seite.evaluate(rucklerspur); await browser.startTracing(seite, { categories: SPURARTEN }); }
    const vorher = kerne(), lagerVorher = auslagerung(), losgelaufen = await seite.evaluate(() => performance.now());
    const route = await laufeSpielweg(seite, 65000);
    const last = belegt(vorher, kerne()), danach = halt ? await prozessspeicher() : null, lager = auslagerung().map((n, i) => Math.round(n - lagerVorher[i]));
    if (w.ruckler) { const datei = `${w.ruckler}/${name}-${variante}-spur.json`; writeFileSync(datei, await browser.stopTracing());
      const faelle = await seite.evaluate(() => window.__ruckler); writeFileSync(datei.replace('spur', 'seite'), JSON.stringify(faelle));
      console.log(berichteSeite(faelle).join('\n')); console.log(werteSpurAus(datei).join('\n')); }
    if (w.spieler && await seite.evaluate(() => window.__verdeckt)) throw Error(name + ': Fenster war verdeckt, Lauf ungültig');
    const m = await seite.evaluate(() => { const { cpu, zahlen, puffer, neu } = window.__strecke; return { cpu, zahlen, puffer, neu }; });
    if (route.fehler && !/unvollständig/.test(route.fehler)) { // Bild zum Abbruch: Wer oder was stand im Weg?
      const datei = `.cache/bilder/abbruch-${name}.png`; mkdirSync('.cache/bilder', { recursive: true }); await seite.screenshot({ path: datei });
      throw Error(`${name}: ${route.fehler} Bild: ${datei}`); }
    if (fehler.length) throw Error(name + ': ' + [...new Set(fehler)].slice(0, 5).join('\n'));
    const auftritte = await seite.evaluate(() => window.__programmwache?.auftritte ?? []);
    const dt = route.bilder.slice(1).map(([t], i) => t - route.bilder[i][0]).filter(x => x > 0);
    const z = bildzeiten(dt, 100), meter = route.bilder.slice(1).reduce((n, [, x, y], i) => n + Math.hypot(x - route.bilder[i][1], y - route.bilder[i][2]), 0);
    const mitte = l => [...l].sort((p, q) => p - q)[l.length >> 1];
    if (halt) { const z = p => `${p.renderer.toFixed(0)} + ${p.GPU.toFixed(0)}`; console.log(`  ${variante}: Speicher Seite + Grafik in MiB: beim Laden höchstens ${z(spitze)} (zusammen ${spitze.beide.toFixed(0)}), geladen ${z(stand)}, nach dem Lauf ${z(danach)}`); }
    return { strecke: name, ladezeit, losgelaufen, auftritte, dichte, last, lager, puffer: m.puffer, meter, medianFps: 1000 / z.medianMs, mittelFps: z.fps, p95Ms: z.p95Ms, p99Ms: z.p99Ms, maxMs: z.maxMs,
      ueber50: z.ueber50ms, bilder: z.bilder, cpuMs: mitte(m.cpu), aufrufe: mitte(m.zahlen.map(e => e[0])), dreiecke: mitte(m.zahlen.map(e => e[1])),
      programme: m.neu, haenger: dt.map((ms, i) => [i, ms]).filter(([, ms]) => ms > 25).map(([i, ms]) => ({ ms: +ms.toFixed(1), x: +route.bilder[i + 1][1].toFixed(1), z: +route.bilder[i + 1][2].toFixed(1) })) };
  } finally { await kontext.close(); }
}

/** Im Browser: Wie viele Skelette rechnet und lädt ein Bild wirklich hoch, und an welchen Figuren hängen sie? */
async function skelettzahl(bilder = 40) {
  let proto; const besitzer = new Map(); let netze = 0;
  window.__szene.traverse(o => { if (!o.isSkinnedMesh) return; netze++; proto ??= Object.getPrototypeOf(o.skeleton); let e = o; while (e.parent && e.parent !== window.__szene && !/^(Nahfigur|Spielfigur|Wolf|.*fuchs.*)$/i.test(e.name)) e = e.parent; const l = besitzer.get(o.skeleton) ?? besitzer.set(o.skeleton, []).get(o.skeleton); l.push(o.name || '-'); });
  if (!proto) return { netze: 0, skelette: 0, jeBild: 0, ms: 0, tote: [] };
  const alt = proto.update; let zahl = 0, zeit = 0; const benutzt = new Set();
  proto.update = function () { const t = performance.now(); alt.call(this); zeit += performance.now() - t; zahl++; benutzt.add(this); };
  for (let i = 0; i < bilder; i++) await new Promise(f => requestAnimationFrame(f)); proto.update = alt;
  // Gleiche Knochen, aber eigenes Skelett: Hier wäre noch etwas zusammenzulegen.
  const gruppen = new Map(); for (const s of benutzt) { const k = s.bones[0]; gruppen.set(k, [...gruppen.get(k) ?? [], s]); }
  return { netze, skelette: besitzer.size, jeBild: zahl / bilder, ms: zeit / bilder, tote: [...gruppen.values()].filter(l => l.length > 1).map(l => l.map(s => (besitzer.get(s) ?? ['?']).slice(0, 3).join('+')).join(' | ')) };
}
const ergebnis = [];
/** `&wachprotokoll=1`: Was erst nach dem Laden zum ersten Mal gezeichnet wurde, je Gruppe. Entscheidend ist, was dabei im Bild und nah war. */
function berichteAuftritte(alle, los) {
  const spaet = alle.filter(a => !a.ladend), gruppen = new Map();
  for (const a of spaet.filter(a => a.imBild)) { const k = a.name.replace(/[-_]?\d+(?=\/|$)/g, ''); gruppen.set(k, [...gruppen.get(k) ?? [], a]); }
  const zahl = n => n.toFixed(n < 10 ? 1 : 0);
  return [`  Auftritte: ${alle.length - spaet.length} beim Laden, ${spaet.length} danach, davon im Bild ${spaet.filter(a => a.imBild).length}, näher als 30 m ${spaet.filter(a => a.imBild && a.abstand < 30).length}`,
    ...[...gruppen].map(([k, l]) => [k, l, Math.min(...l.map(a => a.abstand))]).sort((p, q) => p[2] - q[2]).slice(0, 25).map(([k, l, nah]) => { const a = l.find(e => e.abstand === nah);
      return `    ${k} ×${l.length}: nächster ${zahl(nah)} m, gewartet ${zahl(a.wartezeit / 1000)} s (längste ${zahl(Math.max(...l.map(e => e.wartezeit)) / 1000)} s), ${zahl((a.zeit - los) / 1000)} s nach dem Loslaufen bei x ${a.kamera[0].toFixed(1)}`; })];
}
/** MB, die der ganze Rechner seit dem Start aus dem Auslagerungsspeicher geholt und dorthin geschrieben hat. Hohe Werte im Lauf machen lange Bilder, die nicht am Spiel liegen. */
function auslagerung() {
  try { const q = execFileSync('vm_stat', { encoding: 'utf8' }), seite = Number(/page size of (\d+)/.exec(q)[1]) / 1048576; return ['Swapins', 'Swapouts'].map(n => Number(new RegExp(n + ':\\s+(\\d+)').exec(q)[1]) * seite); } catch { return [0, 0]; }
}
// Die Sperre gehört allen: Ein Lauf, der länger als vier Minuten braucht, hängt. Dann alles beenden statt weiter zu warten.
const mitGrenze = arbeit => { let uhr; return Promise.race([arbeit, new Promise(() => { uhr = setTimeout(async () => {
  console.log('ABGEBROCHEN, zu lange ohne Ergebnis'); setTimeout(() => process.exit(1), 5000); await browser.close().catch(() => {}); process.exit(1); }, w.zerlege ? 285000 : 240000); })]).finally(() => clearTimeout(uhr)); };
try {
  if (w.bilder) mkdirSync(w.bilder, { recursive: true });
  console.log('Strecke | Variante | Lauf | Weg m | Median B/s | Mittel B/s | p95 ms | p99 ms | Spitze ms | > 50 ms | CPU ms | Aufrufe | Mio. Dreiecke | CPU belegt | Akku / Netzteil | MB ein- / ausgelagert');
  for (const name of namen) {
    for (let i = 0; i < Number(w.laeufe); i++) for (const [v, zusatz] of i % 2 ? [...varianten].reverse() : varianten) {
      try {
        const m = await mitGrenze(lauf(name, zusatz, undefined, v));
        if (!m) continue;
        const e = { variante: v, lauf: i + 1, ...m, strom: strom() };
        ergebnis.push(e);
        console.log([name, v, i + 1, e.meter.toFixed(0), e.medianFps.toFixed(1), e.mittelFps.toFixed(1), e.p95Ms.toFixed(1), e.p99Ms.toFixed(1), e.maxMs.toFixed(1),
          e.ueber50, e.cpuMs.toFixed(1), e.aufrufe, (e.dreiecke / 1e6).toFixed(2), Math.round(e.last * 100) + ' %', stromText(e.strom), e.lager.join(' / ')].join(' | '));
        console.log(`  Ladezeit ${e.ladezeit} s`); if (e.auftritte.length) console.log(berichteAuftritte(e.auftritte, e.losgelaufen).join('\n'));
        if (e.programme.length) console.log(`  unterwegs übersetzt: ${e.programme.length} Programme in Bildern von ${[...new Set(e.programme.map(q => q[0]))].join(', ')} ms CPU`);
      } catch (f) { process.exitCode = 1; console.log(`${name} | ${v} | ${i + 1} | FEHLER ${f.message.slice(0, 400)}`); }
    }
    if (w.bilder && !w.durchsicht && !w.flimmer) for (const [v, zusatz] of varianten) await mitGrenze(lauf(name, zusatz, `${w.bilder}/${name}-${v}.png`));
  }
} finally {
  await browser.close();
  if (w.json && ergebnis.length) writeFileSync(w.json, JSON.stringify(ergebnis, null, 1));
}
