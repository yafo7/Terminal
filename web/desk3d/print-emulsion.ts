import * as T from 'three';
import {reverseInk} from './tracing-print.ts';
import {plates,barData,typePlate} from './print-plates.ts';

const header=`
  uniform float proofMethod, proofPower, proofPhase;
  uniform vec3 proofPlace, proofStrip;
  uniform sampler2D typeFine, typeBold, bars;
  float impression(sampler2D plate,vec2 uv,float lod){
    return texture2D(plate,uv,lod).a;
  }
`;

// Both the game and the comparison page print the same Code 128 strokes
// into the paper shader. Only the comparison page loads the other plates.
const paper=`
  vec2 p=(vMapUv-.5)*vec2(1.125,1.)+.5;
  vec2 paper=p*vec2(1.,1.5);
  float grain=fibreHash(floor(paper*360.));
  float wash=stain(paper*19.)-.5;
  float pulp=stain(paper*92.)-.5;
  float line=stain(paper*vec2(47.,410.))-.5;
  vec3 stock=weathered(diffuseColor.rgb,p,1.,grain);
  vec3 front=stock*(.66+.16*line+.09*pulp);
  float reveal=smoothstep(.12,.98,boardPower)*reverseLight;
  vec3 colour=sqrt(max(front,vec3(.0)));
  float value=dot(colour,vec3(.2126,.7152,.0722));
  vec3 chroma=colour-value;
  vec3 result=colour;
`;
const barsLayer=`
  // One unbroken scan path with staggered line ends and worn tips.
  vec2 b=vMapUv-proofStrip.xy;
  float t=.5+b.y/.65;
  float band=1.-smoothstep(.038,.094,abs(b.x+.019*line+.012*pulp));
  float inside=smoothstep(-.025,.022,min(t,1.-t));
  float bar=texture2D(bars,vec2(t,.5)).r;
  float base=proofStrip.z+clamp(.16*(value-proofStrip.z),-.011,.011);
  float relief=(.47-bar)*.163*proofPower+.012*pulp+.009*line+.010*(grain-.5);
  vec3 strip=base+chroma+relief;
  result=mix(colour,strip,inside*band*min(1.,proofPower*2.));
`;
const expose=`diffuseColor.rgb=mix(front,pow(clamp(result,.006,1.),vec3(2.)),reveal);`;

export const gamePrint=`if(agedPrint>.5){${paper}${barsLayer}${expose}}`;
export const gameHeader='uniform sampler2D bars; uniform vec3 proofStrip; const float proofPower=1.;\n';
export const gameStrip=plates[3].bar;

const fragment=`
if(proofMethod<.5){
  ${reverseInk}
}else{
  ${paper}
  vec2 a=(vMapUv-proofPlace.xy)*vec2(1.,1.33333);
  float s=sin(proofPlace.z),c=cos(proofPlace.z);
  a=mat2(c,-s,s,c)*a;
  vec2 drift=vec2(.0026*line+.002*pulp,.002*wash+.0025*(grain-.5));
  vec2 fineUV=(a+drift)/vec2(.711,.166)+.5;
  vec2 boldUV=(a+drift*.55)/vec2(.867,.305)+.5;
  float fine=impression(typeFine,fineUV,.15);
  float big=impression(typeBold,boldUV,.0);
  float fog=impression(typeBold,boldUV,1.56);
  float area=1.-smoothstep(.31,.565,length(a*vec2(1.,1.46)));
  float veil=.95+.19*wash+.22*pulp+.10*line;
  if(proofMethod<1.5){
    ${barsLayer}
  }else if(proofMethod<2.5 || proofMethod>5.5){
    // A translucent pulp core and a darker, compressed lip. Pigment and the
    // same grain that erodes the paper continue through the strokes.
    float lip=impression(typeFine,fineUV+vec2(.0048,.022),.4)
             -impression(typeFine,fineUV-vec2(.0048,.022),.4);
    float tooth=clamp(.83+.41*wash+.50*line+.62*pulp+.65*(grain-.5),.02,1.28);
    float bruise=impression(typeFine,fineUV,1.95);
    float raised=tooth*(fine*.092+lip*.108)-.048*bruise;
    if(proofMethod>5.5){
      // Register the two impressions to the very same contours so they
      // read as one image at either distance.
      float rim=impression(typeBold,boldUV+vec2(.004,.009),.4)
               -impression(typeBold,boldUV-vec2(.004,.009),.4);
      raised=.119*rim*tooth-.092*fog*veil+.022*big*line;
      result+=min(1.,proofPower)*.48*big*(vec3(.325)-colour);
    }else{
      result+=min(1.,proofPower)*.85*fine*(vec3(.37)-colour);
    }
    result+=vec3(1.02,1.,.88)*raised*proofPower;
  }else if(proofMethod<3.5){
    // Subtract some local low frequencies from the image, leave the high
    // frequencies (branches, cables, and edges) over a soft buried silhouette.
    vec3 low=texture2D(map,vMapUv,2.3).rgb;
    float local=sqrt(.05+.41*dot(low,vec3(.2126,.7152,.0722)));
    float ripple=stain(paper*vec2(22.,267.))-.5;
    float relief=(.23-fog)*.116*veil+.128*ripple;
    result+=area*(proofPower*relief-min(1.,proofPower)*(.65*(local-.35)+.13*(value-.35)));
  }else if(proofMethod<4.5){
    // Two line screens, one phase-reversed inside the numeral strokes.
    // Offset the physical screen in the second pass to align or cancel it.
    float phase=6.2831853*(paper.x*98.+paper.y*4.+.035*wash);
    float carrier=cos(phase+big*3.14159265);
    float grille=cos(phase+6.2831853*(proofPhase-.5)+.7*a.y);
    float mask=1.-smoothstep(.46,.68,length(a*vec2(1.12,1.34)));
    result+=mask*(proofPower*veil*(.03*(carrier+grille)+.140*carrier*grille)
      +min(1.,proofPower)*.43*(.35-value));
  }else{
    // Opposite phases of the same screen frequency have the same average.
    // Sampling every third row may recover their difference. It intentionally
    // depends on camera pitch, distance, screen scaling and physical pixels.
    float row=mod(floor(gl_FragCoord.y),3.);
    float carrier=row<.5?1.:-.5;
    float layer=carrier*(1.-2.*big);
    result+=area*(proofPower*veil*.096*layer+min(1.,proofPower)*.43*(.35-value));
  }
  ${expose}
}
`;

export function barTexture(){
  const data=barData();
  const bars=new T.DataTexture(data,data.length,1,T.RedFormat);
  bars.needsUpdate=true;
  return bars;
}

export function emulsion(){
  const bars=barTexture();
  const typeFine=new T.CanvasTexture(typePlate(false));
  const typeBold=new T.CanvasTexture(typePlate(true));
  typeFine.flipY=typeBold.flipY=false;
  const uniforms={
    typeFine:{value:typeFine},typeBold:{value:typeBold},bars:{value:bars},
    proofPlace:{value:plates[3].centre},proofStrip:{value:plates[3].bar},
    proofMethod:{value:2},proofPower:{value:1},proofPhase:{value:.5},
  };
  return {header,fragment,uniforms,dispose(){bars.dispose();typeFine.dispose();typeBold.dispose()}};
}
