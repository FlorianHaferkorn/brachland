/** D1575 · Zweite UV-Spur in Metern aus derselben Karte wie das Garn.
 * R = freie Umgebung, GB = Neigung der kleinen Falten längs Kette/Schuss.
 * Ein Durchgang je Teil, kein Kacheln. Freier Rand für die Mip-Stufen.
 */
import assert from 'node:assert/strict';
import sharp from 'sharp';

const DICHTE = 600, B = 768, H = 1920;
// Ganze Filzkacheln versetzen nur UV1. Die Garnphase bleibt gleich.
export const SCHULTER = 16 * .126;
const ort = (name, u, v) => {
  if (name === 'Hemd') {
    if (u > .7) return [u < 2 ? u-1+.34 : u-3+.94, v+.445];
    return [u+.64, v-.94];
  }
  if (name === 'Hose') {
    if (u > 2) return [u < 4 ? u-3+.32 : u-5+.96, v+1.05];
    // Das Zwickeldreieck läuft hinten über den Kartenstoss hinaus.
    return [.45+.75*u, v+1.1];
  }
  if (name === 'Weste') return u > 1 ? [u-SCHULTER+.64, v+1.66] : [u+.64, v+1.27];
  return [.02, .02]; // neutral für Knöpfe, Leder usw.
};
export function faltenort(name, u, v) {
  const [x,y] = ort(name,u,v);
  return [x*DICHTE/B, y*DICHTE/H];
}

export function faltenkarte() {
  const hoehe = new Float32Array(B*H), form = new Float32Array(B*H), belegt = new Uint8Array(B*H);
  function lege(name, { F, karte }, fall) {
    const { rest } = fall;
    for (let f = 0; f < F.length; f++) {
      const q = F[f];
      if (q.some(i => i >= rest.length)) continue; // nachträglich umgelegter Saum
      const punkte = karte[f].map(([u,v]) => ort(name,u,v).map(x => x*DICHTE-.5));
      for (let j = 2; j < q.length; j++) {
        const [a,b,c] = [punkte[0],punkte[j-1],punkte[j]];
        const dx = b[0]-a[0], dy = b[1]-a[1], ex = c[0]-a[0], ey = c[1]-a[1], det = dx*ey-dy*ex;
        if (Math.abs(det) < 1e-6) continue;
        const x0 = Math.ceil(Math.min(a[0],b[0],c[0])), x1 = Math.max(a[0],b[0],c[0]);
        const y0 = Math.ceil(Math.min(a[1],b[1],c[1])), y1 = Math.max(a[1],b[1],c[1]);
        assert(x0 >= 0 && y0 >= 0 && x1 < B && y1 < H, name + ': Schnitt ausserhalb der Karte');
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const s = ((x-a[0])*ey-(y-a[1])*ex)/det, t = ((y-a[1])*dx-(x-a[0])*dy)/det;
          if (s < 0 || t < 0 || s+t > 1) continue;
          const i = y*B+x;
          const an = feld => ((1-s-t)*feld[q[0]] + s*feld[q[j-1]] + t*feld[q[j]]) * DICHTE/1e5;
          let fein = an(rest);
          const grob = an(fall.form);
          if (fall.relief) {
            // Quer zur Stoffbahn in Metern. Die interpolierte Netzform
            // ist bereits im Rest abgezogen (siehe foersterfalten.mjs).
            const a = fall.bindung[q[0]], b = fall.bindung[q[j-1]], c = fall.bindung[q[j]];
            const ort = k => (1-s-t)*a[k]+s*b[k]+t*c[k];
            fein += DICHTE*fall.relief(ort(0),ort(1),ort(2));
          }
          // Der Winkel im Zwickel ist mehrdeutig. Keine fremde Falte
          // quer über die Naht legen. Toleranz 0,01 mm wie im Backformat.
          if (belegt[i] && (belegt[i] === 2 || Math.abs(hoehe[i]-fein) + Math.abs(form[i]-grob) > DICHTE/1e5)) {
            belegt[i] = 2;
            continue;
          }
          hoehe[i] = fein;
          form[i] = grob;
          belegt[i] = 1;
        }
      }
    }
  }
  async function backe() {
    const bild = Buffer.alloc(B*H*3), richtungen = [1,-1,B,-B,1+B,1-B,B-1,-1-B];
    const wert = (i,j) => belegt[j] === 1 ? hoehe[j] : hoehe[i];
    const neigung = d => Math.round(128+Math.max(-127,Math.min(127,d*255)));
    for (let i = 0; i < hoehe.length; i++) {
      bild[3*i] = 255;
      bild[3*i+1] = bild[3*i+2] = 128;
      if (belegt[i] !== 1) continue;
      bild[3*i+1] = neigung((wert(i,i-1)-wert(i,i+1))*.5 * (i/B > 1.91*DICHTE && i/B < 2.15*DICHTE ? .75 : 1));
      bild[3*i+2] = neigung((wert(i,i-B)-wert(i,i+B))*.5);
      // Horizont relativ zur Tangente von Netz und Feinrelief. Auch ein
      // breiter Bruch verdeckt Licht, eine geneigte Ebene hingegen nicht.
      let verdeckt = 0;
      for (const d of richtungen) {
        if (belegt[i+d] !== 1 || belegt[i-d] !== 1) continue;
        const tangente = (form[i+d]-form[i-d]+hoehe[i+d]-hoehe[i-d])*.5;
        let steil = 0;
        for (const l of [2,4,8,12]) {
          const j = i+d*l;
          if (belegt[j] !== 1) break;
          steil = Math.max(steil,(hoehe[j]-hoehe[i]+form[j]-form[i])/l-tangente);
        }
        if (Math.abs(d) !== 1 && Math.abs(d) !== B) steil /= Math.SQRT2;
        verdeckt += steil / Math.sqrt(1+steil*steil);
      }
      bild[3*i] = Math.round(255*(1-verdeckt/8));
    }
    return sharp(bild,{raw:{width:B,height:H,channels:3}}).webp({quality:90,smartSubsample:true}).toBuffer();
  }
  return { lege, backe };
}
