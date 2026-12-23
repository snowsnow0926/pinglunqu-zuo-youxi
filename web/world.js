export async function getBytes(path) {
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok || !response.body) throw Error('Could not load '+path);
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
  return await new Response(stream).arrayBuffer();
}

export function readLand(buffer) {
  const header=new DataView(buffer);
  const count=header.getUint32(4,true), nidx=header.getUint32(8,true), side=header.getUint32(12,true);
  if(header.getUint32(0)!==0x41533031||count!==side**2||nidx!==6*(side-1)**2||
    buffer.byteLength!==16+18*count+4*side+nidx/6)throw Error('地图数据不完整');
  const pos=new Float32Array(buffer,16,count*3);
  const colors=new Uint8Array(buffer,16+count*12,count*4);
  const uv=new Uint8Array(buffer,16+count*16,count*2);
  const end=16+count*18;
  // For an odd grid the axis is not 4-byte aligned.
  const radii=new Float32Array(buffer.slice(end,end+side*4));
  const cuts=new Uint8Array(buffer,end+side*4);
  const indices=new Uint32Array(nidx);
  for(let i=0;i<cuts.length;i++){
    const a=i+Math.floor(i/(side-1)), b=a+1,c=a+side,d=c+1,t=i*6;
    // Rotate the vertices so WebGL's last vertex corresponds to the first
    // vertex on D3D12 for flat-interpolated face attributes.
    indices[t]=cuts[i]?b:d; indices[t+1]=c; indices[t+2]=a;
    indices[t+3]=b; indices[t+4]=d; indices[t+5]=cuts[i]?c:a;
  }
  function height(x,z){
    const r=Math.hypot(x,z);
    let lo=0,hi=side-1;
    while(hi-lo>1) {
      const m=(lo+hi)>>1;
      if(radii[m]>r) hi=m;
      else lo=m;
    }
    const ratio=(lo+(r-radii[lo])/(radii[hi]-radii[lo]))/Math.max(r,1e-9);
    const col=Math.floor(x*ratio)+(side>>1), row=Math.floor(z*ratio)+(side>>1);
    for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
      if(i<0||j<0||i>=side-1||j>=side-1)continue;
      const off=(j*(side-1)+i)*6;
      for(let k=off;k<off+6;k+=3){
        const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3;
        const bx=pos[b]-pos[a],bz=pos[b+2]-pos[a+2],cx=pos[c]-pos[a],cz=pos[c+2]-pos[a+2];
        const dx=x-pos[a],dz=z-pos[a+2],det=bx*cz-bz*cx;
        const u=(dx*cz-dz*cx)/det, v=(dz*bx-dx*bz)/det;
        if(u>=-.00002 && v>=-.00002 && u+v<=1.00002)
          return pos[a+1]*(1-u-v)+pos[b+1]*u+pos[c+1]*v;
      }
    }
    throw Error('超出地形范围');
  }
  return {pos,colors,uv,indices,height};
}

export function readCity(buffer,side=1024){
  const [magic,n,m,padded]=new Uint32Array(buffer,0,4);
  const start=16+padded, atlas=start+n*4+m*4;
  if(magic!==0x31464349||padded<6*n||atlas+side*side*2>=buffer.byteLength)
    throw Error('地标数据不完整');
  const delta=new Int16Array(buffer,16,n*3),pos=new Float32Array(n*3);
  for(let k=0;k<3;k++){
    let v=0;
    for(let i=k;i<delta.length;i+=3)pos[i]=(v+=delta[i])/100;
  }
  const colors=new Uint8Array(buffer,start,n*4);
  const indices=new Uint32Array(buffer,start+n*4,m);
  for(let i=1;i<m;i++)indices[i]+=indices[i-1];
  const relief=new Uint8Array(buffer,atlas,side*side*2);
  const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,atlas+relief.length)));
  return {pos,colors,indices,relief,groups,side};
}

// Resolve the player's movement against local building courses. The previous
// position distinguishes a wall from a roof or the underside of a bridge.
function collide(groups,cam,x,z){
  let floor=-Infinity,ceiling=Infinity;
  for(const g of groups){
    const dx=x-g.x,dz=z-g.z;
    if(dx*dx+dz*dz>(g.name==='stone'?36:40000))continue;
    const ox=(cam.x-g.x)*g.c-(cam.z-g.z)*g.s,oz=(cam.x-g.x)*g.s+(cam.z-g.z)*g.c;
    let u=dx*g.c-dz*g.s,v=dx*g.s+dz*g.c;
    for(const [a,b,c,d,low,top,end] of g.boxes){
      if(u<=a-.32||u>=c+.32||v<=b-.32||v>=d+.32)continue;
      if(end!==undefined&&(v<b||v>d))continue;
      const high=end===undefined?top:top+(end-top)*(v-b)/(d-b);
      if(cam.y>=high+(cam.fly ? .91 : 1.4)||(end!==undefined&&ox>=a-.321&&ox<=c+.321))floor=Math.max(floor,high);
      else if(cam.y<=low-.13)ceiling=Math.min(ceiling,low-.14);
      else if(ox<=a-.319)u=a-.32;
      else if(ox>=c+.319)u=c+.32;
      else if(oz<=b-.319)v=b-.32;
      else if(oz>=d+.319)v=d+.32;
      else floor=Math.max(floor,high);
    }
    x=g.x+u*g.c+v*g.s;z=g.z-u*g.s+v*g.c;
  }
  return {x,z,floor,ceiling};
}

export const rad=Math.PI/180;
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function smooth(a,b,t) {
  const u=clamp((t-a)/(b-a),0,1);
  return u*u*(3-2*u);
}
export function newCamera(ground,groups) {
  const [stone,city]=groups;
  let vx=0,vy=0,vz=0,up=0,landed=true;
  const cam={ x:0,y:0,z:0,yaw:0,pitch:0,fov:58,time:0,fly:false,
    nearStone(){
      return Math.hypot(this.x-stone.x,this.z-stone.z)<=5.8&&Math.abs(this.y-stone.y-1.8)<3.5;
    },
    face(target,pitch){
      this.yaw=Math.atan2(this.x-target.x,this.z-target.z);
      this.pitch=pitch*rad;
      this.stop();
    },
    reset(slot=1){
      const start=ground(-8,40.5)+1.73, end=ground(4,-40)+1.73;
      this.fly=slot===3;
      [this.x,this.y,this.z,this.pitch,this.yaw]=
        slot===2?[4,end,-40,4,2]:slot===3?[-5,56,31,-12,-3]:[-8,start,40.5,4.3,0];
      this.pitch*=rad;this.yaw*=rad;this.fov=58;
      if(slot===4)this.face(city,19);
      if(slot===1)this.time=0;
      this.stop();landed=!this.fly;
    },
    stop(){vx=vy=vz=up=0;},
    toggleFly(){
      this.fly=!this.fly;this.stop();landed=false;
      if(!this.fly)this.y=Math.max(this.y,Math.max(ground(this.x,this.z),collide(groups,this,this.x,this.z).floor)+1.73);
    },
    jump(){if(landed&&!this.fly){up=5.1;landed=false;}},
    look(x,y){
      this.yaw-=x;
      this.pitch=clamp(this.pitch-y,-1.48,1.48);
    },
    step(dt,right,forward,lift,run){
      this.time+=dt;
      const sn=Math.sin(this.yaw),cs=Math.cos(this.yaw);
      const cp=this.fly?Math.cos(this.pitch):1;
      const dx=cs*right-sn*forward*cp, dz=-sn*right-cs*forward*cp;
      const dy=this.fly?Math.sin(this.pitch)*forward+lift:0;
      const speed=(run?9.4:4.4)*(this.fly?3.4:1)/Math.max(1,Math.hypot(dx,dy,dz));
      const blend=1-Math.exp(-dt*(this.fly?5:16));
      vx+=(dx*speed-vx)*blend; vy+=(dy*speed-vy)*blend; vz+=(dz*speed-vz)*blend;
      let x=this.x+vx*dt,z=this.z+vz*dt;
      const bound=Math.max(1,Math.hypot(x,z)/1400);
      x/=bound;z/=bound;
      const hit=collide(groups,this,x,z);
      x=hit.x;z=hit.z;
      let h=Math.max(ground(x,z),hit.floor)+1.73;
      if(this.fly)this.y=clamp(this.y+vy*dt,h-.8,Math.min(640,hit.ceiling));
      else {
        const planar=Math.hypot(vx,vz)*dt;
        if(h-this.y>Math.max(.06,planar*1.06)&&(landed||up<=0)){
          x=this.x;z=this.z;h=Math.max(ground(x,z),collide(groups,this,x,z).floor)+1.73;
        }
        up=Math.max(up-16*dt,-46);
        this.y+=up*dt;
        if(this.y>hit.ceiling){this.y=hit.ceiling;up=0;}
        if(this.y<=h||(landed&&this.y<h+planar+.018)){this.y=h;up=0;landed=true;}
        else landed=false;
      }
      this.x=x;this.z=z;
    },
    film(t){
      const start=ground(-8,40.5)+1.73, end=ground(4,-40)+1.73;
      this.time=t;
      const a=smooth(0,4.25,t), b=smooth(3.2,14.6,t), swell=Math.sin(Math.PI*b);
      this.x=-5-3*a+12*b-3.1*swell;
      this.y=12.9+(start-12.9)*a+4.55*smooth(3.6,8.4,t)-(start+4.55-end)*smooth(7.35,14.2,t);
      this.z=56-15.5*a-80.5*smooth(4.1,14.15,t);
      this.pitch=rad*(-5.5+9.8*a-8*smooth(4.5,8.5,t)+7.7*smooth(8.6,14.4,t));
      this.yaw=rad*(8-8*a+2*b-4*swell);
      this.fov=58-3.1*swell;
    }
  };
  cam.reset();
  return cam;
}
