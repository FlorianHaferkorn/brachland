/** Halle 1684. Maße ab Torachse und Schwelle in m. Öffnungen aus dem
 * Aufmaß, Profilmaße und Verwitterung sind Setzungen für diese Halle. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { mulberry } from '../world/wandschaden.js';
import type { Musterbau, Punkt } from './Musterbau.js';

type Feld = [number, number, number, number];
const tiefe = 9.5777403, halb = 6.07648344, schub = -.00267266;
const bank = 1.03, sturz = 2.18, sockel = .53;
const sin = Math.sin, cos = Math.cos;
/** Der vorhandene Spielhimmel liefert die einfallende Strahldichte.
 * Näherung für entfernte Bäume aus den acht Ansichten der Fernbuche.
 * Der Atlas moduliert nur den Spiegelanteil, nie die Durchsicht. */
function fensterglas(kronen:T.Texture) {
  const glas=new T.MeshStandardMaterial({name:'Fensterglas',color:'#b5b4a1',roughness:.105,
    alphaMap:kronen,transparent:true,opacity:.16,depthWrite:false});
  glas.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <alphamap_fragment>','')
      .replace('#include <opaque_fragment>',`
        #ifdef USE_ENVMAP
          vec3 strahl = reflect(-geometryViewDir, normal) * mat3(viewMatrix);
          float richtung = atan(strahl.z,strahl.x) / (2.0*PI) + .5;
          // Der obere Teil des Atlas ist leer. Die Kronen reichen
          // nur bis etwa 0,68 der Bildhöhe. Zwei versetzte Baumreihen.
          float y = (strahl.y+.085)/.42;
          vec2 uvKrone = vec2(fract(3.0*richtung),clamp(y,.001,.999));
          float nah = texture2D(alphaMap,uvKrone).a * smoothstep(0.,.04,y);
          float fern = texture2D(alphaMap,vec2(fract(5.*richtung+.37),clamp(1.38*y,.001,.999))).a;
          float baum = 1.-(1.-nah)*(1.-.74*fern*smoothstep(0.,.03,y));
          vec3 spiegel = radiance * mix(1.,.22,smoothstep(.04,.18,-strahl.y));
          spiegel *= mix(vec3(1.),vec3(.11,.15,.08),baum);
          // Schlick, Luft/Glas n=1,5. Zwei Grenzflächen mit internen Reflexionen.
          float f = .04+.96*pow(1.-saturate(dot(normal,geometryViewDir)),5.);
          float reflex = 2.*f/(1.+f);
          // Trocknungsrand über dem Kitt, freie Mitte.
          vec2 randabstand = min(vAlphaMapUv,1.-vAlphaMapUv)*vec2(.36,.98);
          float staub = (.032+.19*exp(-min(randabstand.x,randabstand.y)*86.)+.11*exp(-vAlphaMapUv.y*16.))*(1.-reflex);
          diffuseColor.a = reflex+staub;
          outgoingLight = (spiegel*reflex + totalDiffuse*staub + reflectedLight.directSpecular)/diffuseColor.a;
        #endif
        #include <opaque_fragment>`);
  };
  return glas;
}

export function musterwand(b: Musterbau) {
  const glas=fensterglas(b.kronen);
  const schatten:number[]=[];
  const zufall = mulberry(daten.muster.saat);
  const putz = b.material('putz').clone(), kern = b.material('unterputz').clone(), beton = b.material('beton').clone();
  for (const m of [putz,kern,beton]) m.vertexColors = true;
  // Näherung für diffuses Tageslicht von der offenen Hofseite. Nur der
  // Außenputz der Torwand erhält mehr Himmelslicht. Direktlicht und
  // Schattentest, Verdeckung an der Traufe und Materialkarten bleiben.
  for(const m of [putz,kern]) {
    m.customProgramCacheKey=()=>'hofhimmel-1684';
    m.onBeforeCompile=sh=>{
      sh.uniforms.uHofhimmel={value:daten.muster.himmelsanteil};
      sh.vertexShader='varying float vHofwand;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vHofwand = step(-.04,position.z) * step(.5,normal.z);`);
      sh.fragmentShader='varying float vHofwand; uniform float uHofhimmel;\n'+sh.fragmentShader.replace(
        '#include <lights_fragment_end>',`
        #if NUM_HEMI_LIGHTS > 0 && defined(RE_IndirectDiffuse)
          vec3 himmel = getHemisphereLightIrradiance(hemisphereLights[0], geometryNormal);
          float tag = smoothstep(.05,.45,max(himmel.r,himmel.g));
          irradiance += himmel * vec3(1.,.89,.68) * ((uHofhimmel-1.) * vHofwand * tag);
        #endif
        #include <lights_fragment_end>`);
    };
  }
  const blattForm=new T.IcosahedronGeometry(1);
  const holz = b.material('holz','#dec4a2');
  // Ausgekreideter Anstrich. Die durchscheinende Faser folgt dem
  // jeweiligen Holzstück.
  function anstrich(ton:string,deckkraft:number) {
    const m=b.material('holz',ton).clone();
    m.userData.deckkraft=deckkraft;
    m.bumpMap=m.map;
    m.bumpScale=.0011;
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 holz = texture2D(map,vMapUv).rgb;
        diffuseColor.rgb *= mix(holz, vec3(.68,.65,.59), ${deckkraft.toFixed(3)});
      `);
    };
    m.customProgramCacheKey=()=>'Kalkanstrich-'+deckkraft;
    return m;
  }
  const profil=anstrich('#f5e6c6',.72);
  const leistenlack=anstrich('#dfcfae',.49);
  for(let seite=0; seite<4; seite++) {
    const vorn=seite===0, giebel=seite%2===1;
    const winkel=seite*Math.PI/2 + (giebel ? Math.atan(-schub/tiefe) : 0);
    const x0=[0,halb+schub/2,schub,-halb+schub/2][seite], z0=[0,-tiefe/2,-tiefe,-tiefe/2][seite];
    const p=(u:number,y:number,d=0):Punkt=>[x0+cos(winkel)*u+sin(winkel)*d,y,z0-sin(winkel)*u+cos(winkel)*d];
    const balken=(name:string,u:number,y:number,z:number,mass:Punkt,m:T.MeshStandardMaterial|string,fase=.006,neigung=0)=>{
      const r=new T.Euler().setFromRotationMatrix(new T.Matrix4().makeRotationY(winkel).multiply(new T.Matrix4().makeRotationX(neigung)));
      b.brett(name,p(u,y,z),mass,m,fase,[r.x,r.y,r.z]);
    };
    const h=giebel ? tiefe/2 : halb;
    const traufe=(x:number)=> 4.134 + (giebel ? (h-Math.abs(x))*1.76/5.735 : 0);
    const fenster=giebel ? [-h/2,h/2] : vorn ? [-halb*2/3,-2.05,halb*2/3] : [-halb*2/3,0,halb*2/3];
    const a=vorn ? .45 : .68;
    const frei:Feld[]=fenster.map(u=>[u-a,u+a,bank,sturz]);
    if(vorn) frei.push([-1.30,1.30,0,2.28]);
    // Schatten nur nach dem Aufmaß, ohne Putzraster und Ausbrüche.
    // Die Fenster und das halboffene Tor bleiben lichtdurchlässig.
    let anfang=-h;
    const streifen=(l:number,r:number,unten:number,oben:number)=>{
      if(r<=l) return;
      const a=p(l,unten,0),b=p(r,unten,0),c=p(r,oben,0),d=p(l,oben,0);
      schatten.push(...a,...b,...c,...a,...c,...d);
    };
    for(const [l,r,unten,oben] of [...frei].sort(([l],[r])=>l-r)) {
      streifen(anfang,l,-.32,4.134);
      if(unten>0) streifen(l,r,-.32,unten);
      streifen(l,r,oben,4.134);
      anfang=r;
    }
    streifen(anfang,h,-.32,4.134);
    if(giebel) schatten.push(...p(-h,4.134,0),...p(h,4.134,0),...p(0,traufe(0),0));
    // Randabplatzung an der Sockelfuge, am Sturz und an der undichten Rinne.
    const schaden:Feld[]=vorn ? [
      [-h+.006,-5.62,.534,1.08],[-4.87,-4.43,.535,.954],[-1.60,-1.301,.535,1.13],
      [-1.56,-1.302,1.86,2.34],[1.315,1.85,.54,.88],[-1.44,.44,2.453,4.128], [1.73,2.57,2.19,2.51],
      [1.93,2.57,3.54,4.13],[2.12,2.29,3.31,3.51],[4.32,4.76,.535,.948],
      [5.82,h-.001,.56,1.38],
    ] : [[-h+.005,-h+.47,.533,1.32],[fenster[0]+a-.16,fenster[0]+a+.31,.54,.966]];
    const spuren:number[][]=fenster.flatMap(u=>[u-a-.053,u+a+.053].map(x=>[x,bank,.48+.41*zufall()]));
    // Am undichten Stoß weht Schlagregen unter den Dachüberstand.
    // Hinter der Deckung folgt Sickerwasser dem Sparren bei x = −0,758 m.
    // Die vierte Zahl begrenzt die Färbung des trocknenden Putzes.
    if(vorn) spuren.push([-.758,4.134,1.67,.41],[-.65,4.134,1.08,.26],[-5.635,1.25,1.03],[-5.53,2.95,1.33],[-5.584,2.95,1.51],
      [2.27,3.68,1.62,.65],[2.14,3.61,1.25,.51],[2.36,3.66,1.2,.43],[1.456,2.38,.67],[-1.457,2.38,.59]);
    const grauwert=(x:number,y:number,material:T.MeshStandardMaterial)=>{
      let ton=.935+.038*sin(2.2*x+y)+.025*sin(1.6*y-x*4.8);
      ton-=.50*Math.exp(-Math.abs(traufe(x)-y)*3.1);
      if(material!==beton) ton-=.20*Math.exp(-Math.abs(sockel-y)*7);
      let feuchte=0;
      for(const [u,oben,lang,menge=.79] of spuren) {
        const d=oben-y;
        if(d<0 || d>lang) continue;
        const v=d/lang, abstand=u-x+.012*sin(y*14+x*37)+.008*sin(y*29+x*2);
        // Waschwasser fächert am Aufprall auf, die schmalere Spur läuft aus.
        const breit=.105-.068*v+.016*sin(x*117+y*18);
        const fluss=Math.exp(-((abstand/breit)**2));
        feuchte=Math.max(feuchte,menge*fluss*Math.pow(1-v,.46));

      }
      for(const u of fenster) if(y<=bank && Math.abs(x-u)<a+.06) ton-=.50*Math.exp((y-bank)*12);
      ton=Math.max(.08,ton*(1-.86*feuchte));
      if(material===beton) {
        const nass=Math.min(1,Math.max(0,(b.boden(p(x,0)[0],p(x,0)[2])+.40+.034*sin(17*x)-y)*3.5));
        // Trockener Zement bleibt graubraun. Nur die feuchte Basis
        // bekommt Algen, besonders am Ablauf und unter den Bankenden.
        const algen=nass*(.32+.46*feuchte+.21*sin(x*5.2+y*8));
        ton*=.98-.36*nass;
        return [ton*(1-.29*algen),ton*.97,ton*(.97-.32*algen)];
      }
      if(material===kern) return [ton*1.17,ton*1.10,ton*.99];
      return [ton*1.15,ton*(1.04-.14*feuchte),ton*(.90-.32*feuchte)];
    };
    // Durchgehende Meter-UVs, auf der Wand großräumig verschoben.
    function haut(name:string, material:T.MeshStandardMaterial, meter:number) {
      const pos:number[]=[], uv:number[]=[], rgb:number[]=[];
      const ecke=([x,y,z]:Punkt,licht:number)=>{
        pos.push(...p(x,y,z));
        // An der Bruchkante wären die langen, schmalen Dreiecke bei
        // nichtlinearer Verschiebung teils gespiegelt. Im Ausschnitt bleibt
        // die Projektion eben, der Versatz wächst erst außerhalb auf 100 %.
        let maske=1;
        if(material===putz) for(const [l,r,lo,hi] of schaden) {
          const abstand=Math.hypot(Math.max(l-x,0,x-r),Math.max(lo-y,0,y-hi));
          maske=Math.min(maske,T.MathUtils.smoothstep(abstand,0,1.1));
        }
        uv.push(x/meter+seite*.66+maske*.075*sin(y*.94+x*1.6),
          y/meter+seite*.19+maske*.071*sin(x*1.34-y*.7));
        const [r,g,b]=grauwert(x,y,material); rgb.push(r*licht,g*licht,b*licht);
      };
      return {
        dreieck(l:Punkt,r:Punkt,o:Punkt,f=1,g=f,k=f) { ecke(l,f);ecke(r,g);ecke(o,k); },
        fertig(){
          const geo=new T.BufferGeometry();
          geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
          geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
          geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
          geo.computeVertexNormals();
          b.teil(name,geo,material);
        },
      };
    }
    const wand=haut('Oberputz',putz,3.2), bruch=haut('Bruchkante',kern,2.1), grund=haut('Spritzwasser',beton,2.8);
    const raster=(punkte:number[],schritt:number)=>{
      // Öffnungskante und Schadensrand bei −1,60 m unterscheiden
      // sich nur im letzten Bit. Im Float32-Puffer wären sie identisch.
      const werte=Array.from(new Set(punkte)).sort((a,b)=>a-b)
        .filter((x,i,alle)=>!i || Math.fround(x)!==Math.fround(alle[i-1]));
      return werte.flatMap((x,i)=>i===0 ? [x] : Array.from({length:Math.ceil((x-werte[i-1])/schritt)},(_,k)=>x-k*(x-werte[i-1])/Math.ceil((x-werte[i-1])/schritt)).reverse());
    };
    const felder=[...frei,...schaden];
    const xs=raster([-h,0,h,...felder.flatMap(([l,r])=>[l,r]),...spuren.flatMap(([u])=>[u-.115,u-.043,u,u+.043,u+.115])],vorn?.28:.36);
    const ys=raster([sockel,.62,.75,.9,.97,1.25,2.38,2.95,3.94,4.134,...felder.flatMap(([,,l,r])=>[l,r]).filter(y=>y>sockel)],.31);
    // In der Wand bleiben echte Aussparungen, auch für den freigelegten Unterputz.
    for(let i=1;i<xs.length;i++) {
      const l=xs[i-1],r=xs[i],x=(l+r)/2;
      if(giebel) {
        const oben:Punkt=[0,traufe(0),0];
        wand.dreieck([l,4.134,0],[r,4.134,0],oben);
      }
      for(let j=1;j<ys.length;j++) {
        const lo=ys[j-1],hi=ys[j],y=(lo+hi)/2;
        if(felder.some(([a,b,c,d])=>x>a&&x<b&&y>c&&y<d)) continue;
        wand.dreieck([l,lo,0],[r,lo,0],[r,hi,0]);
        wand.dreieck([l,lo,0],[r,hi,0],[l,hi,0]);
      }
      if(vorn && Math.abs(x)<1.3) continue;
      const flucht=(u:number)=>u===-h ? u-.036 : u===h ? u+.036 : u;
      const querschnitt=[[.0,.53],[.030,.53],[.036,.521],[.036,.32],[.036,.21+.038*sin(17*x)],[.036,.05],[.036,-.32]];
      for(let j=1;j<querschnitt.length;j++) {
        const [d,y]=querschnitt[j-1],[e,v]=querschnitt[j];
        const A:Punkt=[flucht(l),v,e],B:Punkt=[flucht(r),v,e],C:Punkt=[flucht(r),y,d],D:Punkt=[flucht(l),y,d];
        grund.dreieck(A,B,C);grund.dreieck(A,C,D);
      }
    }
    for(const [l,r,lo,hi] of schaden) {
      const u=(l+r)/2,y=(lo+hi)/2;
      const a=zufall()*4;
      // Jeder Randpunkt übernimmt UV und Licht vom angrenzenden Wandraster.
      const ueber=xs.filter(x=>x>=l-1e-8&&x<=r+1e-8), hoch=ys.filter(y=>y>lo&&y<hi);
      const rand=[...ueber.map(x=>new T.Vector2(x,lo)),...hoch.map(y=>new T.Vector2(r,y)),
        ...ueber.reverse().map(x=>new T.Vector2(x,hi)),...hoch.reverse().map(y=>new T.Vector2(l,y))];
      const m=rand.length;
      const n=Math.floor(34+(r-l+hi-lo)*37);
      const ring=Array.from({length:n},(_,i)=>{
        const t=i*Math.PI*2/n;
        // Der breite Ausbruch erreicht den Sturz am linken Auflager.
        // Zur Traufe zieht er in Richtung des feuchten Sparrens.
        const schraeg=(r-l>1.3 ? .225 : .116)*sin(2*t+a*.11);
        const schroffe=schraeg+.102*sin(t*3+a)+.082*cos(8*t+a)+.031*sin(21*t);
        const rad=(.659+.283*Math.tanh(schroffe*4)+.051*(zufall()-.5))
          / Math.hypot(cos(t)**3,sin(t)**3)**(1/3);
        // Nur radial verlängern, sonst überschlagen sich die Flanken
        // zwischen benachbarten Punkten der gezackten Bruchlinie.
        let reichweite=rad;
        if(r-l>1.3 && Math.abs(sin(t))>Math.abs(cos(t))) {
          const rand=1/Math.abs(sin(t));
          const ziel=u+cos(t)*(r-u)*rand;
          const nahe=Math.exp(-(((ziel+(sin(t)>0?.758:1.04))/.39)**2));
          reichweite+=(rand-rad)*nahe*.97;
        }
        return new T.Vector2(u+cos(t)*(r-u)*reichweite,y+sin(t)*(hi-y)*reichweite);
      });
      const kontur=[...rand,...ring];
      const punkt=(i:number):Punkt=>[kontur[i].x,kontur[i].y,i<m ? 0 : .002+zufall()*.004];
      const ecken=kontur.map((_,i)=>punkt(i));
      for(const [i,j,k] of T.ShapeUtils.triangulateShape(rand,[ring])) wand.dreieck(ecken[i],ecken[j],ecken[k],i<m?1:.87,j<m?1:.87,k<m?1:.87);
      // 19 mm Putzschicht, ausgebrochene Flanke und schmaler
      // Kontaktschatten auf dem freiliegenden grauen Unterputz.
      const innen=(abstand:number,grenze:number)=>ring.map((p):Punkt=>{
        const f=Math.min(grenze,abstand/Math.hypot(p.x-u,p.y-y));
        return [p.x+(u-p.x)*f,p.y+(y-p.y)*f,-.019];
      });
      const fuss=innen(.011,.20), licht=innen(.030,.40);
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        bruch.dreieck(ecken[i+m],ecken[j+m],fuss[j],1.54,1.54,.56);
        bruch.dreieck(ecken[i+m],fuss[j],fuss[i],1.54,.56,.56);
        bruch.dreieck(fuss[i],fuss[j],licht[j],.56,.56,1.06);
        bruch.dreieck(fuss[i],licht[j],licht[i],.56,1.06,1.06);
        bruch.dreieck(licht[i],licht[j],[u,y,-.019],1.06);
      }
    }
    wand.fertig();bruch.fertig();grund.fertig();
    if(vorn) {
      balken('Sturz',0,2.365,-.115,[2.91,.17,.27],b.material('beton','#e1d6c6'),.011);
      for(const s of [-1,1]) balken('Torlaibung',s*1.347,1.14,-.120,[.094,2.28,.254],b.material('unterputz','#ccc0b0'));
    }
    // Risse setzen an der Ecke an und laufen mit abnehmender Breite aus.
    const verzweigung=mulberry(daten.muster.saat+seite+67);
    const risse=haut('Sturzriss',kern,2.1);
    function riss(x:number,y:number,dx:number,dy:number,w:number,zweig=true) {
      let links:Punkt=[x-w,y,-.0002],spalt:Punkt=[x,y,.0013],rechts:Punkt=[x+w,y,-.0002];
      const gabel=4+Math.floor(verzweigung()*12);
      const zweiterAst=verzweigung()<.32 ? 16+Math.floor(verzweigung()*4) : -1;
      for(let i=1;i<=21;i++) {
        x+=dx/21+dy*(zufall()-.48)*.086;
        y+=dy/21*(.45+1.1*zufall());
        const d=w*(1-i/22);
        const l:Punkt=[x-d,y,-.0002],m:Punkt=[x,y,.0013],r:Punkt=[x+d,y,-.0002];
        risse.dreieck(links,spalt,m,.21);risse.dreieck(links,m,l,.21);
        risse.dreieck(spalt,rechts,r,.10);risse.dreieck(spalt,r,m,.10);
        if(zweig && (i===gabel || i===zweiterAst)) {
          riss(x,y,-dx*(.19+verzweigung()*.58),dy*(.14+verzweigung()*.29),d*.58,false);
        }
        links=l;spalt=m;rechts=r;
      }
    }
    if(vorn) {
      riss(-1.45,2.445,-.246,.58,.006);
      riss(1.45,2.445,.27,1.12,.011);
      riss(-4.05-a,sturz,-.30,.72,.005);
      riss(4.05+a,sturz,.41,1.10,.009);
      riss(-2.05-a,sturz,-.17,.56,.006);
      riss(-2.05+a,sturz,-.29,.62,.007);
    } else riss(fenster[0]+a,sturz,.33,.79,.006);
    risse.fertig();
    for(const u of fenster) {
      const k=(name:string,x:number,y:number,z:number,mass:Punkt,m:T.MeshStandardMaterial|string,f=.005,r=0)=>balken(name,x+u,y,z,mass,m,f,r);
      const mitte=(bank+sturz)/2,hoehe=sturz-bank;
      const rand='#a29176', gummi='#342e25';
      const laibung=b.material('unterputz','#e1d8c6');
      for(const s of [-1,1]) {
        k('Laibung',s*(a+.028),mitte,-.142,[.056,hoehe,.298],laibung);
        k('Sturzflanke',0,mitte+s*(hoehe/2+.022),-.142,[a*2+.10,.044,.298],laibung);
      }
      k('Fensterbank',0,bank-.013,-.092,[2*a+.137,.043,.375],b.material('beton','#eee3d1'),.007,.086);
      k('Tropfkante',0,bank-.055,.087,[2*a+.134,.026,.015],rand);
      k('Innenbank',0,bank+.01,-.437,[2*a+.16,.041,.332],rand);
      k('Fensternische',0,mitte,-1.34,[2*a+.18,hoehe+.16,.038],b.material('putz','#d7cdb9'),0);
      for(const s of [-1,1]) {
        k('Raumflanke',s*(a+.018),mitte,-.804,[.036,hoehe,1.05],'#8e7c64',0);
        k('Nischenboden',0,mitte+s*(hoehe/2+.018),-.804,[a*2+.07,.036,1.05],'#584c40',0);
      }
      if(vorn) {
        // Einfassung der seitlichen Aufkantungen. Die Bank fällt um
        // knapp 9 mm je 10 cm Ausladung, der Rand führt das Wasser vor.
        for(const s of [-1,1]) {
          k('Bankabschluss',s*(a+.057),bank+.019,-.084,[.016,.031,.358],'#b3a68e',.005,.086);
        }
      }
      if(vorn && u!==-2.05) {
        // Innen an der Rückwand befestigte Stellage, sichtbar durch das Glas.
        const hoehe=u<0 ? 1.49 : 1.33;
        k('Wandbord',0,hoehe,-1.19,[2*a-.06,.035,.28],holz);
        for(const x of [-.24,.24]) k('Bordkonsole',x,hoehe-.085,-1.24,[.035,.14,.18],rand);
        for(let i=0;i<3;i++){
          const x=u+(u<0?1:-1)*(.055+i*.098), h=[.20,.13,.16][i];
          b.stab('Vorratsdose',[x,hoehe+.017,-1.17],[x,hoehe+h,-1.17],.043,i===1?'#947353':'#878579',10);
          b.stab('Dosendeckel',[x,hoehe+h-.004,-1.17],[x,hoehe+h+.011,-1.17],.045,gummi,10);
        }
      }
      if(vorn && u===-2.05) {
        for(const s of [-1,1]) k('Anschlagholz',s*.394,mitte,-.103,[.121,hoehe,.206],holz);
        for(let i=0;i<5;i++) {
          const y=bank+[.095,.333,.552,.793,1.025][i], winkel=[-.063,-.021,-.044,.101,.008][i]+(zufall()-.5)*.04;
          const breite=.998+zufall()*.087;
          const x=u+(zufall()-.5)*.06;
          const stoff=anstrich(['#efdbbd','#ddc6a9','#f4e3c9','#e5ccb1','#cbb397'][i],.31);
          b.brett('Nagelbrett',[x,y,.019],[breite,[.145,.181,.126,.136,.171][i]+.009*zufall(),.038],stoff,.006,[0,0,winkel]);
          for(const s of [-1,1]) for(const h of [-.040,.041]) {
            if(i===2 && s===-1 && h>0) continue;
            const nx=u+s*(.386+.035*(zufall()-.5)), ny=y+h+.016*(zufall()-.5)+Math.tan(winkel)*(nx-x);
            b.stab('Nagelrost',[nx,ny,.036],[nx,ny,.039],.009+.006*zufall(),'#6b432a',8);
            b.stab('Nagel',[nx,ny,-.045],[nx,ny,.042+.004*zufall()],.006,'#302c26',8);
          }
        }
        continue;
      }
      // 20 cm außen bis zum Blendrahmen. Die Dichtung liegt vor der Scheibe.
      for(const s of [-1,1]) {
        k('Blendrahmen',s*(a-.026),mitte,-.235,[.052,hoehe,.071],rand);
        k('Querprofil',0,mitte+s*(hoehe/2-.026),-.235,[a*2-.104,.052,.071],rand);
        const x=s*(a-.05)/2, f=a-.05;
        for(const t of [-1,1]) {
          k('Flügel',x+t*(f/2-.020),mitte,-.212,[.04,hoehe-.099,.059],profil);
          k('Glasdichtung',x+t*(f/2-.045),mitte,-.226,[.012,hoehe-.172,.016],gummi,0);
          k('Flügelriegel',x,mitte+t*(hoehe/2-.068),-.212,[f-.079,.039,.059],profil);
          k('Kittfalz',x,mitte+t*(hoehe/2-.092),-.226,[f-.076,.012,.016],gummi,0);
        }
        if(vorn) {
          // Wetterleiste über der äußeren Bank und gesonderte Glasleisten.
          k('Wetterschenkel',x,bank+.061,-.173,[f-.009,.032,.061],leistenlack,.006,.21);
          for(const t of [-1,1]) {
            k('Glasleiste',x+t*(f/2-.038),mitte,-.196,[.014,hoehe-.174,.04],leistenlack,.005);
            const achse=u+s*(a-.047), y=mitte+t*.389;
            b.stab('Fensterband',p(achse,y-.041,-.183),p(achse,y+.041,-.183),.011,'#968871',10);
          }
        }
        k('Glasscheibe',x,mitte,-.235,[f-.08,hoehe-.17,.006],glas,0);
      }
      k('Kämpfer',(a-.05)/2,mitte+.09,-.218,[a-.119,.034,.038],profil);
      k('Griffplatte',.023,mitte,-.175,[.032,.073,.021],gummi);
      b.stab('Griffhals',p(u+.023,mitte,-.172),p(u+.023,mitte,-.117),.012,rand,8);
      b.stab('Fenstergriff',p(u+.023,mitte,-.117),p(u+.023,mitte-.111,-.117),.011,profil,8);
      if(vorn && u<0) {
        for(const s of [-1,1]) {
          const x=u+s*.202, y=bank+.03;
          const topf=new T.CylinderGeometry(.094,.066,.148,12);
          b.teil('Tontopf',topf,'#a86947',new T.Matrix4().makeTranslation(x,y+.074,-.39));
          b.stab('Topfrand',[x,y+.127,-.39],[x,y+.154,-.39],.098,'#b0754b',16);
          b.stab('Topferde',[x,y+.153,-.39],[x,y+.155,-.39],.087,'#36261c',16);
          for(let i=0;i<16;i++) {
            const t=i*2.399, l=.079+.074*zufall(), h=.08+zufall()*(s===1?.32:.18);
            const wurzel:Punkt=[x,y+.15,-.39];
            const blatt:Punkt=[x+l*cos(t),y+.15+h,-.39+l*.77*sin(t)];
            const mitte:Punkt=[x+l*.55*cos(t),y+.15+h*.7,-.39+l*.42*sin(t)];
            b.stab('Blattstiel',wurzel,mitte,.003,'#758336',5);
            const q=new T.Vector3(...blatt).sub(new T.Vector3(...mitte));
            const ort=new T.Vector3(...mitte).addScaledVector(q,.48);
            const drehung=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),q.clone().normalize());
            const matrix=new T.Matrix4().compose(ort,drehung,new T.Vector3(.025,q.length()*.63,.009));
            b.teil('Topfblatt',blattForm,zufall()<.5?'#86923a':'#5b7428',matrix);
          }
        }
      }
    }
  }
  return schatten;
}
