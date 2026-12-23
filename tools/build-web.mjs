// Build with Node.js 22+ and no third-party packages. Uses the same mesh and
// shader functions as the desktop project. Only the generated dist is public.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {deflateSync} from 'node:zlib';
const base=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(base,'dist');
mkdirSync(out,{recursive:true});
const read=path=>readFileSync(join(base,path),'utf8').replaceAll('\r\n','\n');
const write=(name,data)=>writeFileSync(join(out,name),data);
const copy=(from,to)=>copyFileSync(join(base,from),join(out,to));
for(const file of ['ridge.webp','index.html','game.js','style.css','renderer.js','world.js']){
  copy('web/'+file,file);
}
write('license.txt','\ufeff'+read('LICENSE'));
copy('world/first_light.svg','mark.svg');
copy('world/cumulus.mist','cloud.bin');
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

// Port the existing Godot fragment functions to WebGL without duplicating them.
// WebGL canvas colours are already in display space.
const common=read('materials/air.gdshaderinc').replace('global uniform','uniform');
const fragment=read('materials/ground.gdshader');
const ground=fragment.slice(fragment.indexOf('float fleck('))
  .replace('void fragment()', 'void main()')
  .replace('mat3(INV_VIEW_MATRIX)*n','n')
  .replaceAll('VERTEX','place')
  .replace('ALBEDO=to_linear(col);','pixel=vec4(col,1.0);');
const sky=read('materials/sky.gdshader').split('void sky()')[1]
  .replace('COLOR=to_linear(col);','pixel=vec4(col,1.0);');
if(!sky.includes('pixel=')||!ground.includes('pixel='))throw Error('Shader interface changed');
write('shaders.js',Object.entries({common,ground,sky}).map(([key,src])=>
  'export const '+key+' = '+JSON.stringify(src)+';\n').join(''));
console.log('Built',out,'vertices',count,'triangles',nidx/3,'mesh bytes',land.length);
