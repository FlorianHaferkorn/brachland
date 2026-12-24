/**
 * Buch über den Grafikspeicher einer Seite (D1109): schreibt jeden WebGL-Aufruf mit, der Speicher anlegt oder freigibt.
 *
 * `fuehreBuch` läuft in der Seite, bevor das Spiel startet (`addInitScript`), und benutzt deshalb nichts von außerhalb.
 * Gezählt wird, was die Aufrufe verlangen: Maß × Bytes je Bildpunkt × Lagen × Mipstufen × Abtastungen. Was der Treiber daraus
 * macht (Ausrichtung, eigene Kopien, Kompression der Renderziele), weiß der Browser nicht.
 */
export function fuehreBuch(fenster) {
  const F = fenster, P = F.WebGL2RenderingContext.prototype;
  /** Bytes je Bildpunkt nach internem Format. RGB8 zählt wie RGBA8, weil Metal kein Format mit drei Bytes kennt. */
  const BYTE = { 0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C41: 4, 0x8C43: 4, 0x822D: 2, 0x822F: 4, 0x881B: 8, 0x881A: 8, 0x822E: 4, 0x8230: 8, 0x8815: 16, 0x8814: 16,
    0x8C3A: 4, 0x8C3D: 4, 0x8059: 4, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x1908: 4, 0x1907: 4, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x8D62: 2, 0x8056: 2,
    0x8236: 4, 0x823C: 8, 0x8D7C: 4, 0x8D70: 16, 0x8232: 1, 0x8234: 2, 0x906F: 4 };
  const NAME = { 0x8229: 'R8', 0x822B: 'RG8', 0x8051: 'RGB8', 0x8058: 'RGBA8', 0x8C43: 'sRGBA8', 0x8C41: 'sRGB8', 0x822D: 'R16F', 0x822F: 'RG16F', 0x881A: 'RGBA16F', 0x822E: 'R32F',
    0x8814: 'RGBA32F', 0x8C3A: 'R11G11B10F', 0x81A6: 'D24', 0x8CAC: 'D32F', 0x88F0: 'D24S8', 0x1908: 'RGBA', 0x81A5: 'D16' };
  const objekte = new Map(), einheiten = new Map(), puffer = new Map(), renderpuffer = { jetzt: null };
  let einheit = 0, nummer = 0, unbekannt = 0;
  const quellen = new WeakMap(); // Bildquelle → Herkunft
  const kopien = new Map();      // CPU-Quellen nach dem Hochladen: Nummer → { ref, byte, art, was }
  const schonKopie = new WeakSet();
  const merkeKopie = (o, byte, art, was) => { if (!o || schonKopie.has(o) || !byte) return; schonKopie.add(o); kopien.set(++nummer, { ref: new F.WeakRef(o), byte, art, was }); };
  const neu = (o, art) => { let e = objekte.get(o); if (!e) objekte.set(o, e = { nr: ++nummer, art, byte: 0, seit: F.performance.now() }); return e; };
  const flaeche = z => (z >= 0x8515 && z <= 0x851A ? 0x8513 : z);
  const gebunden = ziel => einheiten.get(einheit + ':' + flaeche(ziel)) ?? null;
  const je = f => { const b = BYTE[f]; if (!b) { unbekannt++; return 4; } return b; };
  const summe = e => { let s = 0; for (const x of Object.values(e.stufen ?? {})) s += x; e.byte = s; };
  const herkunft = q => {
    if (!q) return undefined;
    if (q instanceof F.HTMLImageElement) return { was: q.currentSrc || q.src, byte: q.naturalWidth * q.naturalHeight * 4, o: q, art: 'Bildelement' };
    if (q instanceof F.ImageBitmap) return { was: quellen.get(q) ?? 'Bitmap ohne Herkunft', byte: q.width * q.height * 4, o: q, art: 'Bitmap' };
    if (F.HTMLCanvasElement && q instanceof F.HTMLCanvasElement) return { was: 'Leinwand', byte: q.width * q.height * 4, o: q, art: 'Leinwand' };
    if (ArrayBuffer.isView(q)) return { was: 'Daten', byte: q.buffer.byteLength, o: q.buffer, art: 'Texturdaten' };
    return undefined;
  };
  const speicher = (ziel, stufen, format, b, h, t) => {
    const o = gebunden(ziel); if (!o) return;
    const e = neu(o, 'Textur');
    Object.assign(e, { format: NAME[format] ?? '0x' + format.toString(16), b, h, t, mips: stufen, stufen: {} });
    const lagen = ziel === 0x8513 ? 6 : 1;
    for (let i = 0; i < stufen; i++) e.stufen[i] = Math.max(1, b >> i) * Math.max(1, h >> i) * (ziel === 0x806F ? Math.max(1, t >> i) : t) * je(format) * lagen;
    summe(e);
  };
  const huelle = (name, danach) => { const alt = P[name]; if (!alt) return; P[name] = function (...a) { const r = alt.apply(this, a); try { danach(a, r, this); } catch (f) { F.console.error('Speicherbuch ' + name, f); } return r; }; };
  huelle('activeTexture', ([u]) => { einheit = u; });
  huelle('bindTexture', ([z, o]) => { einheiten.set(einheit + ':' + z, o); });
  huelle('texStorage2D', ([z, s, f, b, h]) => speicher(z, s, f, b, h, 1));
  huelle('texStorage3D', ([z, s, f, b, h, t]) => speicher(z, s, f, b, h, t));
  const bild = (ziel, stufe, format, b, h, t, quelle, byte) => {
    const o = gebunden(ziel); if (!o) return;
    const e = neu(o, 'Textur'); e.stufen ??= {};
    e.stufen[(ziel - flaeche(ziel)) + ':' + stufe] = byte ?? b * h * t * je(format);
    if (!stufe) Object.assign(e, { format: NAME[format] ?? '0x' + format.toString(16), b, h, t });
    e.mips = Math.max(e.mips ?? 1, stufe + 1); summe(e); nimmQuelle(e, quelle);
  };
  const nimmQuelle = (e, q) => { const x = herkunft(q); if (!x) return; e.was = x.was; merkeKopie(x.o, x.byte, x.art, x.was); };
  huelle('texImage2D', a => (a.length > 6 ? bild(a[0], a[1], a[2], a[3], a[4], 1, a[8]) : bild(a[0], a[1], a[2], a[5].width, a[5].height, 1, a[5])));
  huelle('texImage3D', a => bild(a[0], a[1], a[2], a[3], a[4], a[5], a[9]));
  huelle('compressedTexImage2D', a => bild(a[0], a[1], a[2], a[3], a[4], 1, a[6], a[6]?.byteLength));
  huelle('texSubImage2D', a => { const o = gebunden(a[0]); if (o && objekte.has(o)) nimmQuelle(objekte.get(o), a.length > 7 ? a[8] : a[6]); });
  huelle('texSubImage3D', a => { const o = gebunden(a[0]); if (o && objekte.has(o)) nimmQuelle(objekte.get(o), a[10]); });
  huelle('generateMipmap', ([z]) => {
    const e = objekte.get(gebunden(z)); if (!e || e.mips > 1) return;
    const grund = e.byte; let s = grund; for (let b = e.b, h = e.h; b > 1 || h > 1;) { b = Math.max(1, b >> 1); h = Math.max(1, h >> 1); s += grund * (b * h) / (e.b * e.h); e.mips = (e.mips ?? 1) + 1; }
    e.byte = Math.round(s);
  });
  huelle('framebufferTexture2D', a => { const e = a[3] && objekte.get(a[3]); if (e) e.art = 'Renderziel'; });
  huelle('framebufferTextureLayer', a => { const e = a[2] && objekte.get(a[2]); if (e) e.art = 'Renderziel'; });
  huelle('deleteTexture', ([o]) => { if (o) objekte.delete(o); });
  huelle('bindRenderbuffer', ([, o]) => { renderpuffer.jetzt = o; });
  const rb = (n, f, b, h) => { if (!renderpuffer.jetzt) return; Object.assign(neu(renderpuffer.jetzt, 'Renderpuffer'), { format: NAME[f] ?? '0x' + f.toString(16), b, h, t: 1, mips: 1, proben: n, byte: b * h * je(f) * Math.max(1, n) }); };
  huelle('renderbufferStorage', a => rb(1, a[1], a[2], a[3]));
  huelle('renderbufferStorageMultisample', a => rb(a[1], a[2], a[3], a[4]));
  huelle('deleteRenderbuffer', ([o]) => { if (o) objekte.delete(o); });
  huelle('bindBuffer', ([z, o]) => { puffer.set(z, o); });
  huelle('bindVertexArray', (_a, _r, gl) => { puffer.set(0x8893, gl.getParameter(0x8895)); });
  huelle('bufferData', a => {
    const o = puffer.get(a[0]); if (!o) return;
    const e = neu(o, 'Puffer'); e.zweck = a[0] === 0x8893 ? 'Index' : 'Eckpunkte';
    e.byte = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength ?? 0;
    if (a[1] && typeof a[1] !== 'number') { const b = ArrayBuffer.isView(a[1]) ? a[1].buffer : a[1]; e.cpu = b.byteLength; merkeKopie(b, b.byteLength, 'Geometrie', e.zweck); }
  });
  huelle('deleteBuffer', ([o]) => { if (o) objekte.delete(o); });

  // Woher ein Bitmap kommt: Prüfsumme der gepackten Bilddatei, die das Werkzeug mit den Dateien im Projekt vergleicht.
  const altesBitmap = F.createImageBitmap;
  if (altesBitmap) F.createImageBitmap = async function (q, ...rest) {
    const b = await altesBitmap.call(this ?? F, q, ...rest);
    if (q instanceof F.Blob) try { quellen.set(b, 'sha1:' + [...new Uint8Array(await F.crypto.subtle.digest('SHA-1', await q.arrayBuffer()))].slice(0, 5).map(x => x.toString(16).padStart(2, '0')).join('')); } catch { /* ohne Herkunft */ }
    return b;
  };
  F.__speicherbuch = {
    objekte,
    liste: () => [...objekte.values()].map(({ stufen: _s, ...e }) => e),
    summe: () => { let s = 0; for (const e of objekte.values()) s += e.byte; return s; },
    /** Was von den hochgeladenen Daten im Arbeitsspeicher noch lebt. Vorher die Speicherbereinigung anstoßen. */
    kopien: () => [...kopien.values()].flatMap(k => { const o = k.ref.deref(); return !o || (o instanceof F.ImageBitmap && !o.width) ? [] : [{ byte: k.byte, art: k.art, was: k.was }]; }),
    unbekannt: () => unbekannt,
  };
}
