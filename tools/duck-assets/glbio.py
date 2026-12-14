import json, struct, numpy as np
def read_glb(path):
    b = open(path,'rb').read()
    jl = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20+jl].decode().rstrip('\0'))
    off = 20 + jl + 8
    bin_ = b[off:]
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
        ct = {5126:np.float32,5123:np.uint16,5125:np.uint32}[a['componentType']]
        n = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        o = bv.get('byteOffset',0)+a.get('byteOffset',0)
        stride = bv.get('byteStride')
        if stride and stride != np.dtype(ct).itemsize*n:
            raw = np.frombuffer(bin_, np.uint8, count=a['count']*stride, offset=o).reshape(a['count'],stride)
            return raw[:, :np.dtype(ct).itemsize*n].copy().view(ct).reshape(a['count'],n)
        return np.frombuffer(bin_, ct, count=a['count']*n, offset=o).reshape(a['count'],n)
    p = g['meshes'][0]['primitives'][0]
    return dict(g=g, pos=acc(p['attributes']['POSITION']), nrm=acc(p['attributes']['NORMAL']),
                uv=acc(p['attributes']['TEXCOORD_0']), idx=acc(p['indices']).reshape(-1,3).astype(np.int64))
def islands(idx, nv):
    parent = np.arange(nv)
    def find(x):
        while parent[x]!=x:
            parent[x]=parent[parent[x]]; x=parent[x]
        return x
    for a,b,c in idx:
        ra,rb,rc=find(a),find(b),find(c)
        parent[rb]=ra; parent[find(rc)]=ra
    roots = np.array([find(i) for i in range(nv)])
    return roots
