import sys
from PIL import Image
C=(16,25,28); L=(200,255,70); W=(255,255,255)
def recolor(src, dst, mp):
    im=Image.open(src).convert('RGBA'); px=im.load(); w,h=im.size
    segs=[(C,L),(C,W),(L,W)]
    cache={}
    for y in range(h):
        for x in range(w):
            r,g,b,a=px[x,y]
            k=(r,g,b)
            if k not in cache:
                best=None
                for A,B in segs:
                    d=[B[i]-A[i] for i in range(3)]; v=[k[i]-A[i] for i in range(3)]
                    dd=sum(z*z for z in d); t=max(0,min(1,sum(v[i]*d[i] for i in range(3))/dd))
                    e=sum((k[i]-(A[i]+t*d[i]))**2 for i in range(3))
                    if best is None or e<best[0]: best=(e,A,B,t)
                _,A,B,t=best; A2,B2=mp[A],mp[B]
                cache[k]=tuple(round(A2[i]+t*(B2[i]-A2[i])) for i in range(3))
            px[x,y]=cache[k]+(a,)
    im.save(dst)
mode=sys.argv[1]
mp={'client':{C:L,L:C,W:W},'admin':{C:C,L:W,W:W}}[mode]
for s,d in zip(sys.argv[2::2],sys.argv[3::2]): recolor(s,d,mp); print('wrote',d)
