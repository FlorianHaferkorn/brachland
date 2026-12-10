/** Vollständige Bildzeitprüfung aller spielbaren Ortsakten mit eigenem Produktionsbuild. */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';

const bau = mkdtempSync(join(tmpdir(), 'brachland-bildzeiten-'));
let server;
try {
  // Gleicher reservierter Port wie beim Hoftest, damit beide GPU-Läufe einander ausschließen.
  server = await preview({ build: { outDir: bau }, preview: { host: '127.0.0.1', port: 4269, strictPort: true, open: false } });
  execFileSync('npm', ['run', 'build', '--', '--outDir', bau], { stdio: 'inherit' });
  const name = 'bildzeiten-' + Date.now();
  const port = String(server.httpServer.address().port);
  // Die Vorschau bedient den Kindprozess aus derselben Ereignisschleife.
  const kind = spawn(process.execPath, ['tools/mess/ortsrunde.mjs', name, port, '2', '--zielorte'], { stdio: 'inherit' });
  process.exitCode = await new Promise((fertig, fehler) => {
    kind.once('error', fehler);
    kind.once('close', code => fertig(code ?? 1));
  });
  console.log('Ortsberichte: .cache/mess/' + name);
} finally {
  try { await server?.close(); }
  finally { rmSync(bau, { recursive: true, force: true }); }
}
