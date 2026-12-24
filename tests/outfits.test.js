import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CATALOG } from "../shared/catalog.js";
import { HATS, W, D, hatGeometry } from "../src/hats.js";

const triangles = (g) => g.index.count / 3;
test("every hat in the catalog can be built and stays light", () => {
  for (const { id } of CATALOG.hat) {
    if (id === "none") continue;
    const g = hatGeometry(id);
    for (const k of ["position", "normal", "uv", "color"])
      assert.ok(
        g.attributes[k].array.every(Number.isFinite),
        `${id} has a broken ${k}`,
      );
    assert.ok(triangles(g) <= 1600, `${id} has ${triangles(g)} triangles`);
  }
  assert.equal(Object.keys(HATS).length, CATALOG.hat.length - 1);
});

// Looks outwards from the middle of the hat band: the last thing in the way must be hat.
test("hair that is pressed under a hat stays under it", () => {
  const ray = new THREE.Ray(),
    hit = new THREE.Vector3(),
    [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (const [id, { hide }] of Object.entries(HATS)) {
    if (typeof hide !== "number" || !hide) continue;
    const g = hatGeometry(id),
      { index, attributes } = g;
    for (let up = 0.08; up < 1.57; up += 0.07)
      for (let turn = 0.05; turn < 6.28; turn += 0.26) {
        const x = Math.sin(turn) * Math.cos(up),
          y = Math.sin(up),
          z = Math.cos(turn) * Math.cos(up);
        ray.direction.set(x, y, z);
        // Where the pressed hair ends in this direction.
        let hair = 0;
        for (let t = 0; t < 16; t += 0.05) {
          const wide = Math.hypot(
            (x * t) / (W - 1.14 * Math.max(-1, Math.min(1, (z * t) / D))),
            (z * t) / D,
          );
          if (wide ** 2.4 + ((y * t) / hide) ** 2.4 < 1) hair = t;
        }
        let hat = 0;
        for (let i = 0; i < index.count; i += 3) {
          a.fromBufferAttribute(attributes.position, index.getX(i));
          b.fromBufferAttribute(attributes.position, index.getX(i + 1));
          c.fromBufferAttribute(attributes.position, index.getX(i + 2));
          if (ray.intersectTriangle(a, b, c, false, hit))
            hat = Math.max(hat, hit.length());
        }
        // Only a cap may be open, over its strap.
        if (!hat && id === "cap" && Math.abs(turn - Math.PI) < 0.5) continue;
        else
          assert.ok(
            hat > hair,
            `${id}: hair shows at ${turn.toFixed(2)}, ${up.toFixed(2)}: ${hat.toFixed(1)} < ${hair.toFixed(1)}`,
          );
      }
  }
});
