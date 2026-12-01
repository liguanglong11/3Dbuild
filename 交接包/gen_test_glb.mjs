// 生成异形雕塑测试 GLB 并以 base64 内嵌进 维纳乐园_园区规格.json（幂等）
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from './vena-park/node_modules/three/build/three.module.js'
import { GLTFExporter } from './vena-park/node_modules/three/examples/jsm/exporters/GLTFExporter.js'

// Node 无 FileReader（GLTFExporter 二进制输出用），最小 polyfill
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((ab) => { this.result = ab; this.onloadend && this.onloadend() })
  }
}

const scene = new THREE.Scene()
const copper = new THREE.MeshStandardMaterial({ color: 0xc9722f, roughness: 0.32, metalness: 0.8 })
const stone = new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.92 })
const gold = new THREE.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.3, metalness: 0.85 })

const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.5, 24), stone)
base.position.y = 0.25
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.35, 24), stone)
plinth.position.y = 0.67
const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.42, 0.13, 128, 20), copper)
knot.position.y = 1.62
const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), gold)
orb.position.set(0.42, 2.28, 0.1)
scene.add(base, plinth, knot, orb)

const glb = await new Promise((res, rej) => new GLTFExporter().parse(scene, res, rej, { binary: true }))
const b64 = Buffer.from(glb).toString('base64')
console.log('GLB 生成:', glb.byteLength, 'bytes, base64', b64.length)

const PATH = '维纳乐园_园区规格.json'
const raw = readFileSync(PATH, 'utf8')
if (raw.includes('seed-sculpture-01')) { console.log('JSON 已含雕塑种子，跳过'); process.exit(0) }
const d = JSON.parse(raw)
d.园区.摆件.push({
  id: 'seed-sculpture-01', 名称: '异形雕塑01', 类型: 'GLB模型',
  位置: [-5, 40, 0.03], 旋转: 0,
  参数: { 目标尺寸_m: 2.6, 缩放: 1 },
  数据: { 来源: '内嵌base64', base64: b64 },
})
writeFileSync(PATH, JSON.stringify(d, null, 1))
console.log('已嵌入 JSON：园区摆件数 =', d.园区.摆件.length)
