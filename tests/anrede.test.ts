/**
 * BRACHLAND — Anrede (D1807)
 *
 * Die Leute duzen den Spieler. Nur sechs Figuren siezen, und nur im gesprochenen Satz: Der Erzähler duzt immer.
 * „Sie“ als dritte Person lässt sich nicht sicher erkennen; geprüft wird deshalb, was eindeutig Anrede ist:
 * „Ihnen“ und „Sie“ nach einem Verb mit „-en“ außerhalb der sechs Figuren, „du/dir/dich/dein“ in ihrer Rede.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const SIE_FIGUR = /pfoertnerin|kuester|bote-erbe|pruefer-erbe|revisor|schreiberin/;
const DU = /(?<!\p{L})([Dd]u|[Dd]ir|[Dd]ich|[Dd]ein(e|en|em|er|es)?)(?!\p{L})/u;
const SIE = /(?<!\p{L})Ihnen(?!\p{L})|(?<!\p{L})\p{L}+en Sie(?!\p{L})/u;
/** Beim Erzähler ist auch „Ihren Arm“ eindeutig, solange es nicht am Satzanfang steht. */
const SIE_ERZAEHLER = /(?<!\p{L})Ihnen(?!\p{L})|(?<=[\p{L},] )Ihr(e|en|em|er|es)?(?!\p{L})|(?<=[\p{Ll},] )Sie(?!\p{L})/u;
const ORDNER = ['auftraege', 'bewohner', 'fragmente', 'gespraeche', 'orte', 'regenten', 'strecken', 'stueck', 'wanderfiguren', 'gegenstaende'];

const dateien = (o: string): string[] => readdirSync(o, { withFileTypes: true })
  .flatMap(d => d.isDirectory() ? dateien(join(o, d.name)) : d.name.endsWith('.json') ? [join(o, d.name)] : []);
function* texte(o: unknown): Generator<string> {
  if (typeof o === 'string') yield o;
  else if (o && typeof o === 'object') for (const v of Object.values(o)) yield* texte(v);
}
const alle = ORDNER.flatMap(o => dateien(join('content', o)))
  .map(f => ({ f, d: JSON.parse(readFileSync(f, 'utf8')) as { geber?: string } }));
type Datei = typeof alle[number];
const siezt = ({ f, d }: Datei) => SIE_FIGUR.test(basename(f)) || SIE_FIGUR.test(d.geber ?? '');
const REDE = /„[^“]*“/g;

/** Rede und Erzähler getrennt: `tut` erzählt; Orts- und Stationstexte erzählen außerhalb der Anführungszeichen. */
function trenne(o: unknown, gemischt: boolean, feld = '', aus = { rede: [] as string[], erzaehler: [] as string[] }) {
  if (typeof o === 'string') {
    if (feld === 'tut') aus.erzaehler.push(o);
    else if (gemischt) { aus.rede.push(...(o.match(REDE) ?? [])); aus.erzaehler.push(o.replace(REDE, '…')); }
    else aus.rede.push(o);
  } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) trenne(v, gemischt, Array.isArray(o) ? feld : k, aus);
  return aus;
}
const melde = (liste: Datei[], von: (x: Datei) => Iterable<string>, regel: RegExp) =>
  liste.flatMap(x => [...von(x)].filter(t => regel.test(t)).map(t => `${x.f}: ${t}`));

test('Die sechs Sie-Figuren siezen, der Erzähler duzt auch bei ihnen', () => {
  const sie = alle.filter(siezt);
  assert(sie.length >= 12, `nur ${sie.length} Dateien gefunden`);
  const teile = (x: Datei) => trenne(x.d, /orte|wanderfiguren/.test(x.f));
  assert.deepEqual(melde(sie, x => teile(x).rede, DU), []);
  assert.deepEqual(melde(sie, x => teile(x).erzaehler, SIE_ERZAEHLER), []);
  assert(melde(sie, x => teile(x).rede, SIE).length > 20, 'das Sie der sechs Figuren ist verschwunden');
  assert(melde(sie, x => teile(x).erzaehler, DU).length > 20, 'der Erzähler spricht den Spieler nicht mehr an');
});

test('Alle anderen siezen nirgends', () => {
  assert.deepEqual(melde(alle.filter(x => !siezt(x)), x => texte(x.d), SIE), []);
});
