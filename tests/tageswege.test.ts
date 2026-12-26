/** D1493–D1495. Dieselben Daten und Kollisionsfelder wie im Spiel, ohne Browser. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Bewohner, Ort, Stueck, Wanderfigur } from '../src/data/schema.js';
import { aufenthalt, baueFahrplan, zumWirt, type Punkt } from '../src/bewohner/tageslauf.js';
import { Nachlauf, platzwechsel } from '../src/bewohner/nachlauf.js';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { STEIGUNG_MAX } from '../src/spieler/klettern.js';
import { ladeGehwelt } from '../tools/mess/wegsuche.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';

// Grenzwert nach Flo, 26.12.2026, in m über der Trittfläche.
const WATGRENZE = .2;
const lies = (pfad: string) => JSON.parse(readFileSync('content/' + pfad, 'utf8'));
const alle = (ordner: string) => readdirSync('content/' + ordner).filter(f => f.endsWith('.json')).map(f => lies(ordner + '/' + f));
const orte = alle('orte').map(o => Ort.parse(o)).filter(o => o.art === 'bewohner');
const leute = alle('bewohner').map(b => Bewohner.parse(b));
const wanderer = alle('wanderfiguren').map(f => Wanderfigur.parse(f));
const stueck = Stueck.parse(lies('stueck/der-eimer.json'));
const ort = ([x, z]: Punkt) => x.toFixed(2) + '/' + z.toFixed(2) + ' m';
const distanz = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

async function pruefe(region: string) {
  const w = await ladeGehwelt(region);
  const spiel = await ladeSpielwelt(region);
  const m = spiel.nachWelt;
  const { SPIELER_RADIUS, baueKollision } = await import('../src/spieler/kollision.js');
  const haeuser = baueKollision([], spiel.welt, 2 * w.halbB, 2 * w.halbT, []);
  // Gartenriegel sind kein Teil der Spielerkollision. Auch aufgelassene Parzellen konservativ ganz umfassen.
  const zaeune: [Punkt, Punkt, number][] = [];
  for (const { ecken } of [...spiel.baender().gaerten.values()].flat()) {
    ecken.forEach((p, i) => zaeune.push([p, ecken[(i + 1) % ecken.length], .055])); // Pfosten aus baender.ts
  }
  if (region === stueck.region) {
    const { ZAUN } = await import('../src/world/bachplatzbau.js');
    for (const [i, j] of ZAUN.stangen) {
      const a = ZAUN.pfosten[i], b = ZAUN.pfosten[j];
      zaeune.push([[a.x, a.z], [b.x, b.z], .14]);
    }
  }
  // Auch das eingetiefte Bett im Stück prüfen. Nur die wirklichen Dreiecke oberhalb des
  // Wassers tragen. Eine gedachte Verbindung über die Fuge wäre für die Punktprobe zu breit.
  const { mitBachplatz } = await import('../src/world/bachplatz.js');
  const { stegAmUnterstand, stegTeile } = await import('../src/world/bachsteg.js');
  const { hoeheAufFlaeche, spiegelAufFlaeche } = await import('../src/world/lod.js');
  const { indiziere, trittnetz } = await import('../src/world/trittflaeche.js');
  const stueckfeld = region === stueck.region ? mitBachplatz(spiel.feld, hoeheAufFlaeche) : undefined;
  function mitSteg(feld: typeof spiel.feld, tiefe: (p: Punkt) => number) {
    if (!stegAmUnterstand(region, true)) return tiefe;
    const teile = stegTeile((x, z) => hoeheAufFlaeche(feld, x, z));
    const lot = teile.map(t => indiziere(trittnetz(t.netz, t.lage)));
    return (p: Punkt) => {
      const tief = tiefe(p);
      if (tief <= WATGRENZE) return tief;
      const tritt = lot.reduce((h, probe) => probe(...p, h), -Infinity);
      const pegel = feld === stueckfeld && stueckfeld ? stueckfeld.bachplatz.profil(...p)?.pegel : undefined;
      return Math.min(tief, Math.max(0, (pegel ?? spiegelAufFlaeche(feld, ...p)) - tritt));
    };
  }
  const wasser = mitSteg(spiel.feld, w.tiefe);
  const imStueck = stueckfeld && mitSteg(stueckfeld, p => stueckfeld.wasserTiefe(...p));
  const fehler: string[] = [];
  const hang = (x: number, z: number, h: (p: Punkt) => number) => Math.hypot(
    h([x + .7, z]) - h([x - .7, z]), h([x, z + .7]) - h([x, z - .7])) / 1.4;
  const bachboden = stueckfeld && ((p: Punkt) => hoeheAufFlaeche(stueckfeld, ...p));
  function weg(wer: string, punkte: readonly Punkt[], nurStueck = false) {
    let vorher = new Set<string>();
    for (let i = 0; i < punkte.length; i++) {
      const a = punkte[Math.max(0, i - 1)], b = punkte[i];
      // Setzung: höchstens 5 cm zwischen Proben, einschließlich beider Enden und kurzer Teilstücke.
      const n = Math.max(1, Math.ceil(distanz(a, b) / .05));
      const nah = zaeune.filter(([u, v]) => Math.max(u[0], v[0]) >= Math.min(a[0], b[0]) - 1
        && Math.min(u[0], v[0]) <= Math.max(a[0], b[0]) + 1 && Math.max(u[1], v[1]) >= Math.min(a[1], b[1]) - 1
        && Math.min(u[1], v[1]) <= Math.max(a[1], b[1]) + 1);
      for (let j = 1; j <= n; j++) {
        const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n, p: Punkt = [x, z];
        const hier = new Set<string>();
        const melde = (art: string, wert = '') => {
          if (!vorher.has(art)) fehler.push(`${region} · ${wer} bei ${ort(p)} · ${art}${wert}`);
          hier.add(art);
        };
        const tiefe = Math.max(nurStueck ? 0 : wasser(p), imStueck?.(p) ?? 0);
        if (tiefe > WATGRENZE) melde('Wasser', ' ' + tiefe.toFixed(3) + ' m');
        // Geländegradient über die Tastweite der Spielfigur (1,4 m), auch quer zum Hang und bergab.
        const steigung = Math.max(hang(x, z, w.hoehe),
          bachboden && stueckfeld.bachplatz.umfasst(x, z, .7) ? hang(x, z, bachboden) : 0);
        if (steigung > STEIGUNG_MAX) melde('Steilhang', ' ' + (Math.atan(steigung) * 180 / Math.PI).toFixed(1) + '°');
        if (w.schub(p) > 1e-4) melde(distanz(p, haeuser.schiebeRaus(x, z)) > 1e-4 ? 'Hauswand' : 'Stamm oder anderer Sperrkörper');
        if (nah.some(([u, v, r]) => {
          const dx = v[0] - u[0], dz = v[1] - u[1];
          const t = Math.max(0, Math.min(1, ((x - u[0]) * dx + (z - u[1]) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(x - u[0] - t * dx, z - u[1] - t * dz) < SPIELER_RADIUS + r;
        })) melde('Zaun');
        vorher = hier;
      }
    }
  }
  const hier = orte.filter(o => o.region === region);
  for (const b of leute.filter(b => hier.some(o => o.id === b.ort))) {
    for (const [name, platz] of Object.entries(b.plaetze)) weg(b.id + ' ' + name, [m(platz.ort)]);
    // Auch seltene Ausgänge und die Abendgänge im Stück, unabhängig vom aktuellen Spielstand.
    for (const v of b.wege) weg(`${b.id} ${v.von}–${v.nach}`, [b.plaetze[v.von].ort, ...v.punkte, b.plaetze[v.nach].ort].map(m));
    const rolle = region === stueck.region && stueck.plaetze[b.id];
    if (rolle) for (const name of [rolle.platz, rolle.beimWolf]) {
      if (!name) continue;
      const platz = b.plaetze[name], p = m(platz.ort), blick = platz.blick * Math.PI / 180;
      weg(b.id + ' Schritt bei ' + name, [p, [p[0] - Math.sin(blick) * rolle.tritt, p[1] - Math.cos(blick) * rolle.tritt]], true);
    }
    const anderer = rolle && (rolle.beimWolf ?? (stueck.uebergabe.wer === b.id && stueck.uebergabe.platz));
    if (rolle && anderer) {
      // Beim Eintreffen des Wolfs wechselt das Ziel ohne Zeitplan. Den echten Nachlauf in beiden Richtungen prüfen.
      const wechsel = platzwechsel(b, rolle.platz, anderer, m), lauf = new Nachlauf();
      const hier = { ...wechsel.weg[0] };
      lauf.merke({ ...hier, platz: rolle.platz }, hier, wechsel);
      for (const platz of [anderer, rolle.platz]) {
        const [x, z] = m(b.plaetze[platz].ort), plan = { x, z, platz };
        const spur: Punkt[] = [[hier.x, hier.z]];
        const laenge = wechsel.weg.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - wechsel.weg[i].x, p.z - wechsel.weg[i].z), 0);
        for (let d = 0; d < laenge; d += .05) {
          lauf.merke(plan, hier, wechsel);
          lauf.gehe(plan, hier, .05);
          spur.push([hier.x, hier.z]);
        }
        weg(b.id + ' Wechsel nach ' + platz, spur, true);
        if (distanz(spur.at(-1)!, [x, z]) > 1e-6) fehler.push(b.id + ' erreicht ' + platz + ' nicht bei ' + ort([x, z]));
      }
    }
    if (b.geleit) weg(b.id + ' Geleit', b.geleit.weg.map(m));
    if (rolle && stueck.geleit?.wer === b.id) weg(b.id + ' Geleit im Stück', stueck.geleit.weg.map(m), true);
    // Zusätzlich die tatsächlich zusammengesetzten Strecken prüfen. Gleiche Runden nur einmal abtasten.
    const geprueft = new Set<string>();
    for (const a of b.ablaeufe) {
      const f = baueFahrplan(b, a, m);
      if (b.id === 'steinbruch-wart' && a.id === 'alltag') {
        const gaenge = f.abschnitte.filter(g => g.strecke).map(g => g.platz);
        if (gaenge.join() !== 'oben,bruch,unten,huette,unten,bruch,oben,huette')
          fehler.push(b.id + ' bei ' + ort(m(b.plaetze.huette.ort)) + ' · erwartet zwei vollständige Runden, ging ' + gaenge.join('–'));
      }
      for (const g of f.abschnitte) {
        if (!g.strecke) continue;
        const p = g.strecke.punkte, ziel = m(b.plaetze[g.platz].ort);
        const schluessel = JSON.stringify(p);
        if (!geprueft.has(schluessel)) {
          weg(`${b.id}/${a.id} nach ${g.platz}`, p);
          geprueft.add(schluessel);
        }
        const tempo = g.last === 'voll' ? b.tempo.beladen : b.tempo.leer;
        let laenge = 0;
        for (const [i, q] of p.entries()) {
          if (i) laenge += distanz(p[i - 1], q);
          const da = aufenthalt(b, f, g.von + laenge / tempo, m);
          if (distanz([da.x, da.z], q) > 1e-6)
            fehler.push(`${b.id}/${a.id} · nach ${g.platz} fehlt der Wegpunkt bei ${ort(q)} nach ${(laenge / tempo).toFixed(2)} s`);
        }
        const an = aufenthalt(b, f, g.bis, m);
        if (Math.abs(g.bis - g.von - laenge / tempo) > 1e-6 || distanz([an.x, an.z], ziel) > 1e-6)
          fehler.push(`${b.id}/${a.id} · ${g.platz} bei ${ort(ziel)} · Ankunft nach ${laenge} m mit ${tempo} m/s`);
      }
      for (const k of a.bloecke) for (const s of k.stationen) {
        const bis = a.bloecke.find(v => v.ab > k.ab)?.ab ?? 1;
        if (!f.abschnitte.some(g => g.platz === s.platz && g.tut === s.tut && g.bis > k.ab * TAG_SEKUNDEN && g.von < bis * TAG_SEKUNDEN))
          fehler.push(`${b.id}/${a.id} · ${s.platz} bei ${ort(m(b.plaetze[s.platz].ort))} · ${s.tut} fehlt im Block ab ${k.ab}`);
      }
    }
  }
  // Ohne Tagesplan laufen die Leute ihr kurzes Stück vor dem Haus und ggf. abends zum Wirt.
  for (const o of hier) {
    const p = m(o.ort), blick = (o.blick ?? 0) * Math.PI / 180;
    weg(o.id + ' vor dem Haus', [p, [p[0] - Math.sin(blick) * (o.gang ?? 0), p[1] - Math.cos(blick) * (o.gang ?? 0)]]);
    if (o.abends) {
      const wirt = hier.find(g => g.id === o.abends)!, gaeste = hier.filter(g => g.abends === o.abends && g.figur);
      const abend = zumWirt(p, (o.abendweg ?? []).map(m), m(wirt.ort), wirt.blick ?? 0, gaeste.indexOf(o), gaeste.length);
      weg(o.id + ' zum Wirt', abend.punkte);
      if (abend.meter.at(-1)! > 150) fehler.push(o.id + ' bei ' + ort(p) + ' · Abendweg über 150 m (D375)');
    }
  }
  // stationVon wechselt den Standort mit dem Weltzustand. Es gibt keinen Fußweg dazwischen.
  for (const f of wanderer.filter(f => f.region === region)) for (const s of f.stationen) weg(f.id + ' ' + s.wo, [m(s.ort)]);
  return fehler;
}

// Jede Region braucht ihre eigene Moduladresse (Weltstandard, Saat und Bauwerke).
if (process.argv[2] === '--region') console.log(JSON.stringify(await pruefe(process.argv[3])));
else test('Alle Tageswege, Ankunftszeiten und Wanderstationen sind frei und erreichbar', () => {
  const regionen = new Set([...orte, ...wanderer].map(o => o.region));
  const fehler: string[] = [];
  for (const region of regionen) {
    const aus = execFileSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--region', region], { encoding: 'utf8' });
    fehler.push(...JSON.parse(aus.trim().split('\n').at(-1)!));
  }
  assert.equal(fehler.length, 0, fehler.join('\n'));
});
