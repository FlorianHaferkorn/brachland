/**
 * BRACHLAND — Überschwemmung am Wehr: Pegel und Treibholz im Bild (D1367, `?flut=1`)
 *
 * `Flutgang` lässt das Wasser nach dem Sieg fallen. `Flutholz` zeichnet die Stämme aus `world/treibholz.ts` mit den Totholz-Scans des Waldes:
 * je Art ein `InstancedMesh`. Was treibt, bewegt sich; der Verhau wird nur neu gelegt, solange der Pegel sinkt.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { useSpielbild } from './spielbild.js';
import { KAMPFPROBE } from '../spiel/region.js';
import { anfangsstand, FELDOFFEN, FLUTPEGEL, zieheFlutpegel } from '../world/flutpegel.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { meldeSpiegelflaeche, type Spiegelflaeche } from '../world/spiegelbild.js';
import { abtrieb, STURZ } from '../world/wehrsturz.js';
import { pendel, endhoehe, HOLZMASS, type Holzart, type Treibstamm } from '../world/treibholz.js';

/** `?flutstand=0…1` hält den Auslauf für Bilder an. */
const FEST = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('flutstand');

/** Spiegelbild der Flut in halber Kantenlänge; `?flutspiegel=1` rechnet es voll, `0` lässt es weg (zum Messen). */
const SPIEGELTEILER = typeof location === 'undefined' ? 2 : Number(new URLSearchParams(location.search).get('flutspiegel') ?? 2);

/** D1811: So viele Bilder lang entsteht ein Spiegelbild der Flut; `?flutscheiben=1` rechnet es wie zuvor in jedem Bild ganz. */
const SPIEGELSCHEIBEN = typeof location === 'undefined' ? 3 : Number(new URLSearchParams(location.search).get('flutscheiben') ?? 3) || 1;

export function Flutgang({ feld, offen }: { feld: HoehenFeld; offen: boolean }) {
  const plan = feld.staubecken!.plan, S = feld.staubecken!.spiegel, stand = useRef(anfangsstand(KAMPFPROBE && offen));
  const spiegel = useMemo<Spiegelflaeche>(() => { const xs = plan.umriss.map(p => p[0]), zs = plan.umriss.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); return { teiler: SPIEGELTEILER || 1, scheiben: SPIEGELSCHEIBEN, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hoehe: S, radius: Math.hypot(x1 - x0, z1 - z0) / 2 }; }, [plan, S]);
  useEffect(() => { FLUTPEGEL[0] = S; const ab = SPIEGELTEILER ? meldeSpiegelflaeche(spiegel) : () => {}; return () => { ab(); FLUTPEGEL.fill(0); FELDOFFEN.fill(0); }; }, [S, spiegel]);
  useSpielbild((_, dt) => {
    const st = stand.current; st.seit += dt;
    // Steht der Sieg schon im Spielstand, ist das Wasser längst weg; sonst sieht man es fallen.
    if (!KAMPFPROBE && offen && st.seit < 3 && FEST === null) st.fertig = true;
    if (FEST === null) zieheFlutpegel(st, Math.min(dt, .1), offen, plan.auslauf!, plan.wehr?.weite); else { FLUTPEGEL[1] = plan.auslauf!.tiefe * Number(FEST); FELDOFFEN.fill(Number(FEST) > 0 ? 1 : 0); }
    spiegel.hoehe = S - FLUTPEGEL[1]; spiegel.gesunken = FLUTPEGEL[1] > 0;
  }, .2);
  return null;
}

export interface Holzform { geometrie: THREE.BufferGeometry; material: THREE.Material }
const ACHSE: Record<Holzart, THREE.Vector3> = { bruch: new THREE.Vector3(1, 0, 0), moder: new THREE.Vector3(1, 0, 0), ast: new THREE.Vector3(0, 0, 1), wurzel: new THREE.Vector3(0, 1, 0), stab: new THREE.Vector3(0, 1, 0) };
const MITTE: Record<Holzart, number> = { bruch: .2, moder: .15, ast: .15, wurzel: .45, stab: 0 };
/** Auftauchen, Liegen vor dem Verhau, Untergehen, in Sekunden. */
const TAKT = { auf: 6, liegt: 80, ab: 9 };
/** D1813: Der See fällt über Minuten; das Holz folgt ihm in Schritten von so vielen Metern, nicht in jedem Bild. */
const HOLZSCHRITT = .003;

export function Flutholz({ feld, holz, formen }: { feld: HoehenFeld; holz: readonly Treibstamm[]; formen: Record<Holzart, Holzform> }) {
  const satz = useMemo(() => {
    const gruppe = new THREE.Group(), geos: THREE.BufferGeometry[] = []; gruppe.name = 'Flutholz';
    const netze = (Object.keys(ACHSE) as Holzart[]).map(art => {
      const teile = holz.filter(h => h.art === art), geo = formen[art].geometrie.clone().translate(0, -MITTE[art], 0), netz = new THREE.InstancedMesh(geo, formen[art].material, Math.max(1, teile.length));
      netz.count = teile.length; netz.castShadow = art === 'bruch' || art === 'moder' || art === 'wurzel'; netz.receiveShadow = true; netz.frustumCulled = false; netz.name = `Flutholz ${art}`;
      // Kein Baum gleicht dem anderen: Entrindetes ist grau, frisch Gerissenes warm.
      const ton = new THREE.Color(); teile.forEach((h, i) => { const k = (h.rolle * 7.3) % 1, nass = h.bricht ? .58 : 1; /* D1788: In den Feldern läuft Wasser über das Holz. */ netz.setColorAt(i, ton.setRGB(.82 + .3 * k, .80 + .25 * k, (h.bricht ? .86 : .78) + .2 * k).multiplyScalar(nass * (h.ton ?? 1))); });
      geos.push(geo); gruppe.add(netz); return { art, teile, netz, fall: null as null | { grund: [number, number]; senkbar: [number, number] }[] };
    });
    return { gruppe, netze, geos };
  }, [holz, formen]);
  useEffect(() => () => { satz.geos.forEach(g => g.dispose()); satz.netze.forEach(n => n.netz.dispose()); }, [satz]);
  /** D1788: Sekunden seit dem Bruch je Feld; −1: hält noch, Infinity: längst fort (geladener Sieg). */
  const bruch = useRef([-1, -1, -1]), bricht = useMemo(() => holz.some(h => h.bricht), [holz]);
  const lage = useRef({ uhr: 0, gelegt: -1, erstes: true });
  useEffect(() => { lage.current.erstes = true; }, [satz]);
  const hilf = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), d: new THREE.Quaternion(), m: new THREE.Matrix4(), s: new THREE.Vector3() }), []);
  useSpielbild(({ camera }, dt) => {
    const l = lage.current, tiefer = FLUTPEGEL[1], mitte = feld.staubecken!.plan.damm.linie[0];
    satz.gruppe.visible = Math.hypot(camera.position.x - mitte[0], camera.position.z - 860) < 190;
    if (!PHYSIK_AKTIV && tiefer === 0 && satz.gruppe.visible) l.uhr += Math.min(dt, .1);
    if (!satz.gruppe.visible) return;
    let reisst = false;
    if (bricht) for (let i = 0; i < 3; i++) { const vor = bruch.current[i]!, offen = FELDOFFEN[i]!, nun = offen <= 0 ? -1 : vor < 0 ? (offen >= 1 ? Infinity : 0) : vor + Math.min(dt, .1); bruch.current[i] = nun > STURZ.fort ? Infinity : nun; reisst ||= bruch.current[i] !== vor; }
    const alles = l.erstes || (tiefer === 0) !== (l.gelegt === 0) || Math.abs(tiefer - l.gelegt) > HOLZSCHRITT; if (!alles && !reisst && tiefer > 0) return;
    for (const n of satz.netze) {
      let neu = false;
      n.teile.forEach((h, i) => {
        const seit = h.bricht ? bruch.current[h.bricht.feld]! : -1; if (!alles && !h.schwimmt && !(reisst && seit >= 0)) return;
        neu = true; const { a, b } = hilf; a.set(...h.a); b.set(...h.b);
        if (h.weg?.fahrt) {
          // Dieselbe Lage wie beim Schwimmkontakt, unabhängig vom Laden der Scans.
          const { ux, uz, rest } = h.weg.fahrt;
          a.x -= ux * rest; b.x -= ux * rest;
          a.z -= uz * rest; b.z -= uz * rest;
        } else if (h.weg) {
          const { von, nach, dauer, versatz } = h.weg, runde = TAKT.auf + dauer + TAKT.liegt + TAKT.ab, t = ((l.uhr / runde + versatz) % 1) * runde, s = Math.max(0, Math.min(1, (t - TAKT.auf) / dauer)), rest = (1 - s) ** 1.25;
          const w = pendel(versatz, s, rest), c = Math.cos(w), sn = Math.sin(w), hub = -1.6 * (1 - Math.min(1, t / TAKT.auf)) ** 2 - 1.6 * Math.max(0, (t - runde + TAKT.ab) / TAKT.ab) ** 2;
          for (const p of [a, b]) { const x = p.x - nach[0], z = p.z - nach[1]; p.set(nach[0] + x * c - z * sn + (von[0] - nach[0]) * rest, p.y + hub, nach[1] + x * sn + z * c + (von[1] - nach[1]) * rest); }
        }
        if (!PHYSIK_AKTIV && h.schwimmt) { const f = h.rolle * 3; a.y += .022 * Math.sin(l.uhr * 1.1 + f); b.y += .03 * Math.sin(l.uhr * .9 + f + 1.7); }
        if (tiefer > 0) {
          n.fall ??= []; const f = n.fall[i] ??= { grund: [hoeheAufFlaeche(feld, a.x, a.z), hoeheAufFlaeche(feld, b.x, b.z)], senkbar: [feld.staubecken!.senkbar(a.x, a.z), feld.staubecken!.senkbar(b.x, b.z)] };
          a.y = endhoehe(a.y, Math.min(tiefer, f.senkbar[0]), f.grund[0], h.ruht[0]); b.y = endhoehe(b.y, Math.min(tiefer, f.senkbar[1]), f.grund[1], h.ruht[1]);
        } else n.fall = null;
        if (seit >= 0) {
          // Der ganze Stamm samt Zweigen dreht sich um seine Mitte und treibt talab.
          const f = abtrieb(STURZ, seit, h.bricht!, feld.staubecken!.spiegel), c = Math.cos(f.dreh), sn = Math.sin(f.dreh), M = h.bricht!.mitte;
          if (!f.da) { n.netz.setMatrixAt(i, hilf.m.makeScale(0, 0, 0)); return; }
          a.set(...h.a); b.set(...h.b); for (const p of [a, b]) { const x = p.x - M[0], z = p.z - M[2]; p.set(M[0] + f.weg + x * c - z * sn, M[1] + (p.y - M[1]) * f.steil + f.sinkt, M[2] + f.quer + x * sn + z * c); }
        }
        const { v, q, d, m, s } = hilf, mass = h.art === 'stab' ? { lang: 1, r: 1 } : HOLZMASS[h.art];
        v.copy(b).sub(a);
        // Beim Aufsetzen dreht sich der Stamm, behält aber seine Länge.
        const lang = PHYSIK_AKTIV ? Math.hypot(h.b[0]-h.a[0], h.b[1]-h.a[1], h.b[2]-h.a[2]) : seit >= 0 ? Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1], h.b[2] - h.a[2]) : v.length();
        const laengs = h.art === 'wurzel' ? h.r / mass.r : lang / mass.lang, quer = h.r / mass.r, achse = ACHSE[h.art];
        q.setFromUnitVectors(achse, v.normalize()).multiply(d.setFromAxisAngle(achse, h.rolle)); s.set(achse.x ? laengs : quer, achse.y ? laengs : quer, achse.z ? laengs : quer);
        n.netz.setMatrixAt(i, m.compose(a.add(b).multiplyScalar(.5), q, s));
      });
      if (neu) n.netz.instanceMatrix.needsUpdate = true;
    }
    if (alles) l.gelegt = tiefer; l.erstes = false;
  }, .3);
  return <primitive object={satz.gruppe} />;
}
