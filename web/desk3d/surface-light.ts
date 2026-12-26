import * as T from 'three';

// One finish selector per material, not per camera. The common desk and
// archive draw call also uses these IDs as a byte attribute on its batches.
const kinds={
  lacquer:1, veneer:2, ash:3, enamel:4, porcelain:5, moulding:6, keys:7,
  print:8, steel:9, brass:10, cabinet:11, plaster:12, glass:13, laminate:14,
  radio:15, alloy:16, floor:17, oak:18, cloth:19, sky:20, leather:21, shell:22
};
const rules:[RegExp,number][]=[
  [/^Varnished desk/,kinds.lacquer],
  [/^(Dark walnut|Edges • aged wood|Mahogany|Old oiled boards|Paint-stained beech)/,kinds.veneer],
  [/^Honey ash/,kinds.ash],
  [/^Enamel • eggshell/,kinds.enamel],
  [/^((Fired|Salt|Tin) glaze|Glazed stoneware|Porcelain)/,kinds.porcelain],
  [/^(Photo \/|Front print$)/,kinds.print],
  [/^(Keycap charcoal|Key caps|Pale keys)/,kinds.keys],
  [/^(Warm grey ABS|Graphite ABS|Bone ABS|Pumice ABS|Putty ABS|Bakelite|Clock black resin|Stove enamel|Charcoal injection moulding|Graphite body|Black vinyl)/,kinds.moulding],
  [/^(Baked enamel|Lacquered steel|Gunmetal powder coat|Rack \/ powder coat|Rack \/ satin|Bench enamel|Old ivory powder coat|Petrol enamel)/,kinds.cabinet],
  [/^(Brushed nickel|Bent steel|Aluminium|Anodized iron|Oxidised metal|Blued steel|Bright aluminium|Cast zinc|Polished button|Pearl silver|Blue steel|Lab aluminium|Brushed tubing|Indigo steel)/,kinds.steel],
  [/^(Brushed champagne|Tarnished brass|Old gilt)/,kinds.brass],
  [/^(Institutional paint|Blue grey limewash|Limewash|Pale concrete)/,kinds.plaster],
  [/^Blue hour/,kinds.glass],
  [/^Powdered laminate/,kinds.laminate],
  [/^(Petrol blue case|Portable charcoal|Piano black)/,kinds.radio],
  [/^(Horizontal satin|Bead blasted|Pale aluminium|Brushed aluminium)/,kinds.alloy],
  [/^Brushed grey boards/,kinds.floor],
  [/^(Weathered workbench|Old stained oak|Birch plywood|End grain)/,kinds.oak],
  [/^((East|West) (velvet|voile)|Linen \/ midnight|Speaker fabric)/,kinds.cloth],
  [/^Stratus/,kinds.sky],
  [/^(Oxblood hide|Skived leather|Brown book linen)/,kinds.leather],
  [/^(Marine enamel|Stone enamel)/,kinds.shell]
];
export function surfaceKind(name:string){
  return rules.find(([pattern])=>pattern.test(name))?.[1]??0;
}

// Mipmapped, deterministic fibre and roughness variation. Subpixel detail
// converges to the mean during travel instead of sparkling with screen noise.
function grainMap(){
  const bytes=new Uint8Array(128*128);
  let seed=785;
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    bytes[i]=seed>>>24;
  }
  const tex=new T.DataTexture(bytes,128,128,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

const varyings=`
  varying vec3 finishWorld,finishLocal,finishNormal;
  varying float surfaceID;
`;
function vertex(fixed:boolean){
  return varyings+(fixed?'attribute float surfaceIndex;':'uniform float surfaceIndex;')+`
    void surfaceVertex(vec3 point){
      surfaceID=surfaceIndex;
      finishWorld=(modelMatrix*vec4(point,1.)).xyz;
      finishLocal=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      finishNormal=vec3(vec4(normalMatrix*normal,0.)*viewMatrix);
    }
  `;
}

const shared=varyings+Object.entries(kinds).map(([name,id])=>'const int mat_'+name+'='+id+';').join('\n')+`
  uniform sampler2D grainMap;
  uniform float lampOut;
  float grainAt(vec2 p){return texture2D(grainMap,p/128.).r-.5;}
  float falloff(vec2 d){return exp(-dot(d,d));}
  float band(float d){return exp(-d*d);}
  float footprint(vec2 d,vec2 halfSize,float softness){
    return 1.-smoothstep(-.012,softness,length(max(abs(d)-halfSize,vec2(0.))));
  }
  float timber(vec2 uv){
    float knot=grainAt(uv*vec2(3.5,9.));
    float curl=uv.y+.009*knot+.0027*sin(uv.x*18.+knot);
    return .23*grainAt(vec2(uv.x*6.,curl*91.))
          +.32*grainAt(vec2(uv.x*13.,curl*405.))
          +.24*grainAt(vec2(uv.x*77.,curl*1150.));
  }
  vec3 surfaceLight(vec3 c,vec3 dye){
    int k=int(surfaceID+.5);
    if(k==0)return c;
    vec3 p=finishWorld;
    vec3 n=normalize(finishNormal)*(gl_FrontFacing?1.:-1.);
    vec3 v=normalize(cameraPosition-p);
    vec3 r=reflect(-v,n);
    float rim=1.-clamp(dot(n,v),0.,1.);
    rim*=rim;
    // Coordinates are in the object's original basis, including when carried.
    vec2 uv=vec2(finishLocal.x+.71*finishLocal.z,finishLocal.y-.54*finishLocal.z);
    float grain=grainAt(uv*780.);
    float stipple=grainAt(uv*204.);
    float luma=dot(c,vec3(.2126,.7152,.0722));
    float openLight=smoothstep(.0004,.049,luma);
    vec3 gloss=vec3(0.);
`;

// The lit and unlit capture are different photographs. In the latter only
// bounced CRT light is allowed near the desk. The rear wall has its own rig.
const room=`
    bool rear=p.x>2.65;
    float lamp=rear?1.:1.-lampOut;
    vec3 cool=vec3(.042,.58,.63);
    vec3 warm=vec3(1.,.51,.20);
    if(rear){
      float pool=falloff((p.zy-vec2(2.58,1.66))*vec2(.67,1.04));
      float flank=smoothstep(1.4,3.9,p.z);
      vec3 reflected=mix(vec3(1.,.53,.30),vec3(.26,.71,1.),flank);
      if(k==mat_plaster){
        c*=vec3(.76,.83,.88)+pool*vec3(.15,.30,.36);
        c*=1.+.14*stipple+.105*grainAt(uv*35.);
      }
      if(k==mat_cabinet||k==mat_steel||k==mat_brass){
        float streak=band((r.z+.24-.18*flank)*10.);
        float strip=band((r.y-.36)*13.)+.44*band((r.y+.095)*26.);
        float key=band((p.z-3.95+.22*p.y)*2.55)+.58*band((p.z-1.02+.19*p.y)*3.15);
        c*=.82+.20*pool+.15*key+.15*grain+.05*stipple;
        gloss+=reflected*(.021*key+.023*streak+.065*rim+strip*.036);
        gloss*=k==mat_cabinet?.56:3.5;
        if(k!=mat_cabinet)c*=1.+.22*grainAt(uv*vec2(12.,850.));
      }
    }else{
      float pool=falloff((p.xy-vec2(.52,.41))*vec2(2.12,1.85));
      float bounce=falloff((p.xz-vec2(-.64,.32))*vec2(2.48,6.));
      if(k==mat_ash){
        float rays=timber(p.yx);
        float intensity=smoothstep(.065,.53,luma);
        c*=mix(vec3(.66,.62,.70),vec3(1.21,1.07,.74),intensity);
        c*=1.+rays*.91+.058*grain;
        gloss+=vec3(1.,.57,.12)*pool*intensity*.23;
      }
      if(k==mat_lacquer){
        float lines=timber(vec2(p.x,p.z+.83*p.y));
        c*=vec3(1.03,.93,.86)*(1.+lines*1.35);
        // Satin reflection is elongated with the direction of the grain.
        float spec=falloff((p.xz-vec2(.18,.26))*vec2(4.2,5.7));
        gloss+=(warm*(.17*spec+.045*rim*pool)*lamp+cool*.145*bounce)
                *(.85+lines*2.2)*max(n.y,0.);
      }
      if(k==mat_enamel){
        c*=vec3(.65,.92,.92)*(1.+.14*grain);
        gloss+=cool*(.19*rim+.096*band((r.y+.34)*6.));
        gloss+=warm*.088*band((r.x-.48)*7.);
      }
      if(k==mat_porcelain){
        float softbox=band((r.x+.77)*7.)*smoothstep(-.18,.62,r.z);
        c*=vec3(.78,.81,.85)*(1.+.055*grain);
        gloss+=vec3(1.,.87,.62)*softbox*.44+cool*(.18*rim+.07*band((r.x+.97)*6.));
      }
      if(k==mat_print){
        // Recover a little of the original print through the baked glare.
        c=mix(c,dye*vec3(.86,.72,.64)+vec3(.018,.011,.008),.60*lamp);
      }
      if(k==mat_keys||k==mat_moulding){
        c*=.86+.13*grain+.06*stipple;
        float edge=smoothstep(.16,.87,n.y);
        gloss+=cool*(.062*rim+.036*edge)*band((p.x-.23)*2.1)
              +warm*(.044*edge+.026*rim)*pool;
      }
      if(k==mat_brass||k==mat_steel)gloss+=mix(cool,warm,pool)*(.065*rim+.09*band((r.y-.57)*10.));
    }
    if(k==mat_veneer)c*=vec3(1.05,.95,.9)*(1.+timber(uv));
    if(!rear&&lampOut>.5){
      // Neutralise the daylight coating and retain a faint warm falloff
      // from the glass at the keyboard and the near edge of the walnut.
      vec3 offset=(p-vec3(-.66,.25,.32))*vec3(1.75,3.7,4.);
      gloss=vec3(.018,.007,.0028)*exp(-dot(offset,offset))*(.38+.62*abs(n.y));
    }
`;

// Radio and workbench share the same physical window and countertop. All
// pools and the two broad light strips live in that common world space.
const lab=`
    vec3 fluorescent=vec3(.38,.82,1.);
    vec3 tungsten=vec3(1.,.51,.25);
    float window=band((p.x+.32)*.96);
    float bench=band((p.x+2.19)*1.18);
    float high=band((r.y-.58)*6.7);
    float upright=band((r.x+.54)*11.)+.35*band((r.x-.64)*21.);
    if(k==mat_glass){
      float pool=falloff((p.xy-vec2(-.28,.51))*vec2(1.08,1.39));
      c*=mix(vec3(.41,.54,.72),vec3(1.14,1.075,.96),pool);
      c*=1.+.05*grain+.048*grainAt(uv*13.);
    }
    if(k==mat_laminate){
      float desk=footprint(p.xz-vec2(-.10,.273),vec2(.536,.24),.036);
      float rack=footprint(p.xz-vec2(-1.734,-.258),vec2(.396,.325),.084);
      float base=footprint(p.xz-vec2(-2.684,.30),vec2(.456,.13),.087);
      float shade=max(max(base,rack),desk);
      float cone=falloff((p.xz-vec2(.61,.16))*vec2(2.6,7.));
      float hot=falloff((p.xz-vec2(-1.96,.27))*vec2(2.7,5.1));
      c*=vec3(.88,.92,.96)*(1.+.112*grain+.09*stipple+.046*grainAt(uv*39.));
      c*=1.-.33*shade;
      gloss+=(1.-shade)*max(n.y,0.)*(cone*fluorescent*.068+hot*vec3(.16,.129,.09));
    }
    if(k==mat_radio||k==mat_shell||k==mat_cabinet){
      float blue=band((p.x-.97-.38*p.y)*3.7)+bench*.44;
      c*=vec3(.74,.81,.95)*(.95+.13*stipple+.16*grain);
      gloss+=fluorescent*(.029*blue+.061*high+.034*upright+.09*rim)
            +tungsten*(.032*band((r.y+.27)*13.)+.009*window);
      if(k==mat_shell)gloss*=.24;
    }
    if(k==mat_moulding||k==mat_keys){
      c*=vec3(.98,.94,.91)*(.95+.12*grain+.052*stipple);
      gloss+=fluorescent*(.043*high+.06*rim+.022*upright);
      gloss+=tungsten*(.051*band((p.x+.08)*4.)+.020*band((r.y+.26)*12.));
    }
    if(k==mat_alloy||k==mat_steel||k==mat_brass){
      float brush=grainAt(vec2(finishLocal.x*17.,finishLocal.y*810.));
      float gleam=band((p.x+.32*p.y+1.735)*9.);
      float line=band((r.y+.066)*16.);
      c*=vec3(1.07,.99,1.)*(.91+.24*brush+.092*grain);
      gloss+=vec3(.62,.85,.98)*(.15*high+.115*upright+.16*rim+.085*line);
      gloss+=vec3(.98,.79,.59)*(.132*gleam+.023*window);
      gloss*=(1.+.49*brush)*(k==mat_alloy?1.:.63);
    }
`;

// Glazing bars, floorboard direction and the artist's spotlight are from
// the Studio export. Rough reflections move with the eye, wood fibres do not.
const atelier=`
    vec3 skyLight=vec3(.44,.69,1.);
    vec3 canvasLight=vec3(1.,.61,.27);
    vec3 ray=normalize(p-vec3(-.76,3.32,.49));
    float key=smoothstep(.868,.997,dot(ray,normalize(vec3(.10,-.79,-.61))));
    if(k==mat_sky){
      // Meet the water plate at its original horizon exposure.
      float horizon=1.-smoothstep(1.03,5.9,p.y);
      c*=mix(vec3(.54,.71,.90),vec3(1.),horizon);
      c+=vec3(.064,.045,.027)*band((p.y-1.83)*1.55)*smoothstep(1.03,1.62,p.y);
    }
    if(k==mat_plaster){
      float cold=1.-smoothstep(-3.54,-.42,p.z);
      c*=mix(vec3(.62,.69,.77),vec3(.91,.99,1.12),cold);
      c*=1.+.091*stipple+.086*grainAt(uv*36.)+.068*grain;
    }
    if(k==mat_cloth){
      float weave=grainAt(vec2(uv.x*630.,uv.y*57.));
      c*=vec3(.82,.91,1.06)*(1.+.19*weave+.12*grain);
      gloss+=skyLight*(rim*.036+.015*band((abs(p.x)-1.27)*4.));
    }
    if(k==mat_floor){
      float lines=timber(p.zx);
      float plank=grainAt(vec2(floor((p.x+.103)/.206),7.));
      float glassX=p.x+r.x*(p.z+3.51)/max(.12,-r.z);
      float gap=min(abs(glassX+.393),abs(glassX-.846));
      float reflection=(1.-smoothstep(1.59,2.26,abs(glassX)))*(1.-.45*band(gap*6.));
      float glossiness=.78+.23*plank+lines;
      c*=vec3(.89,.92,.98)*(.93+lines*.64+.12*plank);
      gloss+=skyLight*reflection*glossiness*.13*smoothstep(-.2,.86,-r.z)*max(n.y,0.);
      gloss+=canvasLight*key*.017;
    }
    if(k==mat_oak||k==mat_veneer){
      vec2 slice=abs(n.y)>.6?vec2(p.x-.61*p.z,p.z+.61*p.x):uv.yx;
      float lines=timber(slice);
      c*=vec3(1.25,1.05,.95)*(1.+lines*1.42);
      float edge=band((r.x+.54)*7.);
      gloss+=(skyLight*(.055*rim+.042*edge)+canvasLight*key*(.056+.084*rim))*(1.+lines);
    }
    if(k==mat_moulding||k==mat_keys||k==mat_radio||k==mat_leather){
      float window=band((r.x+.79)*5.)+.51*band((r.y-.46)*9.);
      c*=vec3(1.04,.99,.94)*(1.+.094*grain+.066*stipple);
      gloss+=skyLight*(.053*rim+.037*window);
      gloss+=vec3(.015,.009,.004)*smoothstep(.39,1.3,p.y);
    }
    if(k==mat_alloy||k==mat_steel||k==mat_brass||k==mat_porcelain){
      c*=1.+.12*grain;
      gloss+=skyLight*(.048+.16*rim)*band((r.x+.58)*4.8)+canvasLight*key*.095;
    }
`;

// The standalone studies in the gallery have independent light rigs. Use
// their actual reflection directions and colours, with no extra diffuse pass
// over the baked captures. Keep the original ink under the VHS clearcoat.
type Emitter={position:number[],color:number[],power:number,size:number};
function reflectionRig(sources:Emitter[]){
  const strongest=[...sources].sort((a,b)=>b.power-a.power).slice(0,3);
  const positions:T.Vector4[]=[],colours:T.Vector3[]=[];
  for(let i=0;i<3;i++){
    const s=strongest[i];
    const pos=new T.Vector4(),rgb=new T.Vector3();
    if(s){
      pos.set(s.position[0],s.position[1],s.position[2],T.MathUtils.clamp(s.size||.15,.15,1.5));
      rgb.fromArray(s.color).multiplyScalar(Math.sqrt(s.power/Math.max(1,strongest[0].power)));
    }
    positions.push(pos);
    colours.push(rgb);
  }
  return {emitters:{value:positions},tints:{value:colours}};
}
const studies=`
    if(k==mat_print){
      float glare=smoothstep(.075,.68,luma);
      vec3 ink=mix(c,dye*vec3(.86,.91,1.)+.014,.16+.54*glare);
      // The printed photograph itself already contains a specular patch.
      // Roll it off gently rather than stacking it with the clear plastic.
      vec3 bright=max(ink-.27,vec3(0.));
      return ink-bright+bright/(1.+bright*1.85);
    }
    bool metal=k==mat_steel||k==mat_brass||k==mat_alloy;
    bool wood=k==mat_veneer||k==mat_lacquer||k==mat_ash;
    bool matte=k==mat_cloth||k==mat_plaster;
    float rough=metal?.17:matte?.66:.31;
    vec3 reflection=vec3(0.);
    for(int i=0;i<3;i++){
      vec3 delta=emitters[i].xyz-p;
      float dist=max(length(delta),.08);
      vec3 light=delta/dist;
      float radius=rough+min(.38,.33*emitters[i].w/dist);
      float spec=exp(-max(0.,1.-dot(light,r))*2./(radius*radius));
      float edge=max(0.,dot(n,light)*.73+.27)*rim;
      reflection+=tints[i]*(spec+.42*edge)/(1.+.42*dist*dist);
    }
    float lines=wood?timber(k==mat_ash?p.yx:uv):0.;
    float brush=metal?grainAt(uv*vec2(13.,795.)):0.;
    if(k==mat_glass)c*=.82+.18*band((p.x+.27)*1.64);
    if(k==mat_brass)reflection*=vec3(1.12,.84,.54);
    if(matte)c*=.94+.14*grainAt(uv*vec2(58.,27.));
    c*=(.96+.1*grain+.064*stipple+lines+.19*brush);
    float shine=metal?.31:matte?.017:wood?.083:k==mat_porcelain?.24:.111;
    gloss+=reflection*shine*(1.+.43*brush+lines);
`;

const end=`
    // Keep the occlusion in the authored plate. A shoulder on the added
    // lobes preserves the shape of bright porcelain and metal edges.
    float exposure=.034+.966*openLight;
    return max(vec3(0.),c+gloss*exposure*(1.-clamp(c,0.,1.)));
  }
`;

export function surfaceLighting(set:number,night:{value:number},textures:Set<T.Texture>,sources:Emitter[]){
  const roomSet=set===1||set===12;
  const gallery=set>=2&&set<=11;
  if(!roomSet&&!gallery&&set!==13&&set!==14&&set!==16)return;
  const grain=grainMap();
  textures.add(grain);
  const uniforms={grainMap:{value:grain},lampOut:night,...(gallery?reflectionRig(sources):{})};
  const rig=gallery?'uniform vec4 emitters[3]; uniform vec3 tints[3];\n':'';
  const fragment=rig+shared+(roomSet?room:gallery?studies:set===16?atelier:lab)+end;
  const seen=new WeakSet<T.Material>();
  function coat(mat:T.Material,name=mat.name){
    const kind=surfaceKind(name);
    if(!kind||seen.has(mat))return;
    seen.add(mat);
    const compile=mat.onBeforeCompile;
    const key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-surface-'+set;
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      Object.assign(shader.uniforms,uniforms,{surfaceIndex:{value:kind}});
      shader.vertexShader=vertex(false)+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n surfaceVertex(transformed);');
      shader.fragmentShader=fragment+shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight=surfaceLight(outgoingLight,diffuseColor.rgb);\n #include <opaque_fragment>');
    };
  }
  // At the seated camera the room shares one custom shader, including the
  // side wall. Supply the same finish in that path without more draw calls.
  function seated(mat:T.ShaderMaterial,batches:Map<T.Mesh,T.MeshStandardMaterial>){
    for(const [mesh,surface] of batches){
      const geo=mesh.geometry;
      const ids=new Uint8Array(geo.attributes.position.count).fill(surfaceKind(surface.name));
      geo.setAttribute('surfaceIndex',new T.BufferAttribute(ids,1));
    }
    Object.assign(mat.uniforms,uniforms);
    mat.vertexShader=vertex(true)+mat.vertexShader.replace('#include <finish_vertex>','surfaceVertex(position);');
    mat.fragmentShader=fragment+mat.fragmentShader.replace('#include <finish_fragment>','color=surfaceLight(color,color);');
  }
  return {coat,seated};
}
