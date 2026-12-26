import * as T from 'three';

// Values come from the exported bay datums rather than a front photograph.
// This also lights newly exposed wood when the CRT or a drawer is moved.
export function shelfFinish(model:T.Object3D,receiver:T.Object3D){
  const cells:T.Object3D[]=[];
  const lights:T.Vector3[]=[];
  model.traverse(node=>{
    if(node.userData.clear_height)cells.push(node);
    if(node.userData.library_id==='M-081'||node.userData.library_id==='M-082'){
      lights.push(node.localToWorld(new T.Vector3(0,node.userData.library_id==='M-081'?.19:.20,0)));
    }
  });
  const rows=cells.filter(c=>c.userData.column===4).sort((a,b)=>b.userData.row-a.userData.row);
  const base=rows[0].getWorldPosition(new T.Vector3());
  const openings=rows.map(c=>{
    const y=c.getWorldPosition(new T.Vector3()).y;
    return new T.Vector2(y,y+c.userData.clear_height);
  });
  const pitch=cells.find(c=>c.userData.column===5)!.getWorldPosition(new T.Vector3()).z-base.z;
  const uniforms={bayBase:{value:base},pitchX:{value:pitch},openings:{value:openings},
    bulbs:{value:lights},tubeAt:{value:receiver.position}};
  return (mat:T.MeshStandardMaterial)=>{
    const book=!!mat.userData.binding;
    const paper=book&&/^Leaf /.test(mat.name);
    const cloth=book&&/^Buckram /.test(mat.name);
    const timber=/Library \/|walnut|aged wood/.test(mat.name);
    const shadeSilk=/Amber silk|Ivory silk/.test(mat.name);
    const glow=shadeSilk||/Hot filament/.test(mat.name);
    const lampMetal=/Stamped brass|Patinated bronze/.test(mat.name);
    const paint=/Gunmetal powder coat|Baked enamel|Lacquered steel|Stove enamel/.test(mat.name);
    const canvas=/Midnight blue buckram|Indigo \/ folded edge/.test(mat.name);
    const brass=!book&&!paint&&/gilt|brass|bronze|engraving|champagne|metal|zinc|nickel|steel|iron/i.test(mat.name);
    if(mat.map)mat.map.anisotropy=8;
    mat.customProgramCacheKey=()=>['shelf',book,paper,cloth,timber,glow,brass,paint,canvas,shadeSilk,lampMetal].join('-');
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      const vary='varying vec3 worldShelf; varying vec2 bindingUV;\n';
      shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        worldShelf=(modelMatrix*vec4(transformed,1.)).xyz;
        bindingUV=${book?'vec2(uv.x,1.-uv.y)':'vec2(0.)'};
      `);
      shader.fragmentShader=vary+`
        uniform vec3 bayBase,bulbs[2],tubeAt;
        uniform vec2 openings[8];
        uniform float pitchX;
        float speck(vec2 x){
          vec3 p=fract(x.xyx*vec3(.1031,.11369,.13787));
          p+=dot(p,p.yzx+19.19);
          return fract((p.x+p.y)*p.z);
        }
        float mottling(vec2 p){
          vec2 a=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(speck(a),speck(a+vec2(1,0)),f.x),
                     mix(speck(a+vec2(0,1)),speck(a+1.),f.x),f.y);
        }
        float ruling(float t){
          return cos(6.283185*t)*(1.-smoothstep(.18,.62,fwidth(t)));
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 p=worldShelf;
        vec3 n=inverseTransformDirection(normal,viewMatrix);
        vec3 v=normalize(cameraPosition-p);
        vec3 l=normalize(vec3(-.59,.69,-.82));
        float depth=smoothstep(-.075,.252,p.x-bayBase.x);
        float edge=abs(fract((p.z-bayBase.z)/pitchX+.5)-.5)*pitchX;
        float jamb=smoothstep(.249,.307,edge);
        float bottom=.2,top=.2;
        for(int r=0;r<8;r++){
          if(p.y>=openings[r].x-.002&&p.y<openings[r].y+.003){
            bottom=max(0.,p.y-openings[r].x);
            top=max(0.,openings[r].y-p.y);
          }
        }
        float facing=max(0.,-n.x);
        float nearWall=smoothstep(-.11,-.023,p.x-bayBase.x);
        float shade=(1.-.64*depth)*(1.-nearWall*.38*jamb);
        shade*=1.-nearWall*(.54*exp(-top*43.)+.52*exp(-bottom*130.));
        vec3 key=vec3(.91,1.17,1.33)*max(0.,dot(n,l));
        vec3 ambience=vec3(.076,.109,.142)+.044*n.y;
        float spec=pow(max(dot(n,normalize(l+v)),0.),${brass?'38.':'17.'});
        vec3 dye=diffuseColor.rgb;
        vec2 plane=vec2(p.z+p.x*.63,p.y-p.x*.83);
        float footprint=max(fwidth(plane.x),fwidth(plane.y));
        float grain=.5+(speck(floor(plane*1750.))-.5)*(1.-smoothstep(.00032,.00110,footprint));
        float polish=${brass?'.47':timber?'.064':'.033'};
        vec3 accents=vec3(.88,.94,1.)*polish*spec;
        ${book?`
          vec2 uvb=mod(bindingUV+.002,2.)-.002;
          float seed=floor((bindingUV.y+.002)*.5);
          float series=floor((bindingUV.x+.002)*.5);
          float edgeX=min(uvb.x,1.-uvb.x);
          float rim=min(edgeX,min(uvb.y,1.-uvb.y)*6.);
          shade*=.30+.70*smoothstep(.0,.105,rim);
          float crest=sin(clamp(uvb.x,0.,1.)*3.14159);
          shade*=.60+.48*crest;
          float sheen=exp(-96.*pow(abs(uvb.x-.27-v.z*.13),2.))*smoothstep(.025,.22,uvb.y);
          accents+=vec3(.051,.079,.098)*sheen*(.45+.55*grain)*facing;
          shade*=.64+.36*smoothstep(.0,.115,min(uvb.y,1.-uvb.y));
          dye*=.84+.24*speck(vec2(seed,series));
          ${paper?`
            float page=ruling(uvb.x*68.+mottling(plane*53.)*.32);
            dye*=.8+.125*page+.11*grain;
          `:cloth?`
            float weave=ruling(plane.x*1000.)*ruling(plane.y*1500.);
            float stain=mottling(plane*98.+seed);
            float rub=(1.-smoothstep(.004,.095,rim))*smoothstep(.27,.71,stain);
            dye*=.75+.30*stain+.18*grain+.084*weave;
            dye+=vec3(.128,.078,.037)*rub;
            // Foil lines, blind stamps and a fine crosshatch on the spines.
            vec2 at=abs(uvb-vec2(.5,.509));
            float border=abs(max(at.x-.329,(at.y-.31)*5.));
            float fillet=1.-smoothstep(.004,.014+fwidth(border),border);
            float diamond=abs(at.x+at.y*5.-.23);
            float stamp=1.-smoothstep(.009,.015+fwidth(diamond),diamond);
            float ring=abs(length(vec2(at.x,(uvb.y-.54)*6.))-.208);
            float emboss=1.-smoothstep(.012,.021+fwidth(ring),ring);
            float rib=min(abs(uvb.y-.112),abs(uvb.y-.895));
            float bevel=1.-smoothstep(.002,.005+fwidth(rib),rib);
            float thin=1.-smoothstep(.0,.008+fwidth(edgeX),abs(edgeX-.116));
            float foil=max(fillet*step(series,1.),stamp*step(6.,series));
            foil=max(foil,emboss*step(4.,series)*step(series,5.));
            float ink=max(foil,max(bevel,thin*step(.143,uvb.y)*step(uvb.y,.861)*step(4.,series)));
            float band=min(abs(uvb.y-.086),abs(uvb.y-.912));
            shade*=1.-.41*exp(-pow(abs(band-.009)*170.,2.));
            dye=mix(dye,vec3(.87,.54,.17),.65*ink*facing*(.57+.43*grain));
            accents*=.36+.7*rub;
            accents+=vec3(.36,.21,.063)*ink*facing*sheen*(.41+.56*stain);
          `:`
            dye*=.79+.28*grain;
          `}
        `:timber?`
          vec2 cut=abs(n.y)>.6?p.zx:abs(n.z)>.6?p.xy:p.zy;
          if(abs(n.z)>.6||jamb>.92&&abs(n.x)>.8)cut=cut.yx;
          float warp=mottling(cut*vec2(9.,23.));
          float grainLine=ruling(cut.y*390.+3.*warp);
          float sill=max(0.,n.y)*smoothstep(-.075,-.034,p.x-bayBase.x);
          shade*=1.-.61*sill;
          accents+=vec3(.038,.044,.041)*grainLine*.075;
          float ribbon=mottling(vec2(cut.x*5.,cut.y*179.+warp*3.));
          dye*=vec3(1.07,.96,.86)*(.71+.37*ribbon+.13*grain+.045*grainLine);
          shade*=1.-.61*depth;
          shade*=1.-.52*(1.-smoothstep(.0,.026,abs(p.x-bayBase.x+.015)))*max(n.y,0.);
        `:paint?`
          float pebbles=mottling(plane*845.);
          dye*=.74+.12*grain+.16*pebbles;
          float trim=1.-abs(dot(n,v));
          accents+=vec3(.029,.061,.083)*trim*trim;
          accents+=vec3(.011,.019,.025)*exp(-pow(abs(v.z+.27)*5.,2.))*facing;
        `:canvas?`
          float lint=mottling(plane*565.);
          float weave=ruling(plane.x*825.)*ruling(plane.y*1290.);
          dye*=.81+.22*lint+.16*grain+.17*weave;
        `:`
          dye*=.94+.12*grain;
        `}
        vec3 pools=vec3(0.);
        vec3 bounce=vec3(0.);
        for(int i=0;i<2;i++){
          vec3 ray=bulbs[i]-p;
          float dist=length(ray);
          // A shelf blocks the neighbouring lamp, even at a similar distance.
          float sameBay=1.-smoothstep(.274,.312,abs(bulbs[i].z-bayBase.z-round((p.z-bayBase.z)/pitchX)*pitchX));
          float sameRow=smoothstep(-.009,.014,bottom+ray.y)*smoothstep(-.009,.014,top-ray.y);
          float hot=sameBay*sameRow/(1.+56.*dist*dist);
          float lambert=.42+.58*max(0.,dot(n,normalize(ray)));
          float glint=pow(max(0.,dot(n,normalize(normalize(ray)+v))),20.);
          float skirt=.65+.58*smoothstep(.008,.083,ray.y);
          pools+=vec3(5.8,2.32,.62)*hot*lambert*skirt;
          bounce+=vec3(.245,.082,.014)*hot*lambert*skirt;
          ${timber?`
            // The brass foot blocks the light directly beneath it.
            float foot=1.-smoothstep(.056,.092,length(ray.xz));
            shade*=1.-.79*foot*sameBay*sameRow*step(.112,ray.y)*max(n.y,0.);
          `:''}
          accents+=vec3(1.,.53,.16)*hot*glint*polish*5.;
        }
        vec3 tube=p-tubeAt;
        pools+=vec3(.035,.34,.44)/(1.+29.*dot(tube,tube));
        bounce+=vec3(.002,.017,.026)*exp(-dot(tube,tube)*21.)*max(0.,-n.z);
        vec3 lit=(dye*(ambience+key+pools)+accents)*shade;
        lit+=bounce*(.10+.90*shade)*${paint?'.34':timber?'1.04':'.57'};
        lit+=min(vec3(.085),.063*outgoingLight)*shade;
        // Long cool reflections along the turned metal and glass edges.
        vec3 ref=reflect(-v,n);
        float strip=exp(-pow(20.*abs(ref.z+.44),2.));
        lit+=vec3(.38,.74,.9)*polish*strip*shade;
        ${brass?`
          float horizon=exp(-pow(abs(ref.y-.26)*7.,2.));
          float kick=exp(-pow(abs(ref.y+.37)*16.,2.));
          lit*=.61+.42*smoothstep(-.13,.15,ref.y);
          lit+=shade*(vec3(.45,.64,.71)*horizon+vec3(.55,.27,.105)*kick)
            *(.35+.5*grain)*(.34+.66*metalnessFactor);
        `:''}
        ${lampMetal?`
          // Catch the bottom edge of the shade and the cool shelf opening.
          float bounceStrip=exp(-pow(abs(ref.y-.49)*8.,2.));
          float sideStrip=exp(-pow(abs(ref.z+.68)*11.,2.));
          lit*=vec3(.72,.61,.48);
          lit+=vec3(1.14,.54,.126)*bounceStrip+vec3(.17,.29,.34)*sideStrip;
        `:''}
        ${shadeSilk?`
          float gap=min(abs(p.y-bulbs[0].y),abs(p.y-bulbs[1].y));
          float through=1.-smoothstep(.003,.05,gap);
          float silk=ruling(plane.x*1030.)*ruling(plane.y*1360.);
          lit=diffuseColor.rgb*vec3(1.3,.91,.58)*(.75+1.56*facing+.11*silk)
             +totalEmissiveRadiance*.32+vec3(1.15,.48,.094)*through;
        `:glow?'lit=diffuseColor.rgb*(.84+1.4*facing)+totalEmissiveRadiance*.41;':''}
        outgoingLight=lit/(.97+lit*.67);
        #include <opaque_fragment>
        gl_FragColor.a=0.;
      `);
    };
  };
}

