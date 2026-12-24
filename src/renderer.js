import * as THREE from "three";
// Filmic curve plus a light grade (saturation and contrast) in the same step,
// so the look costs nothing extra on weak graphics chips.
THREE.ShaderChunk.tonemapping_pars_fragment =
  THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = ACESFilmicToneMapping( color );
      float l = dot( c, vec3( .2126, .7152, .0722 ) );
      c = max( mix( vec3( l ), c, 1.16 ), 0. );
      c = mix( c, c * c * ( 3. - 2. * c ), .28 );
      return c * mix( vec3( .97, 1., 1.05 ), vec3( 1.03, 1.005, .96 ), smoothstep( 0., .6, l ) );
    }`,
  );
// Throws when the browser has no WebGL 2.
export function createRenderer(canvas, tier) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: tier.msaa && !tier.post,
    powerPreference: "high-performance",
    stencil: false,
  });
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}
export function applyShadows(renderer, env, tier) {
  renderer.shadowMap.enabled = tier.shadow > 0;
  renderer.shadowMap.type = tier.pbr
    ? THREE.PCFSoftShadowMap
    : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = tier.pbr;
  env.shadows(tier.shadow);
}
