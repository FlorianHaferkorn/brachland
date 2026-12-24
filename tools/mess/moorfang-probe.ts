/** G-144. CPU-Begehung mit dem Original-useFrame für Tiere und den echten Inhalten. */
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { GEHEN } from '../../src/spieler/tempo.js';
import { wildbegegnungsArt } from '../../src/kampf/gegnerregister.js';
import { wildZustand } from '../../src/spiel/heilung.js';
import { vorkommenSaatId } from '../../src/world/vorkommen-id.js';
import { regentenAktionen } from '../../src/ui/regentenEingabe.js';
import { abstand, GRENZEN, ladeMoorroute, messeMoorsegment, type Moorwelt, type Punkt } from './moorweg-probe.js';
import { bildeKreaturen } from './wehrfang-probe.js';
import { fahreSpielweg } from './spielweg.mjs';
import { fahreMoorfangSpur, moorfangfolge, moorfangSpur, type Moorfangweg } from './moorfang.mjs';

const MAUS_JE_RADIANT = 320;
const WAT_TEMPO = 1.9; // RegionsSzene, WATEN_TEMPO.

function segmentabstand(p: Punkt, a: Punkt, b: Punkt) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return abstand(p, [a[0] + t * dx, a[1] + t * dz]);
}

export async function pruefeMoorfang(welt: Moorwelt, wege: readonly Moorfangweg[]) {
  const daten = await import('../../src/data/inhalte.js');
  const { MIT_MODELL } = await import('../../src/world/kreaturgestalt.js');
  const r = daten.REGENTEN.get('brutmutter');
  assert(r && regentenAktionen(r, { beutel: { 'eiprobe-rein': 1 } }, false).includes('vorbereiten'));
  const vorlauf = ladeMoorroute();
  const bereinigt = new Set(vorlauf.abschnitte.filter(a => a.art === 'molch').map(a => a.id));
  const ausgang = vorlauf.punkte.at(-1)!;
  assert.deepEqual(wege[0].punkte[0], ausgang, 'Der D665-Gelegehalt ist der durchgehende Einstieg');
  assert(abstand(ausgang, welt.gelege) <= GRENZEN.gelege);
  const kampfart = (id: string, kreatur: string, vorbereitet: boolean) => wildbegegnungsArt(
    kreatur, 'fahlmoos', wildZustand(vorkommenSaatId(id), r.befall, false) === 'befallen', vorbereitet, false);
  const bestand = welt.vorkommen.filter(v => MIT_MODELL.has(v.kreatur) && !bereinigt.has(v.id));
  let meter = 0, proben = 0, wassertiefe = 0, steigung = 0, abstandFremde = Infinity;

  for (const [j, weg] of wege.entries()) {
    const fremde = bestand.filter(v => !wege.slice(0, j + 1).some(w => w.id === v.id) && kampfart(v.id, v.kreatur, true));
    if (j < moorfangfolge.length) {
      const t = moorfangfolge[j];
      const v = bestand.find(v => v.id === t.id);
      assert(v && kampfart(v.id, v.kreatur, true) === 'runde' && daten.KREATUREN.get(v.kreatur)?.fangbar, t.id);
      const gegner = daten.baueKaempfer(v.kreatur, v.stufe, 'rein');
      assert.deepEqual([v.kreatur, v.stufe, gegner.name, gegner.maxKp], ['sporenhahn', t.stufe, t.name, t.kp], t.id);
      assert.equal(wildZustand(vorkommenSaatId(v.id), r.befall, false), 'rein');
    }
    for (const [i, b] of weg.punkte.slice(1).entries()) {
      const a = weg.punkte[i], m = messeMoorsegment(welt, a, b);
      assert(m.schub < .001 && m.tiefe < GRENZEN.schwimmen && m.steigung <= GRENZEN.gefaelle,
        JSON.stringify({ id: weg.id, i, a, b, m }));
      meter += m.meter; proben += m.proben;
      wassertiefe = Math.max(wassertiefe, m.tiefe);
      steigung = Math.max(steigung, m.steigung);
      for (const v of fremde) {
        const d = segmentabstand([v.position[0], v.position[2]], a, b);
        abstandFremde = Math.min(abstandFremde, d);
      }
    }
  }
  return { meter, proben, wassertiefe, steigung, abstandFremde, ausgang, bereinigt, kampfart, bestand, MIT_MODELL };
}

type Begegnung = { id: string; tier: Punkt; figur: Punkt; abstand: number; sekunde: number; art: string };

/** In derselben Tierwelt umkehren. Nur der bestätigte Fang verändert ihren Verbrauchsfilter. */
export async function geheMoorfang(
  welt: Moorwelt, wege: readonly Moorfangweg[], grund: Awaited<ReturnType<typeof pruefeMoorfang>>,
  { bildMs = 45, vorbereitungsSekunden = 0, tempo = GEHEN, mitVorlauf = false, start = grund.ausgang }: {
    bildMs?: number; vorbereitungsSekunden?: number; tempo?: number; mitVorlauf?: boolean; start?: Punkt;
  } = {},
) {
  const position = new Vector3(grund.ausgang[0], welt.hoehe(grund.ausgang), grund.ausgang[1]);
  const frame = bildeKreaturen(grund.MIT_MODELL);
  let sekunde = 0, zeitMs = 0, vorbereitet = false, gehalten = false;
  let blick = moorfangSpur(wege, { start }).blick;
  let kampf: Begegnung | undefined;
  let tiefeMax = 0, schubMax = 0, schrittMax = 0;
  let laeufe: ReturnType<ReturnType<typeof bildeKreaturen>>;
  const faenge: Begegnung[] = [];
  const verbraucht = new Set(grund.bereinigt);
  const props: Parameters<ReturnType<typeof bildeKreaturen>>[0] = {
    vorkommen: welt.vorkommen, ziel: { current: { position } },
    kollision: welt.kollision, hoeheAn: (x, z) => welt.hoehe([x, z]), tiefeAn: (x, z) => welt.wasser([x, z]),
    verbraucht,
    onBegegnung(v, x, z) {
      if (grund.bereinigt.has(v.id)) return false;
      const art = grund.kampfart(v.id, v.kreatur, vorbereitet);
      if (!art) return false;
      kampf = { id: v.id, art, tier: [x, z], figur: [position.x, position.z],
        abstand: Math.hypot(position.x - x, position.z - z), sekunde };
      return true;
    },
  };
  const bild = (dt: number) => {
    zeitMs += dt * 1000;
    if (kampf) return;
    sekunde += dt;
    laeufe = frame(props, sekunde, dt);
  };
  if (mitVorlauf) {
    // Der letzte, bereits vermessene D665-Abschnitt wärmt ausschließlich
    // den Bestand an. Maßgeblich für den Beleg ist der folgende Eingabelauf.
    const route = ladeMoorroute();
    const halte = route.punkte.slice(route.abschnitte.at(-1)!.von);
    const vor = halte.at(-2)!;
    blick = Math.atan2(vor[0] - start[0], vor[1] - start[1]);
    for (const [i, ende] of halte.slice(1).entries()) {
      const anfang = halte[i], sek = abstand(anfang, ende) / GEHEN, schritte = Math.ceil(sek / .08);
      for (let j = 0; j < schritte; j++) {
        const f = j / schritte;
        const p: Punkt = [anfang[0] + (ende[0] - anfang[0]) * f, anfang[1] + (ende[1] - anfang[1]) * f];
        position.set(p[0], welt.hoehe(p), p[1]);
        bild(sek / schritte);
      }
    }
  }
  position.set(start[0], welt.hoehe(start), start[1]);
  bild(.05);
  for (let i = 0; i < vorbereitungsSekunden * 20; i++) bild(.05);
  assert(!kampf, JSON.stringify(kampf));
  vorbereitet = true;
  const ergebnis = await fahreMoorfangSpur((spur, optionen) => fahreSpielweg({
    lies: () => ({ x: position.x, z: position.z, zeitMs,
      dialog: kampf ? { art: kampf.art === 'runde' ? 'rundenkampf' : 'weltkampf', name: kampf.id } : null }),
    vorwaerts: (aktiv: boolean) => { gehalten = aktiv; },
    drehen: (px: number) => { assert(!gehalten && !kampf); blick -= px / MAUS_JE_RADIANT; return px; },
    warten: (ms: number) => {
      const dt = Math.min(ms / 1000, .1);
      if (gehalten && !kampf) {
        const a: Punkt = [position.x, position.z], dx = -Math.sin(blick), dz = -Math.cos(blick);
        const tiefe = welt.wasser(a);
        const ahead = welt.hoehe([a[0] + GRENZEN.tastweite * dx, a[1] + GRENZEN.tastweite * dz]);
        if ((ahead - position.y) / GRENZEN.tastweite <= GRENZEN.gefaelle) {
          const weg = (tiefe >= GRENZEN.waten ? WAT_TEMPO : tempo) * dt;
          const nominal: Punkt = [a[0] + weg * dx, a[1] + weg * dz];
          const b = welt.kollision.schiebeRaus(...nominal);
          const schub = abstand(b, nominal), naechsteTiefe = welt.wasser(b);
          assert(Math.max(tiefe, naechsteTiefe) < GRENZEN.schwimmen && schub < .01,
            JSON.stringify({ nominal, b, naechsteTiefe, schub }));
          tiefeMax = Math.max(tiefeMax, tiefe, naechsteTiefe);
          schubMax = Math.max(schubMax, schub);
          schrittMax = Math.max(schrittMax, abstand(a, b));
          assert(abstand(a, b) <= tempo * dt + .001, 'Positionssprung statt Gehschritt');
          position.set(b[0], welt.hoehe(b), b[1]);
        }
      }
      bild(dt);
    },
  }, spur, { ...optionen, abtastMs: bildMs }), wege, erwartung => {
    assert(kampf && kampf.id === erwartung.id, JSON.stringify({ erwartet: erwartung.id, kampf }));
    assert(!gehalten && kampf.abstand <= GRENZEN.molch && kampf.art === 'runde');
    faenge.push(kampf);
    verbraucht.add(kampf.id);
    props.verbraucht = new Set(verbraucht);
    // Die Szene steht im Runden-HUD. Hier ist nur sein in D695 separat bestätigter regulärer Fang verbucht.
    zeitMs += 1200;
    sekunde += 1.2;
    kampf = undefined;
  }, { blick, start }).catch(fehler => {
    const n = moorfangfolge[faenge.length]?.id;
    const gegner = n ? laeufe?.get(n) : undefined;
    throw Error(JSON.stringify({ gefangen: faenge, fehler: String(fehler), am: [position.x, position.z],
      gegner: gegner ? [gegner.x, gegner.z] : undefined, sekunde }));
  });
  assert(!gehalten);
  assert(abstand([position.x, position.z], grund.ausgang) <= .35);
  return { faenge, meter: ergebnis.gegangenM, abweichung: ergebnis.abweichungMaxM, schrittMax,
    tiefeMax, schubMax, sekunden: sekunde, ende: [position.x, position.z] as Punkt };
}
