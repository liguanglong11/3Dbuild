# MAIBuild Visual Intelligence Layer — Alpha 11 初步架构建议

**状态：原型设计 / 未接生产 / 未合并 core。** 本文把本轮的实际实验（LuxCore、FSRCNN、失败/重试、设计保真）抽象成可替换的视觉生产系统。不是生产承诺，不是已实现的完整服务。

## 1. 为什么需要这一层

Alpha09/10 证明：KILN & CO 的**设计/几何/布局是准确的**，但视觉继续逼近客户级摄影需要外部能力。Alpha11 的实测进一步说明两件事：

1. 工具本身不能直接替换 Blender：LuxCore 能跑，但因材质节点不兼容和曝光不一致反而更差；
2. AI 的“更强”必须分开看：FSRCNN 提高分辨率/边缘清晰，但没有带来新的物理光照和摄影级真实感；云编辑/重绘因为缺 API key 没有实际发生。

因此架构必须把 **设计保真** 与 **视觉质量** 当作两个独立闸门，并把所有外部工具当作**可替换适配器**而不是核心依赖。

## 2. 数据与职责边界

| 层 | MAIBuild 原生职责 | 外部可替换能力 |
|---|---|---|
| **Design Authority** | MBP 模型、设计 revision、几何/物料、69 家具锚点、4 相机、原设计意图；不可变快照 | 无 |
| **Reference Bundle** | 从 Blender 导出相机矩阵、焦距/构图、深度、法线、材质 ID、对象 mask、线性/色调参考 | 可选外部渲染器的 USD/glTF 交换、外部 AI 的 depth/normal reference |
| **Render Adapter** | 统一 job 输入（版本哈希、相机、分辨率、质量预算） | Cycles、LuxCore（已测）、Unreal/D5 等（未测）；AI 超分/局部增强 |
| **Design Guard** | 硬性结构检查：建筑哈希、家具锚点、相机参数、mask/边缘/文本/目标区域 diff | 无 — 不允许外包为“看漂亮就行” |
| **Visual Evaluator** | 12 维 rubric、视觉/证据记录、自评与 FAIL 原因 | 可接专业评审、独立模型，但只作证据，不替代人工签署 |
| **Asset & Licence Registry** | 每个资产/模型/引擎的 URL、版本、SHA、许可、attribution、model release、使用范围 | 合法图书馆、扫描/摄影、HDRI、动作库、商业 AI 服务 |
| **Job Orchestrator** | 版本化 job、预算/授权、失败分类、可重试、全部尝试留痕、人工批准 | 外部任务队列/API；不能隐藏失败或修改历史 |
| **Review & Release** | 独立评审、客户端签署、发布/回滚 | 外部 art director/摄影指导/法务 |

**一句话：设计权威永远在 MAIBuild；外部工具产出的是候选图像，不能改变源设计或自行宣布通过。**

## 3. Adapter 契约（建议最小接口）

```ts
type VisualAdapter = {
  id: string;                    // "cycles.blender45", "luxcore.blendluxcore2.10.2", "fsrcnn.opencv410"
  version: string;
  kind: "renderer" | "ai_enhance" | "asset_source" | "finish";
  capabilities: string[];        // path_trace, denoise, depth_ref, alpha...
  inputs: ("blend" | "usd" | "exr" | "png" | "depth" | "normal" | "mask")[];
  auth: "none" | "local" | "user_authorized";
  costClass: "free_local" | "paid" | "unknown";
  probe(): AdapterProbe;         // runtime availability + missing dependencies
  prepare(ctx: JobContext): PreparedJob;
  run(prepared: PreparedJob): VisualAttempt;   // always returns log + artifacts
  verify(attempt: VisualAttempt, refs: ReferenceBundle): VerificationResult;
  cleanup?(): void;
};
```
- **Job** 字段：`job_id`, `design_revision_hash`, `camera_set_id`, `adapter_id`, `version`, `settings`, `seed`, `budget`, `approval`, `input_bundle_hash`.
- **Attempt** 不可覆盖：每次 call 都有 `attempt_id`, `started_at`, `status`, `error_code`, `artifact_sha256`, `elapsed`, `cost`, `notes`。
- **退出码/错误码**：`OK`、`BLOCKED_AUTH`、`BLOCKED_DEPENDENCY`、`BLOCKED_COST`、`ADAPTER_INCOMPATIBLE`、`STRUCTURE_CHANGED`、`QUALITY_REGRESSION`、`NETWORK_FAILED`。浏览器/无密钥错误不能变成“无结果即成功”。

## 4. 设计保真检查（两条独立轨道）

### 4.1 Source-level（硬性，优先级最高）
1. 设计快照 revision + camera set 哈希。
2. 在 3D 场景内检查 45 建筑 mesh bounds/hash、69 家具锚点（≤0.01m）、墙/柱/门窗/开口、相机内外参。
3. 外部渲染前确认渲染 adapter 只读，不存源文件；对比 source/output 的 asset manifest。
4. 任何结构变化 → **REJECT**，无论图像多漂亮。

### 4.2 Image-level（出图后）
- 对齐 F′/D′ 的同机位参考，输出差异 heatmap、Canny 边缘 1px 对齐、区域 mask/文本/对象统计。
- 对 AI 前后：记录 MAE、PSNR、SSIM；但**只作痕迹证据，不能替代 source-level 检查**。
- AI 局部编辑必须传 depth/normal/material-ID/visibility masks；生成后每个编辑区域做 object count / anchor / text / boundaries 抽检。
- 多视角一致性：同 `look_id`/LUT、逐视角同一相机与光源语义；AI 处理逐视角后必须重查跨视角同一对象的形状/颜色/位置。单视角 SSIM 不能证明多视角一致。

**本轮真实结果**：A1 FSRCNN 源结构无编辑，四视图 SSIM .961–.971、Canny 1px precision .971–.979/recall .742–.887 → “broad structure preserved, not proof”。X1 LuxCore 源几何未动但材质外观不兼容 → **结构 PASS + 视觉等价 FAIL**，两者分开记。

## 5. 视觉质量与评分

采用用户指定的 12 维：材质真实感、光照阴影、摄影表现、空间尺度、商品陈列、环境生活感、人物真实感（适用时）、照片级真实感、原设计保真、多视角一致性、自动化、可复现性。记录在 `evidence/evaluation.json`。

- 质量评分只是一部分；**独立评审/模型自评 ≠ Human 签署**。
- 设计保真不是加分项而是准入门：先过结构闸门，再谈美观。
- 每张图配证据（远/中/近、缺陷放大、失败迭代）；不允许只留最好一张。
- **客户端级门槛**：独立 art director/摄影指导审核 + 源级设计校验 + 图像结构检查 + 许可/release 通过；本轮三者都未齐全。

## 6. 失败检测与自动重试策略（建议）

| 失败类别 | 例子（本轮） | 自动策略 |
|---|---|---|
| `BLOCKED_AUTH` | edit_image 缺 Gemini key | 停止、展示用户操作（设置 provider/批准），不重试、不换密钥、不偷换服务 |
| `BLOCKED_DEPENDENCY` | Real-ESRGAN 权重下载失败 | 退避重试 2 次；后 fallback 到其他已批准 adapter 并把 fallback 标明 |
| `ADAPTER_INCOMPATIBLE` | LuxCore 缺材质节点/曝光偏暗 | 1 次兼容性修复（use_cycles_nodes、曝光预览）；仍失败 → fail，不自称“已比较成功” |
| `QUALITY_REGRESSION` | LuxCore 颗粒/高光 > 阈值 | 保留失败 attempt，回退到上一 best；记录原因 |
| `STRUCTURE_CHANGED` | 后续 AI/外部 renderer 改变窗/家具 | 硬拒绝；用 mask/源级 diff；不回滚设计，保持原场景 |
| `NETWORK_FAILED` | 下载 stall | 重试/换合法镜像；失败记录，不能算结果 |

自动重试只对**可恢复、无结构风险**的失败；认证/费用/法律/设计风险必须人工批准。

## 7. 多视角一致性管理

- 固定 **Camera Set** 与 **Look Revision**（曝光、色调、AgX/胶片曲线、LUT）。
- 一次 job 输出至少四固定视角，每视角保存同一 design revision 和同一 material state snapshot。
- 跨视角对比同物件（陶瓷、窗、挂画、柱）形状、颜色、材质归类和可见性；若用 AI，优先使用**3D 生成/同一参考 bundle**，而非各视图独立自由生成。
- 单视角改善若无同视角 baseline 对照、无其他视角检查，不能替代多视角一致性。

## 8. 外部工具适配器登记（本轮实际）

| adapter | 状态 | 实际结果 | 下一步 |
|---|---|---|---|
| `cycles.blender45` | 核心 baseline | F′/D′ 4视图 | 保留；材质/摄影继续深化 |
| `luxcore.blendluxcore2102` | 已安装/跑通 4视图 | 更差：节点不兼容+噪点+曝光；不采用 | 做专用 USD/材质重写前不再耗时间调曝光 |
| `fsrcnn.opencv410` | 已跑四视图 4× | 微小清晰度增益，非质变 | 可作本地可选增清；不作为设计保真依据 |
| `realesrgan.ncnn` | 二进制有、权重下载失败 | 未运行 | 等可用权重重试 |
| `cloud.edit_image` | 无凭据 | blocked | 用户授权 provider 后做参考控制/局部编辑实验 |
| `unreal`, `d5`, `twinmotion`, `vray`, `corona` | 资料研究 | 未装未跑 | 先做 licence/GPU/账号决定，USD/材质兼容小样 |

## 9. 产品化分层与优先级

### 可立即原型（无需付费/账号）
1. `Job/Attempt` JSONL ledger + source hashes。
2. Design Guard v0：继承的 45/69 + 相机参数 + AI 结构指标。
3. Adapter wrapper：`render_luxcore.py`、`fsrcnn` 批处理、`render_views.py`（本轮已有代码）。
4. Asset/Licence registry JSON（本轮已有继承+新工具）。

### 需要投入或授权
5. **P0 AI**：Cycles 参考 bundle（depth/normal/material-id/object mask）→ 受控局部增强/重绘；只允许在 mask 内，自动结构检测 + 独立评审。当前没有 provider/模型所以**未测试**。
6. **P1 External renderer**：Unreal/D5/Twinmotion/V-Ray/VRC 之一需确认 licence、账号、GPU；优先 USD/材质转换的**小样测试**，不再盲试。
7. **P2 Assets/people**：有 release 的真实摄影或专业扫描/rig/mocap；当前 Alpha10 的 xoio/Ten24 结论继续有效。
8. **P3 Production**：评审、费用/许可、颜色管理、多视角分发、可回滚发布。

**最值得下一阶段投入的技术方向**：**3D-reference-conditioned local AI refinement**（相机/深度/法线/材质/对象 mask 驱动的局部增强），因为它是同时追求“照片级提升”和“设计不改”的最直接路径。其次才是外部实时渲染器的 USD/material 适配；不建议继续在无材质兼容证据时盲调 LuxCore 曝光。

## 10. 本轮原型 vs 生产能力

| 能力 | 本轮状态 |
|---|---|
| 外部 renderer adapter（LuxCore headless） | 实验脚本；有重复命令；不生产稳定 |
| AI super-resolution adapter | 可批处理 4 视图；轻量本地 |
| 视觉质量自评/记录 | 有 JSON + visual evidence；非独立 |
| Design Guard | 继承源证据 + AI SSIM/metrics；未自动化生产线 |
| Asset/licence registry | JSON 手工；未接采购/法务 |
| 多视角管理 | 4 固定视角同源；没有生产 job 系统 |
| 自动重试/成本/审批 | 仅设计建议 + 人工决策；未实现 orchestrator |
| 可替换性 | 接口契约提案 + 2 个可运行脚本；未产品化 |
| 生产部署/核心主分支变更 | **无**（仅隔离 worktree/分支实验） |
