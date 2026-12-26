import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Stage } from './stage';
import { setNumber } from './shots';

// Per-shot lens and print. The Blender captures already have their AgX transform.
// Tint is in linear display RGB, pedestal is added in sRGB after the lens.
const prints = [
  // red   green   blue   bloom  vignette   black level
  [1.04,    .955,  1.01,   .185,   .41,      .032],
  [1.10,   1.02,  1.14,   .23,    .21,      .022],
  [ .97,    .90,   .85,   .13,    .36,      .087],
  [ .98,    .83,   .83,   .18,    .41,      .077],
  [ .95,    .94,   .94,   .13,    .47,      .041],
  [1.00,    .92,   .89,   .16,    .43,      .072],
  [ .85,   1.04,   .88,   .19,    .38,      .123],
  [1.04,    .96,  1.01,   .18,    .62,      .086],
  [ .92,   1.04,  1.05,   .16,    .45,      .101],
  [1.02,    .99,   .99,   .21,    .44,      .020],
  [ .94,    .95,  1.01,   .18,    .54,      .024],
  [ .99,    .99,  1.03,   .14,    .40,      .026],
  [ .85,   1.04,   .88,   .19,    .38,      .123],
  [ .85,   1.04,   .88,   .19,    .38,      .123],
  [1.00,   1.00,  1.00,   .19,    .34,      .070],
  [1.00,   1.00,  1.00,   .045,   .12,      .012]
];
const vertexShader=`
  varying vec2 tex;
  void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

export function finish(renderer:T.WebGLRenderer,t:{value:number}){
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const target=new T.WebGLRenderTarget(8,8,{
    samples:Math.min(4,renderer.capabilities.maxSamples),
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    colorSpace:hdr?T.LinearSRGBColorSpace:T.SRGBColorSpace
  });
  const highlights=new T.WebGLRenderTarget(8,8,{
    depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const pixel={value:new T.Vector2()};
  const mask=new FullScreenQuad(new T.ShaderMaterial({
    vertexShader,depthTest:false,depthWrite:false,
    uniforms:{src:{value:target.texture},pixel},
    fragmentShader:`
      uniform sampler2D src;
      uniform vec2 pixel;
      varying vec2 tex;
      void main(){
        vec2 a=pixel*.65;
        vec3 c=(texture2D(src,tex+a).rgb+texture2D(src,tex-a).rgb+
                texture2D(src,tex+vec2(a.x,-a.y)).rgb+texture2D(src,tex+vec2(-a.x,a.y)).rgb)*.25;
        float peak=max(c.r,max(c.g,c.b));
        gl_FragColor=vec4(c*smoothstep(.10,.72,peak),1.);
      }
    `
  }));
  const grade=new T.Vector3(),lens=new T.Vector3(),source=new T.Vector3();
  const exposure={value:1},dark={value:false};
  const sceneNo={value:0},aspect={value:1},wire={value:false};
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:{src:{value:target.texture},glow:{value:highlights.texture},t,pixel,
      grade:{value:grade},lens:{value:lens},source:{value:source},exposure,dark,sceneNo,aspect,wire},
    depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
    uniform sampler2D src,glow;
    uniform vec2 pixel;
    uniform vec3 grade,lens,source;
    uniform bool dark;
    uniform float exposure;
    uniform bool wire;
    uniform float t,aspect,sceneNo;
    varying vec2 tex;
    float grain(vec2 q){
      vec3 p=fract(vec3(q.xyx)*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    vec3 scatter(float level){
      vec2 a=exp2(level)*pixel*.81;
      return .25*(textureLod(glow,tex+a,level).rgb+textureLod(glow,tex-a,level).rgb+
        textureLod(glow,tex+vec2(a.x,-a.y),level).rgb+textureLod(glow,tex+vec2(-a.x,a.y),level).rgb);
    }
    void main(){
      vec2 d=tex-.5;
      float r=dot(d,d);
      vec4 sample0=texture2D(src,tex);
      vec3 color=sample0.rgb;
      float noise=grain(gl_FragCoord.xy+floor(t*18.))-.5;
      bool desk=sceneNo==1.||sceneNo==12.;
      float tube=desk?sample0.a:0.;
      if(!wire){
        vec2 shift=pixel*d*(.77+1.1*r);
        if(sceneNo!=16.)color.rb=vec2(texture2D(src,tex+shift).r,texture2D(src,tex-shift).b);
        // Studio keeps the period housing but its screen bypasses all tube effects.
        float crt=sceneNo==16.?0.:sample0.a;
        float phase=tex.y*1300.;
        float bar=desk?0.:exp(-1400.*pow(abs(tex.y+.11-fract(t*.078)*1.22),2.));
        color*=1.+crt*(.028*sin(phase)+.008*sin(t*26.)+.075*bar+noise*.056);
        if(sceneNo==4.){
          color=mix(color,pow(max(color,vec3(0.)),vec3(1.25))*.91,crt);
        }
        vec3 halation=scatter(1.1)*.32+scatter(2.9)*.32+scatter(4.8)*.25+scatter(6.1)*.11;
        color+=halation*lens.x*(1.-clamp(color,0.,1.));
        color+=crt*vec3(.001,.0019,.0016);
        if(source.z>0.){
          vec2 p=(tex-source.xy)*vec2(aspect,1.);
          float distanceToLight=length(p);
          if(sceneNo==8.){
            // The projector's glint follows the actual barrel when orbiting.
            float glint=exp(-abs(p.y)*410.-abs(p.x)*13.)+
                        .42*exp(-abs(p.x)*450.-abs(p.y)*42.);
            color+=vec3(.61,1.,.95)*source.z*(glint*.53+.34*exp(-distanceToLight*19.));
          } else if(sceneNo==10.){
            float fog=.94+.06*sin(t*1.7+p.x*9.+p.y*13.);
            color+=source.z*vec3(.001,.14,.162)*fog*exp(-distanceToLight*4.3);
          } else {
            color+=vec3(.028,.024,.023)*source.z*exp(-distanceToLight*2.6);
          }
        }
        if(sceneNo==10.){
          // Recover the red phosphor through the blue veil, on the CRT only.
          color.gb*=mix(1.,.33,crt);
          color.r*=1.+.19*crt;
          color.gb*=.54+.5*smoothstep(.09,.66,tex.x);
          color.r*=.97-.7*smoothstep(.17,.8,color.g);
        }else if(sceneNo==5.||sceneNo==6.){
          color*=1.-.112*smoothstep(.47,1.,color.g);
        }
        // The lamp itself is already off in the dark capture. Adapt the
        // eye to reflected light without fading the source along with it.
        if(dark)color*=mix(exposure,.69+.11*exposure,tube);
        color*=grade*(1.-lens.y*r);
      }
      float cleanPanel=sceneNo==16.?sample0.a:0.;
      gl_FragColor=vec4(mix(color,sample0.rgb,cleanPanel),1.);
      #include <colorspace_fragment>
      if(!wire){
        vec3 lift=vec3(1.,.69,.88);
        if(sceneNo==7.||sceneNo==13.||sceneNo==14.||sceneNo==15.)lift=vec3(.06,.89,1.15);
        if(sceneNo==9.)lift=vec3(.16,.88,1.24);
        if(sceneNo==10.)lift=vec3(1.3,.68,.81);
        if(sceneNo==11.)lift=vec3(.40,.68,1.29);
        float toe=dark?.004+.011*exposure:lens.z;
        gl_FragColor.rgb+=(1.-cleanPanel)*(toe*lift*pow(1.-clamp(gl_FragColor.rgb,0.,1.),vec3(2.))+noise*.021);
        // The mesh carries the coarse snow. Add fine reception noise at
        // output resolution so it remains visible across screen sizes.
        if(tube>0.){
          float grain0=grain(gl_FragCoord.xy)-.5;
          float field=floor(t*24.);
          float speckle=grain(gl_FragCoord.xy+vec2(173.3,31.7)*mod(field,173.))-.5;
          float strength=.58+.42*(1.-smoothstep(.14,.69,gl_FragColor.g));
          gl_FragColor.rgb+=tube*strength*((grain0*.029+speckle*.109)*vec3(1.,.94,.87));
        }
      }
    }`
  }));
  return {
    setSize(w:number,h:number){
      target.setSize(w,h);
      highlights.setSize(Math.max(1,w>>1),Math.max(1,h>>1));
      pixel.value.set(1/w,1/h);
      aspect.value=w/h;
    },
    render(stage:Stage,dirty:boolean){
      const {id,scene,camera,flare}=stage;
      if(dirty){
        wire.value=!!scene.overrideMaterial;
        const set=setNumber(id);
        sceneNo.value=set;
        grade.fromArray(prints[set-1]);
        lens.fromArray(prints[set-1],3);
        dark.value=set===1&&!!stage.deskLamp?.off;
        exposure.value=dark.value?.018+.982*stage.deskLamp!.adaptation:1;
        source.set(0,0,0);
        if(flare){
          source.copy(flare).project(camera).multiplyScalar(.5).addScalar(.5);
          source.z=T.MathUtils.smoothstep(Math.min(source.x,source.y,1-source.x,1-source.y),-.1,.04);
        }
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
        renderer.setRenderTarget(highlights);
        mask.render(renderer);
      }
      renderer.setRenderTarget(null);
      quad.render(renderer);
    }
  };
}

