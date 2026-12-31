// Lokale, netzunabhängige Vorschau. Die alten Modelle sind optional und bleiben außerhalb des Spielpakets.
import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const rollen = ['brachgaengerin', 'marionettenfuchs', 'flussvater'];
const {values, positionals:[ausgabe, ...alt]} = parseArgs({
  allowPositionals:true, options:{duo:{type:'boolean'}, tageslicht:{type:'boolean'}, zielbilder:{type:'boolean'}, entwurf:{type:'string'}, rohbau:{type:'string'}, rolle:{type:'string'}},
});
const duo = !!values.duo;
if (values.tageslicht && !duo) throw Error('--tageslicht erfordert --duo');
if (duo) {
  if (!values.entwurf || values.rolle || values.rohbau)
    throw Error('--duo benötigt --entwurf mit brachgaengerin.glb und rotfuchs.glb');
  rollen.splice(1,2,'rotfuchs');
}
const rohbau = rollen.indexOf(values.rolle);
if (!ausgabe?.endsWith('.html') || ![0, rollen.length].includes(alt.length) ||
    ((values.rolle !== undefined || values.rohbau !== undefined) && (rohbau<0 || !values.rohbau)))
  throw Error('node tools/mess/werkstatt.mjs [--zielbilder] [--duo] [--entwurf Ordner] [--rolle '+rollen.join('|')+' --rohbau Modell.glb] Ziel.html [Mensch-alt.glb Fuchs-alt.glb'+(duo?'':' Regent-alt.glb')+']');
const basis = new URL('../../', import.meta.url);
const himmel = values.tageslicht ? await readFile(new URL('public/himmel/alps_field_1k.hdr',basis),'base64') : '';
const neu = rollen.map(n =>
  values.entwurf ? resolve(values.entwurf,n+'.glb') : new URL('assets/referenz/' + n + '.glb', basis));
if (rohbau>=0) neu[rohbau] = resolve(values.rohbau);
const ziele = values.zielbilder || rohbau>=0 ? await Promise.all(['brachgaengerin-studie-01', duo?'spuerfuchs-studie-01':'spuerfuchs-studie-06', 'flussvater-studie-02'].slice(0,rollen.length)
  .map(n=>readFile(new URL('docs/bilder/'+(n==='brachgaengerin-studie-01'||n==='spuerfuchs-studie-06'?'zielbild':'messvorlage')+'/g150-'+n+'.png',basis),'base64'))) : [];
const dateien = [...neu, ...alt.map(p => resolve(p)), new URL('public/figuren/held/held-clips.glb', basis)];
const daten = await Promise.all(dateien.map(async pfad => {
  const b = await readFile(pfad);
  if (b.toString('ascii', 0, 4) !== 'glTF' || b.readUInt32LE(8) !== b.length) throw Error(String(pfad));
  const modell = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  if ([...modell.buffers, ...modell.images ?? []].some(q => q.uri))
    throw Error('Nur eingebettete Quellen zulässig.');
  return b.toString('base64');
}));
const {outputFiles} = await build({
  entryPoints:[fileURLToPath(new URL('werkstatt-blick.mjs', import.meta.url))],
  bundle:true, write:false, minify:true, platform:'browser', target:'es2022',
});
await writeFile(ausgabe, `<!doctype html><html lang="de"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>BRACHLAND · Modellwerkstatt</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#111719;color:#ece9de;font:15px system-ui;display:grid;grid-template-rows:auto 1fr auto;height:100dvh}
header,footer,nav{display:flex;align-items:center;flex-wrap:wrap;gap:8px}header,footer{padding:14px 3vw;justify-content:space-between}
b{font:600 19px Georgia;letter-spacing:.18em}small{color:#c1b498;letter-spacing:.09em}
main{position:relative;background:radial-gradient(ellipse at 48% 39%,#555952,#2b3536 53%,#12191a);min-height:0}
section{display:grid;min-height:0;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
aside{position:relative;min-height:0;background:#232825}
aside svg{position:absolute;width:100%;height:100%}
aside span,main span{position:absolute;top:10px;left:12px;padding:5px 10px;background:#111719d9;color:#eedab4;letter-spacing:.1em;font-size:12px;pointer-events:none}
@media(max-aspect-ratio:1/1){section{grid-auto-flow:row;grid-auto-rows:minmax(0,1fr)}}
canvas{position:absolute;inset:0;touch-action:none;width:100%;height:100%;cursor:grab}
button,select{cursor:pointer;background:#202927;color:inherit;font:inherit;border:1px solid #57605a;border-radius:4px;padding:8px 12px}
[aria-pressed=true],button:hover{background:#e2cca0;color:#131810}output{position:absolute;left:3vw;bottom:15px;pointer-events:none;text-shadow:0 1px 5px #000}
@media(max-width:650px){body{font-size:13px}header,footer{padding:9px}button,select{padding:7px}small{font-size:10px}nav{gap:4px}}
</style>
<header><b>BRACHLAND</b><nav id="wahl"><button>Brachgängerin</button>${duo?'<button>Rotfuchs</button>':'<button>Spürfuchs</button><button>Flussvater</button>'}</nav>
<small>${himmel?'TAGESLICHT':'STUDIOLICHT'} · 3D</small></header>
<section><aside hidden><svg role="img" aria-label="Gestaltungsziel"><defs><clipPath id="schnitt"><rect/></clipPath></defs><image clip-path="url(#schnitt)"/></svg><span>ZIELBILD</span></aside>
<main data-rohbau="${rohbau}"><canvas></canvas><span id="material">3D-MODELL</span><output role="status">Modelle laden …</output></main></section>
<footer><nav><button id="alt" ${alt.length?'':'hidden'}>Vorher</button><button id="neu">Nachher</button>
<select aria-label="Bewegung"></select><button id="pause">Pause</button></nav>
<nav><button id="ziel" ${ziele.length?'':'hidden'}>Zielbild</button><button id="ton">Tonmodell</button>
<button id="nah">Detail</button><button id="start">Ansicht zurücksetzen</button><small>Ziehen zum Drehen</small></nav></footer>
<script id="ziele" type="application/json">${JSON.stringify(ziele)}</script>
<script id="himmel" type="application/octet-stream">${himmel}</script>
<script id="daten" type="application/json">${JSON.stringify(daten)}</script>
<script>${outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')}</script></html>`, { flag:'wx' });
