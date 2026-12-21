import * as THREE from '../../../交接包/vena-park/node_modules/three/build/three.module.js'
import { GLTFLoader } from '../../../交接包/vena-park/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
const q = new URLSearchParams(location.search)
const modelName = window.__MODEL_DEFAULT || q.get('model') || 'A.glb'
const viewName = window.__VIEW_DEFAULT || q.get('view') || 'exterior'
const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true })
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.98
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.getElementById('canvas').appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.fog = new THREE.Fog(0xc9dbe5, 45, 140)
const camera = new THREE.PerspectiveCamera(36, innerWidth/innerHeight, 0.05, 500)
const hemi = new THREE.HemisphereLight(0xffffff, 0x6e744d, 1.15); scene.add(hemi)
const sun = new THREE.DirectionalLight(0xfff2d0, 2.6); sun.position.set(-8, -18, 24); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-0.0003
sun.shadow.camera.left=-24; sun.shadow.camera.right=24; sun.shadow.camera.top=24; sun.shadow.camera.bottom=-24; sun.shadow.camera.far=80; scene.add(sun)
const fill = new THREE.DirectionalLight(0xa8c9ff, 0.75); fill.position.set(18, 16, 12); scene.add(fill)
scene.add(new THREE.AmbientLight(0xffffff, 0.35))
const views = {
 exterior:{p:[28,4.6,16],t:[11.7,1.9,-4.2],f:32},
 south:{p:[11.8,4.0,25],t:[11.8,2.0,-4.2],f:30},
 east:{p:[35,3.6,-4.5],t:[13,2.0,-4.2],f:30},
 aerial:{p:[12,24,15],t:[12,1.0,-4.2],f:36},
 interiorA:{p:[6.2,1.9,-0.9],t:[17.5,1.5,-3.1],f:67},
 interiorB:{p:[6.3,1.9,-0.8],t:[17.2,1.5,-3.1],f:67},
 reading:{p:[6.0,1.8,-7.8],t:[14,1.25,-2.6],f:64},
 tea:{p:[16.5,1.95,-2.9],t:[21.2,1.1,-1.0],f:64},
}
function setView(name){
 const v=views[name]||views.exterior; camera.fov=v.f; camera.position.set(...v.p); camera.lookAt(...v.t); camera.updateProjectionMatrix();
 document.getElementById('viewSelect').value = views[name]?name:'exterior'
}
setView(viewName)
const loader=new GLTFLoader()
window.__ready=false
function finish(gltf){
 const root=gltf.scene; root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){o.material.side=THREE.DoubleSide}}}); scene.add(root)
 window.__model=root; window.__ready=true; document.getElementById('loading').style.display='none'
 const found=document.queryselector==='never'?null:document.getElementById('modelSelect'); if(found) found.value=modelName
 window.__title = modelName.replace('.glb','')
}
if (window.__MODEL_B64) {
 const bin=atob(window.__MODEL_B64); const arr=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i)
 loader.parse(arr.buffer,'',finish,err=>{document.getElementById('loading').textContent='Load error: '+err; window.__error=String(err)})
} else { loader.load(modelName,finish,undefined,err=>{document.getElementById('loading').textContent='Load error: '+err; window.__error=String(err)}) }
document.getElementById('modelSelect').addEventListener('change',e=>{location.search='?model='+encodeURIComponent(e.target.value)+'&view='+encodeURIComponent(document.getElementById('viewSelect').value)})
document.getElementById('viewSelect').addEventListener('change',e=>setView(e.target.value))
window.setView=setView
let drag=false,lastX=0,lastY=0
renderer.domElement.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;lastY=e.clientY})
window.addEventListener('pointerup',()=>drag=false)
window.addEventListener('pointermove',e=>{if(!drag)return; const rx=(e.clientX-lastX)*0.008, ry=(e.clientY-lastY)*0.006; camera.position.applyAxisAngle(new THREE.Vector3(0,0,1),rx); camera.position.applyAxisAngle(new THREE.Vector3(1,0,0),ry); camera.lookAt(views[document.getElementById('viewSelect').value]?.t||views.exterior.t); lastX=e.clientX;lastY=e.clientY})
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault(); const d=camera.position.clone().sub(views[document.getElementById('viewSelect').value]?.t||views.exterior.t); d.multiplyScalar(e.deltaY>0?1.08:0.92); camera.position.copy((views[document.getElementById('viewSelect').value]?.t||views.exterior.t).clone?new THREE.Vector3(...(views[document.getElementById('viewSelect').value]?.t||views.exterior.t)).add(d):camera.position);},{passive:false})
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)})
function tick(){requestAnimationFrame(tick);renderer.render(scene,camera)}tick()
