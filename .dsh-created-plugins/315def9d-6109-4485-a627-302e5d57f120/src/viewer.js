/**
 * WebGL front end for one loaded GLB scene.
 *
 * The whole model arrives as a single interleaved triangle list in world
 * space, so one draw call renders it. The camera is an orbit rig around the
 * model's bounding box: drag rotates, the wheel dollies, Shift or the
 * secondary button pans, and the keyboard mirrors those gestures for readers
 * who cannot use a pointer. Rendering is on demand, and every GL object,
 * listener, and observer is released by `dispose()`.
 */
import { fitDistanceForBox, mat4LookAt, mat4Multiply, mat4Perspective } from './math3d.js';

const VERTEX_SHADER = `
precision highp float;
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uViewProjection;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorld;
void main() {
  vNormal = aNormal;
  vColor = aColor;
  vWorld = aPosition;
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorld;
uniform vec3 uEye;
void main() {
  vec3 normal = normalize(vNormal);
  vec3 view = normalize(uEye - vWorld);
  // Faces are drawn from both sides, so light whichever side faces the eye.
  if (dot(normal, view) < 0.0) normal = -normal;
  vec3 keyDirection = normalize(vec3(0.45, 0.82, 0.62));
  vec3 fillDirection = normalize(vec3(-0.55, 0.35, -0.5));
  float key = max(dot(normal, keyDirection), 0.0);
  float fill = max(dot(normal, fillDirection), 0.0);
  float sky = 0.5 + 0.5 * normal.y;
  vec3 ambient = mix(vec3(0.30, 0.33, 0.40), vec3(0.46, 0.48, 0.52), sky);
  float rim = pow(1.0 - max(dot(normal, view), 0.0), 2.5);
  vec3 lit = vColor * (ambient + vec3(0.62, 0.60, 0.56) * key + vec3(0.20, 0.24, 0.30) * fill);
  lit += vec3(0.06, 0.07, 0.09) * rim;
  gl_FragColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(0.4545)), 1.0);
}
`;

const FIELD_OF_VIEW = (42 * Math.PI) / 180;
const MIN_PITCH = -1.45;
const MAX_PITCH = 1.45;

/**
 * Compile one shader stage.
 * @param {WebGLRenderingContext} gl - the context.
 * @param {number} type - vertex or fragment stage.
 * @param {string} source - shader text.
 * @returns {WebGLShader} the compiled shader.
 */
function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (shader === null) throw new Error('WebGL could not create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'unknown shader error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

/**
 * Link the viewer's program.
 * @param {WebGLRenderingContext} gl - the context.
 * @returns {WebGLProgram} the linked program.
 */
function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (program === null) throw new Error('WebGL could not create a program');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  // Fixed locations keep the attribute setup independent of the driver.
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.bindAttribLocation(program, 1, 'aNormal');
  gl.bindAttribLocation(program, 2, 'aColor');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'unknown link error';
    gl.deleteProgram(program);
    throw new Error(log);
  }
  return program;
}

/**
 * Create the viewer bound to one canvas.
 * @param {HTMLCanvasElement} canvas - the drawing surface.
 * @returns {{
 *   setModel: (model: object | null) => void,
 *   resetView: () => void,
 *   zoomBy: (factor: number) => void,
 *   dispose: () => void,
 * }} the viewer handle.
 * @throws {Error} when no WebGL context can be created.
 */
export function createViewer(canvas) {
  const attributes = { alpha: true, antialias: true, depth: true, premultipliedAlpha: true };
  const gl = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes);
  if (gl === null) throw new Error('WebGL is not available');

  let program = createProgram(gl);
  let uniformViewProjection = gl.getUniformLocation(program, 'uViewProjection');
  let uniformEye = gl.getUniformLocation(program, 'uEye');
  let uniformNormal = gl.getUniformLocation(program, 'uNormal');
  let positionBuffer = gl.createBuffer();
  let normalBuffer = gl.createBuffer();
  let colorBuffer = gl.createBuffer();
  let model = null;
  let frame = 0;
  let disposed = false;
  let contextLost = false;

  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProjection = new Float32Array(16);
  const identityNormal = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const eye = new Float32Array(3);

  const camera = {
    yaw: Math.PI * 0.24,
    pitch: Math.PI * 0.22,
    distance: 3,
    minDistance: 0.01,
    maxDistance: 100,
    target: [0, 0, 0],
    radius: 1,
    aspect: 1,
  };

  /**
   * Frame the loaded model, or the unit scene when nothing is loaded.
   * @returns {void}
   */
  const fitCamera = () => {
    const bounds = model === null
      ? { center: [0, 0, 0], radius: 1, min: [-1, -1, -1], max: [1, 1, 1] }
      : model.bounds;
    camera.aspect = canvas.clientWidth > 0 && canvas.clientHeight > 0
      ? canvas.clientWidth / canvas.clientHeight
      : camera.aspect;
    camera.target = [bounds.center[0], bounds.center[1], bounds.center[2]];
    camera.radius = Math.max(bounds.radius, 1e-4);
    camera.minDistance = camera.radius * 0.06;
    camera.maxDistance = camera.radius * 14;
    camera.yaw = Math.PI * 0.24;
    camera.pitch = Math.PI * 0.22;
    camera.distance = Math.max(
      fitDistanceForBox(bounds, camera.yaw, camera.pitch, FIELD_OF_VIEW, camera.aspect),
      camera.radius * 0.2,
    );
  };
  fitCamera();

  const requestRender = () => {
    if (disposed || contextLost) return;
    if (frame !== 0) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };

  const uploadBuffers = () => {
    if (gl === null) return;
    const upload = (buffer, data) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    };
    if (model === null) {
      upload(positionBuffer, new Float32Array([0, 0, 0]));
      upload(normalBuffer, new Float32Array([0, 1, 0]));
      upload(colorBuffer, new Float32Array([0, 0, 0]));
      return;
    }
    upload(positionBuffer, model.positions);
    upload(normalBuffer, model.normals);
    upload(colorBuffer, model.colors);
  };

  const bindAttributes = () => {
    const stride = 12;
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 0);
  };

  const draw = () => {
    if (disposed) return;
    const width = canvas.width;
    const height = canvas.height;
    if (width > 0 && height > 0) camera.aspect = width / height;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (model === null || model.vertexCount === 0) return;
    const aspect = width > 0 && height > 0 ? width / height : 1;
    const near = Math.max(camera.distance * 0.01, 1e-4);
    const far = camera.distance * 6 + camera.radius * 8;
    mat4Perspective(projection, FIELD_OF_VIEW, aspect, near, far);
    const cosPitch = Math.cos(camera.pitch);
    eye[0] = camera.target[0] + camera.distance * cosPitch * Math.sin(camera.yaw);
    eye[1] = camera.target[1] + camera.distance * Math.sin(camera.pitch);
    eye[2] = camera.target[2] + camera.distance * cosPitch * Math.cos(camera.yaw);
    mat4LookAt(view, eye, camera.target, [0, 1, 0]);
    mat4Multiply(viewProjection, projection, view);
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniformViewProjection, false, viewProjection);
    gl.uniformMatrix3fv(uniformNormal, false, identityNormal);
    gl.uniform3fv(uniformEye, eye);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    bindAttributes();
    gl.drawArrays(gl.TRIANGLES, 0, model.vertexCount);
  };

  /**
   * Resize the backing store to the CSS box at the current pixel ratio.
   * @returns {void}
   */
  const resize = () => {
    if (disposed) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    requestRender();
  };

  const orbit = (deltaX, deltaY) => {
    camera.yaw -= deltaX * 0.0075;
    camera.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, camera.pitch + deltaY * 0.0075));
    requestRender();
  };

  const pan = (deltaX, deltaY) => {
    const scale = camera.distance * 0.0018;
    const yawSin = Math.sin(camera.yaw);
    const yawCos = Math.cos(camera.yaw);
    const pitchSin = Math.sin(camera.pitch);
    const pitchCos = Math.cos(camera.pitch);
    // Camera right and up vectors for the current orbit angles.
    const rightX = yawCos;
    const rightZ = -yawSin;
    const upX = -pitchSin * yawSin;
    const upY = pitchCos;
    const upZ = -pitchSin * yawCos;
    camera.target[0] -= (rightX * deltaX - upX * deltaY) * scale;
    camera.target[1] += upY * deltaY * scale;
    camera.target[2] -= (rightZ * deltaX - upZ * deltaY) * scale;
    requestRender();
  };

  const zoom = factor => {
    camera.distance = Math.min(
      camera.maxDistance,
      Math.max(camera.minDistance, camera.distance * factor),
    );
    requestRender();
  };

  let activePointer = null;
  let pointerMode = 'orbit';
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = event => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    if (activePointer !== null) return;
    pointerMode = event.button === 0 && !event.shiftKey ? 'orbit' : 'pan';
    activePointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    event.preventDefault();
  };

  const onPointerMove = event => {
    if (activePointer !== event.pointerId) return;
    const deltaX = event.clientX - lastX;
    const deltaY = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (pointerMode === 'pan') pan(deltaX, deltaY);
    else orbit(deltaX, deltaY);
    event.preventDefault();
  };

  const endPointer = event => {
    if (activePointer !== event.pointerId) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    activePointer = null;
  };

  const onWheel = event => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    zoom(Math.exp(event.deltaY * unit * 0.0012));
  };

  const onKeyDown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let handled = true;
    switch (event.key) {
      case 'ArrowLeft': orbit(-24, 0); break;
      case 'ArrowRight': orbit(24, 0); break;
      case 'ArrowUp': orbit(0, -20); break;
      case 'ArrowDown': orbit(0, 20); break;
      case '+':
      case '=': zoom(0.82); break;
      case '-':
      case '_': zoom(1.22); break;
      case '0': fitCamera(); requestRender(); break;
      default: handled = false;
    }
    if (handled) event.preventDefault();
  };

  const onContextMenu = event => { event.preventDefault(); };

  const onContextLost = event => {
    event.preventDefault();
    contextLost = true;
  };

  const onContextRestored = () => {
    contextLost = false;
    program = createProgram(gl);
    uniformViewProjection = gl.getUniformLocation(program, 'uViewProjection');
    uniformEye = gl.getUniformLocation(program, 'uEye');
    uniformNormal = gl.getUniformLocation(program, 'uNormal');
    positionBuffer = gl.createBuffer();
    normalBuffer = gl.createBuffer();
    colorBuffer = gl.createBuffer();
    uploadBuffers();
    requestRender();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => { resize(); })
    : null;
  if (observer !== null) observer.observe(canvas);
  else window.addEventListener('resize', resize);
  resize();

  return {
    setModel(next) {
      model = next;
      fitCamera();
      uploadBuffers();
      resize();
      requestRender();
    },
    resetView() {
      fitCamera();
      requestRender();
    },
    zoomBy(factor) {
      zoom(factor);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      frame = 0;
      if (observer !== null) observer.disconnect();
      else window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endPointer);
      canvas.removeEventListener('pointercancel', endPointer);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      gl.deleteBuffer(positionBuffer);
      gl.deleteBuffer(normalBuffer);
      gl.deleteBuffer(colorBuffer);
      gl.deleteProgram(program);
      // The context itself belongs to the canvas: releasing it here would break
      // a re-mount of the same canvas (a StrictMode double mount, for example).
    },
  };
}
