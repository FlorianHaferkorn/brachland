"""pose.json in content/lebendig.json übernehmen (nur becken, fuesse, dreh, handmass des Wirts)."""
from kam import *; import re, os
p=json.load(open(W+'pose.json')); f=C+'content/lebendig.json'; s=open(f).read(); J=json.loads(s); v=J['bewohner']['dorf-wirt']['handanlage']['vorbild']; r=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/ausgang.json'))['loesung']
b=p['o']['pelvis']; v['fuesse']['ort']=[round(r['fuesse']['ort'][0]+b[0]-r['becken'][0],4),round(r['fuesse']['ort'][1]+b[2]-r['becken'][2],4)]; v['becken']=[round(x,6) for x in b]; v['handmass']=.86
for n in v['dreh']: v['dreh'][n]=[round(x,7) for x in p['d'][n]]
ind=re.search(r'\n( +)"',s).group(1); neu=json.dumps(J,ensure_ascii=False,indent=len(ind))+('\n' if s.endswith('\n') else ''); alt=json.dumps(json.loads(s),ensure_ascii=False,indent=len(ind))+('\n' if s.endswith('\n') else '')
if alt==s: open(f,'w').write(neu); print('geschrieben, Schreibweise gleich')
else:  # Zeilenform erhalten: nur den Wert von vorbild tauschen
    i=s.index('"vorbild"',s.index('"dorf-wirt"')); a=s.index('{',i); _,e=json.JSONDecoder().raw_decode(s[a:]); s2=s[:a]+json.dumps(v,ensure_ascii=False,separators=(',',':') if '":"' in s[a:a+e] or '":{' in s[a:a+e] else (', ',': '))+s[a+e:]; assert json.loads(s2)==J; open(f,'w').write(s2); print('nur vorbild getauscht')
print(v['becken'],v['fuesse'])
