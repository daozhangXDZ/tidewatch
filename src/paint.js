import * as T from 'three'

// All art-directed mixes here use display-referred RGB. Pigment attributes in glTF are linear.
const atmosphere = `
uniform float time, storm, dusk, flash, surge, night, daylight;
uniform vec4 season;
uniform vec2 sizeXZ;
vec3 lightDir(){
  return normalize(vec3(.347,.125+.13*daylight-.058*dusk+.099*night,-1.));
}
uniform vec2 boatPos, waveDir;
uniform float front;
uniform sampler2D grain;
vec3 haze(){
  vec3 day=mix(mix(vec3(.76,.91,.97),vec3(1.,.68,.51),dusk),vec3(.39,.56,.68)+flash*.45,storm);
  return mix(day,vec3(.216,.343,.516)+season.w*vec3(.0,.13,.11)+flash*.4,night*.955);
}
float mist(float d){
  float x=max(0.,d-15.)*(.0044+.0045*storm);
  return 1.-exp(-x*(.48+x*.65));
}
float whiteNoise(vec2 uv){
  return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));
}
`
export function skyMaterial(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
    varying vec3 v;
    void main(){
      v=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      gl_Position.z=gl_Position.w*.999999;
    }`,
    fragmentShader:
      atmosphere +
      `
    varying vec3 v;
    uniform sampler2D sky;
    float stars(vec3 d,float freq){
      vec3 grid=d*freq;
      vec3 cell=floor(grid);
      float seed=fract(sin(dot(cell,vec3(65.9,11.32,94.567)))*4652.11);
      float radius=length(fract(grid)-.5);
      return smoothstep(.925,1.,seed)*(1.-smoothstep(.014,.137,radius))*(.73+.27*sin(time*1.9+seed*338.));
    }
    vec3 paint(float u,float y) {
      vec3 a=texture2D(sky,vec2(u,.503+.49*y)).rgb;
      vec3 b=texture2D(sky,vec2(u,.002+.492*y)).rgb;
      float w=clamp(a.r*.67+a.g*.32,0.,1.);
      vec3 sunset=mix(vec3(.22,.19,.53),vec3(.89,.44,.46),smoothstep(.06,.65,w));
      sunset=mix(sunset,vec3(1.,.84,.48),smoothstep(.65,.98,w));
      sunset+=vec3(.18,.055,.01)*exp(-6.*y);
      a=mix(a,sunset,dusk);
      return mix(a,b,storm);
    }
    void main(){
      vec3 d=normalize(v);
      float h=max(0.,d.y);
      float u=fract(.255+atan(d.x,-d.z)*.3183099+time*(.00068+.00065*storm));
      float y=clamp(h*2.39+.024,0.,1.);
      vec3 c=paint(.02+.96*u,y);
      if(u<.06)c=mix(paint(.98-u*.65,y),c,smoothstep(0.,.06,u));
      c=mix(c,haze(),.87*exp(-h*55.));
      vec3 zen=mix(mix(vec3(.06,.36,.72),vec3(.22,.136,.41),dusk),vec3(.084,.115,.212),storm);
      c=mix(c,zen,smoothstep(.352,.48,h));
      vec3 sunDir=lightDir();
      float sun=length(sunDir-d);
      vec3 sunColor=mix(vec3(1.,.83,.54),vec3(1.,.47,.17),dusk);
      c+=sunColor*(.25*exp(-sun*6.)+.42*exp(-sun*20.)+.65*(1.-smoothstep(.029,.031,sun)))*(1.-storm);
      c=mix(c,c*vec3(.89,1.035,1.055),season.y*.69);
      c=mix(c,c*vec3(1.08,.964,.885)+vec3(.095,.01,.0),season.z*.91);
      c=mix(c,c*vec3(.95,1.,1.04)+vec3(.15,.088,.056),season.w);
      if(night>.001){
        vec3 dark=mix(vec3(.16,.205,.45),vec3(.019,.042,.16),smoothstep(.0,.43,h));
        float clouds=smoothstep(.22,1.,c.r);
        dark+=clouds*vec3(.105,.178,.253);
        float glimmer=stars(d,54.)+stars(d,109.)*.91;
        dark+=vec3(1.,.92,.78)*glimmer*1.76*(1.-clouds*.85)*smoothstep(.02,.17,h);
        // Two curtains of polar light drift above the winter islands.
        float arc=.185+.069*sin(d.x*5.+d.z*3.+time*.15)+.045*sin(d.x*10.-time*.19);
        float ribbon=h-arc;
        float glow=exp(-abs(ribbon)*(ribbon<0.?58.:10.));
        float strands=.46+.66*texture2D(grain,vec2(d.x*.64+d.z*.25-h*.13+time*.014,time*.006)).r;
        dark+=season.w*strands*(vec3(.021,.68,.45)*glow+vec3(.32,.08,.41)*exp(-abs(ribbon-.091)*23.));
        dark+=vec3(.48,.75,1.)*(.43*exp(-sun*7.)+.61*exp(-sun*29.));
        float crater=texture2D(grain,d.xy*11.).g;
        dark=mix(dark,vec3(1.,.97,.84)+crater*.18,1.-smoothstep(.035,.0367,sun));
        dark=mix(dark,c*vec3(.36,.42,.54),storm);
        dark=mix(dark,haze(),.86*exp(-h*48.));
        c=mix(c,dark,night);
      }
      c+=flash*vec3(.68,.73,.94)*(.25+c.b);
      gl_FragColor=vec4(c+(.5-whiteNoise(gl_FragCoord.xy))*.019,1.);
    }`,
  })
}

export function pigment(uniforms, kind = 'land') {
  return new T.ShaderMaterial({
    uniforms,
    vertexColors: true,
    side: T.DoubleSide,
    defines: { [kind.toUpperCase()]: 1 },
    vertexShader:
      atmosphere +
      `
    varying vec3 w,n,c,localPos;
    void main(){
      vec3 p=position;localPos=position;
      #ifdef FLAG
        p.z+=sin(time*(7.+storm*9.)+p.x*7.)*.15*abs(p.x);
        p.y+=sin(time*6.+p.x*8.)*.068*(-p.x);
      #endif
      w=(modelMatrix*vec4(p,1.)).xyz;
      n=normalize(mat3(modelMatrix)*normal);
      c=pow(color.rgb,vec3(.454545));
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    }`,
    fragmentShader:
      atmosphere +
      `
    varying vec3 w,n,c,localPos;
    void main(){
      float dist=distance(w,cameraPosition);
      vec3 normal=normalize(n);
      vec3 sun=normalize(vec3(.82,.86-.5*dusk,.34));
      float light=dot(sun,normal);
      vec3 shade=c*vec3(.56,.64,.74)+vec3(.017,.042,.079);
      vec3 lit=c*vec3(1.149,1.095,1.02)+vec3(.028,.012,.0);
      vec3 color=mix(shade,lit,smoothstep(-.36,.84,light));
      color+=vec3(.0,.085,.095)*max(0.,-normal.y)*exp(-abs(w.y)*.34);
      vec2 uv=vec2(w.x+w.z*.65,w.y*.84+w.z*.37);
      float brush=texture2D(grain,uv*vec2(.047,.23)).g-.5;
      float strokes=texture2D(grain,uv*vec2(.33,.78)).r-.5;
      #ifdef LAND
        float green=smoothstep(.015,.16,c.g-c.b)*smoothstep(-.03,.08,c.g-c.r);
        color=mix(color,color*vec3(.71,1.14,.8),green*season.y);
        color=mix(color,vec3(.81,.284,.073)*(.56+c.g+brush*.63),green*season.z);
        float snow=smoothstep(.24,.74,normal.y+brush*.57+green*.37)*smoothstep(.4,2.,w.y);
        color=mix(color,vec3(.796,.92,.99)+.17*light+brush*.14,season.w*snow);
        color+=vec3(1.,.9,.65)*(brush*.148+strokes*.158);
        color*=mix(vec3(.55,.72,.83),vec3(1.),smoothstep(-.36,.97,w.y+brush*.64));
      #endif
      #ifdef HILLS
        color=mix(vec3(.158,.36,.57),vec3(.336,.534,.57),.5+.5*normal.y)+brush*.068;
      #endif
      color=mix(color,color*vec3(.89,.64,.75)+vec3(.16,.017,.07)+max(0.,light)*vec3(.24,.12,.044),dusk);
      vec3 cold=color*vec3(.4,.49,.62)+vec3(.017,.049,.094);
      #ifdef BOAT
        cold=color*vec3(.73,.75,.83)+vec3(.016,.023,.044);
      #endif
      color=mix(color,cold,storm);
      #ifdef BOAT
        color=mix(color,color*vec3(.48,.52,.71)+vec3(.044,.064,.122),night);
      #else
        color=mix(color,color*vec3(.166,.24,.429)+vec3(.021,.039,.117),night);
      #endif
      color+=flash*vec3(.37,.49,.83)*(.27+.84*max(normal.y,0.));
      if(w.y>18.3&&w.y<20.3&&distance(w.xz,vec2(-31.,-61.))<1.31) color=vec3(1.0,.91,.54);
      #ifdef BOAT
        bool glass=sizeXZ.y<1.1?(c.b>c.r*1.43&&localPos.y>1.58&&localPos.y<2.32&&abs(localPos.x)<.82):
        (localPos.y>1.94&&c.b>c.r*3.8&&c.g>.18);
        if(glass)color=mix(color,vec3(1.,.68,.235),max(night,max(dusk,storm))*.94);
      #endif
      color=mix(color,haze(),min(.965,mist(dist)));
      gl_FragColor=vec4(color,1.);
    }`,
  })
}

// Keep these three long waves and the travelling front in sync with waterHeight().
const height = `
float sea(vec2 p) {
  float a=sin(dot(p,vec2(.48,.81))+time*1.47)*.108
        + sin(dot(p,vec2(-.67,.29))+time*1.14)*.086
        + sin(dot(p,vec2(.93,-1.51))-time*1.81)*.046;
  float b=sin(dot(p,vec2(.29,-.38))-time*1.67)*.48+sin(p.y*.72+time*2.46)*.25;
  float d=dot(p,waveDir)-front+sin(dot(p,waveDir.yx*vec2(-1.,1.))*.215+time)*1.03;
  float k=d*(d<0.?.112:.22);
  return a*(1.+storm*1.4)+b*storm+surge*(13.*exp(-k*k)-1.15*exp(-.024*(d-9.)*(d-9.)));
}`
export function waterHeight(x, z, u) {
  const t = u.time.value,
    f = u.storm.value,
    a = u.waveDir.value
  const d = x * a.x + z * a.y - u.front.value + Math.sin((-x * a.y + z * a.x) * 0.215 + t) * 1.03
  const k = d * (d < 0 ? 0.112 : 0.22)
  return (
    (Math.sin(x * 0.48 + z * 0.81 + t * 1.47) * 0.108 +
      Math.sin(-x * 0.67 + z * 0.29 + t * 1.14) * 0.086 +
      Math.sin(x * 0.93 - z * 1.51 - t * 1.81) * 0.046) *
      (1 + f * 1.4) +
    f * (0.48 * Math.sin(x * 0.29 - z * 0.38 - t * 1.67) + 0.25 * Math.sin(z * 0.72 + t * 2.46)) +
    u.surge.value * (13 * Math.exp(-k * k) - 1.15 * Math.exp(-0.024 * (d - 9) * (d - 9)))
  )
}

export function oceanMesh(uniforms) {
  const segments = 288
  const geom = new T.PlaneGeometry(2, 2, segments, segments)
  geom.rotateX(-Math.PI / 2)
  const p = geom.attributes.position
  const stretch = (x) => x * (28 + 30 * x * x + 480 * x ** 6)
  for (let i = 0; i < p.count; i++) p.setXYZ(i, stretch(p.getX(i)), 0, stretch(p.getZ(i)))
  const surface = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader:
      atmosphere +
      height +
      `
    uniform mat4 reflected;
    uniform vec2 bow;
    uniform vec3 hull;
    varying vec4 mirrorCoord;
    varying vec3 w,normalW;
    void main() {
      vec2 p=position.xz+floor(boatPos*4.)*.25;
      float h=sea(p);
      vec2 delta=p-boatPos;
      float along=dot(delta,bow),side=dot(delta,vec2(-bow.y,bow.x));
      // A breaker shears around the hull. Limit sharp wave curvature under the keel.
      float tangent=hull.x+.06+along*sin(hull.y*.69)+side*sin(hull.z*.62);
      float nearHull=1.-smoothstep(.81,1.8,length(vec2(along*.32/sizeXZ.y,side*.78/sizeXZ.x)));
      h=mix(h,min(h,tangent+.04),nearHull*storm);
      w=vec3(p.x,h,p.y);
      normalW=normalize(vec3(sea(p-vec2(.13,0))-sea(p+vec2(.13,0)),.26,sea(p-vec2(0,.13))-sea(p+vec2(0,.13))));
      mirrorCoord=reflected*vec4(w.x,0.,w.z,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    }`,
    fragmentShader:
      atmosphere +
      `
    varying vec3 w,normalW;
    varying vec4 mirrorCoord;
    uniform sampler2D reflection, coast;
    uniform vec2 bow;
    uniform float throttle;
    void main(){
      vec2 p=w.xz;
      float dist=length(cameraPosition-w);
      vec3 eye=(cameraPosition-w)/dist;
      float t=time*(1.+storm*.38);
      vec2 uv=p*vec2(.031,.057);
      vec4 a=texture2D(grain,uv+vec2(t*.016,-t*.022));
      vec4 b=texture2D(grain,uv.yx*1.93+vec2(t*.037,t*.009)+a.rr*.099);
      vec4 c=texture2D(grain,uv*vec2(3.7,6.8)+vec2(-t*.025,t*.059)+b.gr*.052);
      float d=texture2D(coast,(p+vec2(192.,256.))/384.).r*25.5;
      vec2 ripple=(a.rg-.5)*.38+(b.gr-.5)*.32+(c.rg-.5)*.2;
      vec3 n=normalize(normalW+vec3(ripple.x,0.,ripple.y)*(1.+.73*storm));
      vec3 ray=reflect(-eye,n);
      float fy=1.-max(0.,dot(eye,n));
      float fresnel=pow(fy,3.3);
      float chop=(a.g+b.g+c.r)/3.;
      float shelf=texture2D(grain,p*.0049+vec2(.48,.93)).r;
      float shallows=max(1.-smoothstep(0.,23.,d),.63*smoothstep(.25,.82,shelf));
      vec3 deep=mix(vec3(.007,.242,.389),vec3(.019,.681,.657),shallows);
      deep+=vec3(.03,.12,.124)*(clamp(w.y,-.4,1.)+.22+n.z*.67+chop-.5);
      deep+=vec3(.03,.115,.102)*a.b*b.g*shallows;
      deep=mix(deep,deep*vec3(.85,.55,.71)+vec3(.17,.013,.12),dusk);
      deep=mix(deep,vec3(.019,.092,.193)+vec3(.047,.165,.194)*(shallows+.28+n.z*.79+min(.62,w.y*.35)),storm);
      deep+=vec3(.0,.39,.36)*smoothstep(1.4,12.,w.y);
      deep=mix(deep,deep*vec3(.95,.88,1.)+vec3(.09,.12,.17),season.w*.77);
      deep=mix(deep,deep*vec3(.64,.25,.52)+vec3(.006,.015,.045),night);
      vec2 rc=mirrorCoord.xy/mirrorCoord.w*.5+.5;
      rc+=vec2(n.x*.041,n.z*.108)+ripple*.116;
      vec3 reflected=texture2D(reflection,clamp(rc,.002,.998)).rgb;
      float inside=smoothstep(0.,.09,min(min(rc.x,rc.y),min(1.-rc.x,1.-rc.y)));
      reflected=mix(haze()*.83,reflected,inside*step(0.,mirrorCoord.w));
      float reflectionAmount=.116+.41*fresnel+.185*smoothstep(.08,.49,ray.y)+.12*storm;
      vec3 col=mix(deep,reflected,reflectionAmount);
      col*=.86+.23*smoothstep(.34,.63,chop);
      // Backscatter, rippled reflection and glitter broken by tiny capillary waves.
      vec3 sunDir=lightDir();
      float spec=max(0.,dot(sunDir,ray));
      float sparkle=pow(spec,375.)*1.28+pow(spec,45.)*.112+smoothstep(.733,.926,c.g)*smoothstep(.56,.63,a.g)*.85;
      sparkle*=1.-storm;
      col+=sparkle*mix(mix(vec3(1.,.92,.7),vec3(1.,.46,.16),dusk),vec3(.48,.79,1.),night);
      col+=vec3(.145,.264,.251)*smoothstep(.585,.68,chop)*(1.-storm*.65);
      vec2 local=p-boatPos;
      float aft=-dot(local,bow)/sizeXZ.y, side=abs(dot(local,vec2(-bow.y,bow.x)))/sizeXZ.x;
      float keel=length(vec2(side*.82,(aft+.05)*.356));
      col*=1.-.69*(1.-smoothstep(.57,1.52,keel+.17*(b.g-.5)));
      float distFoam=d+(a.g-.5)*1.35+.31*sin(t*2.+b.g*6.);
      float coastFoam=1.-smoothstep(.21,1.87,distFoam);
      coastFoam+=.51*(1.-smoothstep(.08,.29,abs(distFoam-2.1+.52*sin(t*1.72+d))))*a.g;
      float wakes=1.-smoothstep(.02,.34,abs(keel-.99+.24*(b.g-.5)));
      float v=abs(side-(max(aft+2.,0.)*.289+.394+.74*(a.g-.5)));
      wakes*=.38+.73*c.b;
      wakes+=smoothstep(-2.5,1.,aft)*(1.-smoothstep(.0,.86+aft*.046,v))*(1.-smoothstep(2.,16.,aft))*(.41+throttle);
      wakes+=throttle*smoothstep(1.6,3.,aft)*(1.-smoothstep(.25,2.,side))*(1.-smoothstep(3.,16.,aft));
      float whitecap=smoothstep(.655,.86,chop+n.z*.19)*(.58+storm);
      whitecap+=smoothstep(8.,12.8,w.y+3.*(a.g-.5));
      float bubbles=.54*c.b+.79*b.g+.45*a.b+.26*c.g;
      float foam=clamp(smoothstep(.68,1.18,bubbles+.616*(coastFoam+wakes+whitecap)-.22)*(coastFoam+wakes+whitecap)
                  +whitecap*.7+.6*(1.-smoothstep(.0,.5,distFoam)),0.,1.);
      vec3 white=mix(mix(vec3(.942,1.,.989),vec3(1.,.86,.79),dusk),vec3(.708,.863,.976),storm);
      white=mix(white,vec3(.28,.52,.724)+vec3(.05,.5,.37)*min(wakes,1.),night);
      col=mix(col,white,foam);
      col+=night*vec3(.0,.52,.48)*smoothstep(.55,.82,c.g)*min(wakes,1.);
      col=mix(col,haze(),mist(dist)*.88);
      col+=flash*(.13+.55*fresnel)*vec3(.57,.79,.97);
      gl_FragColor=vec4(col+.022*(whiteNoise(gl_FragCoord.xy)-.5),1.);
    }`,
  })
  const mesh = new T.Mesh(geom, surface)
  mesh.frustumCulled = false
  return mesh
}
