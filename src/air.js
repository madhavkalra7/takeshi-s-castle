// What hangs in the air on a clear day: light around the sun, haze that glows in
// its direction, and a few birds.
import * as THREE from "three";
export const uSunDir = { value: new THREE.Vector3(0, 1, 0) },
  // Colour, and how strong the haze glows; 0 at night and in the rain.
  uSunGlow = { value: new THREE.Vector4(1, 1, 1, 0) };
// Fog that takes on the colour of the sun when one looks towards it.
export const HAZE = `uniform vec3 uSunDir;uniform vec4 uSunGlow;
vec3 haze(vec3 fog,vec3 way){float k=max(dot(normalize(way),uSunDir),0.);
return mix(fog,uSunGlow.rgb,uSunGlow.w*(.5*pow(k,5.)+.35*pow(k,24.)));}`;
export const foggy = (way) =>
  THREE.ShaderChunk.fog_fragment.replace(
    /fogColor/g,
    `haze( fogColor, ${way} )`,
  );
export function shine(uniforms) {
  Object.assign(uniforms, { uSunDir, uSunGlow });
}
export class Air {
  constructor(scene, uTime) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.sun = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: { uSunDir, uSunGlow },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        vertexShader: `uniform vec3 uSunDir;varying vec2 p;void main(){p=uv*2.-1.;
        vec4 c=projectionMatrix*vec4(mat3(viewMatrix)*uSunDir*100.,1.);
        gl_Position=c+vec4(position.xy*2.*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*62.,0.,0.);
        gl_Position.z=gl_Position.w*.99995;}`,
        fragmentShader: `uniform vec4 uSunGlow;varying vec2 p;void main(){float d=length(p);
        float k=.5*pow(max(0.,1.-d),3.)+.9*pow(max(0.,1.-d*3.2),2.6);
        // Faint rays.
        float a=atan(p.y,p.x);k*=.88+.12*sin(a*9.+1.)*sin(a*5.);
        gl_FragColor=vec4(uSunGlow.rgb*k*uSunGlow.w*1.15,1.);}`,
      }),
    );
    this.sun.frustumCulled = false;
    this.sun.renderOrder = 9;
    // Birds: two wings that beat, round and round in loose circles.
    const wing = new THREE.BufferGeometry();
    wing.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          0, 0, 0.3, 0, 0, -0.35, -1.2, 0, -0.15, 0, 0, 0.3, 1.2, 0, -0.15, 0,
          0, -0.35,
        ],
        3,
      ),
    );
    const n = 26,
      way = new Float32Array(n * 4);
    for (let i = 0; i < n; i++)
      way.set(
        [
          (i % 3) * 2.1 + Math.random() * 0.7,
          26 + (i % 3) * 14 + Math.random() * 7,
          17 + (i % 3) * 6 + Math.random() * 4,
          Math.random() * 6,
        ],
        i * 4,
      );
    wing.setAttribute("way", new THREE.InstancedBufferAttribute(way, 4));
    this.birds = new THREE.InstancedMesh(
      wing,
      new THREE.ShaderMaterial({
        uniforms: { uTime, uAt: { value: 0 } },
        side: THREE.DoubleSide,
        vertexShader: `attribute vec4 way;uniform float uTime,uAt;void main(){
        float a=way.x+uTime*(.11+.02*sin(way.w));
        float beat=sin(uTime*(7.+way.w*.4)+way.w)*smoothstep(-.4,.5,sin(uTime*.6+way.w));
        vec3 p=position*.75;p.y+=abs(p.x)*beat*.75;
        float c=cos(a),s=sin(a);
        p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);
        vec3 w=vec3(cos(a)*way.y,way.z+sin(uTime*.4+way.w)*1.5,-sin(a)*way.y+uAt);
        gl_Position=projectionMatrix*viewMatrix*vec4(w+p,1.);}`,
        fragmentShader: "void main(){gl_FragColor=vec4(.07,.08,.1,1.);}",
      }),
      n,
    );
    this.birds.frustumCulled = false;
    scene.add(this.sun, this.birds);
  }
  // dir, colour: of the sun in the picture of the sky.
  set(dir, color, clear, mid) {
    uSunDir.value.copy(dir);
    const c = new THREE.Color(color);
    uSunGlow.value.set(c.r, c.g, c.b, clear ? 1 : 0);
    this.sun.visible = this.birds.visible = clear;
    this.birds.material.uniforms.uAt.value = mid;
  }
}
