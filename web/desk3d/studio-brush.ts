// The GLB uses the upper-left as (0, 0). A new pass always starts at the
// left edge. Use one shared timeline for the bristles and the dry brush foley.
export const brushRows=8;
export const brushCues=Array.from({length:brushRows},(_,i):[number,'paint'|'brush']=>
  [i/brushRows,i%2?'brush':'paint']);

// Evaluate only the current stroke. The same slightly wavy boundary is used
// on the two sides of a lift, so there is no pop when the next row starts.
export const brushShader=`
  float brushHash(float x) {
    vec2 p=fract(vec2(x,x+17.39)*vec2(.1031,.11369));
    p+=dot(p,p.yx+19.19);
    return fract((p.x+p.y)*p.x);
  }
  float brushBoundary(float row,float x) {
    return row+.063*sin(5.2*x+row*2.74)+.025*sin(x*23.7-row*3.1)
              +.012*sin(85.*x+row)+.023*(brushHash(floor(317.*x)+row*23.)-.5);
  }
  float brushMask(vec2 uv,float t) {
    if(t<=0.)return 0.;
    if(t>=1.)return 1.;
    const float count=${brushRows}.;
    float row=floor(t*count);
    float y=uv.y*count;
    float a=brushBoundary(row,uv.x), b=brushBoundary(row+1.,uv.x);
    float feather=max(.048,.68*fwidth(y));
    float oldInk=row<.5 ? 0. : 1.-smoothstep(a-feather,a+feather,y);
    float swath=row>count-1.5 ? 1. : 1.-smoothstep(b-feather,b+feather,y);
    // A rounded loaded tip, individual bristle lengths, and streaks that
    // fill in behind the advancing edge. No whole-picture fade at the end.
    float strand=uv.y*713.+row*31.3;
    float hair=brushHash(floor(strand));
    float tuft=brushHash(floor(strand*.16));
    float side=clamp((y-.5*(a+b))*1.9,-1.,1.);
    float phase=min(1.,fract(t*count)/.925);
    float travel=mix(phase,smoothstep(0.,1.,phase),.36);
    float front=mix(-.094,1.21,travel)-.061*side*side
                +.038*(tuft-.5)+.075*(hair-.5)+.011*sin(123.*uv.y+row);
    float wet=front-uv.x;
    float streak=mix(.51+.49*hair,1.,smoothstep(0.,.078,wet));
    float ink=smoothstep(-.012,.018,wet)*streak;
    return mix(oldInk,swath,ink);
  }
`;
