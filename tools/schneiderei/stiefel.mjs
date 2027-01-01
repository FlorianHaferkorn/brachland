/**
 * D1767 · node --import tsx tools/schneiderei/stiefel.mjs [Ausgabeordner] [wirt|brachgaengerin]
 * Der echte Stiefel der Figur im Stand als Auflage für den Hosensaum (hose.py). Bisher fiel der Saum auf eine glatte Röhre
 * am Schaftrand, im Zielbild liegt er vorn auf dem Rist. Ausgabe in Blenderlage: +Z oben, −Y vorn, m im Spielmaß.
 */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as T from 'three';
import { bereit, io, netz, skelett, trenneStiefel, vektor } from './einkleiden.mjs';

await bereit;
const ziel = process.argv[2] ?? '.cache/schneiderei/wirt-kleid', frau = process.argv[3] === 'brachgaengerin', d = await io.read(`public/figuren/held/${frau ? 'w-waldlaeufer' : 'm-wirt'}-fein.glb`);
if (frau) trenneStiefel(d, netz(d, 'Female_Ranger_Feet'), 'Female_Ranger_Feet', [5]); else trenneStiefel(d, netz(d, 'Magd_Kleid_Feet'));
const rig = await skelett(d, frau ? null : 'wirtSchneider', frau ? 'w' : 'm'), p = netz(d, 'Stiefel_Feet'), a = k => p.getAttribute(k), r = Array.from({ length: a('POSITION').getCount() }, (_, i) => i);
const m = rig.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, k) => [rig.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[k]]).filter(([, w]) => w)));
const P = r.map(i => { const q = m.getVertexPosition(i, new T.Vector3()); return [-q.x, q.z, q.y].map(x => Math.round(x * 1e5) / 1e5); }), I = Array.from(p.getIndices().getArray()), f = [];
// Die Drehung in die Blenderlage spiegelt nicht: Umlauf bleibt.
for (let i = 0; i < I.length; i += 3) f.push([I[i], I[i + 1], I[i + 2]]);
await writeFile(join(ziel, 'stiefel.json'), JSON.stringify({ p: P, f }));
const h = P.map(q => q[2]); console.log('Stiefel', P.length, 'Ecken, Höhe', Math.min(...h), 'bis', Math.max(...h), 'x', Math.min(...P.map(q => q[0])), Math.max(...P.map(q => q[0])), 'y', Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[1])));
