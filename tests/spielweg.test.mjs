import { deepStrictEqual, equal, ok, rejects } from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fahreSpielweg, laufeBrowserSpielweg, spielwegAusAbschnitten } from '../tools/mess/spielweg.mjs';

const gerade = { blick: Math.PI / 2, punkte: [[0, 0], [-4, 0]] };

function laufmodell({ x = 0, z = 0, blick = Math.PI / 2, speed = 3, nachWarten } = {}) {
  const weg = { x, z, zeitMs: 1000, blick, w: false, dialog: null };
  const tasten = [], zuege = [];
  const steuerung = {
    lies: async () => ({ x: weg.x, z: weg.z, zeitMs: weg.zeitMs, dialog: weg.dialog }),
    vorwaerts: async an => { tasten.push({ an, zeitMs: weg.zeitMs, dialog: weg.dialog?.art }); weg.w = an; },
    drehen: async px => {
      ok(!weg.w && !weg.dialog, 'Drehung nur bei freier Ansicht und ohne gehaltenes W');
      ok(Math.abs(px) >= 12);
      zuege.push(px); weg.blick -= px / 320; return px;
    },
    warten: async ms => {
      weg.zeitMs += ms;
      if (weg.w && !weg.dialog) {
        weg.x -= Math.sin(weg.blick) * speed * ms / 1000;
        weg.z -= Math.cos(weg.blick) * speed * ms / 1000;
      }
      nachWarten?.(weg);
    },
  };
  return { weg, steuerung, tasten, zuege };
}

test('erreicht ein Eckziel trotz Fund und Menüpause mit echten Eingabeflanken im Adapter', async () => {
  let fundDa = false;
  const m = laufmodell({ nachWarten: zustand => {
    if (!fundDa && zustand.x < -1.5) {
      fundDa = true;
      zustand.dialog = { art: 'fund', name: 'Pegellatte' };
    }
  } });
  const gesehen = [];
  const bericht = await fahreSpielweg(m.steuerung, {
    ...gerade, punkte: [[0, 0], [-4, 0], [-4, -5]],
    halte: { 1: { id: 'Wirt', radius: .60 } },
  }, {
    stillstandMs: 450, abweichungM: 1.25, pausenlimitMs: 3200,
    beiPause: async ({ art, name }) => {
      equal(m.weg.w, false);
      gesehen.push(name);
      const ort = [m.weg.x, m.weg.z];
      await m.steuerung.warten(900);
      deepStrictEqual([m.weg.x, m.weg.z], ort);
      if (art === 'fund' || art === 'menue') m.weg.dialog = null;
    },
    beiWegpunkt: async ({ halt }) => {
      equal(halt.id, 'Wirt');
      equal(m.weg.w, false);
      await m.steuerung.warten(840);
      m.weg.dialog = { art: 'menue', name: 'Spielmenü' };
    },
  });
  equal(bericht.fehler, null);
  equal(bericht.fertig, true);
  deepStrictEqual(gesehen, ['Pegellatte', 'Spielmenü']);
  deepStrictEqual(bericht.wegpunkte.map(p => p.nr), [1, 2]);
  ok(bericht.gegangenM > 7 && bericht.abweichungMaxM < 1.25);
  ok(bericht.pausen.every(p => p.bisMs > p.abMs));
  ok(bericht.pausen.some(p => p.dialoge.some(d => d.art === 'halt')));
  ok(m.zuege.length > 3);
  equal(m.weg.w, false);
  ok(m.tasten.filter(t => t.an).every(t => !t.dialog));
});

test('meldet Hängenbleiben mit Ziel und tatsächlicher Position und löst W', async () => {
  const m = laufmodell({ speed: 0 });
  const b = await fahreSpielweg(m.steuerung, gerade, { stillstandMs: 420 });
  equal(b.fertig, false);
  equal(b.fehler.art, 'stillstand');
  equal(b.fehler.ziel, 1);
  deepStrictEqual(b.fehler.position, [0, 0]);
  equal(b.gegangenM, 0);
  deepStrictEqual(m.tasten.map(t => t.an), [true, false]);
});

test('eine einzelne blockierte Beobachtung zählt nicht als Hängenbleiben, bleibt aber in der Zeitspur', async () => {
  const m = laufmodell();
  const warten = m.steuerung.warten;
  let einmal = false;
  m.steuerung.warten = async ms => {
    if (!einmal && m.weg.w) {
      einmal = true;
      m.weg.zeitMs += 2000;
    } else await warten(ms);
  };
  const b = await fahreSpielweg(m.steuerung, gerade, { stillstandMs: 420 });
  equal(b.fehler, null);
  equal(b.fertig, true);
  ok(b.gehMs - b.fortschrittsMs >= 1900);
});

test('meldet Kursabweichung und versucht nicht, einen Routenpunkt zu überspringen', async () => {
  const m = laufmodell({ nachWarten: s => { if (s.w) s.z = 3.2; } });
  const b = await fahreSpielweg(m.steuerung, gerade, { abweichungM: 1.5 });
  equal(b.fehler.art, 'abweichung');
  equal(b.fehler.position[1], 3.2);
  equal(b.wegpunkte.length, 0);
  equal(m.weg.w, false);
});

const antritt = spielwegAusAbschnitten(JSON.parse(readFileSync(
  new URL('../tools/mess/oental-antritt-punkte.json', import.meta.url), 'utf8',
)));
const werkstor = antritt.halte[122];
const werkstorweg = {
  blick: Math.atan2(-20, -24),
  punkte: antritt.punkte.slice(121, 124),
  halte: { 1: werkstor },
};

function werkstorprobe(seitlich = 0) {
  const [x, z] = werkstorweg.punkte[0];
  const spur = laufmodell({ x, z, blick: werkstorweg.blick, speed: 4.2 });
  const warten = spur.steuerung.warten;
  let vorLuecke = false, nachLuecke = false;
  spur.steuerung.warten = async ms => {
    if (vorLuecke && !nachLuecke && spur.weg.w) {
      nachLuecke = true;
      spur.weg.zeitMs += 1536.7;
      spur.weg.x = 1307.1973954405253 + seitlich;
      spur.weg.z = 1175.81385363238;
      return;
    }
    await warten(ms);
    if (!vorLuecke && spur.weg.w && spur.weg.x >= 1303.40 && spur.weg.z >= 1171.28) {
      vorLuecke = true;
      spur.weg.x = 1303.4994541498488;
      spur.weg.z = 1171.3464375315466;
    }
  };
  return spur;
}

test('Werkstor 122 nach langer Beobachtungslücke wenden, anhalten und den Rückweg erst nach dem Dialog beginnen', async () => {
  equal(werkstor.id, 'werk-schichtbuch');
  equal(werkstor.radius, .65);
  const m = werkstorprobe();
  const halte = [];
  const b = await fahreSpielweg(m.steuerung, werkstorweg, {
    abweichungM: .95,
    beiWegpunkt: p => {
      equal(m.weg.w, false);
      ok(Math.hypot(p.x - 1304, p.z - 1172) <= .65);
      ok(Math.hypot(p.x - werkstor.anker[0], p.z - werkstor.anker[1]) <= werkstor.aktionsradius);
      ok(m.zuege.length > 10, 'Wende über die vorhandenen Mauszüge');
      halte.push(p.nr);
    },
  });
  equal(b.fehler, null);
  equal(b.fertig, true);
  deepStrictEqual(halte, [1]);
  deepStrictEqual(b.wegpunkte.map(p => p.nr), [1, 2]);
  const u = b.spur.find(p => p.ueberlaufM > 0);
  equal(u?.x, 1307.1973954405253);
  equal(u?.phase, 'halt');
  equal(m.weg.w, false);
});

test('Werkstor 122 lehnt einen unplausiblen Sprung entlang der Lauflinie ab', async () => {
  const m = werkstorprobe();
  const lies = m.steuerung.lies;
  m.steuerung.lies = async () => {
    const p = await lies();
    return p.x === 1307.1973954405253 ? { ...p, x: p.x + 10, z: p.z + 12 } : p;
  };
  const b = await fahreSpielweg(m.steuerung, werkstorweg, { abweichungM: .95 });
  equal(b.fehler.art, 'abweichung');
  equal(b.wegpunkte.length, 0);
  equal(m.weg.w, false);
});

test('Werkstor 122 weist seitliche Abweichung trotz langer Beobachtungslücke zurück', async () => {
  const m = werkstorprobe(2);
  const b = await fahreSpielweg(m.steuerung, werkstorweg, { abweichungM: .95 });
  equal(b.fehler.art, 'abweichung');
  equal(b.wegpunkte.length, 0);
  equal(m.weg.w, false);
});

test('falscher Start, zu lange Pause und verlorene Positionssonde ergeben getrennte Befunde', async () => {
  const falsch = laufmodell({ x: -4 });
  equal((await fahreSpielweg(falsch.steuerung, gerade)).fehler.art, 'start');
  deepStrictEqual(falsch.tasten, []);

  const wartend = laufmodell();
  wartend.weg.dialog = { art: 'menue', name: 'Spielmenü' };
  const pausiert = await fahreSpielweg(wartend.steuerung, gerade, { pausenlimitMs: 120 });
  equal(pausiert.fehler.art, 'pause');
  equal(pausiert.gehMs, 0);
  deepStrictEqual(wartend.tasten, []);

  const m = laufmodell();
  const lesen = m.steuerung.lies;
  m.steuerung.lies = async () => {
    if (m.weg.w) throw new Error('Szenensonde verloren');
    return lesen();
  };
  equal((await fahreSpielweg(m.steuerung, gerade)).fehler.art, 'beobachtung');
  equal(m.weg.w, false);
  await rejects(fahreSpielweg(m.steuerung, { blick: 0, punkte: [[0, 0], [0, 0]] }), /Stützpunkte/);
});

test('hält Abschlusshandlungen mit realer Pausenzeit getrennt vom Gehweg', async () => {
  const m = laufmodell();
  const b = await fahreSpielweg(m.steuerung, { ...gerade, halte: { 1: { id: 'Fund', radius: .8 } } }, {
    beiWegpunkt: async p => {
      equal(p.halt.id, 'Fund');
      equal(m.weg.w, false);
      await m.steuerung.warten(1400);
    },
  });
  equal(b.fertig, true);
  ok(b.endeMs - b.pausen[0].abMs >= 1400 && b.endeMs - b.pausen[0].abMs <= 1445);
  equal(b.pausen[0].bisMs, b.endeMs);
  ok(b.gehMs < 1400);
});

test('Playwright-Adapter verwendet sichere Mauszüge und gibt den Beobachtungshandle frei', async () => {
  const m = laufmodell({ blick: 0 });
  let mausX = 0, mausStart = null, geloest = false;
  const abschnitte = [];
  const figur = { evaluate: m.steuerung.lies, dispose: async () => { geloest = true; } };
  const seite = {
    evaluateHandle: async (_, start) => { deepStrictEqual(start, [0, 0]); return figur; },
    locator: k => {
      equal(k, 'canvas');
      const rahmen = { x: 0, y: 0, width: 960, height: 540 };
      // Bei 960 × 540 liegt der erste Punkt auf der Regentenkarte.
      const canvas = {
        getBoundingClientRect: () => rahmen,
        ownerDocument: { elementFromPoint: (x, y) => x >= 679 && y >= 226 ? {} : canvas },
      };
      return { first: () => ({ boundingBox: async () => rahmen, evaluate: async fn => fn(canvas) }) };
    },
    keyboard: {
      down: async k => { equal(k, 'w'); await m.steuerung.vorwaerts(true); },
      up: async k => { equal(k, 'w'); await m.steuerung.vorwaerts(false); },
    },
    mouse: {
      move: async x => {
        if (mausStart !== null) m.weg.blick -= (x - mausX) / 320;
        mausX = x;
      },
      down: async () => { ok(mausX > 480); ok(mausX < 679); equal(m.weg.w, false); mausStart = mausX; },
      up: async () => { abschnitte.push(mausX - mausStart); mausStart = null; },
    },
    waitForTimeout: m.steuerung.warten,
  };
  const b = await laufeBrowserSpielweg(seite, { ...gerade, blick: 0 });
  equal(b.fehler, null);
  ok(abschnitte.length > 3 && abschnitte.every(dx => Math.abs(dx) >= 12));
  equal(m.weg.w, false);
  equal(geloest, true);
});

test('nimmt Abschnittsgrenzen genau einmal auf und prüft beim Halt den tatsächlichen Auslöser', async () => {
  const weg = spielwegAusAbschnitten({
    start: [0, 0], blick: Math.PI / 2,
    abschnitte: [
      { id: 'Wirt', art: 'ort', punkte: [[0, 0], [-4, 0]], anker: [-4.7, 0], radius: .8 },
      { id: 'Wirt', art: 'ort', punkte: [[-4, 0], [-4, -5]], anker: [-4, -5], radius: 1 },
    ],
  });
  const m = laufmodell();
  const b = await fahreSpielweg(m.steuerung, weg);
  equal(b.fehler, null);
  deepStrictEqual(b.wegpunkte.map(p => p.halt.abschnitt), [0, 1]);
  ok(Math.hypot(b.wegpunkte[0].x + 4.7, b.wegpunkte[0].z) <= .8);
  const gepackt = spielwegAusAbschnitten({
    start: [0, 0], blick: Math.PI / 2, punkte: [[0, 0], [-4, 0], [-4, -5]],
    halte: { 1: { radius: .65 } },
    abschnitte: [
      { id: 'Wirt', art: 'ort', von: 0, bis: 1, anker: [-4.7, 0], ausloeserRadius: .8 },
      { id: 'Wirt', art: 'ort', von: 1, bis: 2, anker: [-4, -5], ausloeserRadius: 1 },
    ],
  });
  equal(gepackt.halte[1].radius, .65);
  equal(gepackt.halte[1].aktionsradius, .8);
  deepStrictEqual(gepackt.punkte, weg.punkte);
  const luecke = { start: [0, 0], blick: 0, abschnitte: [
    { id: 'fremd', art: 'weg', punkte: [[.3, 0], [-4, 0]], anker: [-4, 0], radius: 1 },
  ] };
  await rejects(async () => spielwegAusAbschnitten(luecke), /Abschnittsübergang/);
});

test('automatisch geöffneter Fund am Abschlusshalt muss vor dem erfolgreichen Ende geschlossen sein', async () => {
  const m = laufmodell();
  const titel = 'Am Stauwehr';
  const b = await fahreSpielweg(m.steuerung, { ...gerade, halte: { 1: { id: 'stauwehr' } } }, {
    beiWegpunkt: async () => { m.weg.dialog = { art: 'fund', name: titel }; },
    beiPause: async ({ name }) => {
      equal(name, titel);
      equal(m.weg.w, false);
      await m.steuerung.warten(300);
      m.weg.dialog = null;
    },
  });
  equal(b.fehler, null);
  equal(b.wegpunkte.length, 1);
  deepStrictEqual(b.pausen.map(p => p.dialoge[0].art), ['halt', 'fund']);
  equal(b.endeMs, b.pausen[1].bisMs);
});

const hausAusgang = {
  blick: Math.atan2(.05939, 1.29865),
  punkte: [[247.69904, -244.93692], [247.63965, -246.23557]],
  halte: { 1: { id: 'Antritt', radius: .085 } },
};
const hausGrenzen = { zeitlimitMs: 45_000, abweichungM: .45, fortschrittM: .14 };

function hausRueckwegprobe(seitenversatz = 0) {
  const [x, z] = hausAusgang.punkte[0];
  const m = laufmodell({ x, z, blick: hausAusgang.blick, speed: 4.2 });
  const warten = m.steuerung.warten;
  let ankunft = false, nachlauf = false;
  m.steuerung.warten = async ms => {
    if (!ankunft && m.weg.w && m.weg.z <= -246.023) {
      // Letzte Probe im Kreis aus 03-rueckweg.json. W wird erst danach gelöst.
      Object.assign(m.weg, { x: 247.6365161346019, z: -246.26065098312924 });
      m.weg.zeitMs += 67.7;
      ankunft = true;
      return;
    }
    if (ankunft && !nachlauf && !m.weg.w) {
      Object.assign(m.weg, { x: 247.62290045773534 + seitenversatz, z: -246.37788294927023 });
      m.weg.zeitMs += 63.6;
      nachlauf = true;
      return;
    }
    await warten(ms);
  };
  return m;
}

test('Haus 1889: Antritt nach Restweg erneut angehen und genau einmal im Stillstand bestätigen', async () => {
  const m = hausRueckwegprobe();
  const antritte = [];
  const b = await fahreSpielweg(m.steuerung, hausAusgang, {
    ...hausGrenzen,
    beiWegpunkt: p => { antritte.push(p); equal(m.weg.w, false); },
  });
  equal(b.fehler, null);
  equal(b.fertig, true);
  deepStrictEqual(antritte, b.wegpunkte);
  equal(antritte.length, 1);
  const aussen = b.spur.find(p => p.z === -246.37788294927023);
  ok(aussen && aussen.zeitMs < antritte[0].zeitMs);
  const antritt = antritte[0];
  const [tx, tz] = hausAusgang.punkte[1];
  ok(Math.hypot(antritt.x - tx, antritt.z - tz) <= .085);
  const vorBestaetigung = b.spur[b.spur.findIndex(p => p.zeitMs === antritt.zeitMs) - 1];
  deepStrictEqual([vorBestaetigung.x, vorBestaetigung.z], [antritt.x, antritt.z]);
  equal(vorBestaetigung.phase, 'halt');
  ok(m.tasten.filter(t => t.an && t.zeitMs > aussen.zeitMs).length > 0);
});

test('Haus 1889: Seitenversatz beim Loslassen bleibt ein Routenfehler ohne Abschlusshandlung', async () => {
  const m = hausRueckwegprobe(.55);
  const antritte = [];
  const b = await fahreSpielweg(m.steuerung, hausAusgang, {
    ...hausGrenzen,
    beiWegpunkt: p => { antritte.push(p); },
  });
  equal(b.fertig, false);
  equal(b.fehler.art, 'abweichung');
  deepStrictEqual(antritte, []);
  equal(b.wegpunkte.length, 0);
  equal(m.weg.w, false);
});

test('Ein nach bestätigt ruhendem Abschlusspunkt ausgelöster Ortswechsel bleibt ein Fehler', async () => {
  const m = laufmodell();
  const ziel = { ...gerade, halte: { 1: { id: 'Fund', radius: .3 } } };
  const b = await fahreSpielweg(m.steuerung, ziel, {
    beiWegpunkt: () => { m.weg.x -= .8; },
  });
  equal(b.fertig, false);
  equal(b.fehler.art, 'wegpunkt');
  equal(b.wegpunkte.length, 1);
  equal(m.weg.w, false);
});

test('Lange Œntaler Modellstrecke bestätigt alle Routenhalte in Reihenfolge', async () => {
  const weg = antritt;
  const [x, z] = weg.punkte[0];
  const m = laufmodell({ x, z, blick: weg.blick, speed: 4.2 });
  const aktionen = [];
  const b = await fahreSpielweg(m.steuerung, weg, {
    abweichungM: .95,
    fortschrittM: .14,
    beiWegpunkt: async ({ nr, x, z, halt }) => {
      equal(m.weg.w, false);
      ok(Math.hypot(x - halt.anker[0], z - halt.anker[1]) <= halt.aktionsradius);
      aktionen.push(nr);
      await m.steuerung.warten(2000);
      deepStrictEqual([m.weg.x, m.weg.z], [x, z]);
    },
  });
  deepStrictEqual(b.fehler, null);
  equal(b.fertig, true);
  equal(b.wegpunkte.length, weg.punkte.length - 1);
  deepStrictEqual(aktionen, Object.keys(weg.halte).map(Number));
  ok(b.gegangenM > 1000 && b.abweichungMaxM <= .95);
});

test('Die Türachse bleibt bei 60 Hz und einem Ziel zwischen zwei 45-ms-Proben erreichbar', async () => {
  // Am Haus 1889 blieben vor dem Lesekreis 11,1 cm Restweg bei 8,5 cm Halteradius.
  const start = [247.87957207341506, -241.00188480785852];
  const ziel = [247.88405, -240.89115];
  const blick = Math.atan2(start[0] - ziel[0], start[1] - ziel[1]);
  const m = laufmodell({ x: start[0], z: start[1], blick, speed: 4.2 });
  const warten = m.steuerung.warten;
  m.steuerung.warten = ms => warten(Math.ceil(ms * .06) * 1000 / 60);
  const b = await fahreSpielweg(m.steuerung, {
    punkte: [start, ziel], blick, halte: { 1: { id: 'Vor dem Lesekreis', radius: .085 } },
  }, { ...hausGrenzen, zeitlimitMs: 2000 });
  equal(b.fehler, null);
  equal(b.fertig, true);
  equal(m.zuege.length, 0);
  equal(m.weg.w, false);
  ok(Math.hypot(m.weg.x - ziel[0], m.weg.z - ziel[1]) <= .085);
});
