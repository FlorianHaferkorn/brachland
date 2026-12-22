/** Für seite.addInitScript. Nur die beiden Timer und Schreibvorgänge im Spielstand erfassen. */
export function markiereGang() {
  const intervall = window.setInterval;
  window.lichtzeiten = [];
  window.schreibzeiten = [];
  window.schreibfehler = [];
  window.setInterval = function (fn, ms, ...args) {
    if (typeof fn !== 'function' || (ms !== 2000 && ms !== 60000)) return intervall.call(this, fn, ms, ...args);
    return intervall.call(this, function (...werte) {
      window.lichtzeiten.push([performance.now(), ms]);
      return fn.apply(this, werte);
    }, ms, ...args);
  };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...args) {
    if (this.name !== 'spielstand') return put.apply(this, args);
    const t = performance.now();
    const anfrage = put.apply(this, args);
    const synchron = performance.now() - t;
    for (const art of ['complete', 'abort']) {
      this.transaction.addEventListener(art, () => {
        const liste = art === 'complete' ? window.schreibzeiten : window.schreibfehler;
        liste.push([t, performance.now(), args[1], synchron]);
      }, { once: true });
    }
    return anfrage;
  };
}

// Spanne in performance.now(), inklusive eventueller Treiberwartezeit. Keine GPU-Timer.
export function beginneLichtspur() {
  const szene = window.__szene;
  let wurzel;
  szene.traverse(o => { if (o.__r3f?.root) wurzel = o.__r3f.root; });
  const gl = wurzel?.getState().gl;
  if (!gl || window.__endeLichtspur) throw Error('Renderer fehlt oder Lichtspur bereits aktiv');
  const render = gl.render, setze = gl.setRenderTarget;
  const licht = [], hauptbild = [], nummer = new WeakMap();
  let nr = 0, lauf = null, fehler = 0;
  // Eine 128er Aufnahme ohne Tiefe, danach die interne 256er Quelle, dann 6 PMREM-Stufen.
  function ziel(z, seite = 0, stufe = 0) {
    if (z?.isWebGLCubeRenderTarget && z.width === 128 && !z.depthBuffer && seite === 0 && stufe === 0) {
      if (lauf) fehler++;
      lauf = {von:performance.now(), n:0, id:[]};
    }
    return setze.apply(this, arguments);
  }
  function zeichne(s, kamera) {
    if (s === szene && kamera === wurzel.getState().camera) {
      const beginn = performance.now();
      try { return render.apply(this, arguments); }
      finally { hauptbild.push([beginn, performance.now()]); }
    }
    if (!lauf) return render.apply(this, arguments);
    const z = gl.getRenderTarget(), n = lauf.n;
    if (!z?.isWebGLCubeRenderTarget || z.width !== (n < 6 ? 128 : 256) ||
        gl.getActiveCubeFace() !== n % 6 || gl.getActiveMipmapLevel() !== Math.max(0, Math.floor(n / 6) - 2) ||
        !!z.texture.isPMREMTexture !== (n >= 12)) {
      fehler++;
      lauf = null;
      return render.apply(this, arguments);
    }
    if (n === 0 || n === 6 || n === 12) {
      if (!nummer.has(z)) nummer.set(z, ++nr);
      lauf.id.push(nummer.get(z));
    }
    if (n === 0) {
      const himmel = s.children?.[0];
      if (!himmel?.geometry || !himmel.material) fehler++;
      else lauf.himmel = [s.id, himmel.id, himmel.geometry.id, himmel.material.id];
    }
    const ergebnis = render.apply(this, arguments);
    if (n === 0) lauf.ersteSeiteBis = performance.now();
    if (++lauf.n === 48) {
      lauf.bis = performance.now();
      licht.push(lauf);
      lauf = null;
    }
    return ergebnis;
  }
  gl.render = zeichne;
  gl.setRenderTarget = ziel;
  window.__endeLichtspur = () => {
    if (gl.render === zeichne) gl.render = render;
    if (gl.setRenderTarget === ziel) gl.setRenderTarget = setze;
    delete window.__endeLichtspur;
    return {licht, hauptbild, unvollstaendig:fehler + Number(!!lauf)};
  };
}
export function beendeLichtspur() { return window.__endeLichtspur(); }
