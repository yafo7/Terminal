import * as T from 'three';

// M-009 carries one glass face and a packed atlas. Its middle strip is the
// Blender proof. Remap only the four digit cells to glyphs in the other strips.
export function radioLED(mesh:T.Mesh,room:boolean,nightMode={value:0}){
  const atlas=(mesh.material as T.MeshStandardMaterial).emissiveMap;
  if(!atlas)throw Error('电子钟缺少数字纹理');
  const digits=new T.Vector4();
  const material=new T.MeshBasicMaterial({map:atlas,toneMapped:false});
  material.customProgramCacheKey=()=>room?'room-radio':'library-radio';
  material.onBeforeCompile=shader=>{
    shader.uniforms.digits={value:digits};
    shader.uniforms.nightMode=nightMode;
    shader.fragmentShader='uniform float nightMode; uniform vec4 digits;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      float cell=p.x-(p.x<.5?.06:.54);
      if(cell>=0.&&cell<.4){
        float digit=p.x<.5?(cell<.2?digits.x:digits.y):(cell<.2?digits.z:digits.w);
        p.x=mod(cell,.2)+.2*mod(digit,5.);
        p.y+=(digit<5.?-1.:1.)/3.;
      }
      // Keep the mip level continuous across digit boundaries.
      float red=textureGrad(map,p,dFdx(vMapUv),dFdy(vMapUv)).r;
      // The unlit glass loses the desk reflection. The LEDs have their
      // own supply and only need a modest exposure adjustment in the dark.
      diffuseColor.rgb=vec3(.055,.001,.002)*mix(1.,.09,nightMode)
                       +vec3(1.97,.061,.018)*red*mix(1.,.67,nightMode);
    `);
    // The room compositor reserves alpha for the CRT scanline mask.
    if(room)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.a=0.;');
  };
  mesh.material=material;
  let previous=-1;
  function display(seconds:number){
    if(seconds===previous)return false;
    previous=seconds;
    const minutes=Math.floor(seconds/60);
    digits.set(Math.floor(minutes/10),minutes%10,Math.floor(seconds%60/10),seconds%10);
    return true;
  }
  const initial=Number(mesh.userData.seconds);
  display(initial);
  return {initial,display};
}
