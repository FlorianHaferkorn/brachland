"""Hautbild des Wirts aus seinem Modell holen: kopfbild.png im Arbeitsordner."""
from kam import *; import io, struct
from PIL import Image
b=open(C+'public/figuren/held/m-wirt-schneider.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); ab=20+n+8
m=next(x for x in j['meshes'] if any(k.get('mesh')==j['meshes'].index(x) and k.get('name')=='Kopf' for k in j['nodes'])); t=j['textures'][j['materials'][m['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]
v=j['bufferViews'][j['images'][t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))]['bufferView']]; Image.open(io.BytesIO(b[ab+v.get('byteOffset',0):][:v['byteLength']])).convert('RGB').save(W+'kopfbild.png')
