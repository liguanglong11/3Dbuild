/**
 * Parser check: expand the workspace GLB files with the same reader the page
 * bundles, and assert the facts the page reports. Run with `node test/parse-check.mjs`.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGlbScene, buildScene, parseGlbContainer } from '../src/glb.js';

const here = dirname(fileURLToPath(import.meta.url));
const workspace = join(here, '..', '..', '..');

const files = [
  '新项目/out/B02_建筑.glb',
  '新项目/out/改造后.glb',
  '新项目/out/model_aligned_mat.glb',
  '新项目/out/改造后_挖洞.glb',
];

let failed = 0;
for (const relative of files) {
  const absolute = join(workspace, relative);
  if (!existsSync(absolute)) {
    console.log(`skip (missing): ${relative}`);
    continue;
  }
  const bytes = readFileSync(absolute);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  try {
    const container = parseGlbContainer(buffer);
    const scene = buildGlbScene(buffer);
    const [sx, sy, sz] = scene.bounds.size;
    const [cx, cy, cz] = scene.bounds.center;
    const problems = [];
    if (scene.vertexCount !== scene.triangleCount * 3) problems.push('vertex/triangle mismatch');
    if (scene.positions.length !== scene.vertexCount * 3) problems.push('position length mismatch');
    if (scene.normals.length !== scene.positions.length) problems.push('normal length mismatch');
    if (scene.colors.length !== scene.positions.length) problems.push('color length mismatch');
    for (let i = 0; i < scene.positions.length; i += 1) {
      if (!Number.isFinite(scene.positions[i])) { problems.push(`non-finite position at ${i}`); break; }
    }
    for (let i = 0; i < scene.normals.length; i += 1) {
      if (!Number.isFinite(scene.normals[i])) { problems.push(`non-finite normal at ${i}`); break; }
    }
    let badNormals = 0;
    for (let v = 0; v < scene.vertexCount; v += 1) {
      const length = Math.hypot(scene.normals[v * 3], scene.normals[v * 3 + 1], scene.normals[v * 3 + 2]);
      if (Math.abs(length - 1) > 0.02) badNormals += 1;
    }
    if (badNormals > 0) problems.push(`${badNormals} unnormalized normals`);
    console.log(
      `${relative}\n  asset=${container.json.asset?.generator ?? '?'} tris=${scene.triangleCount}`
      + ` meshes=${scene.meshCount} materials=${scene.materialCount}`
      + ` size=[${sx.toFixed(2)}, ${sy.toFixed(2)}, ${sz.toFixed(2)}]`
      + ` center=[${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)}]`
      + ` textures=${scene.hasTextures} skipped=${scene.skippedPrimitives}`,
    );
    if (problems.length > 0) {
      failed += 1;
      console.log(`  FAIL: ${problems.join('; ')}`);
    } else {
      console.log('  ok');
    }
  } catch (error) {
    failed += 1;
    console.log(`${relative}\n  FAIL: ${error.code ?? ''} ${error.message}`);
  }
}

// Malformed inputs must fail with a stable code instead of throwing something opaque.
const malformed = [
  ['empty', new ArrayBuffer(0), 'not-glb'],
  ['text', new TextEncoder().encode('hello world, definitely not a glb').buffer, 'not-glb'],
];
for (const [label, buffer, expected] of malformed) {
  try {
    buildGlbScene(buffer);
    failed += 1;
    console.log(`malformed/${label}: FAIL (no error)`);
  } catch (error) {
    if (error.code === expected) {
      console.log(`malformed/${label}: ok (${error.code})`);
    } else {
      failed += 1;
      console.log(`malformed/${label}: FAIL (code=${error.code}, expected ${expected})`);
    }
  }
}

// Synthetic documents cover the paths a real workspace file does not reach.
function expectCode(label, run, expected) {
  try {
    run();
    failed += 1;
    console.log(`synthetic/${label}: FAIL (no error)`);
  } catch (error) {
    if (error.code === expected) {
      console.log(`synthetic/${label}: ok (${error.code})`);
    } else {
      failed += 1;
      console.log(`synthetic/${label}: FAIL (code=${error.code}, expected ${expected})`);
    }
  }
}

expectCode('draco', () => buildScene({
  asset: { version: '2.0' },
  extensionsRequired: ['KHR_draco_mesh_compression'],
}), 'unsupported-extension');
expectCode('external-buffer', () => buildScene({
  asset: { version: '2.0' },
  buffers: [{ uri: 'meshes.bin', byteLength: 36 }],
  scenes: [{ nodes: [] }],
  nodes: [],
}), 'external-buffer');
expectCode('gltf-1', () => buildScene({ asset: { version: '1.0' } }), 'unsupported-version');
// A mesh with no POSITION primitive produces an empty scene, which the page
// turns into its own "nothing to draw" line rather than an empty canvas.
const empty = buildScene({
  asset: { version: '2.0' },
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, matrix: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 10, 0, 0, 1] }],
  meshes: [{ primitives: [{ attributes: {} }] }],
});
if (empty.vertexCount !== 0) {
  failed += 1;
  console.log(`synthetic/no-triangles: FAIL (vertexCount ${empty.vertexCount})`);
} else {
  console.log(`synthetic/no-triangles: ok (0 vertices, ${empty.skippedPrimitives} skipped)`);
}

// A hand-built triangle: three positions in a data URI, one mesh, one node
// scaled and translated, and no normals, so the reader must derive them.
const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
const positionBytes = Buffer.from(positions.buffer);
const synthetic = {
  asset: { version: '2.0', generator: 'check' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, translation: [10, 0, 0], scale: [2, 2, 2] }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.5, 0.25, 0.125, 1] } }],
  buffers: [{ uri: `data:application/octet-stream;base64,${positionBytes.toString('base64')}`, byteLength: positionBytes.length }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positionBytes.length }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
};
const tri = buildScene(synthetic, null);
const triProblems = [];
if (tri.triangleCount !== 1) triProblems.push(`triangleCount ${tri.triangleCount}`);
if (tri.meshCount !== 1) triProblems.push(`meshCount ${tri.meshCount}`);
if (tri.materialCount !== 1) triProblems.push(`materialCount ${tri.materialCount}`);
if (Math.abs(tri.bounds.min[0] - 10) > 1e-5) triProblems.push(`translated min x ${tri.bounds.min[0]}`);
if (Math.abs(tri.bounds.max[0] - 12) > 1e-5) triProblems.push(`scaled max x ${tri.bounds.max[0]}`);
if (Math.abs(tri.bounds.max[1] - 2) > 1e-5) triProblems.push(`scaled max y ${tri.bounds.max[1]}`);
for (let i = 0; i < 3; i += 1) {
  if (Math.abs(tri.normals[i * 3 + 2] - 1) > 1e-5) {
    triProblems.push(`face normal ${i} is ${[...tri.normals.slice(i * 3, i * 3 + 3)]}`);
    break;
  }
}
if (Math.abs(tri.colors[0] - 0.5) > 1e-6 || Math.abs(tri.colors[1] - 0.25) > 1e-6) {
  triProblems.push(`base color not applied: ${tri.colors[0]}, ${tri.colors[1]}`);
}
console.log(`synthetic/triangle: tris=${tri.triangleCount} size=[${tri.bounds.size.map(v => v.toFixed(2)).join(', ')}]`);
if (triProblems.length > 0) {
  failed += 1;
  console.log(`  FAIL: ${triProblems.join('; ')}`);
} else {
  console.log('  ok');
}

if (failed > 0) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nall parser checks passed');
