import dorf from '../../content/dorfheute.json';
import * as THREE from 'three';
import type { Musterbau, Punkt } from './Musterbau.js';

/** Der flache Scan liefert Schienen, Schraubenköpfe, Endleiste und Wickelkasten.
 * Die Fotokarte enthält 30 Profile. Pro Blechfeld eine Sicke, deren
 * Vertiefung direkt auf die Fuge fällt. Die Stoßstelle verzieht mehrere Profile. */
function rolltor(b:Musterbau) {
  const pos:number[] = [], uv:number[] = [], index:number[] = [], farbe:number[] = [];
  // Höhe im Feld, Vorsprung in m und Lage innerhalb eines Fotoprofils.
  const profil = [[0,0,0],[.046,.009,.21],[.29,.009,.36],[.54,.009,.52],
    [.76,.009,.68],[.94,.008,.79],[1,0,1]];
  const spalten = [-1.257,-1.207,-1.18,-1.153,-1.07,-.82,-.62,-.54,-.48,-.42,-.34,-.24,-.14,
    -.07,0,.065,.13,.21,.31,.40,.48,.56,.67,.78,1.08,1.145,1.18,1.208,1.257];
  const anzahl=6;
  for(let i=0;i<anzahl;i++) {
    const anfang=pos.length/3, n=spalten.length;
    for(const [h,tiefe,q] of profil) for(const x of spalten) {
      const v=(i+h)/anzahl;
      // Bleibende Verformung als Setzung in m: breite Mulde mit
      // schräger Knicklinie und leicht aufgeworfenem unterem Rand.
      // Die Falze versteifen das Profil, beide Seiten derselben Fuge
      // erhalten denselben Versatz. Zur Schiene hin bleibt es gerade.
      const kerbe=v-.39+.31*x+.052*Math.sin(10*x);
      const feld=Math.exp(-((x/.48)**4));
      const beule=feld*Math.exp(-((kerbe/.132)**2));
      const knick=feld*Math.exp(-((kerbe/.045)**2));
      const wulst=feld*Math.exp(-(((kerbe+.124)/.046)**2));
      const kante=Math.exp(-(((x+.47)/.08)**2)-(((v-.62)/.12)**2));
      const nachgiebig=1-.61*Math.cos(Math.PI*h)**2;
      const versatz=.022*beule+nachgiebig*(.025*knick+.014*kante-.011*wulst);
      pos.push(x,1.28+v,-.295+tiefe-versatz);
      uv.push(x/2.514+.5,(12.5+i+q)/30);
      const rand=Math.abs(x);
      const naesse=(1-.59*v)*(.64+.3*Math.sin(7*x+1.68*i));
      const rost=naesse*((rand>1.14 ? .35 : 0)+(rand===1.18 ? .48 : 0)+(h<.13 ? .17 : 0));
      const lack=.97-.07*knick-.09*kante-.14*(1-v)**6;
      // Linearer Ausgleich für Himmelslicht auf dem Blech, ort-0
      // Runde 12 (Leitung). Rost und Beule modulieren den Lack weiter.
      farbe.push(1.209*lack*(1-.12*rost),.926*lack*(1-.75*rost),.646*lack*(1-rost));
    }
    for(let k=0;k<profil.length-1;k++) {
      const start=anfang+k*n;
      for(let j=start;j<start+n-1;j++) index.push(j,j+1,j+n,j+n,j+1,j+n+1);
    }
    for(const x of [-1.18,1.18]) {
      const y=1.28+(i+.54)/anzahl;
      b.stab('Endniet',[x,y,-.29],[x,y,-.282],.009,'#6c5343',8);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(farbe,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const stahl=b.material('tor');
  stahl.normalScale.setScalar(.32);
  stahl.vertexColors=true;
  b.teil('Torlamellen',geo,stahl);
  // Die Blechinnenseite folgt den Dellen. 1,5 mm Wandstärke, die Ränder
  // stecken in Schiene, Kasten und Endleiste.
  const innen=geo.clone().translate(0,0,-.0015);
  innen.setIndex(index.map((wert,i)=>i%3===0?wert:index[i%3===1?i+1:i-1]));
  innen.computeVertexNormals();
  b.teil('Panzer innen',innen,'#70685f');
  b.brett('Tordichtung',[0,1.226,-.291],[2.515,.012,.021],'#28231e',.004);
  // Der Zuggriff überbrückt die beiden im Scan vorhandenen Zapfen.
  b.stab('Torgriff',[-.237,1.255,-.255],[.237,1.255,-.255],.011,'#443f39',12);
  for(const x of [-1,1]) {
    const kante=x*1.18;
    b.stab('Schnittrost',[kante,1.255,-.284],[kante,1.255,-.28],.019,'#744326',9);
    b.stab('Niet',[kante,1.255,-.281],[kante,1.255,-.276],.01,'#8e826e');
    b.brett('Schiene',[x*1.266,1.14,-.268],[.04,2.28,.022],'#9e9589',.005);
    b.brett('Torwinkel',[x*1.293,1.14,-.27],[.014,2.28,.071],'#817669',.005);
    for(const y of [.054,.77,1.486,2.204]) {
      b.stab('Schraubenrost',[x*1.263,y,-.258],[x*1.263,y,-.255],.015,'#6f4129',9);
      b.stab('Schienenbolzen',[x*1.263,y,-.256],[x*1.263,y,-.249],.009,'#999184');
    }
  }
  b.brett('Schwelle',[0,-.071,-.032],[2.6,.142,.365],b.material('beton','#ebe3da'),.008);
  // Vorbeton bis ins Gelände. Abrieb zur Mitte hin, Entwässerung nach außen.
  const rampe=new THREE.BoxGeometry(2.592,.105,.20,18,1,1);
  const punkte=rampe.attributes.position;
  for(let i=0;i<punkte.count;i++){
    const x=punkte.getX(i),t=punkte.getZ(i)/.20+.5;
    const tritt=Math.exp(-(((x+.18)/.52)**2));
    punkte.setY(i,punkte.getY(i)>0 ? -.006-.059*t-.009*tritt*Math.sin(Math.PI*t/2) : -.14);
  }
  rampe.computeVertexNormals();
  b.teil('Anlauf',rampe,b.material('beton','#e8d8c0'),new THREE.Matrix4().makeTranslation(0,0,.23));
  b.brett('Schwellenprofil',[0,.002,.083],[2.588,.007,.08],'#756957',.003);
}

export function musterwerkstatt(b:Musterbau):void {
  /** Standfläche nach Drehung neu bestimmen, gerade bei Werkzeugen. */
  function stelle(name:string,ort:Punkt,drehung:Punkt=[0,0,0],mass:Punkt=[1,1,1]) {
    const teil=b.modell(name);
    teil.rotation.set(...drehung);
    teil.scale.set(...mass);
    const box=new THREE.Box3().setFromObject(teil,true);
    const mitte=box.getCenter(new THREE.Vector3());
    teil.position.set(ort[0]-mitte.x,ort[1]-box.min.y,ort[2]-mitte.z);
    b.gruppe.add(teil);
    return teil;
  }
  stelle('rollershutter_door',[0,0,-.409]);
  rolltor(b);
  const holz=b.material('holz','#9e896d'), beton=b.material('beton','#b3a797');
  b.brett('Werkstattboden',[0,-.065,-.989],[2.75,.13,1.55],beton,.005);
  b.brett('Rückwand',[0,1.32,-1.80],[2.75,2.64,.08],beton);
  for(const seite of [-1,1]) {
    b.brett('Seitenwand',[1.34*seite,1.32,-1.005],[.08,2.64,1.51],beton);
  }
  b.brett('Werkstattdecke',[0,2.66,-1.005],[2.75,.04,1.51],'#453d35');
  for(const x of [-1.125,.055]) for(const z of [-1.605,-1.083]) {
    b.brett('Bankbein',[x,.374,z],[.748,.089,.089],holz,.006,[0,0,Math.PI/2]);
    b.stab('Schlossschraube',[x,.698,z+.04],[x,.698,z+.052],.011,'#473629');
  }
  for(const x of [-1.125,.055]) b.brett('Querriegel',[x,.694,-1.344],[.08,.108,.445],holz,.005);
  for(const z of [-1.605,-1.083]) b.brett('Bankzarge',[-.535,.694,z],[1.104,.108,.054],holz,.005);
  for(let i=0;i<3;i++) b.brett('Arbeitsplatte',[-.535,.783,-1.578+i*.234],[1.41,.07,.233],holz,.007);
  stelle('wooden_crate_01',[-.61,0,-1.295],[0,-.051,0]);
  stelle('metal_toolbox',[-.953,.818,-1.487],[0,.12,0]);
  stelle('handsaw_wood',[-.354,.818,-1.48],[0,Math.PI/2,Math.PI/2]);
  stelle('cross_pein_hammer',[-.238,.818,-1.163],[Math.PI/2,0,-1.112]);
  stelle('adjustable_wrench',[-.68,.818,-1.143],[Math.PI/2,0,1.74]);
  const regal=stelle('Shelf_01',[.745,0,-1.5121],[0,0,0],[1,1,1.93]);
  // Der Scan war im dunklen Raum zusätzlich auf 43 % getönt.
  regal.traverse(o=>{
    if(o instanceof THREE.Mesh) o.material.color.setRGB(.86,.81,.72);
  });
  stelle('plastic_crate_02',[.693,.139702,-1.50],[0,0,0],[.77,.77,.77]);
  stelle('plastic_crate_02',[.849,.379351,-1.50],[0,Math.PI,0],[.93,.93,.93]);
  stelle('wooden_crate_01',[.655,.660805,-1.448],[0,-.077,0],[.659,.659,.659]);
  const {hoeheM,staerkeCd,reichweiteM}=dorf.muster.leuchte;
  b.brett('Lampenkonsole',[-.565,hoeheM,-1.695],[.273,.138,.13],'#4a433a',.008);
  stelle('industrial_wall_lamp',[-.565,hoeheM-.097,-1.581],[0,0,Math.PI/2],[.71,.71,.71]);
  b.stab('Lampenleitung',[-.82,hoeheM,-1.747],[-.82,2.64,-1.747],.007,'#2c221b');
  b.stab('Anschluss',[-.82,hoeheM,-1.747],[-.69,hoeheM,-1.747],.007,'#2c221b');
  const licht=new THREE.PointLight('#ffce90',staerkeCd,reichweiteM,2);
  licht.name='Arbeitslicht';
  licht.position.set(-.565,hoeheM,-1.496);
  b.gruppe.add(licht);
  const x=-5.584,z=.399,y=b.boden(x,z);
  // UV-gebleichter Kunststoff. Pigment und Schmutz aus dem Scan bleiben
  // sichtbar, angelagerter heller Staub erhöht die diffuse Rückstrahlung.
  stelle('Barrel_02',[x,y,z]).traverse(o=>{
    if(!(o instanceof THREE.Mesh)) return;
    const m:THREE.MeshStandardMaterial=o.material;
    m.color.setRGB(1,1,1);
    m.metalness=0;
    m.roughnessMap=null;
    m.roughness=.69;
    m.aoMapIntensity=.48;
    m.customProgramCacheKey=()=>'Fasslack1684';
    o.geometry.computeBoundingBox();
    const unten=o.geometry.boundingBox!.min.y;
    m.onBeforeCompile=shader=>{
      shader.vertexShader='varying float vFassHoehe;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFassHoehe = position.y - ${unten.toFixed(5)};
      `);
      shader.fragmentShader='varying float vFassHoehe;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        // Der obere Mantel bleicht aus, unter dem Rollrand und am
        // verschmutzten Fuß bleibt der Kunststoff dunkler.
        float trocken = smoothstep(.025,.20,vFassHoehe)*(1.-smoothstep(.76,.84,vFassHoehe));
        float kreide = .27 + .23 * smoothstep(.015,.14,diffuseColor.b) + .17*trocken;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.33,.41),kreide);
        diffuseColor.rgb *= mix(vec3(.78,.66,.54),vec3(1.),smoothstep(.01,.13,vFassHoehe));
      `);
    };
  });
  const wasser=new THREE.MeshStandardMaterial({color:'#39443f',roughness:.16,metalness:.1});
  // Vom Scan abgenommenes Profil in Metern. Die Wand schließt innen an
  // die Falz an. 86 mm Freibord bis zur waagerechten Wasserfläche.
  const amFass=new THREE.Matrix4().makeTranslation(x,y,z);
  function drehteil(profil:[number,number][]) {
    return new THREE.LatheGeometry(profil.map(([r,h])=>new THREE.Vector2(r,h)),26);
  }
  b.teil('Regenwasser',drehteil([
    [0,.021],[.119,.021],[.21,.04],[.234,.132],[.24,.22],[.24,.618],
    [.231,.732],[.218,.794],[0,.794],
  ]),wasser,amFass);
  const innen=drehteil([[.196,.875],[.19,.875],[.192,.846],[.209,.799],[.219,.783]]);
  b.teil('Fass innen',innen,'#172632',amFass);
}
