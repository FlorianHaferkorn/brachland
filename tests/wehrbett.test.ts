/** D568. Die beiden Bacharme in der spielbaren Wehrprobe. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// `--becken` prüft dieselben Arme mit dem Staubecken dazwischen (D1028).
Object.defineProperty(globalThis,'location',{value:new URL((process.argv.includes('--welt') ? 'http://localhost/?weltlook=1' : 'http://localhost/?ziel=stauwehr') + (process.argv.includes('--becken') ? '&staubecken=1' : '&staubecken=0')),configurable:true});
const {entpackeWelt} = await import('../src/world/osm.js');
const {baueHoehenfeld,baueKachelraster,baueKachelGeometrie,hoeheAufFlaeche} = await import('../src/world/lod.js');
const {zerlegeBaender,baueWasserKachel,baueWegKachel} = await import('../src/world/baender.js');
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
const feld = baueHoehenfeld(welt), bett = feld.wehrbett;
assert(bett);
// D578. Vergleich mit ungepuffertem Feld, auch mit Kollisionen im
// Direktpuffer, wiederholten Abfragen und knapp jenseits der Uferkante.
const suche = location.search;
location.search += '&uferpuffer=0';
const direkt = baueHoehenfeld(welt);
location.search = suche;
assert(feld.uferVersatz && !direkt.uferVersatz);
for (let i=0; i<4096; i++) {
  const x = 1021 + (i % 290)*.5, z = 835 + ((i*11) % 133)*.5;
  for (const [a,b] of [[x,z], [x+512,z], [x+.000001,z], [x,z]]) {
    assert.equal(feld.hoehe(a,b), direkt.hoehe(a,b));
    assert.equal(hoeheAufFlaeche(feld,a,b), hoeheAufFlaeche(direkt,a,b));
  }
}
const satz = zerlegeBaender(welt,feld);
// D570. Der alte Geländeraster erzeugte im spielbaren Zulauf eine
// Gegensteigung und dann einen Fall zwischen x=1059 und 1063.
let zulauf = 0, links = Infinity, rechts = -Infinity;
for (const liste of [satz.baeche,satz.faelle]) for (const gruppe of liste.values()) for (const st of gruppe) {
  if (st.ax<1036 || st.ax>=1076 || st.az<867 || st.az>894) continue;
  assert(!st.fall);
  const a = bett.profil(st.ax,st.az), b = bett.profil(st.bx,st.bz);
  assert(a && b && !a.nord && !b.nord && a.einfluss===1 && b.einfluss===1);
  assert(a.pegel >= b.pegel && a.pegel-b.pegel < .12);
  for (let i=0;i<8;i++) {
    const t=i/8, x=st.ax+t*(st.bx-st.ax), z=st.az+t*(st.bz-st.az);
    const p=bett.profil(x,z);
    assert(p && p.pegel>hoeheAufFlaeche(feld,x,z+p.mitte));
    links=Math.min(links,p.mitte);
    rechts=Math.max(rechts,p.mitte);
    zulauf++;
  }
}
assert(zulauf>=80 && rechts-links>1);
console.log({zulauf,versatz:rechts-links});
// D572. Südlich der neuen Erosionskante darf keine zweite geflutete
// Rinne hinter dem Ufer liegen. Gezeichnetes Netz und Flutprobe prüfen.
const {armpegel} = await import('../src/world/wehrbett.js');
const stau = armpegel(1165,false);
let bank = Infinity;
for (let x=1126; x<=1157; x+=.5) {
  const arm: Uferprofil = bett.profil(x,849);
  assert(arm && !arm.nord);
  for (let u=3; u<=9; u+=.5) {
    const z = 849-arm.u+u;
    bank = Math.min(bank,feld.hoehe(x,z),hoeheAufFlaeche(feld,x,z));
  }
}
assert(bank>stau);
console.log('Südufer über Staupegel in Metern',bank-stau);
// D571. An beiden Armen sollen am gleichen Abstand zur Wasserlinie
// flache Kiesfächer und ausgespülte Steilhänge vorkommen.
type Uferprofil = ReturnType<NonNullable<typeof feld.wehrbett>["profil"]>;
const arme = [{flach:0,steil:0},{flach:0,steil:0}];
for (const gruppe of satz.baeche.values()) for (const st of gruppe) {
  for (let i=0;i<8;i++) {
    const t=i/8, x=st.ax+t*(st.bx-st.ax), z=st.az+t*(st.bz-st.az);
    if (x<1077 || x>1157) continue;
    const p: Uferprofil = bett.profil(x,z);
    if (!p || Math.abs(p.u)>.001) continue;
    // Auf dem Riegel des Staubeckens gibt es kein Bachufer (D1028).
    if (feld.staubecken?.riegel(x,z)) continue;
    assert(p.pegel>p.boden);
    const arm = arme[Number(p.nord)];
    for (const seite of [-1,1]) {
      const rand = z+p.mitte+seite*p.halb;
      const unten = bett.profil(x,rand-seite*.42);
      const oben = bett.profil(x,rand+seite*.42);
      assert(unten && oben && oben.boden>unten.boden);
      const anstieg = oben.boden-unten.boden;
      if (anstieg<.24) arm.flach++;
      if (anstieg>.75) arm.steil++;
    }
  }
}
for (const arm of arme) assert(arm.flach>40 && arm.steil>40);
console.log('Kiesfächer und Steilhänge am Süd- und Nordarm',arme);
let wasser = 0, grund = 0, nord = 0, sued = 0, wege = 0;
for (const k of baueKachelraster(feld)) {
  if (!bett.umfasst(...k.mitte,46)) continue;
  const g = baueKachelGeometrie(feld,k,0,undefined,true);
  const pos = g.getAttribute('position');
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), z = pos.getZ(i), p = bett.profil(x,z);
    if (!p || p.gewicht<1 || Math.abs(x-k.mitte[0])>31.99 || Math.abs(z-k.mitte[1])>31.99) continue;
    // Das Netz enthält auch unbenutzte grobe Eckpunkte. Hier sind beide
    // Teilungen auf demselben Profil, weil der Einfluss vollständig ist.
    assert(Math.abs(pos.getY(i)-hoeheAufFlaeche(feld,x,z))<.002);
    grund++;
  }
  g.dispose();
  const w = baueWasserKachel(feld,satz,k,0);
  if (w) {
    const ort = w.getAttribute('position'), lauf = w.getAttribute('wasserlauf');
    assert.equal(lauf.count,ort.count);
    for(let i=0;i<ort.count;i++) {
      const x = ort.getX(i), z = ort.getZ(i), p = bett.profil(x,z);
      if (!p || p.einfluss<1 || Math.abs(p.u)>1.3) continue;
      assert.equal(lauf.getW(i),-1);
      assert(Math.abs(ort.getY(i)-p.pegel)<.001);
      assert(Math.abs(lauf.getZ(i)-Math.max(.005,p.pegel-hoeheAufFlaeche(feld,x,z)))<.002);
      assert(lauf.getX(i)>0);
      wasser++;
      if (p.nord) nord++; else sued++;
    }
    w.dispose();
  }
  const weg = baueWegKachel(feld,satz,k,0);
  if (weg) {
    const ort = weg.getAttribute('position');
    for(let i=0;i<ort.count;i++) {
      const p = bett.profil(ort.getX(i),ort.getZ(i));
      if (p?.einfluss===1) { assert(p.rand>=0); wege++; }
    }
    weg.dispose();
  }
}
for (const gruppe of satz.gaerten.values()) for (const g of gruppe) {
  const x = (g.ecken[0][0]+g.ecken[2][0])/2, z = (g.ecken[0][1]+g.ecken[2][1])/2;
  assert.equal(feld.wasserTiefe(x,z),0);
}
for (const gruppe of satz.baeche.values()) for (const st of gruppe) {
  const a = bett.profil(st.ax,st.az), b = bett.profil(st.bx,st.bz);
  if (a && b && a.einfluss===1 && b.einfluss===1) {
    assert.equal(a.nord,b.nord);
    assert(a.pegel>=b.pegel);
    // Im Staubecken quert die alte Achse die Kiesbank; dessen Tiefen prüft staubecken.test.ts.
    assert(a.becken || feld.wasserTiefe(st.ax,st.az)>.15);
  }
}
assert(nord>500 && sued>500 && grund>1000);
console.log({grund,wasser,nord,sued,wege});

// Die dichten Ufergruppen verwenden eine gemeinsame Geometrie je Art.
const {lesesteine} = await import('../src/world/lesesteine.js');
const {baueWehrsaum} = await import('../src/world/wehrsaum.js');
const {Matrix4,Vector3} = await import('three');
const kies = [...lesesteine([],feld,satz.baeche).values()].flat().filter(s=>bett.profil(s.x,s.z));
assert(kies.length>500);
const seggen = baueWehrsaum(feld,satz.baeche);
const punkt = new Vector3(), matrix = new Matrix4();
assert(seggen.netz.count>500);
for (let i=0;i<seggen.netz.count;i++) {
  seggen.netz.getMatrixAt(i,matrix);
  punkt.setFromMatrixPosition(matrix);
  const p: {rand:number} | undefined = bett.profil(punkt.x,punkt.z);
  assert(p && p.rand>=-.081);
  assert(Math.abs(punkt.y-hoeheAufFlaeche(feld,punkt.x,punkt.z))<.002);
}
console.log('Kies und Seggen am Wehr',kies.length,seggen.netz.count);
seggen.entsorge();

// D576. Der GPU-Index muss an jedem Dreieck dieselben Attribute liefern.
// Eine Nahkachel im Wehrbett und je ein Ausschnitt aller ferneren Stufen.
{
  const kachel = baueKachelraster(feld).find(k=>Math.abs(k.mitte[0]-1045)<32 && Math.abs(k.mitte[1]-885)<32)!;
  const {Hangprofil}=await import('../src/world/hangsicht.js');
  const profil=new Hangprofil();
  let ecken=0, eindeutig=0;
  for (let lod=0;lod<5;lod++) {
    const alt=baueKachelGeometrie(feld,kachel,lod,undefined,false,true);
    const neu=baueKachelGeometrie(feld,kachel,lod,undefined,true,true);
    if (lod===0) assert(profil.ergaenze(neu,kachel.mitte[0]-32,kachel.mitte[1]-32));
    const flach=neu.toNonIndexed();
    assert.deepEqual(Object.keys(flach.attributes),Object.keys(alt.attributes));
    for (const name of Object.keys(alt.attributes)) {
      assert.deepEqual(flach.getAttribute(name).array,alt.getAttribute(name).array,name+' LOD '+lod);
    }
    ecken+=alt.getAttribute('position').count;
    eindeutig+=neu.getAttribute('position').count;
    alt.dispose(); neu.dispose(); flach.dispose();
  }
  assert(eindeutig<ecken);
  console.log('Wehrboden mit identischen Attributen',ecken,eindeutig);
}

// Der Hang darf nur hinter der jeweiligen Nahfläche und nur auf geladenem
// Gelände verdecken. Eine sichtbare Spitze genügt für die gesamte Box.
{
  const {Hangprofil,hangpruefung,setzeHangsicht,begrenzeBauwerk} = await import('../src/world/hangsicht.js');
  const {Box3, Vector3, PlaneGeometry, Scene, PerspectiveCamera, Frustum, Matrix4, Mesh, BoxGeometry} = await import('three');
  const loch={z:0};
  const szene=new Scene(), profil=new Hangprofil(loch);
  const g=new PlaneGeometry(64,64,32,32);
  const p=g.getAttribute('position');
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i)+32, z=p.getY(i)+32;
    p.setXYZ(i,x,x>=18 && x<=28 ? 10 : 0,z);
  }
  const kamera=new PerspectiveCamera(65,1,.1,180);
  kamera.position.set(1,4,32);
  kamera.lookAt(50,4,32);
  kamera.updateMatrixWorld();
  const f=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse));
  const box=new Box3(new Vector3(44,1,31),new Vector3(46,4,33));
  assert.equal(profil.verdeckt(kamera.position,f,box),false);
  profil.ergaenze(g,0,0);
  assert(profil.verdeckt(kamera.position,f,box));
  loch.z=15; assert(!profil.verdeckt(kamera.position,f,box)); loch.z=0;
  const hoch=box.clone(); hoch.max.y=24;
  assert(!profil.verdeckt(kamera.position,f,hoch));
  const loese=profil.anmelden(szene);
  setzeHangsicht(szene,kamera,f);
  const netz=new Mesh(new BoxGeometry(2,3,2));
  netz.position.set(45,2.5,32); netz.updateMatrixWorld();
  begrenzeBauwerk(netz);
  assert(!netz.intersectsFrustum(f));
  const andererBlick=f.clone(); andererBlick.planes[5].constant-=2;
  assert.equal(hangpruefung(andererBlick),undefined);
  assert(netz.intersectsFrustum(andererBlick));
  const spiegel=f.clone(); spiegel.planes[5].setComponents(0,1,0,-3);
  assert(!profil.verdeckt(new Vector3(1,-4,32),spiegel,box));
  setzeHangsicht(); loese();
  assert(netz.intersectsFrustum(f));
  netz.geometry.dispose(); g.dispose();
}

// Gegenprobe ohne Höhenraster. Vom tatsächlichen Gehweg aus muss vor allen
// acht Ecken jeder verworfenen Box ein gezeichnetes Bodendreieck liegen.
{
  const {Hangprofil}=await import('../src/world/hangsicht.js');
  const {Box3, Vector3, Mesh, MeshBasicMaterial, Raycaster, Frustum}=await import('three');
  const profil=new Hangprofil(), material=new MeshBasicMaterial();
  const boden=[];
  for (const k of baueKachelraster(feld)) {
    if (Math.hypot(k.mitte[0]-1045,k.mitte[1]-885)>=135) continue;
    const g=baueKachelGeometrie(feld,k,0,undefined,true,true);
    assert(profil.ergaenze(g,k.mitte[0]-32,k.mitte[1]-32));
    boden.push(new Mesh(g,material));
  }
  const f=new Frustum(), strahl=new Raycaster(), groesse=new Vector3(.35,.25,.35);
  let faelle=0;
  for (const auge of [new Vector3(1040.28,46.47,888.18),new Vector3(1057.98,47.26,876.25)]) {
    for (const abstand of [36,62,86]) for (let i=0;i<128;i++) {
      const dx=Math.cos(i*Math.PI/64), dz=Math.sin(i*Math.PI/64);
      f.planes[5].setComponents(dx,0,dz,-dx*auge.x-dz*auge.z-.2);
      const x=auge.x+dx*abstand, z=auge.z+dz*abstand;
      const mitte=new Vector3(x,hoeheAufFlaeche(feld,x,z)+.4,z);
      const box=new Box3().setFromCenterAndSize(mitte,groesse);
      if (!profil.verdeckt(auge,f,box)) continue;
      faelle++;
      for (const a of [box.min.x,box.max.x]) for (const b of [box.min.y,box.max.y]) for (const c of [box.min.z,box.max.z]) {
        const richtung=new Vector3(a,b,c).sub(auge);
        strahl.far=richtung.length();
        strahl.set(auge,richtung.normalize());
        assert(strahl.intersectObjects(boden,false).length>0,'Ecke ohne verdeckendes Dreieck');
      }
    }
  }
  assert(faelle>0);
  console.log('Verdeckte Boxen am Wehr',faelle,'geprüfte Sichtlinien',faelle*8);
  for (const o of boden) o.geometry.dispose();
  material.dispose();
}
