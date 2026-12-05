/**
 * Self-contained glTF 2.0 binary (.glb) reader for the viewer.
 *
 * It reads the binary container, resolves accessors (including interleaved
 * and sparse ones), walks the node hierarchy, and expands every triangle
 * primitive into one interleaved triangle list in world space. Normals are
 * honoured when the file provides them and computed per face when it does
 * not, which is what the generated architectural models from this workspace
 * need. Textures, skinning, morph targets, and animation are out of scope for
 * a static viewer and are reported rather than rendered.
 */
import { mat3NormalFromMat4, mat4FromTRS, mat4Identity, mat4Multiply } from './math3d.js';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

/** Extensions whose only effect is how a surface is shaded and which the viewer can ignore. */
const SHADING_EXTENSIONS = new Set([
  'KHR_materials_clearcoat',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_iridescence',
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_unlit',
  'KHR_materials_variants',
  'KHR_materials_volume',
  'KHR_texture_basisu',
  'EXT_texture_webp',
  'EXT_texture_avif',
  'KHR_texture_transform',
]);

const TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

/**
 * Ceiling on one expanded scene. The viewer draws a non-indexed triangle list,
 * so three vertices of nine floats each are kept per triangle; above this the
 * tab would run out of memory before anything useful appears.
 */
const MAX_TRIANGLES = 1200000;

/** DataView readers and byte widths keyed by glTF componentType. */
const COMPONENTS = {
  5120: { size: 1, read: (view, offset) => view.getInt8(offset) },
  5121: { size: 1, read: (view, offset) => view.getUint8(offset) },
  5122: { size: 2, read: (view, offset) => view.getInt16(offset, true) },
  5123: { size: 2, read: (view, offset) => view.getUint16(offset, true) },
  5125: { size: 4, read: (view, offset) => view.getUint32(offset, true) },
  5126: { size: 4, read: (view, offset) => view.getFloat32(offset, true) },
};

/** Failure with a stable code the UI turns into a localized line. */
export class GlbError extends Error {
  /**
   * @param {string} code - stable failure code.
   * @param {string} message - developer-facing explanation.
   * @param {Record<string, unknown>} [details] - extra values for presentation.
   */
  constructor(code, message, details) {
    super(message);
    this.name = 'GlbError';
    this.code = code;
    this.details = details === undefined ? undefined : details;
  }
}

/**
 * Read the two chunks of a .glb container.
 * @param {ArrayBuffer} buffer - complete file bytes.
 * @returns {{ json: Record<string, any>, bin: Uint8Array | null }} the parsed document and binary chunk.
 */
export function parseGlbContainer(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20) {
    throw new GlbError('not-glb', 'file is shorter than a GLB header');
  }
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    throw new GlbError('not-glb', 'missing "glTF" magic');
  }
  const version = view.getUint32(4, true);
  if (version !== 2) {
    throw new GlbError('unsupported-version', `GLB container version ${version} is not supported`);
  }
  const declared = view.getUint32(8, true);
  const end = declared > 0 && declared <= buffer.byteLength ? declared : buffer.byteLength;
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= end) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (length < 0 || start + length > end) {
      throw new GlbError('truncated', `chunk at byte ${offset} runs past the end of the file`);
    }
    if (type === CHUNK_JSON) {
      json = JSON.parse(decodeJson(buffer, start, length));
    } else if (type === CHUNK_BIN && bin === null) {
      bin = new Uint8Array(buffer, start, length);
    }
    offset = start + length;
    // Chunk lengths are already 4-byte aligned by the specification.
    if (offset % 4 !== 0) offset += 4 - (offset % 4);
  }
  if (json === null) throw new GlbError('not-glb', 'no JSON chunk');
  return { json, bin };
}

/**
 * Decode the JSON chunk, tolerating NUL padding some exporters write.
 * @param {ArrayBuffer} buffer - file bytes.
 * @param {number} start - chunk byte offset.
 * @param {number} length - chunk byte length.
 * @returns {string} the JSON text.
 */
function decodeJson(buffer, start, length) {
  const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, start, length));
  return text.replace(/\u0000+$/, '');
}

/**
 * Build a render-ready scene from one .glb file.
 * @param {ArrayBuffer} buffer - complete file bytes.
 * @returns {{
 *   positions: Float32Array, normals: Float32Array, colors: Float32Array,
 *   vertexCount: number, triangleCount: number, meshCount: number, materialCount: number,
 *   skippedPrimitives: number, hasTextures: boolean, generator: string | null,
 *   bounds: { min: number[], max: number[], size: number[], center: number[], radius: number },
 * }} the expanded triangle list in world space plus the facts the page reports.
 */
export function buildGlbScene(buffer) {
  const { json, bin } = parseGlbContainer(buffer);
  return buildScene(json, bin);
}

/**
 * Expand a parsed glTF document into flat triangle arrays.
 * @param {Record<string, any>} gltf - the glTF JSON document.
 * @param {Uint8Array | null} bin - the GLB binary chunk, when the file has one.
 * @returns {ReturnType<typeof buildGlbScene>} the expanded scene.
 */
export function buildScene(gltf, bin) {
  if (!gltf || typeof gltf !== 'object') throw new GlbError('not-glb', 'document is not an object');
  const assetVersion = gltf.asset && typeof gltf.asset.version === 'string' ? gltf.asset.version : '';
  if (!assetVersion.startsWith('2.')) {
    throw new GlbError('unsupported-version', `glTF version "${assetVersion}" is not supported`);
  }
  const required = Array.isArray(gltf.extensionsRequired) ? gltf.extensionsRequired : [];
  const blocked = required.filter(name => !SHADING_EXTENSIONS.has(name));
  if (blocked.length > 0) {
    throw new GlbError('unsupported-extension', `required extensions: ${blocked.join(', ')}`, { names: blocked });
  }
  const buffers = resolveBuffers(gltf, bin);
  const drawList = collectDraws(gltf);
  let triangleCount = 0;
  let skippedPrimitives = 0;
  const plans = [];
  for (const draw of drawList) {
    const mesh = (gltf.meshes || [])[draw.mesh];
    if (!mesh) continue;
    for (const primitive of mesh.primitives || []) {
      const mode = primitive.mode === undefined ? 4 : primitive.mode;
      const positionAccessor = primitive.attributes ? primitive.attributes.POSITION : undefined;
      if (mode !== 4 || positionAccessor === undefined) {
        skippedPrimitives += 1;
        continue;
      }
      const positions = readFloatAccessor(gltf, buffers, positionAccessor);
      const vertexCount = positions.length / 3;
      const indices = primitive.indices === undefined
        ? null
        : readIndexAccessor(gltf, buffers, primitive.indices);
      const elementCount = indices === null ? vertexCount : indices.length;
      const triangles = Math.floor(elementCount / 3);
      if (triangles === 0) continue;
      const normals = primitive.attributes.NORMAL === undefined
        ? null
        : readFloatAccessor(gltf, buffers, primitive.attributes.NORMAL);
      plans.push({
        positions,
        normals: normals !== null && normals.length === vertexCount * 3 ? normals : null,
        indices,
        triangles,
        world: draw.world,
        color: materialColor(gltf, primitive.material),
      });
      triangleCount += triangles;
    }
  }
  if (triangleCount > MAX_TRIANGLES) {
    throw new GlbError('too-complex', `the scene has ${triangleCount} triangles`, {
      triangles: triangleCount,
      limit: MAX_TRIANGLES,
    });
  }
  const vertexCount = triangleCount * 3;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const boundsMin = [Infinity, Infinity, Infinity];
  const boundsMax = [-Infinity, -Infinity, -Infinity];
  const normalMatrix = new Float32Array(9);
  const point = new Float32Array(3);
  let cursor = 0;
  for (const plan of plans) {
    const { positions: source, normals: sourceNormals, indices, world } = plan;
    const localVertexCount = source.length / 3;
    const transformed = new Float32Array(source.length);
    mat3NormalFromMat4(normalMatrix, world);
    const transformedNormals = sourceNormals === null ? null : new Float32Array(sourceNormals.length);
    for (let i = 0; i < localVertexCount; i += 1) {
      transformPoint(point, world, source, i * 3);
      transformed[i * 3] = point[0];
      transformed[i * 3 + 1] = point[1];
      transformed[i * 3 + 2] = point[2];
      if (point[0] < boundsMin[0]) boundsMin[0] = point[0];
      if (point[1] < boundsMin[1]) boundsMin[1] = point[1];
      if (point[2] < boundsMin[2]) boundsMin[2] = point[2];
      if (point[0] > boundsMax[0]) boundsMax[0] = point[0];
      if (point[1] > boundsMax[1]) boundsMax[1] = point[1];
      if (point[2] > boundsMax[2]) boundsMax[2] = point[2];
      if (transformedNormals !== null) {
        transformDirection(transformedNormals, normalMatrix, sourceNormals, i * 3);
      }
    }
    const color = plan.color;
    for (let triangle = 0; triangle < plan.triangles; triangle += 1) {
      const i0 = indices === null ? triangle * 3 : indices[triangle * 3];
      const i1 = indices === null ? triangle * 3 + 1 : indices[triangle * 3 + 1];
      const i2 = indices === null ? triangle * 3 + 2 : indices[triangle * 3 + 2];
      if (i0 >= localVertexCount || i1 >= localVertexCount || i2 >= localVertexCount) continue;
      let nx;
      let ny;
      let nz;
      if (transformedNormals !== null) {
        nx = 0;
        ny = 0;
        nz = 0;
      } else {
        const ax = transformed[i1 * 3] - transformed[i0 * 3];
        const ay = transformed[i1 * 3 + 1] - transformed[i0 * 3 + 1];
        const az = transformed[i1 * 3 + 2] - transformed[i0 * 3 + 2];
        const bx = transformed[i2 * 3] - transformed[i0 * 3];
        const by = transformed[i2 * 3 + 1] - transformed[i0 * 3 + 1];
        const bz = transformed[i2 * 3 + 2] - transformed[i0 * 3 + 2];
        nx = ay * bz - az * by;
        ny = az * bx - ax * bz;
        nz = ax * by - ay * bx;
        const length = Math.hypot(nx, ny, nz);
        if (length > 0) {
          nx /= length;
          ny /= length;
          nz /= length;
        } else {
          ny = 1;
        }
      }
      const corners = [i0, i1, i2];
      for (let corner = 0; corner < 3; corner += 1) {
        const vertexIndex = corners[corner];
        const target = cursor * 3;
        positions[target] = transformed[vertexIndex * 3];
        positions[target + 1] = transformed[vertexIndex * 3 + 1];
        positions[target + 2] = transformed[vertexIndex * 3 + 2];
        if (transformedNormals === null) {
          normals[target] = nx;
          normals[target + 1] = ny;
          normals[target + 2] = nz;
        } else {
          normals[target] = transformedNormals[vertexIndex * 3];
          normals[target + 1] = transformedNormals[vertexIndex * 3 + 1];
          normals[target + 2] = transformedNormals[vertexIndex * 3 + 2];
        }
        colors[target] = color[0];
        colors[target + 1] = color[1];
        colors[target + 2] = color[2];
        cursor += 1;
      }
    }
  }
  const finite = Number.isFinite(boundsMin[0]) && Number.isFinite(boundsMax[0]);
  if (!finite) {
    boundsMin[0] = -0.5;
    boundsMin[1] = -0.5;
    boundsMin[2] = -0.5;
    boundsMax[0] = 0.5;
    boundsMax[1] = 0.5;
    boundsMax[2] = 0.5;
  }
  const size = [
    boundsMax[0] - boundsMin[0],
    boundsMax[1] - boundsMin[1],
    boundsMax[2] - boundsMin[2],
  ];
  const center = [
    (boundsMax[0] + boundsMin[0]) / 2,
    (boundsMax[1] + boundsMin[1]) / 2,
    (boundsMax[2] + boundsMin[2]) / 2,
  ];
  const radius = Math.max(Math.hypot(size[0], size[1], size[2]) / 2, 1e-4);
  const materialIndices = new Set();
  for (const mesh of gltf.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      if (primitive.material !== undefined) materialIndices.add(primitive.material);
    }
  }
  return {
    positions,
    normals,
    colors,
    vertexCount: cursor,
    triangleCount: cursor / 3,
    meshCount: drawList.length,
    materialCount: materialIndices.size,
    skippedPrimitives,
    hasTextures: Array.isArray(gltf.textures) && gltf.textures.length > 0,
    generator: gltf.asset && typeof gltf.asset.generator === 'string' ? gltf.asset.generator : null,
    bounds: { min: boundsMin, max: boundsMax, size, center, radius },
  };
}

/**
 * Resolve every declared glTF buffer to bytes.
 * @param {Record<string, any>} gltf - the glTF document.
 * @param {Uint8Array | null} bin - the GLB binary chunk.
 * @returns {Uint8Array[]} buffer contents by index.
 */
function resolveBuffers(gltf, bin) {
  const declared = Array.isArray(gltf.buffers) ? gltf.buffers : [];
  return declared.map((entry, index) => {
    if (entry.uri === undefined) {
      if (index === 0 && bin !== null) return bin;
      throw new GlbError('missing-buffer', `buffer ${index} has no data`);
    }
    if (typeof entry.uri === 'string' && entry.uri.startsWith('data:')) {
      return decodeDataUri(entry.uri);
    }
    throw new GlbError('external-buffer', `buffer ${index} references ${String(entry.uri)}`);
  });
}

/**
 * Decode one base64 `data:` URI.
 * @param {string} uri - the data URI.
 * @returns {Uint8Array} decoded bytes.
 */
function decodeDataUri(uri) {
  const comma = uri.indexOf(',');
  if (comma < 0) throw new GlbError('missing-buffer', 'malformed data URI');
  const payload = uri.slice(comma + 1);
  const decoded = atob(payload);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i += 1) bytes[i] = decoded.charCodeAt(i);
  return bytes;
}

/**
 * Walk the scene graph and collect every node that carries a mesh.
 * @param {Record<string, any>} gltf - the glTF document.
 * @returns {{ mesh: number, world: Float32Array }[]} draw records in traversal order.
 */
function collectDraws(gltf) {
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  const scenes = Array.isArray(gltf.scenes) ? gltf.scenes : [];
  const sceneIndex = typeof gltf.scene === 'number' ? gltf.scene : 0;
  let roots = scenes[sceneIndex] && Array.isArray(scenes[sceneIndex].nodes)
    ? scenes[sceneIndex].nodes
    : null;
  if (roots === null) {
    const children = new Set();
    for (const node of nodes) {
      for (const child of node.children || []) children.add(child);
    }
    roots = nodes.map((_, index) => index).filter(index => !children.has(index));
  }
  const draws = [];
  const visited = new Set();
  const walk = (nodeIndex, parent) => {
    if (visited.has(nodeIndex)) return;
    visited.add(nodeIndex);
    const node = nodes[nodeIndex];
    if (!node) return;
    const local = localMatrix(node);
    const world = parent === null ? local : mat4Multiply(new Float32Array(16), parent, local);
    if (typeof node.mesh === 'number') draws.push({ mesh: node.mesh, world });
    for (const child of node.children || []) walk(child, world);
  };
  for (const root of roots) walk(root, null);
  return draws;
}

/**
 * Read one node's local transform.
 * @param {Record<string, any>} node - glTF node.
 * @returns {Float32Array} the local matrix.
 */
function localMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    return Float32Array.from(node.matrix);
  }
  if (node.translation !== undefined || node.rotation !== undefined || node.scale !== undefined) {
    return mat4FromTRS(node.translation, node.rotation, node.scale);
  }
  return mat4Identity();
}

/**
 * Base color for one material index, in linear space.
 * @param {Record<string, any>} gltf - the glTF document.
 * @param {number | undefined} index - material index.
 * @returns {number[]} RGB components.
 */
function materialColor(gltf, index) {
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const material = index === undefined ? undefined : materials[index];
  if (!material) return [0.78, 0.79, 0.8];
  const pbr = material.pbrMetallicRoughness || {};
  const factor = pbr.baseColorFactor
    || (material.extensions && material.extensions.KHR_materials_pbrSpecularGlossiness
      && material.extensions.KHR_materials_pbrSpecularGlossiness.diffuseFactor)
    || null;
  if (!Array.isArray(factor) || factor.length < 3) return [0.78, 0.79, 0.8];
  return [
    clamp01(Number(factor[0])),
    clamp01(Number(factor[1])),
    clamp01(Number(factor[2])),
  ];
}

/**
 * Clamp one channel into the displayable range.
 * @param {number} value - raw channel.
 * @returns {number} the clamped value.
 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0.8;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Read one accessor into tightly packed floats, applying normalization.
 * @param {Record<string, any>} gltf - the glTF document.
 * @param {Uint8Array[]} buffers - resolved buffer bytes.
 * @param {number} index - accessor index.
 * @returns {Float32Array} `count * components` values.
 */
function readFloatAccessor(gltf, buffers, index) {
  const accessor = (gltf.accessors || [])[index];
  if (!accessor) throw new GlbError('bad-accessor', `accessor ${index} is missing`);
  const components = TYPE_COMPONENTS[accessor.type];
  const component = COMPONENTS[accessor.componentType];
  if (components === undefined || component === undefined) {
    throw new GlbError('bad-accessor', `accessor ${index} has an unknown layout`);
  }
  const count = accessor.count | 0;
  const out = new Float32Array(count * components);
  const normalize = normalizerFor(accessor.componentType, accessor.normalized === true);
  if (accessor.bufferView !== undefined) {
    const view = (gltf.bufferViews || [])[accessor.bufferView];
    if (!view) throw new GlbError('bad-accessor', `accessor ${index} names a missing bufferView`);
    const data = buffers[view.buffer];
    if (!data) throw new GlbError('missing-buffer', `bufferView ${accessor.bufferView} has no buffer`);
    const viewData = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const rowSize = component.size * components;
    const stride = view.byteStride && view.byteStride > 0 ? view.byteStride : rowSize;
    const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    for (let element = 0; element < count; element += 1) {
      const row = base + element * stride;
      for (let c = 0; c < components; c += 1) {
        out[element * components + c] = normalize(component.read(viewData, row + c * component.size));
      }
    }
  }
  if (accessor.sparse) applySparse(gltf, buffers, accessor, out, components, normalize);
  return out;
}

/**
 * Read one index accessor into unsigned integers.
 * @param {Record<string, any>} gltf - the glTF document.
 * @param {Uint8Array[]} buffers - resolved buffer bytes.
 * @param {number} index - accessor index.
 * @returns {Uint32Array} the index list.
 */
function readIndexAccessor(gltf, buffers, index) {
  const accessor = (gltf.accessors || [])[index];
  if (!accessor) throw new GlbError('bad-accessor', `accessor ${index} is missing`);
  const component = COMPONENTS[accessor.componentType];
  if (component === undefined) throw new GlbError('bad-accessor', `accessor ${index} has no component type`);
  const count = accessor.count | 0;
  const out = new Uint32Array(count);
  const view = accessor.bufferView === undefined ? null : (gltf.bufferViews || [])[accessor.bufferView];
  if (view) {
    const data = buffers[view.buffer];
    if (!data) throw new GlbError('missing-buffer', `bufferView ${accessor.bufferView} has no buffer`);
    const viewData = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const stride = view.byteStride && view.byteStride > 0 ? view.byteStride : component.size;
    const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    for (let element = 0; element < count; element += 1) {
      out[element] = component.read(viewData, base + element * stride);
    }
  }
  if (accessor.sparse) {
    const sparse = accessor.sparse;
    const sparseIndices = sparse.indices || {};
    const sparseValues = sparse.values || {};
    const indexView = (gltf.bufferViews || [])[sparseIndices.bufferView];
    const valueView = (gltf.bufferViews || [])[sparseValues.bufferView];
    if (indexView && valueView && buffers[indexView.buffer] && buffers[valueView.buffer]) {
      const indexData = new DataView(
        buffers[indexView.buffer].buffer,
        buffers[indexView.buffer].byteOffset,
        buffers[indexView.buffer].byteLength,
      );
      const valueData = new DataView(
        buffers[valueView.buffer].buffer,
        buffers[valueView.buffer].byteOffset,
        buffers[valueView.buffer].byteLength,
      );
      const indexComponent = COMPONENTS[sparseIndices.componentType] || COMPONENTS[5123];
      const valueComponent = component;
      const indexBase = (indexView.byteOffset || 0) + (sparseIndices.byteOffset || 0);
      const valueBase = (valueView.byteOffset || 0) + (sparseValues.byteOffset || 0);
      for (let i = 0; i < (sparse.count | 0); i += 1) {
        const target = indexComponent.read(indexData, indexBase + i * indexComponent.size);
        if (target < count) out[target] = valueComponent.read(valueData, valueBase + i * valueComponent.size);
      }
    }
  }
  return out;
}

/**
 * Overlay one sparse accessor's values.
 * @param {Record<string, any>} gltf - the glTF document.
 * @param {Uint8Array[]} buffers - resolved buffer bytes.
 * @param {Record<string, any>} accessor - the sparse accessor.
 * @param {Float32Array} out - destination values.
 * @param {number} components - components per element.
 * @param {(value: number) => number} normalize - component normalization.
 * @returns {void}
 */
function applySparse(gltf, buffers, accessor, out, components, normalize) {
  const sparse = accessor.sparse;
  const sparseIndices = sparse.indices || {};
  const sparseValues = sparse.values || {};
  const indexView = (gltf.bufferViews || [])[sparseIndices.bufferView];
  const valueView = (gltf.bufferViews || [])[sparseValues.bufferView];
  if (!indexView || !valueView) return;
  const indexData = buffers[indexView.buffer];
  const valueData = buffers[valueView.buffer];
  if (!indexData || !valueData) return;
  const indexReader = new DataView(indexData.buffer, indexData.byteOffset, indexData.byteLength);
  const valueReader = new DataView(valueData.buffer, valueData.byteOffset, valueData.byteLength);
  const indexComponent = COMPONENTS[sparseIndices.componentType] || COMPONENTS[5123];
  const valueComponent = COMPONENTS[accessor.componentType] || COMPONENTS[5126];
  const indexBase = (indexView.byteOffset || 0) + (sparseIndices.byteOffset || 0);
  const valueBase = (valueView.byteOffset || 0) + (sparseValues.byteOffset || 0);
  const count = accessor.count | 0;
  for (let i = 0; i < (sparse.count | 0); i += 1) {
    const target = indexComponent.read(indexReader, indexBase + i * indexComponent.size);
    if (target >= count) continue;
    for (let c = 0; c < components; c += 1) {
      out[target * components + c] = normalize(
        valueComponent.read(valueReader, valueBase + (i * components + c) * valueComponent.size),
      );
    }
  }
}

/**
 * Build the value converter for one accessor's normalization flag.
 * @param {number} componentType - glTF component type.
 * @param {boolean} normalized - whether integers encode a normalized value.
 * @returns {(value: number) => number} the converter.
 */
function normalizerFor(componentType, normalized) {
  if (!normalized) return value => value;
  if (componentType === 5120) return value => Math.max(value / 127, -1);
  if (componentType === 5121) return value => value / 255;
  if (componentType === 5122) return value => Math.max(value / 32767, -1);
  if (componentType === 5123) return value => value / 65535;
  if (componentType === 5125) return value => value / 4294967295;
  return value => value;
}

/**
 * Transform one point from `source[offset]` into `out`.
 * @param {Float32Array} out - destination triple.
 * @param {Float32Array} matrix - 4x4 column-major matrix.
 * @param {Float32Array} source - source components.
 * @param {number} offset - index of the point's first component.
 * @returns {void}
 */
function transformPoint(out, matrix, source, offset) {
  const x = source[offset];
  const y = source[offset + 1];
  const z = source[offset + 2];
  out[0] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
  out[1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
  out[2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
}

/**
 * Transform one direction by a 3x3 normal matrix and store it normalized.
 * @param {Float32Array} out - destination normals.
 * @param {Float32Array} matrix - 3x3 column-major normal matrix.
 * @param {Float32Array} source - source normals.
 * @param {number} offset - index of the normal's first component.
 * @returns {void}
 */
function transformDirection(out, matrix, source, offset) {
  const x = source[offset];
  const y = source[offset + 1];
  const z = source[offset + 2];
  let nx = matrix[0] * x + matrix[3] * y + matrix[6] * z;
  let ny = matrix[1] * x + matrix[4] * y + matrix[7] * z;
  let nz = matrix[2] * x + matrix[5] * y + matrix[8] * z;
  const length = Math.hypot(nx, ny, nz);
  if (length > 0) {
    nx /= length;
    ny /= length;
    nz /= length;
  } else {
    nx = 0;
    ny = 1;
    nz = 0;
  }
  out[offset] = nx;
  out[offset + 1] = ny;
  out[offset + 2] = nz;
}
