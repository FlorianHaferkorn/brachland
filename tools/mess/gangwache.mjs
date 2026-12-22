/** G-147. Messung bei laufender Spieluhr. Felsmulde ist eine eigene Standprobe.
 * Die Funktion bleibt ohne äußere Bindungen für seite.evaluate. */
export function beobachteGang({ start, dauer, fels }) {
  return new Promise((resolve, reject) => {
    const szene = window.__szene;
    const figuren = szene.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - start[0], o.position.z - start[1]) < 0.8);
    let wurzel;
    szene.traverse(o => { wurzel ??= o.__r3f?.root; });
    if (figuren.length !== 1 || !wurzel) return reject(Error('Figur oder Szenenwurzel nicht eindeutig'));
    const figur = figuren[0];
    const bilder = [], wechsel = [];
    let taste = '', beginn, anker, raf, fertig = false, letztesBild, gezeichnet, zeichenschritte = 0;
    const frist = setTimeout(() => ende('Zeitüberschreitung ohne vollständige Bildfolge'), dauer + 5000);
    function wechsle(soll, t, x, z) {
      if (soll === taste) return;
      const sende = (typ, key) => window.dispatchEvent(new KeyboardEvent(typ,
        { key, code: 'Key' + key.toUpperCase(), bubbles: true }));
      if (taste) sende('keyup', taste);
      if (soll) sende('keydown', soll);
      taste = soll;
      wechsel.push([t, taste, x, z]);
    }
    function ende(abbruch) {
      if (fertig) return;
      fertig = true;
      clearTimeout(frist);
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', sichtbar);
      const b = bilder.at(-1);
      if (taste) wechsle('', b[0], b[2], b[4]);
      const imFenster = ([t]) => !!b && t >= beginn && t <= b[1];
      resolve({ bilder, wechsel, abbruch, zeichenschritte, takte: window.lichtzeiten.filter(imFenster),
        sichern: window.schreibzeiten.filter(imFenster),
        schreibfehler: (window.schreibfehler ?? []).filter(imFenster) });
    }
    function sichtbar() { if (document.hidden) ende('Seite verdeckt'); }
    function bild(t) {
      const jetzt = performance.now();
      beginn ??= t;
      const { x, y, z } = figur.position;
      bilder.push([t, jetzt, x, y, z]);
      if (document.hidden) return ende('Seite verdeckt');
      if (window.__szene !== szene || figur.parent !== szene) return ende('Szene oder Figur ausgetauscht');
      const zustand = wurzel.getState();
      if (zustand.frameloop !== 'always') {
        const fund = document.getElementById('fundtext-titel');
        return ende(fund && !fund.closest('[inert]') ? 'Lesepause: ' + fund.textContent : 'Spielwelt pausiert');
      }
      // Auch ohne Passmessung muss der Renderer zwischen Beobachtungen arbeiten.
      const nummer = zustand.gl.info.render.frame;
      if (nummer !== letztesBild) {
        letztesBild = nummer;
        gezeichnet = jetzt;
        zeichenschritte++;
      } else if (jetzt - gezeichnet > 1000) return ende('Keine neue Zeichnung');
      const letzte = window.lichtzeiten.findLast(([, ms]) => ms === 2000);
      if (jetzt - Math.max(beginn, letzte?.[0] ?? beginn) > 3000) return ende('Lichttakt ausgeblieben');
      if (!fels) {
        if (!anker || Math.hypot(x - anker[2], z - anker[4]) > 0.05) anker = bilder.at(-1);
        if (t - anker[0] > 1000) return ende('Wehrgang steht länger als 1 s');
      }
      if (t - beginn >= dauer) return ende(null);
      if (!fels) wechsle(Math.floor((t - beginn) / (dauer / 10)) % 2 === 0 ? 'w' : 's', t, x, z);
      raf = requestAnimationFrame(bild);
    }
    document.addEventListener('visibilitychange', sichtbar);
    raf = requestAnimationFrame(bild);
  });
}

/** Auch für alte R12-Spuren. Nur Rohwerte, keine übergebenen FPS oder Wegsummen. */
export function pruefeGang(d, ort = d.ort) {
  const fehler = [];
  if (d.abbruch) fehler.push(d.abbruch);
  if (d.schreibfehler?.length) fehler.push('Schreibung abgebrochen');
  const fels = ort === 'Felsmulde', soll = fels ? 22000 : 90000;
  const b = d.bilder, w = d.wechsel;
  if ((!fels && ort !== 'Stauwehr') || !Array.isArray(b) || b.length < 2 ||
      b.some((f, i) => !Array.isArray(f) || f.length < 5 || !f.slice(0, 5).every(Number.isFinite)
        || (i && (f[0] <= b[i-1][0] || f[1] < b[i-1][1]))) ||
      ![w, d.takte, d.sichern].every(Array.isArray)) return { gueltig: false, fehler: [...fehler, 'Rohspur fehlt oder ist ungültig'] };
  const von = b[0][0], bis = b.at(-1)[0], ende = b.at(-1)[1];
  const dauer = bis - von;
  if (dauer < soll || dauer > soll + 1000) fehler.push('Messdauer');
  if (d.zeichenschritte !== undefined && d.zeichenschritte < b.length * 0.95)
    fehler.push('Beobachter zählt zu viele Bilder ohne neue Zeichnung');
  const takte = d.takte.filter(([t, ms]) => ms === 2000 && t >= von && t <= ende).map(([t]) => t);
  function zeitreihe(zeiten, name) {
    const grenzen = [von, ...zeiten, ende];
    if (Math.abs(zeiten.length - Math.round(dauer / 2000)) > 1 || grenzen.some((t, i) =>
      !Number.isFinite(t) || (i && (t < grenzen[i-1] || t - grenzen[i-1] > 3000))
      || (i > 1 && i < grenzen.length - 1 && t - grenzen[i-1] < 1000))) fehler.push(name);
  }
  zeitreihe(takte, 'Lichttakt lückenhaft');
  if (d.SPUR === '1') {
    const licht = d.licht ?? [];
    const aufnahmen = licht.filter(l => l.von >= von && l.bis <= ende);
    zeitreihe(aufnahmen.map(l => l.von), 'Filterfolge lückenhaft');
    if (d.unvollstaendig !== 0 || !licht.length || licht.some(l => l.n !== 48 || l.bis < l.von || l.id?.length !== 3)
        || new Set(licht.flatMap(l => l.id)).size !== (d.FILTER === '1' ? 3 : 3 * licht.length))
      fehler.push('Filtervariante unbestätigt');
    if (aufnahmen.some(l => !takte.some(t => l.von >= t && l.von - t <= 500) && l.von - von > 500)
        || takte.some(t => !aufnahmen.some(l => l.von >= t && l.von - t <= 500) && ende - t > 500))
      fehler.push('Filter und Lichttakt nicht zuordenbar');
    // Die älteren R12-Spuren kennen nur die drei Renderziele.
    if (licht.some(l => l.himmel) && [0, 1, 2, 3].some(i =>
      licht.some(l => !Number.isInteger(l.himmel?.[i])) ||
      new Set(licht.map(l => l.himmel[i])).size !== (d.FILTER === '1' ? 1 : licht.length)))
      fehler.push('Himmel unvollständig oder abweichende Wiederverwendung');
    const haupt = (d.hauptbild ?? []).map(h => h[0]).filter(t => t >= von && t <= ende);
    if (haupt.length < b.length - 3 || [von, ...haupt, ende].some((t, i, a) => i && t - a[i-1] > 1000))
      fehler.push('Hauptbild fehlt');
  }
  const [x0, z0] = fels ? [-814, 597.2] : [1045, 885];
  if (Math.hypot(b[0][2] - x0, b[0][4] - z0) >= 0.8) fehler.push('Startpunkt');
  let meter = 0, anker = b[0], stillMs = 0, abstand = 0;
  for (let i = 1; i < b.length; i++) {
    const f = b[i], p = b[i-1], weg = Math.hypot(f[2] - p[2], f[4] - p[4]);
    meter += weg;
    if (weg > 1 && !fehler.includes('Positionssprung')) fehler.push('Positionssprung');
    abstand = Math.max(abstand, Math.hypot(f[2] - x0, f[4] - z0));
    if (Math.hypot(f[2] - anker[2], f[4] - anker[4]) > 0.05) anker = f;
    else stillMs = Math.max(stillMs, f[0] - anker[0]);
  }
  const abschnitte = [];
  if (fels) {
    if (w.length || abstand > 0.1) fehler.push('Standpunkt verlassen');
  } else {
    if (meter <= 150) fehler.push('Weg ≤150 m');
    if (stillMs > 1000) fehler.push('Stillstand >1 s');
    const minute = d.takte.find(([t, ms]) => ms === 60000 && t >= von && t <= ende);
    if (!minute || !d.sichern.some(([a, e, schluessel]) => schluessel === 'platz-1/aktuell'
      && a >= minute[0] && a - minute[0] < 2000 && e >= a && e <= ende)) fehler.push('Minutensicherung fehlt');
    const position = new Map(b.map(f => [f[0], f]));
    if (w.length !== 11 || w.some(([t, taste, x, z], i) => {
      const f = position.get(t);
      return !f || f[2] !== x || f[4] !== z || taste !== (i === 10 ? '' : i % 2 ? 's' : 'w')
        || Math.abs(t - von - i * dauer / 10) > 1000;
    })) fehler.push('Tastenfolge oder Wendepunkte');
    else for (let i = 0; i < 10; i++) {
      const dx = w[i+1][2] - w[i][2], dz = w[i+1][3] - w[i][3];
      // Richtung des R12-Wehrgangs (D627), jeweils vorwärts und rückwärts.
      const fortschritt = (dx * 0.829 - dz * 0.559) * (i % 2 ? -1 : 1);
      abschnitte.push(fortschritt);
      if (fortschritt < 15 * dauer / 90000 || Math.abs(dx * 0.559 + dz * 0.829) > 3) fehler.push('Abschnitt ' + (i + 1));
    }
  }
  return { gueltig: !fehler.length, fehler, ort, dauer, takte: takte.length, meter, stillMs: fels ? null : stillMs, abschnitte };
}
