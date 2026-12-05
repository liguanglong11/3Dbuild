#!/usr/bin/env node
/**
 * GLB 彩色查看器：用模型自带的材质颜色渲染若干机位，出 PNG。
 *
 *   node 新项目/tools/preview_glb.mjs <glb> [-o 新项目/out] [--views top,iso,front]
 *
 * 模板同 preview3d.mjs：内起只读静态服务（ESM 不能走 file://），playwright 截图。
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const THREE_DIR = path.join(ROOT, "交接包/vena-park/node_modules/three");

const args = process.argv.slice(2);
const GLB = path.resolve(args[0]);
const oi = args.indexOf("-o");
const OUT = path.resolve(oi > 0 ? args[oi + 1] : path.join(ROOT, "新项目/out"));
const vi = args.indexOf("--views");
const VIEWS = (vi > 0 ? args[vi + 1] : "top,iso,front").split(",");

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#eef1f4;overflow:hidden}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/vendor/three.module.js","three/addons/":"/vendor/examples/jsm/"}}</script>
</head><body>
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const W = 1600, H = 1100;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeef1f4);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd6dd, 2.2));
const d1 = new THREE.DirectionalLight(0xffffff, 1.6); d1.position.set(1, 2, 1.4); scene.add(d1);
const d2 = new THREE.DirectionalLight(0xffffff, 0.8); d2.position.set(-1.2, 1.6, -1); scene.add(d2);

const loader = new GLTFLoader();
loader.load("/glb/model.glb", (g) => {
  const root = g.scene;
  scene.add(root);
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const r = Math.max(size.x, size.y, size.z);

  window.__setView = (name) => {
    const cam = new THREE.PerspectiveCamera(38, W / H, 0.5, r * 40);
    if (name === "top") {
      cam.position.set(c.x, c.y + r * 1.9, c.z + 0.001);
      cam.up.set(0, 0, -1);
      cam.lookAt(c);
    } else if (name === "front") {
      cam.position.set(c.x, c.y + r * 0.18, c.z + r * 1.55);
      cam.lookAt(c);
    } else if (name === "back") {
      cam.position.set(c.x, c.y + r * 0.18, c.z - r * 1.55);
      cam.lookAt(c);
    } else if (name === "left") {
      cam.position.set(c.x - r * 1.55, c.y + r * 0.18, c.z);
      cam.lookAt(c);
    } else if (name === "right") {
      cam.position.set(c.x + r * 1.55, c.y + r * 0.18, c.z);
      cam.lookAt(c);
    } else if (name.startsWith("close:")) {
      const [, px, py, pz, tx, ty, tz] = name.split(":");
      cam.position.set(+px, +py, +pz);
      cam.lookAt(new THREE.Vector3(+tx, +ty, +tz));
    } else {
      cam.position.set(c.x - r * 0.95, c.y + r * 0.85, c.z + r * 0.95);
      cam.lookAt(c);
    }
    renderer.render(scene, cam);
    return true;
  };
  window.__setView("iso");
  window.__size = [size.x, size.y, size.z];
  window.__ready = true;
}, undefined, (e) => { window.__err = String(e); window.__ready = true; });
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(PAGE);
  }
  if (url.startsWith("/glb/")) {
    res.writeHead(200, { "content-type": "model/gltf-binary" });
    return fs.createReadStream(GLB).pipe(res);
  }
  if (url.startsWith("/vendor/")) {
    const rel = url.replace("/vendor/", "");
    let f;
    if (rel.startsWith("examples/")) f = path.join(THREE_DIR, rel);
    else f = path.join(THREE_DIR, "build", rel);
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end("no"); }
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    return fs.createReadStream(f).pipe(res);
  }
  res.writeHead(404); res.end();
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
page.on("pageerror", (e) => errs.push(String(e)));
page.on("response", (r) => { if (r.status() >= 400) errs.push(`${r.status()} ${r.url()}`); });
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
try { await page.waitForFunction("window.__ready === true", { timeout: 25000 }); }
catch { console.error("未就绪:", errs.slice(0, 6)); await browser.close(); server.close(); process.exit(1); }
const sz = await page.evaluate(() => window.__size);
for (const v of VIEWS) {
  await page.evaluate((n) => window.__setView(n), v);
  await page.waitForTimeout(350);
  const p = path.join(OUT, `glb_${v}.png`);
  await page.screenshot({ path: p });
  console.log(`→ ${p}`);
}
await browser.close();
server.close();
if (sz) console.log(`模型尺寸 ${sz.map((v) => v.toFixed(1)).join(" × ")} m`);
if (errs.length) console.log("页面告警:", errs.slice(0, 3));
