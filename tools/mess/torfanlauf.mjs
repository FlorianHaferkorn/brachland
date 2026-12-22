/** G-147. Kurze Annäherung auf Weg 40. Nur für vergleich.mjs und cpuprofil.mjs.
 * D619, torfweg-1797459355796-HpLoD1, Bilder 15537 und 16489 (nullbasiert).
 * Start ist der Eintritt in Wegpunkt 19, Blick aus dem letzten Schritt davor.
 * Für die Kurve den wirklichen Zielpunkt 20 verwenden, da die Lenkung 0,9 m vorher umschaltet. */
import { ausgabespur } from './hofspur.mjs';

const punkte = [[-410.187689,1109.020136],[-393.995752,1093.251456],[-366.181018,1058.719134]];
const blick = -318/320;
export const weg = { punkte, blick, fahrbahnAb:1, start:[...punkte[0],blick*180/Math.PI].join(',') };
const abstand = (x,z) => Math.hypot(x+376.006,z-1070.876);
const radiusM = 2;

// cpuprofil speichert jeweils dieselbe Endposition wie die rAF-Reihe.
// Kein Abgleich über gerundete Zeiten oder zwischen unterschiedlichen Läufen.
export function cpuBildIndizes(langeBilder) {
  return langeBilder.flatMap(({ort},i) => abstand(...ort) <= radiusM ? [i] : []);
}

export function parameter(extra) {
  if (extra) throw Error('Torfanlauf braucht einen leeren URL-Zusatz.');
  // Kontrolllicht im Bereich der Langfahrt, kein rekonstruierter Spielstand.
  return new URLSearchParams({region:'fahlmoos',absetzen:weg.start,zeit:'0.45'});
}

export async function beginne(seite, modus = process.env.MESS_TORFUHR ?? 'fest') {
  if (!['fest','lauf','versetzt'].includes(modus)) throw Error('Torfuhr erwartet fest, lauf oder versetzt.');
  const anfang = Number(await seite.getByLabel('Tageszeit', {exact:true}).inputValue());
  if (anfang !== .45) throw Error('Falscher Uhrstart.');
  if (modus !== 'fest') {
    await seite.getByLabel('Zeit laufen lassen', {exact:true}).click();
    await seite.getByLabel('Zeit anhalten', {exact:true}).waitFor();
  }
  // Sichtbarer Schaltzustand, kein Zeitstempel des setInterval-Callbacks.
  const bereitMs = await seite.evaluate(() => performance.timeOrigin + performance.now());
  await seite.keyboard.press('F3');
  await seite.getByLabel('Tageszeit', {exact:true}).waitFor({state:'hidden'});
  if (modus === 'versetzt') await seite.waitForTimeout(1000);
  return {modus,anfang,bereitMs};
}

export function pruefe(route) {
  const {bilder:b,wegpunkte:w} = route;
  if (!route.fertig || route.fehler || !Number.isFinite(route.startMs) || b.length < 3 ||
      b.some((p,i) => p.length !== 3 || !p.every(Number.isFinite) || (i && p[0] <= b[i-1][0])) ||
      route.endeMs !== b.at(-1)[0] || Math.hypot(b[0][1]-punkte[0][0],b[0][2]-punkte[0][1]) >= .8 ||
      w.length !== 2 || !(route.startMs < route.westMs && route.westMs < route.endeMs) ||
      route.westMs !== w[0].zeitMs || w[1].zeitMs !== route.endeMs ||
      w.some(({nr,x,z,zeitMs},i) => nr !== i+1 || !b.some(p => p[0]===zeitMs && p[1]===x && p[2]===z)
        || Math.hypot(x-punkte[nr][0],z-punkte[nr][1]) >= .9))
    throw Error('Unvollständige oder fremde Torfanfahrt.');
  const bei = b.flatMap((p,i) => i && abstand(p[1],p[2]) <= radiusM ? [i] : []);
  if (!bei.length || bei.at(-1)-bei[0]+1 !== bei.length || b[bei[0]][0] <= route.westMs || !bei.some(i => abstand(b[i][1],b[i][2]) <= .8))
    throw Error('Messstelle nach Wegpunkt 20 verfehlt.');
  const dauer = i => b[i][0]-b[i-1][0];
  const nr = bei.reduce((a,i) => dauer(i) > dauer(a) ? i : a);
  return {radiusM, abMs:b[bei[0]-1][0]-route.startMs, bisMs:b[bei.at(-1)][0]-route.startMs,
    naechsterPunktM:Math.min(...bei.map(i => abstand(b[i][1],b[i][2]))), intervalle:bei.length,
    rafMaxMs:dauer(nr), nr, position:b[nr].slice(1), spitzeAbMs:b[nr-1][0]-route.startMs,
    vorherMs:nr>1 ? dauer(nr-1) : null, nachherMs:nr+1<b.length ? dauer(nr+1) : null};
}

export async function befund(seite, route, uhr) {
  await seite.keyboard.press('F3');
  const ende = Number(await seite.getByLabel('Tageszeit', {exact:true}).inputValue());
  if (!Number.isFinite(ende) || (uhr.modus === 'fest' ? ende !== uhr.anfang : ende <= uhr.anfang))
    throw Error('Tageslauf widerspricht dem Versuch.');
  return { ...pruefe(route), uhr:{...uhr,ende,bisWMs:route.startMs-uhr.bereitMs} };
}

/** Nur vollständig im Ortsfenster ausgegebene Intervalle derselben Aufnahme.
 * Die rAF-Lage grenzt die Zeit ein. Kein Nachweis der Präsentation eines bestimmten Spielbilds. */
export function ausgabe(route, {uhr,messung,traceEvents}) {
  const {abMs,bisMs} = pruefe(route);
  if (!traceEvents || messung.spurverlust) return null;
  if (!Number.isFinite(messung.ursprung) || !(messung.ursprung+uhr <= route.startMs))
    throw Error('Ausgabeaufnahme liegt außerhalb der Fahrt.');
  const spur = ausgabespur(traceEvents,uhr,route.startMs-messung.ursprung,route.endeMs-route.startMs);
  const lokal = spur.ausgabe.filter(e => e.ab >= abMs && e.bis <= bisMs);
  const ueberlappende = spur.zuordnung.filter(e => e.ab < bisMs && e.bis > abMs && e.ms > 50);
  return {intervalle:lokal.length,maxMs:lokal.length ? Math.max(...lokal.map(e=>e.ms)) : null,
    ueberlappendeSpitzen:ueberlappende};
}

/** In der CPU-Fahrt darf der erste Bodenkontakt keine Karten mehr hochladen.
 * Programmabfragen sind ab 2 ms erfasst, die vier Atlasbilder auch darunter. */
export function bodenBefund(bericht) {
  const fehler = [];
  if (bericht.strecke !== 'torfanlauf' || !Number.isFinite(bericht.samples) || bericht.samples < 10
    || !Array.isArray(bericht.programme) || !Array.isArray(bericht.fehler) || bericht.fehler.length)
    return ['Unvollständiges CPU-Profil der Torfanfahrt.'];
  pruefe(bericht.route);
  const anfang = bericht.audio?.tasten?.find(e => e.code === 'KeyW')?.zeitMs;
  if (!Number.isFinite(anfang)) return ['Beginn der Torfanfahrt fehlt.'];
  const ende = anfang + (bericht.route.endeMs - bericht.route.startMs);
  for (const e of bericht.programme) {
    if (!Number.isFinite(e.beginnMs) || !Number.isFinite(e.dauerMs)) {
      fehler.push('Ungültige Zeit im WebGL-Protokoll.');
      continue;
    }
    if (e.beginnMs < anfang || e.beginnMs > ende) continue;
    if (/\/boden(?:flach|busch)-karten-(?:farbe|normal)\.webp(?:[?#]|$)/.test(e.bild))
      fehler.push(`Bodenkarte erst unterwegs übertragen: ${e.bild} (${e.dauerMs.toFixed(1)} ms).`);
    if (e.dauerMs >= 2 && /boden-boden(?:flach|busch)/.test(e.schluessel))
      fehler.push(`Späte Programmabfrage für Bodenpflanzen: ${e.name} (${e.dauerMs.toFixed(1)} ms).`);
  }
  return fehler;
}
