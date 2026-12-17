# Run from the repo root after adding or replacing product photos:  python3 tools/dims.py .
# appends (or refreshes) JCVD.dims = {image: [w, h]} for every product photo, so pages know portrait vs landscape before loading
import re, json, sys
from PIL import Image
root=sys.argv[1]; p=root+'/assets/content.js'; s=open(p).read()
s=re.sub(r'\n?/\* product photo sizes.*?\*/\nwindow\.JCVD\.dims = \{.*?\};\n','',s,flags=re.S)
names=set(re.findall(r'"([\w.+-]+\.(?:jpg|jpeg|png|webp|mp4))"',s))
d={}
for n in sorted(names):
    f=root+'/assets/img/'+(n.replace('.mp4','-poster.jpg') if n.endswith('.mp4') else n)
    try: im=Image.open(f); d[n]=list(im.size)
    except Exception: pass
s=s.rstrip('\n')+'\n/* product photo sizes (generated) */\nwindow.JCVD.dims = '+json.dumps(d,separators=(',',':'))+';\n'
open(p,'w').write(s); print(len(d))
