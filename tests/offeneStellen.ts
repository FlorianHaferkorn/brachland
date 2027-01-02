/** D1842 · Offene Stellen einer Bewegungsprüfung. Die Grenze bleibt, der heutige Messwert
 * darf höchstens um den Spielraum steigen. Ohne Eintrag ist jede Überschreitung ein Fehler,
 * ein Eintrag ohne Überschreitung ebenso. */
import assert from 'node:assert/strict';

export type Offen = { stelle: string; gruppe: 'Vorgabe' | 'Kleidung'; wert: number; grenze: number; grund: string; ledger: string };
export const SPIELRAUM = 1.03;

export function offeneStellen(liste: readonly Offen[]) {
  const eintraege = new Map(liste.map(o => [o.stelle, o]));
  assert.equal(eintraege.size, liste.length, 'Stelle doppelt auf der Liste');
  const gemessen = new Map<string, { wert: number; grenze: number }>();
  return {
    /** Obergrenze prüfen. Je Stelle zählt der schlechteste Wert bis zum Abschluss. */
    hoechstens(stelle: string, wert: number, grenze: number): void {
      assert.ok(Number.isFinite(wert), stelle + ' ohne Messwert');
      const alt = gemessen.get(stelle);
      assert.ok(!alt || alt.grenze === grenze, stelle + ' mit zwei Grenzen');
      gemessen.set(stelle, { wert: Math.max(wert, alt?.wert ?? -Infinity), grenze });
    },
    /** Am Ende der Prüfung. Gibt alle Abweichungen auf einmal aus. */
    abschluss(): number {
      const fehler: string[] = [];
      for (const [stelle, { wert, grenze }] of gemessen) {
        const o = eintraege.get(stelle);
        if (!o) { if (wert > grenze) fehler.push(`nicht gelistet: ${stelle}, ${wert}, Grenze ${grenze}`); continue; }
        if (o.grenze !== grenze) fehler.push(`Grenze geändert: ${stelle}, Liste ${o.grenze}, Prüfung ${grenze}`);
        if (wert <= grenze) fehler.push(`erledigt, von der Liste nehmen: ${stelle}, ${wert}, Grenze ${grenze}`);
        else if (wert > o.wert * SPIELRAUM) fehler.push(`schlechter: ${stelle}, ${wert}, bisher ${o.wert}, Grenze ${grenze}`);
      }
      for (const stelle of eintraege.keys()) if (!gemessen.has(stelle)) fehler.push('nicht gemessen: ' + stelle);
      assert.deepEqual(fehler, [], fehler.join('\n'));
      for (const o of liste) console.log(`OFFEN ${o.ledger} ${o.stelle}: ${gemessen.get(o.stelle)!.wert.toFixed(3)}, Grenze ${o.grenze}. ${o.grund}`);
      console.log(liste.length ? `${liste.length} offen` : 'bestanden');
      return liste.length;
    },
  };
}
