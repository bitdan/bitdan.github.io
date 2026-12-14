const quadVertex = `#version 300 es
void main() {
  vec2 pos = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(pos, 0., 1.);
}`;
const shared = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec2 tilt;
uniform float t, force, zoom, intensity;
out vec4 pixel;
const float PI=3.14159265;

mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),s=fract(p);
  s=s*s*(3.-2.*s);
  return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
}
float fbm(vec2 p) {
  return .52*noise(p)+.26*noise(2.07*p)+.14*noise(4.19*p)+.08*noise(8.27*p);
}
vec2 screen() {
  return (gl_FragCoord.xy*2.-resolution.xy)/min(resolution.y,resolution.x*1.14)/zoom;
}
vec3 expose(vec3 c) {return pow(1.-exp(-max(c,0.)),vec3(.72));}
void finish(vec3 c) {
  vec2 q=gl_FragCoord.xy/resolution-.5;
  c*=(.55+.45*intensity)*(1.-.6*dot(q,q));
  pixel=vec4(c+.027*(hash(gl_FragCoord.xy)-.5),1.);
}
`;

const horizon = `
// Follow a light ray in its orbital plane. A thin disk is sampled on each crossing.
vec3 gas(float r, vec2 dir, float side, float level) {
  if(r<1.38||r>16.)return vec3(0);
  float a=atan(side,dir.x);
  float turn=t*.5/pow(r,1.45);
  float l=log(r);
  float curl=fbm(vec2(5.*l,(a+turn)*3.));
  float radial=l+.019*curl+.005*sin(3.*a+turn*6.+l*12.);
  float n=fbm(vec2(63.*radial,2.8*(a+turn)));
  float streak=noise(vec2(radial*420.,a*4.+turn*4.));
  float heat=pow(2.1/r,3.08)*smoothstep(1.38,2.16,r)*(1.-smoothstep(6.,14.,r));
  heat*=.24+pow(n*1.85,3.)*(.54+streak);
  heat*=mix(.65,1.6,curl)*pow(1.-.36*dir.x,2.);
  heat*=exp(-level*.77);
  return vec3(1.9,.57,.113)*heat+vec3(.14,.27,.35)*heat*heat;
}
float star(vec2 p,float n) {
  p*=n;
  vec2 cell=floor(p);
  float a=hash(cell);
  vec2 d=fract(p)-vec2(hash(cell+5.),hash(cell-2.));
  return exp(-dot(d,d)*260.)*pow(a,24.)*1.6;
}
void main(){
  vec2 p=screen();
  p=spin(-.18+tilt.x+.04*sin(t*.12))*p;
  float b=max(.0001,length(p));
  float radius=.356+force*.035;
  vec2 dir=p/b;
  float inc=clamp(.128+tilt.y*.45+.034*sin(t*.17),.018,1.05);
  float crossing=atan(inc,-dir.y);
  float k=.577350269*radius/b;
  float prev=0.,u=.0998334;
  vec3 disk=vec3(0.);
  float layer=0.;
  float phi=.1;
  // Second-order integration of u'' = 1.5 Rs/b u² - u.
  for(int i=0;i<82;i++) {
    if(phi>=crossing){
      float x=mix(prev,u,clamp(1.-10.*(phi-crossing),0.,1.));
      float r=b/(radius*max(.0001,x));
      if(r>1.38&&r<16.){
        disk+=gas(r,dir,cos(crossing)/max(.001,abs(sin(crossing))),layer);
        layer+=1.;
      }
      crossing+=PI;
    }
    if(u>2.8*b/radius||u<0.)break;
    float next=2.*u-prev+.01*u*(k*u-1.);
    prev=u;
    u=next;
    phi+=.1;
  }
  float d=b/radius-1.;
  float skyMask=smoothstep(-.006,.017,d);
  vec2 sky=spin(.18)*(p-dir*.23/max(.1,b));
  float fog=fbm(sky*2.+2.);
  float band=exp(-abs(p.y+.05)*3.);
  float stars=star(sky,49.)*.57+star(sky,163.)*.7;
  vec3 env=vec3(.002,.004,.011)+vec3(.032,.052,.095)*pow(fog,2.)*(.45+band*3.);
  env+=stars*vec3(.7,.78,1.);
  float ring=exp(-abs(d)*290.)*.8+exp(-abs(d)*51.)*.12;
  float glow=exp(-abs(d)*4.4)*.084+ring;
  glow+=.115*exp(-abs(p.y)*10.)/(.65+b*b)*skyMask;
  vec3 c=env*skyMask+vec3(1.,.37,.106)*glow+disk;
  c+=vec3(.004,.002,.001)*exp(-abs(p.y)*3.);
  finish(expose(c));
}`;

const mercury = `
float melt(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-.25*h*h*k;
}
float shape(vec3 p){
  float tt=t*.41;
  p.xy=spin(-.46+tilt.x+.19*sin(tt))*p.xy;
  p.yz=spin(.81+tilt.y+.27*sin(tt*.8))*p.yz;
  p.xz=spin(tt*.62)*p.xz;
  vec3 q=p;
  q.z+=.158*sin(q.x*5.3+tt)*sin(4.*q.y+tt*.7);
  q.x+=.059*cos(q.y*7.3+tt*.8);
  float r=length(q.xy);
  float thickness=.205+.083*sin(5.*q.x+tt)*cos(4.*q.y-tt*.66);
  float d=length(vec2(r-.505,q.z))-thickness;
  vec3 ball=vec3(.345*sin(tt*.88),.28*cos(tt*.95),.22*cos(tt*.7));
  d=melt(d,length(p-ball)-.215-force*.2,.18+force*.2);
  d=melt(d,length(p-vec3(.66,.39+.065*sin(tt),.31))-.091,.096);
  d=melt(d,length(p-vec3(-.61,-.45,.33+.086*cos(tt)))-.073,.08);
  d=min(d,length(p-vec3(-.31,.76+.07*sin(tt),-.33))-.041);
  d=min(d,length(p-vec3(.79,-.22,.17))-.033);
  return d*.59;
}
vec3 normal(vec3 p){
  vec2 e=vec2(.001,0.);
  return normalize(vec3(shape(p+e.xyy)-shape(p-e.xyy),shape(p+e.yxy)-shape(p-e.yxy),shape(p+e.yyx)-shape(p-e.yyx)));
}
vec3 studio(vec3 v){
  float y=v.y+.16*v.x;
  vec3 c=vec3(.01,.014,.028);
  c+=vec3(.44,.57,.83)*smoothstep(.08,.6,y);
  c+=vec3(2.4,2.55,2.7)*smoothstep(.65,.72,y);
  c+=vec3(.38,.44,.56)*smoothstep(.32,.95,-v.y);
  c+=vec3(1.6,1.85,2.3)*exp(-abs(y+.31)*9.);
  c+=vec3(2.)*exp(-abs(y+.4)*130.);
  c+=vec3(3.5)*smoothstep(.83,.85,v.x-.48*v.z)*smoothstep(-.3,.1,y);
  c+=vec3(.076,.2,1.)*smoothstep(.73,.77,-v.x-.43*v.z);
  c+=vec3(2.,.88,.43)*exp(-abs(v.x+.55*v.y+.78)*38.)*smoothstep(.1,.6,v.z);
  c*=1.-.9*smoothstep(.89,.92,v.z+.05*v.x);
  return c;
}
void main(){
  vec2 uv=screen();
  vec3 ro=vec3(0.,0.,3.45),rd=normalize(vec3(uv,-3.46));
  vec3 c=vec3(.0035,.006,.016)+vec3(.037,.061,.14)*exp(-dot(uv-.15,uv-.15)*2.35);
  float z=2.28;
  bool hit=false;
  for(int i=0;i<88;i++){
    float d=shape(ro+rd*z);
    if(d<.00065){hit=true;break;}
    z+=d;
    if(z>4.68)break;
  }
  if(hit){
    vec3 p=ro+z*rd, n=normal(p);
    vec3 v=reflect(rd,n);
    float rim=pow(1.-max(0.,dot(-rd,n)),2.4);
    float occ=clamp(shape(p+.20*n)/.118,.07,1.);
    c=studio(v)*(.54+.43*rim)*occ;
    c+=vec3(.34,.48,.86)*rim*(.44+.56*n.y);
    c+=vec3(.04,.085,.31)*pow(abs(sin(v.x*5.+v.z*2.+t*.32)),6.)*rim;
    c+=.009;
  }
  finish(expose(c));
}`;
const transit = `
// Ray-plane intersections for the portals, floor reflection and overhead rails.
float box(vec2 p,vec2 b){
  vec2 d=abs(p)-b;
  return length(max(d,0.))+min(max(d.x,d.y),0.);
}
float bright(float d,float scale) {
  float v=abs(d)*scale;
  return 3.8*exp(-v*93.)+.54*exp(-v*13.)+.14*exp(-v*3.);
}
vec2 bend(float z) {return vec2(1.95*sin(z*.093)+.7*cos(.185*z),.54*cos(z*.16));}
vec3 corridor(vec2 rd,float travel,float level,vec2 distortion,float shine){
  vec3 c=vec3(.001,.005,.012);
  float stride=3.45;
  float offset=mod(travel,stride);
  float theta=.105*sin(travel*.15);
  vec2 anchor=bend(travel);
  float coverage=1.;
  for(int i=0;i<25;i++){
    float z=float(i+1)*stride-offset;
    float world=z+travel;
    float id=floor(world/stride+.1);
    vec2 p=rd*z-bend(world)+anchor;
    float isWet=smoothstep(.0,.18,-level-rd.y*z);
    p.y+=2.*max(0.,-level-rd.y*z);
    p+=isWet*distortion*z;
    p.y-=.84;
    p=spin(.085*sin(world*.26)-theta)*p;
    float d=box(p,vec2(2.24,1.53))-.29;
    float fog=exp(-z*.046);
    vec3 neon=mix(vec3(.035,.96,.83),vec3(.1,.48,1.),.5+.5*sin(world*.11));
    if(mod(id,6.)>=4.)neon=vec3(1.,.21,.045);
    float panel=step(0.,d);

    float light=bright(d,.86)*(.7+.3*step(1.4,abs(p.x)));
    light+=bright(d-.127,2.3)*.35;
    light+=bright(d-.5,1.6)*.23;
    float beams=bright(abs(p.x)-1.67,3.)*smoothstep(1.64,1.86,abs(p.y))*(1.-smoothstep(2.,2.35,abs(p.y)));
    float lamp=step(.6,hash(vec2(id,floor(abs(p.x)*13.))))*step(1.63,p.y)*step(p.y,1.69)*step(abs(p.x),1.56);
    vec3 local=neon*light+vec3(.7,.93,1.)*(beams*.22+lamp);
    local+=vec3(.035,.057,.088)*exp(-abs(d)*1.21);
    float ribs=step(.75,fract(4.*d))*.17+.18;
    local+=neon*exp(-d*d*2.)*panel*ribs;
    c+=coverage*local*fog*mix(1.,shine,isWet);
    coverage*=1.-.96*smoothstep(.0,.17,d);
    if(coverage<.01)break;
  }
  return c;
}
void main(){
  vec2 p=screen();
  float travel=2.75*t+2.15;
  p=spin(.045*sin(t*.4)+.1*sin(tilt.x))*p;
  vec2 ray=p*(.64+.19*force);
  ray.x+=.18*sin(travel*.12)+.28*sin(tilt.x);
  ray.y+=.1+tilt.y*.29;
  float level=.92;
  vec3 c;
  if(ray.y<-.001) {
    float z=level/-ray.y;
    vec2 ground=vec2(ray.x*z,z+travel);
    float ripple=fbm(ground*vec2(5.,86.)+t*.14);
    float smudge=fbm(ground*vec2(22.,3.));

    vec2 distortion=vec2(.012,.082)*(ripple-.5)+vec2(.008,.04)*(smudge-.5);
    c=corridor(ray,travel,level,distortion,(.23+.27*smudge)*(.62+.38*ripple));
    float lanes=abs(abs(ground.x)-1.38);
    c+=vec3(.04,.56,.97)*bright(lanes,1.7)*exp(-z*.083)*(.23+.62*ripple);
    c+=vec3(.31,.69,.85)*exp(-lanes*3.)*.13;

  }else{
    c=corridor(ray,travel,level,vec2(0),1.);
  }
  c+=vec3(.018,.084,.11)*exp(-dot(ray,ray)*9.);
  finish(expose(c));
}`;
