// Both ages of the same print use the same paper coordinates, including
// the locations of edge damage, stains and foxing. Never seed this with time.
export const paperAge=`
      float fibreHash(vec2 q){
        vec3 x=fract(q.xyx*vec3(.1031,.103,.0973));
        x+=dot(x,x.yzx+19.19);
        return fract((x.x+x.y)*x.z);
      }
      float stain(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(fibreHash(i),fibreHash(i+vec2(1,0)),f.x),
                   mix(fibreHash(i+vec2(0,1)),fibreHash(i+vec2(1)),f.x),f.y);
      }
      vec3 weathered(vec3 color,vec2 p,float age,float grain){
        vec2 border=min(p,1.-p);
        // Weathering stays on the sheet, anchored to the original print UVs.
        vec2 paper=p*vec2(1.,1.5);
        float wash=stain(paper*6.4)*.57+stain(paper*19.)*.3+stain(paper*63.)*.13;
        float rim=1.-smoothstep(.0,.142,min(border.x,border.y*1.5)+.09*(wash-.5));
        float fox=smoothstep(.76,.95,stain(paper*92.))*(.18+rim*.72);
        float y=dot(color,vec3(.2126,.7152,.0722));
        vec3 faded=mix(color,vec3(y),.58)*vec3(.89,.693,.426)+vec3(.077,.042,.021);
        faded*=1.+(wash-.53)*.28-.28*rim-.48*fox+.06*(grain-.5);
        color=mix(color,faded,smoothstep(0.,1.,age*(1.26+.23*rim)+.33*(wash-1.)));
        return color;
      }
`;
