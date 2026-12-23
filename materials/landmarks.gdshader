shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled;
#include "res://materials/air.gdshaderinc"
varying vec3 place;
void vertex(){
    place=VERTEX;
}
void fragment(){
    vec3 p=place;
    vec3 rd=p-CAMERA_POSITION_WORLD;
    float dist=length(rd);
    rd/=dist;
    vec3 n=normalize(cross(dFdx(place),dFdy(place)));
    if(dot(n,rd)>0.){n=-n;}
    vec3 light=normalize(SUN);
    vec3 col=COLOR.rgb;
    float sun=max(0.,dot(n,light));
    float top=max(0.,n.y);
    float cover=city_shadow(p);
    float grain=value_noise(p.xz*1.8+p.y*vec2(1.3,.67))-.5;
    float patina=value_noise(p.xz*.41+p.y*vec2(.24,.36))-.5;
    float lit=sun*(1.-cover*.85);
    vec3 shade=vec3(.46,.59,.69)+vec3(.14,.16,.16)*top;
    vec3 beam=vec3(.65,.53,.38)*lit;
    col=col*(shade+beam)*(1.+.08*grain+.13*patina);
    col+=vec3(.016,.044,.06)*(1.-lit);
    col*=.91+.09*n.y;
    // Amber and turquoise inlays, and narrow illuminated slit windows.
    vec2 crossway=normalize(SUN.xz);
    vec2 local=vec2(dot(p.xz,crossway.yx*vec2(1.,-1.)),dot(p.xz,crossway));
    vec2 cell=vec2(abs(dot(n.xz,crossway))>.5?local.x:local.y,p.y)/vec2(2.41,4.23);
    vec2 pixel_width=min(vec2(.23),fwidth(cell)*.54);
    vec2 pane=1.-smoothstep(vec2(.125,.27)-pixel_width,vec2(.125,.27)+pixel_width,abs(fract(cell)-.5));
    vec2 paving=local/vec2(1.85,1.18);
    vec2 blur=min(fwidth(paving)*.6,vec2(.22));
    if(COLOR.a>.9){
        col=COLOR.rgb*(.97+.055*sin(world_time*1.92+p.y*1.2));
    }else if(COLOR.a>.4){
        paving.x+=.5*mod(floor(paving.y),2.);
        vec2 tile=1.-smoothstep(vec2(.48)-blur,vec2(.491)+blur,abs(fract(paving)-.5));
        col*=.80+.16*tile.x*tile.y+.09*hash21(floor(paving));
    }else if(COLOR.a>.1&&abs(n.y)<.1){
        float room=hash21(floor(cell));
        vec3 window_light=mix(vec3(.068,.166,.213),vec3(.99,.79,.355),step(.49,room));
        col=mix(col,window_light,pane.x*pane.y);
    }
    float air=1.-exp(-.00118*dist-.15*(1.-exp(-dist*.006)));
    vec3 mist=mix(vec3(.41,.695,.893),horizon(rd),smoothstep(260.,1500.,dist));
    col=mix(col,mist,air);
    ALBEDO=to_linear(col);
}
