/** G-147. Jeder rAF-Abstand gehört nach seinem Anfang zu genau einer Gruppe.
 * Die Timer markieren den Eintritt. IDB-Abschluss und GPU-Zeit sind keine JS-Laufzeit. */
import { bildzeiten } from './bildzeiten.mjs';
import { pruefeGang } from './gangwache.mjs';

export function gangzeiten(d) {
  const pruefung = pruefeGang(d);
  if (!pruefung.gueltig) return { pruefung };
  const b = d.bilder, von = b[0][0], bis = b.at(-1)[1];
  const marken = ms => d.takte.filter(([t, n]) => n === ms && t >= von && t <= bis).map(([t]) => t);
  const licht = marken(2000), minute = marken(60000);
  const nah = (t, z) => t >= z - 100 && t < z + 100;
  const gruppen = { gemeinsam: [], sicherung: [], licht: [], kontrolle: [], uebrig: [] };
  const lang = [], alle = [];
  for (let i = 0; i + 1 < b.length; i++) {
    const [t, u, x, , z] = b[i], ms = b[i+1][0] - t;
    const an = licht.some(l => nah(t, l));
    const schreibt = minute.some(m => nah(t, m)) || d.sichern.some(([a,e]) => t < e && t + ms > a);
    const art = schreibt ? (an ? 'gemeinsam' : 'sicherung') : an ? 'licht'
      : licht.some(l => nah(t, l+1000)) ? 'kontrolle' : 'uebrig';
    gruppen[art].push(ms);
    alle.push(ms);
    if (ms > 25) lang.push({ i, art, nachMs: t-von, x, z, ms, verspaetungMs: u-t,
      beobachterVorherMs: i ? u-b[i-1][1] : null, beobachterDanachMs: b[i+1][1]-u,
      seitLichtMs: t >= licht[0] ? t-licht.findLast(l => l <= t) : null });
  }
  const zeiten = bildzeiten(alle);
  const teile = Object.fromEntries(Object.entries(gruppen).map(([art, werte]) => {
    const z = bildzeiten(werte);
    // Vorzeichen behalten. Kurze Abstände kompensieren lange im selben Lauf.
    return [art, { bilder: z.bilder, p95Ms: z.p95Ms, maxMs: z.maxMs, ueber25ms: z.ueber25ms,
      ueber50ms: z.ueber50ms, ueberBudgetMitAbstand: z.ueberBudgetMitAbstand,
      saldoMs: z.dauerMs - z.bilder * z.budgetMs }];
  }));
  const sicherungen = d.sichern.map(([a, e, schluessel, aufrufMs]) => ({
    schluessel, beginnMs:a-von, bisAbschlussMs:e-a, aufrufMs:aufrufMs ?? null,
    nachMinutentaktMs:minute.some(m=>m<=a) ? a-minute.findLast(m=>m<=a) : null,
    imLichtfenster:licht.some(l=>nah(a,l)),
    ueberlappendeIntervalle:bildzeiten(alle.filter((ms,i)=>b[i][0] < e && b[i][0]+ms > a)),
  }));
  return { pruefung, zeiten, ersterTaktMs:licht[0]-von, teile, sicherungen, lang };
}
