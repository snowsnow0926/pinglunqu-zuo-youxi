"""Build the land surface for FirstLand. Python 3.10+ / numpy 2.x.
Metres, Y up. The opening view faces -Z. No source art or downloads needed.
"""
from pathlib import Path
import struct, time
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SEED = 630014
rng = np.random.default_rng(SEED)
clock = time.perf_counter()
def report(*msg):
    print(f"{time.perf_counter()-clock:4.1f}s",*msg,flush=True)

def smooth(a,b,t):
    u = np.clip((t-a)/(b-a),0,1)
    return u*u*(3-2*u)

# Gradient noise. Each channel has its own origin in the same seamless domain.
grad = np.exp(2j*np.pi*rng.random((512,512))).astype("complex64")
def noise(x,z,w,channel=0):
    u = (x*0.921 + z*0.389)/w + 223.82+channel*31.34
    v = (z*0.921 - x*0.389)/w + 94.6+channel*16.35
    ix = np.floor(u).astype(np.int32)
    iz = np.floor(v).astype(np.int32)
    fx,fz = u-ix, v-iz
    a = fx*fx*fx*(fx*(fx*6-15)+10)
    b = fz*fz*fz*(fz*(fz*6-15)+10)
    def dot(i,j):
        g=grad[(iz+j)&511,(ix+i)&511]
        return g.real*(fx-i)+g.imag*(fz-j)
    return 1.55*((1-b)*((1-a)*dot(0,0)+a*dot(1,0)) + b*((1-a)*dot(0,1)+a*dot(1,1)))

# Gradually widen triangle spacing away from the start area, without LOD seams.
M=216
N=2*M+1
idx=np.arange(N)
def stretch(d):
    q=(d/90.)**2
    return 1.44*(1+.68*q+.15*q*q)
def radius(x,z):
    return np.hypot(x,z)
axis=idx*stretch(idx)
gi,gj=np.meshgrid(idx-M,idx-M)
di=gi+rng.uniform(-.26,.26,(N,N))
dj=gj+rng.uniform(-.26,.26,(N,N))
scale=stretch(radius(di,dj))
x,z=di*scale,dj*scale
r=np.hypot(x,z)
report(N,N,"grid, max distance",axis[M])
def bump(X,Z,w,d,tilt=0.):
    return np.exp(-((x-X+(z-Z)*tilt)/w)**2-((z-Z)/d)**2)

# A shallow, winding depression in the floor. No trail or river is placed here.
sweep=11*np.cos((z+54)/24)+0.042*z-3
swale=np.exp(-((x-sweep)/(12+.016*r))**2)
n4=noise(x,z,4,6)
n11=noise(x,z,11,7)
n28=noise(x,z,28,5)
n59=noise(x,z,59,7)
n104=noise(x,z,104,10)
n172=noise(x,z,172,3)
rugged=smooth(50,370,r)
ground=(.036*n4+.128*n11+.42*n28+.84*n59+1.53*n104)*(1+3*rugged)
ground+=3.5*bump(-27,-19,20,29,-.44)+3.9*bump(29,-50,27,22,.39)
ground+=3.2*bump(3,-116,38,21,-.23)+4.1*bump(38,-3,21,36,.39)
ground+=2.2*bump(-37,16,18,10,-.3)-1.35*swale
ground+=10.6*bump(-7,57,48,43,.2)+4.9*bump(12,37,26,20,-.32)
ground+=2.3*bump(10,22,11,13,.52)+2.8*bump(-22,33,12,15,-.14)
ground+=4.6*bump(-10,116,64,70)+11*bump(-115,16,46,73)
ground+=5*bump(42,-210,55,65,.47)

# Elongated shoulders and exposed shelves. The layer heights follow the same
# distorted contours, so the upper turf and stone side are a continuous mesh.
wx=x+3.7*n28+1.25*n11+.29*n4+3.1*n59
wz=z+4.6*noise(x,z,32,1)+1.5*noise(x,z,12,12)+.36*n4+4*n104
def shelf(X,Z,w,d,h,bearing=0.,cap=.63,cut=.40):
    q=(np.abs((wx-X+bearing*(wz-Z))/w)**2.65+np.abs((wz-Z)/d)**2.65)**(1/2.65)
    weight=1-smooth(.0,1.48,q)
    lip=1-smooth(cap-.065,cap+.067,q)
    return h*((1-cut)*weight+cut*lip)
shelves=(
    shelf(-79,-54,39,45,20,-.28,.66,.43)
    +shelf(-83,-82,27,31,16,.13,.64,.52)
    +shelf(-58,-89,32,46,10,.40,.70,.38)
    +shelf(-43,-57,19,30,7,-.35,.62,.47)
    +shelf(-113,-123,51,50,27,.52,.65,.46)
    +shelf(-121,-42,29,89,31,.26,.64,.38)
    +shelf(72,-48,39,39,18,.38,.63,.38)
    +shelf(73,-96,46,40,13,-.44,.67,.40)
    +shelf(108,-94,37,69,30,.37,.60,.49)
    +shelf(160,-28,53,76,31,.45)
    +shelf(41,14,20,32,10,-.4,.56,.32)
    +shelf(-49,49,23,27,11,.28)
    +shelf(55,-183,37,46,21,.43,.63,.56)
    +shelf(69,-194,28,39,18,-.18,.61,.61)
    +shelf(28,-196,32,48,14,-.38,.58,.43)
    +shelf(-60,-230,60,59,19,-.32,.61,.35)
    +shelf(-155,123,68,60,47,-.36)
    +shelf(120,136,64,39,36,.44)
    +shelf(9,219,46,46,33,-.40)
    +shelf(-51,157,39,37,20,-.28))
ground+=shelves*(1-smooth(240,380,r))
ground+=smooth(3,25,shelves)*(.44*n4+.71*n11+1.38*n28)
near=ground.copy()
ground += smooth(150,355,r)*(9+14*n172+8*n104+2.6*n28)
report("foothills")

# Peak silhouettes and overlapping ridgelines. Distort the contours before
# taking their maximum so the spurs meet each other in sharp, irregular folds.
u=x + 39*noise(x,z,206,8)+12*n59+2*n28
v=z + 37*noise(x,z,183,9)+12*noise(x,z,63,12)+2*n28
mountains=np.zeros_like(x)
def peak(X,Z,h,rx,rz,lean=0):
    global mountains
    dx=(u-X-lean*(v-Z))/rx
    dz=(v-Z)/rz
    crown=np.maximum(0,1-np.hypot(dx,dz))
    mountains=np.maximum(mountains,h*crown**1.16)

for j in range(53):
    a=rng.uniform(-np.pi,np.pi)
    distance=rng.uniform(500,1760)
    if abs(a)<.88: continue
    width=distance*rng.uniform(.26,.58)
    peak(np.sin(a)*distance,-np.cos(a)*distance,distance*rng.uniform(.11,.29),width,width*1.13,rng.uniform(-.5,.5))
for spec in [
    (-340,-322,94,182,167,-.25),(-148,-402,72,168,176,-.66),
    (-61,-435,56,115,178,.35),(130,-342,79,211,184,.85),
    (226,-411,85,169,272,-.37),(265,-315,92,195,206,.1),
    (-403,-680,162,460,334,.5),(-224,-705,154,211,386,-.3),
    (-137,-732,121,182,240,-.6),(-22,-721,103,256,162,.13),
    (302,-701,133,289,225,.36),(438,-625,140,239,319,.26),
    (-640,-1161,246,497,442,.55),(-420,-1115,215,500,486,.16),
    (33,-1063,227,371,417,-.24),(158,-1060,319,343,362,-.51),
    (205,-1071,223,333,323,.43),(-199,-1205,262,300,360,.4),
    (457,-1233,302,534,532,.52),(-102,-1546,307,507,630,.46),
    (-5,-1732,301,802,905,-.25)]:
    peak(*spec)
a=smooth(260,750,r)
ridged= .63-np.abs(noise(x,z,115,9))
n320=noise(x,z,320,15)
fbm=9*n104+5*n59+2.5*n28+1.5*n11
base=np.maximum(0,(n320+.18)*(28+29*a))
ground+=a*base + mountains
ground+=smooth(5,95,mountains+base)*((1+a*.6)*fbm+ridged*(12+9*a))
ground+=smooth(750,1800,r)*19
# Strengthen the profile of the most distant summits.
ground+=smooth(120,240,ground)*5*n59
ground*=1-.19*smooth(190,470,r)+.09*smooth(600,1040,r)
y=ground
report("ridges",int(y.min()),int(y.max()))

def remap(arr):
    return np.interp(arr,axis,idx)
def sample(arr,px,pz):
    d=radius(px,pz)
    inv=remap(d)/np.maximum(d,1.e-7)
    i,j=px*inv+M,pz*inv+M
    ix,iz=i.astype(np.int32).clip(0,N-2),j.astype(np.int32).clip(0,N-2)
    fx,fz=i-ix,j-iz
    return ((1-fz)*((1-fx)*arr[iz,ix]+fx*arr[iz,ix+1])
            +fz*((1-fx)*arr[iz+1,ix]+fx*arr[iz+1,ix+1]))

# Sky visibility at four scales. Bake a soft terrain shadow for the fixed sun.
def offset(grid,i,j):
    return np.roll(grid,(j,i),axis=(0,1))
ambient=np.zeros_like(y)
for i,j in [(1,0),(1,1),(0,1),(-1,1)]:
    for k,amount in [(1,.37),(3,.32),(8,.22),(19,.09)]:
        def angle(m):
            xx=offset(x,i*m,j*m)-x
            zz=offset(z,i*m,j*m)-z
            return (offset(y,i*m,j*m)-y)/np.hypot(xx,zz)
        bend=(np.arctan(angle(k))+np.arctan(angle(-k)))
        ambient+=np.maximum(bend,0)*amount/4.
ambient=np.exp(-ambient*1.2)
report("ambient")
# Same unit direction as the land and sky shaders, before normalization.
sun=(.84,.49,-.54)
occlusion=np.zeros_like(y)
for d in np.geomspace(1.8,420,38):
    h=sample(y,x+sun[0]*d,z+sun[2]*d)
    occlusion=np.maximum(occlusion,smooth(-.24-d*.026,.25+d*.024,h-y-sun[1]*d))
report("sun")
# Broader strokes across the ground, grass colour and a broken snow line.
tone=.55+.30*n104+.21*n28+.16*n59+.08*n11-.24*swale
rock=.42+.22*n28+.18*n11+.10*n4+.11*noise(x,z,59,14)
frost=smooth(166,177,y+12*n59+7*n28+11*n104)
# Geometry. Clockwise winding in Godot. Use the shorter diagonal to avoid slivers.
pos=np.stack((x,y,z),axis=-1)
d1=np.linalg.norm(pos[1:,:-1]-pos[:-1,1:],axis=-1)
d2=np.linalg.norm(pos[1:,1:]-pos[:-1,:-1],axis=-1)
report("flipped cells",int(np.sum((np.diff(x,axis=1)[:-1,:]*np.diff(z,axis=0)[:,:-1]-np.diff(z,axis=1)[:-1,:]*np.diff(x,axis=0)[:,:-1])<0)))
a0=np.arange(N*N).reshape(N,N)[:-1,:-1]
a1=a0+1
a2=a0+N
a3=a2+1
tris=np.where((d1<d2)[:,:,None],np.stack([a0,a1,a2,a2,a1,a3],-1),np.stack([a0,a3,a2,a0,a1,a3],-1))
# A stable set of per-triangle pseudo-random values comes from the normal
# in the fragment shader, so no per-face duplication is needed here.
colors=np.stack([ambient,1-occlusion,tone,rock],axis=-1).clip(0,1)
uv=np.stack([frost,.5+.25*n11+.25*n28],axis=-1)
dst=ROOT/'world'/'first.land'
with dst.open('wb') as f:
    f.write(struct.pack('<4sIII',b'AS01',N*N,tris.size,N))
    for arr in [pos,colors,uv,axis]: f.write(arr.astype('<f4').tobytes())
    f.write(tris.astype('<i4').tobytes())
report("saved",dst,round(dst.stat().st_size/2**20,2),"MiB")
for xx in [-6,0,6]:
    print("start X",xx," Z,Y",[(zz,round(float(sample(y,xx,zz)),2)) for zz in range(54,-20,-6)])
