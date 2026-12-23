// Build with Node.js 22+ and no third-party packages. Uses the same mesh and
// shader functions as the desktop project. Only the generated dist is public.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {deflateSync,inflateSync} from 'node:zlib';
const base=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(base,'dist');
mkdirSync(out,{recursive:true});
const read=path=>readFileSync(join(base,path),'utf8').replaceAll('\r\n','\n');
const write=(name,data)=>writeFileSync(join(out,name),data);
const copy=(from,to)=>copyFileSync(join(base,from),join(out,to));
copy('web/ridge.webp','ridge.webp');
copy('web/dawn.webp','dawn.webp');
copy('web/approach.bin','approach.bin');
for(const file of ['index.html','game.js','style.css','renderer.js','world.js','quick.js']){
  write(file,read('web/'+file));
}
write('license.txt','\ufeff'+read('LICENSE'));
copy('world/first_light.svg','mark.svg');
copy('world/cumulus.mist','cloud.bin');
copy('world/landmarks.grove','city.bin');
write('chronicle.js','export default '+read('world/chronicle.json').trim()+';\n');
write('.nojekyll','');

// Indices are fully determined by one diagonal per grid cell. Keep full
// coordinate precision, store the 6 material parameters in normalized bytes.
const buf=readFileSync(join(base,'world/first.land'));
const count=buf.readUInt32LE(4), nidx=buf.readUInt32LE(8), side=buf.readUInt32LE(12);
if(buf.toString('ascii',0,4)!=='AS01'||side*side!==count||
  nidx!==6*(side-1)**2||buf.length!==16+36*count+4*side+4*nidx)throw Error('Unexpected mesh format');
const cut=16+12*count;
const mp=Buffer.alloc(cut+6*count+4*side+nidx/6);
buf.copy(mp,0,0,cut);
for(let i=0;i<count*6;i++)mp[cut+i]=Math.max(0,Math.min(255,Math.round(255*buf.readFloatLE(cut+4*i))));
const axis=16+36*count, end=cut+6*count;
buf.copy(mp,end,axis,axis+4*side);
for(let i=0;i<nidx/6;i++){
  const t=axis+4*side+i*24;
  const a=i+Math.floor(i/(side-1)), b=a+1, c=a+side, d=c+1;
  const diagonal=buf.readUInt32LE(t+4)===b;
  const tri=diagonal?[a,b,c,c,b,d]:[a,d,c,a,b,d];
  if(!tri.every((n,k)=>buf.readUInt32LE(t+k*4)===n))throw Error('Unexpected diagonal');
  mp[end+4*side+i]=Number(diagonal);
}
const land=deflateSync(mp,{level:9});
write('land.bin',land);

// A small first frame for mobile networks. Each packed node keeps its original
// jitter at 4-bit precision and its height to one centimetre.
const stride=3, small=(side-1)/stride+1;
if(side!==433)throw Error('Update the compact mesh layout');
const qn=small*small;
const q=Buffer.alloc(1+8*qn);
q[0]=stride;
const jitter=n=>Math.min(15,Math.max(0,Math.round(n/.035+7.5)));
for(let k=0;k<qn;k++){
  const a=k%small*stride,b=Math.floor(k/small)*stride,i=b*side+a;
  const x=mp.readFloatLE(16+i*12),z=mp.readFloatLE(24+i*12);
  const h=Math.round((20+mp.readFloatLE(20+i*12))*100);
  if(h<0||h>65535)throw Error('Update height encoding range');
  const r=Math.hypot(x,z);
  let lo=0,hi=400;
  for(let it=0;it<24;it++){
    const m=(lo+hi)*.5,x2=(m/90)**2;
    if(1.44*m*(1+.68*x2+.15*x2*x2)<r)lo=m;else hi=m;
  }
  const inv=lo/Math.max(r,1e-8);
  q[1+k]=jitter(x*inv-a+216)+16*jitter(z*inv-b+216);
  q[1+qn+k]=h>>8;q[1+qn*2+k]=h&255;
  for(let j=0;j<4;j++)q[1+qn*(3+j)+k]=mp[cut+4*i+j];
  q[1+qn*7+k]=Math.round(mp[cut+count*4+2*i]/17)+16*Math.round(mp[cut+count*4+2*i+1]/17);
}
const startup=deflateSync(q,{level:9});
write('meadow.bin',startup);
const skyMap=inflateSync(readFileSync(join(base,'world/cumulus.mist')));
const sw=1024,sh=144;
const skyLite=Buffer.alloc(sw*sh*2);
for(let j=0;j<sh;j++)for(let i=0;i<sw;i++){
  let alpha=0,light=0;
  for(let b=0;b<8;b++)for(let a=0;a<8;a++){
    const p=2*((8*j+b)*8192+8*i+a);
    alpha+=skyMap[p+1];light+=skyMap[p+1]*skyMap[p];
  }
  const k=2*(j*sw+i);
  skyLite[k]=alpha?Math.round(light/alpha):183;
  skyLite[k+1]=Math.round(alpha/64);
}
const morning=deflateSync(skyLite,{level:9});
write('morning.bin',morning);
console.log('First play bytes',startup.length,morning.length);
// Port the existing Godot fragment functions to WebGL without duplicating them.
// WebGL canvas colours are already in display space.
const common=read('materials/air.gdshaderinc').replace('global uniform','uniform')
  .replace('sampler2D relief : filter_linear, repeat_disable','highp sampler2D relief');
const landmarks=read('materials/landmarks.gdshader').split('void fragment()')[1]
  .replace('ALBEDO=to_linear(col);','pixel=vec4(col,1.0);');
const fragment=read('materials/ground.gdshader');
const ground=fragment.slice(fragment.indexOf('float fleck('))
  .replace('void fragment()', 'void main()')
  .replace('mat3(INV_VIEW_MATRIX)*n','n')
  .replaceAll('VERTEX','place')
  .replace('ALBEDO=to_linear(col);','pixel=vec4(col,1.0);');
const sky=read('materials/sky.gdshader').split('void sky()')[1]
  .replace('COLOR=to_linear(col);','pixel=vec4(col,1.0);');
if(!sky.includes('pixel=')||!ground.includes('pixel='))throw Error('Shader interface changed');
const shaders=Object.entries({common,ground,sky,landmarks}).map(([key,src])=>
  'export const '+key+' = '+JSON.stringify(src)+';\n').join('');
write('shaders.js',shaders);
// One module request on high-latency connections. These sources use only
// static, single-line imports with the same binding names.
const sources=['quick','world','renderer','game'].map(name=>
  read('web/'+name+'.js').replace(/^import .* from '\.\/[a-z]+\.js';\n/gm,''));
write('play.js',[shaders,'const chronicle='+read('world/chronicle.json').trim()+';',...sources].join('\n'));
console.log('Built',out,'vertices',count,'triangles',nidx/3,'mesh bytes',land.length);
