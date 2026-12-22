import json,struct,numpy as np,io
from PIL import Image
def load(p):
    b=open(p,'rb').read();jl=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+jl]);b0=20+jl+8
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=b0+v.get('byteOffset',0)+a.get('byteOffset',0)
        n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]
        st=v.get('byteStride');
        if st and st!=n*np.dtype(dt).itemsize:
            raw=np.frombuffer(b,dtype=np.uint8,count=st*a['count'],offset=o).reshape(a['count'],st)[:,:n*np.dtype(dt).itemsize].copy()
            return raw.view(dt).reshape(a['count'],n)
        return np.frombuffer(b,dtype=dt,count=a['count']*n,offset=o).reshape(a['count'],n) if n>1 else np.frombuffer(b,dtype=dt,count=a['count'],offset=o)
    out=[]
    for m in j['meshes']:
        for pr in m['primitives']:
            P=acc(pr['attributes']['POSITION']).astype(np.float64);UV=acc(pr['attributes']['TEXCOORD_0']).astype(np.float64);I=acc(pr['indices']).astype(np.int64).reshape(-1,3)
            mat=j['materials'][pr.get('material',0)];ti=mat['pbrMetallicRoughness']['baseColorTexture']['index'];im=j['images'][j['textures'][ti]['source']];v=j['bufferViews'][im['bufferView']]
            img=Image.open(io.BytesIO(b[b0+v.get('byteOffset',0):b0+v.get('byteOffset',0)+v['byteLength']])).convert('RGB')
            out.append((P,UV,I,img))
    return j,out
