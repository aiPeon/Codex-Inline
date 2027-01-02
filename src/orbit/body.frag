#version 300 es
precision highp float;
uniform sampler2D moon,day,night,sun,voyage,clouds;
uniform float passage;
uniform float time,level,infinity,burst;
uniform int family;
in vec2 uv;
out vec4 frag;
float gauss(float x){return exp(-x*x);}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float sat(float x){return clamp(x,0.,1.);}
vec4 terra(){
 vec2 xy=uv*(passage>0.?vec2(160,111):vec2(124));
 float f=mix(level,1.,infinity),t=time,a=passage;
 float reorient=smoothstep(0.,.72,a);
 // Match the 80 px cruise radius before ignition, including lower settings.
 float R=mix(59.+21.*f,80.,reorient);
 vec2 p=xy/R;
 float r=length(p),z=sqrt(max(0.,1.-r*r));
 vec3 n=vec3(p,z);
 float tilt=mix(.245,.435,reorient);
 vec3 q=n;
 q.yz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*q.yz;
 float lon=.006+.178*f+.012*t;
 lon+=reorient*(fract(.32-lon+.5)-.5);
 vec2 st=vec2(.5+lon+atan(q.x,q.z)/6.283185,.5+asin(clamp(q.y,-1.,1.))/3.14159);
 float west=smoothstep(-.09,.86,-p.x),north=smoothstep(0.,.47,-p.y);
 st+=reorient*vec2(10.9*west-6.*smoothstep(0.,.35,p.x)*north,-west*(8.5+2.*p.y)-4.3*(1.-north)*gauss((p.x+.25)*3.7))/vec2(360.,180.);
 st.y=clamp(st.y,.005,.995);
 vec3 ground=textureLod(day,st,1.).rgb;
 float lights=textureLod(night,st,1.).r;
 float ocean=smoothstep(.016,.09,ground.b-ground.r);
 vec2 drift=vec2(.0045*t+.022,.002*sin(t*.5));
 float cloud=textureLod(clouds,st+drift,.45).r;
 cloud=smoothstep(.105,.92,cloud)*.84;
 // Move the terminator off the visible hemisphere at the last native stop.
 float full=smoothstep(.97,1.,f)*(1.-smoothstep(.0,.24,a));
 // At Low only the night map, terrain and clouds remain visible.
 float dawn=smoothstep(0.,.035,f);
 // Place the terminator at x = 2f-1 on the horizontal diameter.
 float x=2.*f-1.;
 float angle=atan(sqrt(max(0.,1.-x*x)),.92848*x);
 angle=mix(angle,3.14159265,smoothstep(.025,.9,a));
 vec3 dir=vec3(-.92848*sin(angle),-.37139*sin(angle),cos(angle));
 float u=dot(dir,n),light=sqrt(max(u,0.)),limb=pow(1.-z,2.);
 float sunrise=mix(smoothstep(-.069,.099,u),1.,full);
 vec3 sea=mix(vec3(.009,.137,.36),vec3(.022,.45,.72),sat((ground.b-.075)*2.36));
 vec3 land=mix(ground*vec3(1.03,1.11,1.06),sea,ocean);
 float shadow=textureLod(clouds,st+drift+vec2(-.002,-.001),1.).r;
 vec3 noon=land*(.58+.65*light)*(1.-.22*shadow);
 vec3 halfDir=dir+vec3(0,0,1);
 float spec=sat(dot(n,halfDir)/max(length(halfDir),.0001));
 noon+=ocean*vec3(.97,.90,.69)*(.33*pow(spec,65.)+.105*pow(spec,13.));
 noon=mix(noon,vec3(.90,.955,1.)*(.58+.56*light),cloud);
 vec3 dark=vec3(.009,.032,.088)+ground*.102+cloud*vec3(.022,.049,.091);
 dark+=vec3(1.,.653,.285)*pow(max(0.,lights-.068),.80)*2.82*(1.-.44*cloud);
 vec3 col=mix(dark,noon,sunrise);
 col+=(1.-full)*vec3(1.,.486,.167)*(.15+.15*cloud+.18*limb)*exp(-abs(u-.01)*25.);
 col+=(1.-full)*vec3(.59,.213,.044)*.16*gauss((u+.002)*7.8);
 float litSide=smoothstep(-.19,.52,u);
 float weight=(.31+.69*f)*(.24+.76*litSide);
 col+=vec3(.17,.53,.95)*limb*(.29+weight)+vec3(.69,.87,1.)*weight*gauss((r-1.)*36.);
 float dist=max(0.,length(xy)-R);
 col=mix(dark,col,dawn);
 float scatter=(.12+.78*weight)*(.63*exp(-dist/7.4)+.42*exp(-dist/2.5)+.18*gauss(dist/19.));
 vec3 halo=vec3(.102,.441,.987)+vec3(.74,.91,1.)*weight*exp(-dist/1.5);
 if(infinity>0.){
  float band=p.y+.21*sin(4.*p.x+t*.35)+.09*cos(7.*p.x-.7*t);
  float aurora=gauss((abs(band)-.61)*7.)*(.65+.2*sin(p.x*38.+t)+.13*cos(p.x*65.-t));
  vec3 polar=ground*.24+textureLod(night,st,1.).rgb*2.+aurora*mix(vec3(.04,1.,.74),vec3(.66,.27,1.),smoothstep(.49,.8,abs(band)));
  col=mix(col,polar+vec3(.03,.22,.54)*limb+vec3(.01,.025,.062),infinity);
  halo=mix(halo,vec3(.02,.84,.85),infinity);
  scatter=mix(scatter,.78*exp(-dist/8.),infinity);
 }
 col+=burst*.36;
 scatter+=burst*.75*gauss((r-1.29+.5*burst)*18.);
 float alpha=dawn*sat(scatter)*(1.-smoothstep(97.,111.,length(xy)));
 vec3 outside=halo*alpha;
 if(a>0.){
  vec3 arrival=texture(voyage,uv*.5+.5).rgb;
  float sky=smoothstep(.04,.94,a);
  float shade=(1.-smoothstep(-.42,.05,u))*smoothstep(.47,.90,a);
  col=mix(col,arrival,max(shade,smoothstep(.75,1.,a)));
  outside=mix(outside,arrival,sky);
  alpha=mix(alpha,1.,sky);
 }
 float edge=1.-smoothstep(-.48,.48,length(xy)-R);
 float cov=mix(alpha,1.,edge);
 return vec4(mix(outside,col,edge)/max(.00001,cov),cov);
}
void main(){
 if(family==1){frag=terra();return;}
 float t=time,f=mix(level,1.,infinity),h=infinity,pulse=.5+.5*sin(t*1.8);
 float size=family==0?.71+.29*f:.56+.48*f;
 vec2 local=uv;
 vec2 p=local*1.38/mix(size,1.,h);
 float r=length(p),z=sqrt(max(0.,1.-r*r)),a=atan(p.y,p.x);
 float edge=1.-smoothstep(.993,1.005,r);

 float angle=acos(mix(cos(2.86),1.,f));
 float sunup=z*cos(angle)-p.x*sin(angle)-.09*p.y;
 float light=max(0.,sunup);
 vec2 coord=vec2(fract(atan(p.x,max(z,.001))/6.283185+.5+t*(family==0?.009:.023)+f*(family==0?.13:.42)),asin(clamp(p.y,-1.,1.))/3.141593+.5);
 vec3 col,halo;
 float opacity=edge,glow=exp(-abs(r-1.)*10.);
 if(family==0){
  vec3 rock=texture(moon,coord).rgb;
  col=rock*(.16+1.55*pow(light,.54))+vec3(.055,.068,.095)*(1.-light);
  col=mix(col,rock*1.24+vec3(.14,.17,.21)+.16*pow(1.-z,2.),h);
  halo=vec3(.40,.67,1.);
  glow*=.22+h*.64;
  glow+=h*(.24*gauss((r-1.14-.022*pulse)*45.)+.12*gauss((r-1.24)*75.));
 }else{
  vec4 tex=texture(sun,turn(.076*t+1.42*f)*p*.46+.5);
  float v=dot(tex.rgb,vec3(.66,.31,.03));
  float rays=.5+.16*sin(21.*a+t)+.09*sin(72.*a-2.*t)+.16*cos(13.*a+t*.7);
  halo=mix(vec3(1.,.46,.075),vec3(.04,.48,1.),h);
  col=mix(tex.rgb*vec3(.78+.55*f,.46+f,.44+f)+vec3(.24,.12,.015)*f,vec3(.07,.28,.83)+vec3(1.,1.,.65)*v*1.45,h);
  col=mix(col,vec3(1.,.49+.5*v,.07+.62*v)*(.74+.46*v),f*(1.-h));
  col+=halo*(.4+.6*f)*pow(1.-z,2.);
  col+=halo*.28*smoothstep(.73,.92,r);
  opacity=tex.a*(1.-smoothstep(.99,1.09,r));
  glow=exp(-abs(r-.91)*(14.-10.*f)/(rays+.37))*(.68+.32*f);
  float stream=.48+.19*sin(43.*a+sin(19.*a+t)+t*.72)+.13*sin(93.*a-t)+.17*sin(17.*a+.6*t)+.09*cos(157.*a+t);
  glow+=f*f*exp(-abs(r-1.)*3.5)*stream*.66;
 }
 glow+=burst*.75*gauss((r-1.29+.5*burst)*18.);
 col+=burst*.36;
 float alpha=mix(min(glow,.95),1.,opacity)*(1.-smoothstep(1.06,1.38,length(local)*1.38));
 frag=vec4(mix(halo,col,opacity),alpha);
}
