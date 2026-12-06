// 回归截图采集器 —— 在渲染器页面内执行（经 InAppBrowser evaluate 或控制台粘贴）
// 依赖：① 静态服务 8937（shots.json 同源获取）② 截图接收服务 8938（POST 保存 <产物目录>/<name>.<宽>x<高>.raw，
//        产物目录由 REG_ARTIFACTS 决定，缺省 regression/tmp）
// 用法：全文粘贴执行后立即返回 'started'（全流程约 25s，超过 evaluate 15s 时限故后台点火），
//       轮询 window.__capDone 有值即完成（'ERR:' 前缀=失败，窗口.__capErr 有详情），然后跑 python3 regression/diff.py
// 原理：默认帧缓冲 render 后 gl.readPixels 直取 RGBA（与建基线时同一路径，像素级可复现）。
//       前提：采集期间渲染器页签必须在面板中可见、桌面不休眠（隐藏页签的画布背面会被 Chromium
//       回收，表现为首帧正常、后续帧全黑）。run_all.sh 已自动 caffeinate 防休眠；
//       若仍见「RT/采集全黑」报错，请把浏览器页签切到前台再重试。
(function __regCapStart() {
  window.__capDone = null
  window.__capErr = null
  window.__capRun = (async function () {
    try {
      const v = window.__vena
      if (v.setAutoExplode) v.setAutoExplode(false) // 采集时不要让「进建筑」把楼层摊开（建筑级机位按原样出图）
      // shots.json 抓取带重试（服务刚拉起时可能瞬断）
      let shots = null
      for (let a = 0; a < 3 && !shots; a++) {
        try { shots = (await (await fetch('regression/shots.json?ts=' + Date.now())).json()).shots }
        catch (e) { if (a === 2) throw e; await new Promise(res => setTimeout(res, 1500)) }
      }
      // 可选机位过滤（局部重采基线用）：window.__CAP_FILTER = ['07-b1f1-room2-night', ...]
      if (window.__CAP_FILTER && window.__CAP_FILTER.length) shots = shots.filter(s => window.__CAP_FILTER.includes(s.name))
      // 基线口径 1280×720；迭代期可由 driver 注入 __CAP_W/__CAP_H 降分辨率提速（不得用于存基线）
      const W = window.__CAP_W || 1280, H = window.__CAP_H || 720
      // 画布补丁：固定输出尺寸（in-app 浏览器面板收起时 innerWidth=0）
      const r = v.renderer
      r.domElement.getBoundingClientRect = function () { return { x: 0, y: 0, width: W, height: H, top: 0, right: W, bottom: H, left: 0 } }
      r.setSize(W, H)
      v.camera.aspect = W / H
      v.camera.updateProjectionMatrix()
      const gl = r.getContext()
      // 迭代模式（__CAP_FAST）：只关后处理链，不碰阴影。
      // 实测结论（2026-12-03）：关 shadowMap.enabled 会触发全场景材质重编译，而每张机位导航又要重建网格，
      // 净效果 60s/张 → 125s/张，**更慢**；分辨率 1280→960 只快 8%。真正的成本是「每机位重建 + 着色器编译」，
      // 软件渲染下没有便宜的捷径 —— 要快只能上 GPU 或减少机位。
      if (window.__CAP_FAST) v.setFX(false)
      const wait = (ms) => new Promise(res => setTimeout(res, ms))
      const out = []
      for (const s of shots) {
        v.setNight(!!s.night)                       // 夜景先行（灯光状态机影响渲染）
        v.focusTo(s.focus)                          // 确定性导航（面包屑等价路径）
        await wait(1500)                            // 相机飞行动画 + 聚焦虚化过渡
        if (s.cam) v.setView(s.cam, s.target || [0, 0, 0])
        await wait(1200)                            // 二次飞行就位
        r.setSize(W, H)                             // 防 app resize 覆盖
        v.camera.aspect = W / H; v.camera.updateProjectionMatrix()
        v.renderFrame()
        const bw = gl.drawingBufferWidth, bh = gl.drawingBufferHeight
        const px = new Uint8Array(bw * bh * 4)
        gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px)
        // 黑帧守卫：页签隐藏时画布背面被回收 → 读回全黑（首帧可能正常）
        let black = 0
        for (let i = 0; i < px.length; i += 4) { if (px[i] === 0 && px[i + 1] === 0 && px[i + 2] === 0) black++ }
        if (black / (bw * bh) > 0.995) throw new Error('采集全黑（页签被隐藏？）：' + s.name)
        await fetch('http://localhost:8938/' + s.name + '.' + bw + 'x' + bh + '.raw', { method: 'POST', body: px })
        out.push(s.name)
      }
      v.setNight(false); v.home()
      window.__capDone = out.join(',')
    } catch (e) {
      window.__capErr = String(e && e.message || e)
      try { await fetch('http://localhost:8938/__caperror', { method: 'POST', body: 'MAIN: ' + window.__capErr + '\n' + (e && e.stack || '') }) } catch (_) {}
      window.__capDone = 'ERR:' + window.__capErr
    }
  })()
  return 'started'
})()
