import { deepStrictEqual, rejects, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';

const ziel = '/world/oental.json';
const quelle = '/world/fahlmoos.json';
const defekt = '{"welt":';
const welttext = (pfad: string) => readFileSync(new URL('../public' + pfad, import.meta.url), 'utf8');

async function lager(t: TestContext) {
  const cache = new Map<string, Response>();
  const sperren = { offline: false, schreibung: false };
  for (const [name, wert] of [
    ['__WELTSTAND__', 'restinstallation'],
    ['caches', {
      open: async () => ({
        match: async (pfad: string) => cache.get(pfad)?.clone(),
        put: async (pfad: string, antwort: Response) => {
          if (sperren.schreibung) throw new DOMException('Worldcache voll', 'QuotaExceededError');
          cache.set(pfad, antwort.clone());
        },
      }),
      keys: async () => ['brachland-welt-restinstallation'],
    }],
  ] as const) {
    const vorher = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value: wert, configurable: true });
    t.after(() => {
      if (vorher) Object.defineProperty(globalThis, name, vorher);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  let antwort = welttext(ziel);
  const fetch = t.mock.method(globalThis, 'fetch', async (pfad: RequestInfo | URL, _anfrage?: RequestInit) => {
    strictEqual(pfad, ziel, 'Ein Weltdatenfehler wechselt die Region nicht');
    if (sperren.offline) throw new TypeError('Fixture offline');
    return new Response(antwort, { status: 200 });
  });
  const { holeWeltdaten } = await import('../src/world/weltladen.js');
  return { holeWeltdaten, cache, sperren, fetch, setzeAntwort: (wert: string) => { antwort = wert; } };
}

test('Eine unvollständige Weltantwort sperrt die Reparatur beim nächsten Start nicht', async t => {
  const p = await lager(t);
  p.setzeAntwort(defekt);
  await rejects(p.holeWeltdaten(ziel), SyntaxError);
  strictEqual(p.cache.has(ziel), false);
  p.setzeAntwort(welttext(ziel));
  deepStrictEqual(await p.holeWeltdaten(ziel), JSON.parse(welttext(ziel)));
  strictEqual(p.fetch.mock.callCount(), 2);
});

test('Ein schon beschädigter Zielcache lässt sich reparieren, die gespeicherte Quelle startet weiter offline', async t => {
  const p = await lager(t);
  p.cache.set(ziel, new Response(defekt));
  p.cache.set(quelle, new Response(welttext(quelle)));
  p.sperren.offline = true;
  await rejects(p.holeWeltdaten(ziel), /Fixture offline/);
  deepStrictEqual(await p.holeWeltdaten(quelle), JSON.parse(welttext(quelle)));
  strictEqual(p.fetch.mock.callCount(), 1);
  p.sperren.offline = false;
  const repariert = await p.holeWeltdaten(ziel);
  deepStrictEqual(repariert, JSON.parse(welttext(ziel)));
  p.sperren.offline = true;
  deepStrictEqual(await p.holeWeltdaten(ziel), repariert);
  strictEqual(p.fetch.mock.callCount(), 2);
  strictEqual(p.fetch.mock.calls[1].arguments[1]?.cache, 'reload');
});

test('Eine verweigerte Cache-Schreibung bleibt ein Fehler für den Aufrufer der Zielwelt', async t => {
  const p = await lager(t);
  p.sperren.schreibung = true;
  await rejects(p.holeWeltdaten(ziel), { name: 'QuotaExceededError' });
  strictEqual(p.cache.has(ziel), false);
});
