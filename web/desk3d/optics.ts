import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Stage } from './stage';
import type { WalkLight } from './walk';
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
// Local adjustments to bloom, falloff and black lift on physical objects.
// Leave the CRT, indicators and LCD on their calibrated transfer curves.
const surfaceLens:Record<number,number[]>={
  1:  [.012, .095,-.009],
  2:  [-.026,.095,-.003],
  3:  [-.008,.083,-.019],
  4:  [-.021,.068,-.016],
  5:  [-.008,.052,-.009],
  6:  [-.012,.062,-.015],
  7:  [-.038,.150,-.051],
  8:  [-.013,.043,-.021],
  9:  [-.019,.091,-.035],
  10: [-.009,.062,-.002],
  11: [.012, .062,-.003],
  12: [.000, .120,-.007],
  13: [-.038,.150,-.051],
  14: [-.038,.150,-.051],
  15: [-.024,.095,-.027],
  16: [.034, .175,-.003]
};
const neutral=[0,0,0];
const vertexShader=`
  varying vec2 tex;
  void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

// Use the same sample count and transfer function when prewarming shaders.
export function sceneTarget(renderer:T.WebGLRenderer){
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  return new T.WebGLRenderTarget(8,8,{
    samples:Math.min(4,renderer.capabilities.maxSamples),
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    colorSpace:hdr?T.LinearSRGBColorSpace:T.SRGBColorSpace
  });
}
export function finish(renderer:T.WebGLRenderer,t:{value:number}){
  const target=sceneTarget(renderer);
  const highlights=new T.WebGLRenderTarget(8,8,{
    depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const pixel={value:new T.Vector2()};
  let hasFrame=false;
  const alternate=target.clone();
  const sceneDepth=new T.DepthTexture(8,8);
  target.depthTexture=sceneDepth;
  const dissolve={value:0},motion={value:0};
  // Capture one fully graded frame on the GPU. The Studio can be released
  // before the first Room frame, without regrading its paper as a CRT.
  const previous={value:null as T.FramebufferTexture|null},residue={value:0};
  const priorAspect={value:1};
  function release(){
    renderer.domElement.style.transform='';
    previous.value?.dispose();
    previous.value=null;
    residue.value=0;
  }
  const mask=new FullScreenQuad(new T.ShaderMaterial({
    vertexShader,depthTest:false,depthWrite:false,
    uniforms:{src:{value:target.texture},other:{value:alternate.texture},dissolve,pixel},
    fragmentShader:`
      uniform sampler2D src,other;
      uniform float dissolve;
      uniform vec2 pixel;
      vec3 bright(vec2 uv){
        vec3 base=texture2D(src,uv).rgb;
        if(dissolve>0.)base=mix(base,texture2D(other,uv).rgb,dissolve);
        return base;
      }
      varying vec2 tex;
      void main(){
        vec2 a=pixel*.65;
        vec3 c=(bright(tex+a)+bright(tex-a)+
                bright(tex+vec2(a.x,-a.y))+bright(tex+vec2(-a.x,a.y)))*.25;
        float peak=max(c.r,max(c.g,c.b));
        gl_FragColor=vec4(c*smoothstep(.10,.72,peak),1.);
      }
    `
  }));
  const grade=new T.Vector3(),lens=new T.Vector3(),source=new T.Vector3(),surface=new T.Vector3();
  const exposure={value:1},dark={value:0};
  const nextGrade=new T.Vector3();
  const sceneNo={value:0},aspect={value:1},wire={value:false};
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:{previous,residue,priorAspect,src:{value:target.texture},depth:{value:sceneDepth},other:{value:alternate.texture},dissolve,motion,glow:{value:highlights.texture},t,pixel,
      grade:{value:grade},lens:{value:lens},source:{value:source},surface:{value:surface},exposure,dark,sceneNo,aspect,wire},
    depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
    uniform sampler2D src,other,glow,depth;
    uniform float dissolve,motion,residue;
    uniform sampler2D previous;
    uniform float priorAspect;
    vec4 sceneAt(vec2 pos){
      vec4 s=texture2D(src,pos);
      if(dissolve>0.)s=mix(s,texture2D(other,pos),dissolve);
      return s;
    }
    uniform vec2 pixel;
    uniform vec3 grade,lens,source,surface;
    uniform float dark;
    uniform float exposure;
    uniform bool wire;
    uniform float t,aspect,sceneNo;
    varying vec2 tex;
    float grain(vec2 q){
      vec3 p=fract(vec3(q.xyx)*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float eyeDepth(vec2 q){
      // The depth attachment has no mip chain. Explicit LOD also avoids
      // implicit derivatives after the divergent depth test in contact().
      return 2.24/(16.-15.86*textureLod(depth,q,0.).r);
    }
    // Small contact shadows from the current lens. Opposing sample pairs
    // reject flat sloped boards, and the depth falloff prevents halos where
    // the handheld CRT covers more distant books.
    float contact(vec2 coord,bool shelf){
      float z=eyeDepth(coord);
      if(z>8.)return 1.;
      float sum=0.;
      vec2 axis=vec2(1.,0.);
      int taps=shelf?7:4;
      for(int i=0;i<taps;++i){
        float radius=.0025+(shelf?.0022:.0031)*float(i);
        vec2 d=axis*vec2(1./aspect,1.)*radius*2.35/z;
        vec2 gap=z-vec2(eyeDepth(coord+d),eyeDepth(coord-d));
        vec2 shade=smoothstep(radius*.08,radius*.64,gap)*(1.-smoothstep(.012,.092,abs(gap)));
        // A convex edge (e.g. the mug) cannot cast a shadow on itself.
        float slope=smoothstep(.018,.17,(gap.x+gap.y)/radius);
        sum+=min(1.,shade.x+shade.y)*slope;
        axis=mat2(-.7374,.6755,-.6755,-.7374)*axis;
      }
      return 1.-(shelf?.47:.235)*sum/float(taps);
    }
    vec3 scatter(float level){
      vec2 a=exp2(level)*pixel*.81;
      return .25*(textureLod(glow,tex+a,level).rgb+textureLod(glow,tex-a,level).rgb+
        textureLod(glow,tex+vec2(a.x,-a.y),level).rgb+textureLod(glow,tex+vec2(-a.x,a.y),level).rgb);
    }
    void main(){
      vec2 d=tex-.5;
      float r=dot(d,d);
      vec4 sample0=sceneAt(tex);
      vec3 color=sample0.rgb;
      float noise=grain(gl_FragCoord.xy+floor(t*18.))-.5;
      bool desk=sceneNo==1.||sceneNo==12.;
      float tube=desk?sample0.a:0.;
      vec3 printLens=lens+surface*(1.-sample0.a)*(1.-dark);
      if(!wire){
        vec2 shift=pixel*d*(.77+1.1*r);
        // Keep the lens fringe sub-pixel. Spaced copies of the frame
        // produced several separate outlines on high-contrast turns.
        if(sceneNo!=16.)color.rb=vec2(sceneAt(tex+shift).r,sceneAt(tex-shift).b);
        // Studio keeps the period housing but its screen bypasses all tube effects.
        float crt=sceneNo==16.?0.:sample0.a;
        float phase=tex.y*1300.;
        float bar=desk?0.:exp(-1400.*pow(abs(tex.y+.11-fract(t*.078)*1.22),2.));
        color*=1.+crt*(.028*sin(phase)+.008*sin(t*26.)+.075*bar+noise*.056);
        if(sceneNo==4.){
          color=mix(color,pow(max(color,vec3(0.)),vec3(1.25))*.91,crt);
        }
        // Baked desk shadows stay in the plates. Restore only very short
        // contacts on the live geometry. Both workbench plates share depth.
        if(surface.y>0.&&sample0.a<.05&&motion<.45){
          float amount=1.-smoothstep(.015,.45,motion);
          color*=mix(1.,contact(tex,sceneNo==15.),amount);
        }
        vec3 halation=scatter(1.1)*.32+scatter(2.9)*.32+scatter(4.8)*.25+scatter(6.1)*.11;
        color+=halation*printLens.x*(1.-clamp(color,0.,1.));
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
        color*=mix(1.,mix(exposure,.69+.11*exposure,tube),dark);
        color*=grade*(1.-printLens.y*r);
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
        float toe=mix(printLens.z,.004+.011*exposure,dark);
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
      if(residue>0.){
        // Match the vertical fields of view before blending. The two
        // authored cameras have different aspect ratios (16:9 and 2.24:1).
        vec2 uv=(tex-.5)*vec2(aspect/priorAspect,1.)+.5;
        vec3 prior=texture2D(previous,uv).rgb;
        float side=1.-smoothstep(.427,.5,abs(uv.x-.5));
        float opacity=residue*mix(side,1.,smoothstep(.69,1.,residue)*step(abs(uv.x-.5),.5));
        gl_FragColor.rgb=sqrt(mix(gl_FragColor.rgb*gl_FragColor.rgb,prior*prior,opacity));
      }
    }`
  }));
  return {
    capture(){
      release();
      priorAspect.value=aspect.value;
      previous.value=new T.FramebufferTexture(target.width,target.height);
      renderer.copyFramebufferToTexture(previous.value);
    },
    crossfade(value:number){
      if(!previous.value)return;
      residue.value=1-value;
      const ratio=Math.min(innerHeight,innerWidth/priorAspect.value)/Math.min(innerHeight,innerWidth/aspect.value);
      renderer.domElement.style.transform='scale('+T.MathUtils.lerp(ratio,1,value)+')';
      if(value>=1)release();
    },
    release,
    replay(stage:Stage){
      if(!hasFrame)this.render(stage,true);
      else quad.render(renderer);
    },
    setSize(w:number,h:number){
      hasFrame=false;
      target.setSize(w,h);
      highlights.setSize(Math.max(1,w>>1),Math.max(1,h>>1));
      pixel.value.set(1/w,1/h);
      aspect.value=w/h;
    },
    render(stage:Stage,dirty:boolean,other?:Stage,blend=0,blur=0,walk?:WalkLight){
      // A shared Lab desk blends both projections on its meshes. There is
      // no second full-resolution MSAA buffer or second geometry pass.
      const shared=stage===other;
      if(shared)stage.useBench(false,blend);
      dissolve.value=shared?0:blend;
      motion.value=blur;
      if(other&&!shared&&blend>0){
        alternate.setSize(target.width,target.height);
        renderer.setRenderTarget(alternate);
        renderer.render(other.scene,other.camera);
      }else if(alternate.width!==8)alternate.setSize(8,8);
      const {id,scene,camera,flare}=stage;
      if(dirty){
        wire.value=!!scene.overrideMaterial;
        const set=setNumber(id);
        sceneNo.value=set;
        // Changing the visible geometry at mid-turn must not abruptly swap
        // the colour grade, vignette or dark adaptation on the shared wall.
        const a=walk?setNumber(walk.front):set,b=walk?setNumber(walk.rear):set;
        const f=walk?.amount??0;
        grade.fromArray(prints[a-1]).lerp(nextGrade.fromArray(prints[b-1]),f);
        lens.fromArray(prints[a-1],3).lerp(nextGrade.fromArray(prints[b-1],3),f);
        surface.fromArray(surfaceLens[a]??neutral).lerp(nextGrade.fromArray(surfaceLens[b]??neutral),f);
        dark.value=stage.deskLamp?.off?T.MathUtils.lerp(Number(a===1),Number(b===1),f):0;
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
      hasFrame=true;
    }
  };
}

