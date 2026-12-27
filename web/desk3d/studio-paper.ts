import * as T from 'three';
import {paperColor} from './artwork.ts';
import {paperAge} from './paper-age.ts';

type Spot={position:number[];direction:number[];angle:number;feather:number;power:number;color:number[]};

// Scale only the pigment. The deckled edge, fibres, brush and ageing still
// belong to the full sheet. Never bake this inset into the file or light map.
export const printMap=`
  #ifdef USE_MAP
    vec2 printUv=(vMapUv-.5)/.89+.5;
    vec2 distToInk=min(printUv,1.-printUv);
    vec2 aa=max(fwidth(printUv)*.6,vec2(.00001));
    vec2 coverage=smoothstep(-aa,aa,distToInk);
    vec3 stock=vec3(${new T.Color(paperColor).toArray().join(',')});
    vec3 picture=texture2D(map,printUv).rgb;
    diffuseColor.rgb*=mix(stock,picture,coverage.x*coverage.y);
  #endif
`;

export function framePrint(material:T.MeshStandardMaterial){
  material.customProgramCacheKey=()=>'portfolio-print';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',printMap);
  };
}

// The paper and the pigment share the same UVs. Reconstruct the calibrated
// lamp in world space, then ease into diffuse window light as the sheet rises.
export function studioPaper(map:T.Texture,lamp?:Spot){
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false});
  const pigment={value:0},lift={value:0},age={value:0},curl={value:-1};
  const outer=Math.cos((lamp?.angle??Math.PI)/2);
  mat.customProgramCacheKey=()=>'studio-pigment';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      pigment,lift,age,curl,
      lampOrigin:{value:new T.Vector3().fromArray(lamp?.position??[0,0,0])},
      lampAxis:{value:new T.Vector3().fromArray(lamp?.direction??[0,-1,0])},
      lampColor:{value:lamp?new T.Vector3().fromArray(lamp.color).multiplyScalar(lamp.power*.012):new T.Vector3()},
      lampCone:{value:new T.Vector2(outer,outer+(1-outer)*Math.max(.001,lamp?.feather??1))}
    });
    shader.vertexShader='varying vec3 paperWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      paperWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
    shader.fragmentShader=`
      varying vec3 paperWorld;
      uniform vec3 lampOrigin,lampAxis,lampColor;
      uniform vec2 lampCone;
      uniform float pigment,lift,age,curl;
      ${paperAge}
    `+shader.fragmentShader.replace('#include <map_fragment>',printMap).replace('#include <opaque_fragment>',`
      vec2 p=vMapUv;
      vec2 border=min(p,1.-p);
      float edge=.82+.18*smoothstep(0.,.014,min(border.x,border.y));
      vec3 ray=paperWorld-lampOrigin;
      float cone=smoothstep(lampCone.x,lampCone.y,dot(normalize(ray),lampAxis));
      vec3 light=vec3(.56,.63,.69)+lampColor*cone/max(.01,dot(ray,ray));
      vec2 fibre=p*vec2(836.,1254.);
      float grain=mix(fibreHash(floor(fibre)),.5,smoothstep(.8,3.,length(fwidth(fibre))));
      vec3 base=stock*(.965+.07*grain);
      // Five broad passes, alternating direction. Feathered bristles break
      // up each stroke and overlap the preceding one at the edge.
      float ink=0.;
      for(int i=0;i<5;i++){
        float row=float(i);
        float x=mod(row,2.)<.5?p.x:1.-p.x;
        float y=p.y+.021*sin(p.x*5.+row)+.007*sin(44.*p.x)+.012*(grain-.5);
        float stroke=1.-smoothstep(.102,.152,abs(y-(row+.5)*.2));
        float fringe=x+.025*sin(306.*y)+.012*sin(831.*y)+.053*(grain-.5);
        float progress=pigment*5.52-.21-row;
        ink=max(ink,stroke*smoothstep(fringe-.09,fringe+.09,progress));
      }
      vec3 color=mix(base,diffuseColor.rgb*(.965+.07*grain),mix(ink,1.,smoothstep(.955,1.,pigment)));
      if(age>0.){
        color=weathered(color,p,age,grain);
      }
      outgoingLight=(.006+color*mix(light,vec3(.97,.96,.945),lift))*edge;
      if(curl>=0.){
        // The back of a lifted print is blank rag paper, not mirrored ink.
        if(!gl_FrontFacing)outgoingLight=base*vec3(.48,.46,.44)*edge;
        outgoingLight*=1.-curl*(.24+.14*cos(p.x*3.14159));
      }
      #include <opaque_fragment>
      gl_FragColor.a=0.;`);
  };
  return {mat,pigment,lift,age,curl};
}
