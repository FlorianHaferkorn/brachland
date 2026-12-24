/**
 * D1202. Die Tagesabläufe mit `?bewohner=1` im gebauten Spiel.
 *
 *   m1-sperre.sh node --import tsx tools/mess/alltagsprobe.ts --fall wege --wer dorf-alte,hof-tremmel [--region oental]
 *
 * wege      geht jeden eingetragenen Weg einmal mit: Gleiten der Füße, Höhensprünge, was auf Knie- und Hüfthöhe im Weg
 *           gezeichnet ist (auch ohne Kollision), ein Bild je Weg.
 * bild      ein Bild je Person und Uhrzeit: --wer dorf-wirt --uhr .11,.12
 * gespraech ansprechen und Kameraabstand, Lage im Bild und Fenster messen: --wer dorf-magd,dorf-wirt,hof-tremmel
 * wirt      Auftrag annehmen, abholen samt Folgeauftrag, vor dem Lohn weggehen: --wer neu,zurueck,geht
 * bach      Übergabe im Stück aus zwei Richtungen: wer liegt wo im Bild? nachts: welches Angebot steht am Bach um 22 Uhr?
 * ort       D1205: ein Bild je Weltpunkt, der Blick liegt fest darauf: `'--ort=169,504;185,514'`; mit `--wer` erst,
 *           wenn er dort vorbeigeht.
 * halt      D1204: der Brachgänger stellt sich vor die schärfste Ecke eines Wegs; wie weit neben dem Weg holt der Bewohner auf?
 * dorf      Bildzeit im Dorf ohne und mit `?bewohner=1` nach D1061.
 *
 * Die Uhr wird im laufenden Spiel gestellt, die Spielfigur versetzt; alles andere rechnet das Spiel. Ablage `.cache/bilder/D1202/`, mit `--ablage` anderswo.
 *
 * `wege --ablauf nach-rein --merker wolf-rein` (D1205): läuft einen bedingten Ablauf ab; der Merker liegt seit gestern im Gedächtnis.
 * `wege --nur bach-oberhalb` lässt die übrigen Wege aus. `--abseits 9`: So weit steht die Spielfigur von der Wegmitte;
 * steht sie bei kurzen Wegen näher, hält der Bewohner vor ihr, und die Probe misst nichts.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, spielbar } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright, strom, stromText } from './pw.mjs';
// @ts-expect-error ebenso
import { warteAufSpielszene } from './spielabnahme-offline.mjs';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { Bewohner, Stueck } from '../../src/data/schema.js';
import { merke, NEUES_GEDAECHTNIS } from '../../src/bewohner/gedaechtnis.js';
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { baueFahrplan } from '../../src/bewohner/tageslauf.js';

type Page = any;
type P = [number, number];
const { values: wahl } = parseArgs({ options: { fall: { type: 'string', default: 'wege' }, wer: { type: 'string', default: '' }, uhr: { type: 'string', default: '.5' },
  region: { type: 'string', default: 'oental' }, dist: { type: 'string', default: 'dist' }, sekunden: { type: 'string', default: '285' }, zusatz: { type: 'string', default: '' }, name: { type: 'string', default: '' }, ort: { type: 'string', default: '' },
  ablage: { type: 'string', default: '.cache/bilder/D1202' }, port: { type: 'string', default: '4231' }, ablauf: { type: 'string', default: '' }, abseits: { type: 'string', default: '5' }, merker: { type: 'string', default: '' }, nur: { type: 'string', default: '' } } });
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, Number(wahl.sekunden) * 1000).unref();
const ablage = wahl.ablage!, TAG = 1440, SCHALTER = 'bewohner=1' + (wahl.region === 'aschefeld' ? '&aschefeld=1' : '') + wahl.zusatz;
mkdirSync(ablage, { recursive: true });
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const held = lies('tests/staende/v2-oental-mit-wild.json').spiel.held, S = [schluessel(1, 'aktuell'), schluessel(1, 'rast')];
const [SUED, WEST, NORD, OST] = lies(`content/regions/${wahl.region}.json`).bbox as [number, number, number, number];
const m = ([la, lo]: readonly number[]): P => [((lo! - WEST) / (OST - WEST) - .5) * (OST - WEST) * 111320 * Math.cos((SUED + NORD) / 2 * Math.PI / 180),
  ((NORD - la!) / (NORD - SUED) - .5) * (NORD - SUED) * 111320];
const LEUTE = new Map(readdirSync('content/bewohner').filter(f => f.endsWith('.json')).map(f => Bewohner.parse(lies('content/bewohner/' + f)))
  .filter(b => lies(`content/orte/${b.ort}.json`).region === wahl.region).map(b => [b.id, b]));
const melde = (...t: unknown[]) => console.log(t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
const MESSEN = wahl.fall === 'dorf';
const { chromium } = await playwright(), server = await bereitstellen(wahl.dist, false, Number(wahl.port));
const browser = await chromium.launch(MESSEN ? { headless: false, channel: 'chrome' } : { args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });

async function lade(uhr: number, ort: P, schalter = SCHALTER, mehr: Partial<Spielstand> = {}, je = {}): Promise<Page> {
  const s: Spielstand = { ...LEERER_STAND, held, region: wahl.region!, position: ort, ...mehr, bewohner: { uhr, je } };
  const kontext = await browser.newContext({ viewport: MESSEN ? { width: 1440, height: 900 } : { width: 1280, height: 720 }, deviceScaleFactor: MESSEN ? 2 : 1, serviceWorkers: 'block',
    storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [], indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: S.map(key => ({ key, value: verpacke(s) })) }] }] }] } });
  kontext.setDefaultTimeout(60_000);
  await kontext.addInitScript('globalThis.__name = f => f');
  const seite = await kontext.newPage();
  seite.on('pageerror', (e: Error) => melde('SEITENFEHLER', e.message));
  await seite.goto(`${server.ursprung}/?region=${wahl.region}&${schalter}`, { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
  await seite.waitForFunction(() => { const w = window as any; w.__spieler = w.__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)); return !!w.__spieler; });
  await seite.evaluate(() => {
    const w = window as any, szene = w.__szene;
    // Die Uhr hängt an jedem Tagesgang; der liegt im Zustand der Oberfläche.
    const topf = document.querySelector('#root') ?? document.body.firstElementChild!, schluessel = Object.keys(topf).find(k => k.startsWith('__reactContainer'))!;
    const offen = [(topf as any)[schluessel]];
    while (offen.length && !w.__uhr) {
      const f = offen.pop(); if (!f) continue;
      for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) { const x = Array.isArray(h.memoizedState) ? h.memoizedState[0] : null; if (x instanceof Map) for (const g of x.values()) if (g?.uhr?.stelle) w.__uhr = g.uhr; }
      offen.push(f.sibling, f.child);
    }
    const vor = szene.onBeforeRender; let haupt: any;
    szene.onBeforeRender = function (r: any, sz: any, k: any, ...x: any[]) {
      vor?.call(this, r, sz, k, ...x);
      if (!w.__blick || !k.isPerspectiveCamera) return;
      // Die Spielkamera, nicht die erste, die zeichnet: Am Tag ist das oft eine Spiegel- oder Schattenkamera.
      if (!haupt) szene.traverse((o: any) => { haupt ??= o.__r3f?.root?.getState().camera; });
      if (k !== haupt) return;
      if (w.__blick.ort) { const [x, y, z] = w.__blick.ort as number[]; k.position.set(x! + 2.5, y! + 2.2, z! + 3.5); k.lookAt(x!, y!, z!); k.updateMatrixWorld(true); return; }
      const e = szene.getObjectByName('bewohner:' + w.__blick.wer)?.matrixWorld.elements; if (!e) return;
      const [rechts, hoch, vorn] = w.__blick.weg, p = [e[12] + e[0] * rechts - e[8] * vorn, e[13] + hoch, e[14] + e[2] * rechts - e[10] * vorn];
      k.position.set(...p as [number, number, number]); k.lookAt(e[12], e[13] + .9, e[14]); k.updateMatrixWorld(true);
    };
  });
  return seite;
}
/** Uhr stellen und Spielfigur versetzen. Dazwischen steht sie weit weg: Vor ihren Augen wird niemand versetzt. */
async function stelle(s: Page, uhr: number, ort: P): Promise<void> {
  await s.evaluate(async ({ uhr, ort }: { uhr: number; ort: P }) => {
    const w = window as any, bilder = (n: number) => new Promise<void>(ok => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
    if (!w.__uhr) throw Error('Spieluhr nicht gefunden');
    const p = w.__spieler.position; p.x = ort[0] + (ort[0] > 0 ? -160 : 160); p.y = -50; p.z = ort[1]; await bilder(4);
    w.__uhr.stelle(uhr); w.__uhr.schritt(0, performance.now()); await bilder(6);
    // Von unter dem Gelände hebt das Spiel sie auf den Boden. Von oben wäre es ein Sturz.
    p.x = ort[0]; p.y = -50; p.z = ort[1]; await bilder(6);
  }, { uhr, ort });
}

/** Bildpunkt von Kopf und Fuß, Abstand zur Kamera. `null`: hinter der Kamera. */
const imBild = (s: Page, wer: string[]) => Promise.race([bildlage(s, wer), new Promise(ok => setTimeout(() => ok('Szene steht: Ortsfenster offen'), 5000))]);
const bildlage = (s: Page, wer: string[]) => s.evaluate(async (wer: string[]) => {
  const w = window as any, sz = w.__szene, k: any = await new Promise(ok => { const alt = sz.onBeforeRender; sz.onBeforeRender = function (r: any, q: any, c: any, ...x: any[]) { alt?.call(this, r, q, c, ...x); if (c.isPerspectiveCamera) { sz.onBeforeRender = alt; ok(c); } }; });
  const aus: Record<string, unknown> = { kamera: { sicht: [...k.matrixWorldInverse.elements], bild: [...k.projectionMatrix.elements] }, spieler: [w.__spieler.position.x, w.__spieler.position.z].map((x: number) => +x.toFixed(1)) };
  for (const id of wer) {
    const g = sz.getObjectByName('bewohner:' + id); if (!g) { aus[id] = 'fehlt'; continue; } const e = g.matrixWorld.elements, v = k.position.clone(), q = (h: number) => { v.set(e[12], e[13] + h, e[14]).project(k); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight), v.z < 1]; };
    aus[id] = { kopf: q(1.7), fuss: q(0), abstand: +Math.hypot(k.position.x - e[12], k.position.y - e[13] - 1.6, k.position.z - e[14]).toFixed(1), zumSpieler: +Math.hypot(w.__spieler.position.x - e[12], w.__spieler.position.z - e[14]).toFixed(1), da: g.visible };
  }
  return aus;
}, wer);

const FAELLE: Record<string, () => Promise<void>> = {
  async wege() {
    for (const id of wahl.wer!.split(',')) {
      const b = LEUTE.get(id); if (!b) { melde('UNBEKANNT', id); continue; }
      const ablauf = wahl.ablauf ? b.ablaeufe.find(a => a.id === wahl.ablauf) : b.ablaeufe.at(-1);
      if (!ablauf) { melde('ABLAUF FEHLT', id, wahl.ablauf); continue; }
      const je = wahl.merker ? { [id]: merke(NEUES_GEDAECHTNIS, wahl.merker, -1) } : {};
      const plan = baueFahrplan(b, ablauf, m), gesehen = new Set<string>(); let s: Page = null, vor = '';
      for (const a of plan.abschnitte as any[]) {
        if (a.tut !== 'gehen') { vor = a.platz; continue; }
        const name = [vor, a.platz].sort().join('–'); if (!vor || gesehen.has(name) || (wahl.nur && !wahl.nur.split(',').includes(name.replace('–', '-')))) continue; gesehen.add(name);
        const weg = a.strecke.punkte as P[], dauer = a.bis - a.von, mitte = weg[weg.length >> 1]!, uhr = (((a.von + 1) / TAG) % 1 + 1) % 1, ort: P = [mitte[0] + Number(wahl.abseits), mitte[1] + Number(wahl.abseits)];
        s ??= await lade(uhr, ort, SCHALTER, {}, je);
        await stelle(s, uhr, ort); await s.waitForTimeout(1200);
        await s.evaluate((id: string) => {
          const w = window as any, g = w.__szene.getObjectByName('bewohner:' + id), knochen: any[] = [];
          g.traverse((o: any) => { if (o.isBone && /^(foot_[lr]|(Left|Right)Foot|Foot[._]?[LR])$/i.test(o.name)) knochen.push(o); });
          w.__spur = []; w.__spurId = (w.__spurId ?? 0) + 1; const nr = w.__spurId;
          const f = (t: number) => { if (w.__spurId !== nr) return; const e = g.matrixWorld.elements;
            w.__spur.push([t, e[12], e[13], e[14], g.visible, ...knochen.flatMap(k => [k.matrixWorld.elements[12], k.matrixWorld.elements[13], k.matrixWorld.elements[14]])]); requestAnimationFrame(f); }; requestAnimationFrame(f);
          w.__blick = { wer: id, weg: [3.2, 1.5, 1.6] };
        }, id);
        const teile = Math.min(3, Math.max(1, Math.round(dauer / 12))), kurz = `${id}-${name.replace('–', '-')}`;
        for (let i = 1; i <= teile; i++) { await s.waitForTimeout(Math.max(500, (dauer - 3) * 1000 / (teile + 1))); await s.screenshot({ path: `${ablage}/${kurz}-${i}${wahl.name}.png` }); }
        await s.waitForTimeout((dauer - 3) * 1000 / (teile + 1));
        const e = await s.evaluate((id: string) => {
          const w = window as any, l: any[][] = w.__spur; w.__spurId++; w.__blick = null;
          const da = l.filter(q => q[4]); let meter = 0, sprung = 0, stufe = 0; const gleit: number[] = [], tempo: number[] = [];
          for (let i = 1; i < da.length; i++) {
            const [a, b] = [da[i - 1]!, da[i]!], dt = (b[0] - a[0]) / 1000, d = Math.hypot(b[1] - a[1], b[3] - a[3]); if (dt <= 0) continue;
            meter += d; sprung = Math.max(sprung, d - 2 * dt); if (d / dt > .3) { tempo.push(d / dt); stufe = Math.max(stufe, Math.abs(b[2] - a[2]) - d); }
            // Beim Gehen steht immer ein Fuß. Der langsamere von beiden darf sich nicht bewegen.
            if (b.length >= 11 && d / dt > .3) gleit.push(Math.min(...[5, 8].map(n => Math.hypot(b[n] - a[n], b[n + 2] - a[n + 2]) / dt)));
          }
          const mitte = (x: number[]) => x.sort((p, q) => p - q)[x.length >> 1] ?? NaN;
          // Was auf dem Weg gezeichnet ist, trifft ein Strahl von Punkt zu Punkt, auch wenn keine Kollision eingetragen ist.
          let wurzel: any; w.__szene.traverse((o: any) => { wurzel ??= o.__r3f?.root; });
          const strahl = wurzel.getState().raycaster.clone?.() ?? new (wurzel.getState().raycaster.constructor)(), von = w.__spieler.position.clone(), zu = von.clone(), treffer = new Map<string, number[]>();
          strahl.camera = wurzel.getState().camera;
          const punkte = da.filter((q, i) => i % 1 === 0).reduce((l: any[][], q) => { const z = l.at(-1); if (!z || Math.hypot(q[1] - z[1], q[3] - z[3]) > .4) l.push(q); return l; }, []);
          const netze: any[] = []; w.__szene.traverseVisible((o: any) => { if (!o.isMesh || o.isSkinnedMesh) return; let p = o; while (p) { if (/^bewohner:/.test(p.name) || p === w.__spieler) return; p = p.parent; } netze.push(o); });
          for (const h of [.35, .95]) for (let i = 1; i < punkte.length; i++) {
            const [a, b] = [punkte[i - 1]!, punkte[i]!]; von.set(a[1], a[2] + h, a[3]); zu.set(b[1], b[2] + h, b[3]).sub(von); strahl.far = zu.length(); strahl.near = 0; strahl.set(von, zu.normalize());
            for (const o of netze) { let r: any[] = []; try { o.raycast(strahl, r); } catch { continue; } if (r.length) { let p = o; while (p && !p.name) p = p.parent; const g = o.geometry; g.boundingBox ?? g.computeBoundingBox(); const bb = g.boundingBox, mass = ['x', 'y', 'z'].map(q => (bb.max[q] - bb.min[q]).toFixed(1)).join('×'), art = [].concat(o.material)[0 as any] as any;
              const k = `${o.isInstancedMesh ? 'Instanz ' : ''}${p?.name || 'ohne Namen ' + mass + ' m, ' + g.attributes.position.count + ' Punkte'}/${art?.name || art?.type}` + (r[0].instanceId === undefined ? '' : (() => { const M = o.matrixWorld.clone(); o.getMatrixAt(r[0].instanceId, M); M.premultiply(o.matrixWorld); const e = M.elements, l = (i: number) => Math.hypot(e[i], e[i + 1], e[i + 2]).toFixed(2); return ` bei ${e[12].toFixed(1)}/${e[13].toFixed(1)}/${e[14].toFixed(1)}, Maß ${l(0)}×${l(4)}×${l(8)}`; })()); if (!treffer.has(k)) treffer.set(k, [h, +a[1].toFixed(1), +a[2].toFixed(1), +a[3].toFixed(1), 0]); treffer.get(k)![4]!++; } }
          }
          return { bilder: da.length, meter: +meter.toFixed(1), tempo: +mitte(tempo).toFixed(2), gleiten: +mitte(gleit).toFixed(2), schritt: +(Math.max(...da.map(q => q.length < 11 ? 0 : Math.hypot(q[5] - q[8], q[7] - q[10])))).toFixed(2), knochen: da[0] ? (da[0].length - 5) / 3 : 0, sprung: +sprung.toFixed(2), stufe: +stufe.toFixed(2), treffer: [...treffer].map(([k, v]) => k + ' ' + v.join('/')) };
        }, id);
        if (wahl.name === 'spur') writeFileSync(`${ablage}/${kurz}.json`, JSON.stringify(await s.evaluate(() => (window as any).__spur)));
        melde(id, name, dauer.toFixed(0) + ' s', a.last, e);
      }
      await s?.context().close();
    }
  },
  async halt() {
    for (const id of wahl.wer!.split(',')) {
      const b = LEUTE.get(id)!, plan = baueFahrplan(b, b.ablaeufe.at(-1)!, m);
      // Der Gang mit dem schärfsten Knick; davor, drei Meter früher auf dem Weg, steht der Brachgänger.
      let beste: any = null;
      for (const a of plan.abschnitte as any[]) if (a.strecke && a.von > 0) { const p = a.strecke.punkte as P[];
        for (let i = 1; i < p.length - 1; i++) { const w1 = Math.atan2(p[i]![1] - p[i - 1]![1], p[i]![0] - p[i - 1]![0]), w2 = Math.atan2(p[i + 1]![1] - p[i]![1], p[i + 1]![0] - p[i]![0]), k = Math.abs(Math.atan2(Math.sin(w2 - w1), Math.cos(w2 - w1)));
          if (a.strecke.meter[i] > 4 && a.strecke.meter.at(-1) - a.strecke.meter[i] > 3 && k > (beste?.k ?? 0)) beste = { a, i, k }; } }
      if (!beste) { melde(id, 'kein Knick'); continue; }
      const { a, i } = beste, p = a.strecke.punkte as P[], uhr = (((a.von + .5) / TAG) % 1 + 1) % 1;
      const l = Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]), t = Math.max(0, l - 2.5) / l;
      const vor: P = [p[i - 1]![0] + (p[i]![0] - p[i - 1]![0]) * t, p[i - 1]![1] + (p[i]![1] - p[i - 1]![1]) * t];
      const s = await lade(uhr, [vor[0] + 8, vor[1] + 8]); await stelle(s, uhr, vor);
      await s.evaluate((id: string) => { const w = window as any, g = w.__szene.getObjectByName('bewohner:' + id); w.__spur = []; const f = () => { const e = g.matrixWorld.elements; w.__spur.push([e[12], e[14]]); requestAnimationFrame(f); }; requestAnimationFrame(f); w.__blick = { wer: id, weg: [0, 9, -7] }; }, id);
      const dauer = a.bis - a.von;
      await s.waitForTimeout(9000); await s.screenshot({ path: `${ablage}/halt-${id}-1${wahl.name}.png` });
      await s.waitForTimeout(Math.max(0, dauer - 8.5) * 1000);
      const spur = await s.evaluate(() => (window as any).__spur) as P[];
      const zur = (q: P, x: P, y: P) => { const dx = y[0] - x[0], dz = y[1] - x[1], u = Math.max(0, Math.min(1, ((q[0] - x[0]) * dx + (q[1] - x[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(q[0] - x[0] - dx * u, q[1] - x[1] - dz * u); };
      const neben = spur.map(q => Math.min(...p.slice(1).map((y, k) => zur(q, p[k]!, y)))), ende = spur.at(-1)!;
      writeFileSync(`${ablage}/halt-${id}${wahl.name}.json`, JSON.stringify({ weg: p, spieler: vor, spur }));
      melde(id, 'nach', a.platz, 'Knick', (beste.k * 180 / Math.PI).toFixed(0) + ' Grad', 'Weg', a.strecke.meter.at(-1).toFixed(1), 'm | größter Abstand vom Weg', Math.max(...neben).toFixed(2), 'm | am Ende', Math.hypot(ende[0] - p.at(-1)![0], ende[1] - p.at(-1)![1]).toFixed(2), 'm vom Platz');
      await s.context().close();
    }
  },
  async ort() {
    // Mit --wer: warten, bis er an dem Punkt vorbeigeht, und dann von der festen Stelle aus fotografieren.
    if (wahl.wer) {
      const b = LEUTE.get(wahl.wer)!, plan = baueFahrplan(b, b.ablaeufe.find(a => a.id === wahl.ablauf) ?? b.ablaeufe.at(-1)!, m);
      for (const o of wahl.ort!.split(';').map(x => x.split(',').map(Number) as P)) {
        let beste = { d: Infinity, s: 0, q: o };
        for (const a of plan.abschnitte as any[]) if (a.strecke && a.von > 0) { const p = a.strecke.punkte as P[], meter = a.strecke.meter as number[];
          for (let i = 1; i < p.length; i++) { const [x, y] = [p[i - 1]!, p[i]!], dx = y[0] - x[0], dz = y[1] - x[1], t = Math.max(0, Math.min(1, ((o[0] - x[0]) * dx + (o[1] - x[1]) * dz) / (dx * dx + dz * dz || 1))), q: P = [x[0] + dx * t, x[1] + dz * t], d = Math.hypot(q[0] - o[0], q[1] - o[1]);
            if (d < beste.d) beste = { d, q, s: a.von + (meter[i - 1]! + t * (meter[i]! - meter[i - 1]!)) / meter.at(-1)! * (a.bis - a.von) }; } }
        const uhr = (((beste.s - 8) / TAG) % 1 + 1) % 1, s = await lade(uhr, [o[0] - 9, o[1] + 9]);
        await stelle(s, uhr, o); const y = await s.evaluate(() => (window as any).__spieler.position.y) as number;
        await s.evaluate((p: number[]) => { const w = window as any; w.__spieler.position.x = p[0]! - 9; w.__spieler.position.z = p[2]! + 9; w.__spieler.position.y = -50; w.__blick = { ort: p }; }, [o[0], y, o[1]]);
        await s.waitForFunction(([id, x, z]: any[]) => { const e = (window as any).__szene.getObjectByName('bewohner:' + id).matrixWorld.elements; return Math.hypot(e[12] - x, e[14] - z) < .2; }, [b.id, beste.q[0], beste.q[1]], { polling: 'raf', timeout: 40_000 });
        await s.screenshot({ path: `${ablage}/gang-${b.id}-${o.join('_')}${wahl.name}.png` }); melde('ort', b.id, o, 'Weg läuft', beste.d.toFixed(2), 'm vorbei');
        await s.context().close();
      }
      return;
    }
    const orte = wahl.ort!.split(';').map(x => x.split(',').map(Number) as P);
    const s = await lade(Number(wahl.uhr), orte[0]!);
    for (const o of orte) {
      // Erst auf den Punkt: So kommt die Bodenhöhe aus dem Spiel. Dann zur Seite, aus dem Bild.
      await stelle(s, Number(wahl.uhr), o); await s.waitForTimeout(1500);
      const y = await s.evaluate(() => (window as any).__spieler.position.y) as number;
      await s.evaluate((p: number[]) => { const w = window as any; w.__spieler.position.x = p[0]! - 8; w.__spieler.position.y = -50; w.__blick = { ort: p }; }, [o[0], y, o[1]]);
      await s.waitForTimeout(2000); await s.screenshot({ path: `${ablage}/ort-${o.join('_')}${wahl.name}.png` });
      await s.evaluate(() => { (window as any).__blick = null; }); // Was liegt dort als Instanz? Die 1-m-Würfel mit 8 Punkten sagen ihren Namen nicht.
      melde('ort', o, 'Höhe', +y.toFixed(2), await s.evaluate(([x, z]: number[]) => { const w = window as any, aus = new Set<string>(); w.__szene.traverseVisible((n: any) => {
        if (!n.isInstancedMesh || n.geometry.attributes.position.count !== 8) return; const M = n.matrixWorld.clone();
        for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, M); M.premultiply(n.matrixWorld); if (Math.hypot(M.elements[12] - x!, M.elements[14] - z!) < .6) {
          const mat = [].concat(n.material)[0] as any; let p = n; while (p && !p.name) p = p.parent;
          aus.add(JSON.stringify({ unter: p?.name, attribute: Object.keys(n.geometry.attributes), material: mat.type, sichtbar: mat.visible, farbeAn: mat.colorWrite, programm: mat.customProgramCacheKey?.().slice(0, 80) })); break; } } });
        return [...aus]; }, o));
    }
  },
  async bild() {
    const b = LEUTE.get(wahl.wer!)!;
    let s: Page = null;
    for (const u of wahl.uhr!.split(',').map(Number)) {
      const p = m(Object.values(b.plaetze)[0]!.ort), ort: P = [p[0] + 5, p[1] + 5]; s ??= await lade(u, ort); await stelle(s, u, ort);
      const f = await s.evaluate((id: string) => { const e = (window as any).__szene.getObjectByName('bewohner:' + id).matrixWorld.elements; (window as any).__blick = { wer: id, weg: [2.2, 1.6, 3] }; return [e[12], e[14]]; }, b.id) as P;
      await stelle(s, u, [f[0] + 5, f[1] + 5]); await s.waitForTimeout(3500); await s.screenshot({ path: `${ablage}/${b.id}-uhr${u}${wahl.name}.png` });
      melde(b.id, u, 'steht bei', f.map(x => +x.toFixed(1)));
    }
  },
  async gespraech() {
    for (const id of wahl.wer!.split(',')) {
      const b = LEUTE.get(id)!, u = Number(wahl.uhr), p = m(Object.values(b.plaetze)[0]!.ort), s = await lade(u, [p[0] + 5, p[1] + 5]);
      const f = await s.evaluate((id: string) => { const e = (window as any).__szene.getObjectByName('bewohner:' + id).matrixWorld.elements; return [e[12], e[14], -e[8], -e[10]]; }, id) as number[];
      // Drei Meter vor ihm, wie jemand, der auf ihn zugeht.
      await stelle(s, u, [f[0]! + f[2]! * 3, f[1]! + f[3]! * 3]); await s.waitForTimeout(2500); await s.screenshot({ path: `${ablage}/gespraech-${id}-vorher${wahl.name}.png` });
      await s.waitForFunction((id: string) => document.querySelector('[data-ort]')?.getAttribute('data-ort') === id, id, { timeout: 15_000 });
      await s.keyboard.press('f'); await s.waitForTimeout(3500);
      melde(id, 'Uhr', u, await imBild(s, [id]), await s.evaluate(() => { const d = document.querySelector('[role="dialog"]:not([inert] *)'), r = d?.getBoundingClientRect(); return { knoten: d?.getAttribute('data-knoten'), fenster: r && [r.left, r.top, r.right, r.bottom].map(Math.round), schrift: d && getComputedStyle(d.querySelector('#gespraech-text') ?? d).fontSize }; }));
      await s.screenshot({ path: `${ablage}/gespraech-${id}-1${wahl.name}.png` });
      await s.keyboard.press('Enter'); await s.waitForTimeout(1500); await s.screenshot({ path: `${ablage}/gespraech-${id}-2${wahl.name}.png` });
      await s.context().close();
    }
  },
  /** Der Wirt: annehmen, mit dem Fundstück abholen samt Folgeauftrag, und dasselbe mit Weggehen mittendrin. */
  async wirt() {
    const id = 'dorf-wirt', gelesen = { fragmente: ['absetzbecken'], auftraege: { 'was-der-tresen-weiss': 'angenommen' as const } }, b = LEUTE.get(id)!, p = m(b.plaetze.tuer!.ort);
    for (const [n, mehr, geht] of [['neu', {}, false], ['zurueck', gelesen, false], ['geht', gelesen, true]] as [string, Partial<Spielstand>, boolean][]) { if (wahl.wer && !wahl.wer.split(',').includes(n)) continue;
      const s = await lade(.35, [p[0] + 3, p[1] + 1], SCHALTER, mehr); await s.waitForTimeout(1500); melde(n);
      const dialog = () => s.evaluate(() => { const e = document.querySelector('[role="dialog"]:not([inert] *)') as HTMLElement | null; return e && [e.getAttribute('data-knoten'), e.innerText.replace(/\s+/g, ' ').slice(0, 330)]; });
      const stand = () => s.evaluate(() => new Promise<any>(ok => { const r = indexedDB.open('brachland'); r.onsuccess = () => { const q = r.result.transaction('spielstand').objectStore('spielstand').getAll(); q.onsuccess = () => ok(q.result.map((x: any) => x?.spiel ?? x).map((x: any) => ({ auftraege: x.auftraege, beutel: x.beutel }))); }; }));
      await s.waitForFunction((id: string) => document.querySelector('[data-ort]')?.getAttribute('data-ort') === id, id, { timeout: 15_000 });
      await s.keyboard.press('f'); await s.waitForTimeout(1500); await s.screenshot({ path: `${ablage}/wirt-${n}-1${wahl.name}.png` });
      for (let i = 0; i < 14; i++) { const d = await dialog(); melde('  ', d); if (!d || !d[0]) break; await s.keyboard.press(geht ? 'Escape' : 'Enter'); await s.waitForTimeout(700); }
      await s.waitForTimeout(1500); await s.keyboard.press('f'); await s.waitForTimeout(1500); melde('   danach', await dialog()); melde('   Knöpfe', await s.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].map(b => (b as HTMLElement).innerText))); await s.screenshot({ path: `${ablage}/wirt-${n}-2${wahl.name}.png` });
      melde('   Stand', JSON.stringify(await stand()).slice(0, 700)); await s.context().close();
    }
  },
  async bach() {
    const st = Stueck.parse(lies('content/stueck/der-eimer.json')), leute = ['dorf-magd', 'dorf-alte', 'dorf-bursche'], je = { 'dorf-magd': merke({ ...NEUES_GEDAECHTNIS, gespraeche: 2 }, 'mulde-zugesagt', .3) };
    const mehr = { gereinigt: [st.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [st.auftrag.id]: 'angenommen' as const } };
    for (const [n, ort] of [['lauf', [-63.2, 25.4]], ['nah', [-63.6, 26.8]]] as [string, P][]) {
      const s = await lade(.6, ort, 'stueck=1&tierfein=1&heldfein=1', mehr, je); await s.waitForTimeout(3000);
      melde(n, 'vorher', await imBild(s, leute)); await s.screenshot({ path: `${ablage}/bach-${n}-vorher${wahl.name}.png` });
      await s.keyboard.press('f'); await s.waitForTimeout(6000);
      const r = await imBild(s, leute); writeFileSync(`${ablage}/bach-${n}${wahl.name}.json`, JSON.stringify(r));
      melde(n, 'im Gespräch', r); await s.screenshot({ path: `${ablage}/bach-${n}${wahl.name}.png` });
      await s.context().close();
    }
  },
  async nachts() {
    const st = Stueck.parse(lies('content/stueck/der-eimer.json')), mehr = { gereinigt: [st.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [st.auftrag.id]: 'angenommen' as const } };
    for (const [n, uhr, orte] of [['stueck=1&tierfein=1', .93, [[-64, 27], [-56, 21], [-74, 13], [-7, 79]]], ['bewohner=1', .98, [[-56, 21], [-7, 79], [746, -723], [700, -656]]]] as [string, number, P[]][]) {
      const s = await lade(uhr, orte[0]!, n, n[0] === 's' ? mehr : {});
      for (const o of orte) { await stelle(s, uhr, o); await s.waitForTimeout(1500);
        const q = await s.evaluate(() => { const e = document.querySelector('[data-ort]'); return e && [e.getAttribute('data-ort'), e.textContent!.trim().slice(0, 60)]; });
        await s.keyboard.press('f'); await s.waitForTimeout(1500);
        const d = await s.evaluate(() => { const e = document.querySelector('[role="dialog"]:not([inert] *)'); return e && { gespraech: e.getAttribute('data-knoten'), text: e.textContent!.trim().slice(0, 90) }; });
        melde(n, uhr, o, 'Angebot', q, 'Fenster', d); if (d) { await s.screenshot({ path: `${ablage}/nachts-${n.slice(0, 4)}-${o.join('_')}${wahl.name}.png` }); await s.keyboard.press('Escape'); await s.waitForTimeout(600); } }
      await s.context().close();
    }
  },
  /** Den Weg der Alten vom Wirt zum Zaun rennen, dann stehen. Das Mittel zählt; daneben, was der Mac dabei ein- und auslagert. */
  async dorf() {
    const alte = LEUTE.get('dorf-alte')!, plan = baueFahrplan(alte, alte.ablaeufe.at(-1)!, m), weg = (plan.abschnitte as any[]).find(a => a.tut === 'gehen').strecke.punkte as P[];
    const lager = () => { const t = execFileSync('vm_stat', { encoding: 'utf8' }); return ['Pageins', 'Pageouts', 'Swapins', 'Swapouts'].map(n => Number(new RegExp(n + ':\\s+(\\d+)').exec(t)![1]) * 16384 / 1e6); };
    const summe: Record<string, number[][]> = {};
    for (const art of wahl.name === 'b' ? ['mit', 'ohne', 'ohne', 'mit'] : ['ohne', 'mit', 'mit', 'ohne']) {
      const s = await lade(.42, weg[0]!, (art === 'mit' ? 'bewohner=1' : 'bewohner=0') + '&stimmung=klartag'); await s.bringToFront(); await s.waitForTimeout(9000);
      await s.keyboard.down('w'); await s.waitForTimeout(300); await s.keyboard.up('w'); await s.waitForTimeout(500);
      const hier = await s.evaluate(() => { const o = (window as any).__spieler, w = window as any; w.__verdeckt = document.hidden; document.addEventListener('visibilitychange', () => { w.__verdeckt = true; }); w.__t = []; const f = (n: number) => { w.__t.push(n); requestAnimationFrame(f); }; requestAnimationFrame(f); return [o.position.x, o.position.z, o.children[0].rotation.y]; }) as number[];
      const zeiten = async () => { const t: number[] = await s.evaluate(() => (window as any).__t.splice(0)), d = t.slice(1).map((x, i) => x - t[i]!).sort((a, b) => a - b); return [d.reduce((a, b) => a + b, 0) / d.length, d[Math.floor(d.length * .95)]!]; };
      const l0 = lager(); await zeiten();
      const r: any = await laufeBrowserSpielweg(s, { punkte: [[hier[0]!, hier[1]!], ...weg.slice(1).filter(q => Math.hypot(q[0] - hier[0]!, q[1] - hier[1]!) > 3)], blick: hier[2]! }, { zeitlimitMs: 40_000, pausenlimitMs: 6000, abweichungM: 5 });
      const gang = await zeiten(); await s.waitForTimeout(7000); const steht = await zeiten(), l1 = lager();
      if (await s.evaluate(() => (window as any).__verdeckt)) melde('UNGÜLTIG, Fenster verdeckt');
      melde(art, r.fertig ? 'angekommen' : JSON.stringify(r.fehler), 'Gang', gang.map(x => +x.toFixed(1)), 'Stand', steht.map(x => +x.toFixed(1)), 'ms (Mittel, 95 %) |', stromText(strom()), '| MB ein/aus', l1.slice(0, 2).map((x, i) => +(x - l0[i]!).toFixed(0)), 'Auslagerung ein/aus', l1.slice(2).map((x, i) => +(x - l0[i + 2]!).toFixed(0)));
      (summe[art] ??= []).push([gang[0]!, steht[0]!]); if (summe[art]!.length === 1) await s.screenshot({ path: `${ablage}/dorf-${art}.png` });
      await s.context().close();
    }
    melde('Mittel', Object.fromEntries(Object.entries(summe).map(([k, v]) => [k, [0, 1].map(i => +(v.reduce((a, x) => a + x[i]!, 0) / v.length).toFixed(1))])));
  },
};
let fehler = 0;
try { for (const f of wahl.fall!.split(',')) { melde('==', f, wahl.wer!, stromText(strom())); await FAELLE[f]!(); } } catch (e) { fehler = 1; melde('FEHLER', (e as Error).message.slice(0, 500)); }
finally { await browser.close(); await server.schliesse(); }
process.exit(fehler);
