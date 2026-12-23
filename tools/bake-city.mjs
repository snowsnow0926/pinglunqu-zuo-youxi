// Deterministic low-poly scenery for the desktop and WebGL renderers.
// Run node tools/bake-city.mjs after changing the design or the land.
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';

const world=file=>new URL('../world/'+file,import.meta.url);
const land=readFileSync(world('first.land'));
const vertices=land.readUInt32LE(4), side=land.readUInt32LE(12);
const pos=new Float32Array(land.buffer,land.byteOffset+16,vertices*3);
const tri=new Uint32Array(land.buffer,land.byteOffset+16+36*vertices+4*side);
// Only needed during generation. Spatial bins also work on the irregular grid.
const bins=new Map(), bin=(x,z)=>(x>>4)+4096*(z>>4);
for(let k=0;k<tri.length;k+=3){
  const a=3*tri[k],b=3*tri[k+1],c=3*tri[k+2];
  const x=[pos[a],pos[b],pos[c]],z=[pos[a+2],pos[b+2],pos[c+2]];
  if(Math.min(...x)>200||Math.max(...x)<-360||Math.min(...z)>360||Math.max(...z)<-200)continue;
  for(let i=Math.min(...x)>>4;i<=Math.max(...x)>>4;i++)
    for(let j=Math.min(...z)>>4;j<=Math.max(...z)>>4;j++){
      const key=i+4096*j;
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push([a,b,c]);
    }
}
function elevation(x,z){
  for(const [a,b,c] of bins.get(bin(x,z))){
    const bx=pos[b]-pos[a],bz=pos[b+2]-pos[a+2],cx=pos[c]-pos[a],cz=pos[c+2]-pos[a+2];
    const dx=x-pos[a],dz=z-pos[a+2],det=bx*cz-bz*cx;
    const u=(dx*cz-dz*cx)/det,v=(dz*bx-dx*bz)/det;
    if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)return pos[a+1]*(1-u-v)+pos[b+1]*u+pos[c+1]*v;
  }
  throw Error('Terrain missing at '+[x,z]);
}

let seed=1627;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const pick=a=>a[Math.floor(a.length*rand())];
const tau=2*Math.PI, {sin,cos}=Math;
const sun=Math.hypot(.84,.54),sx=.84/sun,sz=-.54/sun;
const groups=[],xyz=[],rgba=[],indices=[],corners=new Map();
// Skip entire decorative meshes on slow connections, never individual faces.
const detail=new Map();
let vineNumber=0,shrubNumber=0;
let group;
function begin(name,x,z,s,c){
  group={name,x,z,s,c,boxes:[],first:indices.length};
  groups.push(group);
}
// Local +z is the front, towards the player at the spawn point.
const point=(x,z)=>[group.x+x*group.c+z*group.s,group.z-x*group.s+z*group.c];
const ground=(x,z)=>elevation(...point(x,z));
function corner(x,y,z,color){
  const [wx,wz]=point(x,z);
  const px=Math.round(wx*100),py=Math.round(y*100),pz=Math.round(wz*100);
  if(Math.max(Math.abs(px),Math.abs(py),Math.abs(pz))>32767)throw Error('Scenery out of bounds');
  const key=[px,py,pz,color].join(',');
  if(!corners.has(key)){
    corners.set(key,xyz.length/3);
    xyz.push(px,py,pz);
    rgba.push((color>>16)&255,(color>>8)&255,color&255,color>>>24);
  }
  return corners.get(key);
}
function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
function strip(a,b,loop=true){
  for(let i=0;i<a.length-Number(!loop);i++){
    const j=(i+1)%a.length;
    quad(a[i],a[j],b[j],b[i]);
  }
}
function cap(a){for(let i=2;i<a.length;i++)indices.push(a[0],a[i-1],a[i]);}
function solid(x,z,b,t,w,d){
  group.boxes.push([x-w/2,z-d/2,x+w/2,z+d/2,b,t].map(v=>Math.round(v*100)/100));
}
function rect(x,z,b,t,w,d,color,bevel=0,top=1){
  const u=w/2,v=d/2,h=Math.min(u*.96,v*.96,bevel);
  const loop=h?[[-u+h,v],[u-h,v],[u,v-h],[u,-v+h],[u-h,-v],[-u+h,-v],[-u,-v+h],[-u,v-h]]:
    [[-u,v],[u,v],[u,-v],[-u,-v]];
  const ends=[b,t].map((y,i)=>loop.map(([a,f])=>corner(x+a*(i?top:1),y,z+f*(i?top:1),color)));
  strip(...ends);cap(ends[0]);cap(ends[1]);
}
// Irregular faceted stones, canopies, crystals and flowers.
function gem(x,y,z,w,h,d,color,n=5,rough=.16){
  const first=indices.length;
  const a=rand()*tau;
  const low=corner(x,y-h,z,color),high=corner(x,y+h,z,color);
  const mid=Array.from({length:n},(_,i)=>{
    const r=1+rough*(rand()-.5);
    return corner(x+r*cos(a+i*tau/n)*w,y+(rand()-.5)*h*rough*2,z+r*sin(a+i*tau/n)*d,color);
  });
  for(let i=0;i<n;i++)indices.push(low,mid[i],mid[(i+1)%n],high,mid[i],mid[(i+1)%n]);
  if(group.name==='city'&&greens.includes(color)&&++shrubNumber%8)detail.set(first,indices.length);
}
function arc(x,y,z,r,thick,depth,color,from=0,to=tau,n=36){
  let last;
  for(let i=0;i<=n;i++){
    const a=from+(to-from)*i/n;
    const row=[[r,1],[r+thick,1],[r+thick,-1],[r,-1]].map(([l,o])=>
      corner(x+l*cos(a),y+l*sin(a),z+depth*o/2,color));
    if(last)strip(last,row);
    if(i===0||i===n)cap(row);
    last=row;
  }
}
const ivory=0xe7cb9c,stone=0xb9a783,light=0xffe4aa,slate=0x3b5a61,black=0x17343e;
const gold=0xe99a34,glow=0xffffd572,ice=0xff68ffed,bronze=0x94512f;
const greens=[0x286341,0x438437,0x8cba32,0x619b2b,0xbccf3a];
const leaf=()=>pick(greens);
// Curving strips split into leaf clusters. Face can run along either wall.
function vine(x,y,z,len,width,side=0){
  const first=indices.length;
  const phase=rand()*tau,m=Math.ceil(3+len/(width*2.6));
  const at=(u,v,q)=>[x+(side?q*side:u),y+v,z+(side?u:q)];
  let last;
  const base=pick([0x1b513c,0x316331,0x365d29]);
  for(let i=0;i<=m;i++){
    const f=i/m,v=-len*f,u=sin(phase+f*6)*width*.72,q=width*(.7+sin(f*4)*.36);
    const w=width*(1-f*.9)*(.45+rand()*.44);
    const row=[corner(...at(u-w,v,q),base),corner(...at(u+w,v,q),base)];
    if(last)strip(last,row,false);
    last=row;
    if(i===m)break;
    const s=i%2?1:-1,k=w*(.96+rand());
    const tint=leaf();
    const rim=[[0,0,0],[k*s,-k*.32,k*.35],[k*s*.67,-k*1.6,k*.33],[-k*s*.23,-k*.67,k*.47]]
      .map(([a,b,c])=>corner(...at(u+a,v+b,q+c+.03),tint));
    quad(...rim);
  }
  if(group.name==='city'&&++vineNumber%10)detail.set(first,indices.length);
}
function tree(x,y,z,h){
  rect(x,z,y-.25,y+.73*h,h*.11,h*.10,0x614537,0,.52);
  const tint=pick([0x437d28,0x3d7839,0x577e22,0x206144]);
  gem(x,y+h*.69,z,h*.41,h*.33,h*.41,tint,7,.48);
  gem(x-h*.18,y+h*.83,z+h*.08,h*.33,h*.24,h*.33,leaf(),6,.32);
  gem(x+h*.22,y+h*.75,z+h*.09,h*.31,h*.21,h*.32,leaf(),6,.44);
}

const mx=-2.55,mz=28.15,md=Math.hypot(mx+8,mz-40.5);
begin('stone',mx,mz,(-8-mx)/md,(40.5-mz)/md);
const base=group.y=ground(0,0);
const block=(x,z,b,t,w,d,...rest)=>rect(x,z,base+b,base+t,w,d,...rest);
block(0,0,-1.6,.18,4.75,2.92,slate,.4,.95);
block(0,0,.18,.49,4.34,2.48,stone,.31,.95);
block(0,0,.49,.63,3.92,2.16,black,.22);
block(0,0,.63,.69,3.78,2.11,gold,.21);
block(0,0,.69,.98,3.83,2.07,ivory,.18,.85);
block(0,0,.98,5.81,3.06,1.45,slate,.2,.9);
block(0,0,5.81,6.03,3.29,1.69,bronze,.21,1.06);
block(0,0,6.03,6.34,3.61,1.91,ivory,.22,.87);
block(0,0,6.34,6.49,2.79,1.46,black,.18);
block(0,0,6.49,6.98,2.6,1.35,stone,.16,.54);
block(0,0,6.98,7.04,1.37,.82,gold,.1);
solid(0,0,base-1.6,base+.69,4.47,2.66);
solid(0,0,base+.69,base+6.45,3.33,1.78);
solid(0,0,base+6.45,base+7.05,2.25,1.18);
for(const s of [-1,1]){
  block(1.43*s,0,.97,5.8,.43,1.64,ivory,.09,.78);
  block(1.43*s,0,1,1.5,.57,1.81,stone,.09,.86);
  block(1.43*s,0,5.46,5.81,.44,1.69,gold,.05,1.16);
  block(0,.73*s,1.15,5.64,2.32,.12,bronze);
  block(0,.8*s,1.21,5.58,2.2,.08,black);
  for(const j of [-1,1]){
    block(j*.98,.85*s,1.41,5.37,.025,.032,gold);
    for(const h of [1.45,5.33])gem(j*.97,base+h,.87*s,.083,.14,.044,glow,4,0);
  }
  // Gilded conversation glyph inside the dial.
  arc(0,base+4.24,.9*s,.69,.045,.07,gold);
  arc(0,base+4.24,.89*s,.77,.028,.04,ice,.25,2.9,16);
  block(0,.894*s,4.01,4.51,.96,.08,glow,.035);
  indices.push(...[[-.34,4.04],[-.34,3.82],[-.08,4.04]].map(([x,y])=>corner(x*s,base+y,.93*s,glow)));
  for(let i=-1;i<=1;i++)block(i*.232,.945*s,4.19,4.32,.116,.03,black);
  for(let j=0;j<5;j++){
    const y=3.24-j*.2;
    block(0,.856*s,y-.019,y+.019,[1.22,1.52,.82,1.31,.67][j],.025,j===2?glow:gold);
  }
  arc(0,base+1.93,.87*s,.28,.045,.06,gold,0,tau,4);
  gem(0,base+1.93,.92*s,.129,.23,.1,ice,5,0);
  for(let i=0;i<5;i++){
    const x=s*(.78+rand()*.93);
    gem(x,base+6.32,.72,.34,.2,.34,leaf());
    vine(x,base+6.31,.96,.51+rand()*(i>1?2.38:.41),.16);
  }
  for(let j=0;j<5;j++)vine(s*1.72,base+6.29,rand()*1.4-.7,rand()*2.08+.46,.18,s);
}
for(let j=0;j<80;j++){
  const a=rand()*tau,r=1+rand()*.45,x=2.1*r*cos(a),z=1.23*r*sin(a);
  const y=ground(x,z),l=.19+.27*rand();
  if(j%5===0)gem(x,y,z,l,l,l,pick([slate,stone,ivory]));
  else{
    gem(x,y+.08,z,l,.61*l,l,leaf());
    if(j%2===0)gem(x,y+.58*l+.1,z,.081,.094,.08,glow);
  }
}

const distance=206;
begin('city',-8-sx*distance,40.5-sz*distance,sx,sz);
group.y=ground(0,0);
function mass(x,z,b,t,w,d,color,bevel=0){
  rect(x,z,b,t,w,d,color,bevel);
  solid(x,z,b,t,w,d);
}
function garden(x,z,y,w,d,scale=1){
  rect(x,z,y-.2,y+.22,w-.35,d-.35,0x6b982d,.7);
  const count=Math.ceil(w*.46);
  for(let i=0;i<count;i++){
    const a=x+(rand()-.5)*(w-2),f=z+d/2;
    const h=.85+rand()*1.22;
    gem(a,y+.16,f-.61,h*1.58,h,h,leaf());
    vine(a,y+.25,f+.04,(2.3+rand()**2*18.7)*scale,.54+rand()*1.46);
  }
  for(const s of [-1,1])for(let i=0;i<Math.ceil(d*.155);i++)
    vine(x+s*w/2,y+.2,z+(rand()-.5)*(d-1.4),(2+rand()*9)*scale,.54+rand()*.78,s);
  for(let i=0;i<Math.round(w/5);i++)
    tree(x+(rand()-.5)*(w-3),y+.19,z+(rand()-.5)*(d-2),2.5+rand()*5.6);
}
function terrace(x,z,top,w,d,scale=1){
  mass(x,z,top-1.85,top-.58,w-.79,d-.79,slate,.45);
  mass(x,z,top-.58,top,w,d,ivory,.42);
  garden(x,z,top,w,d,scale);
}
function tower(x,z,w,d,top,spire=false){
  const floor=ground(x,z);
  // Foundation courses spread and sink into the actual rock.
  const low=Math.min(...[-1,1].flatMap(s=>[-1,1].map(r=>ground(x+s*w*.62,z+r*d*.62))))-5;
  const start=Math.min(floor+9,top-8);
  const tint=pick([ivory,stone,0xcdad83,0xf2d8a0]);
  mass(x,z,Math.min(low,start-3),start,w+4,d+4,stone,1.8);
  const levels=Math.max(1,Math.round((top-start)/25));
  let r=w,a=d;
  for(let i=0;i<levels;i++){
    const b=start+(top-start)*i/levels,h=start+(top-start)*(i+1)/levels;
    // Flag recessed walls for the shader's repeating lit windows.
    mass(x,z,b-.45,h-.5,r,a,0x40335660,.82);
    for(const u of [-1,1])for(const v of [-1,1]){
      rect(x+u*(r/2-.84),z+v*(a/2-.74),b-.54,h-1.13,2.44,2.42,tint,.4);
      rect(x+u*(r/2-.84),z+v*(a/2-.74),h-3.67,h-3.14,2.54,2.55,gold,.38);
    }
    for(let j=1;j<4;j++)rect(x+r*(j/4-.5),z+a/2,b-.55,h-1.12,.8,.95,tint,.12);
    if(i===levels-1||i%2===0)terrace(x,z,h,r+3.5,a+3.5);
    else mass(x,z,h-1.54,h,r+2.8,a+2.8,tint,.46);
    r*=.932;a*=.932;
  }
  if(spire){
    const peak=top+13+rand()*11;
    mass(x,z,top,top+4,r*.8,a*.8,ivory,.96);
    rect(x,z,top+4,peak,r*.78,a*.78,0x247b75,.42,.08);
    gem(x,peak,z,1.39,4.63,1.39,gold,6,0);
    for(const s of [-1,1]){
      const u=x+s*r*.42;
      rect(u,z,top,top+10,1.12,1.25,light,.13,.5);
      gem(u,top+10,z,.52,2.51,.52,glow);
    }
  }
}
function aqueduct(z,centers,span,top,d){
  const r=span*.5-2.6, y=top-r-3.6;
  for(const x of [...centers,centers.at(-1)+span]){
    const a=x-span/2,b=ground(a,z)-7;
    mass(a,z,b,top-2,5.24,d,ivory,.39);
    rect(a,z,b,y-1.18,6.51,d+1.5,stone,.43,.91);
    rect(a,z,y-1.2,y+.02,7.12,d+2.04,gold,.48);
    gem(a,y-3.52,z+d/2+.85,.78,1.9,.57,ice,4,0);
  }
  for(const x of centers){
    // Leave the passage clear beneath the vault.
    arc(x,y,z,r,2.49,d,ivory,0,Math.PI,18);
    arc(x,y,z+d*.51,r+.51,.44,.51,gold,0,Math.PI,18);
    for(let i=0;i<18;i++){
      const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
      for(const s of [-1,1]){
        const c=t=>corner(x+(r+2.27)*cos(t),y+(r+2.27)*sin(t),z+s*(d/2-.1),stone);
        const p=t=>corner(x+(r+2.27)*cos(t),top-1.5,z+s*(d/2-.1),stone);
        quad(c(a),c(b),p(b),p(a));
      }
      const u=(r+2.36)*cos(a),v=(r+2.36)*cos(b);
      solid(x+(u+v)/2,z,y+r*Math.min(sin(a),sin(b)),top-.7,u-v+.04,d);
    }
    terrace(x,z,top,span+.04,d+2,1.24);
  }
}
// Receding arcades frame an uninterrupted central avenue.
aqueduct(57,[-36,0,36],36,72,10);
aqueduct(-8,[-46,0,46],46,82,12);
aqueduct(-65,[-64,-32,0,32,64],32,61,9);
for(const config of [
  [-44,9,24,24,144,true],[44,-6,23,25,131,true],
  [-75,-29,20,24,105,true],[81,-38,24,25,117,true],
  [-27,-53,18,18,96],[29,-59,21,24,99,true],
  [-65,46,18,21,99,true],[64,48,20,19,86,true],
  [-97,11,22,20,68],[95,21,18,20,82],
  [-114,-32,16,18,52],[119,-14,17,17,69,true],
  [-108,46,16,17,48,true],[107,57,14,17,44],
  [-37,83,15,16,54],[38,88,14,16,48],
  [-72,82,18,17,46,true],[74,86,16,13,41],
  [-91,-76,19,20,76],[64,-89,18,17,73],
  [-56,-94,17,18,86,true],[99,-69,17,16,67]
])tower(...config);
// A hollow sun dial and hanging turquoise seed, echoed on the stele.
arc(0,110,-8,25.5,4.4,6,ivory,0,tau,64);
arc(0,110,-4.89,26.58,1.52,.53,gold,0,tau,64);
arc(0,110,-8,22.61,.64,1.45,glow,0,tau,64);
arc(0,110,-8,12,.69,1.52,gold,0,tau,4);
for(let i=0;i<16;i++){
  const a=i*tau/16,x=27.48*cos(a),y=110+27.48*sin(a);
  gem(x,y,-4.29,1.16,2.16,1.29,i%4===0?ice:bronze,4,0);
  if(i>8)vine(x,y-2.16,-4.84,4+rand()*10,.95);
}
for(const s of [-1,1])mass(s*20,-8,82,91,4,6,light,.5);
gem(0,110,-8,5.42,10.84,5.42,ice,6,0);
// The outer courses get smaller towards the meadow, with gaps between
// outcrops. Sample each foot independently, including on the far slopes.
for(const s of [-1,1])for(let i=0;i<34;i++){
  const x=s*(12+rand()*114),z=99+rand()*22-Math.abs(x)*.26;
  const w=3.84+rand()*7.8,d=3.31+rand()*9.41,h=ground(x,z);
  const top=h+Math.max(1.24,(122-z)*(.17+rand()*.36));
  mass(x,z,h-8,top,w,d,pick([ivory,slate,stone]),.47);
  if(i%3===0)garden(x,z,top,w,d,.49);
  else{
    rect(x,z,top-.32,top+.37,w+.2,d+.2,0x699331,.35);
    if(i%2===0)tree(x,top,z,3.3+rand()*5.87);
  }
}
for(let i=0;i<116;i++){
  const x=(i%2?1:-1)*(7+rand()*120),z=rand()*208-81;
  tree(x,ground(x,z)-.31,z,2.68+rand()*6);
}

// The ridge has two sheer cliffs. A continuous stone road climbs through
// the gate and descends on the other side, fading below the grass at both ends.
const route=[[78,4],[139,42.2],[165,46.6],[184,46],[205,35.8],[249,7.6]];
for(let i=1;i<route.length;i++){
  const [start,h0]=route[i-1],[end,h1]=route[i],n=Math.ceil((end-start)/2.8);
  // Optional seventh field is the height at the far end of a sloping course.
  group.boxes.push([-4.6,distance-end,4.6,distance-start,-10,h1,h0]);
  for(let j=0;j<n;j++){
    const z=distance-start-(end-start)*j/n,y=h0+(h1-h0)*j/n;
    const q=z-(end-start)/n,b=y+(h1-h0)/n;
    function slab(x,w,offset,bottom,color){
      const row=(v,t)=>[corner(x-w/2,t+offset,v,color),corner(x+w/2,t+offset,v,color),
        corner(x+w/2,bottom,v,color),corner(x-w/2,bottom,v,color)];
      const a=row(z,y),f=row(q,b);
      strip(a,f);cap(a);cap(f);
    }
    slab(0,9.2,0,-10,pick([0x80b4a482,0x80c8b897,0x80c1ad8c]));
    for(const s of [-1,1]){
      slab(4.3*s,.6,.12,-10,slate);
      slab(3.7*s,.16,.026,Math.min(y,b)-.24,gold);
      if(j%4===0){
        rect(s*4.34,z,y-1,y+1.16,.84,.91,ivory,.1);
        rect(s*4.34,z,y+1.16,y+1.36,.98,.99,gold,.12);
        gem(s*4.34,y+1.78,z,.34,.58,.34,ice);
      }else{
        gem(s*4.86,y,z,1.41,.79,1.62,leaf());
        vine(s*5,y+.16,z,1.84+rand()*7,.69,s);
      }
    }
  }
}

// Orthographic depth atlas looking down the same sunlight as the terrain.
// Store the highest occluder along each ray, in metres, for soft contact.
const width=1024,height=2048,shadow=new Uint8Array(width*height);
const projected=[];
for(let i=0;i<xyz.length;i+=3){
  const x=xyz[i]/100+8,y=xyz[i+1]/100,z=xyz[i+2]/100-40.5;
  projected.push([(x*sz-z*sx+160)*3.2-.5,(x*sx+z*sz-y*sun/.49+600)*3.2-.5,y]);
}
for(let i=0;i<indices.length;i+=3){
  const [ax,az,ay]=projected[indices[i]], [bx,bz,by]=projected[indices[i+1]], [cx,cz,cy]=projected[indices[i+2]];
  const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
  if(Math.abs(det)<.0001)continue;
  const right=Math.min(width-1,Math.max(ax,bx,cx)),end=Math.min(height-1,Math.max(az,bz,cz));
  for(let j=Math.max(0,Math.ceil(Math.min(az,bz,cz)));j<=end;j++)
    for(let k=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));k<=right;k++){
      const u=((k-ax)*(cz-az)-(j-az)*(cx-ax))/det,v=((j-az)*(bx-ax)-(k-ax)*(bz-az))/det;
      if(u>=0&&v>=0&&u+v<=1){
        const at=j*width+k;
        shadow[at]=Math.max(shadow[at],Math.round(ay+u*(by-ay)+v*(cy-ay)));
      }
    }
}
// Header, delta centimetres, display colours + surface type, delta indices, atlas,
// and small local-space collision boxes. Keep the layout aligned on 32 bits.
function pack(coords,colors,faces,atlas){
  const header=new Uint32Array([0x31464349,coords.length/3,faces.length,Math.ceil(coords.length/2)*4]);
  const points=new Int16Array(header[3]/2);
  for(let i=0;i<coords.length;i++){
    const delta=coords[i]-(coords[i-3]??0);
    if(Math.abs(delta)>32767)throw Error('Split large position delta');
    points[i]=delta;
  }
  const steps=Int32Array.from(faces,(v,i)=>v-(faces[i-1]??0));
  const packed=Buffer.concat([header,points,new Uint8Array(colors),steps,atlas]
    .map(a=>Buffer.from(a.buffer)).concat(Buffer.from(JSON.stringify(groups))));
  return deflateSync(packed,{level:9});
}
const compressed=pack(xyz,rgba,indices,shadow);
writeFileSync(world('landmarks.grove'),compressed);
console.log(xyz.length/3,'vertices,',indices.length/3,'triangles,',compressed.length,'bytes');

const lookup=new Map(), coords=[],colors=[],faces=[];
for(let i=0;i<indices.length;){
  if(detail.has(i)){i=detail.get(i);continue;}
  const p=indices[i++];
  if(!lookup.has(p)){
    lookup.set(p,lookup.size);
    coords.push(...xyz.slice(3*p,3*p+3));
    colors.push(...rgba.slice(4*p,4*p+4));
  }
  faces.push(lookup.get(p));
}
const small=new Uint8Array(128*256);
for(let y=0;y<256;y++)for(let x=0;x<128;x++)small[y*128+x]=shadow[(8*y+4)*width+x*8+4];
const preview=pack(coords,colors,faces,small);
writeFileSync(new URL('../web/approach.bin',import.meta.url),preview);
console.log('Preview:',preview.length,'bytes');
