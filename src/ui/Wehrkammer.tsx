/**
 * BRACHLAND: Hinter der Hüttentür am Wehr (D1786, D1808)
 *
 * Drei feste Raumbilder aus `world/wehrkammer.ts`: Hütte, Vorraum mit Stahltür, Kammer mit der Glastafel. Die Knöpfe stehen unten rechts
 * in einer Zeile, damit die leuchtenden Punkte frei bleiben. Fokus, Esc und Pad laufen wie beim Ortsfenster über `ortsEingabe.ts`; Esc und B gehen
 * einen Raum zurück, aus der Hütte hinaus. Jeder Übergang fährt rund eine Sekunde in Gehrichtung, jede Taste überspringt ihn. Der nächste Raum
 * wird im vorigen gebaut und übersetzt, damit kein Ladebild dazwischenkommt.
 * Vor dem Sieg gibt es nur den Hinweis an der Tür. Wer hinein darf, entscheidet `spiel/schieberhaus.ts`.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react';
import * as THREE from 'three';
import STAUBECKEN from '../../content/staubecken.json';
import { SCHIEBERHAUS } from '../spiel/schieberhaus.js';
import { Raumton, uebergangston } from '../ton/kammerton.js';
import { bautNebenher, inHaeppchen } from '../world/stubenbau.js';
import { stubenlicht } from '../world/stubental.js';
import { firmenwelle } from '../world/wehrschilder.js';
import { BLICKE, FAHRT, huettenschritte, KAMMER, kammerschritte, SCHWELLEN, STANDORTE, TAFEL, type Raumname, type Raumstoff, type Raumteil, vorraumschritte } from '../world/wehrkammer.js';
import { mulberry } from '../world/wandschaden.js';
import { OBERFLAECHE } from './oberflaeche.js';
import { glPruefung } from '../world/shaderpruefung.js';

const W = STAUBECKEN.flut.wehr, H = W.ziel.huette;
const GRUNDRISS = { ...H, sued: Math.min(...W.felder) - W.weite / 2 - W.pfeiler - H.wand };

type Stift = CanvasRenderingContext2D;
function leinwand(b: number, h: number, male: (c: Stift, b: number, h: number) => void, farbe = true) {
  const l = document.createElement('canvas'); l.width = b; l.height = h; male(l.getContext('2d')!, b, h);
  const t = new THREE.CanvasTexture(l); if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Digitale Geländekarte: Höhenlinien, Fluss links, Gebirge rechts oben, Moor unten. Ohne Schrift. Ein Streifen ist tot, die Ecke rechts oben gesprungen. */
function maleTafel(c: Stift, b: number, h: number) {
  const z = mulberry(1808), g = c.createLinearGradient(0, 0, b, h); g.addColorStop(0, '#0b2230'); g.addColorStop(.6, '#0d2836'); g.addColorStop(1, '#0a1c28'); c.fillStyle = g; c.fillRect(0, 0, b, h);
  // Höhenfeld aus Rücken und Rauschen; daraus Linien je Höhenstufe (Marching Squares) und die Schummerung.
  const nx = 340, ny = Math.round(nx * h / b), r = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, n = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, u = f * f * (3 - 2 * f), v = e * e * (3 - 2 * e); return (r(i, j) * (1 - u) + r(i + 1, j) * u) * (1 - v) + (r(i, j + 1) * (1 - u) + r(i + 1, j + 1) * u) * v; };
  const flussX = (v: number) => .17 + .035 * Math.sin(v * 7.5 + .6) - .02 * Math.sin(v * 17);
  const hoehe = (u: number, v: number) => { const x = u * b / h; let q = 0, a = .5, f = 2.2; for (let k = 0; k < 5; k++) { q += a * (1 - Math.abs(2 * n(x * f + 7 * k, v * f + 3 * k) - 1)); a *= .5; f *= 2.07; } const berg = Math.exp(-(((u - .74) / .13) ** 2) - ((v - .24) / .24) ** 2), tal = 1 - Math.exp(-(((u - flussX(v)) / .06) ** 2)), moor = Math.exp(-(((u - .52) / .2) ** 2) - ((v - .74) / .14) ** 2); return (q * .55 + berg * 1.25 * (.55 + .6 * q)) * (.3 + .7 * tal) * (1 - .75 * moor); };
  const F = new Float32Array((nx + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F[j * (nx + 1) + i] = hoehe(i / nx, j / ny); const at = (i: number, j: number) => F[j * (nx + 1) + i]!;
  const sx = b / nx, sy = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const d = at(i, j) - at(i + 1, j + 1), q = at(i, j), hell = Math.max(0, Math.min(1, .5 + d * 9)); if (q > .55) { c.fillStyle = `rgba(128,176,204,${(Math.min(1, (q - .55) * 1.5) * hell * .75).toFixed(3)})`; c.fillRect(i * sx, j * sy, sx + .6, sy + .6); } }
  for (let s = 0; s < 26; s++) { const e = .06 + s * .052; c.strokeStyle = `rgba(${74 + s * 3},${132 + s * 3},${162 + s * 2},${s % 5 ? .34 : .62})`; c.lineWidth = s % 5 ? 1.1 : 1.8; c.beginPath(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1), p: number[] = []; if ((A < e) !== (B < e)) p.push(i + (e - A) / (B - A), j); if ((B < e) !== (C < e)) p.push(i + 1, j + (e - B) / (C - B)); if ((D < e) !== (C < e)) p.push(i + (e - D) / (C - D), j + 1); if ((A < e) !== (D < e)) p.push(i, j + (e - A) / (D - A)); for (let k = 0; k + 3 < p.length; k += 4) { c.moveTo(p[k]! * sx, p[k + 1]! * sy); c.lineTo(p[k + 2]! * sx, p[k + 3]! * sy); } } c.stroke(); }
  // Fluss mit zwei Zuläufen, das Moor als Flecken stehenden Wassers.
  c.lineCap = 'round'; c.strokeStyle = '#3f93c4'; for (const [w, al] of [[17, .3], [9, .95]] as const) { c.lineWidth = w; c.globalAlpha = al; c.beginPath(); for (let k = 0; k <= 60; k++) c.lineTo(flussX(k / 60) * b, k / 60 * h); c.stroke(); } c.globalAlpha = .8; c.lineWidth = 3.5; for (const p of [[[.02, .33], [.07, .37], [.11, .42], [.165, .44]], [[.36, .3], [.3, .4], [.24, .5], [.18, .56]]]) { c.beginPath(); for (const [x, y] of p) c.lineTo(x! * b, y! * h); c.stroke(); } c.globalAlpha = 1;
  for (let i = 0; i < 230; i++) { const w = 2 * Math.PI * z(), q = Math.sqrt(z()), x = (.52 + .19 * q * Math.cos(w)) * b, y = (.77 + .12 * q * Math.sin(w)) * h; c.fillStyle = `rgba(66,142,184,${(.25 + .45 * z()).toFixed(2)})`; c.beginPath(); c.ellipse(x, y, 5 + 22 * z() * (1.1 - q), 2 + 5 * z(), .2 * (z() - .5), 0, 7); c.fill(); }
  // Drei Anlagen: das Wehr erloschen, Moor und Hauptwerk leuchten.
  const o = (s: readonly [number, number]) => [s[0] * b, s[1] * h] as const, [wx, wy] = o(STANDORTE.wehr), [mx, my] = o(STANDORTE.moor), [px, py] = o(STANDORTE.hauptwerk);
  c.lineWidth = 3; c.strokeStyle = '#c98a3a'; c.beginPath(); c.moveTo(mx, my); c.lineTo(px, py); c.stroke(); c.strokeStyle = 'rgba(176,138,92,.7)'; c.beginPath(); c.moveTo(wx, wy); c.lineTo(mx, my); c.stroke();
  for (const [x, y] of [[mx, my], [px, py]] as const) { const s = c.createRadialGradient(x, y, 4, x, y, 74); s.addColorStop(0, 'rgba(255,168,46,.75)'); s.addColorStop(.35, 'rgba(255,140,24,.26)'); s.addColorStop(1, 'rgba(255,130,20,0)'); c.fillStyle = s; c.fillRect(x - 80, y - 80, 160, 160); c.strokeStyle = '#ffb347'; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 30, 0, 7); c.stroke(); c.fillStyle = '#ffc04d'; c.beginPath(); c.arc(x, y, 17, 0, 7); c.fill(); }
  c.fillStyle = '#0b1a22'; c.beginPath(); c.arc(wx, wy, 34, 0, 7); c.fill(); c.strokeStyle = '#8f989b'; c.lineWidth = 9; c.beginPath(); c.arc(wx, wy, 29, 0, 7); c.stroke();
  // Toter Streifen, Sprung in der Ecke, Staub und Schlieren.
  c.fillStyle = '#040506'; c.fillRect(b * .875, 0, b * .075, h); c.fillStyle = 'rgba(8,16,22,.55)'; c.fillRect(b * .95, 0, b * .05, h); sprung(c, b * .955, h * .1, h * .3, 16, z);
  for (let i = 0; i < 46; i++) { const x = z() * b, l = h * (.1 + .5 * z()), y = z() * h * .6; const s = c.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, 'rgba(6,10,12,0)'); s.addColorStop(.3, `rgba(6,10,12,${(.12 + .2 * z()).toFixed(2)})`); s.addColorStop(1, 'rgba(6,10,12,0)'); c.fillStyle = s; c.fillRect(x, y, 4 + 26 * z(), l); }
}

/** Sprungbild im Glas: Strahlen vom Einschlag, dazwischen Ringe. */
function sprung(c: Stift, x: number, y: number, r: number, n: number, z: () => number) {
  const w = Array.from({ length: n }, (_, i) => (i + .7 * z()) / n * 2 * Math.PI), l = w.map(() => r * (.5 + .7 * z())); c.lineWidth = 1.6; c.strokeStyle = 'rgba(176,196,206,.62)';
  w.forEach((a, i) => { c.beginPath(); c.moveTo(x, y); for (let k = 1; k <= 5; k++) { const t = k / 5 * l[i]!, q = a + .09 * (z() - .5); c.lineTo(x + Math.cos(q) * t, y + Math.sin(q) * t); } c.stroke(); });
  c.lineWidth = 1; for (const s of [.12, .24, .4]) for (let i = 0; i < n; i++) if (z() < .75) { const a = w[i]!, e = w[(i + 1) % n]!; c.beginPath(); c.moveTo(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s); c.lineTo(x + Math.cos(e) * r * s * 1.05, y + Math.sin(e) * r * s * 1.05); c.stroke(); }
}

const maleSchirm = (c: Stift, b: number, h: number) => { const z = mulberry(7), g = c.createRadialGradient(b * .62, h * .5, 10, b * .55, h * .5, b * .62); g.addColorStop(0, '#6d9cc4'); g.addColorStop(.5, '#3d6a93'); g.addColorStop(1, '#1b3550'); c.fillStyle = g; c.fillRect(0, 0, b, h); for (let i = 0; i < 1500; i++) { c.fillStyle = z() > .5 ? 'rgba(190,214,232,.07)' : 'rgba(8,18,30,.12)'; const s = 2 + 15 * z() * z(), y = h * (1 - z() * z()); c.fillRect(z() * b, y, s, s * .8); } };
const maleRiss = (c: Stift, b: number, h: number) => { c.fillStyle = '#090b0d'; c.fillRect(0, 0, b, h); const g = c.createLinearGradient(0, 0, b, h); g.addColorStop(0, 'rgba(60,76,88,.4)'); g.addColorStop(.5, 'rgba(20,26,31,.1)'); c.fillStyle = g; c.fillRect(0, 0, b, h); sprung(c, b * .7, h * .52, h * .55, 19, mulberry(12)); };
const maleRing = (c: Stift, b: number, h: number) => { c.fillStyle = '#17191b'; c.fillRect(0, 0, b, h); for (const [w, f] of [[.16, 'rgba(60,140,220,.35)'], [.075, '#63b6ff']] as const) { c.strokeStyle = f; c.lineWidth = b * w; c.beginPath(); c.arc(b / 2, h / 2, b * .3, 0, 7); c.stroke(); } };

/** Nässe: dunkle Bahnen von oben, Kalkfahnen, Rostläufer. Durchsichtiger Grund. */
function maleNaesse(c: Stift, b: number, h: number) {
  const z = mulberry(44); c.clearRect(0, 0, b, h);
  const bahn = (x: number, y: number, w: number, l: number, f: string, a: number) => { const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(${f},0)`); g.addColorStop(.12, `rgba(${f},${a})`); g.addColorStop(.6, `rgba(${f},${a * .7})`); g.addColorStop(1, `rgba(${f},0)`); c.fillStyle = g; c.beginPath(); for (let k = 0; k <= 12; k++) c.lineTo(x - w * (.5 + .22 * Math.sin(k * 1.7 + x)), y + l * k / 12); for (let k = 12; k >= 0; k--) c.lineTo(x + w * (.5 + .22 * Math.sin(k * 2.1 + x * 2)), y + l * k / 12); c.fill(); };
  c.filter = 'blur(3px)'; for (let i = 0; i < 60; i++) bahn(z() * b, -h * .1 * z(), b * (.015 + .06 * z()), h * (.4 + .7 * z()), '14,14,12', .16 + .3 * z());
  c.filter = 'blur(1.5px)'; for (let i = 0; i < 15; i++) bahn(z() * b, h * .25 * z(), b * (.004 + .012 * z()), h * (.3 + .5 * z()), '96,56,26', .3 + .3 * z());
  c.filter = 'none'; for (let i = 0; i < 9; i++) { const x = b * (.1 + .85 * z()), y = h * (.05 + .45 * z()), n = 34; for (let k = 0; k < n; k++) bahn(x + b * .05 * (z() - .5), y + h * .28 * z(), 1 + 5 * z(), h * (.05 + .26 * z()), '176,174,166', .1 + .34 * z()); }
}

/** Verrottetes Gewebe: Fäden, die unten ausfransen und tropfen. */
function maleSchleier(c: Stift, b: number, h: number) {
  const z = mulberry(91), saum = (x: number) => { const t = x / b; return h * (.03 + .20 * Math.sin(t * 9.4) ** 2 * (.4 + .6 * t) + .05 * Math.sin(t * 31)); }; c.clearRect(0, 0, b, h); c.lineCap = 'round';
  for (let i = 0; i < 420; i++) { const x = b * (.04 + .92 * z()), tiefe = h * (.12 + .5 * z() * (.5 + .5 * Math.sin(x / b * 9) ** 2)), t = 110 + 60 * z(); c.strokeStyle = `rgba(${t},${t - 6},${t - 20},${(.18 + .4 * z()).toFixed(2)})`; c.lineWidth = .8 + 2.6 * z() * z(); c.beginPath(); let q = x, y = saum(x) + h * .05 * z(); c.moveTo(q, y); while (y < tiefe) { q += 9 * (z() - .5); y += 9; c.lineTo(q, y); } c.stroke(); }
  for (let i = 0; i < 150; i++) { const x = b * z(), y = saum(x) + h * .26 * z(), l = b * (.05 + .16 * z()); c.strokeStyle = `rgba(128,122,106,${(.2 + .3 * z()).toFixed(2)})`; c.lineWidth = .8 + 1.4 * z(); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + h * .12 * z(), x + l, y + h * .04 * (z() - .5)); c.stroke(); }
  for (let i = 0; i < 9; i++) { const x = b * (.08 + .84 * z()), l = h * (.55 + .42 * z()); c.strokeStyle = 'rgba(150,144,128,.75)'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(x, saum(x) + h * .02); c.lineTo(x + 5 * (z() - .5), l * .75); c.stroke(); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, l * .7); c.lineTo(x, l); c.stroke(); }
}

/** Netzbespannung der Lehne mit zwei Rissen. */
function maleGewebe(c: Stift, b: number, h: number) {
  c.clearRect(0, 0, b, h); c.strokeStyle = 'rgba(58,60,61,.95)'; c.lineWidth = 2.2; for (let i = 0; i <= b; i += 6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); } for (let i = 0; i <= h; i += 6) { c.beginPath(); c.moveTo(0, i); c.lineTo(b, i); c.stroke(); }
  const z = mulberry(5); c.globalCompositeOperation = 'destination-out'; for (const [x, y, l, w] of [[.3, .35, .42, .5], [.62, .7, .3, -.3], [.55, .2, .18, .9]] as const) { c.beginPath(); for (let k = 0; k <= 16; k++) { const a = k / 16 * 2 * Math.PI, r = b * l * .5 * (.75 + .5 * z()); c.lineTo(b * x + Math.cos(a) * r * Math.cos(w) - Math.sin(a) * r * .3 * Math.sin(w), h * y + Math.cos(a) * r * Math.sin(w) + Math.sin(a) * r * .3 * Math.cos(w)); } c.fill(); }
}

/** Boden: Deckung je Punkt. 1 trockene Beschichtung, darunter scheint das Spiegelbild durch die Pfütze. */
function malePfuetze(c: Stift, b: number, h: number) {
  const z = mulberry(63); c.fillStyle = '#fff'; c.fillRect(0, 0, b, h); c.filter = 'blur(2px)';
  const lache = (x: number, y: number, rx: number, ry: number, g: number) => { c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); const p1 = 6 * z(), p2 = 6 * z(); for (let k = 0; k <= 90; k++) { const a = k / 90 * 2 * Math.PI, r = 1 + .14 * Math.sin(3 * a + p1) + .1 * Math.sin(7 * a + p2) + .05 * Math.sin(17 * a + p1) + .03 * Math.sin(31 * a); c.lineTo((x + rx * r * Math.cos(a)) * b, (y + ry * r * Math.sin(a)) * h); } c.fill(); };
  lache(.56, .56, .27, .235, 120); lache(.56, .56, .255, .22, 72); lache(.36, .74, .11, .05, 105); lache(.9, .42, .07, .2, 92); lache(.6, .26, .16, .028, 110); lache(.2, .55, .05, .03, 130);
}

const lade = (pfad: string, je: number, fertig: Promise<unknown>[], farbe = false) => { let ok!: () => void; fertig.push(new Promise<void>(r => { ok = r; })); const t = new THREE.TextureLoader().load(`/material/dorf-1684-${pfad}.webp`, () => ok(), undefined, () => ok()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / je); t.anisotropy = 8; if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t; };

/** Ausblick aufs Becken nach dem Ablaufen: 14 × 7 m, Horizont in der Mitte, vier Meter hinter der Scheibe. Das Auge steht 4,7 m über dem Rest des Wassers. */
function maleSee(c: Stift, b: number, h: number) {
  const z = mulberry(1786), H = h / 2, je = b / 14, tiefe = (d: number) => H + 4.7 * 4.2 / d * je; const luft = c.createLinearGradient(0, 0, 0, H); luft.addColorStop(0, '#b4bcc0'); luft.addColorStop(1, '#dcd8cc'); c.fillStyle = luft; c.fillRect(0, 0, b, H + 4);
  wald(c, b, H, z, [['#9ba6a6', 62, 26], ['#6f7d77', 44, 30], ['#46554a', 30, 44]]);
  // Hang, alter Wasserrand, darunter der freigelegte Schlamm bis zum Rinnsal.
  c.fillStyle = '#5c6446'; c.fillRect(0, H - 8, b, tiefe(70) - H + 10); const schlamm = c.createLinearGradient(0, tiefe(78), 0, h); schlamm.addColorStop(0, '#8b8068'); schlamm.addColorStop(.12, '#6f624c'); schlamm.addColorStop(1, '#4a3f31'); c.fillStyle = schlamm; c.beginPath(); c.moveTo(0, tiefe(80)); for (let x = 0; x <= b; x += 24) c.lineTo(x, tiefe(80) + 3 * Math.sin(x * .013) + 2 * z()); c.lineTo(b, h); c.lineTo(0, h); c.fill();
  for (let i = 0; i < 900; i++) { const d = 5 + 70 * z() ** 1.6, y = tiefe(d), l = 260 / d; c.fillStyle = z() < .5 ? 'rgba(48,40,30,.35)' : 'rgba(150,138,112,.22)'; c.beginPath(); c.ellipse(b * z(), y, l * (1 + 2 * z()), Math.max(.6, l * .12), 0, 0, 7); c.fill(); }
  // Rest des Bachs mit Himmel darin, dazu Lachen und liegengebliebene Stämme.
  c.fillStyle = '#a9aeaa'; c.beginPath(); c.moveTo(-10, tiefe(42)); c.bezierCurveTo(b * .3, tiefe(52), b * .42, tiefe(30), b * .7, tiefe(34)); c.bezierCurveTo(b * .85, tiefe(37), b * .95, tiefe(24), b + 10, tiefe(22)); c.lineTo(b + 10, tiefe(17)); c.bezierCurveTo(b * .9, tiefe(21), b * .8, tiefe(29), b * .68, tiefe(28)); c.bezierCurveTo(b * .42, tiefe(24), b * .3, tiefe(40), -10, tiefe(35)); c.fill();
  for (let i = 0; i < 26; i++) { const d = 8 + 40 * z(), l = 420 / d * (.4 + z()); c.fillStyle = 'rgba(158,164,160,.75)'; c.beginPath(); c.ellipse(b * z(), tiefe(d), l, l * .13, 0, 0, 7); c.fill(); }
  for (let i = 0; i < 16; i++) { const d = 9 + 40 * z(), x = b * z(), y = tiefe(d), l = 700 / d * (.5 + z()); c.strokeStyle = '#3a3026'; c.lineWidth = Math.max(1.2, 46 / d); c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - l * .16 * (z() - .3)); c.stroke(); }
  c.fillStyle = 'rgba(214,214,204,.16)'; c.fillRect(0, H - 80, b, 110); scheibe(c, b, h, z);
}
/** Alles hinter dem Fenster liegt ausserhalb der Schärfe und hinter fünfzig Jahren Schmutz auf dem Glas. */
function scheibe(c: Stift, b: number, h: number, z: () => number, scharf = 260) {
  const l = document.createElement('canvas'); l.width = b; l.height = h; l.getContext('2d')!.drawImage(c.canvas, 0, 0); c.filter = `blur(${(b / scharf).toFixed(1)}px)`; c.drawImage(l, 0, 0); c.filter = 'none';
  c.filter = `blur(${(b / 90).toFixed(1)}px)`; for (let i = 0; i < 260; i++) { c.fillStyle = z() < .6 ? `rgba(58,54,44,${(.05 + .12 * z()).toFixed(2)})` : `rgba(196,192,178,${(.04 + .08 * z()).toFixed(2)})`; c.beginPath(); c.ellipse(b * z(), h * z(), b * (.004 + .03 * z() ** 2), h * (.01 + .09 * z() ** 2), 0, 0, 7); c.fill(); } c.filter = 'none';
}
/** Fichten und Laubholz als gestaffelte Säume, hinten blasser. */
function wald(c: Stift, b: number, H: number, z: () => number, saeume: readonly (readonly [string, number, number])[]) {
  for (const [ton, hoch, je] of saeume) { c.fillStyle = ton; for (let i = 0; i < b / je * 2.2; i++) { const x = b * z(), t = hoch * (.6 + .75 * z()), w = t * (.2 + .1 * z()); c.beginPath(); if (z() < .6) { c.moveTo(x, H - t); for (let k = 1; k <= 6; k++) { c.lineTo(x + w * k / 6, H - t + t * k / 6); c.lineTo(x + w * (k - .6) / 6, H - t + t * k / 6 + 1); } c.lineTo(x, H + 6); for (let k = 6; k >= 1; k--) { c.lineTo(x - w * (k - .6) / 6, H - t + t * k / 6 + 1); c.lineTo(x - w * k / 6, H - t + t * k / 6); } } else c.ellipse(x, H - t * .45, w * 1.5, t * .5, 0, 0, 7); c.fill(); } c.fillRect(0, H - hoch * .28, b, hoch * .28 + 8); }
}
/** Ausblick nach hinten: der Hang unter dem Damm, dicht bewachsen. */
function maleHang(c: Stift, b: number, h: number) {
  const z = mulberry(1787), H = h / 2, luft = c.createLinearGradient(0, 0, 0, H); luft.addColorStop(0, '#b4bcc0'); luft.addColorStop(1, '#d6d4c8'); c.fillStyle = luft; c.fillRect(0, 0, b, H + 4); wald(c, b, H, z, [['#8f9b98', 74, 22], ['#53624f', 92, 40], ['#36442f', 74, 60]]);
  c.fillStyle = '#4d5a37'; c.fillRect(0, H + 2, b, h); for (let i = 0; i < 1600; i++) { const y = H + (h - H) * z() ** 1.4, l = 3 + (y - H) * .11; c.strokeStyle = ['#3b472a', '#647044', '#77794f'][Math.floor(3 * z())]!; c.lineWidth = 1 + (y - H) * .008; const x = b * z(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * (z() - .5), y - l); c.stroke(); }
  scheibe(c, b, h, z, 700);
}

function baueStoffe(fertig: Promise<unknown>[]): Record<Raumstoff, () => THREE.Material> {
  const draussen = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), licht = (map: THREE.Texture, staerke = 1) => { const m = new THREE.MeshBasicMaterial({ map, toneMapped: false }); m.color.setScalar(staerke); return m; }, lasur = (map: THREE.Texture, rau = 1) => S({ map, transparent: true, depthWrite: false, roughness: rau, polygonOffset: true, polygonOffsetFactor: -1 });
  const naesse = () => lasur(leinwand(1024, 768, maleNaesse), .35), schleier = () => S({ map: leinwand(1024, 768, maleSchleier), alphaTest: .22, side: THREE.DoubleSide, roughness: 1, color: '#7d776a' }), welle = () => lasur(leinwand(512, 384, firmenwelle), .6);
  return {
    beton: () => S({ map: lade('concrete_wall_008-Diffuse', 2.1, fertig, true), normalMap: lade('concrete_wall_008-nor_gl', 2.1, fertig), roughness: .86, color: '#8e8d88' }), putz: () => S({ map: lade('grey_plaster_02-Diffuse', 1.8, fertig, true), normalMap: lade('grey_plaster_02-nor_gl', 1.8, fertig), roughness: .95, color: '#b5ad9c' }),
    platte: () => S({ map: lade('white_rough_plaster-Diffuse', 2.4, fertig, true), roughness: .62, color: '#a4a5a2' }), epoxid: () => S({ map: lade('concrete_wall_008-Diffuse', 1.7, fertig, true), roughness: .34, color: '#83837d' }), blech: () => S({ roughness: .5, metalness: .25, map: lade('white_rough_plaster-Diffuse', 1.3, fertig, true) }), stahl: () => S({ roughness: .55, metalness: .55 }), schwarz: () => S({ roughness: .45 }), kunst: () => S({ roughness: .5 }),
    holz: () => S({ roughness: .9 }), rost: () => S({ map: lade('rusty_metal_shutter-Diffuse', .5, fertig, true), roughness: .95 }), leitung: () => S({ roughness: .5 }), schutt: () => S({ roughness: 1, side: THREE.DoubleSide }), chrom: () => S({ roughness: .3, metalness: .75, color: '#c9cac8' }), aus: () => S({ roughness: .4, color: '#8d9294' }),
    tafel: () => licht(leinwand(2048, 836, maleTafel), 1.05), schirm: () => licht(leinwand(768, 434, maleSchirm), .82), riss: () => S({ map: leinwand(768, 434, maleRiss), roughness: .25 }), welle, ring: () => licht(leinwand(128, 128, maleRing)), diode: () => new THREE.MeshBasicMaterial({ color: '#b9d94a', toneMapped: false }), schleier, gewebe: () => S({ map: leinwand(512, 640, maleGewebe), alphaTest: .4, side: THREE.DoubleSide, roughness: .9 }), see: () => draussen(leinwand(1536, 768, maleSee)), hang: () => draussen(leinwand(1024, 512, maleHang)), naesse,
  };
}

/** Netze und Stoffe der Räume, noch ohne Grafikkarte. Entsteht in Häppchen, das erste Mal schon vor der Tür. */
class Vorrat {
  readonly warten: Promise<unknown>[] = [];
  readonly stoffe = new Map<Raumstoff, THREE.Material>();
  readonly teile = new Map<Raumname, Raumteil[]>();
  private readonly machen = baueStoffe(this.warten);
  *schritte(raum: Raumname): Generator<void, void> {
    if (!this.teile.has(raum)) this.teile.set(raum, yield* (raum === 'kammer' ? kammerschritte() : raum === 'vorraum' ? vorraumschritte() : huettenschritte(GRUNDRISS)));
    for (const { stoff } of [...this.teile.get(raum)!, ...(raum === 'kammer' ? [{ stoff: 'epoxid' as const }] : [])]) if (!this.stoffe.has(stoff)) { this.stoffe.set(stoff, this.machen[stoff]()); yield; }
  }
  bilder() { return [...this.stoffe.values()].flatMap(m => Object.values(m).filter((w): w is THREE.Texture => w instanceof THREE.Texture && !!w.image)); }
  fort() { for (const t of [...this.teile.values()].flat()) t.form.dispose(); for (const m of this.stoffe.values()) { for (const w of Object.values(m)) if (w instanceof THREE.Texture) w.dispose(); m.dispose(); } }
}
let vorrat: Vorrat | undefined;
async function nebenher<T>(s: Generator<unknown, T>, abbruch: AbortSignal) { const zurueck = bautNebenher(true); try { return await inHaeppchen(s, abbruch); } finally { zurueck(); } }
/** Vor der offenen Tür: die Hütte schon bauen, während das Spiel läuft. */
export function bereiteVor(abbruch: AbortSignal) { vorrat ??= new Vorrat(); void nebenher(vorrat.schritte('huette'), abbruch); }

interface Raumszene { scene: THREE.Scene; bereit: boolean; fort: () => void }
function baueSzene(raum: Raumname, teile: readonly Raumteil[], stoffe: ReadonlyMap<Raumstoff, THREE.Material>, l: ReturnType<typeof stubenlicht>): Raumszene {
  const scene = new THREE.Scene(), g = new THREE.Group(), tag = l.licht, stoff = (n: Raumstoff) => stoffe.get(n)!, eigen: { dispose(): void }[] = [];
  const ohneSchatten = new Set<Raumstoff>(['tafel', 'schirm', 'riss', 'welle', 'ring', 'diode', 'naesse', 'see', 'hang']);
  for (const t of teile) { const n = new THREE.Mesh(t.form, stoff(t.stoff)); n.castShadow = !ohneSchatten.has(t.stoff); n.receiveShadow = true; g.add(n); }
  if (raum === 'kammer') {
    // Die Pfütze: Unter dem Boden steht der Raum kopf, der Boden deckt ihn je nach Nässe zu. So liegt das Spiegelbild genau unter der Tafel.
    const spiegel = g.clone(); spiegel.scale.y = -1; spiegel.traverse(o => { o.castShadow = false; o.receiveShadow = false; }); g.add(spiegel);
    const boden = new THREE.PlaneGeometry(2 * KAMMER.halb, KAMMER.tief).rotateX(-Math.PI / 2).translate(0, 0, -KAMMER.tief / 2), uv = boden.attributes.uv!; boden.setAttribute('uv1', uv.clone()); for (let i = 0; i < uv.count; i++) uv.setXY(i, boden.attributes.position!.getX(i), boden.attributes.position!.getZ(i));
    const deckung = leinwand(1024, 910, malePfuetze, false); deckung.channel = 1; const m = (stoff('epoxid') as THREE.MeshStandardMaterial).clone(); m.vertexColors = false; m.alphaMap = deckung; m.transparent = true; const n = new THREE.Mesh(boden, m); n.receiveShadow = true; g.add(n); eigen.push(boden, m, deckung);
  }
  const L = (o: THREE.Light, ort: readonly [number, number, number], ziel?: readonly [number, number, number]) => { o.position.set(...ort); if (ziel && o instanceof THREE.SpotLight) { o.target.position.set(...ziel); g.add(o.target); } g.add(o); eigen.push(o); return o; };
  // Im Raum bewegt sich nichts: Jeder Schatten wird einmal gerechnet.
  const spot = (staerke: number, winkel: number, ort: readonly [number, number, number], ziel: readonly [number, number, number], farbe: THREE.ColorRepresentation = l.farbe) => { const o = new THREE.SpotLight(farbe, staerke, 12, winkel, .7, 1.6); o.castShadow = true; o.shadow.mapSize.set(1024, 1024); o.shadow.bias = -.0006; o.shadow.normalBias = .01; o.shadow.autoUpdate = false; o.shadow.needsUpdate = true; L(o, ort, ziel); };
  if (raum === 'kammer') {
    L(new THREE.HemisphereLight('#a9b4bd', '#8a857b', 4.2), [0, 1, 0]); spot(9 * (.25 + .75 * tag), .62, [-1.35, 1.9, 1.5], [-.7, .1, -1.7], l.farbe.clone().lerp(new THREE.Color('#c4d6e6'), .6));
    L(new THREE.PointLight('#5a9cc4', .55, 5, 1.7), [0, 1.35, TAFEL.z + .55]); L(new THREE.PointLight('#6f9fcb', .16, 2.2, 1.8), [.3, 1.0, -2.45]); L(new THREE.PointLight('#b8c2c8', 2.2, 6, 1.5), [.55, 1.75, -.5]);
  } else if (raum === 'vorraum') {
    L(new THREE.HemisphereLight('#aab6bf', '#7d786d', 2.6), [0, 1, 0]); spot(9 * (.25 + .75 * tag), .95, [-.35, 2.55, 1.95], [-1.0, .7, .3]); L(new THREE.PointLight('#5aa6ff', .05, .8, 2), [-.7, 1.13, .3]);
  } else {
    L(new THREE.HemisphereLight('#b9c2c6', '#b5a893', 3 * (.3 + .7 * tag)), [0, 1, 0]); const f = GRUNDRISS.fenster, q = GRUNDRISS.hinterfenster; spot(16 * (.12 + .88 * tag), .95, [2.35, 1.75, 844.1 - f.z], [-.4, .1, .9]); spot(7 * (.12 + .88 * tag), .9, [-2.15, 1.5, 844.1 - q.z], [.6, .2, .2]); spot(9 * (.12 + .88 * tag), .8, [2.1, 1.7, -1.9], [-.2, 0, .9]);
  }
  scene.add(g); return { scene, bereit: false, fort: () => { for (const e of eigen) e.dispose(); } };
}

type Ort = Raumname | 'draussen';
interface Fahrt { von: Ort; nach: Ort; phase: 'aus' | 'ein'; ab?: number; eilig: boolean }
const weich = (t: number) => t * t * (3 - 2 * t);

/** Alle Räume liegen in eigenen Szenen, gezeichnet wird nur der aktuelle. */
function Raeume({ fahrt, licht, naechster, schleier, onRaum, onDa }: { fahrt: RefObject<Fahrt | null>; licht: { zeit: number; kalendertag: number; geheilt: boolean }; naechster: (r: Raumname) => Raumname | null; schleier: RefObject<HTMLDivElement | null>; onRaum: (r: Ort) => void; onDa: () => void }) {
  const { gl, camera, invalidate } = useThree(), szenen = useRef(new Map<Raumname, Raumszene>()), jetzt = useRef<Raumname>('huette'), bereite = useRef<(r: Raumname) => void>(() => {});
  useLayoutEffect(() => {
    const ende = new AbortController(), l = stubenlicht(licht.zeit, licht.kalendertag, licht.geheilt), himmel = l.farbe.clone().multiplyScalar(.15 + .85 * l.licht), alle = szenen.current, begonnen = new Set<Raumname>(), v = vorrat ?? new Vorrat(); vorrat = undefined;
    const baue = async (r: Raumname) => {
      const treibe = r === 'huette' ? inHaeppchen : nebenher; await treibe(v.schritte(r), ende.signal); if (ende.signal.aborted) return;
      for (const n of ['see', 'hang'] as const) (v.stoffe.get(n) as THREE.MeshBasicMaterial | undefined)?.color.copy(himmel);
      const s = baueSzene(r, v.teile.get(r)!, v.stoffe, l); alle.set(r, s);
      // Bilder laden, hochreichen und den Schattierer übersetzen, solange der vorige Raum noch steht. Nach fünf Sekunden geht es auch ohne.
      const vorlauf = Promise.all(v.warten).then(() => treibe((function* () { for (const w of v.bilder()) { gl.initTexture(w); yield; } })(), ende.signal)).then(() => { if (!ende.signal.aborted) return gl.compileAsync(s.scene, camera); });
      await Promise.race([vorlauf, new Promise(ok => setTimeout(ok, 5000))]).catch(() => {}); if (!ende.signal.aborted) { s.bereit = true; invalidate(); }
    };
    bereite.current = r => { if (!ende.signal.aborted && !begonnen.has(r)) { begonnen.add(r); void baue(r); } };
    bereite.current('huette'); invalidate();
    return () => { ende.abort(); for (const s of alle.values()) s.fort(); alle.clear(); v.fort(); };
  }, [gl, camera, invalidate, licht]);
  useFrame(({ size }) => {
    const f = fahrt.current, k = camera as THREE.PerspectiveCamera; let anteil = 1, dunkel = 0, schwelle: Ort | null = null;
    if (f) {
      const ruhig = f.eilig || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; f.ab ??= performance.now(); const t = f.eilig || (f.von === 'draussen' && f.phase === 'aus') ? 1 : Math.min(1, (performance.now() - f.ab) / 1000 / (ruhig ? .14 : FAHRT[f.phase]));
      if (f.phase === 'aus') { schwelle = f.nach; anteil = ruhig ? 1 : 1 - weich(t) * .999; dunkel = weich(Math.max(0, (t - .4) / .6));
        if (t >= 1) { dunkel = 1; if (f.nach === 'draussen') { fahrt.current = null; onRaum('draussen'); } else { bereite.current(f.nach); if (szenen.current.get(f.nach)?.bereit) { jetzt.current = f.nach; f.phase = 'ein'; f.ab = undefined; onRaum(f.nach); schwelle = f.von; anteil = ruhig ? 1 : 0; } } } }
      else { schwelle = f.von; anteil = ruhig ? 1 : weich(t); dunkel = 1 - weich(Math.min(1, t / .6)); if (t >= 1) { fahrt.current = null; const n = naechster(jetzt.current); if (n) setTimeout(() => bereite.current(n), 60); onDa(); } }
    }
    const b = BLICKE[jetzt.current], a = (schwelle && SCHWELLEN[jetzt.current][schwelle]) || b, misch = (i: 0 | 1 | 2, was: 'auge' | 'ziel') => a[was][i] + (b[was][i] - a[was][i]) * anteil;
    k.position.set(misch(0, 'auge'), misch(1, 'auge'), misch(2, 'auge')); k.fov = b.fov; k.near = .03; k.far = 24; k.lookAt(misch(0, 'ziel'), misch(1, 'ziel'), misch(2, 'ziel')); k.setViewOffset(size.width, size.height, b.schub[0] * size.width, b.schub[1] * size.height, size.width, size.height); k.updateProjectionMatrix();
    if (schleier.current) schleier.current.style.opacity = String(dunkel);
    const s = szenen.current.get(jetzt.current); if (s?.bereit) gl.render(s.scene, k); if (fahrt.current) invalidate();
  }, 1);
  return null;
}

/** Für die Ortssteuerung: Taste während der Fahrt, Esc oder B im Raum. `false`: hier nichts zu tun. */
export interface Kammersteuerung { ueberspringe: () => boolean; zurueck: () => boolean }

export default function Wehrkammer({ ref, steuerung, huette, kammer, tageszeit, kalendertag, geheilt, onSchliessen }: {
  ref?: Ref<HTMLDivElement>; steuerung?: Ref<Kammersteuerung>;
  /** Außentür: Schlüssel Nummer 3. */ huette: boolean;
  /** Stahltür: Freigabe Wasser. */ kammer: boolean;
  tageszeit: number; kalendertag: number; geheilt: boolean; onSchliessen: () => void;
}) {
  const [raum, setRaum] = useState<Raumname>('huette'), [faehrt, setFaehrt] = useState(true), haupt = useRef<HTMLButtonElement>(null), schleier = useRef<HTMLDivElement>(null), anstoss = useRef<() => void>(() => {});
  const fahrt = useRef<Fahrt | null>({ von: 'draussen', nach: 'huette', phase: 'aus', eilig: false }), [ton] = useState(() => new Raumton()), [licht] = useState(() => ({ zeit: Math.round(tageszeit * 96) / 96, kalendertag, geheilt }));
  const T = SCHIEBERHAUS, geh = useCallback((von: Ort, nach: Ort) => { if (fahrt.current) return; fahrt.current = { von, nach, phase: 'aus', eilig: false }; setFaehrt(true); uebergangston(von, nach); anstoss.current(); }, []);
  const naechster = useCallback((r: Raumname): Raumname | null => (r === 'huette' ? 'vorraum' : r === 'vorraum' && kammer ? 'kammer' : null), [kammer]);
  const beiRaum = useCallback((r: Ort) => { if (r === 'draussen') onSchliessen(); else { setRaum(r); ton.stelle(r); } }, [onSchliessen, ton]), beiDa = useCallback(() => setFaehrt(false), []);
  const davor: Ort = raum === 'huette' ? 'draussen' : raum === 'vorraum' ? 'huette' : 'vorraum', weiter = naechster(raum);
  useImperativeHandle(steuerung, () => ({
    ueberspringe: () => { if (!huette || !fahrt.current) return false; fahrt.current.eilig = true; anstoss.current(); return true; },
    zurueck: () => { if (!huette) return false; geh(raum, davor); return true; },
  }), [huette, raum, davor, geh]);
  useEffect(() => { if (!huette) return; uebergangston('draussen', 'huette'); return () => ton.aus(); }, [huette, ton]);
  useEffect(() => { if (!faehrt) haupt.current?.focus({ preventScroll: true }); }, [raum, faehrt]);
  if (!huette) return (
    <div className="brach-schleier" style={{ position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center', boxSizing: 'border-box', padding: 'clamp(12px, 3vw, 24px)' }}>
      <div ref={ref} className={OBERFLAECHE ? 'of-frage' : 'brach-dialog'} role="dialog" aria-modal="true" aria-labelledby="schieberhaus-titel" aria-describedby="schieberhaus-text" style={{ width: 'min(100%, 520px)', boxSizing: 'border-box', padding: 'clamp(16px, 3vw, 28px)' }}>
        <h2 id="schieberhaus-titel">{T.name}</h2><p id="schieberhaus-text">{T.zu.text}</p>
        <div><button type="button" data-ort-fokus="anfang" className="of-knopf" onClick={onSchliessen}>Schließen</button></div>
      </div>
    </div>
  );
  const vor = raum === 'huette' ? T.vorraum.knopf : T.kammer.knopf;
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={T.name} data-wehrraum={raum} data-da={!faehrt || undefined} style={{ position: 'fixed', inset: 0, zIndex: 30, background: '#060707' }}
      onPointerDown={() => { if (fahrt.current) { fahrt.current.eilig = true; anstoss.current(); } }}>
      <Canvas style={{ position: 'absolute', inset: 0 }} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.5]} frameloop="demand" gl={{ ...glPruefung(), antialias: true }} camera={{ fov: 55, near: .03, far: 24 }} onCreated={s => { anstoss.current = () => s.invalidate(); }}>
        <Raeume fahrt={fahrt} licht={licht} naechster={naechster} schleier={schleier} onRaum={beiRaum} onDa={beiDa} />
      </Canvas>
      <div ref={schleier} aria-hidden style={{ position: 'absolute', inset: 0, background: '#060707', opacity: 1, pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', right: 'max(2vw, env(safe-area-inset-right, 0px))', bottom: 'max(2.5vh, env(safe-area-inset-bottom, 0px))', display: 'flex', gap: '1vw', visibility: faehrt ? 'hidden' : 'visible' }}>
        <button type="button" ref={weiter ? undefined : haupt} data-ort-fokus={weiter ? undefined : 'anfang'} className="brach-knopf" onClick={() => geh(raum, davor)}>{(raum === 'huette' ? T.huette : raum === 'vorraum' ? T.vorraum : T.kammer).zurueck}</button>
        {weiter && <button type="button" ref={haupt} data-ort-fokus="anfang" className="brach-knopf haupt" onClick={() => geh(raum, weiter)}>{vor}</button>}
      </div>
    </div>
  );
}
