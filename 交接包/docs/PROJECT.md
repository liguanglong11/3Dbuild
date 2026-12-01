# 维纳乐园陈设工具链 · 项目运行手册（PROJECT.md）

> 交接背景、文件地图、技术路线、回归体系见 [交接README.md](../交接README.md)；迭代战史与踩坑见 [待办.md](../待办.md)。
> 本文件只记「接手后新增的事实」：环境、命令、决策、坑。新会话优先读这里，不必回翻历史。

---

## 一、环境事实（2026-12-01 接手时实测）

| 项 | 值 |
|---|---|
| 工作目录 | `/root/3D建模`（**git 仓库根**） |
| 项目根 | `/root/3D建模/交接包`（build/引擎/回归脚本都在这里，脚本内 `cd "$(dirname $0)/.."`） |
| 系统 | Debian 12 Linux 容器；**无 `lsof`、无 `caffeinate`**（run_all 已改为 bash `/dev/tcp` 探活） |
| node | v22.23.5 |
| python | 3.11 + Pillow 9.4（`diff.py` / `check.py` 依赖） |
| playwright | 1.65.1，浏览器在 `/root/3D建模/.pw-browsers`（chromium 1255），需 `PLAYWRIGHT_BROWSERS_PATH` 指向它 |
| three | r186（0.186.0），裁剪包；addons 见 `vena-park/vendor/three-addons/` |
| 回归基线 | v24（主套件 21 机位 + orient 双闸门）；数据 JSON md5 `dad056b4…`、构建产物 md5 `f8ec5b62…` |

> 渲染器交付物 = `维纳乐园_离线渲染器.html`（构建产物，**不要手改**）；正源 `viewer/viewer.js`。

## 二、常用命令

```bash
cd /root/3D建模/交接包

# 构建（默认：产物逐字节稳定，改渲染器后必跑）
node viewer/build.mjs
# 构建（含 three addons：postprocessing/shaders/RoomEnvironment → window.THREE_ADDONS）
node viewer/build.mjs --addons --out=/tmp/addons.html
# addons 冒烟（headless，验 composer 链 + PMREM 能构造并渲染一帧）
PLAYWRIGHT_BROWSERS_PATH=/root/3D建模/.pw-browsers \
  node regression/headless/addons_smoke.mjs /tmp/addons.html

# 快闸门（约 40s，全自动，无需人工粘贴）：引擎14层重应用 → 重建 → orient 108 件数值闸门
bash regression/run_all.sh --fast

# 全量回归（需真机浏览器页签 + 人工粘贴两段 JS，约 15min）
bash regression/run_all.sh [--skip-apply] [--save-baseline]

# 重新 vendor three addons（升级 three 时）
npm pack three@0.186.0 && tar xzf three-0.186.0.tgz -C /tmp/three186
node tools/vendor_three_addons.mjs /tmp/three186/package/examples/jsm
```

## 三、决策记录

1. **addons 走 vendor 目录，不走 `npm i postprocessing`**：产物必须单文件离线、IIFE 内联；npm 版与 r186 内核版本漂移 + ESM 双重实例风险。vendor 目录带 `MANIFEST.json`（入口清单 + 文件清单 + 版本），`build.mjs --addons` 按 import 闭包做拓扑序内联，**闭包里出现非 `three` 的第三方依赖会直接报错**（防止悄悄引依赖）。
2. **`--addons` 默认关**：默认构建必须与基线产物逐字节一致（md5 `f8ec5b62…`），保证「改动 = 0 回归」可验证。S1 落地时改为默认开，并按下面第 3 条重采基线。
3. **S1/S2 的基线策略**：接 composer/环境光会改变颜色管线（ACES 输出要靠 `OutputPass` 复现），21 机位必然全变 → **S1+S2 一次做完、只重采一次基线**（FAIL 轮 → 目检 diff → `--save-baseline` → 终验全 0.0）。
4. **headless 只做数值/结构断言，不做像素基线**（实测结论）：Playwright+SwiftShader 与 GPU 基线差 0.07%~0.40%，超 0.1% 阈值；且单机位约 60s（全量 21 机位 35min+），不可用于日常像素回归。可用的场景：`orient_numeric.mjs`（108 件 theta 数值闸门，秒级）、addons 冒烟、非全黑/几何探测。

## 四、坑（本次新增）

- **`regression/diff.py` 缺基线会静默落盘**：`save_base or not os.path.exists(ref_p)` → 直接写 `regression/baseline/<name>.png` 并报 `BASELINE`。若把 orient 产物（`om-*`/`cu-*`）和主套件产物一起丢进 `/tmp`，会凭空在 `regression/baseline/` 造出 `om-*.png` 假基线。**相位之间必须清 `/tmp/*.raw /tmp/*.b64`**；发现误落盘就 `git checkout -- regression/baseline/` + 删未跟踪的 `om-*.png`。
- **`.gitignore` 带斜杠的 pattern 锚定仓库根**：仓库根从 `交接包/` 上移一层后，`regression/baseline/diff-*.png` 失效，必须写 `交接包/regression/baseline/diff-*.png`。
- 无 `lsof`/`caffeinate`：run_all 的 `caffeinate` 调用已 `|| true` 兜底；端口检测已改 `/dev/tcp`（原 `lsof` 在容器里恒失败 → 会反复"拉起"服务）。
