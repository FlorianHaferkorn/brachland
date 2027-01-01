/**
 * D1809 · Blick und Lidschlag nach Messwerten am Menschen, hinter `?blick=1`. Reine Rechnung mit Zufall von aussen, ohne three.js.
 * Die Regel folgt den Zahlen aus github.com/EddizEge/nobody (MIT, siehe assets/HERKUNFT.md), der Code ist eigener.
 * Winkel in Grad im Kopf der Figur: `seite` nach +x, `hoch` nach oben. Die Lider folgen dem Blick bereits über die Form `BlickHoch` (D773),
 * der Kopf über `bewohneraufnahme.ts`; beides fehlt hier deshalb mit Absicht.
 */
export interface Blickart { /** 0 hält den Blick, 1 weicht ständig aus. */ weicht: number; /** Lebensjahre, bremsen den Lidschlag. */ alter: number }
export type Winkel = readonly [seite: number, hoch: number];

/** Dauer eines Blicksprungs in s: 30 ms und 2,4 ms je Grad, höchstens 80 ms. */
export const sprungdauer = (grad: number): number => Math.min(80, 30 + 2.4 * grad) / 1000;
/** Weg im Sprung, 0 bis 1: schnell los, weich ankommen (Höchsttempo bei rund 40 % der Zeit). */
export const sprungweg = (s: number): number => { const x = Math.min(1, Math.max(0, s)); return 1 - (1 - x) ** 2.6 * (1 + 2.6 * x); };

const ZU = .134, AUF = .3;
/** Lidschluss (0 offen, 1 zu) zur Zeit `t` nach Beginn. Zu in 134 ms, auf in 300 ms, bei Alten bis ein Viertel langsamer. */
export function lidkurve(t: number, traege = 1): number {
  const s = t / traege;
  if (s <= 0 || s >= ZU + AUF) return 0;
  if (s < ZU) { const u = s / ZU; return u * u * (1.95 - .95 * u); }
  const u = (s - ZU) / AUF; // Klingt ab wie ein losgelassenes Lid und endet genau bei null.
  return (1 + 2.3 * u) * Math.exp(-4.7 * u) * (1 - u ** 4);
}
export const traegheit = (alter: number): number => 1 + .25 * Math.min(1, Math.max(0, (alter - 40) / 40));

/** Weiter dreht sich das Auge hier nicht, den Rest übernimmt der Kopf. Die Form ist für 12 Grad gebaut. */
const REICHT = 17, VERLIERT = 22;
/** Augen und Mund des Gegenübers, von der Mitte seines Gesichts aus auf Gesprächsabstand. */
const GESICHT: readonly Winkel[] = [[-1.5, .6], [1.5, .6], [0, -1.6]];

export function baueBlickregel(art: Blickart, zufall: () => number) {
  const glocke = () => Math.sqrt(-2 * Math.log(1 - zufall())) * Math.cos(2 * Math.PI * zufall());
  const traege = traegheit(art.alter), mische = (a: number, b: number) => a + (b - a) * art.weicht, seiteOder = () => zufall() < .5 ? -1 : 1;
  const pause = () => Math.max(.9, 5.85 * Math.exp(.6 * glocke())), hinsehen = () => Math.min(12, Math.max(1.2, (6.5 + 2 * glocke()) * mische(1.7, .3)));
  const von = [0, 0], nach = [0, 0], ist = [0, 0], aus = { seite: 0, hoch: 0, lid: 0, sieht: false, weg: false };
  let weg = 1, dauer = .03, lid = 9, tiefe = 1, bisLid = 1 + 2 * zufall(), seitLid = 9, bisHalt = .4, bisZuck = .5, bisWechsel = hinsehen();
  const springe = (x: number, y: number) => {
    const grad = Math.hypot(x - ist[0]!, y - ist[1]!); if (grad < .05) return;
    von[0] = ist[0]!; von[1] = ist[1]!; nach[0] = x; nach[1] = y; weg = 0; dauer = sprungdauer(grad);
    if (grad > 20 && seitLid > 2.5 && zufall() < .6) schlag();
  };
  const schlag = (ganz = false) => { lid = 0; seitLid = 0; tiefe = ganz || zufall() > .12 ? 1 : .62 + .2 * zufall(); bisLid = pause(); };
  const punkt = (): Winkel => { const p = GESICHT[Math.floor(zufall() * 3) % 3]!; return [p[0] + .2 * glocke(), p[1] + .2 * glocke()]; };
  return {
    aus, schlag,
    /** Von aussen gewünschtes Wegsehen, etwa beim Zögern (D920). Grad gegen das Ziel. */
    sieh(seite: number, hoch: number, fuer: number) { aus.weg = true; bisWechsel = fuer; springe(seite, hoch); bisHalt = fuer; },
    /** `ziel`: Richtung zum Gesicht des Gegenübers im Kopf der Figur, `null` ohne Gegenüber. */
    schritt(dt: number, ziel: Winkel | null) {
      const weit = ziel ? Math.hypot(ziel[0], ziel[1]) : Infinity, sieht = weit < (aus.sieht ? VERLIERT : REICHT);
      // Beim Halten zählt die Lage gegen das Ziel: Dreht sich der Kopf, bleibt das Auge am Gegenüber.
      const mx = sieht ? ziel![0] : 0, my = sieht ? ziel![1] : 0;
      if (sieht !== aus.sieht) { ist[0] = aus.seite - mx; ist[1] = aus.hoch - my; aus.sieht = sieht; aus.weg = false; bisWechsel = hinsehen(); const [x, y] = sieht ? punkt() : [0, 0]; springe(x, y); bisHalt = .5; }
      bisWechsel -= dt; bisHalt -= dt; bisZuck -= dt; bisLid -= dt; seitLid += dt; lid += dt;
      if (weg < 1) { weg = Math.min(1, weg + dt / dauer); const s = sprungweg(weg); for (const k of [0, 1]) ist[k] = von[k]! + (nach[k]! - von[k]!) * s; }
      else if (bisWechsel <= 0) {
        aus.weg = !aus.weg;
        if (aus.weg) {
          const w = zufall(), a = seiteOder();
          if (w < .6) springe(a * (6 + 7 * zufall()), -1.5 * zufall()); else if (w < .9) springe(2 * a * zufall(), -6 - 6 * zufall()); else springe(2 * a * zufall(), 5 + 3 * zufall());
          bisWechsel = bisHalt = (.5 + .8 * zufall()) * mische(.8, 2.2);
        } else { const [x, y] = punkt(); springe(x, y); bisWechsel = hinsehen(); bisHalt = .4; }
      } else if (bisHalt <= 0 && !aus.weg) {
        const r = zufall(); bisHalt = sieht ? .3 + .7 * r * r + .1 * zufall() : .7 + 2.5 * r;
        const [x, y] = sieht ? punkt() : [3.5 * glocke() * .6, 1.6 * glocke() * .6]; springe(x, y);
      } else if (bisZuck <= 0) { bisZuck = .45 + .5 * zufall(); const w = 2 * Math.PI * zufall(), g = .2 + .4 * zufall(); springe(ist[0]! + g * Math.cos(w), ist[1]! + .6 * g * Math.sin(w)); }
      if (bisLid <= 0 && weg >= 1) schlag();
      aus.seite = Math.min(REICHT, Math.max(-REICHT, mx + ist[0]!)); aus.hoch = Math.min(REICHT, Math.max(-REICHT, my + ist[1]!)); aus.lid = tiefe * lidkurve(lid, traege);
      return aus;
    },
  };
}
