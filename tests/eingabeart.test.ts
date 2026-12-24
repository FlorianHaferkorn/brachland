import assert from 'node:assert/strict';
import { bindeEingabeart, eingabeart, kampfhinweis, markenhinweis, padTaste } from '../src/ui/eingabeart.js';

const fenster = new EventTarget();
const ab = bindeEingabeart(fenster);
const taste = (code: string) => fenster.dispatchEvent(Object.assign(new Event('keydown'), { code }));
const zeiger = (pointerType: string) => fenster.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType }));
assert.equal(eingabeart(), 'tasten');
taste('Pad:RB'); assert.equal(eingabeart(), 'pad');
zeiger('touch'); assert.equal(eingabeart(), 'pad', 'ein Finger ist keine Tastatur');
taste('KeyW'); assert.equal(eingabeart(), 'tasten');
taste('Pad:X'); zeiger('mouse'); assert.equal(eingabeart(), 'tasten');
ab(); taste('Pad:X'); assert.equal(eingabeart(), 'tasten');

// Am Pad steht keine Tastaturtaste, und jede genannte Aktion hat wirklich einen Knopf.
const pad = kampfhinweis('pad');
assert.doesNotMatch(pad, /\b(J|I|K|U|Q|E|V|C|Shift|RMT|Maus|Pfeile)\b/);
for (const a of ['angriff_leicht', 'angriff_schwer', 'rolle', 'block', 'reinigen', 'zielen', 'waffe_tausch', 'trinken']) assert.ok(padTaste(a), a);
assert.match(pad, /LB \+ rechter Stick Linie/);
assert.equal(pad.split(' · ').some(t => t.startsWith(' ')), false);
assert.match(kampfhinweis('tasten'), /^J leicht · I schwer/);
assert.equal(markenhinweis('greifbar', 'pad'), 'X — greifen');
assert.equal(markenhinweis('kanal', 'pad'), 'im Griff — B löst');
assert.equal(markenhinweis('greifbar', 'tasten'), 'F — greifen');
assert.equal(markenhinweis('aus', 'pad'), '');
console.log('eingabeart: ok');
