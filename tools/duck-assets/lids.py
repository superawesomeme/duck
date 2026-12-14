import sys, json, numpy as np
from PIL import Image
from glbio import *
from eyefind import bil
N_BANDS=8; SINK=0.03; LIFT=0.004; MARGIN=1.2
def srgb2lin(c): c=c/255.0; return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def build(name):
    m=read_glb(f'raw/{name}.glb'); pos=m['pos'].astype(np.float64); nrm=m['nrm'].astype(np.float64); idx=m['idx']; uv=m['uv'].astype(np.float64)
    img=np.array(Image.open(f'orig/{name}/img0.webp').convert('RGB'),dtype=np.float32)
    key=np.round(pos*10000).astype(np.int64); _,wid=np.unique(key,axis=0,return_inverse=True); wid=wid.reshape(-1)
    cen_uv=uv[idx].mean(1); lum=bil(img,cen_uv[:,0],cen_uv[:,1]).mean(1); dark=lum<70
    # dark components (welded)
    parent=np.arange(len(idx))
    def find(x):
        while parent[x]!=x: parent[x]=parent[parent[x]]; x=parent[x]
        return x
    first={}
    for t in np.nonzero(dark)[0]:
        for v in wid[idx[t]]:
            if v in first: parent[find(t)]=find(first[v])
            else: first[v]=t
    groups={}
    for t in np.nonzero(dark)[0]: groups.setdefault(find(t),[]).append(t)
    tri_n=np.cross(pos[idx[:,1]]-pos[idx[:,0]],pos[idx[:,2]]-pos[idx[:,0]]); tri_area=0.5*np.linalg.norm(tri_n,axis=1); tri_n/= (2*tri_area[:,None]+1e-12)
    tri_c=pos[idx].mean(1)
    cands=[]
    for ts in groups.values():
        ts=np.array(ts); a=tri_area[ts].sum(); c=pos[idx[ts]].reshape(-1,3).mean(0)
        if 0.012<a<0.05 and 0.12<abs(c[0])<0.40 and 0.12<c[1]<0.40 and c[2]>0.55: cands.append((a,c,ts))
    L=[x for x in cands if x[1][0]<0]; R=[x for x in cands if x[1][0]>0]
    assert L and R, (name,len(cands))
    pair=min(((l,r) for l in L for r in R), key=lambda p: abs(p[0][0]-p[1][0])+abs(p[0][1][1]-p[1][1][1]))
    out={}
    for side,(a,c,ts) in zip(('L','R'),(pair[1],pair[0]) if False else (pair[0],pair[1])):
        verts=np.unique(idx[ts].reshape(-1)); P=pos[verts]; n=nrm[verts].sum(0); n/=np.linalg.norm(n)
        up=np.array([0,1,0.])-n*n[1]; up/=np.linalg.norm(up); rt=np.cross(up,n)
        cen=P.mean(0); rr=(P-cen)@rt; uu=(P-cen)@up
        rc,uc=(rr.max()+rr.min())/2,(uu.max()+uu.min())/2; ar,bu=(rr.max()-rr.min())/2,(uu.max()-uu.min())/2
        cen=cen+rc*rt+uc*up
        def rho(p): d=p-cen; return np.sqrt(((d@rt)/(ar*MARGIN))**2+((d@up)/(bu*MARGIN))**2)
        sel=(rho(tri_c)<=1)&((tri_n@n)>0.5)&(np.abs((tri_c-cen)@n)<0.12)
        lt=idx[sel]
        # skin colour: median of texels around the ring (rho in 1.0..1.6), not dark
        ring=(rho(tri_c)>1.05)&(rho(tri_c)<1.7)&((tri_n@n)>0.5)&(np.abs((tri_c-cen)@n)<0.12)
        rc_col=bil(img,cen_uv[ring][:,0],cen_uv[ring][:,1]); rl=rc_col.mean(1); keep=(rl>70)
        skin=np.median(rc_col[keep],axis=0) if keep.sum()>5 else np.median(rc_col,axis=0)
        # weld lid verts
        wv,inv=np.unique(wid[lt.reshape(-1)],return_inverse=True)
        first_i=np.zeros(len(wv),int); first_i[inv[::-1]]=np.arange(len(inv))[::-1]
        src_vert=lt.reshape(-1)[first_i]
        lp=pos[src_vert]; ln=np.zeros_like(lp); np.add.at(ln,inv,nrm[lt.reshape(-1)]); ln/=np.linalg.norm(ln,axis=1,keepdims=True)
        # per-vertex colour: skin inside the eye, own texture colour at the rim
        tex=np.zeros((len(wv),3)); cnt=np.zeros(len(wv)); tc=bil(img,uv[lt.reshape(-1)][:,0],uv[lt.reshape(-1)][:,1]); np.add.at(tex,inv,tc); np.add.at(cnt,inv,1); tex/=cnt[:,None]
        rv=rho(lp)/1.0; w=np.clip((rv*MARGIN-0.95)/0.25,0,1)   # rv*MARGIN = rho relative to the eye ellipse itself
        w=w*w*(3-2*w)
        col255=skin*(1-w[:,None])+tex*w[:,None]
        col=srgb2lin(col255)
        # phase along the sweep: 0 at the top of the eye -> 1 at the bottom
        u_v=(lp-cen)@up; phase=np.clip((bu*MARGIN-u_v)/(2*bu*MARGIN),0,1)
        closed=lp+ln*LIFT; hidden=lp-ln*SINK
        # morph target k = hat function over phase
        hat=np.clip(1-np.abs(phase[:,None]*(N_BANDS-1)-np.arange(N_BANDS)[None,:]),0,1)   # V,K
        targets=[(hat[:,k:k+1]*(closed-hidden)) for k in range(N_BANDS)]
        # hat functions sum to 1 -> base(hidden)+sum(infl_k*delta_k)
        tri=np.searchsorted(wv,wid[lt.reshape(-1)]).reshape(-1,3)
        out[side]=dict(centre=cen.tolist(),normal=n.tolist(),up=up.tolist(),semi=[float(ar),float(bu)],tris=int(len(lt)),skin=skin.tolist(),
                       positions=hidden.tolist(),normals=ln.tolist(),colors=col.tolist(),indices=tri.reshape(-1).tolist(),targets=[t.tolist() for t in targets])
        print(f'{name:7s} {side} eye centre {np.round(cen,3)} semi {ar:.3f}x{bu:.3f} lid tris {len(lt)} verts {len(wv)} skin {np.round(skin).astype(int)}')
    json.dump(out,open(f'new/{name}/lids.json','w'))
for n in sys.argv[1].split(','): build(n)
