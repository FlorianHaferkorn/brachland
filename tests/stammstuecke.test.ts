/** D1771, Flo 31.12.2026: Gegenstände werden einmal gebaut und danach nur variiert.
 * Ein zweiter Bau desselben Gegenstands fällt hier auf, sobald seine Funktion so heißt. Umbenennen hilft nur, solange `auch` den Namen nicht kennt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { Stammstuecke } from '../src/data/schema.js';

const { stuecke } = Stammstuecke.parse(JSON.parse(readFileSync('content/stammstuecke.json', 'utf8')));
const KOPF = /^\s*(?:export\s+)?(?:async\s+)?(?:function\*?|def|const)\s+([A-Za-z_0-9]+)\s*(?:=\s*(?:\([^)\n]*\)|\w+)\s*(?::[^=\n]+)?=>|\()/gm;

const dateien = (ordner: string): string[] => readdirSync(ordner).flatMap(n => {
  const p = posix.join(ordner, n); // Das Register führt Schrägstriche, auch unter Windows.
  if (statSync(p).isDirectory()) return n === 'node_modules' || p === 'tools/tiere' || p === 'tools/mess' ? [] : dateien(p);
  return /\.(tsx?|mjs|py)$/.test(n) ? [p] : [];
});
const funktionen = (text: string) => [...text.matchAll(KOPF)].map(m => m[1]!);
const worte = (name: string) => name.replace(/([A-Z])/g, '_$1').toLowerCase().split('_');

/** Alle Bauten im Code, deren Name ein Stück nennt, ohne die im Register geführten. */
export function fremdbauten(liste: { pfad: string; text: string }[]) {
  return stuecke.flatMap(s => {
    const namen = new Set([s.id, ...s.auch]), bekannt = new Set([s.stamm, ...s.alt.map(a => a.wo), ...s.fremd]);
    return liste.flatMap(d => funktionen(d.text).filter(f => worte(f).some(w => namen.has(w)) && !bekannt.has(`${d.pfad}#${f}`))
      .map(f => `${s.id}: ${d.pfad}#${f}`));
  });
}
const code = ['src/world', 'src/scenes', 'src/ui', 'tools'].flatMap(dateien).map(pfad => ({ pfad, text: readFileSync(pfad, 'utf8') }));

test('Stammstücke: Namen sind eindeutig', () => {
  const namen = stuecke.flatMap(s => [s.id, ...s.auch]);
  assert.deepEqual(namen.filter((n, i) => namen.indexOf(n) !== i), []);
});

test('Stammstücke: jede genannte Stelle gibt es', () => {
  const fehlt = stuecke.flatMap(s => [s.stamm, ...s.alt.map(a => a.wo), ...s.fremd]).filter(ort => {
    const [pfad, name] = ort.split('#') as [string, string | undefined];
    return !existsSync(pfad) || (name !== undefined && !funktionen(readFileSync(pfad, 'utf8')).includes(name));
  });
  assert.deepEqual(fehlt, []);
});

test('Stammstücke: kein Gegenstand wird ein weiteres Mal gebaut', () => {
  assert.deepEqual(fremdbauten(code), [], 'Stammstück aus content/stammstuecke.json aufrufen und variieren, statt neu zu bauen.');
});

test('Stammstücke: jedes Modell der Stuben gehört zu einem Stück', () => {
  const modelle = readdirSync('public/stuben').filter(n => n.endsWith('.glb')).map(n => `public/stuben/${n}`);
  const gefuehrt = new Set(stuecke.flatMap(s => [s.stamm, ...s.alt.map(a => a.wo)]));
  assert.deepEqual(modelle.filter(m => !gefuehrt.has(m)), []);
});

test('Stammstücke: Gegenprobe, ein zweiter Rucksack fällt durch', () => {
  assert.deepEqual(fremdbauten([{ pfad: 'src/world/neu.ts', text: 'export function baueTornister(b: Stubenbau) {\n}\n' }]),
    ['rucksack: src/world/neu.ts#baueTornister']);
});
