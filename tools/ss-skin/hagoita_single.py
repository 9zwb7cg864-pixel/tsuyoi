# 羽子板：Tripoの1本（表と裏の両面に絵がある）をラケットの向き・長さ(全長0.782)に合わせてゲーム用に
# 使い方: node decode.mjs src/hagoita/hagoita_tsuru_tripo.glb /tmp/t.glb; python3 hagoita_single.py ../../sausage-smash/hagoita.glb /tmp/t.glb
import sys,io,json,struct,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from hagoita_glb import load
import numpy as np
from PIL import Image
_,o=load(sys.argv[2]);P,UV,I,img=o[0]
y=P[:,1];s=0.782/(y.max()-y.min())
G=np.stack([P[:,2]*s,P[:,0]*s,(y-y.min())*s-0.072],1).astype(np.float32)
print('game bbox',G.min(0),G.max(0))
buf=io.BytesIO();img.resize((2048,2048),Image.LANCZOS).save(buf,'JPEG',quality=90);jp=buf.getvalue()
pos=G.tobytes();uv=UV.astype(np.float32).tobytes();ix=I.astype(np.uint32).tobytes()
def pad(b):return b+b'\0'*((4-len(b)%4)%4)
bins=[pad(pos),pad(uv),pad(ix),pad(jp)];offs=np.cumsum([0]+[len(b) for b in bins])
j={'asset':{'version':'2.0'},'buffers':[{'byteLength':int(offs[-1])}],
 'bufferViews':[{'buffer':0,'byteOffset':int(offs[k]),'byteLength':len(bins[k])} for k in range(3)]+[{'buffer':0,'byteOffset':int(offs[3]),'byteLength':len(jp)}],
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(G),'type':'VEC3','min':G.min(0).tolist(),'max':G.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(G),'type':'VEC2'},{'bufferView':2,'componentType':5125,'count':I.size,'type':'SCALAR'}],
 'images':[{'bufferView':3,'mimeType':'image/jpeg'}],'textures':[{'source':0}],'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'TEXCOORD_0':1},'indices':2,'material':0}]}],'nodes':[{'mesh':0}],'scenes':[{'nodes':[0]}],'scene':0}
js=pad(json.dumps(j).encode()).replace(b'\0',b' ');binb=b''.join(bins)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(binb))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(binb))+b'BIN\0'+binb
open(sys.argv[1],'wb').write(out);print('wrote',len(out))
