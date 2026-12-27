/** D1601–D1608. Nur Erscheinung. Tempo, Kapsel, Treffer und Traglast lesen diese Daten nicht. */
import type { z } from 'zod';
import { Figurenform as Formschema } from '../data/schema.js';
import type { HeldWahl } from './held.js';
import daten from '../../content/figurenwahl.json';

export type Figurenform = z.infer<typeof Formschema>;
export type Entwurf = HeldWahl & { form: Figurenform };
export const GRUPPEN = ['Vorlage', 'Körper', 'Gesicht', 'Haar', 'Haut', 'Kleidung', 'Name'] as const;
/** Seit 27.12.2026 Vorgabe (Freigabe Flo); `?figureneditor=0` zeigt den alten Editor. */
export const FIGURENEDITOR = typeof location !== 'undefined' && new URLSearchParams(location.search).get('figureneditor') !== '0';

const { groesse, koepfe } = daten;
const begrenze = (cm: number) => Math.min(groesse.max, Math.max(groesse.min, cm));

/** Auch alte Figuren behalten Haar, Bart und die freie Kombination aus Anrede und Körper. */
export function entwurf(wahl: HeldWahl): Entwurf {
  const alt = Formschema.safeParse(wahl.form);
  const form = alt.success ? { ...alt.data, groesse: begrenze(alt.data.groesse) } : {
    ...koepfe[0], statur: 0, groesse: groesse[wahl.koerper], narben: 0, sommersprossen: 0, augenfarbe: '',
  };
  return { ...wahl, form };
}

export function massstab(wahl: HeldWahl): number {
  return wahl.form ? begrenze(wahl.form.groesse) / groesse[wahl.koerper] : 1;
}

/** Bindepose in m. Hüfte, Taille und Brust werden zusammen mit den Kleidern
 * breiter. An Oberschenkeln, Hals und vor dem Ellbogen läuft das Maß aus. */
export function rumpffaktor(statur: number, x: number, y: number): number {
  const { schenkel, huefte, brust, hals, schulter, arm } = daten.rumpfMeter;
  const weich = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  return 1 + statur * daten.staturAnteil * weich((y - schenkel) / (huefte - schenkel))
    * weich((hals - y) / (hals - brust)) * weich((arm - Math.abs(x)) / (arm - schulter));
}

export function mitKoerper(w: Entwurf, koerper: HeldWahl['koerper']): Entwurf {
  const cm = w.form.groesse === groesse[w.koerper] ? groesse[koerper] : w.form.groesse;
  return { ...w, koerper, form: { ...w.form, groesse: cm } };
}

export function mitVorlage(w: Entwurf, index: number): Entwurf {
  return { ...w, form: { ...w.form, ...koepfe[index] } };
}

/** Nur ein anatomisch abgestimmter Kopf, ohne acht voneinander unabhängige Extremwerte.
 * Körper, Anrede und Name bleiben die bewusste Wahl des Spielers. */
export function wuerfleFigur(w: Entwurf, zufall = Math.random): Entwurf {
  const ziehe = <T>(liste: readonly T[]) => liste[Math.floor(zufall() * liste.length)];
  const rund = (x: number) => Math.round(x * 20) / 20;
  const cm = groesse[w.koerper] + Math.round((zufall() - zufall()) * (groesse.max - groesse.min) / 2);
  return {
    ...w, haut: ziehe(daten.haut), haarfarbe: ziehe(Object.values(daten.haar)),
    kleidfarbe: ziehe(Object.values(daten.stoff)) || undefined,
    form: {
      ...ziehe(koepfe), groesse: begrenze(cm), statur: rund(zufall() - zufall()),
      narben: rund(zufall() ** 4), sommersprossen: rund(zufall() ** 2), augenfarbe: ziehe(Object.values(daten.augen)),
    },
  };
}
