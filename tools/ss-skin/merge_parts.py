# Tripoの部品20個を1つのメッシュ＋1枚の絵にまとめる（build_cosが1メッシュしか読めないため）
import numpy as np,sys,json,struct,io
from PIL import Image
parts=list(np.load('/tmp/v5/parts.npy',allow_pickle=True))
drop=set(sys.argv[2].split(',')) if len(sys.argv)>2 and sys.argv[2] else set()
parts=[q for q in parts if q['name'] not in drop]
import os
# 頭の目の所の穴をふさぐ（目の部品を捨てると穴から中の黒いえりが見え、ふちの縁取りが線になった 12/21）
def cap_holes(q, ymin=0.2):
    P=q['P'];I=q['I'];UV=q['UV']
    _,inv=np.unique(np.round(P,5),axis=0,return_inverse=True);inv=inv.ravel()
    rep={}
    for i,v in enumerate(inv): rep.setdefault(v,i)
    E=np.r_[I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]];key=np.sort(inv[E],1)
    u,c=np.unique(key,axis=0,return_counts=True);b=u[c==1]
    from collections import defaultdict
    adj=defaultdict(list)
    for a_,b_ in b: adj[a_].append(b_);adj[b_].append(a_)
    seen=set();nP=[P];nU=[UV];nI=[I];n0=len(P);cnt=0
    ctr=P.mean(0)
    for s0 in list(adj):
        if s0 in seen: continue
        L=[s0];seen.add(s0);cur=s0
        while True:
            nx=[n for n in adj[cur] if n not in seen]
            if not nx: break
            cur=nx[0];seen.add(cur);L.append(cur)
        ids=[rep[v] for v in L]
        if len(ids)<3 or P[ids,1].mean()<ymin: continue
        cpt=P[ids].mean(0);cuv=UV[ids].mean(0)
        k=n0;n0+=1;nP.append(cpt[None]);nU.append(cuv[None])
        tri=[[ids[j],ids[(j+1)%len(ids)],k] for j in range(len(ids))]
        t0=np.array(tri);nrm=np.cross(np.r_[P,cpt[None]][t0[0,1]]-np.r_[P,cpt[None]][t0[0,0]],cpt-P[ids[0]])
        out=cpt-np.array([ctr[0],cpt[1],ctr[2]])
        if np.dot(nrm,out)<0: t0=t0[:,[1,0,2]]
        nI.append(t0);cnt+=1
    q['P']=np.concatenate(nP);q['UV']=np.concatenate(nU);q['I']=np.concatenate(nI)
    print('head holes capped',cnt)
if os.environ.get('EYECAP'):
    for q in parts:
        if q['name']=='tripo_part_8': cap_holes(q)
# 目の部品は捨てずに頭のオレンジで塗る（頭は目の所に穴が開いていて、捨てると穴から中の黒いえりが見えた 12/21）
import os
if os.environ.get('EYEFILL'):
    hd=[q for q in parts if q['name']=='tripo_part_8'][0]; med=np.median(hd['img'].reshape(-1,3),0).astype(np.uint8)
    for q in parts:
        if q['name'] in ('tripo_part_7','tripo_part_11'):
            q['img']=np.full_like(q['img'],med); q['P']=q['P'].copy(); q['P'][:,0]-=float(os.environ.get('EYEBACK','0.008'))   # 頭の表より少し奥へ（ふちの縁取りが顔に線として出た）
    for q in parts:
        if q['name']=='tripo_part_8':
            im=q['img'].astype(int); bad=np.abs(im-med.astype(int)).sum(2)>90; im[bad]=med; q['img']=im.astype(np.uint8)
# 目の部品を捨てたとき：頭に彫られた目のくぼみを、後ろ半分の形（だ円）まで押し出して埋める
def fill_sockets(P):
    P=P.copy(); n=0
    ys=np.arange(0.12,0.50,0.01)
    def band(y,sel):
        m=sel&(np.abs(P[:,1]-y)<0.02); return m
    for i in range(len(P)):
        x,y,z=P[i]
        if x<=0 or y<0.16 or y>0.36: continue
        back=band(y,P[:,0]<0)
        if back.sum()<4: continue
        ax=np.abs(P[back,0]).max(); az=np.abs(P[back,2]).max()
        r=np.hypot(x,z); 
        if r<1e-6: continue
        c,s_=x/r,z/r; re=1/np.sqrt(c*c/ax**2+s_*s_/az**2)
        if r<re-0.003: P[i,0]=c*re; P[i,2]=s_*re; n+=1
    print('socket verts pushed',n); return P
if 'tripo_part_7' in drop:
    for q in parts:
        if q['name']=='tripo_part_8': q['P']=fill_sockets(q['P'])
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
