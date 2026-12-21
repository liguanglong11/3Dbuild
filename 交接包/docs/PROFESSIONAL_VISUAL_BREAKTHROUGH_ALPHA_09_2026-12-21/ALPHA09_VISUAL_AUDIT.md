# Alpha 09 · Alpha 08 实际媒体视觉审计

- 日期：2026-12-21
- 审计对象：Alpha 08 的 7 张静帧、2 段视频、`kiln-co.blend` / `kiln-co.glb` 及构建与渲染脚本，而非沿用 Alpha 08 的自述。
- 方法：`modlens_read_image` 视觉桥对 7 张 1400×900 静帧逐张查看；对漫游/宣传片做 8 帧抽帧查看（拼成 contact sheet）；用 Pillow 统计亮度/高光裁剪；阅读 `build_kiln.py`、`render_kiln.py`；用 `ffprobe` 核对视频规格。Alpha08 原图只读复制到本轮的 `generated/baseline_original/`。
- 局限：这是**工具辅助的自我审计**，不是独立专业评审，不是人类视觉复核，也没有逐帧审计全部视频。视觉桥对 GIF/连续运动与音频质量未作判断，下文不声称已审。

## 7 问审计（直接回答）

1. **它实际看起来是否达到“专业商业室内视觉”？** 没有。视觉桥在 hero、studio、tea、entry 中反复把它描述为“3D rendered / minimalist 3D render / clean abstract”，而不是照片级商业空间。k-detail 只是一只白色圆柱放在白色台座上，材质被读成“蜡/塑料/陶瓷”三者不确定。
2. **直接可见的缺陷是什么？** 过度曝光与高光裁剪；大面积平色/无明显纹理；几何体块化（桌子、凳、窑炉、植物、器物）；陈设和经营内容缺席（无菜单、品牌、茶具/食物、工具和生活痕迹）；玻璃和反射弱；gallery、tea 两图的近景被虚焦绿植遮挡；gallery 右侧还有无法归属的黑色大块。
3. **问题主要在模型、材质、灯光、镜头还是后期？** 主因是**几何体块化 + 程序化平色材质 + 缺乏内容**，灯光/曝光把这些问题放大，镜头构图在 gallery/tea 又制造了遮挡。不是“再加滤镜”能解决的。
4. **有没有过曝证据？** 有，而且是量化事实：hero / entry / studio / gallery / tea 的平均亮度分别是 0.854 / 0.887 / 0.820 / 0.764 / 0.772（0–1，sRGB 近似），完全裁剪（RGB 任一通道 ≥0.99）像素比例分别是 18.64% / 27.39% / 29.51% / 11.86% / 19.57%。详见 `evidence/audit-metrics.json`。
5. **为什么像简化 3D？** `build_kiln.py` 的 19 个材质全部是 Principled 纯色+标量粗糙度/金属度，仅 6 个加了一层 Noise→Bump，**没有任何颜色/法线/粗糙度/置换图**；家具和器物由 box/cylinder/sphere 堆叠，例如凳子是一根中心圆柱腿，植物是 8 个压扁椭球叶，窑炉是带发光条的盒子。场景 608 个对象并不等于有细节；它没有语义产品、工艺细节、真实尺度锚点。
6. **AI 能救什么，不能救什么？** AI 可以辅助调色、做 2D 氛围或细微锐化/去噪；但若用 inpainting 把体块家具改成“像真的”，就会移动/删改既有家具与结构，违反设计保真；把近景绿植抹掉更是直接删除设计物品。**AI 不能可靠地把原始 box geometry 变成结构一致、可复用、可追溯的三维资产**。本轮 AI 图像工具不可用（缺 API key），且未获授权付费调用，因此 C/D-AI 路线记 BLOCKED，不伪造结果。
7. **Alpha 09 的最小突破路径？** 在冻结的几何/布局和三视图机位下，(a) 用 CC0 的 PBR 贴图与 HDRI 重做材质/灯光/曝光；(b) 重建或补齐家具、陶器、灯具、植物、茶具、蛋糕、书、工具等真实内容；(c) 修复 gallery/tea 机位遮挡；(d) 用设计保真检查确认没有移动墙、洞口、家具。然后再判断视觉质量是否真的改变，而不是用“对象数量”自证。

## 逐张静帧（视觉桥摘要 + 自审判断）

| 文件 | 视觉桥看到什么 | 审计判断 |
|---|---|---|
| k-hero.png | bright minimalist interior, white pedestals, pastel geometric objects, stylized plant, overexposure upper left, “unnaturally smooth”; floor material ambiguous | 过曝、无纹理、无产品与生活内容；构图能读但没有商业品牌氛围 |
| k-entry.png | pastel geometric objects on white pedestals, large wall shadow, beige shelving, glass partition; function ambiguous | 与 hero 内容重复，缺少入口识别/标识；高光比例 27.39% |
| k-studio.png | long dark work tables, round stools, blocky machines / kilns, overexposure left; equipment ambiguous | 桌椅和窑炉/设备未达到可识别工艺精度；没有工具、泥料、作品与课程痕迹 |
| k-gallery.png | large blurred light-green foreground shape and jagged black shape right; pastel objects; soft diffuse light | **明显构图缺陷**：位于 (19.4,0.6) 的 plant 距 camera (19.4,0.8,1.5) 仅约 0.2m；黑色块来源未查明，不能当作创意元素 |
| k-tea.png | long light-wood counter, identical stools, pendant lights, foreground amorphous green object, black shape top-right | tea camera (6.2,1,1.45) 距 plant (6.2,0.6) 仅 0.4m；茶吧没有茶具/菜单/品牌/茶点，只有成排重复凳子 |
| k-detail.png | white cylinder on white pedestal against grey wall; material could be wax/plastic/ceramic | 特写反而暴露材质问题：没有釉面变化、手作痕迹、颗粒/粗糙度信息 |
| k-axon.png | isometric white cutaway on black; function ambiguous; small details indistinct | 轴测只作形体说明，不能补足透视效果图的材质/内容可信度 |

## 工程根因（源码级证据）

- `build_kiln.py`：材质定义集中在一行（19 个），除 6 个带 `Noise → Bump` 外全为纯色 Principled；无 `ShaderNodeTexImage`、无 normal map、无 roughness map、无 displacement map、无 HDRI。
- 家具/器物代码使用 `primitive_cube_add` / `primitive_cylinder_add` / `primitive_uv_sphere_add` 的简单堆叠；ceramics 由 `cyl`+`sph` 两件或一球构成；plant 用 8 个椭球；没有家具四腿、倒角/圆角、布艺、五金、印刷品等。
- 照明：`ShaderNodeTexSky` 设置为 Nishita + 0.5 strength，另有 sun 3.5；十组灯具是 45/120/140/220W 的 point/area 光源，没有按曝光补偿 → 画面整体白到高光裁剪；没有 HDRI/软反射环境，也没有窗光 portals。
- 渲染：`sc.cycles.samples=24`，`use_denoising=True`，AgX medium high contrast，未设置 exposure，无 DoF、无 compositor、无摄影后制。
- 玻璃：单一 `glass` 材质 transmission .92、淡蓝 base color、roughness .06；没有更细的折射/反射控制。
- 视频：walkthrough 1920×1080、10fps、165 帧、16.5s；promo-with-sound 1920×1080、24fps、585 帧、24.4s。抽帧可见大量粗体标题/暗色覆盖压住画面，镜头的“活动感”没有带来材质、陈设或摄影质量的提升。源帧 1280×720 上采样情况沿用 Alpha08 报告，未重新独立验证。
- 关键设计约束（须保留）：20×12m 壳、3.8m 净高、4 柱（x=6,14 / y=4,8）、11 分区共 240m²、13 个开口、69 件家具设备；入口 E1 在 x=9–11，E2 在 x=17–18；设计概念为“窑在中心”，窑房对教学区与展廊采用玻璃墙。

## 归因表

| 缺陷 | 主因 | 次因 | 可用校正 | 不能用的“校正” |
|---|---|---|---|---|
| 过曝/高光死白 | 灯光+曝光 | 后制缺失/未用 AgX exposure | 重调灯具功率、HDRI、曝光、曝光补偿 | 2D 提亮/压暗无法恢复已裁剪细节 |
| 平色/无纹理 | 材质（19/19 无图） | 灯光太平 | PBR 颜色/法线/粗糙度/置换图；PBR 受光 | 单加滤镜或噪点会显得更假 |
| 体块家具/器物 | 几何 | 材质/灯光 | 精修网格、倒角、真实 CC0 模型、lathed 陶器 | AI inpainting 会改设计实体，不能视为原模型修正 |
| 无产品/生活内容 | 内容 | 品牌系统 | 茶具、蛋糕、书、工具、窑具、陶器、植物、标识 | 用 AI 编造未经验证的商品或结构 |
| gallery/tea 前景绿植遮挡 | 机位与近景物距离 | 植物几何夸张 | 重取景（固定新基准）或降低植物尺寸；几何不动时先改机位 | 用 AI 抹掉植物（等于删除设计物品） |
| 玻璃弱反射/发蓝 | 材质/环境 | 采样 | HDRI、改进玻璃、增加 bounces | 只加高光笔刷 |
| 细节特写无手作感 | 几何/材质 | 灯光 | 真实模型+贴图+釉面/泥料微表面 | 仅改对比度 |
| 视频标题遮挡/重复 | 规划与后期 | 底层静帧 | 先有静帧突破再重剪/重渲 | 用转场掩盖底图质量不足 |

## 结论

Alpha 08 是**完成度较高的方案级 3D 体块稿 + 图纸/视频包装**，不是商业室内视觉的完成稿；原有 7 组质量门全部未达标与本审计一致。Alpha 09 必须保留其设计结构，而把“体块/程序色/强光”换成“真实材质/可控摄影光/有语义的产品与生活内容”，才可能产生真正的视觉突破。本审计只推导方向，不把预训练模型的观感当作专业认证，也不把“更多对象/更多贴图”当结果。
