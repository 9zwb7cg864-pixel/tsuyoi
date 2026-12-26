# 紋付袴：首まわりに白い半襟（えりの内側）とえりの影を塗る。位置は試合の構えの形（gamepos.json＝ゲームから読んだ頂点）で決める
# python3 montsuki_neck.py <元glb> <出力glb> 0 0.035 0.625 0.515 1.22 0
import os,sys,io,json,struct,numpy as np
from PIL import Image
from scipy import ndimage as nd
import io,json,struct,numpy as np
from PIL import Image
def load(fn):
    b=open(fn,'rb').read();jl=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+jl]);b0=20+jl+8
    pr=j['meshes'][0]['primitives'][0]
    def acc(i):
        x=j['accessors'][i];v=j['bufferViews'][x['bufferView']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[x['type']]
        dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[x['componentType']]
        return np.frombuffer(b,dtype=dt,count=x['count']*n,offset=b0+v.get('byteOffset',0)+x.get('byteOffset',0)).reshape(x['count'],n)
    iv=j['bufferViews'][j['images'][0]['bufferView']];o=b0+iv.get('byteOffset',0)
    img=np.asarray(Image.open(io.BytesIO(b[o:o+iv['byteLength']])).convert('RGB'))
    return dict(b=b,j=j,b0=b0,jl=jl,P=acc(pr['attributes']['POSITION']),UV=acc(pr['attributes']['TEXCOORD_0']),I=acc(pr['indices']).reshape(-1,3).astype(np.int64),N=acc(pr['attributes']['NORMAL']),BO=acc(pr['attributes']['_BONE']),img=img)
import numpy as np
def raster(G,faces,W,H):
    """各面のテクセル（u,v整数）と3D位置を返す"""
    P,UV,I=G['P'],G['UV'],G['I']
    us=[];vs=[];ps=[];fs=[]
    for t in faces:
        a,b,c=I[t];ua=UV[[a,b,c]]*[W,H];pa=P[[a,b,c]]
        x0,y0=np.floor(ua.min(0)).astype(int);x1,y1=np.ceil(ua.max(0)).astype(int)
        xs,ys=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));q=np.stack([xs.ravel()+.5,ys.ravel()+.5],1)
        v0=ua[1]-ua[0];v1=ua[2]-ua[0];d=v0[0]*v1[1]-v0[1]*v1[0]
        if abs(d)<1e-9: continue
        r=q-ua[0];l1=(r[:,0]*v1[1]-r[:,1]*v1[0])/d;l2=(v0[0]*r[:,1]-v0[1]*r[:,0])/d;l0=1-l1-l2
        e=-0.6/np.sqrt(abs(d))  # 少し外まで（にじみ防止）
        m=(l0>=e)&(l1>=e)&(l2>=e)
        if not m.any(): continue
        L=np.stack([l0[m],l1[m],l2[m]],1)
        us.append(xs.ravel()[m]);vs.append(ys.ravel()[m]);ps.append(L@pa);fs.append(np.full(m.sum(),t))
    return np.concatenate(us),np.concatenate(vs),np.concatenate(ps),np.concatenate(fs)
import numpy as np
def ortho(P,I,faces,S,X0,Y0,shp):
    fid=np.full(shp,-1,np.int64);zb=np.full(shp,-9.)
    for t in faces:
        q=P[I[t]];a=np.stack([(q[:,0]-X0)*S,(Y0-q[:,1])*S],1)
        x0,y0=np.floor(a.min(0)).astype(int);x1,y1=np.ceil(a.max(0)).astype(int)
        x0=max(x0,0);y0=max(y0,0);x1=min(x1,shp[1]-1);y1=min(y1,shp[0]-1)
        if x1<x0 or y1<y0: continue
        xs,ys=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
        v0=a[1]-a[0];v1=a[2]-a[0];d=v0[0]*v1[1]-v0[1]*v1[0]
        if abs(d)<1e-12: continue
        rx=xs-a[0,0];ry=ys-a[0,1];l1=(rx*v1[1]-ry*v1[0])/d;l2=(v0[0]*ry-v0[1]*rx)/d;l0=1-l1-l2
        m=(l0>=-1e-6)&(l1>=-1e-6)&(l2>=-1e-6)
        z=l0*q[0,2]+l1*q[1,2]+l2*q[2,2]
        yy,xx=(ys-.5).astype(int),(xs-.5).astype(int)
        m&=z>zb[yy,xx]
        zb[yy[m],xx[m]]=z[m];fid[yy[m],xx[m]]=t
    return fid,zb

src,dst=sys.argv[1],sys.argv[2]
BW=float(sys.argv[3]);SW=float(sys.argv[4]);YT=float(sys.argv[5])
G=load(src);import json as _j;_r=_j.load(open(os.environ.get('GAMEPOS','/tmp/ny/neck/gamepos.json')));_a=np.array(_r['arr'],np.float64).reshape(-1,3);_a=np.stack([-(_a[:,0]-_r['px']),_a[:,1],-(_a[:,2]-_r['pz'])],1)/1.5;_a[:,1]-=float(sys.argv[8]);G['P']=_a.astype(np.float32);print('y範囲',_a[:,1].min(),_a[:,1].max());img=G['img'].copy();H,W=img.shape[:2];P,I,N,UV=G['P'],G['I'],G['N'],G['UV']
c=P[I].mean(1)
reg=np.nonzero((c[:,1]>0.4)&(c[:,1]<0.98)&(np.abs(c[:,0])<0.26))[0]
S=1500;X0,Y0=-0.25,0.98;shp=(int(0.58*S),int(0.5*S))
fid,zb=ortho(P,I,reg,S,X0,Y0,shp)
# 各画素の色（面の中心のUVではなく、画素の位置から重心座標で）
ys,xs=np.nonzero(fid>=0);t=fid[ys,xs];q=P[I[t]]
px=np.stack([X0+(xs+.5)/S,Y0-(ys+.5)/S],1)
a=q[:,:,:2];v0=a[:,1]-a[:,0];v1=a[:,2]-a[:,0];d=v0[:,0]*v1[:,1]-v0[:,1]*v1[:,0];r=px-a[:,0]
l1=(r[:,0]*v1[:,1]-r[:,1]*v1[:,0])/d;l2=(v0[:,0]*r[:,1]-v0[:,1]*r[:,0])/d;l0=1-l1-l2
uv=l0[:,None]*UV[I[t,0]]+l1[:,None]*UV[I[t,1]]+l2[:,None]*UV[I[t,2]]
col=img[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)].astype(int)
rgb=np.full(shp+(3,),200,np.uint8);rgb[ys,xs]=col

skin=(col[:,0]>110)&(col[:,0]-col[:,2]>55)&(col[:,0]-col[:,1]>40)
dk=(col.max(1)<95)
lab=np.zeros(shp,np.int8);lab[ys,xs]=np.where(skin,1,np.where(dk,2,3))
lab=nd.median_filter(lab,size=3)
cc,_=nd.label(lab==1);hy=int((Y0-0.80)*S);hx=int((0-X0)*S);head=cc==cc[hy,hx];print('head comp',cc[hy,hx])
collar=lab==2
yy=Y0-(np.arange(shp[0])+.5)/S
collar[yy>YT,:]=False
dist=nd.distance_transform_edt(~collar)/S
nonskin_eye=(lab==3)&(yy[:,None]>0.66)
deye=nd.distance_transform_edt(~nonskin_eye)/S
# 対象のテクセル
fset=reg
u,v,p,f=raster(G,fset,W,H);u=np.clip(u,0,W-1);v=np.clip(v,0,H-1)
X=np.clip(((p[:,0]-X0)*S).astype(int),0,shp[1]-1);Y=np.clip(((Y0-p[:,1])*S).astype(int),0,shp[0]-1)
vis=np.abs(zb[Y,X]-p[:,2])<0.004
tc=img[v,u].astype(int)
tsk=(tc[:,0]>100)&(tc[:,0]-tc[:,2]>55)&(tc[:,0]-tc[:,1]>65)
dd=dist[Y,X]
tgt=vis&tsk&head[Y,X]&(p[:,1]<YT+0.01)&(deye[Y,X]>0.01)
out=img.copy()
T0=float(sys.argv[6]);SL=float(sys.argv[7])
yv=T0+SL*np.abs(p[:,0])
area=tsk&(p[:,2]>-0.01)&(np.abs(p[:,0])<0.14)&(p[:,1]>0.45)&(p[:,1]<YT)
dv=(p[:,1]-yv)/np.sqrt(1+SL*SL)   # V線からの距離（上が+）
w=area&(dv<0)
tt=np.clip(-dv[w]/0.03,0,1)
out[v[w],u[w]]=np.stack([236+12*tt,233+12*tt,226+12*tt],1).astype(np.uint8)
e=area&(dv>=0)&(dv<0.0025);out[v[e],u[e]]=(120,105,98)
s2=area&(dv>=0.0025)&(dv<SW);k=1-0.33*(1-np.clip(dv[s2]/SW,0,1))**1.5
out[v[s2],u[s2]]=np.clip(img[v[s2],u[s2]].astype(float)*k[:,None],0,255).astype(np.uint8)
print('白',w.sum(),'影',s2.sum())
# 後で見る用：同じ正面図
col2=out[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)]

j=G['j'];bb=G['b'];b0=G['b0'];jl=G['jl']
buf=io.BytesIO();Image.fromarray(out).save(buf,'JPEG',quality=90);jp=buf.getvalue()
iv=j['bufferViews'][0];binb=bb[b0:b0+struct.unpack('<I',bb[20+jl:24+jl])[0]]
pad=lambda x:x+b'\0'*((4-len(x)%4)%4);rest=((iv['byteLength']+3)//4)*4
newbin=pad(jp)+binb[rest:];delta=len(pad(jp))-rest;iv['byteLength']=len(jp)
for k2,vv in enumerate(j['bufferViews']):
    if k2!=0: vv['byteOffset']=vv.get('byteOffset',0)+delta
j['buffers'][0]['byteLength']=len(newbin)
js=json.dumps(j).encode();js+=b' '*((4-len(js)%4)%4)
open(dst,'wb').write(b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(newbin))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(newbin))+b'BIN\0'+newbin)
