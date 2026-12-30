/** D1711 · Reine Abspieluhr. Aufnahmezeit und Spielzeit in s getrennt
 * führen, auch beim Mischen von Arbeit im Originaltakt und Ruhe. */
import plan from '../../content/lebendig.json';
import { rng } from '../engine/battle.js';

const bewohner: Record<string, { tempo: number; frei: string[]; tisch: string[]; ohne?: string[] }> = plan.bewohner;
export const lebendigGewaehlt = (suche: string) => new URLSearchParams(suche).get('lebendig') === '1';
export const LEBENDIG_AN = typeof location !== 'undefined' && lebendigGewaehlt(location.search);
export const istRuhe = (name: string) => /_ID[bc]?$/.test(name);
export const SCHRITT_MIN = plan.schrittMin;
export const hoertZu = (abstand: number) => abstand < plan.zuhoeren;

export function auswahl(ortId: string, innen: boolean): string[] {
  if (!Object.hasOwn(bewohner, ortId)) return [];
  const f = bewohner[ortId];
  // D1736: `ohne` nimmt einem Bewohner einzelne der gemeinsamen Gesten.
  return [...(innen ? f.tisch : []), ...f.frei, ...plan.warten.filter(n => !f.ohne?.includes(n))];
}

export function sperrgrund(id: string, name: string, innen: boolean) {
  if (name === '22_18') return 'Stütze passt nicht zum Tresen';
  if (name === '62_05') return 'Schraubendreher fehlt';
  if (name.startsWith('62_') && (!innen || id !== 'dorf-schmied')) return 'Keine Werkbank';
  if (!auswahl(id, innen).includes(name)) return 'Kein freigegebenes Standfenster';
  return undefined;
}

export type Aufnahme = { dauer: number; halte: readonly number[]; anschluss?: Record<string, number> };
export type Phase = {
  clip: string; zeit: number; alt: string; altzeit: number;
  anteil: number; kopf: number; rumpf: number;
};
export type Folge = { schritt(dt: number, spricht: boolean): Phase };

// An beiden Enden Geschwindigkeit und Beschleunigung der Mischung null.
export function sanft(wert: number) {
  const x = Math.max(0, Math.min(1, wert));
  // Auch am Ende der Naht numerisch in [0,1] bleiben.
  const t = Math.min(x, 1 - x);
  const a = t ** 3 * (10 + t * (6 * t - 15));
  return x <= .5 ? a : 1 - a;
}

export function neueFolge(ortId: string, innen: boolean, aufnahmen: Record<string, Aufnahme>, saat = 0): Folge | null {
  const liste = auswahl(ortId, innen).filter(n => aufnahmen[n] && !sperrgrund(ortId, n, innen));
  if (liste.length < plan.mindestens) return null;
  const rate = (n: string) => n.startsWith('62_') ? 1 : bewohner[ortId].tempo;
  const laenge = (n: string) => aufnahmen[n].dauer / rate(n);
  const ruhe = liste.filter(n => istRuhe(n) && laenge(n) >= plan.ruheMin + 2 * plan.naht);
  const gesten = liste.filter(n => !istRuhe(n) && laenge(n) >= 2);
  if (!ruhe.length || !gesten.length) return null;

  const kennung = [...ortId].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 0);
  const zufall = rng(kennung + saat);
  let clip = ruhe[((kennung + saat) >>> 0) % ruhe.length], alt = clip;
  let aktionen = 0, start = 0, seit = 0, naht = 0, blick = 0, rumpf = 0;
  const zuletzt = new Map([[clip, 0]]), wechsel = new Map<string, number>();
  const familie = (n: string) => n.replace(/_ID[bcgh]?$/, '_ID');
  const abwenden = (n: string) => n.startsWith('40_') || n.startsWith('62_');
  const vorher = (n: string) => zuletzt.get(n) ?? -Infinity;
  function anschluss() {
    // Am kurzen 2-s-Ausschnitt dürfen sich Ein- und Ausblendung nie
    // überlagern. Jede Naht bleibt mindestens eine Sekunde lang.
    // Werkbank: zuerst ein Handgriff, dann zwischen zwei Arbeiten
    // auch den aufgenommenen Kontrollblick zulassen.
    const arbeit = istRuhe(clip) && aktionen % plan.werktakt === 0;
    const kandidaten = (istRuhe(clip) ? gesten : ruhe).map(n => {
      const dauer = Math.min(plan.naht, laenge(clip) / 2, laenge(n) / 2);
      const ab = start + laenge(clip) - dauer;
      const paar = wechsel.get(clip + '/' + n) ?? -Infinity;
      const abstand = aufnahmen[clip].anschluss?.[n] ?? 180;
      return { n, dauer, ab, frei: ab - Math.max(paar, vorher(n)) >= plan.sperrzeit,
        passend: n.startsWith('62_') === arbeit, anders: familie(n) !== familie(clip), kosten: abstand + zufall() * plan.spielraumGrad };
    });
    // Bei einer verkleinerten Bank bleibt der älteste Schnitt als Rückfall.
    kandidaten.sort((a, b) => Number(b.frei) - Number(a.frei) ||
      Number(b.passend) - Number(a.passend) || vorher(a.n) - vorher(b.n) || Number(b.anders) - Number(a.anders) || a.kosten - b.kosten);
    return kandidaten[0];
  }
  let ziel = anschluss();
  return {
    schritt(dt, spricht) {
      seit += dt;
      while (seit >= ziel.ab - start) {
        seit -= ziel.ab - start;
        start = ziel.ab;
        naht = ziel.dauer;
        alt = clip;
        clip = ziel.n;
        if (!istRuhe(clip)) aktionen++;
        zuletzt.set(clip, start);
        wechsel.set(alt + '/' + clip, start);
        ziel = anschluss();
      }
      const anteil = naht ? sanft(seit / naht) : 1;
      // Im Gespräch weiter atmen und das kurze Abwenden aus der BVH
      // durchlassen. Kein Anhalten des ganzen Skeletts mitten im Griff.
      const zu = spricht && !abwenden(clip);
      blick = Math.max(0, Math.min(plan.blickdauer, blick + (zu ? dt : -dt)));
      rumpf = Math.max(0, Math.min(plan.rumpfdauer, rumpf + (zu ? dt : -dt)));
      return {
        clip, zeit: seit * rate(clip), alt, altzeit: alt === clip ? seit * rate(clip)
          : Math.min(aufnahmen[alt].dauer, (laenge(alt) - naht + seit) * rate(alt)),
        anteil, kopf: sanft(blick / plan.blickdauer), rumpf: sanft(rumpf / plan.rumpfdauer),
      };
    },
  };
}
