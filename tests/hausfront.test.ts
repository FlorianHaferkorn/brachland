/** D297: Raumkoordinaten nur auf Scheiben; Haus und Garten bleiben gemeinsam renderbar. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Weltdaten } from '../src/world/osm.js';
import type { Aufsatzboden } from '../src/world/terrain.js';

Object.defineProperty(globalThis, 'location', { value: { search: '?dorfheute=0&hausfront=1&bau=1' }, configurable: true });
const { baueGebaeude } = await import('../src/world/terrain.js');
const { baueGartenKachel } = await import('../src/world/baender.js');
const { baueHoehenfeld, baueKachelraster, baueKachelGeometrie, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { hausfrontPflegeTest } = await import('../src/world/props.js');
let ok = 0, fehler = 0;
function pruefe(name: string, gut: boolean, info = '') {
  console.log('  ' + (gut ? '✓' : '✗') + ' ' + name + ' ' + info); gut ? ok++ : fehler++;
}
const boden: Aufsatzboden = { breiteMeter: 1000, tiefeMeter: 1000, hoeheAn: () => 0, tiefsteFlaeche: () => 0 };
const welt: Weltdaten = { bbox: [0, 0, 1, 1], aufloesung: 2, hoehen: [[0, 0], [0, 0]], hoeheMin: 0, hoeheMax: 0,
  biome: [['wiese', 'wiese'], ['wiese', 'wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: 'Testfixture' };
const material = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
const strahl = new THREE.Raycaster();
for (const grad of [0, 37]) {
  const prefix = grad + '°: ';
  const a = grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const punkte: [number, number][] = ([[-6, -4], [6, -4], [6, 4], [-6, 4], [-6, -4]] as [number, number][]).map(([u, v]) =>
    [0.5 - (200 + u * s + v * c) / 1000, 0.5 + (200 + u * c - v * s) / 1000]);
  const haus: Weltdaten['gebaeude'][number] = { punkte, ebenen: 2, art: 'house',
    fassade: { fensterachsen: { traufe: 3, giebel: 2 }, laube: 'keine', hochlaube: false,
      putz: '#ddddcc', holz: '#665544', laeden: '#335533', malerei: null, stufe: 0 } };
  const g = baueGebaeude(welt, boden, [haus], [[200, 200]])!;
  pruefe(prefix + 'Haus erzeugt', !!g);
  if (!g) continue;
  const p = g.getAttribute('position'), uv = g.getAttribute('raumUv'), r = g.getAttribute('rolle'), glut = g.getAttribute('glut');
  pruefe(prefix + 'Raumkoordinaten an jeder Ecke', !!uv && uv.itemSize === 3 && uv.count === p.count);
  if (!uv) { g.dispose(); continue; }
  let andereNull = true, glutNurGlas = true, endlich = true;
  for (let i = 0; i < p.count; i++) {
    if (r.getX(i) !== 5 && (uv.getX(i) !== 0 || uv.getY(i) !== 0 || uv.getZ(i) !== 0)) andereNull = false;
    if (r.getX(i) !== 5 && glut.getX(i) !== 0) glutNurGlas = false;
    if (![uv.getX(i), uv.getY(i), uv.getZ(i)].every(Number.isFinite)) endlich = false;
  }
  pruefe(prefix + 'Andere Bauteile ohne Raumdaten', andereNull);
  pruefe(prefix + 'Fensterglut nur auf Glas', glutNurGlas);
  pruefe(prefix + 'Raumdaten endlich', endlich);
  const mesh = new THREE.Mesh(g, material); mesh.updateMatrixWorld();
  let scheiben = 0, gueltigeScheiben = 0, freieVorhaenge = 0, obereScheiben = 0;
  const seeds = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    if (r.getX(i) !== 5) continue;
    scheiben++;
    const seed = uv.getZ(i); seeds.add(seed);
    const ecken = new Set<string>();
    let gut = i + 5 < p.count && seed >= 0 && seed < 1;
    for (let j = 0; j < 6 && i + j < p.count; j++) {
      const u = uv.getX(i + j), v = uv.getY(i + j);
      gut &&= r.getX(i + j) === 5 && Math.abs(uv.getZ(i + j) - seed) < 1e-7
        && (Math.abs(u) < 1e-5 || Math.abs(u - 1) < 1e-5)
        && (Math.abs(v) < 1e-5 || Math.abs(v - 1) < 1e-5);
      ecken.add(Math.round(u) + ',' + Math.round(v));
    }
    if (gut && ecken.size === 4) gueltigeScheiben++;
    // Im OG muss ein Strahl durchs obere, seitliche Scheibenviertel Glas treffen.
    // Ein verbliebenes opakes Vorhangquad läge 3 mm davor. Keine Farbprüfung.
    const mitte = new THREE.Vector3();
    for (let j = 0; j < 6; j++) mitte.add(new THREE.Vector3().fromBufferAttribute(p, i + j));
    mitte.multiplyScalar(1 / 6);
    if (mitte.y > 4) {
      obereScheiben++;
      const normal = new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), i).normalize();
      const rechts = new THREE.Vector3(normal.z, 0, -normal.x);
      const ziel = mitte.clone().addScaledVector(rechts, -0.9 * 0.25).add(new THREE.Vector3(0, 1.15 * 0.35, 0));
      strahl.set(ziel.clone().addScaledVector(normal, 0.5), normal.clone().negate());
      const treffer = strahl.intersectObject(mesh, false)[0];
      if (treffer && r.getX(treffer.face!.a) === 5 && Math.abs(treffer.distance - 0.5) < 1e-4) freieVorhaenge++;
    }
    i += 5;
  }
  pruefe(prefix + 'Zwei UV-Dreiecke und konstanter Seed je Fenster', scheiben === 20 && gueltigeScheiben === scheiben, gueltigeScheiben + '/' + scheiben);
  pruefe(prefix + 'Räume zwischen Fenstern verschieden', seeds.size > 10, String(seeds.size));
  pruefe(prefix + 'Kein opaker Vorhang vor oberen Scheiben', obereScheiben === 10 && freieVorhaenge === obereScheiben, freieVorhaenge + '/' + obereScheiben);
  const wieder = baueGebaeude(welt, boden, [haus], [[200, 200]])!;
  const wiederUv = wieder.getAttribute('raumUv');
  pruefe(prefix + 'Raumkoordinaten beim Neubau deterministisch', wiederUv.count === uv.count && Array.from(uv.array).every((wert, i) => wert === wiederUv.array[i]));
  wieder.dispose();

  const feld = baueHoehenfeld(welt);
  const satz = { wege: new Map(), baeche: new Map(), faelle: new Map(), teiche: new Map(), gebaeude: new Map(),
    gaerten: new Map([['0:0', [{ ecken: [[180, 180], [190, 180], [190, 188], [180, 188]] as [number, number][], achse: 0 }]]]) };
  const garten = baueGartenKachel(feld, satz, { ix: 0, iz: 0, mitte: [185, 184], radius: 10 }, 0)!;
  pruefe(prefix + 'Garten erzeugt', !!garten);
  if (garten) {
    const gUv = garten.getAttribute('raumUv');
    pruefe(prefix + 'Garten mit vollständigen neutralen Raumdaten', !!gUv && gUv.count === garten.getAttribute('position').count && gUv.itemSize === 3 && Array.from(gUv.array).every(w => w === 0));
    const zusammen = mergeGeometries([g, garten]);
    pruefe(prefix + 'Haus und Garten zusammenführbar', !!zusammen && zusammen.getAttribute('raumUv').count === p.count + garten.getAttribute('position').count);
    zusammen?.dispose(); garten.dispose();
  }
  g.dispose();
}
// Pflegezone um ein bekanntes Rechteck (x=200…212, z=200…208).
// Die Punkte prüfen reale senkrechte und euklidische Eckabstände, kein Nachbau
// der Raster-/Segmentimplementierung in props.ts.
const pflegeWelt: Weltdaten = { ...welt,
  biome: [['siedlung', 'siedlung'], ['siedlung', 'siedlung']],
  gebaeude: [{ art: 'house', ebenen: 2, punkte: [[200, 200], [212, 200], [212, 208], [200, 208], [200, 200]]
    .map(([x, z]) => [0.5 - z / 1000, 0.5 + x / 1000] as [number, number]) }] };
const pflege = hausfrontPflegeTest(pflegeWelt, boden);
pruefe('Pflegezone: 1 m neben gerader Hauskante', pflege(199, 204));
pruefe('Pflegezone: 2 m neben Hauskante bleibt Bewuchs', !pflege(198, 204));
pruefe('Pflegezone: 1,2/1,2 m neben Ecke außerhalb (Abstand 1,697 m)', !pflege(198.8, 198.8));
pruefe('Pflegezone: 1/1 m neben Ecke innerhalb (Abstand 1,414 m)', pflege(199, 199));
pruefe('Pflegezone: 1,59 m neben Kante innerhalb', pflege(198.41, 204));
pruefe('Pflegezone: 1,61 m neben Kante außerhalb', !pflege(198.39, 204));
const waldPflege = hausfrontPflegeTest({ ...pflegeWelt, biome: [['wald', 'wald'], ['wald', 'wald']] }, boden);
pruefe('Pflegezone: gleicher Abstand im Wald bleibt unberührt', !waldPflege(199, 204));
// Ohne Milbinger-Ortsparameter baut der normale Häuserlader alle drei Quellkörper.
const { readFileSync } = await import('node:fs');
const { entpackeWelt } = await import('../src/world/osm.js');
const oental = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const lod = JSON.parse(readFileSync('public/world/oental-lod2.json', 'utf8'))[506];
const [sued, west, nord, ost] = oental.bbox;
const profilBoden: Aufsatzboden = { ...boden, breiteMeter: (ost-west)*111320*Math.cos((nord+sued)*Math.PI/360), tiefeMeter: (nord-sued)*111320 };
const profil = baueGebaeude(oental, profilBoden, [{ ...oental.gebaeude[506], lod2: lod }]);
if (!profil) throw new Error('Haus 506 lieferte keine Geometrie');
profil.computeBoundingBox();
pruefe('Haus 506: Nebendach reicht bis zur vermessenen Grundstücksseite', profil.boundingBox!.min.z < 377);
pruefe('Haus 506: Firstdeckel sitzt höchstens 10 cm über dem LoD2-First', Math.abs(profil.boundingBox!.max.y - lod.koerper[0].f) <= .10);
const profilMesh = new THREE.Mesh(profil, material);
const norm = new THREE.Vector3(-.882, 0, .472).normalize();
const abstand = (y: number) => {
  strahl.set(new THREE.Vector3(1364.78, y, 407.28).addScaledVector(norm, 3), norm.clone().negate());
  return strahl.intersectObject(profilMesh)[0]?.distance ?? Infinity;
};
pruefe('Haus 506: zurückliegende Eingangstür über der Schwelle', abstand(1.2) > 3.09 && abstand(1.2) < 3.20);
pruefe('Haus 506: Vordach schützt den Eingang über Kopfhöhe', abstand(2.48) < 2.12);
const { baueHausabfluss, abflussGrasmaske, abflussRelief, baueRohrkolk } = await import('../src/world/hausabfluss.js');
const { baueLoD2Dach } = await import('../src/world/lod2dach.js');
const vec = (p: [number, number, number]) => new THREE.Vector3(...p);
const ring: THREE.Vector3[] = [];
let kiesBeruehrtBoden = true, kiesflaechen = 0;
baueHausabfluss((a,b,c,d) => {
  if (Math.max(a[1], b[1], c[1], d[1]) < .1) {
    kiesflaechen++;
    kiesBeruehrtBoden &&= a[1] > 0 && b[1] < 0 && c[1] < 0 && d[1] < 0;
  } else if (ring.length < 6) {
    ring.push(vec(a[1] > c[1] ? a : c));
  }
}, 0, () => 0);
const muendung = ring.reduce((summe,p) => summe.add(p), new THREE.Vector3()).multiplyScalar(1 / ring.length);
let spalt = Infinity;
baueLoD2Dach(lod.koerper[0], (lat,lon) => [((lon-west)/(ost-west)-.5)*profilBoden.breiteMeter,
  ((nord-lat)/(nord-sued)-.5)*profilBoden.tiefeMeter], 0, lod.koerper[0].t, (a,b,c,rolle) => {
    if (rolle === 'rinne') spalt = Math.min(spalt, new THREE.Triangle(vec(a),vec(b),vec(c))
      .closestPointToPoint(muendung, new THREE.Vector3()).distanceTo(muendung));
  }, lod.koerper.slice(1).map((k: { grundriss: [number,number][] }) => k.grundriss));
// Der Nebenbau muss den Rinnenabriss auch im normalen Hausmesh behalten.
const { baueTraufspur } = await import('../src/world/traufspur.js');
const { milbingerNebenbauTraufspur } = await import('../src/world/milbingersubstanz.js');
const eckenschluessel = (x: number, y: number, z: number) => [x,y,z].map(Math.fround).join(',');
const pos = profil.getAttribute('position');
const gebaut = new Set(Array.from({ length: pos.count }, (_, i) => eckenschluessel(pos.getX(i), pos.getY(i), pos.getZ(i))));
let ersetzteRinnen = 0, spurecken = 0, fehlendeEcken = 0;
const koerper = lod.koerper[1];
baueLoD2Dach(koerper, (lat,lon) => [((lon-west)/(ost-west)-.5)*profilBoden.breiteMeter,
  ((nord-lat)/(nord-sued)-.5)*profilBoden.tiefeMeter], 0, koerper.t, () => {},
  [lod.koerper[0].grundriss, lod.koerper[2].grundriss], undefined, (a,b,n,tiefe,absenkung) => {
    const [x,z] = milbingerNebenbauTraufspur.kantenmitte;
    if (Math.hypot((a[0]+b[0])/2-x, (a[2]+b[2])/2-z) > .75) return false;
    ersetzteRinnen++;
    baueTraufspur((p,q,r,s) => {
      for (const ecke of [p,q,r,s]) {
        spurecken++;
        if (!gebaut.has(eckenschluessel(...ecke))) fehlendeEcken++;
      }
    }, a,b,n,milbingerNebenbauTraufspur.saat,profilBoden.hoeheAn,tiefe,absenkung);
    return true;
  });
pruefe('Haus 506: beschädigte Nebenbau-Traufe an genau einer vermessenen Dachkante im Spielmesh',
  ersetzteRinnen === 1 && spurecken > 0 && fehlendeEcken === 0, `${fehlendeEcken}/${spurecken} Ecken fehlen`);
const spurUv = profil.getAttribute('raumUv');
let markierteWaende = 0, falscheRollen = 0;
for (let i = 0; i < spurUv.count; i++) {
  if (spurUv.getZ(i) !== 4) continue;
  markierteWaende++;
  if (profil.getAttribute('rolle').getX(i) !== 0) falscheRollen++;
}
pruefe('Nebenbau: Feuchte sitzt auf vorhandenem Putz', markierteWaende > 0 && falscheRollen === 0,
  markierteWaende/3 + ' Putzdreiecke');
pruefe('Haus 506: Regenrohr mündet in die amtlich abgeleitete Dachrinne', spalt < .025, spalt.toFixed(3) + ' m');
pruefe('Haus 506: Kies der Ausspülung sitzt im Boden', kiesflaechen > 0 && kiesBeruehrtBoden);
// Unabhängige Strahlen gegen das tatsächliche Kachelnetz: Mulde, Gerinne,
// Schwemmfächer und unberührter Rand liefern genau die Höhe der Sohle.
const grundfeld = baueHoehenfeld(oental, undefined, undefined,
  JSON.parse(readFileSync('content/regions/oental.json', 'utf8')).nahhoehen);
const gerinnefeld = { ...grundfeld, feinrelief: abflussRelief };
const testorte = [[1366.64,409.11], [1365.10,411.07], [1363.24,414.31],
  [1360.98,418.03], [1360.28,419.15], [1359.84,419.51], [1364.7,417.6]];
const kacheln = baueKachelraster(gerinnefeld).filter(k=>testorte.some(([x,z])=>
  Math.abs(k.mitte[0]-x)<32 && Math.abs(k.mitte[1]-z)<32));
for (const indexiert of [false,true]) {
  const netze = kacheln.map(k => new THREE.Mesh(baueKachelGeometrie(gerinnefeld,k,0,undefined,indexiert),material));
  const spalte = testorte.map(([x,z])=>{
    strahl.set(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));
    const bodenpunkt=strahl.intersectObjects(netze)[0];
    return bodenpunkt ? Math.abs(bodenpunkt.point.y-hoeheAufFlaeche(gerinnefeld,x,z)) : Infinity;
  });
  pruefe('Gerinne 506: Sohle am gezeichneten Boden ('+(indexiert?'indiziert':'flach')+')',
    Math.max(...spalte)<.0001, (Math.max(...spalte)*1000).toFixed(3)+' mm');
  netze.forEach(n=>n.geometry.dispose());
}
const bodenDelta = testorte.map(([x,z])=>hoeheAufFlaeche(gerinnefeld,x,z)-hoeheAufFlaeche(grundfeld,x,z));
pruefe('Gerinne 506: Auskolkung, Erosion und Ablagerung im Auslauf, trockener Rand unberührt',
  bodenDelta[0]<-.10 && bodenDelta[1]<-.05 && bodenDelta[2]<-.05 && bodenDelta[5]>.005 && bodenDelta[6]===0,
  bodenDelta.map(v=>Math.round(1000*v)).join('/')+' mm');
const kolk=baueRohrkolk((x,z)=>hoeheAufFlaeche(gerinnefeld,x,z));
pruefe('Gerinne 506: geneigte Fläche ohne Senke sammelt kein Wasser', baueRohrkolk((x,z)=>.05*x-.04*z)===undefined);
if (!kolk) throw new Error('Realer Rohrkolk ist trocken');
const kolkPos=kolk.mesh.geometry.getAttribute('position'), kolkTiefe=kolk.mesh.geometry.getAttribute('tiefe');
const istTropfen=kolk.mesh.geometry.getAttribute('tropfen');
let waagerecht=true, tiefsteStelle=0;
for (let i=0;i<kolkPos.count;i++) if (!istTropfen.getX(i)) {
  waagerecht &&= Math.abs(kolkPos.getY(i)-kolk.pegel)<.00001;
  tiefsteStelle=Math.max(tiefsteStelle,kolkTiefe.getX(i));
}
pruefe('Gerinne 506: waagerechter Kolk unter dem Überlauf',waagerecht && tiefsteStelle>.025 && tiefsteStelle<.12,
  'Wassertiefe '+(tiefsteStelle*100).toFixed(1)+' cm');
kolk.entsorge();
const grasmaske = abflussGrasmaske();
pruefe('Haus 506: freier Abfluss am Straßenrand, Bewuchs daneben', grasmaske.enthaelt(1360.05,419.17)
  && !grasmaske.enthaelt(1362.05,419.17));
// Die Freihaltung des gestalterischen Wehrs darf das einzelne Betriebsgebäude weder
// wegfiltern noch die benachbarten OSM-Häuser zurückbringen. Prüfe die Ablauflinie im Spielmesh.
const { schieberhausKoerper } = await import('../src/world/schieberhaus.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const wehrHaus = oental.gebaeude[70], wehrDach = schieberhausKoerper(wehrHaus.punkte);
pruefe('Stauwehr: genau ein echter Grundriss wird durch die Freihaltung übernommen',
  oental.gebaeude.filter(g => schieberhausKoerper(g.punkte)).length === 1 && wehrDach?.dachflaechen.length === 4);
if (!wehrDach) throw new Error('Amtlicher Dachkörper des Schieberhauses fehlt');
const wehr = baueGebaeude(oental, profilBoden, [wehrHaus]);
const leer = baueGebaeude(oental, profilBoden, [oental.gebaeude[69]]);
pruefe('Stauwehr: Gebäude 70 im normalen Kachelmesh, direktes Nachbarhaus weiter frei', !!wehr && !leer);
if (!wehr) throw new Error('Stauwehr-Geometrie fehlt');
const wehrEcken = wehr.getAttribute('position');
const wehrSatz = new Set(Array.from({length:wehrEcken.count}, (_,i)=>
  eckenschluessel(wehrEcken.getX(i),wehrEcken.getY(i),wehrEcken.getZ(i))));
const standort = JSON.parse(readFileSync('content/schieberhaus.json','utf8'));
let wehrKanten = 0, wehrFehlt = 0, wehrTreffer = 0, pfeilerBreite = -Infinity;
baueLoD2Dach(wehrDach,(lat,lon)=>[((lon-west)/(ost-west)-.5)*profilBoden.breiteMeter,
  ((nord-lat)/(nord-sued)-.5)*profilBoden.tiefeMeter],0,wehrDach.t,()=>{},[],undefined,
  (a,b,n,tiefe,absenkung)=>{
    if(n[1]<.6 || Math.hypot(b[0]-a[0],b[2]-a[2])<12) return false;
    wehrKanten++;
    const weltRing=wehrDach.grundriss.slice(2,4).map(([lat,lon])=>[((lon-west)/(ost-west)-.5)*profilBoden.breiteMeter,
      ((nord-lat)/(nord-sued)-.5)*profilBoden.tiefeMeter]);
    const [v,w]=weltRing,wandL=Math.hypot(w[0]-v[0],w[1]-v[1]);
    const f=standort.fassade.ablaufanteil, dx=b[0]-a[0], dz=b[2]-a[2];
    const station=((v[0]+f*(w[0]-v[0])-a[0])*dx+(v[1]+f*(w[1]-v[1])-a[2])*dz)/(dx*dx+dz*dz);
    pfeilerBreite=Math.min(Math.abs(f-.47)*wandL-standort.fassade.torbreite/2,
      Math.min(Math.abs(f-.17),Math.abs(f-.76))*wandL-standort.fassade.fensterbreite/2);
    return baueTraufspur((p,q,r,s)=>{
      for(const e of [p,q,r,s]){
        if(wehrSatz.has(eckenschluessel(...e))) wehrTreffer++;
        else wehrFehlt++;
      }
    },a,b,n,standort.saat,profilBoden.hoeheAn,tiefe,absenkung,undefined,station);
  });
pruefe('Stauwehr: genau eine beschädigte Traufe samt aller Kies- und Feuchteecken im Spielmesh',
  wehrKanten===1 && wehrTreffer>100 && wehrFehlt===0, `${wehrKanten} Kante, ${wehrTreffer} Treffer, ${wehrFehlt} fehlen`);
const wehrKollision = baueKollision([], {...oental,gebaeude:[wehrHaus,oental.gebaeude[69]]},
  profilBoden.breiteMeter,profilBoden.tiefeMeter,[]);
const amtlicherAnbau = [1094.9,855.7] as const;
const [rausX,rausZ]=wehrKollision.schiebeRaus(...amtlicherAnbau);
pruefe('Stauwehr: Kollision verwendet auch die amtliche Auskragung jenseits des OSM-Rings',
  wehrKollision.gebaeude===1 && Math.hypot(rausX-amtlicherAnbau[0],rausZ-amtlicherAnbau[1])>.35);
pruefe('Stauwehr: das im Spielmesh gefundene Regenrohr hat mind. 70 cm Abstand zu Tor und Fenster',
  pfeilerBreite>.7,pfeilerBreite.toFixed(2)+' m');
const wehrUv=wehr.getAttribute('raumUv');
const wehrMarkiert=Array.from({length:wehrUv.count},(_,i)=>i).filter(i=>wehrUv.getZ(i)===4);
pruefe('Stauwehr: die Wand unter dem gebrochenen Einlauf trägt den örtlichen Feuchteverlauf',
  wehrMarkiert.length>0 && wehrMarkiert.every(i=>wehr.getAttribute('rolle').getX(i)===0));
const { wegTest } = await import('../src/world/props.js');
const freiAmTor=wegTest({...oental,wege:[],gebaeude:[wehrHaus]},profilBoden,false);
pruefe('Stauwehr: Tor und Zufahrt bleiben frei von Hochgras, Saum daneben bleibt grün',
  freiAmTor(1088.75,853.41) && freiAmTor(1086.25,857.7) && !freiAmTor(1094.2,856.0));
const { imPolygon }=await import('../src/world/osm.js');
const wehrRing=wehrDach.grundriss.map(([lat,lon]):[number,number]=>[((lon-west)/(ost-west)-.5)*profilBoden.breiteMeter,
  ((nord-lat)/(nord-sued)-.5)*profilBoden.tiefeMeter]);
const staemme=JSON.parse(readFileSync('public/bauten/staemme.json','utf8')).stauwehr as [number,number,number][];
pruefe('Stauwehr: kein Uferstamm durchstößt das Betriebsgebäude',
  !staemme.some(([x,z])=>imPolygon([x,z],wehrRing)));
const { baueBlockwand, baueBetontor } = await import('../src/world/hausbauteil.js');
const holzProbe:number[][] = [];
const fensterprobe = {u0:1.04,u1:1.98,y0:.58,y1:1.52};
let fensterFrei=true;
baueBlockwand((a,b,c,d)=>{
  holzProbe.push(a,b,c,d);
  const x=(a[0]+b[0]+c[0]+d[0])*.25,y=(a[1]+b[1]+c[1]+d[1])*.25;
  if (x>fensterprobe.u0 && x<fensterprobe.u1 && y>fensterprobe.y0 && y<fensterprobe.y1) fensterFrei=false;
},[0,0],[1,0],4.6,.12,2.1,[fensterprobe],new THREE.Color(.4,.3,.2),17);
const ausladung=holzProbe.map(p=>-p[2]);
pruefe('Blockbau: echte wetterseitige Flanken bleiben innerhalb 45 mm und führen bis zur Wandebene zurück',
  Math.max(...ausladung)>.016 && Math.max(...ausladung)<.045 && Math.min(...ausladung)>-.00001 &&
  holzProbe.filter(p=>p[0]===0 || p[0]===4.6).every(p=>Math.abs(p[2])<.00001));
pruefe('Blockbau: jede Balkenlage spart Fenster bis an die gemessene Laibung aus',
  fensterFrei && holzProbe.some(p=>Math.abs(p[0]-fensterprobe.u0)<1e-8 && Math.abs(p[1]-fensterprobe.y1)<1e-8));
const schale=new THREE.Color('#999488'), bruch=new THREE.Color('#978471'), blech=new THREE.Color('#616157');
const torprobe:number[][]=[], lippen:number[]=[], sektionsfront:number[]=[];
baueBetontor((a,b,c,d,farbe)=>{
  for (const p of [a,b,c,d]) {
    torprobe.push(p);
    if (farbe===bruch && p[2]===0 && p[1]<2.3) lippen.push(Math.abs(p[0])-1.3);
    if (farbe===blech) sektionsfront.push(p[2]);
  }
},[0,0],[1,0],0,1.30,0,2.3,.49,.79,schale,bruch,blech);
pruefe('Fertiggarage: ausgebrochene Stirnkante und zurückliegendes Stahltor innerhalb der Wandöffnung',
  Math.max(...lippen)>.39 && new Set(lippen).size>10 && Math.min(...sektionsfront)>.23 &&
  torprobe.every(p=>Math.abs(p[0])<=1.80 && p[1]<=2.45 && p[2]>=0 && p[2]<.27));
wehr.dispose();
profil.dispose();
material.dispose();
console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
if (fehler) process.exitCode = 1;
