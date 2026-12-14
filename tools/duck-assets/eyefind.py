import sys, json, numpy as np
from PIL import Image
from glbio import *
def bil(img,u,v):
    H,W,_=img.shape; x=np.clip(u*W-0.5,0,W-1.001); y=np.clip(v*H-0.5,0,H-1.001); x0=x.astype(int); y0=y.astype(int); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]
    return img[y0,x0]*(1-fx)*(1-fy)+img[y0,x0+1]*fx*(1-fy)+img[y0+1,x0]*(1-fx)*fy+img[y0+1,x0+1]*fx*fy
def comps(name, thr=70):
    m=read_glb(f'raw/{name}.glb'); pos=m['pos'].astype(np.float64); idx=m['idx']; uv=m['uv'].astype(np.float64)
    img=np.array(Image.open(f'orig/{name}/img0.webp').convert('RGB'),dtype=np.float32)
    # weld by position
    key=np.round(pos*10000).astype(np.int64); _,wid=np.unique(key,axis=0,return_inverse=True); wid=wid.reshape(-1)
    cen_uv=uv[idx].mean(1); col=bil(img,cen_uv[:,0],cen_uv[:,1]); lum=col.mean(1)
    dark=lum<thr
    # tri adjacency through welded verts
    parent=np.arange(len(idx))
    def find(x):
        while parent[x]!=x: parent[x]=parent[parent[x]]; x=parent[x]
        return x
    first={}
    for t in np.nonzero(dark)[0]:
        for v in wid[idx[t]]:
            if v in first: parent[find(t)]=find(first[v])
            else: first[v]=t
    roots={}
    for t in np.nonzero(dark)[0]: roots.setdefault(find(t),[]).append(t)
    out=[]
    for r,ts in roots.items():
        ts=np.array(ts); P=pos[idx[ts]].reshape(-1,3); c=P.mean(0); ext=P.max(0)-P.min(0)
        area=0.5*np.linalg.norm(np.cross(pos[idx[ts,1]]-pos[idx[ts,0]],pos[idx[ts,2]]-pos[idx[ts,0]]),axis=1).sum()
        out.append((len(ts),area,c,ext))
    return sorted(out,key=lambda o:-o[1]), m
if __name__=='__main__':
    for name in sys.argv[1].split(','):
        o,_=comps(name); print(name)
        for n,a,c,e in o[:12]: print(f'   tris {n:5d} area {a:.4f} centre {np.round(c,3)} extent {np.round(e,3)}')
