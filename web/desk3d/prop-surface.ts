import type * as T from 'three';

// In the game render target alpha identifies the CRT. A standard opaque
// material writes 1 by default, so it would pick up the tube's scanline,
// grain and exposure every time an object switched to a moving material.
// The catalogue renders directly into a transparent canvas and needs real alpha.
export function propSurface<M extends T.Material>(material:M):M{
  const setup=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-physical';
  material.onBeforeCompile=(shader,renderer)=>{
    setup.call(material,shader,renderer);
    if(renderer.getRenderTarget())shader.fragmentShader=shader.fragmentShader.replace(
      '#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=0.;');
  };
  return material;
}
