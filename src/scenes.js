// The world around the fair, the snow and the desert, and what floats over heads
// in the newer games: rings, arrows and the big radio of Statue!
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "../shared/courses.js";
import { music, WARN } from "../shared/statue.js";
import { uTime } from "./world.js";
const V = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3(1, 1, 1),
  M = new THREE.Matrix4(),
  C = new THREE.Color(),
  UP = new THREE.Vector3(0, 1, 0);
// Colour and a little light from above, baked in: one material for all of it.
export function paint(g, hex, bright = 1) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes))
    if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  C.set(hex);
  const n = g.attributes.normal,
    a = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const k = bright * (0.78 + 0.22 * n.getY(i) + 0.1 * n.getZ(i));
    a.set([C.r * k, C.g * k, C.b * k], i * 3);
  }
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
const box = (w, h, d, x, y, z, hex, k) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, k),
  tube = (r0, r1, h, x, y, z, hex, n = 12, k = 1) =>
    paint(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), hex, k),
  ball = (r, x, y, z, hex, k) =>
    paint(new THREE.SphereGeometry(r, 14, 10).translate(x, y, z), hex, k);

// Little lamps that run round in turns: position, colour, phase.
export function bulbs(list, size = 0.5) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      list.flatMap((b) => b.slice(0, 3)),
      3,
    ),
  );
  g.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(
      list.flatMap((b) => C.set(b[3]).toArray()),
      3,
    ),
  );
  g.setAttribute(
    "ph",
    new THREE.Float32BufferAttribute(
      list.map((b) => b[4] || 0),
      1,
    ),
  );
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime, uSize: { value: size * 1500 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color;attribute float ph;uniform float uTime,uSize;varying vec3 c;
    void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;
    float on=.45+.55*smoothstep(-.2,.7,sin(uTime*3.2-ph*6.2832));
    c=color*on;gl_PointSize=clamp(uSize/max(1.,-m.z),5.,120.);}`,
    fragmentShader: `varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;
    float k=smoothstep(.34,.12,d)+.42*pow(max(0.,1.-d),2.4);
    gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.3,.0,d)*.7)*k,1.);}`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 7;
  return o;
}
// Flakes or grains in a box that travels with the camera.
function drift(n, { size, color, fall, wind, alpha }) {
  const g = new THREE.BufferGeometry(),
    p = new Float32Array(n * 3),
    w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p.set([Math.random(), Math.random(), Math.random()], i * 3);
    w[i] = Math.random();
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("w", new THREE.BufferAttribute(w, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uC: { value: new THREE.Color(color) },
      uV: { value: new THREE.Vector3(wind[0], -fall, wind[1]) },
      uS: { value: size },
      uA: { value: alpha },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float w;uniform float uTime,uS;uniform vec3 uV;varying float a;
    void main(){vec3 b=vec3(36.,18.,36.);
    vec3 p=position*b+uV*uTime*(.7+.6*w)+vec3(sin(uTime*(.6+w)+w*40.),0.,cos(uTime*(.5+w)+w*30.))*.6;
    vec3 o=cameraPosition-b*.5;p=o+mod(p-o,b);
    vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;
    a=smoothstep(.6,2.5,-m.z)*smoothstep(18.,9.,-m.z);
    gl_PointSize=clamp(uS*(.5+w)*420./max(.6,-m.z),1.,26.);}`,
    fragmentShader: `varying float a;uniform vec3 uC;uniform float uA;void main(){
    float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(uC,uA*a*smoothstep(1.,.35,d));
    #include <colorspace_fragment>
    }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 8;
  return o;
}
const HUES = [0xff5a3c, 0xffc83d, 0x4fe0c4, 0xff7bd0, 0x7db4ff];

// Fair ------------------------------------------------------------------------
function wheel(R) {
  const hub = new THREE.Group(),
    frame = [],
    lights = [],
    n = 14;
  for (const z of [-1.1, 1.1]) {
    frame.push(
      paint(
        new THREE.TorusGeometry(R, 0.14, 8, 64).translate(0, 0, z),
        0xb9c4d0,
        0.4,
      ),
      paint(
        new THREE.TorusGeometry(R * 0.72, 0.09, 8, 56).translate(0, 0, z),
        0xb9c4d0,
        0.4,
      ),
    );
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      frame.push(
        paint(
          new THREE.CylinderGeometry(0.06, 0.06, R, 6)
            .translate(0, R / 2, 0)
            .rotateZ(a)
            .translate(0, 0, z),
          0xb9c4d0,
          0.34,
        ),
      );
    }
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2;
      lights.push([
        Math.sin(a) * R,
        Math.cos(a) * R,
        z * 1.15,
        HUES[i % 5],
        i / 7,
      ]);
    }
    for (let i = 0; i < n; i++)
      for (let k = 1; k < 6; k++) {
        const a = (i / n) * Math.PI * 2;
        lights.push([
          Math.sin(a) * R * k * 0.17,
          Math.cos(a) * R * k * 0.17,
          z * 1.15,
          HUES[(k + i) % 5],
          k / 5,
        ]);
      }
  }
  frame.push(
    paint(
      new THREE.CylinderGeometry(0.9, 0.9, 3, 20).rotateX(Math.PI / 2),
      0xd8342b,
      0.7,
    ),
  );
  const cabin = mergeGeometries([
    paint(
      new THREE.CylinderGeometry(0.85, 0.7, 0.9, 12).translate(0, -1.5, 0),
      0xffffff,
      0.8,
    ),
    paint(
      new THREE.ConeGeometry(1.05, 0.6, 12).translate(0, -0.15, 0),
      0xffffff,
      1,
    ),
    paint(
      new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6).translate(0, -0.8, 0.6),
      0xcccccc,
      0.7,
    ),
    paint(
      new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6).translate(0, -0.8, -0.6),
      0xcccccc,
      0.7,
    ),
  ]);
  return { hub, frame, lights, cabin, n, R };
}
function tent(x, z, w, hexes, turn) {
  const out = [],
    n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      step = (Math.PI * 2) / n;
    out.push(
      paint(
        new THREE.ConeGeometry(w, w * 0.8, 1, 1, true, a, step).translate(
          0,
          3 + w * 0.4,
          0,
        ),
        hexes[i % 2],
        0.95,
      ),
      paint(
        new THREE.CylinderGeometry(w, w, 0.5, 1, 1, true, a, step).translate(
          0,
          2.8,
          0,
        ),
        hexes[(i + 1) % 2],
        0.95,
      ),
    );
  }
  out.push(
    tube(w * 0.93, w * 0.93, 1, 0, 0.9, 0, hexes[0], 14, 0.55),
    tube(w * 0.95, w * 0.95, 0.12, 0, 1.45, 0, 0xf4e3c0, 14, 0.9),
    // The light inside.
    tube(w * 0.78, w * 0.78, 1.5, 0, 2.1, 0, 0xffc46a, 12, 1.25),
    tube(0.08, 0.08, 1.4, 0, 3.4 + w * 0.9, 0, 0xeeeeee),
    box(0.02, 0.4, 0.9, 0, 3.8 + w * 0.9, 0.45, hexes[0]),
    // On a raft.
    box(w * 2.5, 0.5, w * 2.5, 0, 0.15, 0, 0x5a4636, 0.6),
  );
  return out.map((g) => g.rotateY(turn).translate(x, 0.2, z));
}

// Desert ------------------------------------------------------------------------
function camel(hump = 0xb98652) {
  const legs = [];
  for (const [x, z] of [
    [-0.22, 0.62],
    [0.22, 0.55],
    [-0.22, -0.6],
    [0.22, -0.55],
  ])
    legs.push(tube(0.1, 0.07, 1.25, x, 0.62, z, hump, 8));
  return mergeGeometries([
    ...legs,
    paint(
      new THREE.SphereGeometry(0.5, 14, 10)
        .scale(0.85, 0.9, 1.75)
        .translate(0, 1.5, 0),
      hump,
    ),
    paint(
      new THREE.SphereGeometry(0.4, 12, 9)
        .scale(0.8, 1.1, 0.95)
        .translate(0, 2.05, -0.05),
      hump,
    ),
    paint(
      new THREE.CylinderGeometry(0.13, 0.2, 1.15, 10)
        .rotateX(0.75)
        .translate(0, 1.75, 1.15),
      hump,
    ),
    paint(
      new THREE.SphereGeometry(0.2, 10, 8)
        .scale(0.85, 0.9, 1.7)
        .translate(0, 2.25, 1.68),
      hump,
    ),
    // A blanket with tassels.
    paint(
      new THREE.SphereGeometry(0.53, 14, 8, 0, 6.3, 0, 1.5)
        .scale(0.9, 1.35, 0.9)
        .translate(0, 1.52, -0.05),
      0xc22f28,
    ),
    paint(
      new THREE.TorusGeometry(0.5, 0.05, 6, 20)
        .rotateX(Math.PI / 2)
        .scale(0.9, 1, 0.9)
        .translate(0, 1.55, -0.05),
      0xffc83d,
    ),
  ]);
}
function palm(r) {
  const out = [],
    h = 5 + r() * 2.5,
    lean = (r() - 0.5) * 1.4;
  for (let i = 0; i < 6; i++)
    out.push(
      tube(
        0.17 - i * 0.01,
        0.2 - i * 0.01,
        h / 6 + 0.05,
        lean * (i / 6) ** 2,
        (i + 0.5) * (h / 6),
        0,
        i % 2 ? 0x8d6a45 : 0x7c5b3a,
        8,
      ),
    );
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + r(),
      leaf = new THREE.PlaneGeometry(0.75, 3.1, 2, 5),
      p = leaf.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = (p.getY(k) + 1.55) / 3.1,
        w = Math.sin(Math.min(1, y * 1.1) * 3.1) * 0.9 + 0.1;
      p.setXYZ(
        k,
        p.getX(k) * w,
        0.55 * y - 1.9 * y * y - Math.abs(p.getX(k)) * 0.5,
        y * 2.7,
      );
    }
    leaf.computeVertexNormals();
    out.push(
      paint(
        leaf.rotateY(a).translate(lean, h, 0),
        i % 2 ? 0x5d8a3c : 0x4d7a35,
        1.05,
      ),
    );
  }
  return mergeGeometries(out);
}
function fort(w) {
  const out = [],
    wall = 0xdb9c62,
    light = 0xf2c48d,
    deep = 0x8d5531,
    dome = (x, y, z, r) => {
      out.push(
        paint(
          new THREE.SphereGeometry(r, 18, 10, 0, 6.3, 0, 1.6)
            .scale(1, 1.15, 1)
            .translate(x, y, z),
          light,
        ),
        tube(0.05, 0.1, r, x, y + r * 1.6, z, 0xe8b23a, 6),
        tube(r * 1.12, r * 1.12, 0.25, x, y, z, light, 18),
      );
    },
    kiosk = (x, y, z, r) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        out.push(
          tube(
            0.13,
            0.13,
            2,
            x + Math.sin(a) * r * 0.85,
            y + 1,
            z + Math.cos(a) * r * 0.85,
            light,
            6,
          ),
        );
      }
      dome(x, y + 2.1, z, r);
    };
  out.push(box(w, 11, 4, 0, 5.5, 0, wall));
  for (let i = 0; i < w / 1.6; i++)
    out.push(box(1, 1, 4.2, -w / 2 + 0.8 + i * 1.6, 11.4, 0, light));
  for (const s of [-1, -0.36, 0.36, 1]) {
    const x = (s * w) / 2;
    out.push(
      tube(3, 3.6, 15, x, 7.5, 0.6, wall, 14),
      tube(3.4, 3.1, 1, x, 14.8, 0.6, light, 14),
    );
    kiosk(x, 15.3, 0.6, 2.3);
  }
  // The gate, and rows of windows.
  out.push(
    box(6, 8, 0.6, 0, 4, 2.2, light),
    box(4, 5.4, 0.8, 0, 2.7, 2.3, deep),
    paint(
      new THREE.CylinderGeometry(2, 2, 0.8, 24)
        .rotateX(Math.PI / 2)
        .scale(1, 1.25, 1)
        .translate(0, 5.3, 2.3),
      deep,
    ),
  );
  for (let i = 0; i < w / 3; i++) {
    const x = -w / 2 + 1.5 + i * 3;
    if (Math.abs(x) < 4.5) continue;
    out.push(
      box(0.9, 1.5, 0.3, x, 7.6, 2, deep),
      box(1.3, 0.2, 0.7, x, 8.6, 2.2, light),
      box(0.9, 1.5, 0.3, x, 4, 2, deep),
    );
  }
  return mergeGeometries(out);
}
const snowman = () =>
  mergeGeometries([
    ball(0.75, 0, 0.6, 0, 0xb9c8d6),
    ball(0.54, 0, 1.55, 0, 0xb9c8d6),
    ball(0.36, 0, 2.25, 0, 0xb9c8d6),
    ball(0.045, -0.12, 2.34, 0.33, 0x22272b),
    ball(0.045, 0.12, 2.34, 0.33, 0x22272b),
    ball(0.05, 0, 1.75, 0.53, 0x22272b),
    ball(0.05, 0, 1.45, 0.54, 0x22272b),
    paint(
      new THREE.ConeGeometry(0.06, 0.4, 8)
        .rotateX(Math.PI / 2)
        .translate(0, 2.24, 0.52),
      0xf08a2c,
    ),
    paint(
      new THREE.TorusGeometry(0.34, 0.1, 8, 18)
        .rotateX(Math.PI / 2)
        .translate(0, 1.98, 0),
      0xd8342b,
    ),
    box(0.16, 0.6, 0.08, 0.22, 1.7, 0.48, 0xd8342b),
    tube(0.25, 0.27, 0.36, 0, 2.7, 0, 0x2b3035),
    tube(0.42, 0.42, 0.05, 0, 2.54, 0, 0x2b3035),
  ]);

// The big radio ------------------------------------------------------------------
function radio() {
  const W = 9,
    H = 5,
    cone = (x) => [
      paint(
        new THREE.TorusGeometry(1.5, 0.16, 10, 36).translate(x, H / 2, 1.05),
        0xe8c46a,
      ),
      paint(
        new THREE.CylinderGeometry(1.42, 1.42, 0.1, 30)
          .rotateX(Math.PI / 2)
          .translate(x, H / 2, 1),
        0x2b2f33,
      ),
    ];
  return mergeGeometries([
    box(W, H, 2, 0, H / 2, 0, 0xa8492c),
    box(W + 0.3, 0.3, 2.3, 0, 0.1, 0, 0xe8c46a),
    box(W + 0.3, 0.3, 2.3, 0, H, 0, 0xe8c46a),
    ...cone(-2.7),
    ...cone(2.7),
    box(1.5, 1, 0.1, 0, H / 2 + 0.9, 1.02, 0xf7e9c4, 1.2),
    box(0.05, 0.8, 0.12, 0.2, H / 2 + 0.9, 1.06, 0xd8342b),
    tube(0.06, 0.06, 4, 3.6, H + 2, -0.4, 0xd9dee2),
    ball(0.16, 3.6, H + 4, -0.4, 0xd8342b),
    ...[-0.45, 0.45].map((x) =>
      paint(
        new THREE.CylinderGeometry(0.28, 0.28, 0.25, 20)
          .rotateX(Math.PI / 2)
          .translate(x, H / 2 - 0.6, 1.1),
        0xf3e6cb,
      ),
    ),
    box(11, 0.6, 4, 0, -0.35, 0, 0x5a4636),
  ]);
}

export class Scenes {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.solid = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.day = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.turning = [];
    this.marks = [
      new THREE.InstancedMesh(
        new THREE.RingGeometry(0.58, 0.78, 34).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          toneMapped: false,
        }),
        12,
      ),
      new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.17, 0.34, 4).rotateX(Math.PI),
        new THREE.MeshBasicMaterial({ toneMapped: false }),
        12,
      ),
    ];
    for (const o of this.marks) {
      o.count = 0;
      o.frustumCulled = false;
      // Allocated now, or the first colours would need another shader.
      o.setColorAt(0, C.set(0xffffff));
      scene.add(o);
    }
  }
  clear() {
    this.group.traverse((o) => {
      if (o === this.group) return;
      o.geometry?.dispose();
      if (o.isPoints) o.material.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.group.clear();
    this.turning = [];
    this.lamp = this.cones = null;
    this.course = null;
    for (const o of this.marks) o.count = 0;
  }
  // ground(x, z): height of the hills.
  build(course, tier, ground) {
    this.clear();
    this.course = course;
    this.next = 2;
    const r = rng(course.seed + 41),
      rich = tier.pbr ? 1 : tier.shadow ? 0.7 : 0.4;
    if (course.scene) this[course.scene](course, r, rich, ground);
    const at = course.props.find((p) => p.model === "radio");
    if (at) this.radio(at.p);
  }
  put(gs, mat = this.day, shadow = false) {
    const o = new THREE.Mesh(Array.isArray(gs) ? mergeGeometries(gs) : gs, mat);
    o.castShadow = shadow;
    this.group.add(o);
    return o;
  }
  many(g, list, mat = this.day) {
    const o = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach(([x, y, z, k = 1, turn = 0], i) =>
      o.setMatrixAt(
        i,
        M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.setScalar(k)),
      ),
    );
    S.setScalar(1);
    o.frustumCulled = false;
    this.group.add(o);
    return o;
  }
  fair(course, r, rich) {
    const end = course.endZ,
      still = [],
      lights = [];
    // Two big wheels, one early and one near the finish.
    for (const [x, z, R, way] of [
      [-29, end * 0.36, 13, 1],
      [30, end * 0.86, 15, -1],
    ]) {
      const w = wheel(R),
        y = R + 3.4;
      w.hub.position.set(x, y, z);
      w.hub.add(new THREE.Mesh(mergeGeometries(w.frame), this.solid));
      w.hub.add(bulbs(w.lights, 0.62));
      this.group.add(w.hub);
      const cabins = new THREE.InstancedMesh(w.cabin, this.solid, w.n);
      cabins.frustumCulled = false;
      for (let i = 0; i < w.n; i++) cabins.setColorAt(i, C.set(HUES[i % 5]));
      this.group.add(cabins);
      this.turning.push({ kind: "wheel", w, cabins, x, y, z, v: 0.13 * way });
      for (const s of [-1, 1])
        for (const d of [-2, 2])
          still.push(
            paint(
              new THREE.CylinderGeometry(0.22, 0.32, y + 1.5, 8)
                .translate(0, -(y + 1.5) / 2, 0)
                .rotateZ(s * 0.32)
                .translate(x, y, z + d),
              0x9fb0c0,
              0.4,
            ),
          );
      still.push(box(R * 1.3, 1, 7, x, 0.2, z, 0x5a4636, 0.5));
    }
    // A ride of chairs on chains.
    const ride = new THREE.Group(),
      top = [],
      seats = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      top.push(
        paint(
          new THREE.ConeGeometry(5, 1.5, 1, 1, true, a, 0.53).translate(
            0,
            9.8,
            0,
          ),
          i % 2 ? 0xf7f1e4 : 0xd8342b,
          0.9,
        ),
        paint(
          new THREE.CylinderGeometry(5, 5, 0.6, 1, 1, true, a, 0.53).translate(
            0,
            8.8,
            0,
          ),
          i % 2 ? 0x1f8a8c : 0xffc83d,
          0.9,
        ),
      );
      const s = [Math.sin(a), Math.cos(a)];
      seats.push(
        paint(
          new THREE.CylinderGeometry(0.03, 0.03, 5, 4)
            .translate(0, -2.5, 0)
            .rotateX(-0.5)
            .translate(0, 8.6, 4.6)
            .rotateY(a),
          0xcfd6da,
          0.5,
        ),
        box(0.6, 0.12, 0.5, s[0] * 7, 4.2, s[1] * 7, HUES[i % 5]),
      );
      for (let k = 0; k < 3; k++) {
        const q = a + k * 0.175;
        lights.push([
          20.5 * 0 + Math.sin(q) * 5.05,
          8.6,
          Math.cos(q) * 5.05,
          HUES[k + 1],
          (i * 3 + k) / 9,
        ]);
      }
    }
    ride.add(new THREE.Mesh(mergeGeometries([...top, ...seats]), this.solid));
    ride.add(bulbs(lights.splice(0), 0.5));
    ride.position.set(27, 0.4, end * 0.3);
    this.group.add(ride);
    this.turning.push({ kind: "spin", o: ride, v: 0.7 });
    still.push(
      tube(0.9, 1.2, 9, 27, 4.8, end * 0.3, 0xe8c46a, 14, 0.7),
      box(12, 0.8, 12, 27, 0.1, end * 0.3, 0x5a4636, 0.5),
    );
    // Tents along both sides, with chains of lamps from roof to roof.
    for (const s of [-1, 1]) {
      let was = null;
      for (let z = -22; z > end + 10; z -= 13 + r() * 5) {
        const x = s * (21.5 + r() * 2.5),
          w = 2.6 + r() * 0.9;
        if (Math.hypot(x - 27, z - end * 0.3) < 11) continue;
        still.push(
          ...tent(
            x,
            z,
            w,
            [
              [0xd8342b, 0xf7f1e4],
              [0x1f8a8c, 0xf7f1e4],
              [0xe0a81c, 0x7a4fa3],
            ][Math.floor(r() * 3)],
            r() * 3,
          ),
        );
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          lights.push([
            x + Math.sin(a) * w,
            3,
            z + Math.cos(a) * w,
            HUES[i % 5],
            i / 10,
          ]);
        }
        const top = [x, 3.4 + w * 0.9, z];
        if (was)
          for (let i = 1; i < 12; i++) {
            const k = i / 12;
            lights.push([
              was[0] + (top[0] - was[0]) * k,
              was[1] + (top[1] - was[1]) * k - Math.sin(k * Math.PI) * 1.4,
              was[2] + (top[2] - was[2]) * k,
              HUES[i % 5],
              i / 6,
            ]);
          }
        was = top;
      }
    }
    // And over the course itself.
    for (let z = -18; z > end + 4; z -= 12)
      for (let i = 0; i <= 18; i++) {
        const k = i / 18;
        lights.push([
          -12 + 24 * k,
          Math.max(course.topY, 2.4) + 8.2 - Math.sin(k * Math.PI) * 2,
          z - (i % 2) * 0.1,
          HUES[
            (i + Math.round(z)) % 5 < 0 ? 0 : (i + Math.abs(Math.round(z))) % 5
          ],
          k * 3,
        ]);
      }
    this.put(still, this.solid);
    this.group.add(bulbs(lights, 0.46));
    void rich;
  }
  snow(course, r, rich, ground) {
    this.group.add(
      drift(Math.round(1700 * rich), {
        size: 0.075,
        color: 0xffffff,
        fall: 1.5,
        wind: [0.7, 0.35],
        alpha: 0.9,
      }),
    );
    // Drift ice on the lake.
    const ice = [];
    for (let i = 0; i < 110 * rich; i++) {
      const s = r() < 0.5 ? -1 : 1;
      ice.push([
        s * (10 + r() * 24),
        -0.05,
        12 + (course.endZ - 30) * r(),
        0.7 + r() * r() * 3.4,
        r() * 6,
      ]);
    }
    const slab = mergeGeometries([
      paint(
        new THREE.CylinderGeometry(1, 0.9, 0.24, 8).scale(1.25, 1, 0.9),
        0xffffff,
      ),
      paint(
        new THREE.CylinderGeometry(0.98, 0.6, 0.5, 8)
          .scale(1.25, 1, 0.9)
          .translate(0, -0.3, 0),
        0x8ccbe2,
      ),
    ]);
    this.many(slab, ice);
    const men = [],
      y = course.topY;
    for (const s of [-1, 1])
      men.push([s * 5.8, y, course.endZ + 5, 0.95, -s * 0.5]);
    for (let i = 0; i < 16; i++) {
      const s = r() < 0.5 ? -1 : 1,
        x = s * (42 + r() * 14),
        z = course.endZ * r();
      if (ground(x, z) > 0.6) men.push([x, ground(x, z), z, 1.5, -s * 1.3]);
    }
    this.many(snowman(), men);
    // Huts with lit windows on the shore.
    const huts = [];
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1,
        x = s * (46 + r() * 16),
        z = ((i + 0.5) / 9) * course.endZ,
        h = ground(x, z);
      if (h > 0.8)
        huts.push([x, h - 0.3, z, 1.5, (-s * Math.PI) / 2 + (r() - 0.5) * 0.6]);
    }
    if (huts.length)
      this.many(
        mergeGeometries([
          box(4.4, 2.6, 3.4, 0, 1.3, 0, 0x7a4d2f),
          ...[-1, 1].map((s) =>
            paint(
              new THREE.BoxGeometry(3.1, 0.22, 4.2)
                .rotateZ(s * -0.7)
                .translate(s * 1.15, 3.3, 0),
              0xb4c5d4,
            ),
          ),
          paint(
            new THREE.CylinderGeometry(0.01, 2.4, 1.7, 4)
              .rotateY(Math.PI / 4)
              .scale(1, 1, 0.98)
              .translate(0, 3.3, 0),
            0x7a4d2f,
          ),
          box(0.8, 1, 0.1, -1.1, 1.5, 1.72, 0xffcf73, 1.6),
          box(0.8, 1, 0.1, 1.1, 1.5, 1.72, 0xffcf73, 1.6),
          box(0.9, 1.8, 0.1, 0, 0.9, 1.72, 0x4b2e1c),
          box(0.6, 1.4, 0.6, 1.3, 4, -0.7, 0x8c8f92),
        ]),
        huts,
      );
  }
  desert(course, r, rich, ground) {
    this.group.add(
      drift(Math.round(900 * rich), {
        size: 0.05,
        color: 0xf2c88c,
        fall: 0.25,
        wind: [4.2, 0.8],
        alpha: 0.55,
      }),
    );
    const end = course.endZ,
      shore = (i, n, near, wide) => {
        const s = i % 2 ? 1 : -1;
        return [s * (near + r() * wide), ((i + r()) / n) * (end - 20)];
      };
    const palms = [];
    for (let i = 0; i < 90 * rich; i++) {
      const [x, z] = shore(i, 90 * rich, 36, 22),
        y = ground(x, z);
      if (y > 0.5 && y < 9)
        palms.push([x, y - 0.2, z, 0.9 + r() * 0.6, r() * 6]);
    }
    if (palms.length) this.many(palm(r), palms);
    const herd = [];
    for (let i = 0; i < 26; i++) {
      const [x, z] = shore(i, 26, 38, 12),
        y = ground(x, z);
      if (y > 0.6 && y < 7) herd.push([x, y - 0.05, z, 1.5, r() * 6]);
    }
    if (herd.length) this.many(camel(), herd);
    // The fort behind the finish, and two watch towers' worth of it on the way.
    for (const [x, z, w, turn, k] of [
      [0, end - 58, 64, 0, 1.25],
      [-66, end * 0.45, 34, Math.PI / 2, 0.9],
      [68, end * 0.7, 34, -Math.PI / 2, 0.9],
    ]) {
      const o = this.put(fort(w));
      o.position.set(x, Math.max(0.5, ground(x, z)) - 2.5, z);
      o.rotation.y = turn;
      o.scale.setScalar(k);
    }
    // Kites.
    const shape = new THREE.Shape(
        [
          [0, 0.9],
          [0.75, 0.1],
          [0, -1],
          [-0.75, 0.1],
        ].map((p) => new THREE.Vector2(...p)),
      ),
      kites = new THREE.InstancedMesh(
        paint(new THREE.ShapeGeometry(shape), 0xffffff, 1.2),
        this.solid,
        14,
      );
    kites.frustumCulled = false;
    const list = Array.from({ length: 14 }, (_, i) => {
      kites.setColorAt(i, C.set(HUES[i % 5]));
      return [
        (r() - 0.5) * 60,
        16 + r() * 14,
        end * r() - 10,
        r() * 6,
        1.2 + r(),
      ];
    });
    this.group.add(kites);
    this.turning.push({ kind: "kites", o: kites, list });
  }
  radio([x, y, z]) {
    const o = this.put(radio(), this.day, true);
    o.position.set(x, y + 0.7, z);
    this.cones = [-2.7, 2.7].map((q) => {
      const c = new THREE.Mesh(
        paint(
          new THREE.ConeGeometry(1.3, 0.7, 30, 1, true).rotateX(-Math.PI / 2),
          0x59636b,
        ),
        this.day,
      );
      c.position.set(x + q, y + 3.2, z + 1.2);
      this.group.add(c);
      return c;
    });
    this.lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 24, 16),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
    );
    this.lamp.position.set(x, y + 6.8, z);
    this.group.add(this.lamp);
  }
  // bodies: who is marked, [{x, y, z, hex, arrow}]
  update(dt, tick, fx, marked = []) {
    const now = uTime.value;
    for (const t of this.turning) {
      if (t.kind === "spin") t.o.rotation.y += dt * t.v;
      else if (t.kind === "wheel") {
        t.w.hub.rotation.z += dt * t.v;
        for (let i = 0; i < t.w.n; i++) {
          const a = (i / t.w.n) * Math.PI * 2 - t.w.hub.rotation.z;
          t.cabins.setMatrixAt(
            i,
            M.makeRotationZ(Math.sin(now * 1.1 + i) * 0.07).setPosition(
              t.x + Math.sin(a) * t.w.R,
              t.y + Math.cos(a) * t.w.R,
              t.z,
            ),
          );
        }
        t.cabins.instanceMatrix.needsUpdate = true;
      } else {
        t.list.forEach(([x, y, z, ph, k], i) =>
          t.o.setMatrixAt(
            i,
            M.compose(
              V.set(
                x + Math.sin(now * 0.7 + ph) * 3,
                y + Math.sin(now * 1.1 + ph * 2) * 1.4,
                z,
              ),
              Q.setFromAxisAngle(
                V.set(0, 0, 1),
                Math.sin(now * 1.6 + ph) * 0.45,
              ).clone(),
              S.setScalar(k),
            ).setPosition(
              x + Math.sin(now * 0.7 + ph) * 3,
              y + Math.sin(now * 1.1 + ph * 2) * 1.4,
              z,
            ),
          ),
        );
        S.setScalar(1);
        t.o.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.course?.scene === "fair" && (this.next -= dt) < 0) {
      this.next = 2.5 + Math.random() * 4;
      fx.firework(
        (Math.random() - 0.5) * 60,
        26 + Math.random() * 12,
        this.course.endZ * Math.random() - 25,
        1.5,
      );
    }
    if (this.lamp && this.course.music) {
      const m = music(this.course, Math.max(0, tick)),
        soon = m.on && m.next - tick < WARN;
      this.lamp.material.color.set(
        tick < 0 ? 0x8a9298 : !m.on ? 0xff2d1f : soon ? 0xffc21f : 0x3bff7a,
      );
      this.lamp.scale.setScalar(
        1 + (soon || !m.on ? 0.12 * Math.sin(now * 18) : 0),
      );
      const beat = m.on ? Math.max(0, Math.sin(now * 13)) : 0;
      for (const c of this.cones) c.scale.set(1, 1, 1 + beat * 0.5);
    }
    const n = Math.min(12, marked.length),
      [rings, arrows] = this.marks;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const b = marked[i];
      C.set(b.hex);
      const p = 1 + 0.08 * Math.sin(now * 7 + i);
      rings.setMatrixAt(
        i,
        M.makeScale(p, 1, p).setPosition(b.x, b.y + 0.05, b.z),
      );
      rings.setColorAt(i, C);
      if (!b.arrow) continue;
      arrows.setMatrixAt(
        k,
        M.makeRotationY(now * 2.4).setPosition(
          b.x,
          b.y + 2.5 + 0.08 * Math.sin(now * 5 + i),
          b.z,
        ),
      );
      arrows.setColorAt(k++, C);
    }
    rings.count = n;
    arrows.count = k;
    for (const o of this.marks) {
      o.instanceMatrix.needsUpdate = true;
      o.instanceColor.needsUpdate = true;
    }
  }
}
