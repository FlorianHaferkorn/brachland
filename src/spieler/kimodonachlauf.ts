import { MathUtils } from 'three';

/** D1463. Ein lokaler Schritt der gedämpften kleinsten Quadrate.
 * Die Spalten der Ableitung werden am selben Ast gebildet. Bei einer
 * Gelenkgrenze die betroffene Spalte festsetzen und neu lösen. */
const n=20, m=84;
const feld=(laenge:number)=>new Float64Array(laenge);
export class Nachlauf {
  readonly t=feld(n);
  readonly min=feld(n);
  readonly max=feld(n);
  private readonly alt=feld(n);
  private readonly schritt=feld(n);
  private readonly rest=feld(m);
  private readonly probe=feld(m);
  private readonly spalten=Array.from({length:n},()=>feld(m));
  private readonly system=Array.from({length:n},()=>feld(n+1));
  private readonly frei=feld(n);
  private readonly matrix=Array.from({length:n},()=>feld(n+1));

  loese(messe:(f:Float64Array,spalte:number)=>number,ab:number,runden:number) {
    const {t,min,max,alt,schritt,rest,probe,spalten,system,frei,matrix}=this;
    const anzahl=messe(rest,-1);
    const summe=(a:Float64Array)=>{
      let s=0;
      for(let j=0;j<anzahl;j++) s+=a[j]*a[j];
      return s;
    };
    let preis=summe(rest),daempfung=.01;
    for(let runde=0;runde<runden;runde++) {
      alt.set(t);
      let k=0;
      for(let i=ab;i<n;i++) {
        if(min[i]===max[i]) continue;
        t[i]+=1e-5;
        messe(probe,i);
        t[i]=alt[i];
        const d=spalten[i];
        for(let j=0;j<anzahl;j++) d[j]=(probe[j]-rest[j])*1e5;
        const a=system[i];
        a.fill(0);
        for(let j=0;j<anzahl;j++) {
          const wert=d[j];
          if(!wert) continue;
          for(let l=0;l<k;l++) a[frei[l]]+=wert*spalten[frei[l]][j];
          a[i]+=wert*wert;
          a[n]-=wert*rest[j];
        }
        for(let l=0;l<k;l++) system[frei[l]][i]=a[frei[l]];
        a[i]+=daempfung;
        frei[k++]=i;
      }
      schritt.fill(0);
      for(let pass=0;k && pass<4;pass++) {
        // Gauß auf dem positiv definiten Teilsystem.
        for(let j=0;j<k;j++) {
          const a=matrix[j], b=system[frei[j]];
          for(let l=0;l<k;l++) a[l]=b[frei[l]];
          a[k]=b[n];
          for(let l=0;l<j;l++) {
            const z=matrix[l], faktor=a[l]/z[l];
            for(let h=l+1;h<=k;h++) a[h]-=faktor*z[h];
          }
        }
        for(let j=k-1;j>=0;j--) {
          const a=matrix[j];
          let s=a[k];
          for(let l=j+1;l<k;l++) s-=a[l]*schritt[frei[l]];
          schritt[frei[j]]=s/a[j];
        }
        let offen=0;
        for(let j=0;j<k;j++) {
          const i=frei[j], d=schritt[i];
          if(t[i]+d>=min[i] && t[i]+d<=max[i]) {frei[offen++]=i;continue;}
          schritt[i]=MathUtils.clamp(t[i]+d,min[i],max[i])-t[i];
          for(let l=ab;l<n;l++) system[l][n]-=system[l][i]*schritt[i];
        }
        if(offen===k) break;
        k=offen;
      }
      let neu=Infinity;
      for(let teil=1;teil>=.125;teil/=2) {
        for(let j=ab;j<n;j++) t[j]=alt[j]+teil*schritt[j];
        messe(probe,-1);
        neu=summe(probe);
        if(neu<preis) break;
      }
      if(neu>=preis) {
        t.set(alt);
        messe(rest,-1);
        daempfung*=10;
        if(daempfung>1) break;
      } else {
        rest.set(probe);
        if(preis-neu<1e-7) break;
        preis=neu;
        daempfung=Math.max(1e-4,daempfung/3);
      }
    }
    messe(rest,-1);
  }
}
