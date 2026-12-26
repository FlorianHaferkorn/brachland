/** G-146. Landweg ab dem regulären Wehrhalt mit der Wildbegegnung aus der Spielszene. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { Vector3 } from 'three';
import { wildbegegnungsArt } from '../../src/kampf/gegnerregister.js';
import { wildZustand } from '../../src/spiel/heilung.js';
import { folgeSpur, wahrnehmung, wolfsreiz, type Grasbestand } from '../../src/spiel/schleichen.js';
import { BEWEGUNG, GEHEN } from '../../src/spieler/tempo.js';
import { regentenAktionen } from '../../src/ui/regentenEingabe.js';
import { bogenFrei, fluchtanteil, kursNach, rest } from '../../src/world/tierkurs.js';
import { vorkommenSaatId } from '../../src/world/vorkommen-id.js';
import type { Vorkommen } from '../../src/world/vorkommen.js';
import { distanz, ladeOentalAntritt, messeOentalSegment, oentalAntritt, type Punkt } from './oental-antritt-probe.js';
import { ladeWehrvorkommen } from './wehrkampf-daten.js';
import { wehrteam } from './wehrkampf.mjs';
import { fahreFangspur, wehrfangRueckweg } from './wehrfang.mjs';

export interface Fangweg { id: string; punkte: Punkt[] }
type Welt = Awaited<ReturnType<typeof ladeOentalAntritt>>;
type SzenenProps = {
  vorkommen: Vorkommen[];
  ziel: { current: { position: Vector3 } };
  kollision: { schiebeRaus: Welt['schiebeRaus'] };
  hoeheAn: (x: number, z: number) => number;
  tiefeAn: (x: number, z: number) => number;
  verbraucht: ReadonlySet<string>;
  onBegegnung: (v: Vorkommen, x: number, z: number) => boolean;
} & (
  | { gras?: undefined }
  | { gras: Grasbestand; schritt: { current: { ducken?: number; tempo: number } }; leiserTritt?: boolean }
);
type Laufposition = { x: number; z: number };
type Begegnung = { id: string; tier: Punkt; figur: Punkt; abstand: number; sekunde: number };
type Bild = (state: { clock: { elapsedTime: number } }, dt: number) => void;

function szenenKreaturen() {
  const pfad = new URL('../../src/scenes/RegionsSzene.tsx', import.meta.url);
  const baum = ts.createSourceFile(pfad.pathname, readFileSync(pfad, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const namen = new Set([
    'KREATUR_SICHT', 'KREATUR_NEUBEWERTUNG', 'BEGEGNUNG_AB', 'SPERRE_BIS',
    'LAUF_RADIUS', 'LAUF_TEMPO', 'LAUF_AUFMERKEN', 'BLEIBT_STEHEN',
  ]);
  const konstanten = baum.statements.filter(s => ts.isVariableStatement(s) &&
    s.declarationList.declarations.some(d => namen.has(d.name.getText(baum))));
  assert.equal(konstanten.length, namen.size, 'Quellanker der Begegnungsparameter');
  const wuerfel = baum.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === 'laufWuerfel');
  const kreaturen = baum.statements.find((s): s is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(s) && s.name?.text === 'Kreaturen');
  const jsx = kreaturen?.body?.statements.at(-1);
  assert(wuerfel && kreaturen && jsx && ts.isReturnStatement(jsx), 'Quellanker des Kreaturenlaufs');
  // Die Host-Hooks führen den echten Bild-Callback aus. Sein JSX ist nur Darstellung.
  const text = [
    ...konstanten.map(s => s.getText(baum).replace(/^export /, '')),
    wuerfel.getText(baum), baum.text.slice(kreaturen.getStart(baum), jsx.getStart(baum)), 'return laeufe.current;', '}',
    'Kreaturen;',
  ].join('\n');
  return ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}

export function bildeKreaturen(modelle: ReadonlySet<string>) {
  const speicher: { wert: unknown; deps?: readonly unknown[] }[] = [];
  let naechster = 0, aktualisiert = true, bild: Bild | undefined;
  let laeufe: ReadonlyMap<string, Laufposition> | undefined;
  let vorigerVerbrauch: ReadonlySet<string> | undefined;
  const slot = (anfang: () => unknown) => {
    const n = naechster++;
    return speicher[n] ??= { wert: anfang() };
  };
  const gleich = (a: readonly unknown[] | undefined, b: readonly unknown[]) =>
    a?.length === b.length && b.every((v, i) => Object.is(a[i], v));
  const merken = (f: () => unknown, deps: readonly unknown[]) => {
    const s = slot(() => undefined);
    if (!gleich(s.deps, deps)) { s.wert = f(); s.deps = deps; }
    return s.wert;
  };
  const zeichne = runInNewContext(szenenKreaturen(), {
    THREE: { Vector3 }, MIT_MODELL: modelle, vorkommenSaatId, bogenFrei, fluchtanteil, kursNach, rest,
    BEWEGUNG, wahrnehmung, wolfsreiz, folgeSpur,
    useMemo: merken, useEffect: merken,
    useRef: (wert: unknown) => slot(() => ({ current: wert })).wert,
    useState: (wert: unknown) => {
      const s = slot(() => wert);
      return [s.wert, (neu: unknown) => { s.wert = neu; aktualisiert = true; }];
    },
    // D1096: Tiere hängen an der Spielzeit; in der Probe ist kein Fenster offen.
    useSpielbild: (f: Bild) => { bild = f; }, SPIELPAUSE: { an: false },
  }) as (props: SzenenProps) => ReadonlyMap<string, Laufposition>;
  return (props: SzenenProps, sekunde: number, dt: number) => {
    if (aktualisiert || vorigerVerbrauch !== props.verbraucht) {
      vorigerVerbrauch = props.verbraucht;
      naechster = 0;
      aktualisiert = false;
      laeufe = zeichne(props);
    }
    assert(bild);
    bild({ clock: { elapsedTime: sekunde } }, dt);
    return laeufe;
  };
}

export async function pruefeWehrfang(wege: readonly Fangweg[], {
  tempo = GEHEN, mitAntritt = true,
}: { tempo?: number; mitAntritt?: boolean } = {}) {
  const welt = await ladeOentalAntritt();
  const daten = await import('../../src/data/inhalte.js');
  const { MIT_MODELL } = await import('../../src/world/kreaturgestalt.js');
  const vorkommen = await ladeWehrvorkommen(daten);
  const regent = daten.REGENTEN.get('flussvater');
  assert(regent);
  const start = oentalAntritt.punkte.at(-1);
  assert(start && distanz(start, welt.anker(regent.id)) < 18);
  assert(regentenAktionen(regent, { beutel: {} }, false).includes('vorbereiten'));
  assert.deepEqual(wege.map(w => vorkommenSaatId(w.id)), wehrteam.slice(1).map(w => w.id));
  const netz = welt.trittnetze(wege.flatMap(w => w.punkte));
  const frame = bildeKreaturen(MIT_MODELL);
  const einstieg = mitAntritt ? oentalAntritt.punkte[0] : start;
  const position = new Vector3(einstieg[0], welt.trittHoehe(einstieg), einstieg[1]);
  const stand = { gefangen: new Set<string>() };
  let kampf: Begegnung | undefined;
  const vorher = oentalAntritt.punkte.at(-2);
  assert(vorher);
  let blick = Math.atan2(vorher[0] - start[0], vorher[1] - start[1]);
  let sekunde = 0, meterGegangen = 0, maxTiefe = 0, groessterSchub = 0;
  const befall = regent.befall;
  let vorbereitet = false;
  const props: SzenenProps = {
    vorkommen, ziel: { current: { position } }, verbraucht: stand.gefangen,
    kollision: { schiebeRaus: welt.schiebeRaus }, hoeheAn: (x, z) => welt.trittHoehe([x, z]), tiefeAn: (x, z) => welt.wasserTiefe([x, z]),
    onBegegnung(v, x, z) {
      const zustand = wildZustand(vorkommenSaatId(v.id), befall, false);
      const art = wildbegegnungsArt(v.kreatur, 'oental', zustand === 'befallen', vorbereitet, false);
      if (!vorbereitet) {
        assert.equal(art, null, 'Unerwartete Kampfberührung im belegten Antritt: ' + v.id);
        return false;
      }
      if (art !== 'runde') return false;
      kampf = { id: v.id, tier: [x, z], figur: [position.x, position.z],
        abstand: Math.hypot(position.x - x, position.z - z), sekunde };
      return true;
    },
  };
  let laeufe: ReadonlyMap<string, Laufposition> | undefined;
  function tick(dt = .05) {
    sekunde += dt;
    laeufe = frame(props, sekunde, dt);
  }
  async function gehe(punkte: readonly Punkt[], beiKampfAnhalten: boolean) {
    const signalgeber = new AbortController();
    let w = false;
    const bericht = await fahreFangspur({
      lies: () => ({ x: position.x, z: position.z, zeitMs: sekunde * 1000 }),
      vorwaerts: aktiv => { w = aktiv; },
      drehen: px => { assert(!w); blick -= px / 320; return px; },
      warten: ms => {
        const dt = Math.min(ms / 1000, .1);
        if (w) {
          const fuss: Punkt = [position.x, position.z];
          const dx = -Math.sin(blick), dz = -Math.cos(blick);
          const tiefe = welt.wasserTiefe(fuss);
          const vorausY = welt.trittHoehe([fuss[0] + dx * 1.4, fuss[1] + dz * 1.4]);
          const steigung = (vorausY - position.y) / 1.4;
          assert(tiefe < 1.35 && Number.isFinite(steigung), 'Gehschritt ohne begehbaren Grund');
          if (steigung <= Math.tan(40 * Math.PI / 180)) {
            const meter = (tiefe >= .3 ? 1.9 : tempo) * dt;
            const versuch: Punkt = [fuss[0] + dx * meter, fuss[1] + dz * meter];
            const ziel = welt.schiebeRaus(...versuch);
            const schub = distanz(ziel, versuch);
            const zielTiefe = welt.wasserTiefe(ziel);
            assert(zielTiefe < 1.35 && schub < .01, JSON.stringify({ ziel, tiefe: zielTiefe, schub }));
            groessterSchub = Math.max(groessterSchub, schub);
            maxTiefe = Math.max(maxTiefe, tiefe, zielTiefe);
            meterGegangen += distanz(ziel, fuss);
            position.set(ziel[0], welt.trittHoehe(ziel), ziel[1]);
          }
        }
        tick(dt);
        if (kampf && beiKampfAnhalten) signalgeber.abort();
        else assert(!kampf, 'Unerwartete Begegnung auf dem Rückweg');
      },
    }, punkte, blick, signalgeber.signal);
    assert(!w, 'W darf nach dem Weg oder der Begegnung nicht gehalten sein');
    assert(bericht.fertig || (beiKampfAnhalten && bericht.fehler?.art === 'abgebrochen'), JSON.stringify(bericht.fehler));
    return bericht;
  }
  try {
    assert(netz.bandnetze > 0);
    if (mitAntritt) {
      // Vorlauf auf der bereits im Browser begangenen Stützpunktkette. Damit
      // beginnen Tiere, die auf dem Antritt sichtbar waren, ihren Gang nicht neu.
      for (const [i, ende] of oentalAntritt.punkte.slice(1).entries()) {
        const anfang = oentalAntritt.punkte[i];
        const dauer = distanz(anfang, ende) / GEHEN;
        const schritte = Math.ceil(dauer / .1);
        for (let j = 1; j <= schritte; j++) {
          const t = j / schritte;
          const p: Punkt = t === 1 ? ende : [
            anfang[0] + (ende[0] - anfang[0]) * t, anfang[1] + (ende[1] - anfang[1]) * t,
          ];
          position.set(p[0], welt.trittHoehe(p), p[1]);
          tick(dauer / schritte);
        }
      }
    }
    tick();
    assert.equal(kampf, undefined);
    assert.deepEqual([position.x, position.z], start);
    const beginn = sekunde;
    vorbereitet = true;
    const faenge = [];
    for (const weg of wege) {
      const v = vorkommen.find(v => v.id === weg.id);
      assert(v && MIT_MODELL.has(v.kreatur) && daten.KREATUREN.get(v.kreatur)?.fangbar);
      assert.equal(wildZustand(vorkommenSaatId(v.id), befall, false), 'rein');
      assert.equal(wildbegegnungsArt(v.kreatur, 'oental', false, false, false), null);
      assert.equal(wildbegegnungsArt(v.kreatur, 'oental', false, true, false), 'runde');
      assert.deepEqual(weg.punkte[0], start);
      for (const punkte of [weg.punkte, weg.punkte.slice().reverse()]) {
        for (const [i, ende] of punkte.slice(1).entries()) {
          const korridor = messeOentalSegment(welt, punkte[i], ende, .6, .25, true);
          const mitte = messeOentalSegment(welt, punkte[i], ende, 0, .25, true);
          assert(korridor.tiefe < 1.35 && korridor.schub < .01 && mitte.steil < Math.tan(40 * Math.PI / 180),
            JSON.stringify({ id: weg.id, von: punkte[i], ende, korridor, mitte }));
        }
      }
      const anfang: Punkt = [position.x, position.z];
      const hin = await gehe([anfang, ...weg.punkte.slice(1)], true);
      const meldung = kampf as Begegnung | undefined;
      assert(meldung && meldung.id === weg.id, JSON.stringify({ erwartet: weg.id, ergebnis: meldung, ende: [position.x, position.z], tierAmEnde: laeufe?.get(weg.id) }));
      assert(meldung.abstand <= 4.5);
      faenge.push(meldung);

      // D670 prüft Fangen und Weiter separat am echten Kampfbildschirm. Hier folgt
      // dessen normaler Verbrauch der bestätigten Begegnung, damit der Rückweg messbar ist.
      stand.gefangen.add(meldung.id);
      props.verbraucht = new Set(stand.gefangen);
      kampf = undefined;
      // Knappe Standzeit für den Fangdialog vor der Rückkehr zur Steuerung.
      for (let i = 0; i < 40; i++) tick();
      const umkehr = wehrfangRueckweg(weg.punkte, meldung.figur, hin.wegpunkte.at(-1)?.nr ?? 0);
      await gehe(umkehr, false);
      assert(distanz([position.x, position.z], start) <= .35, 'Wehrhalt auf dem Rückweg verfehlt');
    }
    return { faenge, vorlaufSekunden: beginn, meter: meterGegangen, maxTiefe, groessterSchub, ende: [position.x, position.z] as Punkt };
  } finally { netz.entsorge(); }
}
