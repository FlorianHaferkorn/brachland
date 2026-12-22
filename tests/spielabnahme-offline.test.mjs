import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { warteBisOfflineBereit } from '../tools/mess/spielabnahme-offline.mjs';

const ursprung = 'http://127.0.0.1:4173';
const welt = '/world/oental.json', licht = '/ortlicht/oental.bin?v=1';
const modell = '/figuren/held/held.glb?v=neu';
const ok = { ok: true };

function browserseite({ abfragen, controller = {}, szene = {} }) {
  const aufrufe = [];
  let i = 0;
  const seite = {
    get keyboard() { assert.fail('Die Offline-Bereitschaft darf keine Diagnose per F3 einschalten.'); },
    getByText() { assert.fail('Das Diagnosefenster ist im normalen Spiel verborgen.'); },
    async waitForFunction(pruefe) {
      const bereit = runInNewContext('(' + pruefe + ')()', {
        navigator: { serviceWorker: { controller } }, window: { __szene: szene },
      });
      assert(bereit, 'Browserzustand fehlt');
      aufrufe.push('Browserzustand');
    },
    async waitForLoadState(zustand) { aufrufe.push(zustand); },
    async evaluate(pruefe, pfade) {
      const { ressourcen, cache } = abfragen[Math.min(i++, abfragen.length - 1)];
      aufrufe.push('Cache');
      return runInNewContext('(' + pruefe + ')(pfade)', {
        URL, pfade, location: { origin: ursprung },
        performance: { getEntriesByType: () => ressourcen.map(name => ({ name: ursprung + name })) },
        caches: { match: async (url, optionen) => {
          const { pathname, search } = new URL(url);
          return optionen?.ignoreSearch
            ? Object.entries(cache).find(([k]) => k.split('?')[0] === pathname)?.[1]
            : cache[pathname + search];
        } },
      });
    },
  };
  return { seite, aufrufe };
}

const voll = { ressourcen: [modell], cache: { [welt]: ok, [licht]: ok, [modell]: ok } };

test('Normale Spieladresse erreicht Offline-Bereitschaft ohne F3 und ohne Ladezeit-Anzeige', async () => {
  const { seite, aufrufe } = browserseite({ abfragen: [voll] });
  await warteBisOfflineBereit(seite, [welt, licht], 0);
  assert.deepEqual(aufrufe, ['Browserzustand', 'Browserzustand', 'networkidle', 'Cache']);
});

test('Mit Weltcache und ruhigem Netz fehlt weiterhin der Modelldownload des aktuellen Dokuments', async () => {
  const { seite, aufrufe } = browserseite({ abfragen: [{ ...voll, ressourcen: [] }] });
  await assert.rejects(warteBisOfflineBereit(seite, [welt, licht], 0), /Offline-Cache unvollständig/);
  assert.equal(aufrufe.at(-1), 'Cache');
});

test('Alte Modellrevision und erfolglose Lichtantwort genügen auch bei sichtbarer Szene nicht', async () => {
  for (const cache of [
    { [welt]: ok, [licht]: ok, '/figuren/held/held.glb?v=alt': ok },
    { [welt]: ok, [licht]: { ok: false }, [modell]: ok },
  ]) {
    const { seite } = browserseite({ abfragen: [{ ressourcen: [modell], cache }] });
    await assert.rejects(warteBisOfflineBereit(seite, [welt, licht], 0), /Offline-Cache unvollständig/);
  }
});

test('Asynchrone Cache-Prüfung mit false wird bis zum vollständigen Nachladen wiederholt', async () => {
  const { seite, aufrufe } = browserseite({
    abfragen: [{ ...voll, cache: { [welt]: ok, [licht]: ok } }, voll],
  });
  await warteBisOfflineBereit(seite, [welt, licht], 3000);
  assert.deepEqual(aufrufe.slice(-2), ['Cache', 'Cache']);
});

test('Cache wird vor Worker-Kontrolle oder Szenenaufbau nicht als Startbeleg akzeptiert', async () => {
  for (const zustand of [{ controller: null }, { szene: null }]) {
    const { seite, aufrufe } = browserseite({ ...zustand, abfragen: [voll] });
    await assert.rejects(warteBisOfflineBereit(seite, [welt, licht], 0), /Browserzustand fehlt/);
    assert(!aufrufe.includes('Cache'));
  }
});

test('Nur die gemeinsam installierten Clips verwenden eine interne Workbox-Revision', async () => {
  const clips = '/figuren/held/held-clips.glb';
  const cache = { [welt]: ok, [licht]: ok, [modell]: ok, [clips + '?__WB_REVISION__=aktuell']: ok };
  const { seite } = browserseite({ abfragen: [{ ressourcen: [modell, clips], cache }] });
  await warteBisOfflineBereit(seite, [welt, licht], 0);
});
