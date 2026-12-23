"""Bake a seamless, two-channel layer of stylized cumulus into the sky material.
All positions below are in radians on an equirectangular dome.
"""
import numpy as np
from pathlib import Path
rng=np.random.default_rng(63120)
ROOT=Path(__file__).resolve().parents[1]
W,H=8192,1152
R=W/(np.pi*2)
def smooth(a,b,x):
    u=np.clip((x-a)/(b-a),0,1)
    return u*u*(3.-2.*u)

class Layer:
    def __init__(self):
        self.z=np.full((H,W),-.45,dtype='f')
        self.a=np.zeros((H,W),dtype='f')
    def puff(self,x,y,z,a,b,c,base=0.,soft=.053):
        for X in [x,x-2*np.pi,x+2*np.pi]:
            if abs(X)>a+np.pi: continue
            l,r=max(int((X-a)*R+W/2)-2,0),min(int((X+a)*R+W/2)+3,W)
            t,d=max(0,int((y-b)*R)-2),min(int((y+b)*R)+3,H)
            if l>=r or t>=d: continue
            xx=(np.arange(l,r,dtype='f')[None,:]-W/2)/R
            yy=np.arange(t,d,dtype='f')[:,None]/R
            xx=(xx-X)/a
            yy=(yy-y)/b
            power=1.-xx*xx-yy*yy
            if base!=0.:
                power=np.minimum(power,(yy*b+y-base+.005*xx*xx)/(.32*b))
            depth=z+c*np.sqrt(np.maximum(0.,power))
            alpha=smooth(-soft,soft,power)
            old=self.z[t:d,l:r]
            # A small rounded join gives the billows a shared contour.
            k=c*.22
            nub=np.maximum(0.,k-np.abs(old-depth))/k
            self.z[t:d,l:r]=np.where(power>0,np.maximum(depth,old)+.24*k*nub*nub,old)
            self.a[t:d,l:r]=np.maximum(alpha,self.a[t:d,l:r])
    def bank(self,x,y,w,h,s):
        # A long shelf at the condensation line, then 4–7 groups of lobes.
        self.puff(x,y+.053*h,.0,w*.51,h*.103,h*.12,y-.038*h)
        for _ in range(int(w*75)):
            self.puff(x+w*rng.uniform(-.58,.58),y+h*rng.uniform(-.041,.09),rng.uniform(-.05,.05)*h,
                      w*rng.uniform(.03,.19),h*rng.uniform(.015,.075),.09*h,y-h*.045)
        for i in np.linspace(-.4,.4,int(w/h*1.5)+3):
            frac=rng.uniform(.51,.98)*(1.-np.abs((i-s)*1.64).clip(0.,.8))
            size=h*frac
            cx=x+i*w
            cy=y+size*.37
            cz=rng.uniform(-.26,.06)*h
            self.puff(cx,cy,cz,.83*size,size*.63,size*.71,y-.02*h)
            for _ in range(10):
                phase=rng.uniform(.16,2.94)
                radius=rng.uniform(.11,.45)*size
                tx=cx+np.cos(phase)*.74*size
                ty=cy+np.sin(phase)*.43*size
                self.puff(tx,ty,cz+.10*size,radius*1.30,radius,radius*1.28,y-.028*h)
            for _ in range(3):
                radius=rng.uniform(.22,.51)*size
                self.puff(cx+rng.uniform(-.67,.67)*size,y+size*.16,cz+.23*size,
                          radius*1.68,radius*.83,radius*.99,y-.026*h)
        for _ in range(7):
            self.puff(x+rng.uniform(-.66,.72)*w,y+h*rng.uniform(-.22,.06),.0,
                      w*rng.uniform(.037,.17),h*rng.uniform(.004,.019),.05*h)
    def shade(self):
        # Sky-facing normals and a directional horizon across the cloud itself.
        d=self.z
        mask=d>-.4
        dy,dx=np.gradient(d*R)
        inv=1./np.sqrt(1.+dx*dx+dy*dy)
        lon=np.arange(W,dtype='f')/R-np.pi
        sunx= .52*np.cos(lon)-.31*np.sin(lon)
        suny=.67
        sunz=-.29*np.cos(lon)-.24*np.sin(lon)
        dot=(sunz-dx*sunx-dy*suny)*inv
        blocked=np.zeros_like(d)
        for pix in range(8,140,9):
            sample=np.roll(d,(-int(pix*suny),-int(pix*.68)),axis=(0,1))
            blocked=np.maximum(blocked,smooth(.002,.014,sample-d-pix/R*.03))
        v=.421+.47*dot-.064*blocked
        tone=.08+.16*smooth(-.22,.0,v)+.23*smooth(.18,.241,v)+.31*smooth(.404,.493,v)+.22*smooth(.57,.7,v)
        self.z=np.where(mask,tone,.725)
far=Layer()
for spec in [
    (-.454,.331,.393,.117,.052),
    (-.28,.241,.206,.046,.01),(-.91,.40,.24,.099,-.18),
    (.525,.334,.445,.145,.067),(.31,.273,.152,.036,-.05),
    (.77,.266,.24,.063,.01),
    (1.57,.31,.68,.16,-.08),(2.14,.23,.25,.065,.04),
    (2.64,.359,.615,.19,-.07),(-3.09,.22,.36,.062,-.12),
    (-2.56,.267,.71,.196,.05),(-1.85,.324,.22,.085,.08),
    (-1.33,.213,.52,.136,-.11)]:
    far.bank(*spec)
far.shade()
near=Layer()
for spec in [
    (-.90,.52,.67,.206,-.08),(.945,.473,.52,.196,.04),(-1.51,.46,.43,.115,.02),
    (1.977,.567,.676,.19,.11),(-2.126,.533,.41,.132,.083),(3.034,.47,.45,.151,.022)]:
    near.bank(*spec)
near.shade()
alpha=near.a+(1.-near.a)*far.a*.88
tone=near.a*near.z+(1.-near.a)*far.z
data=np.stack([tone,alpha],axis=-1)
# Deflate keeps the empty areas small. The loader uses DEFLATE mode.
import zlib
raw=(data*255+.5).clip(0,255).astype('u1').tobytes()
(ROOT/'world'/'cumulus.mist').write_bytes(zlib.compress(raw,9))
print("Cumulus",W,H)
