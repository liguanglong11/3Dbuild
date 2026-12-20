# F · 性能设计与基准测试方案

> 本轮 **VERIFIED** 的基线测量 + **PROPOSED** 的目标。所有“目标”数字都只是起始预算，必须通过基准测试校准；
> 不能当成已经达到的指标。

## F1. 本轮实测基线（2026-12-20，Apple M1，Node 20.19.5）

| 指标 | 实测 |
|---|---:|
| `维纳乐园_园区规格.json` | 3,695,082 B |
| 其中 base64 GLB 资产（2 条） | **3,085,688 B = 83.5%** |
| 去掉 base64 后的 minified JSON | 543,008 B |
| 原 JSON gzip(9) | 2,224,714 B |
| 去 base64 后 gzip(9) | **125,039 B（原 gzip 的 5.6%）** |
| `readFileSync` | 2 ms |
| `JSON.parse` | 13 ms（3 次 29 ms） |
| `JSON.stringify` | 9 ms → 3,320,628 B |
| 对象 | 9 建筑 / 17 层 / 51 房间 / 987 室内摆件 + 350 园区摆件 = 1337 |
| git 仓库 | `.git` ≈ 690 MB；最大 2 个 blob 86.4 MB + 66.8 MB（LibreDWG 二进制）；全历史 213 commits |
| 首帧/构建 | 本轮**未测**（只读代码：`rebuild()` 每次 `disposeScene()` 全场景重建，`viewer.js:5746`）|

**结论**：当前“大”的根因是 **base64 内嵌资产** 而非语义量；解析本身不是瓶颈（13ms 级）。
所以性能第一优先级 = 资产外部化（content-addressed）+ 按需读取 + 增量重建，而不是换数据库/压测协议。

## F2. 访问分层（L0–L3 的建议版；不是机械照搬）

**这里有两根正交的轴，必须分开：**

- **真值状态轴**：canonical / source-asset / derived（见 04 §D1）；
- **访问层级轴**（下表）：可被读取的粒度。

| 层 | 内容 | 大小预算 | 谁读 | 加载策略 |
|---|---|---:|---|---|
| **L0 · Manifest** | id/version/revision/stats/outline/capabilities/part list | 5–20 KB；100k 实体也控制在 ~100 KB（聚合）| 所有 Agent 的第一读 | 常驻内存 |
| **L1 · Task slice** | query 返回的 entity 投影/关系/少量 constraints | 一页 ≤16 KB；默认 20 条 | Agent / 查询工具 | 按需；cursor |
| **L2 · Precise** | 精确参数、完整属性、几何定义、实测尺寸、关系闭包 | 单对象 KB–几十 KB；按对象/邻域 | kernel/domain solver | 按 id 取；不外泄 bulk |
| **L3 · Assets/Derived** | mesh、图像、渲染、分析、索引 | MB–GB | renderer/solver | 不进 LLM 文本；artifact ref |

**建议**：`L0` 由 manifest 直接提供，**不另做第二份顶层索引文件**（避免漂移）；
大项目时 manifest 中 `outline` 用聚合（counts by building/level/type），详细索引放 derived 的 sqlite。
正式命名可改叫 `access tiers` 而非 L0–L3，因为业界“LOD”被用于几何精度（本文件用 rep LOD 表示几何）。

## F3. 架构约束（性能即设计）

1. **不读整份项目**：`project.manifest` 只读 stats/outline；`query.entities` 带 fields/limit；默认不分页全表。
2. **按需 content-addressed**：entity→ asset/hash；未读 asset 不下载；不 base64 顶到 JSON 里。
3. **增量失效**：`revision` 变化的 dirty 闭包；派生结果 key=`H(revision subset, toolVersion, params)`；命中缓存闭包不重算。
4. **一次修改不重建全部**：kernel 上 diff 只触及几个 entity → geometry cache/validators 仅重算受影响项 + 依赖；
   `viewer` 的 current `disposeScene()` 全重建要逐步淘汰（A2）。
5. **惰性/可流式**：L1（index/outline）先出；L2 几何后台加载；L3 视觉不阻塞可交互时间。
6. **流式进度 & 取消**：长操作是 job（`jobId` + `status` + `cancel`），不堵 tool 调用。
7. **并行**：读取/几何构建可 worker pool；同一 project 写作串行（revision CAS），读多写少。
8. **去重**：同一几何/材料/模板按 hash 只存一份；instanced props 仍保留（已有）。
9. **不要把“换成 SQLite”当性能方案**：SQLite 只是可删的派生索引；A1 先 benchmark 再决定是否值得。
10. **byte/token budgets**：每工具调用有限额/字段投影/兜底摘要；超过 → E_BUDGET，而不是无返回。

## F4. 初始性能目标（**PROPOSED，待 test 校准**）

参考尺寸：**S** ≈ 当前维纳（1337 摆件/51 房间）；**M** ≈ 1 万实体；**L** ≈ 10 万实体。

| 指标 | S | M | L | 备注 |
|---|---:|---:|---:|---|
| manifest parse（warm）| ≤30 ms | ≤50 ms | ≤150 ms | 不用读 entities |
| L0 大小 | ≤20 KB | ≤50 KB | ≤100 KB | 聚合 |
| `query.entities` p95 | ≤20 ms | ≤50 ms | ≤150 ms | 20 条投影/page |
| 首屏可交互（warm）| ≤1.5 s | ≤3 s | ≤6 s | M1；LOD/延迟 |
| 冷启动到首屏 | ≤3 s | ≤5 s | ≤10 s | 含启动、非首卡 |
| 单对象 preview-validate（不涉几何）| ≤100 ms | ≤150 ms | ≤300 ms | 无 commit |
| 单对象几何 rebuild（简单 primitive）| ≤200 ms | ≤500 ms | ≤1 s | LOD 可延迟 |
| 单对象几何 rebuild（Manifold 布尔）| ≤1 s（典型）| — | — | 需实测 |
| 增量保存（一个 changeset）| ≤100 ms | ≤300 ms | ≤1 s | 不重写全项目 |
| 全量重建（作为对照/回归）| ≤10 s | ≤60 s | — | 不允许在用户热路径 |
| AI 一次修改任务读取量 | ≤50 KB | ≤80 KB | — | 全工具响应累计 |
| AI 典型任务工具调用 | ≤30 次 | — | — | 含查询/提案/验证 |
| AI 任务端到端（1 次修改，含验证）| ≤3 min（本地/云端模型依赖）| — | — | 模型时间不计预算前需分列 |
| AI 任务首次提案有效通过率 | ≥70%（要定义基准与模型）| — | — | 不是性能，但同套 benchmark |

**注意**：
- “≤”是**软预算/门禁**，实际必须 M1 上测，记录 warm/cold、缓存、数据版本、backend 版本。
- 涉及 LLM 的时间/Token 受模型/provider/网络影响，要分开测量（只算我们系统的耗时；另报 provider 时间）。
- 不要以“把文件变小”置换精度（04 §D4：精度层级是语义定义，不允许有损）。
- LOD 的视觉变化有独立 preview，不是随便降采样。

## F5. 基准测试方案（F-Bench v0.1）

### F5.1 数据集
- **S0**：当前 `维纳乐园_园区规格.json`（通过 legacy adapter/去 base64 版本）——对照真实旧数据。
- **M1**：程序化生成（确定性 seed）10 万实体 / 10 建筑 / 1000 房间 / 1 万陈设（结构真实比例）。
- **L1**：10 万对象；另加 1 个 100MB 外部 asset/1 个 20MB Sky/若干 4K 贴图。
- （可选）**砚坪乐**：989KB、含园区构件；**马丁** 328KB。用于跨项目形状的泛化性。
- 所有这些 fixture 只是基准，**不是**业务数据，不进生产 truth。

### F5.2 测量脚本/流程（建议路径 `tools/bench/`）
1. `bench/cold.mjs`：清空 OS 缓存（需谨慎；或不强求），启动进程→读 manifest→build index→调用 `project.manifest`；
   记录墙钟、CPU、peak RSS、IO bytes。
2. `bench/query.mjs`：2k 随机 `query.entities`（seed 固定）→ p50/p95/p99，结果字节量。
3. `bench/edit.mjs`：单 entity patch 的 `propose` + validate；`commit`；`diff`；量测；“1 个/ 10 个/ 100 个”规模。
4. `bench/geometry.mjs`：几何 rebuild 1/10/100 实体、Manifold `subtract` 1 次（墙开洞）与 no-op 重算，缓存命中 vs miss。
5. `bench/save.mjs`：单次增量保存 bytes written + ms；`commit` 的 fsync/复制成本。
6. `bench/ai_task.mjs`：固定任务列表（如“把 B1 一层分 3 个业态并出体检/算量/成本”），记录
   `read_bytes`、`tool_calls`、`llm_tokens`、`wall_ms`、`revision_conflicts`、`validation_errors`、`success`。
7. `bench/startup.mjs`：若保留 `MAIBuild.html`：读 `console` 的 `构建/首帧` 日志（看 `viewer.js` bootMs）——
   最好用 Playwright Performance+Memory；记录 GPU/后端。
8. `bench/compare.mjs`：输出 JSON (`bench/results/YYYYMMDD-<sha>.json`)，CI 里存 artifact。

### F5.3 测什么（至少覆盖用户要求）
- 冷启动/热启动；索引读取；首次可交互时间；
- 局部对象查询；局部模型修改；几何重新生成；增量保存；
- AI 完成典型任务的读取量、工具调用次数、计算时间；
- 还要：峰值内存、写入文件 bytes、缓存命中率、失败/重试、并发读写冲突。

### F5.4 通过标准（A1/A2 阶段）
- F-Bench 能一键跑；结果有 JSON + 对照上一轮 baselines；与 hardware/OS/node/backend 版本一起记录；
- 性能回归>20% 要能触发告警（CI 可选）。
- 对 §F4 的每项目标填“measured/未达/需校准”；不达标先解释原因，不偷偷改口径。

## F6. 反模式（禁止）

- 用 single huge JSON 取代 buffer 问题（还是 O(N) 全读）；
- 不设分页 `limit`，让 Agent 读整表；
- 用截图 base64 塞进 tool result → 一次吃光 token；
- 把 derived 缓存写进 canonical/git 反复变大；
- 换数据库/加“向量库”却不测查询分布；
- 每次小改都 `disposeScene` 全场景重建；
- “测最有利的 warm ms” 不测冷启动/内存/bytes。
