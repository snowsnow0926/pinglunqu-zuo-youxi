shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled;
#include "res://materials/air.gdshaderinc"
varying vec3 place;
varying flat float face;
void vertex(){
    place=VERTEX;
    face=hash21(VERTEX.xz);
}
// Small, irregular inlays stay on the terrain itself and fade before they
// alias. The two scales also give the viewer a cue for walking speed.
float fleck(vec2 at, float pattern){
    vec2 cell=floor(at);
    vec2 uv=fract(at)-.5;
    float rnd=hash21(cell);
    vec2 delta=vec2(rnd,hash21(cell+1.29))-.5;
    uv-=delta*.52;
    uv.y+=uv.x*(rnd-.43)*.65;
    float shape=abs(uv.x)+abs(uv.y)*1.52;
    float aa=min(.24,.78*length(fwidth(at)));
    return (1.-smoothstep(.139-aa,.154+aa,shape))*
           smoothstep(.29,.47,pattern+delta.y)*(rnd>.34?1.0:-.62);
}
void fragment(){
    vec3 p=place;
    vec3 rd=p-CAMERA_POSITION_WORLD;
    float dist=length(rd);
    rd/=dist;
    vec3 cross_n=cross(dFdy(VERTEX),dFdx(VERTEX));
    vec3 n=cross_n*inversesqrt(max(1e-23,dot(cross_n,cross_n)));
    n=mat3(INV_VIEW_MATRIX)*n;
    if(n.y<0.){n=-n;}
    float incline=1.0-n.y;
    float sun=dot(n,normalize(SUN));
    float ambient=COLOR.r;
    float open=COLOR.g;
    float hue=COLOR.b;
    float stone=COLOR.a;
    float farland=smoothstep(24.0,117.0,p.y);
    float snow=smoothstep(109.,222.,p.y+21.*(UV.x-.5)+26.*(UV.y-.5))*
               smoothstep(.19,.82,n.y+.24*UV.x-.04+(.27*face-.135));
    float rock=smoothstep(.145,.28,incline+.057*(face-.5)+.089*(stone-.44)+.145*farland);
    rock=max(rock,farland*.90);
    vec2 wind=vec2(-.52,.29)*world_time;
    vec2 q=(p.xz-vec2(1.714,-1.102)*p.y+wind)/72.0;
    float cover=value_noise(q+vec2(-2.37,4.17))+.24*value_noise(q*2.6)+.08*value_noise(q*6.9);
    float clouds=1.0-.84*smoothstep(.67,.89,cover);
    float nearby=p.z+5.*sin(world_time*.08)+.31*p.x+4.5*value_noise((p.xz+wind)/12.);
    clouds*=1.-.77*smoothstep(18.,28.,nearby);
    float shadow=city_shadow(p);
    float direct=open*clouds*(1.-shadow);
    float lit=smoothstep(-.14,.47,sun)*direct;
    float tone=clamp(.25+.45*sun,0.,1.);
    float meadow=smoothstep(.05,.91,hue+.14*(UV.y-.5)+.10*(face-.5));
    vec3 grass_sun=mix(vec3(.385,.736,.325),vec3(.95,.886,.379),meadow);
    vec3 grass_shade=mix(vec3(.065,.369,.352),vec3(.301,.578,.321),meadow);
    vec3 turf=mix(grass_shade,grass_sun,lit*.89+tone*.30);
    turf+=vec3(.11,.085,.02)*(sun-.44)*direct;
    turf+=vec3(.048,.042,.032)*(face-.5);
    float patches=value_noise(p.xz*.66)*.66+.34*value_noise(p.xz*.225);
    float sprig=fleck(p.xz*vec2(2.12,1.78),patches)*(1.-smoothstep(8.,39.,dist));
    sprig+=fleck(p.zx*vec2(4.35,4.62),patches)*(1.-smoothstep(4.,17.,dist))*.76;
    turf+=vec3(.219,.164,.063)*sprig*(.53+.32*lit);
    turf+=vec3(.068,.060,.042)*(patches-.49)*(1.-smoothstep(20.,52.,dist));

    // Interrupted seams in the exposed rock.
    float strata=p.y*.173-p.x*.019+.56*stone+.040*p.z+.17*UV.y;
    float ledge=step(.82,fract(strata))*.072*(1.-smoothstep(55.,320.,dist));
    vec3 stone_lit=mix(vec3(.78,.406,.198),vec3(1.0,.816,.553),stone);
    vec3 stone_dark=mix(vec3(.19,.21,.293),vec3(.481,.407,.381),stone);
    stone_lit=mix(stone_lit,vec3(.79,.72,.663),farland);
    stone_dark=mix(stone_dark,vec3(.135,.237,.386),farland);
    vec3 cliff=mix(stone_dark,stone_lit,lit*.91+tone*.28);
    cliff+=(.12*(face-.5)-ledge+.12*(UV.y-.5))*vec3(1.,.863,.692);
    vec3 ice=mix(vec3(.464,.656,.823),vec3(1.12,1.11,1.071),.1+.28*n.y+.56*smoothstep(-.23,.53,sun));
    vec3 col=mix(mix(turf,cliff,rock),ice,snow);
    col*=1.-.22*shadow;
    col*=mix(vec3(.53,.585,.643),vec3(1.),ambient);
    float d=max(0.,dist-3.);
    float floor_fog=(1.-smoothstep(3.,107.,p.y))*(1.-exp(-.0042*d));
    float haze=1.-exp(-d*.00113-.53*floor_fog-.24*(1.-exp(-.0046*d)));
    haze*=1.-.14*smoothstep(103.,190.,p.y)*(1.-smoothstep(1250.,1820.,d));
    float forward=pow(max(0.,dot(rd,normalize(SUN))),4.);
    vec3 air=mix(vec3(.39,.684,.884),vec3(1.,.865,.692),forward);
    air=mix(air,horizon(rd),smoothstep(425.,2330.,d)*.77);
    col=mix(col,air,haze);
    col+=vec3(.132,.139,.132)*floor_fog*(1.-haze);
    col+=vec3(.204,.119,.051)*pow(max(0.,dot(rd,normalize(SUN))),7.);
    col=mix(col,col*vec3(1.055,1.074,1.03)+vec3(.057,.02,.0),smoothstep(43.,277.,d)*floor_fog);
    col=mix(col,horizon(rd),smoothstep(1730.,2750.,length(p.xz)));
    ALBEDO=to_linear(col);
}
