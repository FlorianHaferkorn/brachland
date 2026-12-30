/**
 * BRACHLAND — Verfahren „Ort für Ort“ (D459): ein Aufruf je Schritt, Abnahme als bestanden / nicht bestanden.
 *
 *   npx tsx tools/ortverfahren.ts welt [--plan]    fehlende Zielorte exportieren, geändertes Licht backen
 *   npx tsx tools/ortverfahren.ts inventar [--json] [--pruefe]  belegte und offene Orte nach Region
 *   npx tsx tools/ortverfahren.ts <ort> plan [Dxxx] [kamera]     alle Schritte mit ausgefüllten Befehlen
 *   npx tsx tools/ortverfahren.ts <ort> schritt <n> [Dxxx]       ein Schritt
 *   npx tsx tools/ortverfahren.ts <ort> pruefe                   Akte gegen das Schema, Bauteile, Quellen
 *   npx tsx tools/ortverfahren.ts <ort> hausdaten <Index> […]    kurze Quellenübersicht für ein oder mehrere Häuser
 *   npx tsx tools/ortverfahren.ts <ort> strassenprobe <OSM-Weg> <Radius-m> <Anzahl>
 *   npx tsx tools/ortverfahren.ts <ort> zielwerte                Messwerte des Zielbilds, Regelbereich
 *   npx tsx tools/ortverfahren.ts <ort> adresse [kamera]         Kamera, Bildwinkel, Absetzpunkt, Sonnenstand, Stimmung
 *   npx tsx tools/ortverfahren.ts <ort> abnahme <spielbild>      Spielbild gegen Zielbild, Toleranzen der Akte
 *   npx tsx tools/ortverfahren.ts <ort> bildrate <bildrate.txt>  Ausgabe von tools/mess/bildrate.mjs beurteilen
 *   npx tsx tools/ortverfahren.ts <ort> budget                   Dateigrösse der exportierten Szene
 *
 * Kurzform: `make ort ORT=<ort> [SCHRITT=<n>] [D=Dxxx]`. Ablauf, Regeln und Eskalation: `docs/VERFAHREN_ORT.md`.
 * Akten liegen unter `tools/ort/<ort>.json`. Ende mit Code 1, wenn eine Abnahme nicht bestanden ist.
 *
 * In der Cloud geprüft: plan, schritt, pruefe, zielwerte, adresse, abnahme (an eingecheckten Bildern), bildrate (an
 * Textproben). Die Befehle der Schritte 4, 6, 7 und 8 selbst brauchen den M1 (GPU, Scans, Blender-Szene) und sind
 * aus D445–D450 zusammengesetzt, dort aber in dieser Form nicht am Stück gelaufen.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ortinventar } from './ortinventar.js';
import { ortsnetze } from './ortsnetze.js';
import { hausdaten, strassenprobe } from './hausdaten.js';
import { z } from 'zod';
import { MILBINGER_TAGESLICHT, MILBINGER_WOLKENLICHT } from '../src/world/milbingerlicht.js';
import {
  Akte, abnahme, abnahmeTabelle, adresse, bildratenUrteil, budgetUrteil, leseBildrate, regelpruefung, ortsexport, schritte, sonnenstand,
  sonnenstandImQuelltext, stimmungsVorlage, zeige, type Messwerte, type Schritt,
} from './ortlogik.js';

function ladeAkte(ort: string): Akte {
  const pfad = join('tools', 'ort', `${ort}.json`);
  if (!existsSync(pfad)) throw new Error(`Keine Akte ${pfad} — Vorlage: tools/ort/felsmulde.json`);
  return Akte.parse(JSON.parse(readFileSync(pfad, 'utf8')));
}

function messe(bilder: string[]): Messwerte[] {
  for (const b of bilder) if (!existsSync(b)) throw new Error(`Bild fehlt: ${b}`);
  const roh = JSON.parse(execFileSync('python3', ['tools/mess/messwerte.py', '--json', ...bilder], { encoding: 'utf8' })) as Record<string, Messwerte>;
  return bilder.map(b => roh[b]);
}

function drucke(s: Schritt) {
  console.log(`\n## Schritt ${s.nr} — ${s.titel}   [${s.wo === 'm1' ? 'nur am M1' : 'Cloud oder M1'} · ${s.wer === 'guenstig' ? 'günstiges Modell' : 'RÜCKGABE an stärkeres Modell / Flo'}]`);
  console.log(`Zweck: ${s.zweck}`);
  console.log('Befehle:'); for (const b of s.befehle) console.log(`  ${b}`);
  console.log(`Ausgabe: ${s.ausgabe}`);
  console.log(`Abnahme: ${s.abnahme}`);
  console.log('Bei Verfehlen (höchstens diese zwei, dann stoppen und melden):'); s.beiVerfehlen.forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
}

function bauregister(pfad: string) {
  return z.object({ bauwerke: z.array(z.object({
    name: z.string(), ortlicht: z.string().regex(/^[0-9a-f]{16}$/).optional(), rueckstrahl: z.string().regex(/^[0-9a-f]{16}$/).optional(),
    dateien: z.array(z.string().regex(/^[a-z0-9-]+$/)),
  })) }).parse(JSON.parse(readFileSync(pfad, 'utf8')));
}

const lichtordner = join('public', 'ortlicht');
function gemeinsamerExport(a: Akte) {
  const auftrag = ortsexport(a);
  const teile = auftrag?.[3].split(',') ?? [];
  return teile.includes('boden') && teile.includes('bauten') ? auftrag : null;
}

function regional(a: Akte) {
  return a.laufzeit && a.bauteile.some(t => t.weg === 'engine') && !gemeinsamerExport(a);
}

const hash = (pfad: string) => createHash('sha256').update(readFileSync(pfad)).digest('hex');
function lokalesLicht(akte: Akte, nurPlan: boolean) {
  const zustand = ortsnetze(akte, nurPlan);
  const pfad = join('.cache', 'ortkette', akte.id, 'ortsnetze');
  const licht = join(pfad, akte.id + '-ortlicht.bin');
  const stand = join(pfad, 'lichtstand.txt');
  const netze = ['bauten', 'boden'].map(t => join(pfad, akte.id + '-' + t + '.glb'));
  const signatur = (sha: string) => [hash('tools/ortlicht.ts'), hash('tools/ortlogik.ts'), JSON.stringify(akte.sonne),
    ...netze.map(hash), sha].join(' ');
  const lies = (p: string) => {
    const daten = readFileSync(p);
    return { daten, sha: createHash('sha256').update(daten).digest('hex') };
  };
  let zwischen: string | undefined;
  let feld = zustand !== 'geplant' && existsSync(licht) ? lies(licht) : undefined;
  if (feld && existsSync(stand) && readFileSync(stand, 'utf8') === signatur(feld.sha)) {
    console.log(akte.id, '– lokales Licht aktuell');
  } else {
    console.log(akte.id, '– lokales Licht backen und veröffentlichen');
    if (nurPlan) return;
    zwischen = licht + '.' + process.pid;
    execFileSync(process.execPath, ['--import', 'tsx', 'tools/ortlicht.ts', akte.id, ...netze, zwischen], { stdio: 'inherit' });
    feld = lies(zwischen);
  }
  const { daten } = feld;
  const kopf = new Float32Array(daten.buffer, daten.byteOffset, 11);
  const [format, nx, ny, nz] = kopf;
  if (format !== 565 || !kopf.every(Number.isFinite) || !(kopf[7] > 0) ||
      ![nx, ny, nz].every(n => Number.isInteger(n) && n > 0) || daten.length !== kopf.byteLength + nx * ny * nz * 8)
    throw Error('Ungültiges Ortslicht ' + licht);
  if (zwischen) {
    renameSync(zwischen, licht);
    writeFileSync(stand, signatur(feld.sha));
  }
  return feld;
}

function pruefeBudget(a: Akte, einzeln = true, lichtbytes?: number) {
  let ok = true;
  // Die Akte nennt die erwarteten Dateien. Das Register enthält zusätzlich auch optionale
  // Varianten und Hilfsnetze, die mit der Szene ausgeliefert werden und zum Budget gehören.
  const register = bauregister(join('public', a.spiel.ordner, 'register.json'));
  const gruppe = a.laufzeit?.modellgruppe ?? (a.laufzeit ? undefined : a.id);
  const bauwerk = register.bauwerke.find(b => b.name === gruppe);
  if (!gruppe) console.log('Engine-Szene mit regional geteilten Assets. Gemessen werden nur exklusive Dateien des Orts.');
  if (gruppe && !bauwerk) throw new Error(`Ort ${a.id} fehlt im Bauregister.`);
  const dateien = new Set([...a.bauteile.flatMap(b => b.datei ? [b.datei] : []),
    ...(bauwerk?.dateien ?? []).map(teil => `${gruppe}-${teil}.glb`)]);
  if (bauwerk?.ortlicht) dateien.add(`${gruppe}-ortlicht.bin`);
  if (bauwerk?.rueckstrahl) dateien.add(`${gruppe}-rueckstrahl.bin`);
  let summe = 0;
  function zaehle(p: string, groesse?: number) {
    if (groesse === undefined && !existsSync(p)) { ok = false; console.log(`FEHLT ${p}`); return; }
    const g = groesse ?? statSync(p).size;
    summe += g;
    if (einzeln) console.log(`${(g / 1048576).toFixed(2).padStart(7)} MiB  ${p}`);
  }
  for (const d of dateien) zaehle(join('public', a.spiel.ordner, d));
  if (regional(a)) zaehle(join(lichtordner, a.id + '.bin'), lichtbytes);
  const u = budgetUrteil(summe, a.abnahme.budget.dateienMB);
  console.log(`Summe ${u.mb.toFixed(1)} MiB, Grenze ${a.abnahme.budget.dateienMB} MiB`);
  ok = ok && u.bestanden;
  console.log(ok ? 'BUDGET BESTANDEN' : 'BUDGET NICHT BESTANDEN');
  return ok;
}

const [ort, befehl = 'plan', ...rest] = process.argv.slice(2);
if (!ort) { console.error('Aufruf: npx tsx tools/ortverfahren.ts <ort> plan|schritt|pruefe|hausdaten|strassenprobe|zielwerte|adresse|abnahme|bildrate|budget …'); process.exit(2); }
if (ort === 'welt') {
  if (process.argv.slice(3).some(s => s !== '--plan')) throw Error('welt [--plan]');
  const nurPlan = process.argv.includes('--plan');
  const felder: { id: string; region: string; x: number; y: number; z: number; version: string }[] = [];
  const ausgaben = new Map<string, Buffer>();
  let offen = false;
  let bestanden = true;
  for (const datei of readdirSync('tools/ort').filter(d => d.endsWith('.json')).sort()) {
    const akte = ladeAkte(datei.slice(0, -5));
    if (datei !== akte.id + '.json') throw Error('Ortskennung passt nicht zur Akte ' + datei);
    const auftrag = gemeinsamerExport(akte);
    if (!auftrag) {
      if (regional(akte)) {
        const feld = lokalesLicht(akte, nurPlan);
        if (!feld) { offen = true; continue; }
        const { daten, sha } = feld;
        if (!nurPlan && !pruefeBudget(akte, false, daten.length)) bestanden = false;
        const { id, region, ursprung: { x, z }, h0: y } = akte;
        felder.push({ id, region, x, y, z, version: sha.slice(0, 16) });
        ausgaben.set(id + '.bin', daten);
      } else console.log(akte.id, '– kein gemeinsamer Export von Bauten und Boden');
      continue;
    }
    const ziel = auftrag[4];
    const register = join(ziel, 'register.json');
    const eintrag = () => existsSync(register) ? bauregister(register).bauwerke.find(b => b.name === akte.id) : undefined;
    const teile = ['bauten', 'boden'];
    const netze = teile.map(t => join(ziel, akte.id + '-' + t + '.glb'));
    const licht = join(ziel, akte.id + '-ortlicht.bin');
    const fertig = () => existsSync(licht) && hash(licht).slice(0, 16) === eintrag()?.ortlicht;
    const schluessel = () => {
      const gruppe = eintrag();
      const pflanzen = ['pflanzen', 'bueschel'].filter(t => gruppe?.dateien.includes(t))
        .map(t => join(ziel, akte.id + '-' + t + '.glb')).filter(p => existsSync(p));
      return [hash('tools/ortlicht.ts'), hash('tools/ortlogik.ts'), JSON.stringify(akte.sonne),
        ...netze.map(hash), hash('tools/pflanzenlicht.ts'), ...pflanzen.map(hash), hash(licht)].join(' ');
    };
    const cache = join('.cache', 'ortkette', akte.id, 'lichtstand.txt');
    const bestand = eintrag();
    const vorhanden = netze.every(p => existsSync(p)) && teile.every(t => bestand?.dateien.includes(t));
    if (vorhanden && fertig() && existsSync(cache) && readFileSync(cache, 'utf8') === schluessel()) {
      console.log(akte.id, '– Licht aktuell');
      if (!nurPlan && !pruefeBudget(akte, false)) bestanden = false;
      continue;
    }
    console.log(akte.id, vorhanden ? '– Ortslicht backen' : '– Szene mit Licht exportieren');
    if (nurPlan) continue;
    const args = vorhanden ? ['-', akte.id, '-', 'ortlicht', ziel] : auftrag;
    execFileSync('bash', ['tools/ortkette.sh', ...args], { stdio: 'inherit' });
    if (!fertig()) throw Error(akte.id + ': Lichtdatei passt nicht zum Register');
    mkdirSync(join('.cache', 'ortkette', akte.id), { recursive: true });
    writeFileSync(cache, schluessel());
    if (!pruefeBudget(akte, false)) bestanden = false;
  }
  // Erst alle Budgets und Prüfsummen prüfen. Das Register folgt den vollständigen Feldern.
  if (!offen) {
    felder.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    ausgaben.set('register.json', Buffer.from(JSON.stringify({ felder }, null, 2) + '\n'));
  }
  if (bestanden) for (const [name, daten] of ausgaben) {
    const ziel = join(lichtordner, name);
    if (existsSync(ziel) && readFileSync(ziel).equals(daten)) continue;
    console.log(ziel, '– veröffentlichen');
    if (nurPlan) continue;
    mkdirSync(lichtordner, { recursive: true });
    const zwischen = ziel + '.' + process.pid;
    writeFileSync(zwischen, daten, { flag: 'wx' });
    renameSync(zwischen, ziel);
  }
  process.exit(bestanden ? 0 : 1);
}
if (ort === 'inventar') {
  const schalter = process.argv.slice(3);
  if (schalter.some(s => !['--json', '--pruefe'].includes(s))) throw new Error('inventar [--json] [--pruefe]');
  const inventar = ortinventar();
  let ausgabe: string;
  if (schalter.includes('--json')) ausgabe = JSON.stringify(inventar, null, 2);
  else {
    const zeilen: string[] = [];
    for (const region of inventar) {
      zeilen.push(`\n${region.name} (${region.region}), ${region.orte.length} Orts- und Flächenziele`);
      for (const o of region.orte) {
        const kamera = o.kameras.join(', ') || '—';
        zeilen.push(`${o.id} · ${o.name} | Akte ${o.akte ?? '—'} | Bild ${o.zielbild ?? '—'} | Kamera ${kamera} | Freigabe ${o.freigabe ?? '—'} | ${o.offen.join(', ') || 'Grundlagen belegt'}`);
      }
    }
    ausgabe = zeilen.join('\n');
  }
  await new Promise<void>(fertig => process.stdout.write(ausgabe + '\n', () => fertig()));
  process.exit(schalter.includes('--pruefe') && inventar.some(r => !r.orte.length || r.orte.some(o => o.offen.length)) ? 1 : 0);
}
const a = ladeAkte(ort);
let ok = true;

if (befehl === 'auftrag') {
  const args=ortsexport(a);
  if (!args || args.some(s=>s.includes('\n'))) throw Error('Kein Exportauftrag für '+ort);
  console.log(args.join('\n'));
} else if (befehl === 'hausdaten') {
  console.log(JSON.stringify(hausdaten(a.region, rest)));
} else if (befehl === 'strassenprobe') {
  console.log(JSON.stringify(strassenprobe(a.region, rest[0], rest[1], rest[2])));
} else if (befehl === 'plan') {
  console.log(`# Verfahren Ort für Ort — ${a.name} (${a.id}), Zielbild ${a.zielbild.freigabe ?? '(Studie, Freigabe offen)'}, Runde ${rest[0] ?? 'Dxxx'}`);
  schritte(a, rest[0], rest[1]).forEach(drucke);
} else if (befehl === 'schritt') {
  const s = schritte(a, rest[1], rest[2]).find(x => x.nr === Number(rest[0]));
  if (!s) throw new Error(`Schritt ${rest[0]} gibt es nicht (1–10)`);
  drucke(s);
} else if (befehl === 'pruefe') {
  console.log(`Ort ${a.name} (${a.id}), Region ${a.region}, Ursprung ${a.ursprung.x}/${a.ursprung.z}, h0 ${a.h0.toFixed(2)} m`);
  console.log(`Zielbild: ${a.zielbild.werkzeug} Modus ${a.zielbild.modus}, ${a.zielbild.freigabe ? 'freigegeben mit ' + a.zielbild.freigabe : 'Studie, Freigabe offen'}, Bild ${a.zielbild.bild}`);
  const ledger = readFileSync('docs/_INDEX.md', 'utf8');
  if (!a.zielbild.freigabe) { ok = false; console.log('Zielbildstudie liegt zur Freigabe vor.'); }
  else if (!new RegExp(`^\\| ${a.zielbild.freigabe} \\|`, 'm').test(ledger)) { ok = false; console.log(`FEHLER: Freigabe ${a.zielbild.freigabe} steht nicht im Ledger (docs/_INDEX.md Tabelle B)`); }
  if (!existsSync(a.zielbild.bild)) { ok = false; console.log(`FEHLER: Zielbild ${a.zielbild.bild} fehlt`); }
  for (const b of a.bauteile) {
    console.log(`  Bauteil ${b.id.padEnd(10)} ${b.art.padEnd(9)} über ${b.weg}${b.datei ? ' → ' + b.datei : ''}`);
    if (b.weg === 'hand') { ok = false; console.log('    FEHLER: Weg `hand` — dafür gibt es kein Werkzeug, Rückgabe an ein stärkeres Modell'); }
    if (b.weg === 'engine') console.log('    Hinweis: Engine-Bauteil, wird in diesem Verfahren nicht übertragen' + (b.hinweis ? ` (${b.hinweis})` : ''));
  }
  for (const q of a.quellen) console.log(`  Quelle ${q.name}: ${q.lizenz} — ${q.imSpiel ? 'im Spiel erlaubt' : 'NUR Zielbild, nicht ins Spiel (ADR-0021)'}`);
  console.log(ok ? 'AKTE GÜLTIG' : 'AKTE NICHT GÜLTIG');
} else if (befehl === 'zielwerte') {
  const [z] = messe([a.zielbild.bild]);
  console.log('| Grösse | Zielbild | Regelbereich | im Bereich |\n|---|---|---|---|');
  for (const r of regelpruefung(z)) console.log(`| ${r.name} | ${zeige(r.groesse, r.wert)} | ${zeige(r.groesse, r.von)} … ${zeige(r.groesse, r.bis)} | ${r.drin ? 'ja' : 'NEIN — melden, nicht ändern'} |`);
  console.log(`| Sättigung | ${zeige('saett', z.saett)} | — | — |\n| Himmel (Flutfüllung) | ${zeige('himmel', z.himmel)} | — | — |`);
  console.log('ZIELWERTE GEMESSEN');
} else if (befehl === 'adresse') {
  const k = a.kameras.find(x => x.name === rest[0]) ?? a.kameras[0];
  const adr = adresse(a, k);
  console.log(`Kamera ${k.name}: kamera=${adr.kamera}  fov=${adr.fov}  absetzen=${adr.absetzen}`);
  console.log(`Adresszusatz vorher:  ${adr.zusatz(a.spiel.schalterVorher)}`);
  console.log(`Adresszusatz nachher: ${adr.zusatz(a.spiel.schalterNachher)}`);
  const soll = sonnenstand(a.sonne.azimut, a.sonne.hoehe);
  console.log(`Sonne Azimut ${a.sonne.azimut}°, Höhe ${a.sonne.hoehe}° → sonnenstand [${soll.map(n => n.toFixed(1)).join(', ')}]`);
  const ortslicht = a.sonne.ortslicht;
  const ist = ortslicht
    ? (ortslicht === 'wolken' ? MILBINGER_WOLKENLICHT : MILBINGER_TAGESLICHT).sonnenstand.clone().normalize().multiplyScalar(100).toArray()
    : sonnenstandImQuelltext(readFileSync('src/world/stimmung.ts', 'utf8'), a.spiel.stimmung);
  if (a.hausbau) {
    const zeit=Number(new URLSearchParams(a.spiel.bildschalter?.join('&')).get('zeit'));
    const {himmelslicht}=await import('../src/world/sonnenlauf.js');
    const v=himmelslicht(zeit).stand;
    const cos=soll.reduce((s,n,i)=>s+n*v[i],0)/(100*Math.hypot(...v));
    console.log('Sonnenbahn Tag 0 bei zeit='+zeit+', Winkelabstand '+(Math.acos(cos)*180/Math.PI).toFixed(6)+'°');
  } else if (!ist) { ok = false; console.log(`STIMMUNG FEHLT: \`${a.spiel.stimmung}\` steht nicht in src/world/stimmung.ts. Diesen Block unverändert einfügen:\n\n${stimmungsVorlage(a)}\n`); }
  else if (ist.some((n, i) => Math.abs(n - soll[i]) > 0.5)) { ok = false; console.log(`STIMMUNG WEICHT AB: \`${a.spiel.stimmung}\` hat sonnenstand [${ist.join(', ')}] — nicht überschreiben, melden.`); }
  else console.log('STIMMUNG PASST');
} else if (befehl === 'abnahme') {
  if (!rest[0]) throw new Error('Aufruf: … abnahme <spielbild.png>');
  const [z, s] = messe([a.zielbild.bild, rest[0]]);
  const urteil = abnahme(z, s, a.abnahme.toleranz);
  console.log(abnahmeTabelle(urteil));
  ok = urteil.bestanden;
} else if (befehl === 'bildrate') {
  if (!rest[0]) throw new Error('Aufruf: … bildrate <bildrate.txt>');
  const u = bildratenUrteil(leseBildrate(readFileSync(rest[0], 'utf8')), a.abnahme.bildrate.min, a.abnahme.budget);
  for (const m of u.meldungen) console.log(m);
  console.log(`Engpass: ${u.engpass}`);
  console.log(u.bestanden ? 'BILDRATE BESTANDEN' : 'BILDRATE NICHT BESTANDEN');
  ok = u.bestanden;
} else if (befehl === 'budget') {
  ok = pruefeBudget(a);
} else throw new Error(`Unbekannter Befehl ${befehl}`);

process.exit(ok ? 0 : 1);
