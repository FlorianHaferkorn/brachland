/** D571. Nur für die nicht schattenwerfenden Instanzen am Wehr. Die Stufenwahl
 * schreibt den gemeinsamen Bestand, jede Kamera sieht davon einen Ausschnitt.
 * Three prüft das Frustum vor dem Upload der Instanzattribute (r187). */
import { Box3, Frustum, Matrix4, Vector3, type InstancedMesh } from 'three';

export function uferauswahl(netz: InstancedMesh, absinken: number, wind: number) {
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
    let n=0, getroffen=false;
    for (let i=0;i<anzahl;i+=schritt) {
      const j=i/schritt;
      const drin=!(sicht instanceof Frustum) || sicht.intersectsBox(welt[j]);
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
