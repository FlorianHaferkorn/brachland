import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import sharp from 'sharp';

import { tmpdir } from 'node:os';
const pfad = p=>fileURLToPath(new URL(p,import.meta.url));
const werkzeug = pfad('./blender-referenz01.mjs');
const mensch = pfad('../../assets/referenz/brachgaengerin.glb');
const fuchs = pfad('../../assets/referenz/marionettenfuchs.glb');
const fisch = pfad('../../assets/referenz/flussvater.glb');
const lokal = tmpdir();
const laufe = (marionettenfuchs,flussvater) => {
  const lauf = spawnSync(process.execPath,[werkzeug,'--brachgaengerin',mensch,
    '--marionettenfuchs',marionettenfuchs,'--flussvater',flussvater],{
    encoding:'utf8', env:{...process.env,TMPDIR:lokal}, maxBuffer:24*1024*1024,
  });
  assert.ifError(lauf.error);
  assert(!lauf.stderr,lauf.stderr);
  return { status:lauf.status, berichte:JSON.parse(lauf.stdout) };
};

const JSON_TYP = 0x4e4f534a, BIN_TYP = 0x004e4942;
function teil(roh, typ, fuellung) {
  const groesse = Math.ceil(roh.length/4)*4;
  const bytes = Buffer.alloc(8+groesse,fuellung);
  bytes.writeUInt32LE(groesse,0);
  bytes.writeUInt32LE(typ,4);
  roh.copy(bytes,8);
  return bytes;
}

async function variiere(datei, ausgabe, aendere) {
  const bytes = await readFile(datei);
  const ende = 20 + bytes.readUInt32LE(12);
  const daten = JSON.parse(bytes.toString('utf8',20,ende));
  let bin = bytes.subarray(ende+8,ende+8+daten.buffers[0].byteLength);
  await aendere(daten,(bild) => {
    const vor = Math.ceil(bin.length/4)*4;
    const index = daten.bufferViews.length;
    daten.bufferViews.push({buffer:0,byteOffset:vor,byteLength:bild.length});
    bin = Buffer.concat([bin,Buffer.alloc(vor-bin.length),bild]);
    return index;
  });
  daten.buffers[0].byteLength = bin.length;
  const teile = [teil(Buffer.from(JSON.stringify(daten)),JSON_TYP,32),teil(bin,BIN_TYP,0)];
  const kopf = Buffer.from(bytes.subarray(0,12));
  kopf.writeUInt32LE(12+teile.reduce((summe,t)=>summe+t.length,0),8);
  await writeFile(ausgabe,Buffer.concat([kopf,...teile]),{flag:'wx'});
}

test('Drei Referenzen einschließlich externer Bewegungen bestehen', () => {
  const {status,berichte} = laufe(fuchs,fisch);
  assert.equal(berichte.length,3);
  assert.equal(status,0);
  assert(berichte.every(b=>b.spielbefunde.length===0 && b.materialSollBefunde.length===0));
});

test('Vertauschte Pigment- und Rauheitskarten des Welses fallen auf', async t=>{
  const ordner = await mkdtemp(join(lokal,'wels-'));
  t.after(()=>rm(ordner,{recursive:true,force:true}));
  const ziel = join(ordner,'vertauscht.glb');
  await variiere(fisch,ziel, d=>{
    const p = d.materials.find(m=>m.name==='Schleimhaut Wels').pbrMetallicRoughness;
    [p.baseColorTexture, p.metallicRoughnessTexture] = [p.metallicRoughnessTexture, p.baseColorTexture];
  });
  const {status,berichte} = laufe(fuchs,ziel);
  assert.equal(status,1);
  assert(berichte[2].materialSollBefunde.some(e=>e.art==='wels-rauheit-fremdkanal'));
});

test('Schwarze Normalmap, verwaistes Bild und getauschte Clips gleicher Namen fallen separat auf',async t=>{
  const ordner = await mkdtemp(join(lokal,'fuchs-'));
  t.after(()=>rm(ordner,{recursive:true,force:true}));
  const kontrollfall = join(ordner,'fuchs-negativ.glb');
  await variiere(fuchs,kontrollfall,async(d,anhaengen)=>{
    const material = d.materials.find(m=>m.name==='Schwerer schwarzer Myzelfilz');
    assert(material?.normalTexture);
    const textur = d.textures[material.normalTexture.index];
    const png = await sharp({create:{width:8,height:8,channels:3,background:'#000000'}}).png().toBuffer();
    const bufferView = anhaengen(png);
    d.images[textur.source] = {bufferView,mimeType:'image/png',name:'QA-Nullnormale'};
    d.images.push({bufferView,mimeType:'image/png',name:'QA-verwaist'});
    const halt = d.animations.find(a=>a.name==='Halt');
    const trab = d.animations.find(a=>a.name==='Trab');
    [halt.name,trab.name] = [trab.name,halt.name];
  });
  const {status,berichte} = laufe(kontrollfall,fisch);
  assert.equal(status,1);
  const b = berichte.find(b=>b.id==='marionettenfuchs');
  assert.deepEqual(b.spielbefunde.map(b=>b.art),['clipdaten-weichen-ab']);
  assert(b.materialSollBefunde.some(e=>e.art==='bildkanal-konstant' && e.karte==='normal' && e.bild.name==='QA-Nullnormale'));
  assert(b.materialSollBefunde.some(e=>e.art==='bild-ungebunden' && e.bild.name==='QA-verwaist'));
  assert.deepEqual(b.materialkanaele.find(x=>x.bild.name==='QA-Nullnormale').rgb,[[0,0],[0,0],[0,0]]);
});
