/** D1690 · node tools/schneiderei/stoffkarten.mjs
 * Vier freigegebene CC0-Scans für die lokale Anprobe, Herkunft in assets/HERKUNFT.md.
 * R = normierte Helligkeit um 128, GB = OpenGL-XY, A = Rauheit.
 * Die Grundfarbe kommt pro Schnittteil aus tragbar.py, ohne Licht und Verdeckung.
 * sRGB-Mittel Leinen (188,175,157), Loden (34,37,29), Wollköper (64,54,45),
 * Stopftuch (89,74,60) bleibt ohne Scan. Leder linear (.073,.033,.016).
 */
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SEITE = 1024, ANZAHL = SEITE ** 2;
const QUELLE = fileURLToPath(new URL('../../.cache/stoffscans/', import.meta.url));
const ZIEL = fileURLToPath(new URL('../../.cache/schneiderei/stoffkarten/', import.meta.url));

// Setzungen für die Aussteuerung des Datenkanals und die mittlere Rauheit.
// Trockenes Leinen bleibt auch auf den Glanzstellen des Scans im Bereich .85–.95.
// Letzte Spalten: Quantisierungsschritte in Bytewerten für Helligkeit und
// Normalen. Beim flachen Loden feinere Abstufung für das schwächere Relief.
const STOFFE = [
  ['leinen', 'rough_linen', .14, .90, 16, 18],
  ['loden', 'caban', .19, .93, 18, 12],
  ['wollkoeper', 'poly_wool_herringbone', .20, .91, 16, 18],
  ['leder', 'Leather014', .26, .58, 18, 21],
];

function quelle(name, kanal) {
  if (name === 'hessian_380') {
    const ordner = process.env.MENSCHEN ?? '.cache/cc0/menschen';
    return sharp(resolve(ordner,name,name+'_'+['diff','nor_gl','rough'][kanal]+'_2k.jpg'));
  }
  const datei = /^[A-Z]/.test(name)
    ? name + '_2K-JPG_' + ['Color', 'NormalGL', 'Roughness'][kanal]
    : ['Diffuse', 'nor_gl', 'arm'][kanal];
  return sharp(resolve(QUELLE, name, datei + '.jpg'));
}

async function lese(name, kanal) {
  // Das Foto deckt die ganze Stoffprobe ab. Nicht auf das Quadrat zuschneiden.
  return quelle(name, kanal)
    .resize(SEITE, SEITE, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
}

// Kalibrierung der farbneutralen Datenkarte auf das ursprüngliche Foto.
// Dieselbe Y'-Definition wie bei den Nahbildpaaren aus tragbar.py.
async function pruefeQuelle(name, erwartet) {
  const rgb = await quelle(name, 0).toColourspace('srgb').removeAlpha().raw().toBuffer();
  let summe = 0, quadrate = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const hell = .2126 * rgb[i] + .7152 * rgb[i + 1] + .0722 * rgb[i + 2];
    summe += hell;
    quadrate += hell ** 2;
  }
  const n = rgb.length / 3;
  const sigma = Math.sqrt(quadrate / n - (summe / n) ** 2);
  console.log(name, 'Original Y′', (summe / n).toFixed(2), '±', sigma.toFixed(2), 'von 255');
  if (Math.abs(sigma - erwartet) > .05) throw new Error(name + ' · Quelle für die Scanstreuung geändert');
}

const linear = Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4);

function helligkeit(rgb) {
  // Relative Leuchtdichte im linearen sRGB-Raum. Bei caban ginge eine
  // Division durch den blauen Farbmittelwert fast durch null.
  const y = new Float32Array(ANZAHL);
  let summe = 0, quadrate = 0;
  for (let i = 0, j = 0; i < ANZAHL; i++, j += 3) {
    y[i] = .2126 * linear[rgb[j]] + .7152 * linear[rgb[j + 1]] + .0722 * linear[rgb[j + 2]];
    summe += y[i];
    quadrate += y[i] ** 2;
  }
  const mittel = summe / ANZAHL, streuung = Math.sqrt(quadrate / ANZAHL - mittel ** 2);
  if (!(streuung > 0)) throw new Error('Stoffprobe ohne Helligkeitsunterschiede');
  for (let i = 0; i < ANZAHL; i++) y[i] = (y[i] - mittel) / streuung;
  return y;
}

async function filzwolken() {
  // Setzung 30 cm für Fabric034. Abseits der äußeren 10 % bleibt der
  // Maßstab erhalten. Nur am Rand läuft die Phase auf die 27,4-cm-Kachel zu.
  const bild = await lese('Fabric034', 0);
  const wolke = helligkeit(await sharp(bild, { raw: { width: SEITE, height: SEITE, channels: 3 } })
    .blur(6).raw().toBuffer());
  const ort = Array.from({ length: SEITE }, (_, i) => {
    const t = (i + .5) / SEITE - .5;
    const r = Math.max(0, (Math.abs(t) - .4) * 10);
    const skala = (27.4 + (30 - 27.4) * r * r * (3 - 2 * r)) / 30;
    return Math.floor((.5 + t * skala) * SEITE);
  });
  return (i) => wolke[ort[Math.floor(i / SEITE)] * SEITE + ort[i % SEITE]];
}

async function kachel(stoff, quelle, streuung, rauheit, qLicht, qNormale) {
  const licht = helligkeit(await lese(quelle, 0));
  const wolke = stoff === 'loden' ? await filzwolken() : undefined;
  const n = await lese(quelle, 1), r = await lese(quelle, 2);
  const kanal = stoff === 'leder' ? 0 : 1;
  let mittel = 0;
  for (let i = kanal; i < r.length; i += 3) mittel += r[i];
  mittel /= ANZAHL;
  const rgba = new Uint8ClampedArray(ANZAHL * 4);
  for (let i = 0, j = 0, k = 0; i < ANZAHL; i++, j += 3, k += 4) {
    const x = n[j] - 127.5, y = n[j + 1] - 127.5, z = n[j + 2] - 127.5;
    const norm = 127.5 / Math.hypot(x, y, z);
    rgba[k] = 127.5 * (1 + streuung * licht[i] + (wolke ? .042 * wolke(i) : 0));
    rgba[k + 1] = 127.5 + x * norm;
    rgba[k + 2] = 127.5 + y * norm;
    rgba[k + 3] = 255 * rauheit + Math.max(-12, Math.min(12, r[j + kanal] - mittel));
  }
  // Die mittlere Mikrorauheit braucht weniger Auflösung als die einzelnen
  // Fasern. Über 8 × 8 Pixel mitteln (Setzung, 2,1 bis 3,1 mm Stoff).
  const raw = { width: SEITE, height: SEITE, channels: 4 };
  const a = await sharp(rgba, { raw }).extractChannel(3).resize(128, 128).raw().toBuffer();
  const schritt = [qLicht, qNormale, qNormale, 6];
  const mitte = [128, 128, 128, rauheit * 255];
  for (let i = 0; i < ANZAHL; i++) {
    rgba[4 * i + 3] = a[Math.floor(i / (8 * SEITE)) * 128 + Math.floor(i % SEITE / 8)];
    for (let k = 0; k < 4; k++) {
      const index = 4 * i + k;
      rgba[index] = Math.round(mitte[k] + Math.round((rgba[index] - mitte[k]) / schritt[k]) * schritt[k]);
    }
  }
  // Verlustfreie Kodierung nach der Quantisierung. Verlustbehaftetes WebP
  // würde mit YUV-Unterabtastung die Fasern in die Normalen mischen.
  return sharp(rgba, { raw }).webp({ lossless: true, effort: 4 }).toBuffer();
}

async function baueKarten() {
  // σ der freigegebenen Originale, 27.12.2026. Beim Loden bestimmt
  // Fabric034 die angestrebte Streuung, caban liefert die Faserstruktur.
  for (const [name, sigma] of Object.entries({
    rough_linen: 14.23, caban: 6.01, Fabric034: 12.87, poly_wool_herringbone: 14.31, Leather014: 10.33,
  })) await pruefeQuelle(name, sigma);
  const karten = [];
  let summe = 0;
  for (const stoff of STOFFE) {
    const bild = await kachel(...stoff);
    console.log(stoff[0], bild.length, 'Byte');
    summe += bild.length;
    karten.push([stoff[0], bild]);
  }
  console.log('Stoffkarten zusammen', summe, 'Byte');
  if (summe > 3_000_000) throw new Error('Stoffkarten überschreiten 3 MB');
  await mkdir(ZIEL, { recursive: true });
  for (const [name, bild] of karten) {
    const pfad = resolve(ZIEL, name + '.webp');
    try {
      await writeFile(pfad, bild, { flag: 'wx' });
    } catch (fehler) {
      if (fehler.code !== 'EEXIST') throw fehler;
      if (!bild.equals(await readFile(pfad))) throw new Error('Andere Stoffkarte liegt bereits vor: ' + pfad);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await baueKarten();

/** D1841 · Dieselben Karten auch im Bildstapel der spielbaren Figuren.
 * Kachelgröße kommt aus der Schnittbahn. R im Rauheitsstapel ist der
 * inverse Faserschein von lagenstoff.ts. Streuung und Verstärkung sind
 * gestalterische Setzungen, keine gemessenen Reflexionskoeffizienten. */
// Gewebeteilung nach 13-nah. Der CC0-Köper hat bei 1024 Pixeln
// 84 × 79 Diagonalrapporte mit je vier Fäden. 21 × 20 ganze
// Rapporte auf 100 mm ergeben 1,19 × 1,25 mm Fadenabstand.
// Die Vorzugsrichtung folgt der Kette des Scans (Spalten).
async function jackenkoeper(b) {
  const d=await sharp('public/figuren/held/schneider/wollkoeper.webp')
    .extract({left:384,top:382,width:256,height:259})
    .resize(b,b,{fit:'fill'}).ensureAlpha().raw().toBuffer();
  const hell=i=>d[4*i];
  const kette=new Float32Array(b*b);
  for(let y=0;y<b;y++) for(let x=0;x<b;x++) {
    // Mittlere Faserhelligkeit längs der Kette gegen den
    // Nachbarfaden. Die einzelnen Flottungen bleiben erhalten.
    const i=y*b+x;
    let laengs=0;
    for(let k=-3;k<=3;k++) {
      const o=((y+b+k)%b)*b;
      laengs+=hell(o+x)-.5*(hell(o+(x+b-3)%b)+hell(o+(x+3)%b));
    }
    kette[i]=laengs/7;
  }
  for(let i=0;i<kette.length;i++)
    d[4*i]=Math.min(255,Math.max(0,Math.round(hell(i)+.55*kette[i])));
  return d;
}

export async function scanlagen(b) {
  const proben = new Map();
  return async (art, rauheit, flaum, tiefe, kontrast, maschen) => {
    if (!proben.has(art)) {
      const quelle = art === 'hessian'
        ? await kachel(art,'hessian_380',.19,.90,12,16)
        : resolve('public/figuren/held/schneider',art+'.webp');
      const d = art==='jackenkoeper' ? await jackenkoeper(b) :
        await sharp(quelle).resize(b,b).ensureAlpha().raw().toBuffer();
      const mittel = [0,3].map(c=>{
        let summe=0;
        for (let i=c;i<d.length;i+=4) summe+=d[i];
        return summe/(b*b);
      });
      proben.set(art,{d,mittel});
    }
    const {d,mittel:[hell,rauMittel]} = proben.get(art);
    // D1845. Nur die Feinfarbe der Scans. Bei 271 mm Rapport
    // entspricht der Filter einer Breite von 4 mm bei halbem Maximum.
    // Auf dem kleineren Hemd entsprechend feiner. Umlaufende Ränder.
    let grund;
    if(['leinen','wollkoeper','leder','jackenkoeper'].includes(art)) {
      const rand=Math.ceil(b*.022);
      const breit=b+2*rand, streifen=Buffer.alloc(breit*breit);
      for(let y=0;y<breit;y++) for(let x=0;x<breit;x++)
        streifen[y*breit+x]=d[4*(((y+b-rand)%b)*b+(x+b-rand)%b)];
      grund=await sharp(streifen,{raw:{width:breit,height:breit,channels:1}})
        .blur(b*4/(271*2.355)).extract({left:rand,top:rand,width:b,height:b}).greyscale().raw().toBuffer();
    }
    const farbe=Buffer.alloc(b*b*3), normale=Buffer.alloc(b*b*3), rau=Buffer.alloc(b*b*3);
    const byte = x => Math.max(0,Math.min(255,Math.round(x)));
    for(let i=0;i<b*b;i++) {
      const o=3*i;
      // Zwei Schenkel pro Masche aus magdkleid, darauf der Flor der Wolle.
      const h=(maschen?.farbe[o] ?? 200)*(1+kontrast*(d[4*i]-(grund?.[i]??hell))/hell);
      const achse = c => (d[4*i+c+1]/127.5-1)*tiefe +
        (maschen ? maschen.normale[o+c]/127.5-1 : 0);
      const n=[achse(0),achse(1),1], l=Math.hypot(...n);
      for(let j=0;j<3;j++) {
        farbe[o+j]=byte(h);
        normale[o+j]=byte(127.5*(1+n[j]/l));
      }
      rau.set([byte(255*(1-flaum)),byte(255*rauheit+d[4*i+3]-rauMittel),0],o);
    }
    return {farbe,normale,rau};
  };
}
