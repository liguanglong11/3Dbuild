/**
 * Camera check: the default framing must put the whole model in the frame and
 * use most of it. Uses the real workspace GLB bounds, the same fit function
 * the viewer calls, and the same view/projection composition.
 * Run with `node test/camera-check.mjs`.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGlbScene } from '../src/glb.js';
import { fitDistanceForBox, mat3NormalFromMat4, mat4LookAt, mat4Multiply, mat4Perspective } from '../src/math3d.js';

const here = dirname(fileURLToPath(import.meta.url));
const workspace = join(here, '..', '..', '..');
const FOV = (42 * Math.PI) / 180;
const YAW = Math.PI * 0.24;
const PITCH = Math.PI * 0.22;

const files = ['新项目/out/B02_建筑.glb', '新项目/out/改造后.glb', '新项目/out/model_aligned_mat.glb'];
let failed = 0;

for (const relative of files) {
  const absolute = join(workspace, relative);
  if (!existsSync(absolute)) {
    console.log(`skip (missing): ${relative}`);
    continue;
  }
  const bytes = readFileSync(absolute);
  const scene = buildGlbScene(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const bounds = scene.bounds;
  const problems = [];
  for (const aspect of [1.8, 1.0, 0.62]) {
    const distance = fitDistanceForBox(bounds, YAW, PITCH, FOV, aspect);
    const cosPitch = Math.cos(PITCH);
    const eye = [
      bounds.center[0] + distance * cosPitch * Math.sin(YAW),
      bounds.center[1] + distance * Math.sin(PITCH),
      bounds.center[2] + distance * cosPitch * Math.cos(YAW),
    ];
    const near = Math.max(distance * 0.01, 1e-4);
    const far = distance * 6 + bounds.radius * 8;
    const projection = new Float32Array(16);
    const view = new Float32Array(16);
    const mvp = new Float32Array(16);
    mat4Perspective(projection, FOV, aspect, near, far);
    mat4LookAt(view, eye, bounds.center, [0, 1, 0]);
    mat4Multiply(mvp, projection, view);
    let maxAbsX = 0;
    let maxAbsY = 0;
    const corners = [];
    for (const x of [bounds.min[0], bounds.max[0]]) {
      for (const y of [bounds.min[1], bounds.max[1]]) {
        for (const z of [bounds.min[2], bounds.max[2]]) corners.push([x, y, z]);
      }
    }
    for (const corner of corners) {
      const w = mvp[3] * corner[0] + mvp[7] * corner[1] + mvp[11] * corner[2] + mvp[15];
      const cx = mvp[0] * corner[0] + mvp[4] * corner[1] + mvp[8] * corner[2] + mvp[12];
      const cy = mvp[1] * corner[0] + mvp[5] * corner[1] + mvp[9] * corner[2] + mvp[13];
      if (!(w > 0)) {
        problems.push(`aspect ${aspect}: corner behind the camera`);
        continue;
      }
      maxAbsX = Math.max(maxAbsX, Math.abs(cx / w));
      maxAbsY = Math.max(maxAbsY, Math.abs(cy / w));
    }
    if (maxAbsX > 1) problems.push(`aspect ${aspect}: box overflows horizontally (${maxAbsX.toFixed(2)})`);
    if (maxAbsY > 1) problems.push(`aspect ${aspect}: box overflows vertically (${maxAbsY.toFixed(2)})`);
    if (Math.max(maxAbsX, maxAbsY) < 0.5) {
      problems.push(`aspect ${aspect}: the model only fills ${(Math.max(maxAbsX, maxAbsY) * 100).toFixed(0)}% of the frame`);
    }
    console.log(`  ${relative} aspect ${aspect}: distance ${distance.toFixed(1)}, fill x=${maxAbsX.toFixed(2)} y=${maxAbsY.toFixed(2)}`);
  }
  if (problems.length > 0) {
    failed += 1;
    console.log(`FAIL ${relative}:\n- ${problems.join('\n- ')}`);
  }
}

// A tiny or degenerate box must still produce a usable distance.
const degenerate = fitDistanceForBox(
  { center: [0, 0, 0], min: [-0.001, -0.001, -0.001], max: [0.001, 0.001, 0.001] },
  YAW, PITCH, FOV, 1.5,
);
if (!(degenerate > 0) || !Number.isFinite(degenerate)) {
  failed += 1;
  console.log(`FAIL degenerate box produced distance ${degenerate}`);
}

// The normal matrix must invert a non-uniform scale instead of reusing it.
const scaled = new Float32Array([2, 0, 0, 0, 0, 4, 0, 0, 0, 0, 8, 0, 0, 0, 0, 1]);
const normal = new Float32Array(9);
mat3NormalFromMat4(normal, scaled);
const expected = [0.5, 0, 0, 0, 0.25, 0, 0, 0, 0.125];
for (let i = 0; i < 9; i += 1) {
  if (Math.abs(normal[i] - expected[i]) > 1e-6) {
    failed += 1;
    console.log(`FAIL normal matrix entry ${i}: ${normal[i]} != ${expected[i]}`);
    break;
  }
}

if (failed > 0) {
  console.log(`\n${failed} camera check(s) failed`);
  process.exit(1);
}
console.log('\nall camera checks passed');
