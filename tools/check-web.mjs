import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readLand,newCamera} from '../web/world.js';
const raw=inflateSync(readFileSync(new URL('../dist/land.bin',import.meta.url)));
const map=readLand(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
const cam=newCamera(map.height);
const h=()=>map.height(cam.x,cam.z);
assert.equal(map.indices.length/3,373248);
assert.ok(Math.abs(cam.y-13.56167)<.001);
for(let i=0;i<=900;i++) {
  cam.film(i/60);
  assert.ok(cam.y-h()>1.35,'Camera intersects terrain');
}
assert.ok(Math.abs(cam.z+40)<1e-6);
cam.reset();
for(let i=0;i<1200;i++)cam.step(1/60,0,1,0,false);
assert.ok(cam.z < -40);
cam.jump();
for(let i=0;i<15;i++)cam.step(1/60,0,0,0,false);
assert.ok(cam.y-h()>2.2);
for(let i=0;i<120;i++)cam.step(1/60,0,0,0,false);
assert.ok(Math.abs(cam.y-h()-1.73)<.001);
cam.toggleFly();
for(let i=0;i<60;i++)cam.step(1/60,0,0,1,true);
assert.ok(cam.y-h()>18);
cam.reset(2);
assert.ok(Math.abs(cam.y-1.50786)<.001);
cam.reset(3);
assert.ok(cam.fly);
for(let i=0;i<4000;i++)cam.step(1/60,1,0,0,true);
assert.ok(Math.abs(Math.hypot(cam.x,cam.z)-1400)<.001);
for(let i=0;i<4000;i++){
  const a=(i/100)*Math.PI;
  assert.ok(Number.isFinite(map.height(Math.sin(a)*i*.35,Math.cos(a)*i*.35)));
}
console.log('OK: terrain, walk, jump, flight, bounds and 901 camera poses.');
