// Strings of pennants over the course: they make it a fair, and they move in
// the wind. One mesh, whatever the length of the course.
import * as THREE from "three";
import { uTime } from "./world.js";

const PALETTE = {
  default: [0xe8622a, 0xf6efe0, 0x1f9d94, 0xf2b632],
  barrels: [0x12a5a8, 0xffd23c, 0xff6f61, 0xf6efe0],
  springs: [0xf25f8a, 0x3aa8e0, 0xffd23c, 0xf6efe0],
  eggrun: [0xf4d35e, 0x7db46c, 0xf6efe0, 0xe98a5b],
  crossfire: [0xb23a2e, 0x2c2c30, 0xf6efe0, 0xc99a3a],
  longhaul: [0xd9a441, 0xf6efe0, 0xb23a2e, 0x274b6d],
};
// Strings as [x0, z0, x1, z1, y], and where a mast stands: [x, z, y].
export function stringPlan(course) {
  if (course.type === "football" || course.type === "tug")
    return { strings: [], masts: [] };
  const strings = [],
    masts = [];
  if (course.arena) {
    const n = 14,
      R = 20.5,
      y = course.topY + 6.2,
      at = (i) => [
        Math.sin((i / n) * Math.PI * 2) * R,
        Math.cos((i / n) * Math.PI * 2) * R,
      ];
    for (let i = 0; i < n; i++) {
      strings.push([...at(i), ...at(i + 1), y]);
      masts.push([...at(i), y]);
    }
    return { strings, masts };
  }
  // Nothing may stand where people, hazards or cannons are.
  const free = (x, z) =>
    !course.props.some((p) => Math.hypot(p.p[0] - x, p.p[2] - z) < 2.2) &&
    !course.parts.some((p) => {
      if (p.motion) return Math.hypot(p.p[0] - x, p.p[2] - z) < 3.5;
      const [w, , d] = p.s || [p.r, 0, p.r];
      return Math.abs(p.p[0] - x) < w + 0.5 && Math.abs(p.p[2] - z) < d + 0.5;
    });
  // The start has its gantry, and a name on it that people should read.
  for (const c of course.checkpoints.slice(1)) {
    const z = c.p[2] - 1.5,
      X = 8.6,
      y = c.p[1] + 6;
    if (!free(X, z) || !free(-X, z)) continue;
    strings.push([-X, z, X, z, y], [-X, z, X, z - 5, y], [X, z, -X, z - 5, y]);
    masts.push([X, z, y], [-X, z, y], [X, z - 5, y], [-X, z - 5, y]);
  }
  return { strings, masts };
}
export function bunting(course) {
  const { strings, masts } = stringPlan(course);
  if (!strings.length) return null;
  const dim = course.night ? 0.32 : course.wet ? 0.75 : 1,
    colours = (PALETTE[course.id] || PALETTE.default).map((c) =>
      new THREE.Color(c).multiplyScalar(dim),
    ),
    pos = [],
    col = [],
    sway = [];
  const point = ([x0, z0, x1, z1, y], k) => [
    x0 + (x1 - x0) * k,
    y - 1.1 * 4 * k * (1 - k),
    z0 + (z1 - z0) * k,
  ];
  strings.forEach((s, j) => {
    const long = Math.hypot(s[2] - s[0], s[3] - s[1]),
      n = Math.round(long / 0.62);
    for (let i = 0; i < n; i++) {
      const a = point(s, (i + 0.12) / n),
        b = point(s, (i + 0.88) / n),
        c = colours[(i + j) % colours.length];
      pos.push(...a, ...b, (a[0] + b[0]) / 2, a[1] - 0.62, (a[2] + b[2]) / 2);
      for (let v = 0; v < 3; v++)
        (col.push(c.r, c.g, c.b), sway.push(+(v > 1)));
      // The cord above it.
      const p = point(s, i / n),
        q = point(s, (i + 1) / n);
      pos.push(...p, ...q, q[0], q[1] - 0.03, q[2]);
      for (let v = 0; v < 3; v++) (col.push(0.12, 0.11, 0.1), sway.push(0));
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("aSway", new THREE.Float32BufferAttribute(sway, 1));
  geo.computeVertexNormals();
  const cloth = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  cloth.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aSway;uniform float uTime;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float w=uTime*3.1+position.x*.9+position.z*.7;
        transformed.z+=aSway*(.16+.15*sin(w));
        transformed.x+=aSway*.09*sin(w*1.7);
        transformed.y+=aSway*.05*sin(w);`,
      );
    // Thin cloth: it glows a little with the light behind it.
    s.fragmentShader = s.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.42;\n// Never in the face of the camera.\nif(vViewPosition.z<7.){vec2 g=floor(gl_FragCoord.xy);if(vViewPosition.z<4.+3.*fract(sin(dot(g,vec2(12.9,78.2)))*43758.5))discard;}",
    );
  };
  const g = new THREE.Group(),
    poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.05, 0.09, 1, 8).translate(0, -0.5, 0),
      new THREE.MeshLambertMaterial({
        color: new THREE.Color(0xe9e4d8).multiplyScalar(dim),
      }),
      masts.length,
    ),
    m = new THREE.Matrix4();
  masts.forEach(([x, z, y], i) =>
    poles.setMatrixAt(
      i,
      m.makeScale(1, y + 2.5, 1).setPosition(x, y + 0.15, z),
    ),
  );
  poles.frustumCulled = false;
  g.add(new THREE.Mesh(geo, cloth), poles);
  return g;
}
