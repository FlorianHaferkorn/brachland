import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { modellpacken } from './tools/modellpacken.js';

const ezQuelle = fileURLToPath(new URL('./node_modules/@dgreenheck/ez-tree/src/lib/index.js', import.meta.url));
const ezTexturen = fileURLToPath(new URL('./src/world/eztexturen.ts', import.meta.url));

/**
 * Inhaltsstempel über `public/world` — wandert als `__WELTSTAND__` in den
 * Cachenamen von `src/world/weltladen.ts`.
 *
 * Weltdaten liegen seit D82 nicht mehr im Precache, sondern in einem Cache, den
 * die Anwendung selbst führt. Damit fehlt ihnen, was Workbox sonst mitbringt:
 * eine Revision. Ohne die wäre ein `npm run world` unsichtbar — die Anwendung
 * zeigte weiter die alte Welt. Der Stempel kommt aus dem **Inhalt** und nicht
 * aus der Änderungszeit, damit ein frischer Clone dieselbe Zahl bekommt.
 */
function weltstand(): string {
  try {
    const h = createHash('sha1');
    for (const f of readdirSync('public/world').sort())
      h.update(readFileSync(`public/world/${f}`));
    return h.digest('hex').slice(0, 8);
  } catch {
    return 'leer';
  }
}

function dateistaende(ordner: string, auswahl: (name: string) => boolean): Record<string, string> {
  return Object.fromEntries(readdirSync(ordner).filter(auswahl).map(name =>
    [name, createHash('sha256').update(readFileSync(`${ordner}/${name}`)).digest('hex').slice(0, 16)]));
}

export default defineConfig({
  // Das npm-Bundle enthaelt Blattbilder ungeklaerter Herkunft als Base64. Nur den
  // Generator aus dessen Quelldateien bauen und seine Texturen gezielt ersetzen.
  resolve: { alias: [{ find: '@dgreenheck/ez-tree', replacement: ezQuelle }] },
  plugins: [
    {
      name: 'ez-tree-freie-texturen', enforce: 'pre',
      resolveId(id, importer) {
        if (id === './textures' && importer?.replaceAll('\\', '/').endsWith('/@dgreenheck/ez-tree/src/lib/tree.js')) return ezTexturen;
        return null;
      },
    },
    react(),
    modellpacken(),   // D895: vor VitePWA, dessen Liste die Prüfsummen der fertigen Dateien enthält
    VitePWA({
      registerType: 'autoUpdate',
      // `includeAssets: ['world/*.json']` stand hier und war schon damals
      // überflüssig — `globPatterns` deckte `**/*.json` mit ab, und oental.json
      // stand deshalb **zweimal** im Precache-Manifest. Geladen wurde es trotzdem
      // nur einmal (gleiche Revision, gleicher Cache-Key), aber es hat eine
      // Messung der Precache-Größe verdoppelt. Seit D82 gehören Weltdaten
      // ohnehin nicht mehr in den Precache; leer bleibt es also erst recht.
      includeAssets: [],
      manifest: {
        name: 'BRACHLAND', short_name: 'Brachland',
        background_color: '#0d1210', theme_color: '#0d1210',
        display: 'fullscreen', orientation: 'landscape',
        start_url: '/', icons: [],
      },
      workbox: {
        // Modelle müssen offline im Cache liegen — sonst ist "im Flugmodus
        // spielbar" nicht erfüllt.
        //
        // **Weltdaten stehen bewusst nicht mehr hier** (D82). Sie gingen beim
        // ersten Besuch zweimal über die Leitung: einmal geholt von der
        // Anwendung, einmal vom Precache — 456 KB von 1.382, ein Drittel der
        // Erstladung (G-92). Eine CacheFirst-Laufzeitregel behebt das **nicht**,
        // sondern macht es schlimmer: gemessen 927 KB, aber die Weltdaten danach
        // in gar keinem Cache, weil die Seite beim ersten Aufruf noch nicht unter
        // Service-Worker-Kontrolle steht (G-100). Zuständig ist jetzt
        // `src/world/weltladen.ts`, das die Cache-API direkt bedient.
        // D206/D223: `webp` für die Bodenscans unter `material/` (5,1 MB) — ohne sie offline flacher Boden.
        // D427: `ogg` für den Kampfton unter `ton/kampf/` (31 Dateien, 63 KB) — ohne sie offline stumm.
        // Ohne die Kachelgrenzen lässt sich der bereits gespeicherte Grasatlas offline nicht lesen.
        globPatterns: ['**/*.{js,css,html,glb,webp,ogg,woff2}', 'material/gras-horste.json', 'himmel/alps_field_1k.hdr'],
        // **Bauwerke (Blender-Szenen) stehen nicht im Precache** (D155): zwei Szenen wiegen
        // schon 40 MB, und mit Stufe 3 werden es Dutzende. Sie werden geladen, wenn der
        // Spieler in ihre Nähe kommt, und dann von der Laufzeitregel unten behalten —
        // beim allerersten Besuch also nur online (G-100: diese Seite steht noch nicht unter
        // Service-Worker-Kontrolle, was da geladen wird, landet in keinem Cache), ab dem
        // zweiten Besuch aus dem Cache. Wer das Spiel einmal offline nehmen will, laeuft
        // vorher einmal an den Bauwerken vorbei; ein eigener Vorlader ist Stufe-3-Arbeit.
        // Nur die Gestalten nach Bedarf laden. Die gemeinsamen Bewegungen in held-clips.glb
        // brauchen auch die Bewohner vor dem ersten Regionswechsel ohne Netz.
        globIgnores: ['**/wildboden-*.js', '**/wildwuchs.glb', '**/wildwuchs-blatt.glb', // D1724: erst mit ?wildwuchs=1
          '**/stuben/**', // D1655: ausschließlich beim Öffnen des jeweiligen Ortsfensters
          '**/material/haus6/**', '**/material/dorf11/**', '**/props/muster/**', '**/hausbau/**', '**/bauten/*.glb', '**/bauten-ziel/*.glb', '**/figuren/held/[mw]-*.glb', '**/figuren/held/gangkleid/*.glb', '**/figuren/held/held-clips-kimodo.glb', '**/figuren/held/held-clips-video.glb', '**/creatures/k7-wolf-video.glb', // D953: nur ?videoclips=1
          '**/figuren/kampf/fein/{hirschfaenger,messer}-*.glb', // D1324: auf Vorrat, führt noch niemand
          '**/creatures/{spuerfuchs-marionette,k7-wolf-fein,myzelmolch-fein,wurzelkeiler-fein,flussvater-lang}.glb', // D840, D1369: nur ?tierfein=1; D1781: nur ?welslang=1
            // D448: Zielbild-Felsmulde (104 MB, nur ?lookfels=1)
          // D298, D883: Was nur eine Probe-Adresse zeigt, lädt niemand vorab. `hof-*` braucht `?scanhof=1` oder
          // `?hofgruen=1`, `vergleich/` den Felsvergleich, `wiese-*` einen abgeschalteten Weltstandard. Online geht alles weiter.
          '**/material/hof-*.webp', '**/vergleich/*', '**/material/wiese-*.webp', '**/material/dorf-*.webp'], // D1410: dorf-* nur mit ?wirtshof=1
        runtimeCaching: [{
          urlPattern: ({ url }) => url.pathname === '/wildwuchs-blatt.glb' || /\/wildboden-[^/]+\.js$/.test(url.pathname),
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'brachland-wildwuchs' },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/hausbau/') || url.pathname.startsWith('/material/haus6/') || url.pathname.startsWith('/material/hof-scans')
            || url.pathname === '/material/hof-boden-farbe.webp'
            || (url.searchParams.get('musterhaus') === '2' && /^\/material\/hof-kies-(farbe|normal)\.webp$/.test(url.pathname))
            || /^\/material\/dorf-1684-(white_rough_plaster|grey_plaster_02)-(Diffuse|nor_gl)\.webp$/.test(url.pathname),
          handler: 'NetworkFirst',
          options: { cacheName: 'brachland-hausbau', expiration: { maxEntries: 24 } },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/material/dorf11/'),
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'brachland-dorf11', expiration: { maxEntries: 24 } },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/stuben/'),
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'brachland-stuben', expiration: { maxEntries: 24 } },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/ortlicht/'),
          handler: 'CacheFirst',
          options: { cacheName: 'brachland-ortlicht', expiration: { maxEntries: 24 } },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/bauten/') || url.pathname.startsWith('/bauten-ziel/'),
          handler: 'CacheFirst',
          options: { cacheName: 'brachland-bauten', expiration: { maxEntries: 60 } },
        }, {
          urlPattern: ({ url }) => url.pathname.startsWith('/figuren/held/'),
          handler: 'CacheFirst',
          // D1346: 8 → 24. Seit die feinen Figuren Vorgabe sind, braucht ein Spielstand bis zu 19 Dateien (Spielfigur, vier Bewohner nah und fern, Strähnen, Clips, vier leichte Gestalten);
          // bei 8 flogen sie reihum hinaus, und ohne Netz fehlten Köpfe. Der ganze Ordner hat 26 MB.
          options: { cacheName: 'brachland-held', expiration: { maxEntries: 24 } },
        }],
        // 8 → 16 MiB (ADR-0006, Stufe 2): Ein Baum-Prop oder eine Kreatur bleibt weit darunter;
        // die Grenze faengt nur ab, was versehentlich in den Precache rutscht.
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
      },
    }),
  ],
  define: {
    __WELTSTAND__: JSON.stringify(weltstand()),
    // Jede geänderte Hofdatei bekommt ihren eigenen Schlüssel im Bauwerke-Cache.
    __HOFDATEIEN__: JSON.stringify(dateistaende('public/bauten', name => name.startsWith('hof-') && name.endsWith('.glb'))),
    // D828: dasselbe für alle Bauwerksteile, Schlüssel `ordner/datei`.
    __BAUWERKDATEIEN__: JSON.stringify(Object.fromEntries(['bauten', 'bauten-ziel'].flatMap(ordner =>
      Object.entries(dateistaende('public/' + ordner, name => name.endsWith('.glb'))).map(([name, stand]) => [`${ordner}/${name}`, stand])))),
  },
  server: { host: true },   // vom Handy im selben WLAN erreichbar
});
