/**
 * Rangliste des Speicherbedarfs im gebauten Spiel (D1109).
 *
 *     npx vite build --outDir .cache/dist-lauf --emptyOutDir
 *     npx tsx tools/mess/speicher.ts <fall|alle> [--dist .cache/dist-lauf] [--name stand] [--zusatz '&schalter=0'] [--halter] [--breite 1440 --hoehe 900 --dpr 2]
 *
 * Zwei getrennte Angaben: **gezählt** aus den WebGL-Aufrufen des Spiels (`speicherbuch.mjs`) und **gemessen** als JS-Heap,
 * Puffer im Arbeitsspeicher und Speicher der Browserprozesse. Ohne Grafikkarte liegt der Grafikspeicher selbst im
 * Arbeitsspeicher; die Prozesszahlen gelten deshalb nur im Vergleich zweier Läufe hier, nicht für den M1.
 * Kein Teil von `make check`. Ablage: `.cache/speicher/<name>/<fall>.json`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { STANDARD_HELD } from '../../src/spieler/held.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
// @ts-expect-error ebenso
import { fuehreBuch } from './speicherbuch.mjs';

interface Eintrag { nr: number; art: string; byte: number; format?: string; b?: number; h?: number; t?: number; mips?: number; proben?: number; was?: string; zweck?: string; name?: string; seit: number }
type Punkt = readonly [number, number];
/** `weg`: nacheinander besuchte Orte in Metern. Am Ende jedes Halts wird Bilanz gezogen. */
const FAELLE: Record<string, { adresse: string; region: string; weg: [string, Punkt][] }> = {
  oental: { adresse: '', region: 'oental', weg: [['Brannburg', [1045, 885]]] },
  felsmulde: { adresse: '&stueck=1', region: 'oental', weg: [['Felsmulde', [-792, 612]]] },
  rundweg: { adresse: '', region: 'oental', weg: [['Brannburg', [1045, 885]], ['Felsmulde', [-792, 612]], ['Brannburg zurück', [1045, 885]]] },
  wiederkehr: { adresse: '', region: 'oental', weg: [['Felsmulde', [-792, 612]], ['Brannburg', [1045, 885]], ['Felsmulde zurück', [-792, 612]]] },
  fahlmoos: { adresse: '', region: 'fahlmoos', weg: [['Start', [0, 0]]] },
  aschefeld: { adresse: '&aschefeld=1', region: 'aschefeld', weg: [['Start', [0, 0]]] },
};
const { values: w, positionals } = parseArgs({ allowPositionals: true, options: { dist: { type: 'string', default: '.cache/dist-lauf' }, name: { type: 'string', default: 'stand' },
  halter: { type: 'boolean', default: false }, zusatz: { type: 'string', default: '' }, breite: { type: 'string', default: '1440' }, hoehe: { type: 'string', default: '900' }, dpr: { type: 'string', default: '2' }, ruhe: { type: 'string', default: '120' } } });
const MIB = 1048576, mib = (b: number) => (b / MIB).toFixed(1).padStart(7);

/** Prüfsumme jeder Bilddatei, auch der in GLB verpackten → lesbarer Name. */
function bildnamen(): Map<string, string> {
  const namen = new Map<string, string>();
  const nimm = (q: Uint8Array, n: string) => { const s = 'sha1:' + createHash('sha1').update(q).digest('hex').slice(0, 10); namen.set(s, namen.has(s) ? namen.get(s)! : n); };
  const geh = (d: string) => { for (const f of readdirSync(d)) {
    const p = path.join(d, f);
    if (statSync(p).isDirectory()) geh(p);
    else if (p.endsWith('.webp')) nimm(readFileSync(p), p.slice(7));
    else if (p.endsWith('.glb')) {
      const b = readFileSync(p), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()), bin = b.subarray(28 + l);
      for (const [i, im] of (j.images ?? []).entries()) { const v = j.bufferViews[im.bufferView], ab = v.byteOffset ?? 0; nimm(bin.subarray(ab, ab + v.byteLength), `${p.slice(7)}#${im.name ?? i}`); }
    }
  } };
  geh('public');
  return namen;
}
/** Namen aus der Szene an die Einträge hängen: Puffer nach Netz, Texturen nach Textur- und Netzname. */
const benenne = () => {
  const s = (window as any).__szene, gl = s?.__r3f?.root?.getState?.().gl, buch = (window as any).__speicherbuch;
  if (!gl) return false;
  const nenne = (o: unknown, n: string) => { const e = o && buch.objekte.get(o); if (e && !e.name) e.name = n; };
  const pfad = (o: any) => { const t: string[] = []; for (let x = o; x && t.length < 3; x = x.parent) if (x.name) t.unshift(x.name); return t.join('/') || o.type; };
  s.traverse((o: any) => {
    for (const m of [o.material, o.customDepthMaterial].flat()) if (m) {
      const alle = [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u: any) => u?.value)].flat();
      for (const t of alle as any[]) if (t?.isTexture) nenne(gl.properties.get(t).__webglTexture, `${t.name || '–'} @ ${pfad(o)}`);
    }
    if (o.isLight && o.shadow?.map) { nenne(gl.properties.get(o.shadow.map.texture).__webglTexture, 'Schattenkarte Farbe'); nenne(gl.properties.get(o.shadow.map.depthTexture ?? {}).__webglTexture, 'Schattenkarte Tiefe'); }
  });
  return true;
};
/** CPU-Seite der Geometrie je Netzname: eindeutige ArrayBuffer der Szene. */
const geometrien = () => {
  const s = (window as any).__szene, gesehen = new Set<ArrayBufferLike>(), je: Record<string, number> = {};
  s.traverse((o: any) => { if (!o.geometry) return;
    const pfad: string[] = []; for (let x = o; x; x = x.parent) if (x.name) pfad.unshift(x.name);
    for (const a of [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix, o.instanceColor] as any[]) {
      const b = (a?.array ?? a?.data?.array)?.buffer; if (!b || gesehen.has(b)) continue; gesehen.add(b);
      const n = (pfad[0] ?? o.type).replace(/[\d.,|:-]+/g, '#'); je[n] = (je[n] ?? 0) + b.byteLength; } });
  return je;
};

interface Probe { s: number; seite: number; grafik: number; heap: number | null; puffer: number | null; glb: number }
/** Belegter Arbeitsspeicher je Prozessart, nur Linux. */
async function prozessspeicher(sys: any): Promise<Record<string, number>> {
  const rss: Record<string, number> = {};
  for (const p of (await sys.send('SystemInfo.getProcessInfo')).processInfo as { type: string; id: number }[])
    try { rss[p.type] = (rss[p.type] ?? 0) + Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${p.id}/status`, 'utf8'))![1]) * 1024; } catch { /* Prozess schon weg */ }
  return rss;
}
/** Wer hält die ArrayBuffer? Aus dem Heap-Abbild: je Speicherblock der kürzeste Weg von der Wurzel, die letzten Glieder als Name. */
async function pufferhalter(cdp: any): Promise<{ listen: [string, number, number][]; puffer: [string, number, number][]; heap: [string, number, number][] }> {
  const teile: Buffer[] = [], nimm = (e: { chunk: string }) => teile.push(Buffer.from(e.chunk));
  cdp.on('HeapProfiler.addHeapSnapshotChunk', nimm); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }, { timeout: 0 }); cdp.off('HeapProfiler.addHeapSnapshotChunk', nimm);
  // Über 512 MiB: als Zeichenkette zu lang für Node, deshalb die Zahlenlisten aus den Bytes lesen.
  const roh = Buffer.concat(teile); teile.length = 0;
  const { meta: m, node_count, edge_count } = JSON.parse(roh.subarray(roh.indexOf('"snapshot":') + 11, roh.indexOf(',\n"nodes":[')).toString()) as { meta: Record<string, any>; node_count: number; edge_count: number };
  const nf: number = m.node_fields.length, ef: number = m.edge_fields.length;
  const zahlen = (name: string, n: number) => { const aus = new Float64Array(n); let i = roh.indexOf(`"${name}":[`) + name.length + 4, k = 0, z = 0, in_ = false;
    for (;; i++) { const c = roh[i]!; if (c >= 48 && c <= 57) { z = z * 10 + c - 48; in_ = true; } else { if (in_) { aus[k++] = z; z = 0; in_ = false; } if (c === 93) return aus; } } };
  const N = zahlen('nodes', node_count * nf), E = zahlen('edges', edge_count * ef), S: string[] = JSON.parse(roh.subarray(roh.indexOf('"strings":[') + 10, roh.lastIndexOf(']') + 1).toString());
  const [nName, nGroesse, nKanten, nArt] = ['name', 'self_size', 'edge_count', 'type'].map(f => m.node_fields.indexOf(f)), [eArt, eName, eZiel] = ['type', 'name_or_index', 'to_node'].map(f => m.edge_fields.indexOf(f));
  const arten: string[] = m.edge_types[0], zahl = N.length / nf, ab = new Uint32Array(zahl + 1);
  for (let i = 0; i < zahl; i++) ab[i + 1] = ab[i] + N[i * nf + nKanten];
  const von = new Int32Array(zahl).fill(-1), kante = new Int32Array(zahl).fill(-1), reihe = [0]; von[0] = 0;
  for (let k = 0; k < reihe.length; k++) for (let e = ab[reihe[k]]; e < ab[reihe[k] + 1]; e++) {
    const z = E[e * ef + eZiel] / nf; if (von[z] >= 0 || arten[E[e * ef + eArt]] === 'weak') continue;
    von[z] = reihe[k]; kante[z] = e; reihe.push(z);
  }
  const je = new Map<string, [number, number]>();
  for (let i = 0; i < zahl; i++) if (S[N[i * nf + nName]] === 'system / JSArrayBufferData' && N[i * nf + nGroesse] > 1024) {
    const glied: string[] = [];
    for (let x = i; x > 0 && von[x] >= 0 && glied.length < 9; x = von[x]) { const e = kante[x], art = arten[E[e * ef + eArt]], n = E[e * ef + eName];
      glied.unshift(`${S[N[von[x] * nf + nName]].slice(0, 28)}.${art === 'element' || art === 'hidden' ? '#' : S[n].slice(0, 28)}`); }
    const k = glied.join(' > ').replace(/\d{2,}/g, '#'), v = je.get(k) ?? [0, 0]; je.set(k, [v[0] + N[i * nf + nGroesse], v[1] + 1]);
  }
  const knotenarten: string[] = m.node_types[0], heap = new Map<string, [number, number]>();
  for (let i = 0; i < zahl; i++) { const n = S[N[i * nf + nName]!]!, art = knotenarten[N[i * nf + nArt]!]!; if (n === 'system / JSArrayBufferData') continue;
    const k = /object|closure/.test(art) ? `${art} ${n.slice(0, 40)}` : art, v = heap.get(k) ?? [0, 0]; heap.set(k, [v[0] + N[i * nf + nGroesse]!, v[1] + 1]); }
  // Zahlenlisten nach ihrem Halter: der Weg von der Wurzel her, nur die letzten benannten Glieder.
  const listen = new Map<string, [number, number]>();
  for (let i = 0; i < zahl; i++) if (knotenarten[N[i * nf + nArt]!] === 'array' || S[N[i * nf + nName]!] === 'Array') {
    const weg: string[] = []; for (let x = i; x > 0 && von[x]! >= 0; x = von[x]!) { const e = kante[x]!, art = arten[E[e * ef + eArt]!]!; if (art !== 'element' && art !== 'hidden' && art !== 'internal') weg.unshift(S[E[e * ef + eName]!]!.slice(0, 24)); }
    const k = weg.filter(x => !/^(context|previous|extension|\(|__proto__)/.test(x)).slice(-6).join(' > '), v = listen.get(k) ?? [0, 0]; listen.set(k, [v[0] + N[i * nf + nGroesse]!, v[1] + 1]);
  }
  const sortiert = (x: Map<string, [number, number]>) => [...x].map(([k, [b, n]]) => [k, b, n] as [string, number, number]).sort((x, y) => y[1] - x[1]);
  return { listen: sortiert(listen).slice(0, 25), puffer: sortiert(je), heap: sortiert(heap).slice(0, 40) };
}

async function lauf(fall: string, namen: Map<string, string>) {
  const f = FAELLE[fall], beginn = Date.now(), melde = (t: string) => console.log(`${fall} ${Math.round((Date.now() - beginn) / 1000)} s  ${t}`);
  const { chromium } = await playwright().catch(() => createRequire(import.meta.url)('playwright'));
  const server = await bereitstellen(w.dist, false);
  // Windows: installiertes Chrome mit Grafikkarte, wie `ladezeit.mjs`. Die Prozesszahlen fehlen dort, Halde und Zählwerk stimmen.
  const windows = process.platform === 'win32', grafik = windows ? ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--force_high_performance_gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ ...(windows ? { channel: 'chrome' } : {}), args: [...grafik, '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const held: Spielstand = { ...LEERER_STAND, region: f.region, held: { ...STANDARD_HELD, name: 'Messlauf' }, position: [...f.weg[0][1]] } as unknown as Spielstand;
  const kontext = await browser.newContext({ viewport: { width: 320, height: 200 }, storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [],
    indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: (['aktuell', 'rast'] as const).map(k => ({ key: schluessel(1, k), value: verpacke(held) })) }] }] }] } });
  kontext.setDefaultTimeout(180_000);
  await kontext.addInitScript(`globalThis.__name = f => f; (${fuehreBuch.toString()})(globalThis)`);
  const seite = await kontext.newPage(), cdp = await kontext.newCDPSession(seite), sys = await browser.newBrowserCDPSession();
  seite.on('pageerror', (e: Error) => melde('SEITENFEHLER ' + e.message));
  seite.on('console', (m: any) => { if (m.type() === 'error') melde('KONSOLE ' + m.text().slice(0, 200)); });
  // Warnungen von three.js („no image data found“) verraten ein Bild, das zu früh freigegeben wurde.
  const warnungen = new Map<string, number>();
  seite.on('console', (m: any) => { if (m.type() === 'warning') { const t = m.text().slice(0, 160); warnungen.set(t, (warnungen.get(t) ?? 0) + 1); } });
  const offen = new Set<unknown>(), glb = new Set<string>(); let zuletzt = Date.now();
  seite.on('request', (a: any) => { offen.add(a); zuletzt = Date.now(); });
  for (const e of ['requestfinished', 'requestfailed']) seite.on(e, (a: any) => {
    offen.delete(a); zuletzt = Date.now(); const pfad = new URL(a.url()).pathname.slice(1);
    if (e === 'requestfailed') melde(`ANFRAGE FEHLGESCHLAGEN ${pfad} ${a.failure()?.errorText ?? ''}`); else if (pfad.endsWith('.glb')) glb.add(pfad);
  });
  // Verlauf: Die Spitze liegt beim Laden, die Bilanz unten zeigt nur den Dauerwert.
  const verlauf: Probe[] = []; let misst = false;
  const uhr = setInterval(async () => {
    if (misst) return; misst = true;
    try {
      const rss = await prozessspeicher(sys), h = await Promise.race([cdp.send('Runtime.getHeapUsage'), new Promise<null>(ok => setTimeout(() => ok(null), 1500))]) as Record<string, number> | null;
      verlauf.push({ s: Math.round((Date.now() - beginn) / 1000), seite: rss.renderer ?? 0, grafik: rss.GPU ?? 0, heap: h?.usedSize ?? null, puffer: h?.backingStorageSize ?? null, glb: glb.size });
    } catch { /* Seite wechselt gerade */ } finally { misst = false; }
  }, 1000);
  await seite.goto(`${server.ursprung}/?region=${f.region}${f.adresse}${w.zusatz}`, { waitUntil: 'domcontentloaded' });
  try { await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached', timeout: 400_000 }); }
  catch (e) { mkdirSync('.cache/speicher', { recursive: true }); await seite.screenshot({ path: `.cache/speicher/${fall}-abbruch.png`, timeout: 0 }); throw e; }
  melde('geladen');
  const ergebnis: unknown[] = [];
  for (const [halt, ziel] of f.weg) {
    if (halt !== f.weg[0][0]) await seite.evaluate(([x, z]: Punkt) => {
      const k = (window as any).__szene.children.filter((o: any) => o.type === 'Object3D' && o.visible && Number.isFinite(o.children[0]?.rotation.y));
      if (k.length !== 1) throw new Error('Spielfigur nicht eindeutig: ' + k.length);
      k[0].position.set(x, k[0].position.y + 40, z);
    }, ziel);
    // Fertig ist es, wenn sich die Zahl der Bytes so lange nicht mehr ändert und keine Anfrage mehr läuft.
    let alt = -1, seit = Date.now(), zeile = Date.now();
    for (const bis = Date.now() + 900_000; Date.now() < bis && Date.now() - seit < Number(w.ruhe) * 1000;) {
      const s = await seite.evaluate(() => (window as any).__speicherbuch.summe());
      if (Math.abs(s - alt) > MIB || offen.size || zuletzt > seit) { alt = s; seit = Date.now(); }
      if (Date.now() - zeile > 60_000) { zeile = Date.now(); melde(`${mib(s).trim()} MiB, ${glb.size} GLB, offen: ${[...offen].map((a: any) => a.url().replace(server.ursprung, '').slice(0, 80)).join(' ') || 'nichts'}`); }
      await new Promise(r => setTimeout(r, 1000));
    }
    melde(`${halt}: ruhig`);
    { // Erst jetzt groß: Renderziele hängen am Fenster, das Laden geht klein schneller.
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: Number(w.breite), height: Number(w.hoehe), deviceScaleFactor: Number(w.dpr), mobile: false });
      await seite.evaluate(() => new Promise<void>(ok => { let n = 0; const f = () => (++n > 3 ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    }
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    await seite.evaluate(`(${benenne.toString()})()`);
    const eintraege: Eintrag[] = await seite.evaluate(() => (window as any).__speicherbuch.liste());
    const kopien: { byte: number; art: string; was: string }[] = await seite.evaluate(() => (window as any).__speicherbuch.kopien());
    const netze: Record<string, number> = await seite.evaluate(`(${geometrien.toString()})()`);
    const heap = await cdp.send('Runtime.getHeapUsage'), rss = await prozessspeicher(sys);
    const richte = (was?: string) => (was ? namen.get(was) ?? was.replace(server.ursprung + '/', '') : undefined);
    for (const e of eintraege) e.was = richte(e.was);
    for (const k of kopien) k.was = richte(k.was)!;
    const unbekannt = await seite.evaluate(() => (window as any).__speicherbuch.unbekannt());
    // Zwei Läufe sind nur vergleichbar, wenn beide dasselbe zeigen. Eine geladene Datei ohne Bild auf der Karte ist verdächtig.
    const aufKarte = new Set(eintraege.map(e => (e.was ?? '').replace(/#.*/, ''))), mitBild = new Set([...namen.values()].map(n => n.replace(/#.*/, '')));
    const ohneBild = [...glb].filter(g => mitBild.has(g) && !aufKarte.has(g)).sort();
    melde(`${glb.size} GLB geladen; mit Bildern, aber keinem auf der Karte: ${ohneBild.join(', ') || 'keine'}`);
    for (const [t, n] of warnungen) melde(`WARNUNG ${n}× ${t}`);
    const b = { fall, halt, glb: [...glb].sort(), ohneBild, verlauf: [...verlauf], halter: [] as [string, number, number][], eintraege, kopien, netze, heap, rss, unbekannt };
    ergebnis.push(b); zeige(b);
    const ablegen = () => { mkdirSync(`.cache/speicher/${w.name}`, { recursive: true }); writeFileSync(`.cache/speicher/${w.name}/${fall}.json`, JSON.stringify(ergebnis)); };
    ablegen(); // Vor dem Abbild: Es braucht selbst mehrere GB und kann scheitern.
    if (w.halter) {
      clearInterval(uhr); const h = await pufferhalter(cdp); b.halter = h.puffer; ablegen();
      console.log(['-- Wer hält Puffer im Arbeitsspeicher', ...h.puffer.slice(0, 40).map(([k, s, n]) => `${mib(s)}  ${n}×  ${k}`)].join('\n'));
      console.log(['-- Listen im JS-Heap nach Halter', ...h.listen.map(([k, s, n]) => `${mib(s)}  ${n}×  ${k}`)].join('\n'));
      console.log(['-- JS-Heap nach Art', ...h.heap.slice(0, 25).map(([k, s, n]) => `${mib(s)}  ${n}×  ${k}`)].join('\n'));
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 200, deviceScaleFactor: 1, mobile: false });
  }
  clearInterval(uhr); await browser.close(); await server.schliesse();
}
type Bilanz = { fall: string; halt: string; glb: string[]; ohneBild: string[]; verlauf: Probe[]; halter: [string, number, number][]; eintraege: Eintrag[]; kopien: { byte: number; art: string; was: string }[]; netze: Record<string, number>; heap: Record<string, number>; rss: Record<string, number>; unbekannt: number };
function gruppen<T>(liste: T[], von: (x: T) => string, byte: (x: T) => number): [string, number, number][] {
  const je = new Map<string, [number, number]>();
  for (const x of liste) { const k = von(x), v = je.get(k) ?? [0, 0]; je.set(k, [v[0] + byte(x), v[1] + 1]); }
  return [...je].map(([k, [b, n]]) => [k, b, n] as [string, number, number]).sort((a, b) => b[1] - a[1]);
}
const groesse = (e: Eintrag) => `${e.b}×${e.h}${(e.t ?? 1) > 1 ? '×' + e.t : ''} ${e.format}${(e.mips ?? 1) > 1 ? ` ${e.mips} Mips` : ''}${(e.proben ?? 1) > 1 ? ` ${e.proben} Proben` : ''}`;
function zeige(b: Bilanz) {
  const summe = b.eintraege.reduce((s, e) => s + e.byte, 0), z: string[] = [`\n== ${b.fall} · ${b.halt}: ${mib(summe).trim()} MiB Grafikspeicher gezählt, ${b.eintraege.length} Objekte${b.unbekannt ? `, ${b.unbekannt} Aufrufe mit unbekanntem Format` : ''}`];
  for (const [k, s, n] of gruppen(b.eintraege, e => e.art, e => e.byte)) z.push(`${mib(s)} MiB  ${k} (${n})`);
  z.push('-- Texturen nach Herkunft');
  const sorte = (e: Eintrag) => { const n = e.was ?? 'ohne Herkunft'; return /^(bauten|figuren|creatures|props)/.test(n) ? n.replace(/#.*/, '') : n.replace(/-\d+(-fern|-mittel)?/, '-*$1').replace(/-(farbe|normal)\.webp/, '-{farbe,normal}').replace(/material\/baum-.*-fern/, 'material/baum-*-fern'); };
  for (const [k, s, n] of gruppen(b.eintraege.filter(e => e.art === 'Textur'), sorte, e => e.byte).slice(0, 40)) z.push(`${mib(s)}  ${k} (${n})`);
  z.push('-- Größte Texturen und Ziele');
  for (const e of b.eintraege.filter(e => e.art !== 'Puffer').sort((a, c) => c.byte - a.byte).slice(0, 45)) z.push(`${mib(e.byte)}  ${groesse(e)}  ${e.was ?? ''}  ${e.name ?? ''}`);
  z.push('-- Mehrfach dasselbe Bild');
  for (const [k, s, n] of gruppen(b.eintraege.filter(e => e.art === 'Textur' && e.was && !/^(Daten|Leinwand|Bitmap)/.test(e.was)), e => e.was!, e => e.byte).filter(x => x[2] > 1).slice(0, 25)) z.push(`${mib(s)}  ${n}×  ${k}`);
  z.push('-- Im Arbeitsspeicher gebliebene Kopien');
  for (const [k, s, n] of gruppen(b.kopien, e => e.art, e => e.byte)) z.push(`${mib(s)}  ${k} (${n})`);
  z.push('-- Geometrie im Arbeitsspeicher nach Netz');
  for (const [k, s] of Object.entries(b.netze).sort((a, c) => c[1] - a[1]).slice(0, 15)) z.push(`${mib(s)}  ${k}`);
  z.push(`-- Gemessen: JS-Heap ${mib(b.heap.usedSize).trim()} MiB, Puffer daneben ${mib(b.heap.backingStorageSize ?? 0).trim()} MiB, Prozesse ${Object.entries(b.rss).map(([k, v]) => `${k} ${mib(v).trim()}`).join(', ')} MiB`);
  const spitze = (f: (p: Probe) => number) => b.verlauf.reduce((x, p) => (f(p) > f(x) ? p : x), b.verlauf[0]);
  for (const [n, f] of [['Seitenprozess', (p: Probe) => p.seite], ['Grafikprozess', (p: Probe) => p.grafik], ['beide zusammen', (p: Probe) => p.seite + p.grafik], ['Puffer neben dem Heap', (p: Probe) => p.puffer ?? 0]] as const)
    if (b.verlauf.length) { const p = spitze(f); z.push(`-- Spitze ${n}: ${mib(f(p)).trim()} MiB nach ${p.s} s, am Ende ${mib(f(b.verlauf.at(-1)!)).trim()} MiB`); }
  console.log(z.join('\n'));
}
const faelle = positionals[0] === 'alle' ? Object.keys(FAELLE) : positionals;
if (!faelle.length || faelle.some(f => !FAELLE[f])) throw new Error('Fall nennen: ' + Object.keys(FAELLE).join(', ') + ' oder alle');
const namen = bildnamen();
for (const f of faelle) await lauf(f, namen);
