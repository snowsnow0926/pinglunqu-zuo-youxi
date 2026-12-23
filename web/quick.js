// Build a lower density mesh from a subset of exactly the same terrain samples.
// Unpack it into the regular AS01 layout so walking uses the displayed triangles.
export function expand(data){
  const src=new Uint8Array(data), stride=src[0], side=432/stride+1;
  const n=side*side,total=(side-1)**2;
  if(![3,4].includes(stride)||src.length!==1+8*n)throw Error('地形数据不完整');
  const result=new ArrayBuffer(16+n*18+side*4+total);
  const hdr=new DataView(result);
  hdr.setUint32(0,0x41533031);
  hdr.setUint32(4,n,true);
  hdr.setUint32(8,total*6,true);
  hdr.setUint32(12,side,true);
  const p=new Float32Array(result,16,n*3);
  const colors=new Uint8Array(result,16+n*12,4*n);
  const uv=new Uint8Array(result,16+n*16,2*n);
  const cuts=new Uint8Array(result,16+n*18+side*4);
  const stretch=r=>{const q=(r/90)**2;return 1.44*(1+.68*q+.15*q*q);};
  for(let i=0;i<side;i++){
    const d=i*stride;hdr.setFloat32(16+18*n+4*i,d*stretch(d),true);
  }
  for(let k=0;k<n;k++){
    const u=src[1+k];
    const x=(k%side)*stride-216+((u&15)-7.5)*.035;
    const z=Math.floor(k/side)*stride-216+((u>>4)-7.5)*.035;
    const s=stretch(Math.hypot(x,z));
    p[k*3]=x*s;p[k*3+2]=z*s;
    p[k*3+1]=((src[1+n+k]<<8)|src[1+2*n+k])/100-20;
    for(let i=0;i<4;i++)colors[k*4+i]=src[1+(3+i)*n+k];
    uv[k*2]=(src[1+7*n+k]&15)*17;
    uv[k*2+1]=(src[1+7*n+k]>>4)*17;
  }
  const d=(a,b)=>(p[3*a]-p[3*b])**2+(p[3*a+1]-p[3*b+1])**2+(p[3*a+2]-p[3*b+2])**2;
  for(let i=0;i<total;i++){
    const a=i+Math.floor(i/(side-1));
    cuts[i]=Number(d(a+1,a+side)<d(a,a+side+1));
  }
  return result;
}
