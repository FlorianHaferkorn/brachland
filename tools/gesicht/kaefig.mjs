// Grundnetz mit Säumen für `ziehen.py` ausgeben: node tools/gesicht/kaefig.mjs .cache/gesicht/aus/kaefig.json [--grund]
// Ohne Angabe die Kopfform der Brachgängerin, mit `--grund` das unveränderte Grundgesicht für eine neue Figur.
import { writeFileSync } from 'node:fs';
import { FIGUR, formeKopf } from '../menschkopf.mjs';
const n = formeKopf({ ...FIGUR, ...(process.argv.includes('--grund') ? { netz: null } : {}) }), runde = v => Math.round(v * 1e4) / 1e4;
writeFileSync(process.argv[2], JSON.stringify({ P: n.P.map(p => p.map(runde)), F: n.koerper.map(i => n.F[i]), insel: n.koerper.map(i => n.insel(i)), lidkante: n.lidkante, lippen: n.lippen }));
