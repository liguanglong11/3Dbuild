#!/usr/bin/env node
/**
 * 3D 预览：地形网格 + 现状建筑体块 + 可建地块，出 PNG 供确认。
 *
 *   node 新项目/tools/preview3d.mjs  [--out 新项目/out] [--site 新项目/out/site.json]
 *
 * 内起一个只读静态服务（three.module.js 是 ESM，file:// 下会被 CORS 拦），
 * 用 playwright 截图后关掉。零联网。
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");           // 项目根（迁移后为 /host/dsh/apps/3D建模）
const THREE_DIR = path.join(ROOT, "交接包/vena-park/node_modules/three/build");

const argOf = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const OUT = path.resolve(argOf("--out", path.join(ROOT, "新项目/out")));
const SITE = path.resolve(argOf("--site", path.join(OUT, "site.json")));

const site = JSON.parse(fs.readFileSync(SITE, "utf8"));
const terrain = JSON.parse(fs.readFileSync(path.join(OUT, "terrain.json"), "utf8"));

// 数据瘦身：只把渲染需要的字段丢给页面
const payload = {
  grid: terrain.网格采样,
  step: terrain.网格采样.步长,
  origin: terrain.网格.局部原点_世界坐标,
  buildings: site.现状建筑.map((b) => ({
    p: b.轮廓, f: b.层数 || 1, s: b.结构 || "", a: b.面积_m2,
  })),
  patches: terrain.可建地块.slice(0, 6).map((p) => ({ id: p.id, c: p.形心_局部, a: p.面积_m2 })),
};

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#0f1216;overflow:hidden}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>
</head><body>
<script type="module">
import * as THREE from "three";
const D = ${JSON.stringify(payload)};
const { grid, step, buildings, patches, origin } = D;
const [OX, OY] = origin;
const W = 1600, H = 1000;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1216);
scene.fog = new THREE.Fog(0x0f1216, 700, 1400);
const cam = new THREE.PerspectiveCamera(42, W / H, 1, 5000);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// ── 地形：逐格建三角形，跳过凸包外的空值 ──
const zs = grid.z, rows = zs.length, cols = zs[0].length;
let zmin = 1e9, zmax = -1e9;
for (const r of zs) for (const v of r) if (v != null) { zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); }
const pos = [], col = [], idx = [];
const cLow = new THREE.Color(0x4a6b4f), cMid = new THREE.Color(0x8f9e64), cHigh = new THREE.Color(0xd6c9a0);
const yFor = (v) => (v - zmin);
for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
  const v = zs[i][j];
  const x = j * step, z = -i * step;      // three 里 z 向南，图上 y 向北 → 取负
  if (v == null) { pos.push(x, 0, z); col.push(0, 0, 0); continue; }
  pos.push(x, yFor(v), z);
  const t = (v - zmin) / Math.max(0.001, zmax - zmin);
  const c = t < 0.5 ? cLow.clone().lerp(cMid, t * 2) : cMid.clone().lerp(cHigh, (t - 0.5) * 2);
  col.push(c.r, c.g, c.b);
}
for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
  if (zs[i][j] == null || zs[i + 1][j] == null || zs[i][j + 1] == null || zs[i + 1][j + 1] == null) continue;
  const a = i * cols + j, b = a + 1, c = (i + 1) * cols + j, d = c + 1;
  idx.push(a, c, b, b, c, d);
}
const g = new THREE.BufferGeometry();
g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
g.setIndex(idx);
g.computeVertexNormals();
const terrainMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false, side: THREE.DoubleSide }));
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// 地面高程查询（双线性，粗略即可，给建筑落位用）
function hAt(x, znorth) {
  const jf = x / step, i = Math.round(znorth / step);
  if (i < 0 || i >= rows) return zmin;
  let best = null;
  for (let dj = -1; dj <= 1; dj++) {
    const j = Math.round(jf) + dj;
    if (j < 0 || j >= cols) continue;
    const v = zs[i][j];
    if (v != null && (best == null || Math.abs(j - jf) < best.d)) best = { v, d: Math.abs(j - jf) };
  }
  return best ? best.v : zmin;
}

// ── 现状建筑：按轮廓挤出 ──
const bMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.8, metalness: 0.05 });
const roofMat = new THREE.MeshStandardMaterial({ color: 0x5d6670, roughness: 0.9 });
let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
for (const b of buildings) {
  const ring = b.p.map(([x, y]) => new THREE.Vector2(x - OX, y - OY));
  const h = Math.max(3.2, b.f * 3.2);
  const cx = ring.reduce((s, p) => s + p.x, 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p.y, 0) / ring.length;
  const base = hAt(cx, cy) - zmin;
  const shape = new THREE.Shape(ring.map((p) => new THREE.Vector2(p.x, p.y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, bMat);
  mesh.position.y = base;
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  // 顶板（示意屋面）
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }), roofMat);
  roof.rotateX(-Math.PI / 2); roof.position.y = base + h;
  scene.add(roof);
  for (const p of ring) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, -p.y); maxZ = Math.max(maxZ, -p.y); }
}

// ── 可建地块：半透明色片 + 标签 ──
patches.forEach((p, k) => {
  const [px, py] = p.c;
  const y = hAt(px, py) - zmin + 0.6;
  const ring = new THREE.RingGeometry(3.2, 4.0, 32);
  ring.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({
    color: [0x2ec27e, 0x35c9c0, 0x4aa8ff, 0xd4a72c, 0xb06bd6, 0xe06a5a][k % 6],
    transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
  m.position.set(px, y, -py);
  scene.add(m);
  const cv = document.createElement("canvas"); cv.width = 160; cv.height = 96;
  const g2 = cv.getContext("2d");
  g2.fillStyle = "rgba(10,14,18,0.82)"; g2.fillRect(0, 0, 160, 96);
  g2.strokeStyle = "#7fe3b0"; g2.lineWidth = 3; g2.strokeRect(2, 2, 156, 92);
  g2.fillStyle = "#eaf6ef"; g2.font = "bold 58px sans-serif"; g2.textAlign = "center";
  g2.fillText(p.id, 80, 68);
  const tex = new THREE.CanvasTexture(cv);
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  spr.scale.set(15, 9, 1); spr.position.set(px, y + 9, -py);
  scene.add(spr);
});

// ── 光照 ──
scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x2a2f24, 1.05));
const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
sun.position.set(-180, 260, 200);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -320; sc.right = 320; sc.top = 320; sc.bottom = -320; sc.near = 1; sc.far = 900;
scene.add(sun);
scene.add(new THREE.DirectionalLight(0x9db4d0, 0.45).translateX(120));

// ── 机位：等轴测俯瞰，居中 ──
const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
const span = Math.max(maxX - minX, maxZ - minZ);
cam.position.set(cx - span * 0.74, span * 0.86, cz + span * 0.90);
cam.lookAt(new THREE.Vector3(cx, (zmax - zmin) * 0.30, cz));
scene.add(cam);

renderer.render(scene, cam);
window.__shot = () => { renderer.render(scene, cam); return true; };
window.__ready = true;
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(PAGE);
  }
  if (url.startsWith("/vendor/")) {
    const f = path.join(THREE_DIR, path.basename(url));
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end("no"); }
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    return fs.createReadStream(f).pipe(res);
  }
  res.writeHead(404); res.end();
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
page.on("pageerror", (e) => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
try {
  await page.waitForFunction("window.__ready === true", { timeout: 30000 });
} catch {
  console.error("页面未就绪:", errs.slice(0, 5));
  await browser.close(); server.close(); process.exit(1);
}
await page.waitForTimeout(600);
const png = path.join(OUT, "preview3d.png");
await page.screenshot({ path: png });
await browser.close();
server.close();
console.log(`→ ${png}  (${(fs.statSync(png).size / 1024).toFixed(0)} KB)`);
console.log(`   地形 ${payload.grid.z.length}×${payload.grid.z[0].length} 格 / 现状建筑 ${payload.buildings.length} 栋 / 地块 ${payload.patches.length} 个`);
if (errs.length) console.log("   页面告警:", errs.slice(0, 3));
