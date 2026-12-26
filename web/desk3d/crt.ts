import * as T from 'three';

// One intentional vertical retrace, independent of the text canvas and the
// ongoing ambient animation clock. Off at rest, including reduced-motion mode.
function refresh(y:string){
  return `
    if(sweep>=0.){
      float behind=sweep*1.32-.09-(${y});
      float beam=exp(-abs(behind)*110.);
      float afterglow=exp(-abs(behind)*16.);
      float reveal=smoothstep(-.012,.016,behind);
      c*=mix(.20,1.,reveal);
      c+=vec3(.92,.62,.32)*(beam*.9+afterglow*.19);
    }`;
}

export function flatPanel(ink:T.CanvasTexture){
  ink.colorSpace=T.SRGBColorSpace;
  ink.flipY=false;
  ink.anisotropy=8;
  return new T.ShaderMaterial({
    uniforms:{ink:{value:ink},sweep:{value:-1}},
    vertexShader:`
      varying vec2 screen;
      void main(){
        screen=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D ink;
      uniform float sweep;
      varying vec2 screen;
      void main(){
        vec3 c=texture2D(ink,screen,-.35).rgb;
        float reflection=pow(1.-screen.x,3.)*(1.-.7*screen.y);
        c=c*.97+vec3(.016,.014,.011)*reflection;
        ${refresh('screen.y')}
        gl_FragColor=vec4(c,1.);
      }`
  });
}

export function tube(t:{value:number},ink:T.CanvasTexture,size:T.Vector2,desk=false) {
  ink.anisotropy=8;
  ink.colorSpace=T.SRGBColorSpace;
  return new T.ShaderMaterial({
    uniforms:{ink:{value:ink},t,glass:{value:size},sweep:{value:-1},rollStart:{value:0}},
    vertexShader:`
      varying vec2 screen;
      uniform vec2 glass;
      void main() {
        screen = position.xy / glass + .5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D ink;
      uniform float t,sweep,rollStart;
      varying vec2 screen;
      float rand(vec2 p) {
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      void main(){
        vec2 p=screen*2.-1.;
        if(${desk?'true':'false'}){
          // Phosphor tube: a slightly convex raster, warm persistence and
          // imperfect convergence. Input and body use the same warm phosphor.
          // Bow the horizontal bands towards the bezel at the tube centre.
          vec2 uv=.5+.5*p*(1.+.0155*dot(p,p)+vec2(0.,.026*p.x*p.x));
          // Use the face of the tube as the raster, so the roll follows
          // the glass when the camera moves. Positive Y is up in this mesh.
          float row=1.-uv.y;
          float field=floor(t*24.);
          vec2 seed=vec2(rand(vec2(field,3.7)),rand(vec2(2.9,field)))*317.;
          float line=floor(row*352.);
          float jitter=rand(vec2(line,seed.x))-.5;
          float delta=1.30*fract((t-rollStart)/3.55)-.15-row;
          float roll=sweep<0.?1.:0.;
          float shadow=roll*exp(-pow(abs(delta+.047)*15.,2.));
          float beam=roll*exp(-pow(abs(delta)*64.,2.));
          float trail=roll*exp(-max(delta,0.)*14.)*smoothstep(-.006,.02,delta);
          uv.x+=jitter*(.00055+.0011*shadow)+.00060*beam;
          vec2 px=vec2(.0011,.0013);
          vec3 sampleInk=texture2D(ink,uv,-.34).rgb;
          vec3 signal=sampleInk;
          signal.r=texture2D(ink,uv-vec2(.00094,0.),-.24).r;
          signal.b=texture2D(ink,uv+vec2(.00078,0.),-.24).b;
          vec3 soft=texture2D(ink,uv+px).rgb+texture2D(ink,uv-px).rgb
                   +texture2D(ink,uv+vec2(px.x,-px.y)).rgb+texture2D(ink,uv+vec2(-px.x,px.y)).rgb;
          signal=.88*signal+.075*soft;
          float brightness=max(dot(signal,vec3(.38,.55,.07))-.013,0.);
          float cool=max(signal.g,signal.b)-signal.r;
          float amber=1.-smoothstep(.0,.045,cool);
          vec3 phosphor=mix(max(signal-vec3(.0,.011,.014),0.),
              brightness*vec3(1.95,1.08,.36),amber*.84);
          // Fixed scan lines fade at subpixel pitch. Snow is rebuilt per field:
          // coarse analogue grain, fine speckles and short horizontal flecks.
          float lines=144.;
          float pitch=lines*fwidth(row);
          float raster=1.+.133*cos(row*6.283185*lines)*(1.-smoothstep(.45,.75,pitch));
          vec2 cell=floor(uv*vec2(328.,304.));
          float snow=rand(cell+seed)-.5;
          float fine=rand(floor(uv*vec2(693.,509.))+seed.yx)-.5;
          float streak=rand(vec2(floor(uv.x*113.),line)+seed);
          float dropout=smoothstep(.977,1.,streak)*(.025+.044*shadow);
          float grain=(snow*.037+fine*.022+jitter*.005+dropout)*(1.+.34*shadow);
          vec3 glass=vec3(.034,.021,.022)+grain*vec3(1.,.91,.84);
          vec3 c=max(glass,vec3(.001))+phosphor*raster*(1.12+.145*fine);
          // A soft, darker interval precedes the fresh phosphor, followed
          // by a fading afterglow. The manual retrace replaces this pass.
          c*=1.-.53*shadow+.22*beam+.16*trail;
          c+=vec3(1.,.68,.38)*(.051*beam+.036*trail);
          c*=1.-.245*dot(p,p);
          c+=vec3(.004,.02,.024)*pow(screen.x,6.)*(1.-screen.y);
          ${refresh('1.-screen.y')}
          gl_FragColor=vec4(c,1.);
          return;
        }
        vec2 uv=.5+.5*p*(1.+.026*dot(p,p));
        float radius=dot(p,p);
        float noise=rand(floor(screen*vec2(900.,650.))+floor(t*19.));
        uv.x+=.00014*sin(uv.y*92.+t*2.)+.00019*(noise-.5);
        vec2 d=vec2(.00077,.00094);
        vec3 c=texture2D(ink,uv).rgb;
        c.r=texture2D(ink,uv-vec2(.00054,0.)).r;
        c.b=texture2D(ink,uv+vec2(.00064,0.)).b;
        vec3 haze=texture2D(ink,uv+d.xy*1.7).rgb+texture2D(ink,uv-d.xy*1.7).rgb
                 +texture2D(ink,uv+vec2(-d.x,d.y)*1.7).rgb+texture2D(ink,uv+vec2(d.x,-d.y)*1.7).rgb;
        c=c*1.2+haze*.057;
        c*=.968+.032*cos(uv.y*1650.)+.012*sin(t*10.);
        c+=vec3(.011,.005,.009)*(.86+noise*.28);
        c+=vec3(.01,.035,.045)*smoothstep(.65,1.,screen.x)*(1.-screen.y);
        c+=vec3(.025,.011,.004)*pow(screen.y,3.);
        c+=vec3(.004,.012,.012)*exp(-23.*pow(uv.y-fract(t*.06)*1.8+.4,2.));
        c*=1.-.195*radius;
        c*=.955+.09*noise;
        ${refresh('1.-screen.y')}
        gl_FragColor=vec4(c,1.);
      }`
  });
}
