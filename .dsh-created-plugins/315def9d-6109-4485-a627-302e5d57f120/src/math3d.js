/**
 * Minimal column-major 4x4 / 3x3 linear algebra for the GLB viewer.
 *
 * Only the operations the viewer needs are implemented: hierarchy
 * composition, the perspective and look-at matrices, normal transformation,
 * and point transformation. Matrices use the same column-major layout as
 * glTF and WebGL, so node matrices from a model can be used as they are.
 */

/** @returns {Float32Array} a fresh identity matrix. */
export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

/**
 * Compose one local transform from translation, rotation, and scale.
 * @param {ArrayLike<number> | undefined} translation - glTF `node.translation`.
 * @param {ArrayLike<number> | undefined} rotation - glTF `node.rotation` quaternion (x, y, z, w).
 * @param {ArrayLike<number> | undefined} scale - glTF `node.scale`.
 * @returns {Float32Array} the composed matrix (T * R * S).
 */
export function mat4FromTRS(translation, rotation, scale) {
  const x = rotation === undefined ? 0 : rotation[0];
  const y = rotation === undefined ? 0 : rotation[1];
  const z = rotation === undefined ? 0 : rotation[2];
  const w = rotation === undefined ? 1 : rotation[3];
  const sx = scale === undefined ? 1 : scale[0];
  const sy = scale === undefined ? 1 : scale[1];
  const sz = scale === undefined ? 1 : scale[2];
  const tx = translation === undefined ? 0 : translation[0];
  const ty = translation === undefined ? 0 : translation[1];
  const tz = translation === undefined ? 0 : translation[2];
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  const out = new Float32Array(16);
  out[0] = (1 - (yy + zz)) * sx;
  out[1] = (xy + wz) * sx;
  out[2] = (xz - wy) * sx;
  out[4] = (xy - wz) * sy;
  out[5] = (1 - (xx + zz)) * sy;
  out[6] = (yz + wx) * sy;
  out[8] = (xz + wy) * sz;
  out[9] = (yz - wx) * sz;
  out[10] = (1 - (xx + yy)) * sz;
  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
  return out;
}

/**
 * Multiply two column-major matrices.
 * @param {Float32Array} out - destination, may not alias either operand.
 * @param {ArrayLike<number>} a - left operand.
 * @param {ArrayLike<number>} b - right operand.
 * @returns {Float32Array} `out` (`a * b`).
 */
export function mat4Multiply(out, a, b) {
  const a00 = a[0];
  const a01 = a[1];
  const a02 = a[2];
  const a03 = a[3];
  const a10 = a[4];
  const a11 = a[5];
  const a12 = a[6];
  const a13 = a[7];
  const a20 = a[8];
  const a21 = a[9];
  const a22 = a[10];
  const a23 = a[11];
  const a30 = a[12];
  const a31 = a[13];
  const a32 = a[14];
  const a33 = a[15];
  for (let column = 0; column < 4; column += 1) {
    const b0 = b[column * 4];
    const b1 = b[column * 4 + 1];
    const b2 = b[column * 4 + 2];
    const b3 = b[column * 4 + 3];
    out[column * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[column * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[column * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[column * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}

/**
 * Perspective projection with the OpenGL depth range.
 * @param {Float32Array} out - destination.
 * @param {number} fovY - vertical field of view in radians.
 * @param {number} aspect - viewport width / height.
 * @param {number} near - near plane distance.
 * @param {number} far - far plane distance.
 * @returns {Float32Array} `out`.
 */
export function mat4Perspective(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/**
 * Right-handed look-at view matrix.
 * @param {Float32Array} out - destination.
 * @param {ArrayLike<number>} eye - camera position.
 * @param {ArrayLike<number>} center - point the camera looks at.
 * @param {ArrayLike<number>} up - rough up direction.
 * @returns {Float32Array} `out`.
 */
export function mat4LookAt(out, eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let length = Math.hypot(zx, zy, zz);
  if (length === 0) {
    zx = 0;
    zy = 0;
    zz = 1;
    length = 1;
  }
  zx /= length;
  zy /= length;
  zz /= length;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  length = Math.hypot(xx, xy, xz);
  if (length === 0) {
    xx = 1;
    xy = 0;
    xz = 0;
  } else {
    xx /= length;
    xy /= length;
    xz /= length;
  }
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

/**
 * Normal matrix for one model matrix: the inverse transpose of its upper-left
 * 3x3, written in column-major order.
 * @param {Float32Array} out - destination, 9 floats.
 * @param {ArrayLike<number>} m - the 4x4 model matrix.
 * @returns {Float32Array} `out`, or the identity when the matrix is singular.
 */
export function mat3NormalFromMat4(out, m) {
  // A is the upper-left 3x3, named as A<row><column>.
  const A00 = m[0];
  const A10 = m[1];
  const A20 = m[2];
  const A01 = m[4];
  const A11 = m[5];
  const A21 = m[6];
  const A02 = m[8];
  const A12 = m[9];
  const A22 = m[10];
  const det = A00 * (A11 * A22 - A12 * A21)
    + A01 * (A12 * A20 - A10 * A22)
    + A02 * (A10 * A21 - A11 * A20);
  if (det === 0) {
    out[0] = 1;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    out[4] = 1;
    out[5] = 0;
    out[6] = 0;
    out[7] = 0;
    out[8] = 1;
    return out;
  }
  const inv = 1 / det;
  // B = A^-1; N = B transposed, so B<column><row> transposed.
  const B00 = (A11 * A22 - A12 * A21) * inv;
  const B01 = (A02 * A21 - A01 * A22) * inv;
  const B02 = (A01 * A12 - A02 * A11) * inv;
  const B10 = (A12 * A20 - A10 * A22) * inv;
  const B11 = (A00 * A22 - A02 * A20) * inv;
  const B12 = (A02 * A10 - A00 * A12) * inv;
  const B20 = (A10 * A21 - A11 * A20) * inv;
  const B21 = (A01 * A20 - A00 * A21) * inv;
  const B22 = (A00 * A11 - A01 * A10) * inv;
  out[0] = B00;
  out[1] = B10;
  out[2] = B20;
  out[3] = B01;
  out[4] = B11;
  out[5] = B21;
  out[6] = B02;
  out[7] = B12;
  out[8] = B22;
  return out;
}

/**
 * Transform one point by a model matrix, keeping w = 1 semantics.
 * @param {Float32Array} out - destination, 3 floats.
 * @param {ArrayLike<number>} m - the 4x4 matrix.
 * @param {ArrayLike<number>} p - the point.
 * @param {number} offset - index of the point's first component.
 * @returns {void}
 */
export function transformPointInto(out, m, p, offset) {
  const x = p[offset];
  const y = p[offset + 1];
  const z = p[offset + 2];
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

/**
 * Distance at which every corner of an axis-aligned box fits in a perspective
 * frame, for a given orbit direction.
 *
 * A bounding-sphere fit would waste most of the frame on long, low models —
 * exactly the shape of the architectural exports this viewer opens — so the
 * eight corners are projected against the camera's own axes instead.
 * @param {{ center: number[], min: number[], max: number[] }} bounds - box bounds.
 * @param {number} yaw - camera yaw in radians.
 * @param {number} pitch - camera pitch in radians.
 * @param {number} fovY - vertical field of view in radians.
 * @param {number} aspect - viewport width / height.
 * @param {number} [margin] - extra distance factor applied after fitting.
 * @returns {number} the smallest distance that keeps the whole box in view.
 */
export function fitDistanceForBox(bounds, yaw, pitch, fovY, aspect, margin = 1.06) {
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  // Unit direction from the target toward the eye, plus the camera's right and up.
  const toward = [cosPitch * sinYaw, sinPitch, cosPitch * cosYaw];
  const right = [cosYaw, 0, -sinYaw];
  const up = [-sinPitch * sinYaw, cosPitch, -sinPitch * cosYaw];
  // A perspective frame keeps the vertical field of view fixed and scales the
  // horizontal half-extent by the aspect, so the fit matches that relation.
  const tanVertical = Math.tan(fovY / 2);
  const tanHorizontal = tanVertical * aspect;
  let distance = 0;
  for (const xSide of [bounds.min[0], bounds.max[0]]) {
    for (const ySide of [bounds.min[1], bounds.max[1]]) {
      for (const zSide of [bounds.min[2], bounds.max[2]]) {
        const relX = xSide - bounds.center[0];
        const relY = ySide - bounds.center[1];
        const relZ = zSide - bounds.center[2];
        const depth = relX * toward[0] + relY * toward[1] + relZ * toward[2];
        const horizontal = Math.abs(relX * right[0] + relY * right[1] + relZ * right[2]);
        const vertical = Math.abs(relX * up[0] + relY * up[1] + relZ * up[2]);
        distance = Math.max(distance, depth + vertical / tanVertical, depth + horizontal / tanHorizontal);
      }
    }
  }
  return distance * margin;
}
