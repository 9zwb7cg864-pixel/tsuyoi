# 羽子板：Tripoの2本（表=鶴・裏=梅、片面だけ絵がある）を1本にまとめ、ラケットの向き・長さ(全長0.782)に合わせる
# 使い方: node decode.mjs src/hagoita/hagoita_crane_tripo.glb /tmp/c.glb; node decode.mjs src/hagoita/hagoita_plum_tripo.glb /tmp/p.glb
#        python3 hagoita_build.py ../../sausage-smash/hagoita.glb /tmp/c.glb /tmp/p.glb
import sys,io,json,struct;sys.path.insert(0,__import__('os').path.dirname(__file__))
from hagoita_glb import load

import numpy as np
from PIL import Image
_,o=load('sys.argv[2]');P,UV,I,img=o[0]
_,o2=load('sys.argv[3]');P2,UV2,I2,img2=o2[0]
# plum front image, exact bbox mapping
def rend_exact(P,UV,I,img,W,H):
    tex=np.asarray(img);th,tw=tex.shape[:2]
    hu=-P[:,2];vv=P[:,1];d=P[:,0]
    X=(hu-hu.min())/(hu.max()-hu.min())*W;Y=(vv.max()-vv)/(vv.max()-vv.min())*H
    zb=np.full((H,W),-1e9);out=np.zeros((H,W,3),np.uint8);fill=np.zeros((H,W),bool)
    for t in I:
        xs,ys=X[t],Y[t];x0,x1=int(max(0,xs.min())),int(min(W-1,xs.max()+1));y0,y1=int(max(0,ys.min())),int(min(H-1,ys.max()+1))
        if x1<x0 or y1<y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        den=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
        if abs(den)<1e-12: continue
        a=((ys[1]-ys[2])*(gx-xs[2])+(xs[2]-xs[1])*(gy-ys[2]))/den;b=((ys[2]-ys[0])*(gx-xs[2])+(xs[0]-xs[2])*(gy-ys[2]))/den;c=1-a-b
        m=(a>=-1e-6)&(b>=-1e-6)&(c>=-1e-6)
        if not m.any(): continue
        z=a*d[t[0]]+b*d[t[1]]+c*d[t[2]];u=a*UV[t[0],0]+b*UV[t[1],0]+c*UV[t[2],0];v=a*UV[t[0],1]+b*UV[t[1],1]+c*UV[t[2],1]
        yy,xx=np.nonzero(m);zz=z[m];sel=zz>zb[yy+y0,xx+x0];yy,xx=yy[sel],xx[sel]
        zb[yy+y0,xx+x0]=zz[sel];fill[yy+y0,xx+x0]=True
        out[yy+y0,xx+x0]=tex[np.clip((v[m][sel]*th).astype(int),0,th-1),np.clip((u[m][sel]*tw).astype(int),0,tw-1)]
    # pad empty with nearest (dilate)
    for _ in range(12):
        e=~fill
        for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)):
            sh=np.roll(np.roll(out,dy,0),dx,1);sf=np.roll(np.roll(fill,dy,0),dx,1)
            m=e&sf;out[m]=sh[m];fill|=m;e=~fill
    return Image.fromarray(out)
PW,PH=1024,2048
pimg=rend_exact(P2,UV2,I2,img2,PW,PH)

# face normals
fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
back=fn[:,0]<-0.15
print('faces',len(I),'back',back.sum())
# atlas: crane texture 2048x2048 at left, plum at right 1024x2048
AW,AH=3072,2048
atlas=Image.new('RGB',(AW,AH));atlas.paste(img.resize((2048,2048),Image.LANCZOS),(0,0));atlas.paste(pimg,(2048,0))
newUV=UV.copy();newUV[:,0]=UV[:,0]*2048/AW;newUV[:,1]=UV[:,1]
# duplicate verts for back faces
bv=np.unique(I[back]);remap=-np.ones(len(P),int);remap[bv]=np.arange(len(bv))+len(P)
z=P[:,2];y=P[:,1]
bu=(z[bv]-z.min())/(z.max()-z.min());bvv=(y.max()-y[bv])/(y.max()-y.min())
bUV=np.stack([(2048+bu*PW)/AW,bvv*PH/AH],1)
P3=np.vstack([P,P[bv]]);UV3=np.vstack([newUV,bUV]);I3=I.copy();I3[back]=remap[I[back]]
# orient to game racket space: game=(z, x, y) scaled
s=0.782/(y.max()-y.min())
G=np.stack([P3[:,2]*s,P3[:,0]*s,(P3[:,1]-y.min())*s-0.072],1).astype(np.float32)
print('game bbox',G.min(0),G.max(0))
buf=io.BytesIO();atlas.save(buf,'JPEG',quality=90);jp=buf.getvalue()
pos=G.tobytes();uv=UV3.astype(np.float32).tobytes();ix=I3.astype(np.uint32).tobytes()
def pad(b):return b+b'\0'*((4-len(b)%4)%4)
bins=[pad(pos),pad(uv),pad(ix),pad(jp)];offs=np.cumsum([0]+[len(b) for b in bins])
j={'asset':{'version':'2.0'},'buffers':[{'byteLength':int(offs[-1])}],
 'bufferViews':[{'buffer':0,'byteOffset':int(offs[0]),'byteLength':len(pos)},{'buffer':0,'byteOffset':int(offs[1]),'byteLength':len(uv)},{'buffer':0,'byteOffset':int(offs[2]),'byteLength':len(ix)},{'buffer':0,'byteOffset':int(offs[3]),'byteLength':len(jp)}],
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(G),'type':'VEC3','min':G.min(0).tolist(),'max':G.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(G),'type':'VEC2'},{'bufferView':2,'componentType':5125,'count':I3.size,'type':'SCALAR'}],
 'images':[{'bufferView':3,'mimeType':'image/jpeg'}],'textures':[{'source':0}],'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'TEXCOORD_0':1},'indices':2,'material':0}]}],'nodes':[{'mesh':0}],'scenes':[{'nodes':[0]}],'scene':0}
js=pad(json.dumps(j).encode()).replace(b'\0',b' ');binb=b''.join(bins)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(binb))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(binb))+b'BIN\0'+binb
open(sys.argv[1],'wb').write(out);print('wrote',len(out))
