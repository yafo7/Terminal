import { playNow } from './play-clock.ts';
import { drawing, fitPicture, sizes } from './artwork.ts';
import { PUZZLE_CONFIG as puzzle } from './puzzleConfig.ts';

// The image travels, the print on its reverse is only visible on this stage.
// Do not bake either the age or the code into the shared image.
export function tracingPrint(replace:(image?:HTMLCanvasElement)=>void){
  let name:string|undefined,source:HTMLCanvasElement|undefined;
  let sheet:HTMLCanvasElement|undefined;
  const aged={value:0},exposure={value:0};
  let since:number|undefined;
  function sync(file:string|undefined,reveal:boolean,original?:HTMLCanvasElement,now=playNow()){
    const bitmap=file?drawing(file):original;
    const dream=file===puzzle.dreamPaintingFile;
    if(!dream||!reveal)since=undefined;
    else since??=now;
    // Let the hidden ink come up after selection even if the board was
    // already lit while choosing a file. Cut it immediately on removal.
    const t=since===undefined?0:Math.min(1,Math.max(0,now-since)/1950);
    const show=t*t*(3-2*t);
    const changed=exposure.value!==show;
    exposure.value=show;
    aged.value=Number(dream);
    if(name===file&&source===bitmap)return changed;
    name=file;source=bitmap;
    if(!file){replace(original);return true}
    if(!sheet){
      sheet=document.createElement('canvas');
      [sheet.width,sheet.height]=sizes.tracing;
    }
    const {width,height}=sheet;
    const ctx=sheet.getContext('2d',{alpha:false})!;
    ctx.fillStyle='#ede6d7';
    ctx.fillRect(0,0,width,height);
    if(bitmap)ctx.drawImage(bitmap,...fitPicture(bitmap.width,bitmap.height,width,height));
    replace(sheet);
    return true;
  }
  return Object.assign(sync,{aged,exposure,width:{value:Number(puzzle.printWidth)},density:{value:Number(puzzle.printDensity)},
    smallDensity:{value:Number(puzzle.printSmallDensity)},
    registration:{value:[...puzzle.printRegistration] as number[]}});
}

// Keep the registration square physically square on the 3:4 board. Pigment
// density changes under transmitted light, preserving the drawing and fibres
// in the four-module margin as well as in the finder patterns.
export const reverseInk=`
  if (agedPrint>.5) {
    vec2 p=(vMapUv-.5)*vec2(1.125,1.)+.5;
    vec2 paper=p*vec2(1.,1.5);
    float grain=fibreHash(floor(paper*360.));
    vec3 stock=weathered(diffuseColor.rgb,p,1.,grain);
    float wash=stain(paper*19.)-.5;
    float pulp=stain(paper*92.)-.5;
    float line=stain(paper*vec2(47.,410.))-.5;
    vec2 q=(vMapUv-printRegistration.xy)*vec2(1.,1.3333333)/printWidth+.5;
    vec2 edge=min(q,1.-q);
    float inside=smoothstep(-.055,.136,min(edge.x,edge.y)+.045*wash+.055*line);
    float ink=1.-texture2D(reverseMask,q+vec2(pulp+line,grain-.5)*.0007).r;
    float reveal=smoothstep(.12,.98,boardPower)*reverseLight;
    vec3 front=stock*(.66+.16*line+.09*pulp);
    // Register the faint relief around the local tone of the print. Limit
    // luminance excursions in the paper while letting its colours run through.
    vec3 colour=sqrt(front);
    float value=dot(colour,vec3(.2126,.7152,.0722));
    float base=printRegistration.z;
    float etch=.002*wash+.003*pulp+.005*line+.004*(grain-.5);
    float tint=clamp((value-base)*.048,-.004,.004);
    // Preserve the original colour edges and let the drawing break through
    // along the irregular outline of the unprinted margin.
    float abrasion=smoothstep(-.025,.111,min(edge.x,edge.y)+.016*line);
    vec3 chroma=colour-value;
    vec3 relief=base+tint+etch+chroma;
    relief+=clamp(value-base,-.15,.15)*.53*(1.-abrasion);
    vec2 dotCell=floor(gl_FragCoord.xy);
    float pressed=1.-step(.5,mod(dotCell.x+3.*dotCell.y,11.));
    // Compensate only when a module of this 29-cell print drops below
    // three screen pixels. Never resize the print or move the camera.
    float undersampled=smoothstep(1./89.,1./83.,length(dFdx(q)));
    float density=mix(printDensity,printSmallDensity,undersampled);
    relief+=(density+.13*pressed)*(.49-ink);
    diffuseColor.rgb=mix(front,relief*relief,inside*reveal);
  }
`;
