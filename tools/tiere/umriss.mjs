/**
 * D841: Umriss eines Tiers gegen sein Zielbild. Erst die Grundform, dann die Haut.
 *   node tools/tiere/umriss.mjs <modell.glb> <wolf|fuchs|molch|molchfaecher|wels> <Clip:Zeit> <ziel.png> [ohne=Befall+Glanz]
 * Legt den Seitenriss des Modells (parallel, reine Seite) über das Zielbild und meldet Deckung und Abweichung je Körperteil in Zentimetern.
 * Der Zielumriss ist von Hand am Bild abgenommen: Bildpunkte, Blick nach links, nur die nahen Läufe, Fell eingeschlossen.
 */
import sharp from 'sharp';
import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { dateien } from './tierkoerper.mjs';

/** `mass`: Bildpunkte je Meter, `boden`: Bildzeile des Bodens, `null`: Bildspalte von z = 0. Rumpf und Rute getrennt, damit die Rute den Rumpf nicht schönt. */
export const ZIELE = {
  wolf: {
    bild: 'docs/bilder/zielbild/g150-k7-studie-01.png', schnitt: [0, 775, 252, 184], mass: 132.6, boden: 940, null: 163.6,
    rumpf: [[14, 834], [17, 831], [24, 823], [31, 815], [33, 810], [37, 804], [39, 797], [41, 789], [46, 794], [50, 796], [57, 798], [66, 802], [80, 806], [92, 810], [105, 812], [120, 813], [140, 815], [160, 815], [175, 816], [185, 819], [195, 824], [203, 831], [206, 842], [207, 855], [206, 868], [204, 880], [207, 890], [213, 898], [215, 905], [215, 930], [216, 940], [195, 940], [197, 936], [205, 932], [206, 918], [205, 910], [201, 903], [193, 895], [183, 886], [176, 877], [170, 868], [163, 866], [158, 872], [150, 875], [130, 878], [112, 881], [109, 877], [107, 885], [105, 895], [103, 905], [101, 918], [97, 924], [95, 932], [94, 940], [72, 941], [74, 936], [83, 933], [88, 925], [89, 910], [90, 895], [90, 882], [88, 876], [78, 873], [70, 868], [66, 862], [60, 856], [54, 850], [48, 846], [46, 842], [38, 839], [30, 839], [24, 841], [19, 838], [15, 836]],
    rute: [[203, 831], [212, 841], [219, 856], [226, 872], [233, 890], [238, 908], [236, 918], [230, 930], [225, 924], [219, 912], [213, 895], [208, 880], [207, 855]],
    teile: { Kopf: [14, 58], Hals: [58, 92], Rumpf: [92, 163], Hinterhand: [163, 207] }, fern: .56, takt: 4,
  },
  fuchs: {
    bild: 'docs/bilder/zielbild/g150-spuerfuchs-studie-06.png', schnitt: [150, 330, 1386, 580], mass: 1408, boden: 885, null: 890,
    rumpf: [[190, 655], [193, 640], [200, 610], [203, 580], [205, 545], [212, 520], [222, 480], [255, 440], [290, 405], [340, 375], [372, 362], [378, 385], [376, 418], [430, 415], [480, 397], [540, 388], [620, 385], [700, 385], [770, 390], [830, 392], [900, 390], [950, 386], [1000, 386], [1060, 396], [1100, 420], [1140, 455], [1130, 520], [1120, 600], [1115, 650], [1150, 690], [1162, 760], [1170, 800], [1180, 860], [1182, 882], [1092, 882], [1100, 862], [1130, 845], [1125, 800], [1115, 770], [1095, 745], [1060, 720], [1010, 705], [965, 668], [930, 640], [840, 652], [760, 672], [690, 688], [666, 692], [660, 760], [650, 830], [636, 884], [545, 885], [547, 866], [580, 850], [598, 830], [602, 760], [600, 692], [560, 690], [500, 680], [440, 652], [400, 642], [330, 640], [300, 642], [270, 665], [235, 687], [210, 680], [195, 668]],
    rute: [[1140, 455], [1200, 480], [1260, 530], [1310, 590], [1360, 640], [1420, 690], [1470, 750], [1500, 820], [1515, 875], [1440, 872], [1370, 850], [1300, 810], [1240, 780], [1200, 740], [1160, 690], [1140, 600], [1130, 520]],
    teile: { Kopf: [190, 400], Hals: [400, 560], Rumpf: [560, 940], Hinterhand: [940, 1180] }, fern: .19, takt: 40, feiner: 1, anker: ['Becken', .12],
  },
  // Kopf bis Schwanzwurzel und Schwanz im Seitenriss „Gesund“, darunter derselbe Leib mit Fächer im Riss „Schwer“ (dort `ohne=-` aufrufen).
  molch: {
    bild: 'docs/bilder/zielbild/g150-myzelmolch-studie-01.png', schnitt: [0, 798, 249, 172], mass: 108, boden: 926, null: 136,
    rumpf: [[10, 872], [12, 868], [18, 864], [18, 859], [24, 857], [30, 858], [35, 857], [42, 856], [52, 856], [58, 858], [66, 862], [75, 864], [88, 864], [100, 863], [112, 862], [125, 863], [140, 865], [152, 867], [163, 872], [176, 903], [176, 915], [182, 922], [180, 925], [168, 924], [152, 922], [153, 918], [163, 914], [163, 905], [157, 900], [150, 906], [140, 908], [125, 911], [110, 912], [101, 911], [101, 915], [98, 922], [90, 927], [84, 929], [67, 929], [70, 926], [80, 922], [87, 917], [88, 909], [80, 908], [70, 906], [60, 902], [52, 896], [45, 892], [35, 888], [28, 885], [15, 882], [11, 878]],
    rute: [[163, 872], [175, 878], [185, 886], [195, 894], [205, 899], [215, 905], [230, 910], [248, 913], [248, 917], [235, 918], [215, 917], [200, 914], [190, 910], [183, 905], [176, 903]],
    teile: { Kopf: [10, 60], Rumpf: [60, 150], Hinterhand: [150, 176] }, fern: .2, takt: 6,
  },
  molchfaecher: {
    bild: 'docs/bilder/zielbild/g150-myzelmolch-studie-01.png', schnitt: [737, 798, 253, 172], mass: 108, boden: 926, null: 871,
    rumpf: [[745, 880], [747, 874], [753, 870], [753, 866], [760, 865], [768, 866], [775, 862], [785, 853], [792, 846], [795, 836], [800, 831], [812, 830], [817, 836], [822, 829], [832, 827], [842, 817], [850, 816], [860, 815], [868, 811], [870, 815], [878, 818], [890, 819], [898, 825], [897, 832], [906, 838], [907, 847], [903, 853], [909, 862], [910, 874], [920, 908], [920, 915], [926, 924], [924, 927], [910, 926], [898, 924], [899, 920], [908, 916], [908, 906], [901, 902], [894, 908], [880, 912], [868, 914], [862, 918], [862, 926], [856, 930], [832, 929], [833, 926], [840, 922], [836, 916], [820, 918], [805, 914], [790, 906], [778, 898], [765, 892], [752, 888], [746, 884]],
    rute: [[910, 874], [918, 882], [927, 887], [937, 892], [950, 902], [968, 908], [987, 914], [987, 918], [965, 917], [945, 915], [930, 913], [920, 908]],
    teile: { Kopf: [746, 790], Faecher: [790, 905] }, fern: .2, takt: 6,
  },
  // Flussvater im grossen Seitenriss, mit Brust-, Bauch- und Afterflosse, ohne Barteln (Aufruf ohne Zusatz: `Befall` bleibt weg). 8,82 m auf 1560 Bildpunkte.
  wels: {
    bild: 'docs/bilder/messvorlage/g150-flussvater-studie-01.png', schnitt: [90, 20, 1582, 280], mass: 176.9, boden: 83, null: 912, feiner: 2,
    rumpf: [[105, 178], [110, 160], [125, 140], [165, 120], [205, 106], [245, 94], [285, 84], [345, 73], [405, 61], [465, 51], [525, 45], [620, 40], [700, 41], [800, 44], [900, 52], [1000, 66], [1065, 76], [1065, 263], [1000, 268], [930, 262], [915, 250], [900, 287], [870, 284], [810, 266], [575, 264], [575, 284], [550, 291], [520, 285], [480, 262], [465, 259], [405, 254], [345, 245], [285, 238], [245, 234], [205, 229], [165, 222], [125, 213], [110, 204], [105, 195]],
    rute: [[1065, 76], [1100, 82], [1200, 102], [1300, 121], [1400, 138], [1500, 150], [1555, 153], [1600, 122], [1635, 118], [1663, 150], [1665, 180], [1652, 215], [1620, 218], [1590, 205], [1560, 188], [1550, 192], [1535, 206], [1480, 222], [1400, 234], [1300, 244], [1200, 252], [1100, 260], [1065, 263]],
    teile: { Kopf: [125, 405], Rumpf: [405, 1000] }, fern: -9, takt: 40,
  },
};
const [pfad, tier, lage, ziel, ...rest] = process.argv.slice(2), Z = ZIELE[tier], weg = (rest.find(r => r.startsWith('ohne='))?.slice(5) ?? 'Befall+Glanz').split('+'), [clip, zeit = 0] = lage.split(':');
const io = await dateien(), d = await io.read(pfad);
for (const t of d.getRoot().listTextures()) t.dispose(); for (const e of d.getRoot().listExtensionsUsed()) e.dispose();
const roh = await io.writeBinary(d), modell = await new GLTFLoader().parseAsync(roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength), ''), mixer = new AnimationMixer(modell.scene);
mixer.clipAction(modell.animations.find(a => a.name === clip)).play(); mixer.setTime(+zeit); modell.scene.updateMatrixWorld(true);
const F = Z.feiner ?? 6, [l, o, b, h] = Z.schnitt, B = b * F, H = h * F, rueck = Z.anker ? modell.scene.getObjectByName(Z.anker[0]).getWorldPosition(new Vector3()).z - Z.anker[1] : 0, px = p => [((p.z - rueck) * Z.mass + Z.null - l) * F, (Z.boden - p.y * Z.mass - o) * F];
const maske = new Uint8Array(B * H), v = new Vector3();   // 1 Rumpf, 2 Rute
modell.scene.traverse(m => {
  if (!m.isMesh || weg.includes(m.name) || m.name.endsWith('_fern')) return; m.skeleton?.update();
  const n = m.geometry.attributes.position.count, xy = new Float32Array(n * 2), seite = new Float32Array(n), hoch = new Float32Array(n), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, rute = new Uint8Array(n);
  for (let i = 0; i < n; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); xy.set(px(v), i * 2); seite[i] = v.x; hoch[i] = v.y; let r = 0; for (let k = 0; k < 4; k++) if (/^(Tail[2-9]|Lunte[1-9]|Schwanz[1-9]|Schwanz_[2-9]|Schwanzflosse)/.test(m.skeleton.bones[si.getComponent(i, k)].name)) r += sw.getComponent(i, k); rute[i] = r > .5 ? 1 : 0; if (/^(Haken|Zugfaden)/.test(m.skeleton.bones[si.getComponent(i, sw.getComponent(i, 0) >= sw.getComponent(i, 1) ? 0 : 1)].name)) rute[i] = 2; }
  const I = m.geometry.index.array;
  for (let t = 0; t < I.length; t += 3) {
    const [a, c, e] = [I[t], I[t + 1], I[t + 2]]; if (seite[a] > .03 && hoch[a] < Z.fern) continue;   // ferne Läufe
    const [ax, ay, bx, by, cx, cy] = [a, c, e].flatMap(i => [xy[i * 2], xy[i * 2 + 1]]), F2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!F2 || rute[a] === 2 || rute[c] === 2 || rute[e] === 2) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(B - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = x + .5, q = y + .5, s = ((p - ax) * (cy - ay) - (q - ay) * (cx - ax)) / F2, u = ((bx - ax) * (q - ay) - (by - ay) * (p - ax)) / F2; if (s >= 0 && u >= 0 && s + u <= 1) { const w = rute[a] ? 2 : 1; if (maske[y * B + x] !== 1) maske[y * B + x] = w; } }
  }
});
const drin = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
const soll = new Uint8Array(B * H); for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) { const X = (x + .5) / F + l, Y = (y + .5) / F + o; soll[y * B + x] = drin(Z.rumpf, X, Y) ? 1 : drin(Z.rute, X, Y) ? 2 : 0; }
const deckung = w => { let s = 0, u = 0; for (let i = 0; i < soll.length; i++) { const a = soll[i] === w, c = maske[i] === w; if (a && c) s++; if (a || c) u++; } return Math.round(s / u * 100); };
console.log(`Deckung Rumpf ${deckung(1)} %, Rute ${deckung(2)} %`);
const rand = (M, x, w) => { let a = -1, e = -1; for (let y = 0; y < H; y++) if (M[y * B + x] === w) { if (a < 0) a = y; e = y; } return [a, e]; }, cm = q => (q / F / Z.mass * 100);
for (const [name, [von, bis]] of Object.entries(Z.teile)) { const O = [], U = []; for (let x = von + Z.takt / 2; x < bis; x += Z.takt) { const s = rand(soll, (x - l) * F, 1), i = rand(maske, (x - l) * F, 1); if (s[0] < 0) continue; if (i[0] < 0) { O.push('–'); U.push('–'); continue; } O.push(cm(s[0] - i[0]).toFixed(0)); U.push(cm(s[1] - i[1]).toFixed(0)); } console.log(`${name.padEnd(11)} oben cm zu hoch: ${O.join(' ')}\n${''.padEnd(11)} unten cm zu hoch: ${U.join(' ')}`); }
const punkte = []; modell.scene.traverse(k => { if (k.isBone && !/Pole|Root|^Ear[24]/.test(k.name) && !/[R]$/.test(k.name)) { const [x, y] = px(k.getWorldPosition(v)); punkte.push(`<circle cx="${x}" cy="${y}" r="4" fill="#ff0"/><text x="${x + 6}" y="${y + 4}" font-size="12" fill="#ff0">${k.name}</text>`); } });
const decke = Buffer.alloc(B * H * 4); for (let i = 0; i < maske.length; i++) if (maske[i]) decke.set(maske[i] === 1 ? [0, 220, 255, 90] : [255, 0, 255, 90], i * 4);
const linie = P => `<polygon points="${P.map(([x, y]) => `${(x - l) * F},${(y - o) * F}`).join(' ')}" fill="none" stroke="#f30" stroke-width="2"/>`;
await sharp(Z.bild).extract({ left: l, top: o, width: b, height: h }).resize({ width: B, height: H }).composite([{ input: decke, raw: { width: B, height: H, channels: 4 } }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}">${linie(Z.rumpf)}${linie(Z.rute)}${punkte.join('')}</svg>`) }]).png().toFile(ziel);
