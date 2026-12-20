# A3-1S-F-08 — Legacy Asset Reuse Classification Evidence Completeness

> Round **`3DBUILD-20261220-09`** · 唯一授权任务 A3-1S-F-08 · **HARNESS_REPORTED**
> Base: `e551b62a0d73e75aee1dc7ddfce83ad21aa8329f`（round08 后 main）
> 固定交付 commit / publication commit：见 `state/rounds/3DBUILD-20261220-09.json` 与 handoff round09 record。
> 本轮只修旧陈设“复用分类的证据完整性”。**不改 A/B 方案，不自动复用旧家具，不改旧 JSON / 门墙结构，不启动 A4/A2-1/A2-2。**
> 状态仍 **HARNESS_REPORTED**；不代替 ChatGPT/Human 填写审查、接受字段。
> 指令背景：Human 已接受 A3-1S 限定范围工程交付（Round07 fixed 5de5ac4 / Round08 fixed 7e1da23；ChatGPT 独立审查 PASS_WITH_FINDINGS）。本报告记录该输入；**没有**写 CHATGPT_REVIEWED / HUMAN_ACCEPTED 状态字段。

## 0. 五个必答问题

| 问题 | 答案 |
|---|---|
| 1. REUSABLE 的必要证据字段？ | **6 个字段组**：`uniqueId`、`type`、`originalPosition`、`rotation`、`sizeSource`、`provenance`。类型白名单只是**必要条件之一**，不是资格。 |
| 2. 39 件重新分类后数量？ | **REUSABLE 23 / NOT_REUSABLE 0 / INSUFFICIENT_DATA 16**（与 round08 的表面数字相同，但现在是经强制证据门禁通过的结果）。 |
| 3. 缺失字段是否会被测试可靠拦截？ | **是**。新增 6 项负向测试：缺失/重复 ID、缺失/未知类型、缺失/NaN/越界位置、缺失/NaN 旋转、无效/冲突尺寸、缺失/错误 provenance、白名单但缺位置等，全部降级为 INSUFFICIENT_DATA；97/97 tests pass。 |
| 4. 是否完全没有改变 A/B 方案？ | **是**。未改 `scenario.mjs` / `design.mjs` / `build-a3-1s.mjs` / A/B validation；重算 revisions 仍 A `rev_5a0613…`，B `rev_423a34…`，与 round08 一致；未执行任何 commit/revert 或重新设计。 |
| 5. 原始生产数据与 469 dirty 是否保持不变？ | **是**。旧 JSON sha256 `69c7f89b…7566`；原工作区仍 **469 dirty**（且 `mbp` 下0 dirty）；无 reset/clean/生产写入。 |

## 1. 改了什么（范围最小）

- 重写 `mbp/examples/a3-1s/reuse-review.mjs`：
  - 类型白名单改为**必要不充分**；
  - 增加 per-item `evidence{uniqueId,type,originalPosition,rotation,sizeSource,provenance}` 与 `failedEvidenceFields`；
  - 硬性要求：全部必需证据字段通过 **且** 类型在白名单且无类型特有不足 → REUSABLE；任一不通过 → INSUFFICIENT_DATA；
  - 来源校验：重新计算旧规格 SHA-256；验证 `propSizes` 来源文件 SHA-256；验证 legacy path 可解析到源 JSON 且 id 一致；
  - 输出总审计 `evidenceAudit` / `evidenceRules`；schema 升 `a3-1s-asset-reuse-review/2`。
- 新增 `mbp/test/19_f08_evidence_completeness.test.mjs`（6 tests）。
- 新增 round09 evidence（recomputed 39 classification + audit）、本报告、更新 docs/README/finding/state。
- **未改**：A/B 方案、A/B validation / evidence（round08 原文件保留原样）、旧维纳 JSON、viewer、门墙结构、原 469 dirty。未新增依赖/内核。

## 2. 必要证据字段（最小定义，由代码强制）

来源：`REUSE_EVIDENCE_FIELDS`（`reuse-review.mjs`），机器记录在 `evidence/asset-reuse-review.json.evidenceRules.requiredFields`。

| 字段 key | 必需要求 | 实际39件通过数 |
|---|---|---:|
| **uniqueId** | `entity.id`、`attrs.id`、`legacy.legacyId` 非空、各自在本组旧陈设内唯一，且 `attrs.id == legacy.legacyId` | 39/39 |
| **type** | `attrs.类型` 非空且存在于规则尺寸表；白名单成立也只是必要条件之一 | 39/39 |
| **originalPosition** | `transform.position` 三数有限；原 `space contains prop` 关系存在；中心位于原 space 矩形内 | 39/39 |
| **rotation** | `transform.rotationDeg` 为有限数；footprint/方向判断需它（本轮所有类型都要求有记录值） | 39/39 |
| **sizeSource** | `propFootprint` 可得正尺寸，且来源为：(a) 规则快照 `propSizes` 中该类型的模板尺寸，并重新验证 `交接包/tools/prop_sizes.json` 的 SHA-256 与快照一致；或 (b) 可识别的实例参数 `目标尺寸_m` 或 `长_m+宽_m(+高_m)`。参数键缺失/不认识/冲突→不通过。 | 34/39 |
| **provenance** | `legacy.sourceSha256` 等于当前 `交接包/维纳乐园_园区规格.json` 的 SHA-256；`legacy.path` 可解析到源 JSON 且源对象 `id == attrs.id`；legacyId 一致 | 39/39 |

**关于 provenance 的如实说明**：旧陈设是从 legacy JSON 导入，记录里没有通用 `entity.provenance[]`；其来源证据在 `legacy`：`legacy.path`、`legacy.sourceSha256`、`legacy.legacyId`。本轮把这三项作为 legacy provenance 证据并实际验证（源文件 hash + 路径解析 + id 匹配），不是仅在类型名上“相信”它。通用 `provenance` 数组缺失不再作为本轮隐式假设；这 39 件由 legacy 字段满足。

**关于尺寸来源**：34 件通过（其中23件是白名单通用候选）。通过的 23 件用的是旧 `propSizes` 类型模板（已校验规则快照的 prop_sizes 文件 sha），**不是现场实测**；这是“可验证的类型级模板来源”，因此只是**记录级复用候选**，不是实际尺寸/适配/可搬入验证。另 11 件 type-specific 不足但字段完整（挂画/青瓷/仙鹤/茶罐等）。5 件因尺寸参数冲突不通过。

## 3. 重新分类结果（39 件）

`evidence/asset-reuse-review.json`（schema v2）重跑；`evidence/f08-evidence-audit.json` 记录 before/after。

| 分类 | 数量 | 依据 |
|---|---:|---|
| **REUSABLE（记录级候选）** | **23** | 6 个必要字段全部通过 + generic-movable 白名单 + 无类型特有不足 |
| **NOT_REUSABLE** | **0** | 没有“明确且可追溯的不适用”记录；设计未选用 ≠ 不能复用 |
| **INSUFFICIENT_DATA** | **16** | 11 件类型特有不足（挂画5、青瓷赏碗2、仙鹤铜塑2、陶制茶罐·中式2）+ 5 件 sizeSource 失败（书架2、接待台2、壁灯1） |

- `evidenceAudit.requiredFieldPassCounts`: uniqueId39/type39/originalPosition39/rotation39/**sizeSource34**/provenance39。
- `allRequiredFieldsPassed=34`；`whitelistCandidates=23`；`whitelistButEvidenceFailed=0`。
- **numbers 与 round08 相同**：23 件白名单候选的字段其实全部通过新的强制门禁。变化不是分类计数，而是“判定现在有强制证据、可逐项失败，并已被负向测试证明”。不把旧 round08 的“靠白名单”实现误认为已验证。
- 5 件 sizeSource 失败：`vena.prop.B1.0.0.7 / 0.0.2.7`（书架，`参数.宽_m=1.6` 单独出现，与 propSizes 1.8 冲突）、`...0.9 / ...2.9`（接待台，`参数.长度_m=2.4`，与默认2.92不同且非可识别参数）、`...B1.0.1.1`（壁灯，`参数.高_m=2.2`，与规则0.235含义不同）。
- 上述 16 仍是 INSUFFICIENT_DATA，未变成 NOT_REUSABLE；23 的 REUSABLE 仍是“记录级候选”，不是实物验收。

### 3.1 与 round08 的差异（说明）

- round08 F-04 初版分类函数主要用 `REUSABLE_TYPES.has(type)` 决定 REUSABLE；虽然后来的附表有证据字段（id/位置/尺寸/来源），代码没有**强制**逐项通过。
- F-08 把同一 39 件逐项 `evidence` 跑通为 gate：缺少任意字段/无效尺寸/未知位置都会降级。当前数据碰巧这 23 件字段齐全，所以数量不变；**如果当时数据缺一个字段，旧代码会错误地说 REUSABLE，而新代码会拒绝**（见测试）。
- 未把旧类型白名单扩大/缩小；未改任何原分类的资产状态表述为已复用；A/B 方案仍未用旧陈设。

## 4. 负向测试（新增 6；原 91 全保留）

文件：`mbp/test/19_f08_evidence_completeness.test.mjs`。旧 91 tests 未删改，继续通过；总 **97/97 pass**。

1. required evidence fields 声明与39件重跑：23/0/16；field pass 计数；来源 hash 校验通过；A/B revisions 重算仍一致。
2. 缺 `attrs.id`、缺 `legacy.legacyId`、重复 attrs.id/legacyId；缺 type；缺/NaN position；NaN/缺 rotation → 白名单仍为 true 但分类 **INSUFFICIENT_DATA**。
3. 无效/冲突尺寸（0/负/不完整 宽_m/不认识 长度_m/单独高_m）；未知类型 → sizeSource/type 失败；现有5件 ambiguous 类型 sizeSource=false。
4. 来源错误：sha 错/缺 legacy/path 不存在/path 指向另一件真实对象/legacyId 改错 → provenance 或 uniqueId 失败并降级。
5. 白名单单独不足：位置越界但 type eligible = true → 分类 INSUFFICIENT；scope/definition 明言 record-level, not physical。
6. 无效尺寸+未知位置 fail closed：不抛异常，total仍39，footprint null，分类 INSUFFICIENT_DATA。

未通过改测试预期值“制造 PASS”：这些测试均断言失败/降级，且原91项未改；F-04 的旧测试仍断言 23/0/16（现在由新证据门禁得到，原因已在报告说明）。

## 5. A/B 方案未改（证据）

- `git diff --name-only e551b62..<fix>` 只有 round09 的 reuse-review、new test、F08 docs/evidence/state + 文档更正；**没有** `mbp/examples/a3-1s/scenario.mjs`、`mbp/src/design.mjs`、`mbp/examples/a3-1s/build-a3-1s.mjs`、A/B evidence/validation。
- 用新代码重算 state candidate revisions 仍为 A `rev_5a0613cd…`、B `rev_423a3404…`（与 round08 相同）；证明 plans 未变。
- 39 件 `aDisposition/bDisposition` 仍 all `not_participating`；未自动复用任何旧家具；A/B 新陈设仍35件。
- `A3-1S-F-03` 和 `A3-1S-F-04` 的其他 open 项不变；本 round 未动门/墙/结构/ Viewer。

## 6. 数据保护

- 旧 JSON SHA-256 = `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`（未变；来源验证也重算）。
- 原工作区仍 **469 dirty**；`mbp` 下0 dirty；本轮只在独立 worktree 修改。无 `git clean`、无 `git reset --hard`、无生产写入。
- 未启动 A2-1 MCP/Agent API、A2-2 几何内核、A4；未新增 Blender/Manifold/OCCT/IfcOpenShell/MCP；没有改墙/门。
- 状态 HARNESS_REPORTED；没有 CHATGPT_REVIEWED / HUMAN_ACCEPTED 字段改动。

## 7. 未决 / 仍需 Human（不阻止本轮 F-08 修正）

- `A3-1S-F-08`：本轮修正为 addressed（待独立复审）；若 reviewer 认为 legacy provenance 不能作为 provenance，需进一步 Human 定义；我方验证可追溯到源 JSON id + SHA（证据见 §2）。
- 既有未决仍在：F-02 0.9m 内部门/1.2m → NOT_VERIFIED；F-03 面积/容量未确认；F-04 复用决策；F-05 Viewer 无自动 pixel；F-07 旧参数尺寸矛盾；A3-F-02/04/05/06 open。
- 没有把 23 件 REUSABLE 当已批准复用；没有把 16 件 INSUFFICIENT 当不能复用；没有把 0 件 NOT_REUSABLE 当资产报废。

## 8. 文件/证据索引

- 主证据：`evidence/asset-reuse-review.json`（39项，含 `evidence`/`failedEvidenceFields`/`evidenceRules`）
- 审计：`evidence/f08-evidence-audit.json`（before/after、字段通过数、A/B revisions、数据保护）
- 测试：`evidence/a31s-f08-tests.tap`（97 tests）
- 文件哈希：`evidence/f08-files-sha256.json`
- 代码：`mbp/examples/a3-1s/reuse-review.mjs`、`mbp/test/19_f08_evidence_completeness.test.mjs`
- round09 handoff / stable current / L1/L2/L3 见 Workbench 发布记录。

**状态：HARNESS_REPORTED。本轮结束，等待 ChatGPT 独立复审与 Human 后续决定。**
