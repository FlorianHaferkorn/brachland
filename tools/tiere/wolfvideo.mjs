/** D953: Galopp, Jagd und Biss des K7-Wolfs nach Aufnahmen → `public/creatures/k7-wolf-video.glb`, nur diese drei Clips. Hinter `?tierfein=1&videoclips=1`.
 * Nach jedem Neubau von `k7-wolf-fein.glb` erneut starten (unter einer Sekunde), `tests/videoclips.test.ts` prüft Dauern und Knoten.
 * Vorlage: DVIDS 872371, Schutzhund-Vorführung der 45th Security Forces, Aufnahme Samuel Becker, gemeinfrei. Haltung mit Apples Vision je Bild
 * erkannt, daraus nur Winkel und Zeiten abgelesen (ADR-0013 Punkt 5); das Video liegt nicht im Repo. node tools/tiere/wolfvideo.mjs [ziel] */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { wolfclips } from './wolfclips.mjs';

const ziel = process.argv[2] ?? 'public/creatures/k7-wolf-video.glb';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const d = await io.read('public/creatures/k7-wolf-fein.glb'), w = d.getRoot();
wolfclips(d, w.listSkins()[0], true);
const ordner = mkdtempSync(join(tmpdir(), 'wolfvideo-')), voll = join(ordner, 'voll.glb');
await io.write(voll, d);
execFileSync('node', ['tools/clipauszug.mjs', voll, ziel, 'Gallop,Jagd,Biss'], { stdio: 'inherit' }); rmSync(ordner, { recursive: true });
