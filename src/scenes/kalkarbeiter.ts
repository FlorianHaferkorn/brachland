/** D1702. Die Spielschleife wartet nicht auf die beiden Hochpässe. */
import { kalkfilter } from '../world/kalkfilter.js';

self.onmessage=({data}:{data:{bild:ImageBitmap;alt:boolean}})=>{
  const {bild,alt}=data;
  const {width:b,height:h}=bild;
  const stift=new OffscreenCanvas(b,h).getContext('2d',{alpha:false})!;
  stift.drawImage(bild,0,0);
  bild.close();
  const farbe=stift.getImageData(0,0,b,h);
  kalkfilter(farbe.data,b,alt);
  self.postMessage(farbe,{transfer:[farbe.data.buffer]});
};
