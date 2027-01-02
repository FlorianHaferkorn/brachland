/** D1420: Hofzufahrt an der oberen Milbinger Straße. Lagen, Decke und Aufmaß des Putzhauses gegen die echte Welt. */
import { ladeSpielwelt } from '../tools/spielwelt.js';
const w = await ladeSpielwelt('oental', 'milbingerhof=1');
const H = await import('../src/world/hofzufahrt.js');
const B = await import('../src/world/hofzufahrtbau.js');
const { baueAltbau } = await import('../src/world/altbau.js');
const { nimmOeffnungen } = await import('../src/world/hausaufnahme.js');
const { hoeheAufFlaeche } = await import('../src/world/lod.js');
const { imPolygon } = await import('../src/world/osm.js');

let ok = 0, fehler = 0;
const pruefe = (name: string, gut: boolean, wert = '') => { if (gut) ok++; else { fehler++; console.log(`✗ ${name} ${wert}`); } };
const hoehe = (x: number, z: number) => hoeheAufFlaeche(w.feld, x, z);

for (const [u, v] of [[0, 0], [2.4, -1.1], [-6, 11]]) { const [a, b] = H.inEinfahrt(...H.ausEinfahrt(u, v)); pruefe('Einfahrt und Welt gehen ineinander auf', Math.hypot(a - u, b - v) < .01, `${a} ${b}`); }

// Radspuren: zwei, im Abstand der Achse eines Wagens, tiefer als Mitte und Rand, aber nie unter dem Gelände.
const mittel = (u: number) => { let s = 0; for (let v = 1.5; v < 5; v += .1) s += H.deckenhub(u, v); return s / 35; };
pruefe('Spuren liegen tiefer als Mitte und Rand', [-1, 1].every(s => mittel(s * H.SPUR) < mittel(0) - .012 && mittel(s * H.SPUR) < mittel(s * 1.35) - .008), `${mittel(-H.SPUR)} ${mittel(0)}`);
pruefe('Spurbreite eines Wagens', 2 * H.SPUR > 1.3 && 2 * H.SPUR < 1.7);
let tief = Infinity, hoch = 0; for (let u = H.DECKE.u0; u <= H.DECKE.u1; u += .13) for (let v = H.DECKE.v0; v <= H.DECKE.v1; v += .13) { const h = H.deckenhub(u, v); tief = Math.min(tief, h); hoch = Math.max(hoch, h); }
pruefe('Decke liegt auf dem Gelände und bleibt ohne Stufe begehbar', tief > .004 && hoch < .08, `${tief} ${hoch}`);

const decke = B.baueDecke(hoehe), n = decke.getAttribute('normal'); let unten = 0; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) unten++;
pruefe('Decke schaut nach oben', unten === 0, `${unten}`);
pruefe('Decke bleibt klein', decke.index!.count / 3 < 40000, `${decke.index!.count / 3}`);

const p = H.pflanzen(), s = H.steine(), alle = [...p, ...s.gross, ...s.kies, ...H.laub()], ringe = w.welt.gebaeude.map(g => g.punkte.map(q => w.nachWelt(q)));
pruefe('Nichts wächst oder liegt auf der Fahrbahn', p.every(q => q.v > H.bordkante(q.u)) && s.gross.every(q => q.v > H.bordkante(q.u)));
pruefe('Nichts liegt in einem Haus', alle.every(q => { const o = H.ausEinfahrt(q.u, q.v); return !ringe.some(r => Math.hypot(r[0][0] - o[0], r[0][1] - o[1]) < 40 && imPolygon(o, r)); }));
pruefe('In den Radspuren steht kaum Gras', p.filter(q => !q.spaet && H.bodenlage(q.u, q.v).rad > .7).length < p.length * .02);
pruefe('Der Mittelstreifen ist bewachsen', p.filter(q => H.bodenlage(q.u, q.v).mitte > .5).length > 150);
const dreiecke = p.reduce((z, q) => z + ({ rasen: 104, saum: 222, dolde: 384, garbe: 252, klee: 426, salbei: 616 })[q.art], 0);
pruefe('Bewuchs bleibt im Rahmen', dreiecke < 400000, `${dreiecke}`);
pruefe('Gleiche Saat, gleiche Lagen', JSON.stringify(H.pflanzen()) === JSON.stringify(p));
pruefe('Grasteppich weicht der Decke und dem Pfad zur Tür', H.einfahrtwuchs(...H.ausEinfahrt(H.SPUR, 3))!.dichte < .1 && H.einfahrtwuchs(...H.ausEinfahrt(8, 13.5))!.dichte > .8);
pruefe('Der Pfad endet an der Haustür', H.pfadabstand(...H.inEinfahrt(H.HAUSTUER.x, H.HAUSTUER.z)) < 1.2, `${H.inEinfahrt(H.HAUSTUER.x, H.HAUSTUER.z)}`);
pruefe('Alte Einfahrt entfällt, die Straße bleibt', H.ohneAlteEinfahrt([0, 1, 2, 3, 4, 5], i => H.ausEinfahrt(i % 3 * .1, i < 3 ? 3 : -2))?.length === 3);

// Ausgebrochene Decke: Beide Enden und der Rand gegenüber liegen innerhalb des Ausschnitts, die Mitte vor der Einfahrt bleibt heil.
let rand = 0; for (let q = H.DECKE.v0; q < .3; q += .1) for (const u of [H.DECKE.u0, H.DECKE.u1]) if (H.bruchabstand(u, q) > 0) rand++;
for (let u = H.DECKE.u0; u < H.DECKE.u1; u += .1) if (H.bruchabstand(u, H.DECKE.v0) > 0) rand++;
pruefe('Die Decke endet nirgends am geraden Ausschnitt', rand === 0, `${rand}`);
pruefe('Vor der Einfahrt ist die Decke heil', [-3, -1, 1, 3].every(u => [-.4, -1.5, -2.6].every(q => H.bruchabstand(u, q) > .1)));
const kante = decke.getAttribute('kante'), ou = decke.getAttribute('uv'); let fern = 0, stirn = 0; for (let q = 0; q < kante.count; q++) { if (kante.getY(q) > 0) stirn++; else if (H.bruchabstand(ou.getX(q), ou.getY(q)) < -.05) fern++; }
pruefe('Netz folgt der Bruchkante und hat eine Stirn', fern === 0 && stirn > 200, `${fern} ${stirn}`);
pruefe('Bewuchs und Straßennetz kennen dieselbe Bruchkante', H.aufDecke(...H.ausEinfahrt(0, -2)) && !H.aufDecke(...H.ausEinfahrt(-8.8, -2)) && !H.aufDecke(...H.ausEinfahrt(9, -2)));
const risse = H.risse(), bild = B.maleRisse(); let offen = 0; for (let q = 0; q < bild.daten.length; q += 4) if (bild.daten[q] > 127) offen++;
pruefe('Risse laufen nur über die Decke', risse.length > 60 && risse.every(r => r.punkte.every(([u, q]) => H.bruchabstand(u, q) > -.3 && q < H.bordkante(u) + .3)));
pruefe('Die Decke ist gerissen, nicht zerfallen', offen / (bild.daten.length / 4) > .002 && offen / (bild.daten.length / 4) < .05, `${offen / (bild.daten.length / 4)}`);
const zone = H.bruchzone(), frei = zone.schollen.filter(q => !q.beton);
pruefe('Lose Schollen liegen vor der Bruchkante, nicht auf der Decke', frei.length > 60 && frei.every(q => H.bruchabstand(q.u, q.v) < 0));
pruefe('Der Gang in der Straßenmitte bleibt frei', frei.filter(q => Math.abs(q.v + 2.1) < .3 && q.r > .1).length < 6 && zone.gras.filter(q => q.art === 'saum' && Math.abs(q.v + 2.1) < .3).length === 0);
pruefe('Gras der Bruchzone bleibt im Rahmen', zone.gras.length > 200 && zone.gras.length < 900, `${zone.gras.length}`);

const i = w.welt.gebaeude.findIndex(g => imPolygon([H.PUTZHAUS.x, H.PUTZHAUS.z], g.punkte.map(q => w.nachWelt(q)))), o = nimmOeffnungen(() => w.baueHaus(i));
pruefe('Das Putzhaus meldet Fenster und Tür', o.fenster.length >= 6 && !!o.tuer, `${o.fenster.length}`);
const m = H.putzhausmass(o, o.tuer!.unten), umriss = w.umrisse(i)[0], weit = Math.max(...m.umriss.map(q => Math.min(...umriss.map((a, k) => { const b = umriss[(k + 1) % umriss.length], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ex + (q[1] - a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(q[0] - a[0] - ex * t, q[1] - a[1] - ez * t); }))));
pruefe('Begradigter Grundriss bleibt am amtlichen', weit < 1, `${weit}`);
const bau = baueAltbau(m, { saat: 1507, grund: hoehe }); bau.wand.computeBoundingBox(); const box = bau.wand.boundingBox!;
pruefe('Firsthöhe wie im LoD2-Modell', Math.abs(box.max.y - m.boden - H.PUTZHAUS.first) < .7, `${box.max.y - m.boden}`);
pruefe('Läden an jedem Fenster', B.baueLaeden(m.fenster, m.tuer).getAttribute('position').count > m.fenster.length * 200);
const efeu = H.putzefeu(m); pruefe('Efeu lässt Tür und Fenster frei', efeu.length > 40 && efeu.every(k => Math.hypot(k.ort[0] - m.tuer!.x, k.ort[2] - m.tuer!.z) > m.tuer!.breite / 2 + .3 || k.ort[1] > m.tuer!.oben), `${efeu.length}`);
console.log(`Hofzufahrt: ${ok} bestanden, ${fehler} Fehler`);
if (fehler) process.exit(1);
