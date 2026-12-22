// Lokale Maße in mm. Normalen mit der invers transponierten Ableitung mitführen.
export const punkt = (at,i) => at.getElement(i,[]).map(k=>k*1000);
export const setze = (at,i,p) => at.setElement(i,p.map(k=>k/1000));
export function verforme(p,abbildung) {
  const pos=p.getAttribute('POSITION'), norm=p.getAttribute('NORMAL');
  for(let i=0;i<pos.getCount();i++){
    const alt=punkt(pos,i), neu=abbildung(...alt), n=norm.getElement(i,[]);
    const [a,b,c]=alt.map((_,j)=>{
      const quer=alt.slice(); quer[j]+=.01;
      return abbildung(...quer).map((w,k)=>(w-neu[k])*100);
    });
    const kreuz=(v,w,k)=>v[(k+1)%3]*w[(k+2)%3]-v[(k+2)%3]*w[(k+1)%3];
    const v=n.map((_,k)=>n[0]*kreuz(b,c,k)+n[1]*kreuz(c,a,k)+n[2]*kreuz(a,b,k));
    norm.setElement(i,v.map(t=>t/Math.hypot(...v)));
    setze(pos,i,neu);
  }
}

// UV-Raster mit baryzentrischer Rückführung in die Ruheform.
export function zeichne(index,punkte,daten,w,h,aktion,minY=1610,maxZ=2){
  for(let i=0;i<index.length;i+=3){
    const ia=index[i], ib=index[i+1], ic=index[i+2];
    const a=daten[ia], b=daten[ib], c=daten[ic];
    const p=punkte[ia], q=punkte[ib], r=punkte[ic];
    if(Math.max(p[1],q[1],r[1])<minY||Math.min(p[2],q[2],r[2])>maxZ)continue;
    const u=b[0]-a[0],v=b[1]-a[1],l=c[0]-a[0],k=c[1]-a[1],det=u*k-v*l;
    if(Math.abs(det)<1e-8)continue;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))), x1=Math.min(w,Math.ceil(Math.max(a[0],b[0],c[0])));
    for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<Math.min(h,Math.ceil(Math.max(a[1],b[1],c[1])));y++)
      for(let x=x0;x<x1;x++){
        const f=((x+.5-a[0])*k-(y+.5-a[1])*l)/det,g=(u*(y+.5-a[1])-v*(x+.5-a[0]))/det;
        if(f<0||g<0||f+g>1)continue;
        const wert=j=>p[j]*(1-f-g)+q[j]*f+r[j]*g;
        aktion(y*w+x,wert(0),wert(1),wert(2));
      }
  }
}
