/**
 * Verfahren „Ort für Ort“ (D459): die Rechnung hinter `tools/ortverfahren.ts`.
 * Festgehalten wird, was am M1 gemessen und im Ledger belegt ist — die Akte Felsmulde muss die Adresse aus D445
 * ergeben, und die Abnahme muss an den Messwerten aus D445–D448 so urteilen, wie A-46 es beschreibt
 * (Helligkeit und Sättigung treffen, die Schatten nicht).
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ortinventar } from '../tools/ortinventar.js';
import {
  Akte, abnahme, abnahmeTabelle, adresse, bildratenUrteil, bildwinkel, budgetUrteil, kurz, leseBildrate, regelpruefung,
  schritte, sonnenstand, sonnenstandImQuelltext, stimmungsVorlage, weltpunkt, type Messwerte,
} from '../tools/ortlogik.js';

const fels = Akte.parse(JSON.parse(readFileSync('tools/ort/felsmulde.json', 'utf8')));
// Die Lichtdatei muss zur veröffentlichten Version und zum Raster des Laders passen.
const verzeichnis = join('public', fels.spiel.ordner);
const licht = readFileSync(join(verzeichnis, 'felsmulde-ortlicht.bin'));
const register = JSON.parse(readFileSync(join(verzeichnis, 'register.json'), 'utf8'));
assert.equal(register.bauwerke.find((b: { name: string }) => b.name === fels.id)?.ortlicht,
  createHash('sha256').update(licht).digest('hex').slice(0, 16));
const [version, nx, ny, nz] = new Float32Array(licht.buffer, licht.byteOffset, 11);
const feldgroesse = nx * ny * nz * 4;
assert.equal(version, 565);
assert.equal(licht.length, 44 + 2 * feldgroesse);
const himmel = licht.subarray(44, 44 + feldgroesse);
assert.ok(himmel.some((v, i) => i % 4 === 3 && v < 100), 'Himmel ist teilweise abgeschattet');
assert.ok(himmel.some((v, i) => i % 4 === 3 && v === 255), 'Freier Himmel ist vorhanden');
assert.ok(himmel.some((v, i) => i % 4 !== 3 && v > 0), 'Himmelslicht wird reflektiert');
const ruecklicht = licht.subarray(44 + feldgroesse);
assert.ok(ruecklicht.some((v,i) => i % 4 !== 3 && v > 0), 'Sonnenlicht wird reflektiert');
assert.ok(ruecklicht.some((v,i) => i % 4 === 3 && v > 128), 'Kronen mindern den Sonnendurchlass');
assert.ok(ruecklicht.some((v,i) => i % 4 === 3 && v === 0), 'Außerhalb der Kronen bleibt die Sonne frei');
const nah = (a: number, b: number, eps: number, text: string) => assert.ok(Math.abs(a - b) <= eps, `${text}: ${a} statt ${b}`);

// Kamera: D445 `?kamera=-811,455.01,597.8,-795,455.56,601.0&fov=45.75`, Figur `?absetzen=-814,597.2,-101`
const adr = adresse(fels, fels.kameras[0]);
assert.equal(adr.kamera, '-811,455.01,597.8,-795,455.56,601');
assert.equal(adr.fov, '45.75');
const [ax, az, ag] = adr.absetzen.split(',').map(Number);
nah(ax, -814, 0.15, 'Absetzpunkt x'); nah(az, 597.2, 0.15, 'Absetzpunkt z'); nah(ag, -101, 0.5, 'Blick');
assert.equal(adr.zusatz(['echt=1', 'lookfels=1']), '&stimmung=zielbildfels&echt=1&lookfels=1&kamera=-811,455.01,597.8,-795,455.56,601&fov=45.75');
assert.deepEqual(weltpunkt(fels, [0, 0, 0]).map(n => Number(n.toFixed(2))), [-800, 453.11, 600]);
nah(bildwinkel(24), 45.75, 0.01, 'Bildwinkel 24 mm');
assert.equal(kurz(-0.001), '0'); assert.equal(kurz(601.0), '601'); assert.equal(kurz(455.0119), '455.01');
assert.throws(() => adresse(fels, { ...fels.kameras[0], blick: [-11.0, 2.2, 5] }), /übereinander/);

// Sonne: `STIMMUNG.zielbildfels.sonnenstand = [-22.0, 41.5, 88.3]` (Azimut 194°, Höhe 24,5°), `zielbild` = 42°/13°
const s = sonnenstand(194, 24.5);
nah(s[0], -22.0, 0.05, 'Sonne x'); nah(s[1], 41.5, 0.05, 'Sonne y'); nah(s[2], 88.3, 0.05, 'Sonne z');
const s2 = sonnenstand(42, 13);
nah(s2[0], 65.2, 0.05, 'zielbild x'); nah(s2[1], 22.5, 0.05, 'zielbild y'); nah(s2[2], -72.4, 0.05, 'zielbild z');
const quelltext = readFileSync('src/world/stimmung.ts', 'utf8');
const ist = sonnenstandImQuelltext(quelltext, fels.spiel.stimmung);
assert.ok(ist, 'Messstimmung der Felsmulde steht im Quelltext');
ist!.forEach((n, i) => nah(n, s[i], 0.5, 'Stimmung passt zur Akte'));
assert.equal(sonnenstandImQuelltext(quelltext, 'gibtesnicht'), null);
assert.match(stimmungsVorlage(fels), /STIMMUNG\.zielbildfels = \{\n {2}\.\.\.STIMMUNG\.zielbild,\n {2}sonnenstand: \[-22\.0, 41\.5, 88\.3\] as const,\n\};/);

// Abnahme an den Werten des Ledgers (Protokoll der Akte)
const voll = (w: Partial<Messwerte>): Messwerte => ({ mittel: 0, unter02: 0, ueber07: 0, rb_licht: 0, rb_schatten: 0, saett: 0, himmel: 0, ...w });
const ziel = voll(fels.protokoll[0].werte);
const tol = fels.abnahme.toleranz;
const selbst = abnahme(ziel, ziel, tol);
assert.ok(selbst.bestanden, 'das Zielbild besteht gegen sich selbst');
const vorher = abnahme(ziel, voll(fels.protokoll[1].werte), tol);            // D445: zu hell, zu wenig Farbe, zu viel Himmel
assert.ok(!vorher.bestanden);
assert.deepEqual(vorher.zeilen.filter(z => !z.bestanden).map(z => z.groesse), ['mittel', 'saett', 'himmel']);
const d448 = abnahme(ziel, voll({ ...fels.protokoll[3].werte, rb_licht: ziel.rb_licht, rb_schatten: ziel.rb_schatten }), tol);
assert.ok(!d448.bestanden, 'A-46: die übertragene Felsmulde besteht die Abnahme noch nicht');
assert.deepEqual(d448.zeilen.filter(z => !z.bestanden).map(z => z.groesse), ['mittel', 'unter02', 'ueber07']);
assert.match(d448.zeilen.find(z => z.groesse === 'unter02')!.hebel, /Fülllicht/);
assert.match(abnahmeTabelle(d448), /ABNAHME: NICHT BESTANDEN$/);
assert.match(abnahmeTabelle(selbst), /ABNAHME: BESTANDEN$/);
assert.ok(!abnahme(ziel, { ...ziel, magenta: 0.05 }, tol).bestanden, 'Magenta = fehlende Textur');
assert.ok(abnahme(ziel, { ...ziel, mittel: 0.01 }, tol).leer, 'schwarzes Bild wird erkannt');
// Grenze: genau auf der Toleranz besteht, knapp darüber nicht
assert.ok(abnahme(ziel, { ...ziel, mittel: ziel.mittel + tol.mittel }, tol).bestanden);
assert.ok(!abnahme(ziel, { ...ziel, mittel: ziel.mittel + tol.mittel + 0.001 }, tol).bestanden);
// Das freigegebene Zielbild liegt im Regelbereich (REFERENZ_SPIELE Regeln 1 und 3)
assert.ok(regelpruefung(ziel).every(r => r.drin), 'Zielbild Felsmulde im Regelbereich');
assert.ok(!regelpruefung({ ...ziel, mittel: 0.5 }).every(r => r.drin));

// Bildrate: Ausgabeformat von tools/mess/bildrate.mjs, Urteil und Engpass nach D450
const zeile = (n: string, b: number, d: number, a: number) => `${n.padEnd(24)} ${String(b).padStart(3)} B/s  ${d.toFixed(2).padStart(6)} Mio. Dreiecke  ${String(a).padStart(5)} Aufrufe`;
const gelesen = leseBildrate([zeile('voll', 13, 23, 10794), 'Rauschen', zeile('ohnebauwerke', 27, 2.1, 600), zeile('halb', 17, 23, 10794)].join('\n'));
assert.deepEqual(gelesen[0], { name: 'voll', bps: 13, dreieckeMio: 23, aufrufe: 10794 });
assert.equal(gelesen.length, 3);
const b = fels.abnahme.budget;
const d448rate = bildratenUrteil(gelesen, 30, b);                              // D448: Geometrie, zu viele Aufrufe, Welt allein auch unter 30
assert.ok(!d448rate.bestanden); assert.equal(d448rate.engpass, 'welt');
const geo = bildratenUrteil(leseBildrate([zeile('voll', 13, 23, 10794), zeile('ohnebauwerke', 40, 2.1, 600), zeile('halb', 17, 23, 10794)].join('\n')), 30, b);
assert.equal(geo.engpass, 'geometrie');
assert.ok(geo.meldungen.some(m => /Nachstellschritt A/.test(m)) && geo.meldungen.some(m => /Nachstellschritt B/.test(m)));
const pix = bildratenUrteil(leseBildrate([zeile('voll', 19, 3.2, 400), zeile('ohnebauwerke', 40, 2.1, 300), zeile('halb', 29, 3.2, 400)].join('\n')), 30, b);
assert.equal(pix.engpass, 'pixel');
assert.ok(bildratenUrteil(leseBildrate(zeile('voll', 31, 3.2, 400)), 30, b).bestanden);
assert.ok(!bildratenUrteil([], 30, b).bestanden);
assert.ok(budgetUrteil(55 * 1048576, 60).bestanden); assert.ok(!budgetUrteil(104 * 1048576, 60).bestanden);

// Schrittliste: zehn Schritte, genau der Look-Durchgang geht zurück, jeder Schritt hat höchstens zwei Nachstellschritte
const liste = schritte(fels, 'D999');
assert.deepEqual(liste.map(x => x.nr), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
assert.deepEqual(liste.filter(x => x.wer === 'stark').map(x => x.nr), [5]);
assert.deepEqual(liste.filter(x => x.wo === 'm1').map(x => x.nr), [4, 5, 6, 7, 8]);
assert.ok(liste.every(x => x.beiVerfehlen.length <= 2 && x.befehle.length > 0 && x.abnahme.length > 0));
assert.ok(liste[3].befehle.some(x => x.includes('messbild.mjs .cache/bilder/D999/vorher "-813.9,597.2,-101" "&stimmung=zielbildfels&echt=1&kamera=')));
assert.deepEqual(liste[5].befehle, [
  'tools/ortkette.sh .cache/blender/felsmulde/szene4.blend felsmulde .cache/blender/felsmulde/terrain.json pruefen,bauten,boden,pflanzen,bergruecken,bueschel,schatten public/bauten-ziel',
  'npx tsx tools/ortverfahren.ts felsmulde budget',
]);
assert.ok(liste.every(x => x.befehle.every(c => !c.includes('/home/'))), 'Befehle nur mit relativen Pfaden');
// Der Trocken-Ort hat Grün, aber kein Wasser. Bei Packfehler muss das laufende Spiel
// weiter die vorherigen Dateien lesen. Die zwei externen Werkzeuge sind hier Testdoubles.
const probe = mkdtempSync(join(tmpdir(), 'brachland-ortkette-'));
try {
  for (const ordner of ['tools', 'bin', 'public']) mkdirSync(join(probe, ordner));
  copyFileSync('tools/ortkette.sh', join(probe, 'tools/ortkette.sh'));
  const schreibe = (pfad: string, inhalt: string) => writeFileSync(join(probe, pfad), inhalt, { mode: 0o755 });
  const lies = (pfad: string) => readFileSync(join(probe, pfad), 'utf8');
  schreibe('szene.blend', '');
  schreibe('terrain.json', '{}');
  schreibe('bin/sleep', '#!/bin/sh\nexit 0');
  schreibe('bin/blender', `#!/bin/bash
while [[ $1 != -- ]]; do shift; done
printf roh > "$2/$3-bauten.glb"
printf gruen > "$2/$3-gruen.glb"
printf '{"bauwerke":[{"name":"dorf","dateien":["bauten","gruen"]}]}' > "$2/register.json"`);
  schreibe('bin/npx', `#!/bin/bash
if [[ $2 == tools/ortlicht.ts ]]; then
  [[ $3 == dorf && -s $4 && -s $5 ]] || exit 3
  cat "$4" "$5" > "$6"
  exit "$LICHTFEHLER"
fi
for f in "$@"; do
  if [[ $f == *.glb ]]; then
    [[ -f $f ]] || exit 3
    printf gepackt >> "$f"
  fi
done
exit "$PACKFEHLER"`);
  const nachbar = { name: 'nachbar', dateien: [] };
  const boden = { radius: 10 };
  const alt = { bauwerke: [nachbar, { name: 'dorf', dateien: ['bauten', 'wasser', 'boden'], boden }] };
  schreibe('public/register.json', JSON.stringify(alt));
  for (const teil of ['bauten', 'wasser', 'boden']) schreibe(`public/dorf-${teil}.glb`, 'alt');
  function backe(schritt: string, packfehler = 0, lichtfehler = 0) {
    const nurLicht = schritt === 'ortlicht';
    const lauf = spawnSync('bash', ['tools/ortkette.sh', nurLicht ? '-' : 'szene.blend', 'dorf',
      nurLicht ? '-' : 'terrain.json', schritt, 'public'], {
      cwd: probe, encoding: 'utf8',
      env: { ...process.env, BLENDER: 'blender', PATH: join(probe, 'bin') + ':' + process.env.PATH,
        PACKFEHLER: String(packfehler), LICHTFEHLER: String(lichtfehler) },
    });
    assert.equal(lauf.status, packfehler || lichtfehler, lauf.stderr + lauf.stdout);
  }
  for (const fehler of [1, 0, 0]) {
    backe('bauten', fehler);
    assert.deepEqual(JSON.parse(lies('public/register.json')), fehler ? alt : {
      bauwerke: [nachbar, { name: 'dorf', dateien: ['bauten', 'gruen', 'boden'], boden }],
    });
    assert.equal(lies('public/dorf-bauten.glb'), fehler ? 'alt' : 'rohgepackt');
    if (!fehler) assert.equal(lies('public/dorf-gruen.glb'), 'gruengepackt');
    assert.equal(lies('public/dorf-wasser.glb'), 'alt');
  }
  // Licht allein läuft ohne Blender. Beim Teilbacken stammen die neuen Bauten aus
  // dem Zwischenordner und der bestehende Boden aus dem Zielordner.
  mkdirSync(join(probe, 'tools/ort'));
  schreibe('tools/ort/dorf.json', '{}');
  schreibe('public/dorf-bauten.glb', 'bestand');
  const lichtstand = (inhalt: string) => {
    assert.equal(lies('public/dorf-ortlicht.bin'), inhalt);
    const ortlicht = createHash('sha256').update(inhalt).digest('hex').slice(0, 16);
    assert.deepEqual(JSON.parse(lies('public/register.json')), {
      bauwerke: [nachbar, { name: 'dorf', dateien: ['bauten', 'gruen', 'boden'], boden, ortlicht }],
    });
  };
  backe('ortlicht');
  lichtstand('bestandalt');
  backe('bauten', 0, 7);
  lichtstand('bestandalt');
  assert.equal(lies('public/dorf-bauten.glb'), 'bestand');
  backe('bauten');
  lichtstand('rohgepacktalt');
  assert.equal(lies('public/dorf-bauten.glb'), 'rohgepackt');
} finally {
  rmSync(probe, { recursive: true, force: true });
}

// Akte: ohne Freigabe oder Kamera ungültig
assert.throws(() => Akte.parse({ ...fels, zielbild: { ...fels.zielbild, freigabe: 'offen' } }));
assert.throws(() => Akte.parse({ ...fels, kameras: [] }));

console.log('ortverfahren: Adresse D445, Sonnenstand, Abnahme D445–D448, Bildrate D450, zehn Schritte — in Ordnung');


// Ortskurzlinks lesen dieselbe Kamera wie die Backkette. Der normale Start bleibt frei beweglich.
const { waehleZielort } = await import('../src/spiel/zielort.js');
const fest = waehleZielort('?ziel=felsmulde&zielkamera=1');
assert.equal(fest.parameter.get('kamera'), adr.kamera);
assert.equal(fest.parameter.get('fov'), adr.fov);
assert.equal(fest.parameter.get('absetzen'), '-814,597.2,-101');
assert.equal(fest.ort?.laufzeit.modellgruppe, 'felsmulde');
const frei = waehleZielort('?ziel=milbinger');
assert.equal(frei.parameter.get('kamera'), null);
assert.equal(frei.parameter.get('milbingerfinale'), '1');
assert.equal(frei.parameter.get('hofzufahrt'), '1');
const kies = waehleZielort('?ziel=milbinger&zielkamera=kies&hofzufahrt=0');
assert.equal(kies.parameter.get('hofzufahrt'), '0');
assert.equal(kies.parameter.get('kamera'), '1354.2,37.478584,420.47,1350.03,35.917412,418.87');
assert.equal(kies.parameter.get('fov'), '58');
assert.equal(waehleZielort('?ziel=felsmulde&absetzen=4,5,6').parameter.get('absetzen'), '4,5,6');
// D550: Die Grabenkamera lädt die Welt dort, auch wenn der Spielstart an der Hütte liegt.
const hochrunst = waehleZielort('?ziel=hochrunst');
const graben = waehleZielort('?ziel=hochrunst&zielkamera=graben');
assert.equal(hochrunst.parameter.get('region'), 'fahlmoos');
assert.equal(hochrunst.parameter.has('kamera'), false);
// Beide Ortslinks verwenden im freien Spiel und in der Vergleichskamera den regionalen Weltstandard.
for (const ort of ['hochrunst', 'fahlmoos']) {
  for (const kamera of ['', '&zielkamera=1']) {
    assert.equal(waehleZielort(`?ziel=${ort}${kamera}`).parameter.get('weltlook'), '1');
  }
  assert.equal(waehleZielort(`?ziel=${ort}&weltlook=0`).parameter.get('weltlook'), '0');
}
assert.equal(graben.parameter.get('absetzen'), '70,-971,120');
assert.equal(graben.parameter.get('kamera'), '74.4,10.15,-976.5,79.8,8.35,-966.4');
const grabenAkte = Akte.parse(JSON.parse(readFileSync('tools/ort/hochrunst.json', 'utf8')));
assert.equal(adresse(grabenAkte, grabenAkte.kameras.find(k => k.name === 'graben')!).absetzen,
  graben.parameter.get('absetzen'));
for (const suche of ['', '?lookfels=1', '?ziel=unbekannt', '?region=fahlmoos&ziel=milbinger']) {
  assert.deepEqual([...waehleZielort(suche).parameter], [...new URLSearchParams(suche)]);
}

// Der D162-Neubau enthält eine andere Stegkamera als die historisch gerundete D164-Spieladresse.
const wehr = Akte.parse(JSON.parse(readFileSync('tools/ort/stauwehr.json', 'utf8')));
const steg = waehleZielort('?ziel=stauwehr&zielkamera=steg');
const stegAdresse = adresse(wehr, wehr.kameras[0]);
assert.equal(stegAdresse.kamera, '1068,48.21751,867,1105,44.16413,842');
assert.equal(stegAdresse.fov, '42.55');
assert.equal(steg.parameter.get('kamera'), stegAdresse.kamera);
assert.equal(steg.parameter.get('fov'), stegAdresse.fov);
assert.equal(steg.parameter.get('absetzen'), stegAdresse.absetzen);
assert.equal(steg.parameter.get('kontur'), '0');
assert.equal(waehleZielort('?ziel=stauwehr&zielkamera=steg&kontur=1').parameter.get('kontur'), '1');
const ufergang = waehleZielort('?ziel=stauwehr').parameter;
assert.equal(ufergang.get('absetzen'), '1045,885,304');
assert.equal(ufergang.get('kontur'), null);
assert.equal(ufergang.get('stimmung'), 'zielbild');
assert.equal(ufergang.get('echt'), '1');
assert.ok(schritte(wehr)[5].befehle.every(s => !s.includes('szenenexport.py')), 'Vorhandene, freigestellte Wehrnetze beibehalten');


// Das Inventar folgt den Datenverzeichnissen und verbindet nur ausdrücklich zugeordnete Orte.
const inventar = ortinventar();
const ids = (ordner: string) => readdirSync(ordner).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
assert.deepEqual(inventar.map(r => r.region).sort(), ids('content/regions'));
const orte = inventar.flatMap(r => r.orte);
assert.equal(new Set(orte.map(o => o.region + '/' + o.id)).size, orte.length);
for (const id of ids('content/orte')) {
  const pfad = `content/orte/${id}.json`;
  const ort = JSON.parse(readFileSync(pfad, 'utf8'));
  assert.ok(orte.some(o => o.id === ort.id && o.region === ort.region && o.quellen.includes(pfad)), pfad);
}
const remise = orte.find(o => o.region === 'oental' && o.id === 'remise-am-steig');
assert.ok(remise?.quellen.includes('content/strecken/weg-nach-brannburg.json#stationen/remise'));
assert.ok(orte.some(o => o.region === 'oental' && o.id === 'oental-terrasse'));
assert.deepEqual(orte.filter(o => o.akte).map(o => o.id).sort(), ids('tools/ort'));
for (const o of orte) {
  if (o.akte) {
    const akte = Akte.parse(JSON.parse(readFileSync(o.akte, 'utf8')));
    assert.equal(o.freigabe, akte.zielbild.freigabe);
    assert.equal(o.zielbild, akte.zielbild.bild);
    assert.deepEqual(o.kameras, akte.kameras.map(k => k.name));
  } else {
    assert.ok(o.offen.includes('Freigabe unbelegt'));
    assert.equal(o.zielbild, null);
    assert.deepEqual(o.kameras, []);
  }
}

// Gebäude 708 nutzt das freigegebene Zielbild und das separat gestreamte Einzelmodell.
const hof = Akte.parse(JSON.parse(readFileSync('tools/ort/hof708.json', 'utf8')));
const haus = waehleZielort('?ziel=hof708&zielkamera=haus');
const hofgang = waehleZielort('?ziel=hof708').parameter;
assert.equal(hof.zielbild.freigabe, 'D378');
assert.equal(hofgang.get('hofbau'), '1');
assert.equal(hofgang.get('zeit'), '.26');
assert.equal(hofgang.get('stimmung'), null);
assert.equal(haus.parameter.get('kamera'), '200.17886,180.29976,233.00289,230.51142,177.95026,234.56349');
assert.equal(haus.parameter.get('fov'), '37.3');
assert.equal(haus.parameter.get('absetzen'), '189,231,-94');
assert.equal(haus.parameter.get('stimmung'), 'zielbildhof');
assert.equal(waehleZielort('?ziel=hof708&zielkamera=haus&hofbau=0').parameter.get('hofbau'), '0');
assert.ok(schritte(hof).every(s => s.befehle.every(befehl => !befehl.includes('undefined'))));
assert.throws(() => Akte.parse({ ...fels, zielbild: { ...fels.zielbild, blend: undefined } }));
