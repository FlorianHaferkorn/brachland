import * as THREE from 'three';
import { ORTSHAUS_AN } from './echt.js';
import inhalt from '../../content/milbinger-substanz.json';
import { baueBruchholz } from './bruchholz.js';
import type { LoD2Dachbruch } from './lod2dach.js';
import { verfeinereSandMaterial } from './oberflaechen.js';
import type { Weltdaten } from './osm.js';
import { imPolygon } from './osm.js';
import { mulberry, VARIANTEN } from './props.js';
import type { PropInstanz } from './props.js';

type Lage = [x: number, z: number];
type Punkt = [x: number, y: number, z: number];
type Hausverfall = { index: number; stufe: number; dach?: LoD2Dachbruch; profil?: { zugang: number[]; giebelseite: number[] } };

const [ax, az, tx, tz] = inhalt.achse;
const verfall = new Map<number, Hausverfall>(inhalt.haeuser.map(h => [h.index, ORTSHAUS_AN ? h : { ...h, profil: undefined }]));
export const istMilbingerRegion = (welt: Weltdaten) => welt.bbox.every((wert, i) => wert === inhalt.bbox[i]);
export const milbingerNebenbauTraufspur = inhalt.nebenbauTraufspur;
export const milbingerAbflusshaus = inhalt.hausabfluss.haus;
export const milbingerProfilhaeuser = ORTSHAUS_AN ? inhalt.haeuser.filter(haus => haus.profil) : [];
export const milbingerHausverfall = (index: number) => verfall.get(index);
export const milbingerQuerabstand = (x: number, z: number) => (x - ax) * -tz + (z - az) * tx;
export const milbingerStrassennormale: Lage = [-tz, tx];
const weltpunkt = (s: number, q: number): Lage => [ax + tx * s - tz * q, az + tz * s + tx * q];
const { sandkasten } = inhalt;
export const MILBINGER_SANDKASTEN = weltpunkt(sandkasten.station, sandkasten.quer);

function gartenFreiraum(welt: Weltdaten, freihalten?: (x: number, z: number) => boolean,
  lod2?: readonly (Weltdaten['gebaeude'][number]['lod2'] | null)[] | null) {
  const [s, w, n, o] = welt.bbox;
  const mitteLat = (s + n) / 2;
  const meterJeLon = 111320 * Math.cos(mitteLat * Math.PI / 180);
  const nachWelt = ([lat, lon]: [number, number]): Lage => [(lon - (w + o) / 2) * meterJeLon, (mitteLat - lat) * 111320];
  const grundrisse = welt.gebaeude.flatMap((haus, i) => {
    const [x, z] = nachWelt(haus.punkte[0]);
    if (x < 1290 || x > 1430 || z < 360 || z > 510) return [];
    return (lod2?.[i]?.koerper?.map(k => k.grundriss) ?? [haus.punkte]).map(ring => ring.map(nachWelt));
  });
  return (x: number, z: number, radius: number) =>
    ([[x,z],[x-radius,z],[x+radius,z],[x,z-radius],[x,z+radius]] as Lage[])
      .every(p => !freihalten?.(...p) && !grundrisse.some(ring => imPolygon(p, ring)));
}

type Garten = typeof inhalt.gaerten[number];

/** Auch ausgeknickte Pfosten und überhängende Triebe bleiben auf der Parzelle. */
function beetIstFrei(beet: Garten['beet'], frei: (x: number, z: number, radius: number) => boolean) {
  const h=beet.laenge*.5, w=beet.breite*.5;
  for (let u=-h-.4;u<=h+.7;u+=.45) for (let v=-w-.4;v<=w+.7;v+=.45) {
    const [x,z]=weltpunkt(beet.station+v,beet.quer+u);
    if (!frei(x,z,.24)) return false;
  }
  return true;
}

/** Gelände und Beet nutzen dasselbe Dreiecksraster wie die Wurzeln der Gartenpflanzen. */
function beetflaeche(garten: Garten, hoehe: (x: number, z: number) => number) {
  const { station, quer, laenge, breite } = garten.beet;
  const segmente = Math.ceil(laenge / .28), reihen = 8;
  const zufall = mulberry(81500 + garten.haus);
  const raster: Punkt[][] = [];
  for (let i=0; i<=segmente; i++) {
    raster[i] = [];
    for (let j=0; j<=reihen; j++) {
      const a=i/segmente, b=j/reihen;
      const rand = Math.min(1, a*12, (1-a)*12, b*8, (1-b)*8);
      const daemme = (.055 + .055 * Math.cos(b*4*Math.PI + .24*Math.sin(a*8))) * rand;
      const [x,z] = weltpunkt(station + (b-.5)*breite, quer + (a-.5)*laenge);
      raster[i][j] = [x,hoehe(x,z)-.018 + rand*(.068 + zufall()*.045) + daemme,z];
    }
  }
  const oberkante = (u: number, v: number) => {
    const a=(u/laenge+.5)*segmente, b=(v/breite+.5)*reihen;
    const [x,z]=weltpunkt(station+v,quer+u), boden=hoehe(x,z);
    if (a<0 || a>segmente || b<0 || b>reihen) return boden;
    const i=Math.min(segmente-1,Math.floor(a)), j=Math.min(reihen-1,Math.floor(b));
    const fx=a-i, fz=b-j;
    const y00=raster[i][j][1], y11=raster[i+1][j+1][1];
    return Math.max(boden, fx>=fz ? (1-fx)*y00 + (fx-fz)*raster[i+1][j][1] + fz*y11
      : (1-fz)*y00 + (fz-fx)*raster[i][j+1][1] + fx*y11);
  };
  return {raster,segmente,reihen,oberkante};
}

/** Begrünte Säume aus der DOP20-Aufsicht. Bewuchs und Standjahre sind gestaltet. */
export function milbingerGartenprops(
  welt: Weltdaten, hoehe: (x: number, z: number) => number, freihalten: ((x: number, z: number) => boolean) | undefined,
  lod2: readonly Weltdaten['gebaeude'][number]['lod2'][] | null = null,
): PropInstanz[] {
  if (!istMilbingerRegion(welt)) return [];
  const frei = gartenFreiraum(welt, freihalten, lod2);
  const props: PropInstanz[] = [];
  for (const garten of inhalt.gaerten) {
    const zufall = mulberry(347000 + garten.haus);
    const beet = garten.beet;
    const flaeche = beetIstFrei(beet,frei) ? beetflaeche(garten,hoehe) : undefined;
    const platziere = (s: number, q: number, art: 'busch' | 'farn', groesse: number) => {
      const [x, z] = weltpunkt(s, q);
      if (!frei(x, z, art === 'busch' ? groesse * .63 : .25)) return;
      if (Math.abs(s - sandkasten.station) < 1.10 && Math.abs(q - sandkasten.quer) < 1.16) return;
      props.push({ art, position: [x, flaeche?.oberkante(q-beet.quer,s-beet.station) ?? hoehe(x,z), z], skalierung: groesse,
        variante: Math.floor(zufall() * VARIANTEN[art].length), drehung: zufall() * Math.PI * 2 });
    };
    for (let i = 1; i < garten.saum.length; i++) {
      const [s0, q0] = garten.saum[i - 1], [s1, q1] = garten.saum[i];
      const anzahl = Math.ceil(Math.hypot(s1 - s0, q1 - q0) / 1.24);
      for (let j = 0; j < anzahl; j++) {
        const t = (j + .21 + zufall() * .55) / anzahl;
        const s = s0 + (s1 - s0) * t, q = q0 + (q1 - q0) * t;
        if (zufall() > .16) platziere(s + (zufall() - .5) * .82, q, 'busch', .51 + zufall() * .74);
        for (let farn = 0; farn < 2; farn++) {
          platziere(s + (zufall() - .5) * garten.tiefe * 2, q + (zufall() - .5) * 1.58, 'farn', .45 + zufall() * .59);
        }
      }
    }
    if (!flaeche) continue;
    // Am abgebrochenen Spalierende hat ein junger Strauch im Schutz der Latten ausgetrieben.
    if (beet.rankform === 'spalier' || beet.rankform === 'bohnenzelt') {
      const richtung = beet.rankform === 'spalier' ? -1 : 1;
      platziere(beet.station + richtung*beet.breite*.18, beet.quer - beet.laenge*.24, 'busch', .64);
    }
    // Unter den eingefallenen Rankhilfen ziehen Farne in lockeren Nestern nach.
    for (let i = 0; i < 9; i++) {
      const gruppe = i < 5 ? -.29 : .32;
      platziere(beet.station + (zufall() - .45) * beet.breite,
        beet.quer + (gruppe + (zufall() - .5) * .36) * beet.laenge, 'farn', .54 + zufall() * .68);
    }
  }
  return props;
}

/** Ein gestaltetes Gartenrelikt auf der Grünfläche. Die Aufsicht belegt nur die Lage des Gartens. */
export function baueMilbingerSandkasten(
  welt: Weltdaten, hoehe: (x: number, z: number) => number, freihalten?: (x: number, z: number) => boolean,
) {
  if (!istMilbingerRegion(welt)) return undefined;
  const { station, quer, breite, tiefe } = sandkasten;
  const weltXz = (u: number, v: number) => weltpunkt(station + v, quer + u);
  const punkt = (u: number, v: number, y: number): Punkt => {
    const [x, z] = weltXz(u, v);
    return [x, hoehe(x, z) + y, z];
  };
  const u = breite * .5, v = tiefe * .5;
  if ([-u, 0, u].some(a => [-v, 0, v].some(b => freihalten?.(...weltXz(a, b))))) return undefined;
  const sand = new THREE.BufferGeometry();
  const sandPositionen: number[] = [], sandIndices: number[] = [];
  const raster = 12;
  for (let j = 0; j <= raster; j++) for (let i = 0; i <= raster; i++) {
    const x = i / raster * 2 - 1, z = j / raster * 2 - 1;
    const mulde = 1 - Math.max(Math.abs(x), Math.abs(z));
    const hoehenprofil = .082 + .022 * Math.sin(x * 5.9 + z * 3.1) + .017 * Math.cos(z * 9.2 - x * 5.1) - .034 * mulde;
    sandPositionen.push(...punkt(x * (u - .045 + .016 * Math.sin(z * 9)), z * (v - .05), hoehenprofil));
    if (i === raster || j === raster) continue;
    const k = j * (raster + 1) + i;
    sandIndices.push(k, k + 1, k + raster + 1, k + 1, k + raster + 2, k + raster + 1);
  }
  sand.setAttribute('position', new THREE.Float32BufferAttribute(sandPositionen, 3));
  sand.setIndex(sandIndices);
  sand.computeVertexNormals();
  const sandMaterial = new THREE.MeshStandardMaterial({ color: '#a0987d', roughness: .96 });
  verfeinereSandMaterial(sandMaterial);

  const holz = new THREE.BufferGeometry(), positionen: number[] = [], farben: number[] = [], holzUv: number[] = [];
  const strecken = [
    [punkt(-u,-v,.15),punkt(u,-v,.13)],
    [punkt(u,-v,.15),punkt(u,v,.11)],
    [punkt(-u,-v,.15),punkt(-u,v*.23,.08)],
    [punkt(-u*.88,v*.93,.065),punkt(-u*.39,v*1.12,.04)],
    [punkt(-u*.21,v*.92,.095),punkt(u,v,.15)],
  ] as const;
  strecken.forEach(([a,b], i) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
    baueBruchholz((p, q, r, farbe) => {
      for (const [x,y,z] of [p,q,r]) {
        positionen.push(x,y,z);
        farben.push(farbe.r, farbe.g, farbe.b);
        holzUv.push(((x-a[0])*dx + (z-a[2])*dz) / l + i * 1.93,
          ((x-a[0])*dz - (z-a[2])*dx) / l + y-a[1]);
      }
    }, a, b, .12, .18, 347660 + i * 37, true, i >= 2);
  });
  holz.setAttribute('position', new THREE.Float32BufferAttribute(positionen, 3));
  holz.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  holz.setAttribute('uv', new THREE.Float32BufferAttribute(holzUv, 2));
  holz.computeVertexNormals();
  const holzMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  holzMaterial.onBeforeCompile = shader => {
    const varying = 'varying vec2 vSandholz;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSandholz = uv;');
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float sandholzFaser = sin(173.0 * vSandholz.y + 2.1 * sin(7.2*vSandholz.x + 17.0 * vSandholz.y));
      float sandholzPoren = smoothstep(.6, .94, sin(vSandholz.y*361.0+sin(vSandholz.x*21.7)*1.09));
      diffuseColor.rgb *= .91 + .085 * sandholzFaser - .10 * sandholzPoren;
    `);
  };
  const sandMesh = new THREE.Mesh(sand, sandMaterial), holzMesh = new THREE.Mesh(holz, holzMaterial);
  sandMesh.receiveShadow = holzMesh.receiveShadow = holzMesh.castShadow = true;
  const gruppe = new THREE.Group();
  gruppe.name = 'Milbinger-Sandkasten';
  gruppe.add(sandMesh, holzMesh);
  return { gruppe, entsorge() { sand.dispose(); holz.dispose(); sandMaterial.dispose(); holzMaterial.dispose(); } };
}

/** Ampferrosetten und altes Falllaub im Windschatten der eingefallenen Einfassung.
 * Gemeinsame Geometrie mit dem Beet. Wurzel und abgestorbene Blätter folgen der echten Erdoberfläche. */
function beetsaum(garten: Garten, oberkante: (u: number, v: number) => number,
  dreieck: (a: Punkt, b: Punkt, c: Punkt, ton: THREE.Color) => void) {
  const { station, quer, laenge, breite, rankform } = garten.beet;
  const zufall = mulberry(28516 + garten.haus);
  const beetpunkt = (u: number, v: number, y: number): Punkt => {
    const [x, z] = weltpunkt(station + v, quer + u);
    return [x, oberkante(u, v) + y, z];
  };
  const frisch = new THREE.Color('#87904d'), schatten = new THREE.Color('#45532e');
  const trocken = new THREE.Color('#9c7847'), blattmulm = new THREE.Color('#625038');
  const halbeBreite = breite / 2;
  const seite = rankform === 'bohnenzelt' || rankform === 'umgestuerzt' ? 1 : -1;
  // Ein Bestand aus älteren Mutterpflanzen, Jungpflanzen und einer lückigen Ausläuferfront.
  const herde = rankform === 'spalier' ? 4 : rankform === 'stumpf' ? 2 : 3;
  for (let herd = 0; herd < herde; herd++) {
    const entlang = (-.34 + .63 * herd / (herde - 1)) * laenge;
    const querversatz = seite * (.21 + .50 * zufall()) * halbeBreite;
    for (let kind = 0; kind < 4; kind++) {
      const u = entlang + (zufall()-.5)*.88;
      const v = THREE.MathUtils.clamp(querversatz + (zufall()-.5)*.7, .30-halbeBreite, halbeBreite-.30);
      const wurzel = beetpunkt(u, v, -.012);
      const mass = kind === 0 ? .48 + .16*zufall() : .18 + .23*zufall();
      const drehung = 2*Math.PI*zufall();
      const zahl = kind === 0 ? 8 : 5;
      for (let j = 0; j < zahl; j++) {
        const winkel = drehung + 2.40*j, cos = Math.cos(winkel), sin = Math.sin(winkel);
        const lang = mass*(.72 + .43*zufall());
        const hoch = lang*(.35 + .42*zufall()), haken = (zufall()-.5)*.20;
        const blattpunkt = (t: number, b: number, knick: number): Punkt => {
          const bogen = Math.sin(Math.PI*t);
          const q = lang*(b + haken*t*t);
          return [wurzel[0]+(cos*lang*t-sin*q),
            wurzel[1]+hoch*(bogen*.64+t*.40)+knick*lang,
            wurzel[2]+(sin*lang*t+cos*q)];
        };
        const farbe = schatten.clone().lerp(frisch,.24+.64*zufall());
        if (j === 0) farbe.lerp(trocken,.47);
        const a = blattpunkt(.22,0,0), mitte = blattpunkt(.6,0,0), ende = blattpunkt(1,0,-.055);
        const l = blattpunkt(.44,-.15,.05), r = blattpunkt(.52,.14,.067);
        const l2 = blattpunkt(.73,-.10,.02), r2 = blattpunkt(.80,.084,.04);
        dreieck(wurzel, l, a, farbe); dreieck(wurzel, a, r, farbe);
        dreieck(a,l,mitte,farbe); dreieck(mitte,l,l2,farbe); dreieck(mitte,l2,ende,farbe);
        const hell = farbe.clone().multiplyScalar(1.13);
        dreieck(a,mitte,r,hell); dreieck(mitte,r2,r,hell); dreieck(mitte,ende,r2,hell);
      }
    }
  }
  // Der Wind fängt auf einer Brettseite Laub; um die Lücken nimmt die Menge ab.
  for (let n = 0; n < 72; n++) {
    const u = (zufall()-.5)*laenge*.93;
    const v = seite*(halbeBreite-.07-.38*zufall()**2);
    const dreh = 2*Math.PI*zufall(), cos = Math.cos(dreh), sin = Math.sin(dreh);
    const lang = .067 + .082*zufall();
    const blatt = (t: number, b: number, y: number) => beetpunkt(u+lang*(cos*t-sin*b),v+lang*(sin*t+cos*b),y);
    const spitze = blatt(1,0,.022), mitte = blatt(.45,0,.018), fuss = blatt(0,0,.009);
    const l = blatt(.42,-.30,.026), r = blatt(.52,.31,.029);
    const ton = blattmulm.clone().lerp(trocken,zufall()*.87);
    dreieck(fuss,l,mitte,ton); dreieck(fuss,mitte,r,ton);
    dreieck(mitte,l,spitze,ton); dreieck(mitte,spitze,r,ton);
  }
}

/** Ehemalige Nutzbeete. Ein gemeinsamer statischer Puffer für die vier Parzellen. */
export function baueMilbingerBeete(welt: Weltdaten, hoehe: (x: number, z: number) => number,
  freihalten?: (x: number, z: number) => boolean, lod2?: readonly (Weltdaten['gebaeude'][number]['lod2'] | null)[],
  lauberdeScan?: { value: THREE.Texture }) {
  if (!istMilbingerRegion(welt)) return undefined;
  const frei = gartenFreiraum(welt, freihalten, lod2);
  const positionen: number[] = [], farben: number[] = [];
  const erdanteile: number[] = [], trittDreiecke: number[] = [];
  let erde = 0;
  const dreieck = (a: Punkt, b: Punkt, c: Punkt, ton: THREE.Color) => {
    if (erde === 1) trittDreiecke.push(...a,...b,...c);
    for (const p of [a,b,c]) { positionen.push(...p); farben.push(ton.r, ton.g, ton.b); erdanteile.push(erde); }
  };
  const substrat = new THREE.Color('#675744'), lauberde = new THREE.Color('#3b3128');
  const trieblauf = new THREE.Color('#534e32');
  const blaetter = ['#455932','#58603a','#727248','#555c36','#807044'].map(t => new THREE.Color(t));
  for (const garten of inhalt.gaerten) {
    const { station, quer, laenge, breite, rankhoehe, rankform } = garten.beet;
    const h = laenge * .5, w = breite * .5;
    const zufall = mulberry(81500 + garten.haus);
    const punkt = (u: number, v: number, y: number): Punkt => {
      const [x,z] = weltpunkt(station + v, quer + u);
      return [x, hoehe(x,z) + y, z];
    };
    if (!beetIstFrei(garten.beet,frei)) continue;

    // Niedrige Dämme ehemaliger Pflanzreihen: abgesackte Ränder gehen in den Boden über.
    const {raster,segmente,reihen,oberkante} = beetflaeche(garten,hoehe);
    erde = 1;
    for (let i=0;i<segmente;i++) for (let j=0;j<reihen;j++) {
      const a=raster[i][j], b=raster[i+1][j], c=raster[i+1][j+1], d=raster[i][j+1];
      const ton = substrat.clone().lerp(lauberde, .2 + .54*zufall());
      dreieck(a,b,c,ton); dreieck(a,c,d,ton);
    }
    erde = 0;
    const grauholz = new THREE.Color('#9b927b'), stockfleck = new THREE.Color('#485239');
    const holz = (a: Punkt,b: Punkt,brett: number,dicke: number,bruch = false) => {
      const saat = Math.floor(zufall()*1e7);
      const fuss = hoehe(a[0],a[2]), ende = hoehe(b[0],b[2]);
      const dx = b[0]-a[0], dz = b[2]-a[2], laenge2 = Math.max(.0001, dx*dx+dz*dz);
      // Die breite exponierte Oberkante vergraut; die Feuchte folgt dem Geländeverlauf unter dem Brett.
      baueBruchholz((p,q,r,ton) => {
        const x=(p[0]+q[0]+r[0])/3, z=(p[2]+q[2]+r[2])/3;
        const t=THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[2])*dz)/laenge2,0,1);
        const lage=(p[1]+q[1]+r[1])/3 - THREE.MathUtils.lerp(fuss,ende,t);
        const wetter=THREE.MathUtils.smoothstep(lage,.045,.18);
        const nest=.5+.36*Math.sin(.93*x+1.81*z)+.14*Math.sin(4.83*x-2.35*z);
        const farbe=ton.clone().lerp(stockfleck,(1-wetter)*.58*nest)
          .lerp(grauholz,wetter*(.12+.23*nest));
        dreieck(p,q,r,farbe);
      }, a,b,brett,dicke,saat,true,bruch);
    };
    // Fehlende Brettstücke, eingesunkene Stirnbretter, der Rahmen ist an einer Seite aufgesprungen.
    for (const seite of [-1,1]) {
      const knick = (zufall()-.58)*h, luecke = .14 + zufall()*.54;
      holz(punkt(-h,seite*w,.105), punkt(knick,seite*w+.06,.093), .085,.195);
      holz(punkt(knick+luecke,seite*(w+.09),.047), punkt(h,seite*w,.10), .085,.16,true);
    }
    holz(punkt(-h,-w,.095),punkt(-h,w,.074),.085,.18);
    holz(punkt(h,-w,.07),punkt(h+.12,w*.28,.035),.082,.15,true);
    // Brombeerbögen wurzeln in einer geöffneten Seite der Umrandung, einige Spitzen
    // erreichen den Boden wieder. Die gegenüberliegende Hälfte bleibt als Beet lesbar.
    const wuchs = mulberry(52400+garten.haus);
    const anzahl = rankform === 'spalier' ? 18 : rankform === 'bohnenzelt' ? 13 : 9;
    const wuchsseite = rankform === 'umgestuerzt' || rankform === 'bohnenzelt' ? 1 : -1;
    const gruengrau = new THREE.Color('#4c6037'), frisch = new THREE.Color('#738149');
    const rute = new THREE.Color('#61533c');
    erde = -1;
    for (let n=0; n<anzahl; n++) {
      const u0 = (-.68 + .74*wuchs()) * h, v0 = wuchsseite * (.14 + .46*wuchs()) * w;
      const u1 = u0 + (.25 + .62*wuchs()) * (wuchs() < .42 ? -1 : 1);
      const v1 = n%4===0 ? wuchsseite*(w+.24) : v0 + (.5-wuchs())*.84;
      const luft = (n%4===0 ? .48 : .22) + .37*wuchs();
      const fase = wuchs()*Math.PI*2;
      const basis = (u:number,v:number,hoch:number):Punkt => {
        const [x,z] = weltpunkt(station+v,quer+u);
        return [x,oberkante(u,v)+hoch,z];
      };
      let alt = basis(u0,v0,-.014);
      for (let j=1; j<=8; j++) {
        const t=j/8, bogen=Math.sin(t*Math.PI);
        const u=u0+(u1-u0)*t+.09*bogen*Math.sin(3*t+fase), v=v0+(v1-v0)*t;
        const hoch=luft*bogen + (n%4===0 ? .015 : .24)*t;
        const ansatz=basis(u,v,hoch);
        const seite=(p:Punkt):Punkt=>[p[0]+.009,p[1],p[2]+.004];
        dreieck(alt,seite(alt),ansatz,rute); dreieck(seite(alt),seite(ansatz),ansatz,rute);
        alt=ansatz;
        // Dreizähliges Sammelblatt: zentrale Rippe und zwei seitlich gefaltete Fiedern.
        const winkel=fase+j*2.40, laengeBlatt=(.085+.075*wuchs())*(1-.25*t);
        const farbe=gruengrau.clone().lerp(frisch,.18+.71*wuchs());
        for (const richtung of [-1,0,1]) {
          const d=winkel+.92*richtung, l=laengeBlatt*(richtung===0?1:.76);
          const c=Math.cos(d), st=Math.sin(d);
          const blatt=(entlang:number, querblatt:number, y:number):Punkt =>
            [ansatz[0]+l*(c*entlang-st*querblatt),ansatz[1]+l*y,ansatz[2]+l*(st*entlang+c*querblatt)];
          const fuss=blatt(.08,0,.02), links=blatt(.54,-.27,.07), mitte=blatt(.52,0,.19);
          const rechts=blatt(.55,.28,-.05), spitze=blatt(1,0,-.19);
          dreieck(fuss,links,mitte,farbe); dreieck(links,spitze,mitte,farbe);
          dreieck(fuss,mitte,rechts,farbe); dreieck(mitte,spitze,rechts,farbe);
        }
      }
    }
    beetsaum(garten,oberkante,dreieck);
    erde = 0;
    if (rankform === 'stumpf') {
      // Nur zwei abgescherte Weidenstummel ragen zwischen den Farnnestern hervor.
      holz(punkt(-.7*h,.44*w,-.05),punkt(-.7*h+.08,.44*w,.28),.083,.098,true);
      holz(punkt(.4*h,.49*w,-.06),punkt(.4*h-.03,.49*w,.15),.074,.081,true);
      continue;
    }
    if (rankform === 'umgestuerzt') {
      // Der alte Lattenrahmen liegt schräg im Beet, an einem Ende auf der Einfassung.
      for (const v of [-.62*w,.56*w])
        holz(punkt(-.85*h,v,.108),punkt(.63*h,v+.23,.255),.054,.064);
      for (const anteil of [-.69,.04,.39]) {
        const u=anteil*h, y=.15 + .075*anteil;
        holz(punkt(u,-.75*w+.12,y),punkt(u+.11,.67*w+.12,y+.056),.042,.048);
      }
      continue;
    }
    // Drei stehengebliebene Stangen mit gekipptem Querholz und einem abgerissenen Feld.
    const pfosten = [-.78,-.07,.74].map((anteil, i) => {
      const u=anteil*h, v=rankform === 'bohnenzelt' ? 0 : w*.71;
      const neigung=(i===2?.31:.10)*(zufall()+.4), kopf=rankhoehe*(i===2?.64:1-.12*zufall());
      const oben = punkt(u+neigung,v-.08,kopf);
      if (rankform === 'bohnenzelt') {
        holz(punkt(u-.09,-.77*w,-.04),oben,.051,.062);
        holz(punkt(u+.13,.8*w,-.04),oben,.046,.059);
      } else holz(punkt(u,v,-.035),oben,.062,.072);
      return {u,v,neigung,kopf};
    });
    for (let i=0;i<2;i++) {
      const a=pfosten[i], b=pfosten[i+1];
      for (const band of (rankform === 'bohnenzelt' ? [.93] : i===0?[.4,.83]:[.56])) {
        holz(punkt(a.u+a.neigung*band,a.v-.06,a.kopf*band),
          punkt(b.u+b.neigung*band,b.v-.06,b.kopf*band-.045),.042,.041);
      }
    }
    // Hängende Triebe mit gefalteten, gegenständigen Blättern, ungleich dicht je Rankfeld.
    for (let n=0; n<17; n++) {
      const a=pfosten[n%2], b=pfosten[n%2+1];
      const t=zufall(), u=THREE.MathUtils.lerp(a.u+a.neigung,b.u+b.neigung,t);
      const v=a.v-.08, y=THREE.MathUtils.lerp(a.kopf,b.kopf,t)*(rankform === 'bohnenzelt' ? .93 : n%2===0?.83:.56)-.03*t;
      const lang=Math.min(y-.08,.27+zufall()*.94), phase=zufall()*6.28;
      let alt=punkt(u,v,y);
      for (let j=1;j<=7;j++) {
        const f=j/7, x=u+f*(.19*Math.sin(f*3+phase)), z=v-.09*f-.09*Math.sin(f*4+phase);
        const ansatz=punkt(x,z,y-f*lang);
        const breit: Punkt=[.009,0,.004];
        const rand=(p:Punkt):Punkt=>[p[0]+breit[0],p[1],p[2]+breit[2]];
        dreieck(alt,rand(alt),ansatz,trieblauf); dreieck(rand(alt),rand(ansatz),ansatz,trieblauf);
        alt=ansatz;
        const seite=j%2===0?1:-1, groesse=(.10+.07*zufall())*(1-.28*f), ton=blaetter[Math.floor(zufall()*blaetter.length)];
        const l=punkt(x+seite*groesse*.35,z-.067,y-f*lang+.013);
        const r=punkt(x+seite*groesse*.47,z+.035,y-f*lang-.016);
        const m=punkt(x+seite*groesse*.57,z-.015,y-f*lang+.02);
        const spitze=punkt(x+seite*groesse,z-.033,y-f*lang-.055);
        dreieck(ansatz,l,m,ton); dreieck(l,spitze,m,ton); dreieck(ansatz,m,r,ton); dreieck(m,spitze,r,ton);
      }
    }
  }
  if (!positionen.length) return undefined;
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position',new THREE.Float32BufferAttribute(positionen,3));
  geometrie.setAttribute('color',new THREE.Float32BufferAttribute(farben,3));
  geometrie.setAttribute('erde',new THREE.Float32BufferAttribute(erdanteile,1));
  geometrie.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .98 });
  if (lauberdeScan) material.onBeforeCompile = shader => {
    shader.uniforms.uBeeterde = lauberdeScan;
    shader.vertexShader = 'attribute float erde; varying vec3 vBeet;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vBeet=vec3(position.xz*.74,erde);');
    shader.fragmentShader = 'uniform sampler2D uBeeterde; varying vec3 vBeet;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n if (vBeet.z > .5) diffuseColor.rgb *= 2.0 * texture2D(uBeeterde,vBeet.xy).rgb;');
  };
  const mesh = new THREE.Mesh(geometrie,material);
  mesh.name='Milbinger-Nutzbeete';
  mesh.receiveShadow=true;
  const trittboden = new THREE.BufferGeometry();
  trittboden.setAttribute('position',new THREE.Float32BufferAttribute(trittDreiecke,3));
  return {mesh,trittboden,entsorge() { trittboden.dispose(); geometrie.dispose(); material.dispose(); }};
}
