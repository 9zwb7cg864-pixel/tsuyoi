# 紋付袴に下駄をはかせる：靴（骨9・10）を白い足袋にして下駄の上へ持ち上げ、Tripoの下駄を左右の足の骨に足す
# 使い方: node decode.mjs src/geta/geta_tripo.glb /tmp/g.glb
#        python3 geta_attach.py <元のcos_sausage_montsuki.glb> /tmp/g.glb <出力glb>
import sys,io,json,struct,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from hagoita_glb import load
import numpy as np
from PIL import Image
GL=0.205      # 下駄の長さ（形の比率はTripoのまま、長さで大きさを決める）
b=open(sys.argv[1],'rb').read();jl=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+jl]);b0=20+jl+8
pr=j['meshes'][0]['primitives'][0]
def acc(i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']];dt={5126:np.float32,5125:np.uint32}[a['componentType']]
    return np.frombuffer(b,dtype=dt,count=a['count']*n,offset=b0+v.get('byteOffset',0)).reshape(a['count'],n).copy()
P=acc(pr['attributes']['POSITION']);N=acc(pr['attributes']['NORMAL']);UV=acc(pr['attributes']['TEXCOORD_0']);B=acc(pr['attributes']['_BONE'])[:,0];I=acc(pr['indices'])[:,0].reshape(-1,3)
iv=j['bufferViews'][j['images'][0]['bufferView']];tex=Image.open(io.BytesIO(b[b0+iv.get('byteOffset',0):b0+iv.get('byteOffset',0)+iv['byteLength']])).convert('RGB')
TW,TH=tex.size
# 下駄
_,o=load(sys.argv[2]);gP,gUV,gI,gimg=o[0]
gP=gP-np.array([(gP[:,0].min()+gP[:,0].max())/2,gP[:,1].min(),(gP[:,2].min()+gP[:,2].max())/2])
if np.ptp(gP[:,0])>np.ptp(gP[:,2]): gP=gP[:,[2,1,0]]*np.array([1,1,1]);gI=gI[:,[0,2,1]]   # 長い方を前後(z)に
gP=gP*(GL/np.ptp(gP[:,2]))
# 台の上面の高さ＝木の色の点の一番上（鼻緒は足袋の上にかぶさる）
_ga=np.asarray(gimg.convert('RGB'));_gh,_gw=_ga.shape[:2]
_c=_ga[np.clip((gUV[:,1]*_gh).astype(int),0,_gh-1),np.clip((gUV[:,0]*_gw).astype(int),0,_gw-1)].astype(int)
_wood=(_c[:,0]>150)&(_c[:,0]-_c[:,2]>80)&(_c[:,0]-_c[:,1]<90)
GH=float(gP[_wood,1].max())
print('board top',round(GH,3),'hanao top',round(float(gP[:,1].max()),3))
print('geta bbox',gP.min(0).round(3),gP.max(0).round(3))
# 絵：元の絵の下にのばして下駄の絵を置く
GS=1024;gimg=gimg.convert('RGB').resize((GS,GS),Image.LANCZOS)
# Tripoの木の色は濃い黄色→案の絵の白木の色へ（明るさはそのまま）
_a=np.asarray(gimg).astype(np.float32);_w=(_a[:,:,0]>150)&(_a[:,:,0]-_a[:,:,2]>80)&(_a[:,:,0]-_a[:,:,1]<90)
_l=_a.mean(2,keepdims=True)/np.mean([250,198,59]);_a=np.where(_w[:,:,None],np.clip(_l*np.array([242,208,152]),0,255),_a)
gimg=Image.fromarray(_a.astype(np.uint8))
NT=Image.new('RGB',(TW,TH+GS),(245,244,238));NT.paste(tex,(0,0));NT.paste(gimg,(0,TH))
sx=TW/TW;UV[:,1]=UV[:,1]*TH/(TH+GS)
# 足袋：白い所（下駄の絵の右の余白に白い四角）
NTd=np.asarray(NT).copy();NTd[TH:TH+64,GS:GS+64]=(246,245,240);NT=Image.fromarray(NTd)
white=np.array([(GS+32)/TW,(TH+32)/(TH+GS)],np.float32)
feet=(B==9)|(B==10)
cen={}
for bn in (9,10):
    m=B==bn;cen[bn]=np.array([(P[m,0].min()+P[m,0].max())/2,0,(P[m,2].min()+P[m,2].max())/2])
    q=P[m];q[:,0]=cen[bn][0]+(q[:,0]-cen[bn][0])*0.78;q[:,2]=cen[bn][2]+(q[:,2]-cen[bn][2])*0.82;q[:,1]=GH-0.003+q[:,1]*0.8;P[m]=q
UV[feet]=white
# 下駄を左右に
addP=[];addN=[];addUV=[];addB=[];addI=[];n0=len(P)
fn=np.zeros_like(gP);tri=np.cross(gP[gI[:,1]]-gP[gI[:,0]],gP[gI[:,2]]-gP[gI[:,0]])
for k in range(3): np.add.at(fn,gI[:,k],tri)
fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12
for bn in (9,10):
    off=len(P)+sum(len(a) for a in addP)
    addP.append(gP+cen[bn]);addN.append(fn);addUV.append(np.stack([gUV[:,0]*GS/TW,(TH+gUV[:,1]*GS)/(TH+GS)],1));addB.append(np.full(len(gP),bn,np.float32));addI.append(gI+off)
P=np.vstack([P]+addP).astype(np.float32);N=np.vstack([N]+addN).astype(np.float32);UV=np.vstack([UV]+addUV).astype(np.float32);B=np.concatenate([B]+addB).astype(np.float32);I=np.vstack([I]+addI).astype(np.uint32)
buf=io.BytesIO();NT.save(buf,'JPEG',quality=90);jp=buf.getvalue()
def pad(x):return x+b'\0'*((4-len(x)%4)%4)
bins=[pad(jp),pad(P.tobytes()),pad(N.tobytes()),pad(UV.tobytes()),pad(B.tobytes()),pad(I.tobytes())];offs=np.cumsum([0]+[len(x) for x in bins])
j['bufferViews']=[{'buffer':0,'byteOffset':int(offs[0]),'byteLength':len(jp)}]+[{'buffer':0,'byteOffset':int(offs[k]),'byteLength':len(bins[k])} for k in range(1,6)]
j['images'][0]['bufferView']=0
na=lambda bv,ct,cnt,tp,**kw:dict(bufferView=bv,componentType=ct,count=int(cnt),type=tp,**kw)
pr['attributes']={'POSITION':0,'NORMAL':1,'TEXCOORD_0':2,'_BONE':3};pr['indices']=4
j['accessors']=[na(1,5126,len(P),'VEC3',min=P.min(0).tolist(),max=P.max(0).tolist()),na(2,5126,len(P),'VEC3'),na(3,5126,len(P),'VEC2'),na(4,5126,len(P),'SCALAR'),na(5,5125,I.size,'SCALAR')]
j['buffers']=[{'byteLength':int(offs[-1])}]
js=pad(json.dumps(j).encode()).replace(b'\0',b' ');binb=b''.join(bins)
out=b'glTF'+struct.pack('<II',2,12+8+len(js)+8+len(binb))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(binb))+b'BIN\0'+binb
open(sys.argv[3],'wb').write(out);print('wrote',len(out),'verts',len(P))
