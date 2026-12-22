/** D578. Zeitfenster der Spielbilder, Schreibvorgänge und Ausgabe in derselben
 * monotonen Browseruhr. Nur abgeschlossene Timer, keine erzwungene GPU-Synchronisation. */
export function belegung(zeiten, ab, bis) {
  let summe = 0, ende = ab;
  for (const z of zeiten) {
    if (z.ab >= bis) break;
    summe += Math.max(0, Math.min(bis, z.bis) - Math.max(ende, z.ab));
    ende = Math.max(ende, z.bis);
  }
  return summe;
}

export function wehrspur(route, messung, bilder, intervalle, trace, marke, start) {
  const { speicher, sicherung } = messung;
  const lauf = speicher.filter(e => e.ab >= route.start && e.ab < route.ende);
  if (!lauf.length || lauf.some(e => e.status !== 'complete' || !(e.ab <= e.uebergeben && e.uebergeben <= e.bis)))
    throw Error('Speicherauftrag im Wehrgang fehlt, abgebrochen oder noch offen.');
  const zeit = t => t - route.start;
  const zeiten = liste => liste.sort((a,b) => a.ab - b.ab);
  const haupt = [], gc = [], swap = [], layout = [];
  for (const e of trace) {
    if (e.ph !== 'X' || !(e.dur > 0)) continue;
    const ab = start(e), bis = ab + e.dur/1000;
    if (bis < route.start || ab > route.ende) continue;
    if (e.name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers') swap.push({ ab, bis });
    if (e.pid !== marke.pid || e.tid !== marke.tid) continue;
    if (e.name.endsWith('RunTask')) haupt.push({ ab, bis });
    if (e.name === 'MinorGC' || e.name === 'MajorGC' || e.name.startsWith('V8.GC_')) gc.push({ ab, bis });
    if (e.name === 'Layout') layout.push({ ab, bis });
  }
  for (const liste of [haupt,gc,swap,layout]) zeiten(liste);
  const put = lauf.map(e => ({ab:e.ab, bis:e.uebergeben}));
  // Ein Intervall endet beim nächsten Callback. Dessen GPU-Timer gehört
  // nicht mehr zum vorangehenden Bild. Asynchrone IDB-Zeit zählt nie als CPU.
  const bildfolge = bilder.slice(1).map((b,i) => {
    const bild = bilder[i], ab = bild.beginn, bis = b.beginn;
    return { ab, bis, ms: bis-ab, callbackMs: bild.ende-ab, pauseMs: bis-bild.ende,
      pass: bild.passMs ? Object.keys(bild.passMs)[0] : 'Gesamt', gpuMs: bild.gpuMs };
  });
  const fenster = (ab,bis) => ({
    abMs: zeit(ab), bisMs: zeit(bis), hauptWandMs: belegung(haupt,ab,bis),
    gcMs: belegung(gc,ab,bis), layoutMs: belegung(layout,ab,bis),
    swapWandMs: belegung(swap,ab,bis), putMs: belegung(put,ab,bis),
  });
  const beschreibe = ({ab,bis,...rest}) => ({...rest,...fenster(ab,bis)});
  const ausgaben = intervalle.map(({ab,bis,ms}) => ({ab,bis,ms}));
  const spitzen = liste => liste.toSorted((a,b)=>b.ms-a.ms)
    .filter((e,i)=>i<3 || e.ms>50).map(beschreibe);
  const auftraege = lauf.map(e => {
    const ab = e.ab - 80, bis = e.bis + 80;
    const imFenster = z => z.ab < bis && z.bis > ab;
    return { nachMs: zeit(e.ab), aufrufMs: e.uebergeben-e.ab, bisAbschlussMs: e.bis-e.ab,
      bilder: bildfolge.filter(imFenster).map(beschreibe),
      ausgabe: ausgaben.filter(imFenster).map(beschreibe) };
  });
  return { minutenauftragMs: sicherung == null ? null : zeit(sicherung),
    verworfen: messung.verworfen, auftraege, spielspitzen: spitzen(bildfolge), ausgabespitzen: spitzen(ausgaben) };
}
