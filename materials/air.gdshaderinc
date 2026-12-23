// Colours are art-directed in display space, then written in linear light.
global uniform float world_time;
const vec3 SUN = vec3(0.84,0.49,-0.54);

vec3 to_linear(vec3 x){
    return mix(x/12.92,pow(max(vec3(0.0),(x+0.055)/1.055),vec3(2.4)),step(0.04045,x));
}
float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float value_noise(vec2 p){
    vec2 cell=floor(p);
    vec2 u=fract(p);
    u=u*u*(3.0-2.0*u);
    return mix(mix(hash21(cell),hash21(cell+vec2(1,0)),u.x),
               mix(hash21(cell+vec2(0,1)),hash21(cell+vec2(1)),u.x),u.y);
}
vec3 horizon(vec3 rd){
    float towards=pow(max(0.0,dot(normalize(SUN),rd)),3.0);
    return mix(vec3(.79,.896,.956),vec3(1.0,.902,.715),towards);
}
