import * as T from 'three';

type Surface='paper'|'replacement'|'diffuser'|'pilot'|'rim'|'table';

// M-074 is in both Lab desk exports. Apply the backlight *after* their
// photographic projection, so the fixed capture can't override the switch.
export class TracingLight {
  readonly level={value:0};
  private from=0;
  private to=0;
  private start=0;

  update(now:number,powered:boolean){
    if(this.to!==Number(powered)){
      this.from=this.level.value;
      this.to=Number(powered);
      this.start=now;
    }
    if(this.level.value===this.to)return false;
    const t=T.MathUtils.smoothstep(now-this.start,0,powered?390:310);
    this.level.value=T.MathUtils.lerp(this.from,this.to,t);
    return true;
  }

  bind(material:T.Material,surface:Surface,origin?:T.Vector3){
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-backlight-'+surface;
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      shader.uniforms.boardPower=this.level;
      let light='';
      switch(surface){
        case 'paper':
        case 'replacement':
          // Retain the ink from the projected print / replacement. Give the
          // clear stock more transmission than the opaque dark line work.
          light=`
            vec2 uv=${surface==='paper'?'vEmissiveMapUv':'vMapUv'};
            float field=1.-.26*smoothstep(.16,.7,distance(uv,vec2(.49,.47)));
            float edge=1.-.29*smoothstep(.466,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
            vec3 density=max(vec3(0.),outgoingLight);
            vec3 idle=density*vec3(.60,.63,.68);
            vec3 lit=density*(1.+field*edge*vec3(1.02,.79,.57));
            // Compress the brightest paper highlights without bleaching the ink.
            vec3 high=max(lit-.76,vec3(0.));
            lit=min(lit,vec3(.76))+.53*high/(.53+high);
            outgoingLight=mix(idle,lit,boardPower);
          `;
          break;
        case 'diffuser':
          light='outgoingLight=mix(.55*outgoingLight,outgoingLight+vec3(.92,.79,.58),boardPower);';
          break;
        case 'pilot':
          light='outgoingLight=mix(.13*outgoingLight,vec3(3.2,.65,.073),boardPower);';
          break;
        case 'rim':
          light='outgoingLight+=boardPower*vec3(.091,.070,.045);';
          break;
        case 'table':
          shader.uniforms.boardOrigin={value:origin};
          shader.vertexShader='varying vec3 boardSpace; uniform vec3 boardOrigin;\n'+shader.vertexShader
            .replace('#include <project_vertex>',`
              #include <project_vertex>
              boardSpace=(modelMatrix*vec4(transformed,1.)).xyz-boardOrigin;
            `);
          shader.fragmentShader='varying vec3 boardSpace;\n'+shader.fragmentShader;
          light=`
            vec2 spot=(boardSpace.xz-vec2(0.,.11))/vec2(.46,.29);
            float spill=exp(-dot(spot,spot)*1.65)*smoothstep(-.055,.07,boardSpace.z);
            outgoingLight+=vec3(.32,.235,.13)*spill*boardPower;
          `;
          break;
      }
      shader.fragmentShader='uniform float boardPower;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>');
    };
  }
}
