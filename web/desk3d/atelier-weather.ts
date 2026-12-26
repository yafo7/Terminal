import * as T from 'three';

// The three sheets sit beyond the mullions. Keep the rain out of the
// projection depth maps and leave the CRT mask (target alpha) intact.
export function rainSheet(layer:number,time:{value:number}){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{time,speed:{value:[2.42,3.24,3.65][layer-1]},density:{value:[.23,.36,.48][layer-1]}},
    vertexShader:`
      uniform float time,speed,density;
      varying float alpha;
      void main(){
        // The UV of each vertex stores its drop index and height above the tail.
        float seed=fract(uv.x*379.63);
        float tail=position.y-(1.-uv.y);
        float travel=time*speed*(.85+.32*seed);
        float y=mod(tail-travel+.44,5.6)-.44;
        float wind=.012*sin(1.4*time+seed*24.);
        vec3 p=position+vec3(.33*(y-tail)+wind,y-tail,0.);
        alpha=density*(.72+.48*seed)*(.48+.52*uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){gl_FragColor=vec4(.82,.91,1.,alpha);}`
  });
}

export function seaSurface(plate:T.Texture,eye:T.Matrix4,time:{value:number}){
  plate.colorSpace=T.SRGBColorSpace;
  return new T.ShaderMaterial({
    uniforms:{plate:{value:plate},eye:{value:eye},time},
    vertexShader:`
      uniform mat4 eye;
      varying vec4 ref;
      varying vec2 point;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        point=p.xy;
        ref=eye*p;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float time;
      varying vec4 ref;
      varying vec2 point;
      void main(){
        vec2 uv=.5+.5*ref.xy/ref.w;
        // Perspective compresses the wave crests into the bank of mist.
        float depth=max(0.,1.03-point.y);
        float nearWater=smoothstep(.02,1.95,depth);
        float x=point.x;
        float phase=log(1.+depth)*46.;
        float a=sin(phase+.86*x-1.87*time+.8*sin(x*2.2+.43*time));
        float b=sin(phase*1.77-1.23*x-2.57*time+1.03*cos(.6*phase+x*.78));
        float c=cos(phase*3.2+3.2*x-3.46*time+.72*b+1.7*a);
        vec2 delta=vec2(.0028*b+.0012*c,.0029*a+.0017*b+.0008*c)*nearWater;
        vec3 sea=texture2D(plate,uv+delta).rgb;
        float glint=smoothstep(1.34,2.25,.78*a+.73*b+.95*c);
        sea+=nearWater*vec3(.86,.96,1.)*(.016*a+.012*b+.008*c+.09*glint);
        gl_FragColor=vec4(max(sea,vec3(0.)),0.);
      }`
  });
}
