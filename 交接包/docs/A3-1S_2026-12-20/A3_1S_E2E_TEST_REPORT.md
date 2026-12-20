# A3_1S_E2E_TEST_REPORT — 端到端证据与 AC-01..12

> **round08 findings-resolution 更新**：新主报告 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md`。本文件是 round07 原测试报告；新增 5 tests → **91/91**；op 计数中的 `relationsRemoved` 是 cascade effect（172 input ops, not 211）；circulation 逐主要路线重算（A 10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED；B 11/0/2/7）；面积区间为 A3-1S 自拟、AC-07只有容量下限。
>
> 日期：2026-12-20。原始 TAP：`evidence/a31s-tests-2026-12-20.tap`。
> 数据集：真实维纳（非合成）B1 1F，base `rev_5bf43b0d…`；A2-0 59 原测试仍全部通过。

## 1. 测试命令与结果

```bash
cd /Users/wang/projects/maibuild-a3-1s/mbp
node --test test/*.test.mjs
# # tests 86
# # pass 86
# # fail 0
# # duration_ms 14035.3
```

**86 pass / 0 fail** = A2-0 原 59 + A3-1S 新 **27**：

| 文件 | 数 | 重点 |
|---|---:|---|
| 01–13（A2-0 原套件） | 59 | canonical/revision、schema、legacy、ops/tx、query、concurrency、F-05/F-08、shards/cache、recovery、EFBIG、UNRESOLVED **全部仍通过** |
| `14_design_model.test.mjs` | 7 | design view / structure / 假设可追踪 / 面积派生 / 确定性 / invalid zone → FAIL 阻断 / 缺字段 |
| `15_design_checks.test.mjs` | 7 | 几何/旋转 footprint / 所有 PASS checks / zone overlap/boundary FAIL / prop overlap/out-of-bound FAIL / 入口净空 FAIL / assumed door + 条件动线 |
| `16_design_e2e.test.mjs` | 9 | 同 base 两方案、commit/revert、domain ops、无效方案 → E_VALIDATION、expired/stale、成本口径、比较、重跑同修订 |
| `17_preview_consistency.test.mjs` | 4 | preview data==validation evidence；embedded spec 35 new props；HUD/compare；preview files 存在 |

其余验证：`build-a3-1s.mjs` 真跑了 propose→approve→commit→revert（临时副本）；`build-previews.mjs` 真调用了旧
`viewer/build.mjs` 生成两个 HTML；Safari 手工打开了 A/B/compare 页面并截图（见 §4）。没有依赖 LLM 数值或视觉替代验证。

## 2. 端到端证据（本次 build，临时副本）

- base import：1583 entities/1657 relations/2 assets，revision `rev_5bf43b0d…`（matches OLD）。
- A：preview→approval→commit→`rev_5e0453ec1e18de0a728ee4dde955fe936be56fdb00a78923d674af86968666f2`；changed=46 created,39 deleted,0 updated,80 relations added,39 **cascade** relations removed,7 constraint adds；**input ops=172**（46+39+7+80；39 removed不是op）。
- B：→`rev_177a20dfd71b7bd573126f6edaed29a2437018c69ea0fcad96bffa03bcd9ce6d`；同样 counts。
- 两方案 rollback：revert get back exact `rev_5bf…`; `entitiesRestored=true`, kind `revert`, `reverts` 指原 changeset。
- **39 旧陈设逐件有 disposition**（`dispositions.json`）；39 old ids absent after commit；35 new props present。
- E2E invalid：zone 越界 + 其他有效 ops 的 propose → `E_VALIDATION`；HEAD unchanged，无 preview file。
- expired preview → `E_PREVIEW_EXPIRED`，HEAD unchanged；wrong baseRevision → `E_STALE`，HEAD unchanged；之后 fresh approve+commit 成功。
- repeated fresh build → same A/B revision + same evaluateDesign JSON；changeSet/preview/approval IDs 是随机审计 id（不同）。
- 全套 86/86 test（round07 原）通过；A2 59 没有回归。**round08 新增5 tests，合计91/91 pass**（见新报告）。

## 3. 验证明细

| 检查组 | 结果 |
|---|---|
| 空间面积（宽×深） | 58.719 + 28.566 + 58.719 = 146.004 m²；`area_space_basis PASS`；与旧 146.01 四舍五入一致 |
| Zone 几何 | `zone_within_space PASS`；`zone_non_overlap PASS`；`zone_area_balance PASS`；`program_coverage PASS`；100% utilization |
| 现有+新增陈设 | `prop_within_space PASS`；`prop_non_overlap PASS`；0 unauthorized；4 allowed-adjacent（table|chair） |
| 入口 | 投影：center -31.7771,56.417，x[-32.6771,-30.8771]；`entrance_opening_geometry PASS`；`entrance_zone_owner PASS`；`entrance_clearance_1m=ASSUMPTION_BASED`（swing unknown） |
| 动线（round08 重算） | 逐主路线：A experience PASS（无门，3.6）；A lightfood/retail NOT_VERIFIED（2门×0.9）；B experience NOT_VERIFIED（2门×0.9）；B lightfood/retail PASS（无门，1.4）。整体 `circulation_min_width=NOT_VERIFIED`。passage 与 door 分开；0.9门不能算PASS。旧 round07 条件宽保留于 details。 |
| Program 实际面积 | A：45.14/30.34/28.379/13.579/28.566；B：58.719/30.34/17.76/10.619/28.566；均落在假设范围 |
| 容量指标（ASSUMPTION_BASED） | A：8/12/8.4/4；B：8/12/9.2/4 |
| 成本 | A 31,400–78,000；B 28,000–70,000；旧 39 参考 19,480–54,900；无装修总价/B 无 |
| 事务 | 见 §2；回滚精确；stale/expired 不污染；audit 正常 |

**数字来自工具**：metrics 中每项都有 formula+inputs；LLM 没有直接生成/写入任何 canonical 数值。Program targets 是显式假设。
**警告**：round07 初始 `verified_pass_rate=1` 表示 9 PASS/(9 PASS+0 FAIL)；round08 重算 A=10 PASS/3 NOT_VERIFIED/7 ASSUMPTION_BASED，B=11/2/7。**不能读成全部通过**。

## 4. Viewer 预览与视觉验证（非决定性、只作 smoke）

- 生成：`node mbp/examples/a3-1s/build-previews.mjs --evidence …`（调用 `交接包/viewer/build.mjs --spec … --out …`；没有改 `viewer.js`）。
- 两页：`evidence/preview/option-a.html` / `option-b.html`（各 6.4MB，内嵌 legacy spec 的 B1 1F 更新为35件、无旧39件）；页面内 HUD 有：
  方案标题、base/revision、9/0/4/7 摘要、分区面积/图例、2D mini-map、20 条检查、A/B差异表、切换链接、免责声明。
  三维场景中同一 zone 几何加了半透明薄片（0.18 opacity）+ 轮廓；`window.__vena` 仍是原 viewer。
- `compare.html`：同 base 同算法的指标表、A/B 平面示意（SVG）、验证摘要、成本；`index.html` 是入口。
- **Safari（macOS）** 实开并截图（手工，非 headless）：`screenshot-option-a.png`, `screenshot-option-b.png`, `screenshot-compare.png`。
  画面可见 HUD 数值/分区迷你图/对比表/三维场景。**截图只是 smoke，不是像素回归，也不证明设计/合规正确**；三维画面 screenshot
  在明亮背景下对比度较低，分区主要靠 HUD 迷你图和三维薄片。未做浏览器自动化 DOM/像素断言（Playwright Chromium 下载没有完成，未安装为项目依赖）。
- `17_preview_consistency.test.mjs` 用嵌入数据做确定性校验：预览的 summary/checks/metrics 与 validation evidence 完全相等；
  `yp-spec` 的 B1 1F 是35个新 prop、无旧 prop；其他楼层未改。这个是可重复的自动部分。

## 5. AC-01 至 AC-12（只使用允许的状态）

> 状态限制：PASS / FAIL / BLOCKED / NOT_VERIFIED / NOT_APPLICABLE。
> 含义：仅在相关证据够时 PASS；带未验证假设的复合标准不能算 PASS。**本轮没有"全部 PASS"**。

| AC | 标准（A3 Assessment §7） | 状态 | 依据/剩余 |
|---|---|---|---|
| AC-01 | 基线一致（revision、146.01、旧 JSON sha） | **PASS** | base import =旧 rev；146.004 by width×depth；source sha 未变；preflight + build |
| AC-02 | brief 完整：结构化的程序/假设清单，无静默假设 | **PASS** | 5 programs/5 zones/7 constraints；AS-01..05 与 source/assumption 字段；round08 更正：area 是 A3-1S自拟，capacity AC-07；均未确认（见 AC-07） |
| AC-03 | 分区完整、不重叠、未分配显式 | **PASS** | zone 覆盖 5 program、无重叠、无越界、zone total=146.004、100%、unassigned=0 |
| AC-04 | ≥2 可比较方案，且每套通过 AC-05~07 | **NOT_VERIFIED** | 两套结构比较与实质差异已 PASS（同 base、同规则、差异表）；但 AC-05/06/07 未完全通过，不能把复合条件计为 PASS |
| AC-05 | 空间几何自检：边界/重叠/门前1m/不穿墙 | **NOT_VERIFIED** | 边界/重叠/未授权交集=0 PASS；但门前1m净空依赖门扇摆向假设（ASSUMPTION_BASED）；不可把它算 PASS |
| AC-06 | 入口→主要功能区的通行净宽≥1.2m | **NOT_VERIFIED** | 内部门位置为 viewer roomDoorSpec 假设；条件模型 A: exp 3.6/lightfood .9/retail .9，B: exp .7/lightfood 1.4/retail1.4；且 0.9m门<1.2m。未改门，不声称合格 |
| AC-07 | 功能容量：体验8/轻食12/零售8m/入口4（假设值） | **NOT_VERIFIED** | 实际计数 8/12/8.4（A）或9.2（B）/4（按明确计数假设）；目标阈值未获 Human 确认，不能作实际容量验收 |
| AC-08 | 数量可追溯：最终 revision 重算、输入来源 | **PASS** | metrics: formula+inputs；每 prop ID/relations；validation 20 checks；cost from state |
| AC-09 | 成本口径：范围、来源、未定价、不假装总成本；B 不伪造 | **PASS** | 家具/软装 low/high；unit source；未包含明确；B NOT_PROVIDED；没有装修总价 |
| AC-10 | 可回滚/一致：propose→commit→revert、失败不污染、审计 | **PASS** | build replay & tests 16；stale/expired/invalid tests；revert exact base + kind revert audit；旧59 tests |
| AC-11 | 可复现：同输入/版本 → 同输出 | **PASS** | repeat build same revisions/eval；evaluateDesign deterministic test；change ids excluded (random audit IDs) |
| AC-12 | 人工审核：brief 确认、方案选择、最终接受 | **NOT_VERIFIED** | 尚未发生；本轮仅 HARNESS_REPORTED，等 ChatGPT 独立审查 + Human；不设 CHATGPT_REVIEWED/HUMAN_ACCEPTED |

**失败/阻断**：无 hard FAIL；5 个 NOT_VERIFIED（AC-04/05/06/07/12）不是通过。**没有将未实施/未测标为 PASS**。

- 额外（不属于 AC-01..12 的扩展门）：round08 将 3 个 `circulation_model.*` 改为 `circulation_route.{experience,lightfood,retail}`；A 1个PASS/2NOTVER、B 2个PASS/1NOTVER；`circulation_min_width` NOTVER；area targets/entrance clearance ASSUMPTION_BASED；无环境/合规 PASS。

## 6. 证据不够/未测试

- 没做浏览器自动化/像素回归（Safari 手工截图仅 smoke）；没测 Safari 以外浏览器。
- 没做真实门扇 swing/墙体几何（数据没有）；没做规范合规。
- 没做现场尺寸、照片/DWG；没做结构/机电/施工图/精确造价。
- 没做实时 LLM planner（本次 plan 是 DeepSeek Harness 写定的结构化 plan，不是另一个模型 online 生成）；没有 MCP/公开 API。
- 没做 10k/100k 规模或多用户。
