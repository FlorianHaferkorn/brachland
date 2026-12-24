/** D953 — Bewegungen nach Aufnahmen: Auswahl der Parade, gleiche Dauern und Knoten wie die Vorgabe. */
import { readFileSync } from 'node:fs';
import { deckungsart, DECKUNGSCLIP, mitVideoclips, VIDEO_HELD, VIDEO_WOLF } from '../src/spieler/videoclips.js';

let bestanden = 0, gescheitert = 0;
const pruefe = (name: string, gut: boolean, info = '') => { if (gut) bestanden++; else { gescheitert++; console.log(`✗ ${name} ${info}`); } };

const ich = { x: 0, z: 0 };
const g = (phase: string, z: number, schlagLinie?: string, mensch = false) => ({ phase, x: 0, z, schlagLinie, werte: { mensch: mensch ? {} : undefined } }) as never;
pruefe('Biss: tiefe Parade', deckungsart(ich, [g('vorlauf', -2)]) === 'tief');
pruefe('Aufbäumen von oben: hohe Parade', deckungsart(ich, [g('aktiv', -2, 'oben')]) === 'hoch');
pruefe('Mensch von oben und von links im Bild: hoch', (['oben', 'links'] as const).every(l => deckungsart(ich, [g('vorlauf', -2, l, true)]) === 'hoch'));
pruefe('Mensch von rechts im Bild: rechts', deckungsart(ich, [g('vorlauf', -2, 'rechts', true)]) === 'rechts');
{
  const w = (linie: 'oben' | 'unten' | 'links' | 'rechts') => ({ ...ich, linie });
  pruefe('Gewählte Linie geht vor der des Angriffs, auch wenn sie falsch ist (D832)', deckungsart(w('rechts'), [g('vorlauf', -2, 'links', true)]) === 'rechts' && deckungsart(w('unten'), [g('vorlauf', -2, 'oben', true)]) === 'tief');
  pruefe('Gewählte Linie wechselt das Bild auch ohne Angriff und ohne Gegner', deckungsart(w('links'), [g('bereit', -2, undefined, true)], 'rechts') === 'hoch' && deckungsart(w('rechts'), [], 'hoch') === 'rechts');
  pruefe('Gegen Tiere bleibt sie tief, ausser nach oben', deckungsart(w('rechts'), [g('vorlauf', -2, 'links')]) === 'tief' && deckungsart(w('oben'), [g('vorlauf', -2, 'links')]) === 'hoch');
}
pruefe('Mensch von unten: tief', deckungsart(ich, [g('vorlauf', -2, 'unten', true)]) === 'tief');
pruefe('Wer ausholt, geht vor den Näheren', deckungsart(ich, [g('bereit', -1), g('vorlauf', -3, 'rechts', true)]) === 'rechts');
pruefe('Ohne neuen Angriff bleibt die gezeigte Parade', deckungsart(ich, [g('erholung', -1)], 'rechts') === 'rechts');
pruefe('Ein neuer Angriff wechselt sie', deckungsart(ich, [g('vorlauf', -1)], 'rechts') === 'tief');
pruefe('Gefallene zählen nicht, ohne Gegner hoch', deckungsart(ich, [g('gefallen', -1)]) === 'hoch' && deckungsart(ich, []) === 'hoch');

type Gltf = { animations: { name: string; samplers: { input: number }[] }[]; accessors: { count: number; max?: number[] }[]; nodes: { name: string }[]; meshes?: unknown[]; images?: unknown[] };
const lies = (p: string): Gltf => { const b = readFileSync(p); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
const dauern = (d: Gltf) => new Map(d.animations.map(a => [a.name, Math.max(...a.samplers.map(s => d.accessors[s.input].max![0]))]));
for (const [alt, neu, eigen] of [['public/figuren/held/held-clips.glb', 'public' + VIDEO_HELD, ['Klinge_Parade_Tief', 'Klinge_Parade_Rechts', 'Koerper_Ergeben', 'Gegner_Hieb_A', 'Gegner_Hieb_B']], ['public/creatures/k7-wolf-fein.glb', 'public' + VIDEO_WOLF, []]] as const) {
  const a = lies(alt), n = lies(neu), A = dauern(a), N = dauern(n);
  const fehlt = [...N].filter(([k, d]) => !(eigen as readonly string[]).includes(k) && !(Math.abs((A.get(k) ?? -1) - d) < .003)).map(([k, d]) => `${k} ${A.get(k)?.toFixed(3)}/${d.toFixed(3)}`);
  pruefe(`${neu}: ersetzt nur Clips der Vorgabe, gleiche Dauer (Trefferzeiten sind Kampfwerte)`, N.size > eigen.length && fehlt.length === 0, fehlt.join(', '));
  pruefe(`${neu}: eigene Clips sind dabei und nicht in der Vorgabe`, eigen.every(k => N.has(k) && !A.has(k)));
  pruefe(`${neu}: kein Netz und kein Bild doppelt`, !n.meshes?.length && !n.images?.length);
  const knoten = new Set(a.nodes.map(k => k.name)), fremd = n.nodes.filter(k => !knoten.has(k.name)).map(k => k.name);
  pruefe(`${neu}: gleiche Knoten wie die Vorgabe`, fremd.length === 0, fremd.join());
  if (eigen.length) for (const c of ['Roll', 'Koerper_Rolle', 'Kampf_Rueckstoss', 'HitRecieve', 'Death']) pruefe(`${c} ist gebaut (D955)`, N.has(c));
  if (eigen.length) for (const c of Object.values(DECKUNGSCLIP)) pruefe(`${c} ist gebaut`, N.has(c));
}
{
  const m = mitVideoclips([{ name: 'A', v: 1 }, { name: 'B', v: 1 }], [{ name: 'B', v: 2 }, { name: 'C', v: 2 }]);
  pruefe('Überlagern: gleichnamige ersetzt, andere bleiben, neue kommen dazu', m.map(c => c.name + c.v).join() === 'A1,B2,C2');
}
console.log(`Videoclips: ${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
