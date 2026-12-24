/**
 * D1052: Das befallene Tier ist verdreckt, das gereinigte sauber. Im Zielbild unterscheiden sich beide Felle fast nur unten: Die Pfote hat
 * am kranken Wolf ein Viertel der Helligkeit, die Schnauze gut die Hälfte, Kragen und Lauf sind fast gleich. Beim Schütteln fällt der Schlamm mit dem Befall ab.
 *
 * Kein eigenes Bild und kein weiterer Zeichenaufruf: Der Schmutz ist ein Faktor auf die Fellfarbe, abhängig von der Höhe in der Bindehaltung.
 * Eine gehobene Pfote bleibt deshalb schmutzig.
 *
 * D1056: Dazu nasses, verklebtes Fell rings um die Wunde, dunkler und kontrastreicher. Der Rand ist verrauscht und läuft in Strähnen aus, es entsteht kein Ring.
 */
import { Color, type Material, type Mesh, type Object3D } from 'three';

/** `hoch`/`tief`: Höhe (m), ab der er beginnt, und ab der er voll deckt. `fang`: Schnauze von/bis in z, von/bis in y, Stärke. `ton`: Faktor auf die Farbe. */
export interface Schmutzmass { netze: readonly string[]; hoch: number; tief: number; fang?: readonly [number, number, number, number, number]; ton: readonly [number, number, number]; nass?: Nassmass }
/** `mitte`: y und z der Wunde; `streck`: Länge zu Höhe; `radius` (m) bis zum Wundrand; `gegen`: x von/bis zur gesunden Seite; `aus`: Auslauf (m) ab dem Rand; `bauch`: y von/bis. `mittel`: Helligkeit, um die der Kontrast steigt. */
export interface Nassmass { mitte: readonly [number, number]; streck: number; radius: number; gegen: readonly [number, number]; aus: number; bauch: readonly [number, number]; ton: readonly [number, number, number]; kontrast: number; mittel: number }
export interface Schmutz { setze(anteil: number): void; loese(): void }

const z = (v: number) => v.toFixed(4);
/** Anteil 0 bis 1 an einer Stelle der Bindehaltung; derselbe Ausdruck steht im Schatter. Für Tests. */
export function schmutzAn(m: Schmutzmass, x: number, y: number, tiefe: number): number {
  const glatt = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a)));   // von a (0) nach b (1)
    return t * t * (3 - 2 * t); };
  const h = glatt(m.hoch, m.tief, y), rau = .5 * Math.sin(x * 61) * Math.sin(y * 47) * Math.sin(tiefe * 53), f = m.fang ? glatt(m.fang[0], m.fang[1], tiefe) * glatt(m.fang[2], m.fang[3], y) * m.fang[4] : 0;
  return Math.max(0, Math.min(1, Math.max(h, f) * (1 + rau)));
}

/** Wie nass das Fell an einer Stelle der Bindehaltung ist, 0 bis 1; derselbe Ausdruck steht im Schatter. Für Tests. */
export function naesseAn(m: Nassmass, x: number, y: number, tiefe: number): number {
  const glatt = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, s = Math.sin;
  const d = Math.hypot((tiefe - m.mitte[1]) / m.streck, y - m.mitte[0]) - m.radius + .6 * glatt(m.gegen[0], m.gegen[1], x)
    + .055 * s(tiefe * 23 + 2.1 * s(y * 19)) * s(y * 29 + 27.3 * x) + .035 * s(tiefe * 71 + x * 37) * s(y * 83);
  return (1 - glatt(-.02, m.aus, d)) * glatt(m.bauch[0], m.bauch[1], y);
}

/**
 * Gibt jedem Fellnetz unter `wurzel` seinen Schmutz (1 = verdreckt, 0 = sauber). Tiere aus derselben Vorlage teilen sich das Material, deshalb
 * bekommt jedes ein eigenes; mit `klonen: false` ist das schon geschehen (Kampfplatz). Das Programm auf der Grafikkarte bleibt gemeinsam.
 */
export function beschmutze(wurzel: Object3D, m: Schmutzmass, anteil: number, klonen = true): Schmutz {
  const staerke = { value: anteil }, ton = { value: new Color().setRGB(...m.ton) }, eigene: Material[] = [];
  const stufe = (a: number, b: number, v: string) => `(1.0 - smoothstep(${z(Math.min(a, b))}, ${z(Math.max(a, b))}, ${v}))`;   // GLSL verlangt die untere Grenze zuerst; alle vier Grenzen fallen
  const rein = `float sH = ${stufe(m.hoch, m.tief, 'position.y')};` + (m.fang ? ` sH = max(sH, ${stufe(m.fang[0], m.fang[1], 'position.z')} * ${stufe(m.fang[2], m.fang[3], 'position.y')} * ${z(m.fang[4])});` : '')
    + ' vSchmutz = clamp(sH * (1.0 + .5 * sin(position.x * 61.0) * sin(position.y * 47.0) * sin(position.z * 53.0)), 0.0, 1.0);';
  const N = m.nass, nassRein = !N ? '' : `
  float nD = length(vec2((position.z - (${z(N.mitte[1])})) / ${z(N.streck)}, position.y - ${z(N.mitte[0])})) - ${z(N.radius)} + .6 * smoothstep(${z(N.gegen[0])}, ${z(N.gegen[1])}, position.x);
  nD += .055 * sin(position.z * 23.0 + 2.1 * sin(position.y * 19.0)) * sin(position.y * 29.0 + 27.3 * position.x) + .035 * sin(position.z * 71.0 + position.x * 37.0) * sin(position.y * 83.0);
  vNass = (1.0 - smoothstep(-0.0200, ${z(N.aus)}, nD)) * smoothstep(${z(N.bauch[0])}, ${z(N.bauch[1])}, position.y);`;
  const nassFarbe = !N ? '' : `
  diffuseColor.rgb *= mix(vec3(1.0), vec3(${N.ton.map(z).join(', ')}) * pow(clamp(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / ${z(N.mittel)}, .25, 3.0), ${z(N.kontrast)}), vNass * uSchmutz);`;
  wurzel.traverse(o => {
    const n = o as Mesh; if (!n.isMesh || !m.netze.includes(n.name)) return;
    const s = klonen ? (n.material as Material).clone() : n.material as Material, vorher = s.onBeforeCompile, schluessel = s.customProgramCacheKey();
    s.onBeforeCompile = function (shader, renderer) {
      vorher.call(this, shader, renderer); shader.uniforms.uSchmutz = staerke; shader.uniforms.uSchmutzton = ton;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying float vSchmutz;${N ? ' varying float vNass;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n  ${rein}${nassRein}`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vSchmutz; uniform float uSchmutz; uniform vec3 uSchmutzton;${N ? ' varying float vNass;' : ''}`).replace('#include <color_fragment>', `#include <color_fragment>${nassFarbe}\n  diffuseColor.rgb *= mix(vec3(1.0), uSchmutzton, vSchmutz * uSchmutz);`);
    };
    s.customProgramCacheKey = () => `${schluessel}-schmutz-${m.hoch}-${m.tief}-${m.fang?.join('_') ?? ''}${N ? `-nass-${[N.mitte, N.streck, N.radius, N.gegen, N.aus, N.bauch, N.ton, N.kontrast, N.mittel].flat().join('_')}` : ''}`;
    if (klonen) { n.material = s; eigene.push(s); }
  });
  return { setze(a) { staerke.value = Math.max(0, Math.min(1, a)); }, loese() { for (const s of eigene) s.dispose(); } };
}
