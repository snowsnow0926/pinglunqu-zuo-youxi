import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {expand} from '../web/quick.js';
import {readLand,readCity,newCamera} from '../web/world.js';
const cityData=inflateSync(readFileSync(new URL('../dist/city.bin',import.meta.url)));
const {groups}=readCity(cityData.buffer.slice(cityData.byteOffset,cityData.byteOffset+cityData.length));
const lite=inflateSync(readFileSync(new URL('../dist/approach.bin',import.meta.url)));
const preview=readCity(lite.buffer.slice(lite.byteOffset,lite.byteOffset+lite.length),128);
assert.deepEqual(preview.groups,groups);
assert.ok(preview.indices.every(i=>i<preview.pos.length/3));
const [stone,city]=groups;
assert.equal(stone.name,'stone');
assert.equal(city.name,'city');
assert.ok(Math.abs((city.x+8)*.54+(city.z-40.5)*.84)<.001&&city.x<-8);
const raw=inflateSync(readFileSync(new URL('../dist/land.bin',import.meta.url)));
const map=readLand(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
const small=readLand(expand(inflateSync(readFileSync(new URL('../dist/meadow.bin',import.meta.url)))));
assert.equal(map.indices.length/3,373248);
assert.equal(small.indices.length/3,41472);
for(const terrain of [map,small]){
  const cam=newCamera(terrain.height,groups);
  const h=()=>terrain.height(cam.x,cam.z);
  const tolerance=terrain===map ? .001 : .03;
  assert.ok(Math.abs(cam.y-13.56167)<tolerance);
  assert.ok(!cam.nearStone());
  cam.face(stone,0);
  for(let i=0;i<240;i++)cam.step(1/60,0,1,0,true);
  assert.ok(cam.nearStone()&&Math.hypot(cam.x-stone.x,cam.z-stone.z)>1.1,'Stone collision');
  cam.toggleFly();
  for(let i=0;i<120;i++)cam.step(1/60,0,0,1,false);
  assert.ok(!cam.nearStone());
  cam.reset(4);
  for(let i=0;i<1800;i++)cam.step(1/60,0,1,0,true);
  assert.ok(Math.hypot(cam.x+8,cam.z-40.5)>260,'Walk through the city along the avenue');
  cam.reset();
  for(let i=0;i<=900;i++) {
    cam.film(i/60);
    assert.ok(cam.y-h()>1.25,'Camera intersects terrain');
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
  assert.ok(Math.abs(cam.y-1.50786)<tolerance);
  cam.reset(3);
  assert.ok(cam.fly);
  for(let i=0;i<4000;i++)cam.step(1/60,1,0,0,true);
  assert.ok(Math.abs(Math.hypot(cam.x,cam.z)-1400)<.001);
  for(let i=0;i<4000;i++){
    const a=(i/100)*Math.PI;
    assert.ok(Number.isFinite(terrain.height(Math.sin(a)*i*.35,Math.cos(a)*i*.35)));
  }
  console.log('OK:',terrain.indices.length/3,'triangles: walk, jump, flight, bounds and 901 camera poses.');
}
