/**
 * Ruckler zuordnen: Was geschah in Bildern über 90 ms? Zwei Quellen, die sich ergänzen:
 *   - in der Seite: Zeit je useFrame und je Art von WebGL-Aufruf, dazu die hochgeladenen Bytes;
 *   - die Aufzeichnung des Browsers: Shaderbau, Hochladen und Warten im Grafikprozess, Speicherbereinigung, React.
 * Aufruf über `strecken.mjs --spieler --ruckler <ordner>`. Die Aufzeichnung kostet Bildzeit: nur zuordnen, nicht damit abnehmen.
 */
import { readFileSync } from 'node:fs';

export const SPURARTEN = ['toplevel', 'gpu', 'gpu.angle', 'gpu.service', 'v8', 'devtools.timeline', 'blink.user_timing', 'disabled-by-default-gpu.service'];

/** Im Browser: zählt je Bild und meldet lange Bilder samt den fünf davor (die Grafikkarte hinkt einige Bilder nach). */
export function rucklerspur(grenze = 90) {
  let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
  const s = wurzel.getState(), gl = s.gl.getContext(), info = s.gl.info, faelle = window.__ruckler = [];
  const leer = () => ({ gl: {}, haken: {}, erst: [], texturen: info.memory.textures, geometrien: info.memory.geometries, programme: info.programs.length });
  let jetzt = leer(); const letzte = [];
  const bytes = a => { let n = 0; for (const e of a) if (e?.byteLength) n = Math.max(n, e.byteLength); else if (e?.width && e?.height) n = Math.max(n, e.width * e.height * 4); return n; };
  for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap', 'bufferData', 'bufferSubData',
    'compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'readPixels', 'clientWaitSync', 'blitFramebuffer', 'renderbufferStorage', 'renderbufferStorageMultisample', 'checkFramebufferStatus']) {
    const f = gl[name]; if (!f) continue;
    gl[name] = function (...a) { const t = performance.now(), r = f.apply(gl, a), ms = performance.now() - t, e = jetzt.gl[name] ??= [0, 0, 0, 0]; e[0]++; e[1] += ms; e[2] += /^(tex|buffer|compressed)/.test(name) ? bytes(a) : 0; e[3] = Math.max(e[3], ms); return r; };
  }
  // Erste Zeichnung je Programm, Zeichenziel und Mischart: Dafür baut Metal eine Pipeline, ohne dass das Spiel einen teuren Aufruf sieht.
  const gepaart = new WeakMap(); let programm = null, ziel = null;
  const nutze = gl.useProgram, binde = gl.bindFramebuffer;
  gl.useProgram = function (p) { programm = p; return nutze.call(gl, p); };
  gl.bindFramebuffer = function (a, f) { if (a !== gl.READ_FRAMEBUFFER) ziel = f; return binde.call(gl, a, f); };
  // Metal baut je Eckpunktformat und Farbmaske eine eigene Pipeline, auch bei bekanntem Programm.
  const formate = new WeakMap(), grund = {}; let vao = grund, maske = 'tttt', misch = '', tiefe = 't';
  const format = () => { let f = formate.get(vao); if (!f) formate.set(vao, f = {}); return f; };
  for (const [name, setze] of [['bindVertexArray', v => { vao = v ?? grund; }], ['colorMask', (...b) => { maske = b.map(x => x ? 't' : 'f').join(''); }],
    // Auch Mischfunktion, Tiefenschreiben und Zeichenart gehören zur Pipeline.
    ['blendFuncSeparate', (...b) => { misch = b.join('/'); }], ['blendFunc', (...b) => { misch = b.join('/'); }], ['depthMask', x => { tiefe = x ? 't' : 'f'; }],
    ['vertexAttribPointer', (i, g, a, n, s) => { (format()[i] ??= {}).p = `${g}:${a}${n ? 'n' : ''}:${s}`; }], ['vertexAttribIPointer', (i, g, a, s) => { (format()[i] ??= {}).p = `i${g}:${a}:${s}`; }],
    ['enableVertexAttribArray', i => { (format()[i] ??= {}).an = 1; }], ['disableVertexAttribArray', i => { (format()[i] ??= {}).an = 0; }], ['vertexAttribDivisor', (i, d) => { (format()[i] ??= {}).d = d; }]]) {
    const f = gl[name]; gl[name] = function (...a) { setze(...a); return f.apply(gl, a); }; }
  const layout = () => Object.entries(format()).filter(([, e]) => e.an).map(([i, e]) => `${i}=${e.p}/${e.d ?? 0}`).join(' ');
  const nummern = new WeakMap(); let nr = 0; const zahl = o => { if (!o) return 0; if (!nummern.has(o)) nummern.set(o, ++nr); return nummern.get(o); };
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = gl[name]; gl[name] = function (...a) {
    if (programm) { const k = `${zahl(ziel)}${gl.isEnabled(gl.BLEND) ? 'm' + misch : '-'}${maske}${gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE) ? 'd' : ''}${tiefe} ${a[0]} ${layout()}`; let s = gepaart.get(programm); if (!s) gepaart.set(programm, s = new Set()); if (!s.has(k)) { s.add(k); const q = info.programs.find(e => e.program === programm); jetzt.erst.push(`${q?.name || q?.type || '?'} ${q?.cacheKey.slice(-50) ?? ''} Ziel ${k} ${a[1]}`); } }
    return f.apply(gl, a); }; }
  const umhuellt = new WeakSet();
  const umhuelle = () => { for (const e of s.internal.subscribers) { if (umhuellt.has(e.ref)) continue; const ref = e.ref;
    e.ref = { get current() { const f = ref.current; return (...a) => { const t = performance.now(); try { return f(...a); } finally { const ms = performance.now() - t; if (ms > 2) { const k = `${e.priority} ${String(f).replace(/\s+/g, ' ').slice(0, 110)}`; jetzt.haken[k] = (jetzt.haken[k] ?? 0) + ms; } } }; } }; umhuellt.add(e.ref); } };
  let davor = performance.now();
  const takt = z => {
    const t = performance.now(), ms = t - davor;
    Object.assign(jetzt, { ms, x: s.camera.position.x, z: s.camera.position.z, neuTex: info.memory.textures - jetzt.texturen, neuGeo: info.memory.geometries - jetzt.geometrien, neuProg: info.programs.length - jetzt.programme });
    letzte.push(jetzt);
    if (ms > grenze) { performance.measure('ruckler', { start: davor, end: t }); faelle.push(letzte.slice(-6)); }
    if (letzte.length > 6) letzte.shift();
    jetzt = leer(); davor = t; umhuelle(); requestAnimationFrame(takt);
  };
  umhuelle(); requestAnimationFrame(takt);
}

/** Meldet je Ruckler die Bilder davor und das Bild selbst. */
export function berichteSeite(faelle) {
  const zeilen = [];
  faelle.forEach((bilder, nr) => bilder.forEach((b, i) => {
    const gl = Object.entries(b.gl).filter(([, e]) => e[1] > 2 || e[2] > 5e5).sort((p, q) => q[1][1] - p[1][1]).slice(0, 6).map(([n, e]) => `${n} ${e[0]}× ${e[1].toFixed(0)} ms${e[2] ? ` ${(e[2] / 1048576).toFixed(1)} MB` : ''} (längster ${e[3].toFixed(0)})`);
    const haken = Object.entries(b.haken).filter(([, ms]) => ms > 5).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([n, ms]) => `${ms.toFixed(0)} ms ${n}`);
    if (b.erst?.length) haken.push(...b.erst.slice(0, 8).map(e => 'erste Zeichnung: ' + e));
    zeilen.push(`${i === bilder.length - 1 ? `Ruckler ${nr + 1}` : '   davor'}: ${b.ms.toFixed(0)} ms bei Kamera ${b.x.toFixed(1)}/${b.z.toFixed(1)} | neu: ${b.neuTex} Texturen, ${b.neuGeo} Geometrien, ${b.neuProg} Programme | ${gl.join('; ') || 'kein GL-Aufruf über 2 ms'}${haken.length ? '\n      ' + haken.join('\n      ') : ''}`);
  }));
  return zeilen;
}

/** Eigenzeit je Ereignis, Prozess und Faden im Fenster jedes Rucklers. */
export function werteSpurAus(datei, oben = 9) {
  const alle = JSON.parse(readFileSync(datei, 'utf8')); const e = alle.traceEvents ?? alle;
  const prozess = new Map(), faden = new Map(), jeFaden = new Map(), fenster = [], offen = new Map();
  for (const q of e) {
    if (q.name === 'process_name') prozess.set(q.pid, q.args.name); else if (q.name === 'thread_name') faden.set(`${q.pid}:${q.tid}`, q.args.name);
    else if (q.name === 'ruckler' && q.ph === 'b') offen.set(`${q.pid}:${q.id ?? q.id2?.local}`, q.ts);
    else if (q.name === 'ruckler' && q.ph === 'e') fenster.push([offen.get(`${q.pid}:${q.id ?? q.id2?.local}`), q.ts]);
    else if (q.ph === 'X' || q.ph === 'B' || q.ph === 'E') { const k = `${q.pid}:${q.tid}`; if (!jeFaden.has(k)) jeFaden.set(k, []); jeFaden.get(k).push(q); }
  }
  const strecken = new Map();
  for (const [k, l] of jeFaden) { l.sort((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0)); const fertig = [], stapel = [];
    for (const q of l) { if (q.ph === 'X') fertig.push([q.ts, q.ts + (q.dur ?? 0), q]); else if (q.ph === 'B') stapel.push(q); else { const a = stapel.pop(); if (a) fertig.push([a.ts, q.ts, a]); } }
    strecken.set(k, fertig.filter(f => f[1] - f[0] > 200).sort((a, b) => a[0] - b[0] || b[1] - a[1])); }
  const zeilen = [];
  fenster.sort((a, b) => a[0] - b[0]).forEach(([von, bis], nr) => {
    zeilen.push(`Ruckler ${nr + 1}: ${((bis - von) / 1000).toFixed(0)} ms`);
    for (const [k, l] of strecken) { const summe = new Map(), kette = []; let belegt = 0;
      for (const [a0, b0, q] of l) { const a = Math.max(a0, von), b = Math.min(b0, bis); if (b <= a) continue;
        while (kette.length && kette.at(-1)[1] <= a0) kette.pop();
        const d = q.args?.data ?? q.args ?? {}, zusatz = d.functionName || d.type || d.name || d.url?.slice?.(-50) || d['src_func'] || ''; const n = `${q.name}${zusatz ? ` [${String(zusatz).slice(0, 60)}]` : ''}`;
        summe.set(n, (summe.get(n) ?? 0) + b - a); if (kette.length) summe.set(kette.at(-1)[2], summe.get(kette.at(-1)[2]) - (b - a)); else belegt += b - a; kette.push([a0, b0, n]); }
      if (belegt < 15000) continue;
      zeilen.push(`  ${prozess.get(+k.split(':')[0]) ?? '?'} / ${faden.get(k) ?? k}: ${(belegt / 1000).toFixed(0)} ms belegt — ${[...summe].filter(([, u]) => u > 3000).sort((p, q) => q[1] - p[1]).slice(0, oben).map(([n, u]) => `${n} ${(u / 1000).toFixed(0)}`).join('; ')}`); }
  });
  return zeilen;
}
