import sys, json, math, numpy as np
from PIL import Image, ImageDraw
from glbio import *

W, H, PAD = int(sys.argv[2]) if len(sys.argv)>2 else 2048, int(sys.argv[3]) if len(sys.argv)>3 else 1024, int(sys.argv[4]) if len(sys.argv)>4 else 8
SRC = 1024

def shelf_pack(sizes, W, H):
    order = np.argsort(-sizes[:,1], kind='stable'); pos = np.zeros((len(sizes),2), int)
    x=y=rowh=0
    for i in order:
        w,h = sizes[i]
        if x+w > W: y += rowh; x=0; rowh=0
        if y+h > H: return None
        pos[i]=(x,y); x+=w; rowh=max(rowh,h)
    return pos

def nearest_fill_index(core):
    """core: bool (h,w). returns flat index of nearest core pixel (8-neighbour propagation) for every pixel."""
    h,w = core.shape
    idx = np.where(core, np.arange(h*w).reshape(h,w), -1)
    while (idx<0).any():
        new = idx.copy(); changed=False
        for dy in (-1,0,1):
            for dx in (-1,0,1):
                if dx==0 and dy==0: continue
                sh = np.full_like(idx,-1)
                ys=slice(max(dy,0), h+min(dy,0)); yd=slice(max(-dy,0), h+min(-dy,0))
                xs=slice(max(dx,0), w+min(dx,0)); xd=slice(max(-dx,0), w+min(-dx,0))
                sh[yd,xd]=idx[ys,xs]
                m=(new<0)&(sh>=0)
                if m.any(): new[m]=sh[m]; changed=True
        idx=new
        if not changed: break
    return idx

def process(name):
    m = read_glb(f'raw/{name}.glb'); uv=m['uv'].astype(np.float64); idx=m['idx']
    tex = {'base':'orig/%s/img0.webp'%name, 'orm':'orig/%s/img1.webp'%name, 'normal':'orig/%s/img2.webp'%name}
    src = {k: np.array(Image.open(v).convert('RGB'), dtype=np.float32) for k,v in tex.items()}
    assert all(a.shape[:2]==(SRC,SRC) for a in src.values())
    roots = islands(idx,len(uv)); tri_root = roots[idx[:,0]]
    ids, inv = np.unique(tri_root, return_inverse=True)
    n = len(ids)
    px = uv*SRC                               # texel space, texel i spans [i,i+1]
    tris = px[idx]                            # T,3,2
    bmin = np.zeros((n,2)); bmax=np.zeros((n,2))
    for k in range(n):
        pts = tris[inv==k].reshape(-1,2); bmin[k]=pts.min(0); bmax[k]=pts.max(0)
    bsz = bmax-bmin
    # find largest uniform scale that packs
    lo,hi=0.5,1.0; best=None
    for _ in range(14):
        s=(lo+hi)/2
        sizes = np.ceil(bsz*s).astype(int)+2*PAD+1
        p = shelf_pack(sizes,W,H)
        if p is not None: best=(s,sizes,p); lo=s
        else: hi=s
    if best is None: raise SystemExit(f'{name}: does not fit at scale>=0.5')
    s,sizes,pos = best
    s = math.floor(s*1000)/1000
    sizes = np.ceil(bsz*s).astype(int)+2*PAD+1
    pos = shelf_pack(sizes,W,H); assert pos is not None
    out = {k: np.zeros((H,W,3),np.float32) for k in src}
    used = np.zeros((H,W),bool)
    newuv = np.zeros_like(uv)
    margin = int(math.ceil(PAD/s))+3
    for k in range(n):
        b0 = bmin[k]; ox,oy = pos[k]; Rw,Rh = sizes[k]
        # source patch covering the dest rect's source box plus slack
        sx0 = int(math.floor(b0[0]-PAD/s))-2; sy0=int(math.floor(b0[1]-PAD/s))-2
        sx1 = int(math.ceil(b0[0]+(Rw-PAD)/s))+2; sy1=int(math.ceil(b0[1]+(Rh-PAD)/s))+2
        pw,ph = sx1-sx0, sy1-sy0
        # core mask from this island's triangles
        mimg = Image.new('L',(pw,ph),0); d=ImageDraw.Draw(mimg)
        for t in tris[inv==k]:
            d.polygon([(float(x-sx0-0.5),float(y-sy0-0.5)) for x,y in t], fill=255)
        core = np.array(mimg)>0
        # patch pixel data (zero outside the source image), then fill non-core from nearest core texel
        fi = nearest_fill_index(core).reshape(-1)
        for key,a in src.items():
            patch = np.zeros((ph,pw,3),np.float32)
            ys0,ys1=max(sy0,0),min(sy1,SRC); xs0,xs1=max(sx0,0),min(sx1,SRC)
            patch[ys0-sy0:ys1-sy0, xs0-sx0:xs1-sx0] = a[ys0:ys1, xs0:xs1]
            flat = patch.reshape(-1,3)
            valid = fi>=0
            filled = flat.copy(); filled[valid] = flat[fi[valid]]
            filled = filled.reshape(ph,pw,3)
            # resample so that dest pixel (ox+PAD) <-> source b0 exactly
            bx0 = (b0[0]-PAD/s)-sx0; by0=(b0[1]-PAD/s)-sy0
            box=(bx0,by0,bx0+Rw/s,by0+Rh/s)
            chans=[]
            for c in range(3):
                im = Image.fromarray(filled[...,c], mode='F')
                chans.append(np.array(im.resize((int(Rw),int(Rh)), Image.LANCZOS if s<0.999 else Image.NEAREST, box=box)))
            out[key][oy:oy+Rh, ox:ox+Rw] = np.stack(chans,-1)
        used[oy:oy+Rh, ox:ox+Rw]=True
        vm = (inv[np.repeat(np.arange(len(idx)),1)]==k)
        vs = np.unique(idx[vm].reshape(-1))
        newuv[vs,0] = (ox+PAD + (px[vs,0]-b0[0])*s)/W
        newuv[vs,1] = (oy+PAD + (px[vs,1]-b0[1])*s)/H
    # unused area: neutral fill
    fills = {'base': src['base'].reshape(-1,3).mean(0), 'orm': src['orm'].reshape(-1,3).mean(0), 'normal': np.array([128,128,255],np.float32)}
    for key in out:
        out[key][~used] = fills[key]
    # renormalise tangent-space normals (downscale shrinks vectors)
    nm = out['normal']/255*2-1; l=np.linalg.norm(nm,axis=-1,keepdims=True); nm=nm/np.maximum(l,1e-6); out['normal']=(nm*0.5+0.5)*255
    import os; os.makedirs(f'new/{name}',exist_ok=True)
    for key in out:
        Image.fromarray(np.clip(np.round(out[key]),0,255).astype(np.uint8),'RGB').save(f'new/{name}/{key}.png')
    np.save(f'new/{name}/uv.npy', newuv.astype(np.float32))
    json.dump(dict(scale=s, islands=int(n), pad=PAD, W=W, H=H, used=float(used.mean())), open(f'new/{name}/info.json','w'))
    print(f'{name:7s} islands {n:4d} scale {s:.3f} atlas {W}x{H} pad {PAD} used {used.mean()*100:.1f}%')
for name in (sys.argv[1].split(',') if sys.argv[1]!='all' else ['red','orange','yellow','green','blue','purple','grey','white']):
    process(name)
