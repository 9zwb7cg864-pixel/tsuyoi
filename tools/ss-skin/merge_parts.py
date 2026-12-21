# Tripoの部品20個を1つのメッシュ＋1枚の絵にまとめる（build_cosが1メッシュしか読めないため）
import numpy as np,sys,json,struct,io
from PIL import Image
parts=list(np.load('/tmp/v5/parts.npy',allow_pickle=True))
drop=set(sys.argv[2].split(',')) if len(sys.argv)>2 and sys.argv[2] else set()
parts=[q for q in parts if q['name'] not in drop]
# 目の部品を捨てたとき：Tripoが頭の絵に描いた目のあと（オレンジでない所）を頭のオレンジで塗る
if 'tripo_part_7' in drop:
    for q in parts:
        if q['name']=='tripo_part_8':
            im=q['img'].astype(int); med=np.median(im.reshape(-1,3),0)
            bad=np.abs(im-med).sum(2)>90; im[bad]=med; q['img']=im.astype(np.uint8); print('head repaint px',bad.sum())
A=4096
def target(q):
    s=q['img'].shape[0]
    if q['name']=='tripo_part_0': return 2560
    if q['name']=='tripo_part_1': return 1536
    return min(s,1024) if s>=2048 else min(s,512 if s>=1024 else 256)
order=sorted(parts,key=lambda q:-target(q))
atlas=Image.new('RGB',(A,A),(0,0,0));x=y=rowh=0;rects={}
for q in order:
    t=target(q)
    if x+t>A: x=0;y+=rowh;rowh=0
    rects[q['name']]=(x,y,t);atlas.paste(Image.fromarray(q['img']).resize((t,t),Image.LANCZOS),(x,y));x+=t;rowh=max(rowh,t)
assert y+rowh<=A,(y,rowh)
Ps=[];UVs=[];Is=[];off=0
for q in parts:
    x0,y0,t=rects[q['name']];uv=np.clip(q['UV'],0,1)
    UVs.append(np.c_[(x0+uv[:,0]*t)/A,(y0+uv[:,1]*t)/A]);Ps.append(q['P']);Is.append(q['I']+off);off+=len(q['P'])
P=np.concatenate(Ps).astype(np.float32);UV=np.concatenate(UVs).astype(np.float32);I=np.concatenate(Is).astype(np.uint32).ravel()
bio=io.BytesIO();atlas.save(bio,'JPEG',quality=95);jpg=bio.getvalue()
ch=[];views=[]
def add(d,tg=None):
    o=sum(len(c) for c in ch);ch.append(d+b'\0'*(-len(d)%4));v={'buffer':0,'byteOffset':o,'byteLength':len(d)}
    if tg:v['target']=tg
    views.append(v);return len(views)-1
iv=add(jpg);pv=add(P.tobytes(),34962);uvv=add(UV.tobytes(),34962);ixv=add(I.tobytes(),34963)
J={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':1,'TEXCOORD_0':2},'indices':0,'material':0}]}],
 'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0}}],'textures':[{'source':0}],'images':[{'bufferView':iv,'mimeType':'image/jpeg'}],
 'accessors':[{'bufferView':ixv,'componentType':5125,'count':len(I),'type':'SCALAR'},
  {'bufferView':pv,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},
  {'bufferView':uvv,'componentType':5126,'count':len(UV),'type':'VEC2'}],
 'bufferViews':views,'buffers':[{'byteLength':sum(len(c) for c in ch)}]}
js=json.dumps(J).encode();js+=b' '*(-len(js)%4);bn=b''.join(ch)
open(sys.argv[1],'wb').write(b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(bn))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(bn))+b'BIN\0'+bn)
print('verts',len(P),'faces',len(I)//3,'rects',rects)
