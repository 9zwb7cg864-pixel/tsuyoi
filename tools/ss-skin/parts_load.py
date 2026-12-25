import json,struct,sys,numpy as np,io
from PIL import Image
b=open(sys.argv[1],'rb').read()
jl=struct.unpack('<I',b[12:16])[0];J=json.loads(b[20:20+jl]);bin_=b[20+jl+8:]
def acc(i):
    a=J['accessors'][i];bv=J['bufferViews'][a['bufferView']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    dt={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]
    it=np.dtype(dt).itemsize;st=bv.get('byteStride',it*n);o=bv.get('byteOffset',0)+a.get('byteOffset',0)
    raw=np.frombuffer(bin_,np.uint8,(a['count']-1)*st+it*n,o)
    arr=np.lib.stride_tricks.as_strided(raw,(a['count'],it*n),(st,1)).copy().view(dt).reshape(-1,n)
    return arr.astype(np.float64 if dt==np.float32 else np.int64)
def q2m(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def nm(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
    M=np.eye(4);R=q2m(n.get('rotation',[0,0,0,1]))*np.array(n.get('scale',[1,1,1]));M[:3,:3]=R;M[:3,3]=n.get('translation',[0,0,0]);return M
par={}
for i,n in enumerate(J['nodes']):
    for c in n.get('children',[]): par[c]=i
def world(i):
    M=nm(J['nodes'][i])
    while i in par: i=par[i];M=nm(J['nodes'][i])@M
    return M
imgs={}
def tex(mat):
    m=J['materials'][mat];t=m['pbrMetallicRoughness']['baseColorTexture']['index'];s=J['textures'][t]['source']
    if s not in imgs:
        bv=J['bufferViews'][J['images'][s]['bufferView']];o=bv.get('byteOffset',0)
        imgs[s]=np.asarray(Image.open(io.BytesIO(bin_[o:o+bv['byteLength']])).convert('RGB'))
    return imgs[s]
parts=[]
for i,n in enumerate(J['nodes']):
    if 'mesh' not in n: continue
    p=J['meshes'][n['mesh']]['primitives'][0];M=world(i)
    P=acc(p['attributes']['POSITION']);P=P@M[:3,:3].T+M[:3,3]
    parts.append(dict(name=n['name'],P=P,I=acc(p['indices']).reshape(-1,3),UV=acc(p['attributes']['TEXCOORD_0']),img=tex(p['material'])))
allP=np.concatenate([q['P'] for q in parts]);print('bbox',allP.min(0).round(3),allP.max(0).round(3))
for q in parts: print(q['name'],len(q['I']),'y',q['P'][:,1].min().round(3),q['P'][:,1].max().round(3),'x',q['P'][:,0].min().round(3),q['P'][:,0].max().round(3),'z',q['P'][:,2].min().round(3),q['P'][:,2].max().round(3),q['img'].shape[0])
np.save('/tmp/v5/parts.npy',np.array(parts,dtype=object),allow_pickle=True)
