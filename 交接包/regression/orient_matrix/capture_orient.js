// 朝向矩阵回归采集器 —— 在渲染器页面内执行（InAppBrowser evaluate 或控制台粘贴）
// 流程：载入 orient_matrix/matrix.json（108 件，覆盖当前规格）→ focusTo(park) 清虚化 →
//       画布补丁 1280×720（输出 2560×1440 与主套件一致）→ 8 全景 + 6 特写 →
//       实例朝向角 dump（orient-thetas）→ 还原正式 JSON
// 用法：全文粘贴立即返回 'started'（后台约 30s），轮询 window.__capDone（'ERR:' 前缀=失败，__capErr 有详情）
// 采集走 gl.readPixels 原始字节（同主套件 capture.js，规避 in-app 面板收起时 toDataURL 黑图）
(function __orientCapStart() {
  window.__capDone = null
  window.__capErr = null
  window.__capRun = (async function () {
    try {
      const v = window.__vena
      const r = v.renderer
      const W = 1280, H = 720
      const wait = (ms) => new Promise(res => setTimeout(res, ms))
      // ① 载入矩阵 JSON（缓存戳保证取到最新 fixture）
      const blob = await (await fetch('regression/orient_matrix/matrix.json?ts=' + Date.now())).blob()
      await v.loadFile(new File([blob], 'orient_matrix.json', { type: 'application/json' }))
      v.focusTo({ level: 'park' })          // 关键：loadFile 重建后必须 reset focus，否则旧 focus 虚化态 ghost 全场
      await wait(1200)
      // ② 画布补丁（in-app 面板收起时 innerWidth=0，必须钉尺寸）
      r.domElement.getBoundingClientRect = function () { return { x: 0, y: 0, width: W, height: H, top: 0, right: W, bottom: H, left: 0 } }
      r.setSize(W, H); v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
      const gl = r.getContext()
      // ③ 机位：4 行 × 西/东双机位（垂直视场覆盖全部 4 行）+ 6 个朝向特写
      const rows = { N: -22.5, E: -19.5, W: -16.5, S: -13.5 }
      const jobs = []
      for (const rn of Object.keys(rows)) {
        const wz = rows[rn]
        jobs.push({ name: 'om-' + rn + '-west', pos: [-24.5, 26, wz + 16], tgt: [-24.5, 0, wz] })
        jobs.push({ name: 'om-' + rn + '-east', pos: [14.5, 26, wz + 16], tgt: [14.5, 0, wz] })
      }
      jobs.push(
        { name: 'cu-chair-N',      pos: [-20, 7, -14.5], tgt: [-20, 0.9, -22.5] },  // 双柱靠背应在近端(南)
        { name: 'cu-bed-N',        pos: [-17, 9, -13.5], tgt: [-17, 1.0, -22.5] },  // 床头板/枕头应在近端
        { name: 'cu-sofa-N',       pos: [-14, 7, -14.5], tgt: [-14, 0.9, -22.5] },  // 应见整片靠背板(背面朝南)
        { name: 'cu-cabinet-S',    pos: [-5, 7, -5.5],   tgt: [-5, 1.2, -13.5] },   // 柜门应朝相机(南)
        { name: 'cu-streetlamp-E', pos: [-44, 7, -9.5],  tgt: [-44, 2.5, -19.5] },  // 挑臂应指向东(屏幕右)
        { name: 'cu-barstool-S',   pos: [31, 5, -7.5],   tgt: [31, 1.0, -13.5] }    // 靠背应在远端(北)
      )
      const out = []
      for (const j of jobs) {
        v.setView(j.pos, j.tgt)
        await wait(400)
        r.setSize(W, H); v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
        r.render(v.scene, v.camera)
        const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight
        const px = new Uint8Array(bw * bh * 4)
        gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px)
        let black = 0
        for (let i = 0; i < px.length; i += 4) { if (px[i] === 0 && px[i + 1] === 0 && px[i + 2] === 0) black++ }
        if (black / (bw * bh) > 0.995) throw new Error('采集全黑（页签被隐藏？）：' + j.name)
        await fetch('http://localhost:8938/' + j.name + '.' + bw + 'x' + bh + '.raw', { method: 'POST', body: px })
        out.push(j.name)
      }
      // ④ 实例朝向角 dump：每件摆件的每个实例化子网格一条 key@i@x@z@theta（check.py 去重并核一致性）
      const dump = []
      v.scene.traverse(function (o) {
        if (o.isInstancedMesh && o.instanceMatrix) {
          const nm = o.name || ''
          if (nm.indexOf('inst:') !== 0) return
          const a = o.instanceMatrix.array
          for (let i = 0; i < o.count; i++) {
            const b = i * 16
            dump.push([nm.slice(5), i,
              Math.round(a[b + 12] * 10) / 10,
              Math.round(a[b + 14] * 10) / 10,
              Math.round(Math.atan2(-a[b + 2], a[b + 0]) * 180 / Math.PI)].join('@'))
          }
        }
      })
      await fetch('http://localhost:8938/orient-thetas', { method: 'POST', body: dump.join('\n') })
      // ⑤ 还原正式 JSON，保持页签常态
      const blob2 = await (await fetch('/维纳乐园_园区规格.json?ts=' + Date.now())).blob()
      await v.loadFile(new File([blob2], '维纳乐园_园区规格.json', { type: 'application/json' }))
      v.focusTo({ level: 'park' })
      window.__capDone = out.join(',')
    } catch (e) {
      window.__capErr = String(e && e.message || e)
      try { await fetch('http://localhost:8938/__caperror', { method: 'POST', body: 'ORIENT: ' + window.__capErr + '\n' + (e && e.stack || '') }) } catch (_) {}
      window.__capDone = 'ERR:' + window.__capErr
    }
  })()
  return 'started'
})()
