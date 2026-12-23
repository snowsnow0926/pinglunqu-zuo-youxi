shader_type sky;
#include "res://materials/air.gdshaderinc"
uniform sampler2D cumulus : filter_linear_mipmap, repeat_enable;

void sky(){
    vec3 v=normalize(EYEDIR);
    vec3 l=normalize(SUN);
    float t=clamp(v.y,0.,1.);
    float s=max(dot(v,l),0.);
    vec3 blue=mix(vec3(.104,.615,.872),vec3(.04,.225,.663),smoothstep(.08,.90,t));
    vec3 col=mix(horizon(v),blue,smoothstep(.092,.568,t)*.78+.22*(1.-exp(-4.5*t)));
    col+=vec3(.29,.186,.096)*pow(s,5.)+vec3(.236,.223,.174)*pow(s,50.);
    col=mix(col,vec3(1.,1.,.938),smoothstep(.99957,.99975,s));
    float yaw=atan(v.x,-v.z);
    float pitch=asin(t);
    vec2 uv=vec2(.5+(yaw-.00146*world_time)/TAU,pitch*8192./(1152.*TAU));
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=round(dx.x);
    dy.x-=round(dy.x);
    vec2 c=textureGrad(cumulus,uv,dx,dy).rg;
    vec3 shade=mix(vec3(.594,.759,.927),vec3(.788,.793,.833),pow(s,4.));
    vec3 silver=mix(vec3(1.,1.,.998),vec3(1.04,1.,.897),s*s);
    vec3 puff=mix(shade,silver,smoothstep(.04,.9,c.r));
    col=mix(col,puff,c.g*smoothstep(.045,.32,pitch)*(1.-smoothstep(.79,.87,pitch)));
    COLOR=to_linear(col);
}
