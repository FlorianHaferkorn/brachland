/** Hof/Weststraße. Nur ein Lauf, nur gespeicherte Daten. Alle Zeitfenster relativ zu W.
 * rAF-Zeit, tatsächlicher Callback und Ausgabe haben unterschiedliche Grenzen.
 * Der GPU-Timer liefert eine Dauer zum Callback, keinen Beginn auf dieser Zeitachse. */
import { belegung } from './wehrspur.mjs';
import { messroute } from './hofwestroute.mjs';

const zahl = Number.isFinite;
const rund = ms => zahl(ms) ? +ms.toFixed(3) : null;
const sortiert = a => a.sort((x,y) => x.ab-y.ab);
const schnitt = (a,b) => Math.max(0, Math.min(a.bis,b.bis)-Math.max(a.ab,b.ab));

function groessterSchnitt(liste, fenster) {
  let beste = null, dauer = 0;
  for (const e of liste) {
    if (e.ab >= fenster.bis) break;
    const d = schnitt(e,fenster);
    if (d > dauer) { beste = e; dauer = d; }
  }
  return beste;
}

export function ausgabespur(trace, uhr, start, ende) {
  const marken = trace.filter(e => e.name === 'brachland-hofuhr');
  const m = marken[0];
  if (marken.length !== 1 || ![uhr,m.ts,m.pid,m.tid,m.args?.data?.startTime].every(zahl)
      || Math.abs(m.args.data.startTime-uhr) > .001) throw Error('Hofuhr fehlt, ist mehrdeutig oder passt nicht zur Fahrt.');
  const zeit = e => (e.ts-m.ts)/1000 + (uhr-start);
  const anzeige = trace.filter(e => e.name === 'Display::FrameDisplayed' && e.ph === 'I');
  const d = anzeige[0];
  if (!d || ![d.pid,d.tid].every(zahl) || anzeige.some(e => !zahl(e.ts) || e.pid !== d.pid || e.tid !== d.tid))
    throw Error('Ausgabespur fehlt oder ist nicht eindeutig.');
  anzeige.sort((a,b)=>a.ts-b.ts);
  // Das erste rAF-Paar kann vor W beginnen. Für die Zuordnung auch
  // Randintervalle zulassen, für die Statistik nur vollständige Ausgaben.
  const zuordnung = anzeige.slice(1).map((e,i) => ({ nr:i+1, ab:zeit(anzeige[i]), bis:zeit(e),
    ms:(e.ts-anzeige[i].ts)/1000 }));
  const ausgabe = zuordnung.filter(e => e.ab >= 0 && e.bis <= ende);
  if (!ausgabe.length) throw Error('Keine vollständigen Ausgabeintervalle in dieser Fahrt.');
  const haupt = [], swap = [], drosselung = [];
  for (const e of trace) {
    if (e.name === 'Swap throttled' && e.ph === 'I' && e.pid === d.pid && e.tid === d.tid && zahl(e.ts))
      drosselung.push(zeit(e));
    if (e.ph !== 'X' || !zahl(e.ts) || !zahl(e.dur) || e.dur <= 0) continue;
    const main = e.name === 'ProxyMain::BeginMainFrame' && e.pid === m.pid && e.tid === m.tid;
    const aus = e.pid === d.pid && (e.name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers'
      || e.name === 'SkiaOutputDevice->ScheduleOverlays()');
    if (!main && !aus) continue;
    const ab = zeit(e);
    (main ? haupt : swap).push({ ab, bis:ab+e.dur/1000, threadMs:zahl(e.tdur) ? e.tdur/1000 : null });
  }
  return { ausgabe, zuordnung, haupt:sortiert(haupt), swap:sortiert(swap), drosselung };
}

export function hofspur({ route:r, messung, uhr, fehler }, trace = null) {
  const weg = messroute('hofwest');
  if (!r?.fertig || r.fehler || fehler?.length || ![r.startMs,r.endeMs,r.westMs].every(zahl)
      || r.wegpunkte?.length !== weg.punkte.length-1 || r.wegpunkte.some((p,i) =>
        p.nr !== i+1 || ![p.x,p.z].every(zahl) || Math.hypot(p.x-weg.punkte[i+1][0],p.z-weg.punkte[i+1][1]) >= .9)
      || r.wegpunkte[weg.fahrbahnAb-1].zeitMs !== r.westMs || !(r.bilder?.length >= 2)
      || r.bilder.at(-1)[0] !== r.endeMs || !(r.startMs < r.westMs && r.westMs < r.endeMs)
      || r.bilder.some(([t,x,z],i) =>
        ![t,x,z].every(zahl) || (i && t <= r.bilder[i-1][0]))) throw Error('Unvollständige oder fremde Hofroute.');
  const ursprung = messung?.ursprung, start = r.startMs-ursprung;
  const spur = trace && zahl(ursprung) ? ausgabespur(trace,uhr,start,r.endeMs-r.startMs) : null;
  const timer = new Map();
  let ohneZeit = 0;
  for (const b of messung?.gpu ?? []) {
    if (!zahl(b.zeit) || !zahl(ursprung)) { ohneZeit++; continue; }
    // Nur derselbe rAF-Stempel. Keine Zuordnung zum nächsten vorhandenen Timer.
    const t = ursprung+b.zeit;
    timer.set(t, timer.has(t) ? null : b);
  }
  const bilder = r.bilder.map(([t,x,z],i) => {
    const b = timer.get(t);
    const callback = zahl(b?.beginn) && zahl(b?.ende) && b.ende >= b.beginn
      ? { ab:b.beginn-start, bis:b.ende-start } : null;
    return { nr:i+1, zeit:t-r.startMs, x, z, callback, doppelt:b === null,
      gpuMs:zahl(b?.gpuMs) && b.gpuMs >= 0 ? b.gpuMs : null };
  });
  const callbacks = sortiert(bilder.flatMap(b => b.callback ? [{...b.callback, bild:b}] : []));
  const gemeinsam = spur?.swap.length && callbacks.length ? sortiert([...callbacks,...spur.swap]) : null;
  // Auch das erste Intervall des Hof-Gates kann mit einem vor W liegenden rAF beginnen.
  const raf = bilder.slice(1).map((b,i) => ({ nr:i+1, ab:bilder[i].zeit, bis:b.zeit, bild:bilder[i], ort:b }));
  const lage = b => ({ x:rund(b.x), z:rund(b.z), abschnitt:b.zeit <= r.westMs-r.startMs ? 'Hof' : 'Weststraße' });
  const kurz = e => ({ nr:e.nr, abMs:rund(e.ab), ms:rund(e.bis-e.ab) });
  const timerwert = b => b && (b.callback || b.gpuMs !== null) ? {
    bild:b.nr, rafMs:rund(b.zeit), beginnMs:rund(b.callback?.ab),
    callbackMs:b.callback ? rund(b.callback.bis-b.callback.ab) : null, gpuMs:rund(b.gpuMs),
  } : null;
  const maximum = liste => liste.length ? rund(Math.max(...liste.map(e=>e.bis-e.ab))) : null;
  const lang = e => (e.ms ?? e.bis-e.ab) > 50;
  const werte = liste => ({ anzahl:liste.length, maxMs:maximum(liste), ueber50:liste.filter(lang).length });
  const wand = (liste,e) => liste?.length ? rund(belegung(liste,e.ab,e.bis)) : null;
  const ereignis = (liste,e) => {
    const z = groessterSchnitt(liste ?? [],e);
    return z ? { abMs:rund(z.ab), wandMs:rund(z.bis-z.ab), gemeinsamMs:rund(schnitt(e,z)),
      threadGesamtMs:rund(z.threadMs) } : null;
  };
  const beschreibe = (e,istRaf) => {
    const b = istRaf ? e.bild : groessterSchnitt(callbacks,e)?.bild;
    const ort = istRaf ? e.ort : bilder.findLast(a=>a.zeit<=e.bis);
    const quer = groessterSchnitt(istRaf ? spur?.zuordnung ?? [] : raf,e);
    // Gleichzeitige Wandzeiten ausschneiden. GPU-Timer besitzen keine solchen Zeitfenster.
    const beide = gemeinsam ? belegung(callbacks,e.ab,e.bis) + belegung(spur.swap,e.ab,e.bis)
      - belegung(gemeinsam,e.ab,e.bis) : null;
    return { ...kurz(e), ort:ort ? lage(ort) : null,
      gegenintervall:quer ? {...kurz(quer), gemeinsamMs:rund(schnitt(e,quer)),
        ...(istRaf && (quer.ab < 0 || quer.bis > r.endeMs-r.startMs) ? { rand:true } : {})} : null,
      timer:timerwert(b),
      callbackWandMs:wand(callbacks,e), hauptbildWandMs:wand(spur?.haupt,e),
      groesstesHauptbild:ereignis(spur?.haupt,e), groessterSwapOderOverlay:ereignis(spur?.swap,e),
      swapMitOverlaysMs:wand(spur?.swap,e), callbackUndSwapMs:rund(beide),
      drosselungen:spur ? spur.drosselung.filter(t=>t>=e.ab && t<e.bis).length : null };
  };
  return {
    hinweis:'Ab W. Gegenintervall mit größter Überlappung. Timer am rAF-Anfang bzw. am längsten überlappenden Callback der Ausgabe. Wandzeiten überlappen. GPU ohne absoluten Beginn. null bedeutet keine Zuordnung.',
    abdeckung:{ bilder:bilder.length, callbacks:callbacks.length, gpu:bilder.filter(b=>b.gpuMs!==null).length,
      ...(messung && 'timer' in messung ? { timer:messung.timer, ausstehend:messung.ausstehend, spurverlust:messung.spurverlust } : {}),
      ohneZeit, mehrfach:bilder.filter(b=>b.doppelt).length, verworfen:messung?.verworfen ?? null, ausgabe:!!spur },
    raf:werte(raf), hof:werte(raf.filter(e=>e.bis<=r.westMs-r.startMs)),
    weststrasse:werte(raf.filter(e=>e.bis>r.westMs-r.startMs)),
    west438:werte(raf.filter(e=>Math.hypot(e.ort.x-1370,e.ort.z-438)<=6)),
    ausgabe:spur ? { ...werte(spur.ausgabe), zeitgleich:spur.ausgabe.filter(e=>e.ms===0).length } : null,
    timerSpitzen:messung ? bilder.filter(b=>b.gpuMs>50 || (b.callback && lang(b.callback)))
      .map(b=>({...timerwert(b),ort:lage(b)})) : null,
    rafSpitzen:raf.filter(lang).map(e=>beschreibe(e,true)),
    ausgabeSpitzen:spur?.ausgabe.filter(lang).map(e=>beschreibe(e,false)) ?? null,
  };
}
