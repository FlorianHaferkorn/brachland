/**
 * D845: Wohin ein gesundes Tier schaut, wenn es nichts zu tun hat: geradeaus, zur Seite, mit der Nase am Boden. Ungleich lang, aus
 * einem Seed. Daran erkennt man den gereinigten Wolf; der befallene geht ohne jede Abweichung. Rein, ohne three.js.
 */
export interface Blickziel { /** Bogenmass, links positiv. */ gier: number; /** Bogenmass, aufwärts positiv. */ nick: number; /** 0 bis 1: Nase am Boden. */ nase: number }

export function baueUmsehen(saat: number) {
  let s = saat >>> 0 || 1;
  const wurf = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ziel: Blickziel = { gier: 0, nick: 0, nase: 0 };
  let rest = 1 + 2 * wurf(), seite = wurf() < .5 ? -1 : 1, gerade = true;
  return {
    /** Ein Schritt der Uhr. `ruhig` = Stehen oder Schritt; im Trab hält es den Kopf vorn und schaut nur kurz. */
    schau(dt: number, ruhig = true): Readonly<Blickziel> {
      rest -= dt;
      if (rest <= 0) {
        gerade = !gerade; const w = wurf();
        if (gerade) { ziel.gier = (wurf() - .5) * .16; ziel.nick = 0; ziel.nase = 0; rest = 1.2 + 4.8 * wurf() ** 1.6; }
        else if (ruhig && w < .42) { ziel.gier = (wurf() - .5) * .5; ziel.nick = 0; ziel.nase = 1; rest = 1.1 + 2.6 * wurf(); }
        else { if (wurf() < .7) seite = -seite; ziel.gier = seite * (ruhig ? .35 + .6 * wurf() : .15 + .25 * wurf()); ziel.nick = (wurf() - .3) * .16; ziel.nase = 0; rest = (ruhig ? .6 : .3) + 1.5 * wurf() ** 2; }
      }
      if (!ruhig && ziel.nase) { ziel.nase = 0; ziel.gier = 0; }
      return ziel;
    },
  };
}
