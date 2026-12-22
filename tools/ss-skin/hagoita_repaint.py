# 羽子板の絵の貼り替え（形はそのまま、クレジット不要）
# 使い方: python3 hagoita_repaint.py <今のhagoita.glb> <表の絵> <裏の絵> <出力glb>
#  絵：白い帯の上に羽子板1本を真正面から描いたもの（ChatGPTの案をそのまま切り出し）。
#  高さは 上端・肩の始まり・首・下端 の4点、横は高さごとの左右の端で合わせる。
import sys,io,json,struct,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from hagoita_glb import load
import numpy as np
from PIL import Image, ImageDraw
j,o=load(sys.argv[1]);P,UV,I,_=o[0]
# model silhouette extent per z
S=1000;W=int(0.26*S);H=int(0.79*S)
sil=Image.new('L',(W,H),0);d=ImageDraw.Draw(sil)
for t in I: d.polygon([((P[k,0]+0.13)*S,(0.715-P[k,2])*S) for k in t],fill=255)
sil=np.asarray(sil)>0
def mext(z):
    y=int(np.clip((0.715-z)*S,0,H-1))
    while not sil[y].any(): y+=1 if y<H/2 else -1
    r=np.nonzero(sil[y])[0];return r.min()/S-0.13,(r.max()+1)/S-0.13
def prep(path):
    a=np.asarray(Image.open(path).convert('RGB')).copy()
    cols=np.nonzero(((a.astype(int)>240).all(-1)).sum(0)>a.shape[0]*0.5)[0]   # white strip
    x0,x1=cols.min()+8,cols.max()-8;a=a[:,x0:x1+1].copy()
    obj=a.astype(int).min(-1)<215
    ys=np.nonzero(obj.sum(1)>20)[0];top,bot=ys.min(),ys.max()
    wid=np.array([obj[y].sum() for y in range(len(obj))])
    full=wid[top+5:top+60].max()
    # shoulder start: first row (from top) where width drops fast; neck: where width reaches grip width
    gw=np.median(wid[bot-80:bot-20])
    sh=top+np.argmax(np.diff(wid[top:bot].astype(float))< -2)
    nk=sh+np.argmax(wid[sh:bot]<=gw*1.25)
    # cursor fix: mirror grip's left half onto right half near the bottom
    cx=int(np.median([np.nonzero(obj[y])[0].mean() for y in range(nk+20,bot-20)]))
    for y in range(bot-60,bot+1):
        for dx in range(1,40):
            if cx+dx<a.shape[1] and cx-dx>=0: a[y,cx+dx]=a[y,cx-dx]
    ext=[(np.nonzero(obj[y])[0].min(),np.nonzero(obj[y])[0].max()+1) if obj[y].any() else (0,1) for y in range(a.shape[0])]
    print(path,'top',top,'shoulder',sh,'neck',nk,'bot',bot,'size',a.shape)
    return a,ext,(top+4,sh,nk,bot-3)
KZ=[0.71,0.25,0.14,-0.072]
def tomap(img,ext,keys,Pv,mirror):
    ys=np.interp(-Pv[:,2],[-k for k in KZ],list(keys))
    u=np.zeros(len(Pv));v=ys
    for i,(x,z) in enumerate(zip(Pv[:,0],Pv[:,2])):
        ml,mr=mext(z);t=(x-ml)/max(mr-ml,1e-6)
        if not mirror: t=1-t                     # front seen from +y: image right = -x
        l,r=ext[int(np.clip(round(ys[i]),0,len(ext)-1))];u[i]=l+t*(r-l)
    return u,v
fa,fe,fk=prep(sys.argv[2]);ba,be,bk=prep(sys.argv[3])
fh,fw=fa.shape[:2];bh,bw=ba.shape[:2]
SC=3;AH=max(fh,bh)*SC;AW=(fw+bw)*SC
atlas=Image.new('RGB',(AW,AH),(0,0,0))
atlas.paste(Image.fromarray(fa).resize((fw*SC,fh*SC),Image.LANCZOS),(0,0));atlas.paste(Image.fromarray(ba).resize((bw*SC,bh*SC),Image.LANCZOS),(fw*SC,0))
fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
back=fn[:,1]<-0.15
fv=np.unique(I[~back]);bv=np.unique(I[back])
P2=np.vstack([P[fv],P[bv]]);rf=-np.ones(len(P),int);rf[fv]=np.arange(len(fv));rb=-np.ones(len(P),int);rb[bv]=np.arange(len(bv))+len(fv)
I2=np.where(back[:,None],rb[I],rf[I])
u1,v1=tomap(fa,fe,fk,P[fv],False);u2,v2=tomap(ba,be,bk,P[bv],True)
UV2=np.vstack([np.stack([u1*SC/AW,v1*SC/AH],1),np.stack([(fw+u2)*SC/AW,v2*SC/AH],1)])
G=P2.astype(np.float32)
buf=io.BytesIO();atlas.save(buf,'JPEG',quality=92);jp=buf.getvalue()
pos=G.tobytes();uv=UV2.astype(np.float32).tobytes();ix=I2.astype(np.uint32).tobytes()
def pad(b):return b+b'\0'*((4-len(b)%4)%4)
bins=[pad(pos),pad(uv),pad(ix),pad(jp)];offs=np.cumsum([0]+[len(b) for b in bins])
jj={'asset':{'version':'2.0'},'buffers':[{'byteLength':int(offs[-1])}],
 'bufferViews':[{'buffer':0,'byteOffset':int(offs[k]),'byteLength':len(bins[k]) if k<3 else len(jp)} for k in range(4)],
 'accessors':[{'bufferView':0,'componentType':5126,'count':len(G),'type':'VEC3','min':G.min(0).tolist(),'max':G.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(G),'type':'VEC2'},{'bufferView':2,'componentType':5125,'count':I2.size,'type':'SCALAR'}],
 'images':[{'bufferView':3,'mimeType':'image/jpeg'}],'textures':[{'source':0}],'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}],
 'meshes':[{'primitives':[{'attributes':{'POSITION':0,'TEXCOORD_0':1},'indices':2,'material':0}]}],'nodes':[{'mesh':0}],'scenes':[{'nodes':[0]}],'scene':0}
js=pad(json.dumps(jj).encode()).replace(b'\0',b' ');binb=b''.join(bins)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(binb))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(binb))+b'BIN\0'+binb
open(sys.argv[4],'wb').write(out);print('wrote',len(out),'faces',len(I2),'back',back.sum())
