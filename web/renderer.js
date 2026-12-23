import {expand} from './quick.js';
import {common,ground,sky,landmarks} from './shaders.js';
import {getBytes,readLand,readCity,rad} from './world.js';

const shared=`#version 300 es
precision highp float;
precision highp int;
uniform highp vec3 CAMERA_POSITION_WORLD;
uniform mat3 axes;
uniform vec2 scale;
const float TAU=6.283185307179586;
`;
const surfaceVS=shared+common+`
layout(location=0) in vec3 vertex;
layout(location=1) in vec4 properties;
layout(location=2) in vec2 details;
out vec3 place;
out vec4 COLOR;
out vec2 UV;
flat out float face;
void main(){
  place=vertex;
  COLOR=properties;
  UV=details;
  face=hash21(vertex.xz);
  vec3 p=(vertex-CAMERA_POSITION_WORLD)*axes;
  const float near=.08, far=5600.;
  gl_Position=vec4(p.xy/scale,((far+near)*p.z-2.*far*near)/(far-near),p.z);
}`;
const surfaceInputs=shared+common+`
in vec3 place;
in vec4 COLOR;
in vec2 UV;
flat in float face;
out vec4 pixel;
`;
const skyVS=shared+`
out vec3 direction;
void main(){
  vec2 clip=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(clip,1.,1.);
  direction=axes*vec3(clip*scale,1.);
}`;
const skyFS=shared+common+`
in vec3 direction;
uniform highp sampler2D cumulus;
out vec4 pixel;
void main()`+sky.replace('EYEDIR','direction');

function program(gl,vs,fs){
  const p=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);
    gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p,sh); gl.deleteShader(sh);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u=name=>gl.getUniformLocation(p,name);
  gl.useProgram(p);
  gl.uniform1i(u('relief'),1);
  const origin=u('CAMERA_POSITION_WORLD'), basis=u('axes'),time=u('world_time'),scale=u('scale');
  return (camera,axes,x,y)=>{
    gl.useProgram(p);
    if(origin)gl.uniform3f(origin,camera.x,camera.y,camera.z);
    gl.uniformMatrix3fv(basis,false,axes);
    gl.uniform2f(scale,x,y);
    gl.uniform1f(time,camera.time);
  };
}
function cloudTexture(gl,bytes,texture){
  let w=bytes.byteLength===1024*144*2?1024:8192,h=w*1152/8192;
  let src=new Uint8Array(bytes);
  if(src.length!==w*h*2)throw Error('云层数据不完整');
  while(w>gl.getParameter(gl.MAX_TEXTURE_SIZE)){
    let half=new Uint8Array(w*h/2);
    for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
      const k=2*(y*w+x), j=(y>>1)*w+x;
      half[j]=src[k];half[j+1]=src[k+1];
    }
    src=half;w>>=1;h>>=1;
  }
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,w,h,0,gl.RG,gl.UNSIGNED_BYTE,src);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
}
export async function buildRenderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:false});
  if(!gl)throw Error('WEBGL');
  if(!window.DecompressionStream)throw Error('DEFLATE');
  const surface=program(gl,surfaceVS,surfaceInputs+ground), air=program(gl,skyVS,skyFS);
  const scenery=program(gl,surfaceVS,surfaceInputs+'void main()'+landmarks);
  const [first,clouds,city]=await Promise.all([getBytes('meadow.bin').then(expand).then(readLand),getBytes('morning.bin'),getBytes('approach.bin').then(data=>readCity(data,128))]);
  let land=first;
  const texture=gl.createTexture();
  cloudTexture(gl,clouds,texture);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers=[gl.createBuffer(),gl.createBuffer(),gl.createBuffer()];
  function attribute(i,size,array,type,buffer=buffers[i]){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,size,type,type!==gl.FLOAT,0,0);
  }
  const elem=gl.createBuffer();
  function upload(data){
    gl.bindVertexArray(vao);
    attribute(0,3,data.pos,gl.FLOAT);
    attribute(1,4,data.colors,gl.UNSIGNED_BYTE);
    attribute(2,2,data.uv,gl.UNSIGNED_BYTE);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elem);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW);
    land=data;
  }
  upload(land);
  const cityVao=gl.createVertexArray();
  const points=gl.createBuffer(),tints=gl.createBuffer(),faces=gl.createBuffer();
  let cityCount;
  function uploadCity(data){
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,data.side,data.side*2,0,gl.RED,gl.UNSIGNED_BYTE,data.relief);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(cityVao);
    attribute(0,3,data.pos,gl.FLOAT,points);
    attribute(1,4,data.colors,gl.UNSIGNED_BYTE,tints);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW);
    cityCount=data.indices.length;
  }
  uploadCity(city);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const axes=new Float32Array(9);
  let width=0,height=0;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const mobile=matchMedia('(pointer:coarse)').matches;
    const ratio=Math.min(devicePixelRatio,Math.sqrt((mobile?1300000:3100000)/(w*h)));
    width=canvas.width=Math.max(1,Math.round(w*ratio));
    height=canvas.height=Math.max(1,Math.round(h*ratio));
    gl.viewport(0,0,width,height);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  function draw(c){
    const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch);
    axes.set([cs,0,-sn,sn*sp,cp,cs*sp,-sn*cp,sp,-cs*cp]);
    const aspect=width/height, y=Math.tan(c.fov*rad/2)*Math.min(1.47,Math.max(1,Math.sqrt(1.19/aspect))),x=y*aspect;
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    surface(c,axes,x,y);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,land.indices.length,gl.UNSIGNED_INT,0);
    scenery(c,axes,x,y);
    gl.bindVertexArray(cityVao);
    gl.drawElements(gl.TRIANGLES,cityCount,gl.UNSIGNED_INT,0);
    air(c,axes,x,y);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  async function refine(){
    const [detail,sky]=await Promise.all([getBytes('land.bin').then(readLand),getBytes('cloud.bin')]);
    return ()=>{upload(detail);cloudTexture(gl,sky,texture);};
  }
  const refineCity=()=>getBytes('city.bin').then(readCity).then(uploadCity);
  return {draw,height:(x,z)=>land.height(x,z),refine,refineCity,groups:city.groups};
}
