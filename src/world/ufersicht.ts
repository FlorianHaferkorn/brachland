/** D571. Nur für die nicht schattenwerfenden Instanzen am Wehr. Die Stufenwahl
 * schreibt den gemeinsamen Bestand, jede Kamera sieht davon einen Ausschnitt.
 * Three prüft das Frustum vor dem Upload der Instanzattribute (r187). */
import { Box3, Frustum, Matrix4, Vector3, type InstancedMesh } from 'three';
import type { HoehenFeld } from './lod.js';
import { spielblick } from './pflanzensicht.js';

/** D1847. Solide Kerne in der Wehrachse, Fenster und Durchlässe frei.
 * Der Schatten eines Rechtecks ist konvex. Nur wenn alle acht Ecken
 * der Windhülle im selben Schatten liegen, entfällt das Halmfeld. */
export function wehrdeckung(feld:HoehenFeld) {
  const b=feld.staubecken,w=b?.plan.wehr,h=w?.ziel?.huette;
  if (!b || !w || !h) return;
  const x=b.plan.damm.linie[0]![0], s=b.spiegel;
  const p=w.pfeiler/2, z0=Math.min(...w.felder)-w.weite/2-w.pfeiler, z1=Math.max(...w.felder)+w.weite/2+w.pfeiler;
  // Seitliche Dehnfuge in der Stützmauer aussparen.
  const stufe=w.ziel!.seitenmauer;
  const fuge=(w.sued-stufe.stufen*stufe.auftritt+z1)/2+.6;
  const kerne:[number,number,number,number][]=[[x+h.hinten,h.nord,z0,s+h.hinterfenster.unten],
    [x+h.hinten,h.nord,h.hinterfenster.z-h.hinterfenster.breit/2,s+h.traufe],
    [x+h.hinten,h.hinterfenster.z+h.hinterfenster.breit/2,z0,s+h.traufe],
    [x,z1,fuge-.024,s+w.krone],[x,fuge,w.sued,s+w.krone]];
  for (const z of new Set(w.felder.flatMap(m=>[m-w.weite/2-p,m+w.weite/2+p])))
    kerne.push([x,z-p+.10,z+p-.10,s+w.ziel!.steg]);
  return (auge:Vector3, box:Box3)=>{
    if (auge.x<=x || box.min.x>=x+h.hinten || box.max.x>=auge.x) return false;
    for (const [wand,von,bis,hoch] of kerne) {
      if (box.max.x>=wand || auge.x<=wand) continue;
      const a=(auge.x-wand)/(auge.x-box.min.x), d=(auge.x-wand)/(auge.x-box.max.x);
      const innen=(t:number)=>auge.z+t*(box.min.z-auge.z)>von+.02 && auge.z+t*(box.max.z-auge.z)<bis-.02 &&
        auge.y+t*(box.max.y-auge.y)<hoch-.04 && auge.y+t*(box.min.y-auge.y)>s-3.7;
      if (innen(a) && innen(d)) return true;
    }
    return false;
  };
}

export function uferauswahl(netz: InstancedMesh, absinken: number, wind: number, deckung?: ReturnType<typeof wehrdeckung>) {
  if (netz.castShadow) throw Error('Uferauswahl braucht getrennte Puffer für Schattenwerfer');
  const matrix = netz.instanceMatrix, farbe = netz.instanceColor;
  const quelle = new Float32Array(matrix.array.length);
  const ton = farbe && new Float32Array(farbe.array.length);
  const schritt = 12;
  const gruppen = Array.from({length:Math.ceil(matrix.count/schritt)},()=>new Box3());
  const stand = new Matrix4();
  const welt = gruppen.map(()=>new Box3());
  const vorher = new Uint8Array(gruppen.length);
  const maske = new Uint8Array(gruppen.length);
  const ort = new Matrix4(), box = new Box3(), form = new Box3();
  // Beide Endpunkte der geometrischen Überblendung einschließen.
  const punkt = new Vector3();
  for (const name of ['position','aFernOrt','aKiesOrt']) {
    const a=netz.geometry.getAttribute(name);
    if (a) for (let i=0;i<a.count;i++) form.expandByPoint(punkt.fromBufferAttribute(a,i));
  }
  let anzahl=0, wechsel=true, neu=true;
  netz.intersectsFrustum = sicht => {
    // Hauptbild und Spiegel wechseln einander ab. Die Vereinigungsmenge
    // der letzten beiden Sichten bleibt bei ruhiger Kamera konstant.
    // Ein Schnitt oder Teleport fügt die neue Sicht sofort vollständig hinzu.
    if (neu || !stand.equals(netz.matrixWorld)) {
      stand.copy(netz.matrixWorld);
      for (let j=0;j*schritt<anzahl;j++) welt[j].copy(gruppen[j]).applyMatrix4(stand);
      neu=false;
    }
    const kamera = deckung && sicht instanceof Frustum ? spielblick(sicht) : undefined;
    let n=0, getroffen=false;
    for (let i=0;i<anzahl;i+=schritt) {
      const j=i/schritt;
      const drin=!(sicht instanceof Frustum) || (sicht.intersectsBox(welt[j]) && !(kamera && deckung?.(kamera.position,welt[j])));
      getroffen ||= drin;
      const flag=Number(drin) | vorher[j];
      vorher[j]=Number(drin);
      if (flag!==maske[j]) wechsel=true;
      maske[j]=flag;
      if (flag) n+=Math.min(schritt,anzahl-i);
    }
    if (!getroffen) return false;
    if (wechsel) {
      // Benachbarte Gruppen als zusammenhängende Bereiche übertragen.
      let ziel=0;
      for (let i=0;i<anzahl;) {
        if (!maske[i/schritt]) { i+=schritt; continue; }
        const start=i;
        do i+=schritt; while (i<anzahl && maske[i/schritt]);
        const ende=Math.min(i,anzahl);
        matrix.array.set(quelle.subarray(16*start,16*ende),16*ziel);
        if (farbe && ton) farbe.array.set(ton.subarray(3*start,3*ende),3*ziel);
        ziel+=ende-start;
      }
      netz.count=n;
      for (const a of [matrix,farbe]) if (a) {
        a.clearUpdateRanges();
        a.addUpdateRange(0,n*a.itemSize);
        a.needsUpdate=true;
      }
      wechsel=false;
    }
    return true;
  };
  return () => {
    neu=true;
    vorher.fill(0);
    anzahl=netz.count;
    quelle.set(matrix.array.subarray(0,16*anzahl));
    if (ton && farbe) ton.set(farbe.array.subarray(0,3*anzahl));
    for (let i=0;i<anzahl;i++) {
      const g=gruppen[Math.floor(i/schritt)];
      if (i%schritt===0) g.makeEmpty();
      ort.fromArray(quelle,i*16);
      box.copy(form).expandByScalar(wind).applyMatrix4(ort);
      box.min.y-=absinken*ort.getMaxScaleOnAxis();
      g.union(box.expandByScalar(.025));
    }
    wechsel=true;
  };
}
