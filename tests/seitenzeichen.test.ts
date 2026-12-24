/** D1281: Die Seite nennt ein eigenes Zeichen, und die Datei liegt bei. */
import { ok } from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const ziel = /<link rel="icon"[^>]*href="\/([^"]+)"/.exec(readFileSync('index.html', 'utf8'))?.[1];
ok(ziel && existsSync(`public/${ziel}`), 'rel="icon" zeigt auf eine vorhandene Datei');
console.log(`ok seitenzeichen: ${ziel}`);
