# 03. F-03 — AC-01 面积模型（gross → usable → net → six programs）

> 机器权威：`evidence/area-model-ac01.json`；已同步 `../A3-4_2026-12-21/evidence/alpha-e2e-tasks.json` 与10。**AC-01是合成fixture；此口径不是法定建筑面积/测绘规范。** 原六类面积 ranges 和目标均未改变。AC-01依旧不是真实项目、不作为设计答案。

## 1. 三个面积的概念（本fixture局部定义）

|术语|定义|AC-01值|计入/扣除|
|---|---|---:|---|
|**gross building area（外轮廓估计）** | 外墙外边界包围的单层面积（fixture假定外墙0.20m） = (18+0.4)×(14+0.4) | **264.96m²** | 只用于说明gross与usable差；**不含**可分配总量用途 |
|**usable area（内边界可用面积）** | 外墙内侧包围的建筑面积，含功能区和circulation，未扣固定结构 =18×14 | **252.00m²** | 再扣柱0.36、服务井2.16、已知固定设备（fixture无其他） |
|**net usable area（净可分配面积）** | usable−柱−服务井−已知固定设备；**所有program（含circulation）的总和上限** | **249.48m²** | 等于六个program的应分配总和 |
|functional area / program area | 6个program之一：welcome/retail/cafe/studio/back-of-house/circulation | 见§2 | 六者互斥、合计=net，不能重复计 |

**旧问题**：A3-4把252称“gross fixture（gross interior）”，同时说六类面积range sum min198/max300“gross252可行”；但建筑外墙、柱、井没有入账则252→有效分配面积不是252；`sum max=300>net`不能“都要求到max”，也不允许`sum>net still PASS`。F-03以本模型更正。252仍是“外墙内侧参考面积/场地总面积”，**不是可分配总量**；没有改252基准场地，只是更正其会计分类。

## 2. 六类program（原值不变，PROPOSED_TEST_ASSUMPTION）

| program | min m² | max m² | 归属/说明 |
|---|---:|---:|---|
| entry/welcome |12|24|功能|
| healthy retail display |68|94|功能|
| light cafe |42|62|功能|
| mind-body studio |32|50|功能|
| back-of-house/service |22|36|功能/后场|
| **circulation** |22|34|**独立第六类；合计内只计1次；不能另加到总外**|
| Σ | **198** | **300** | 范围仅算术筛选：198≤249.48≤300 → 有区间解（不是几何可行性证明）|

**不要求六个同时max**：Σmax=300只是上界和；不满足“每个都到max”不是失败；不得把all-max当目标。真实的area分配必须找到每个`area∈[min,max]`且`Σarea=249.48`（±0.01）。

**正确示例（仅算术，不是设计答案）**：welcome18 + retail80 + cafe50 + studio40 + BOH30 + circulation31.48 =249.48；全部在范围，非all-max。用于验证公式，不是AC-01方案。

## 3. 墙体/柱/服务井/设备/交通规则

1. **外墙**：计入gross building estimate，**不计入usable**。从264.96→252的12.96是外墙footprint；不能把gross264.96用于program sum。
2. **柱**：0.60×0.60=0.36，在usable内部、非可分配，**从usable扣→net**；program zone不得覆盖柱（若覆盖，面积不计/需扣回）。
3. **服务井**：1.8×1.2=2.16，非可分配、**扣**；不能用于circulation或后场count。
4. **设备空间**：若有已知固定设备footprint须扣；未给规格/位置→UNKNOWN，不默认为0用于真实施工。**AC-01 fixture只声明柱+井**；其他仅为fixture假设，现实未知。
5. **内墙**：Alpha fixture以零厚分隔边界为约定（不用于施工净面积）；若设计提供内墙尺寸/厚度，应视为非可分配并扣除；不能悄悄忽略。该限制必须在结果中声明。
6. **交通空间**：`circulation` 是独立的第六类program，含在net sum中一次；其他功能区的“内部走道”不能重复算到circulation。不允许另加“额外circulation走廊”而不占六类额度。

## 4. 重叠、边界、覆盖、精度

- 程序zones必须在interior内；**内部两两不重叠**（共享边界零面积允许）；各自面积用实际polygon union/面积计算，不用简要数相加代替。
- 六个zone的union应覆盖net可分配区（扣除柱/井后的区域），误差≤0.01m²；**未分配residual=net−Σarea**（>0.01→E_AREA_UNALLOCATED）。**重叠overlap**>0.01m²→E_AREA_OVERLAP；sum仍等于net也不得PASS。
- 单个program area满足[min,max]；Σsix=**249.48±0.01**；不能`Σ≤net`就PASS，须`Σ=net`（除非将来定义residual政策；这里 alpha要求完整分配）。
- 坐标m，0.001m；面积显示0.01m²，容差±0.01m²；单位标准化；rounding按总和校验不能双重舍入。
- 若几何缺失/不闭合/含未知墙厚/柱井未测等 → `WAITING_INPUT/BLOCKED + NOT_VERIFIED + UNDETERMINED + INSUFFICIENT`，不得“先默认0/补值”后PASS。只有全部输入明确但为fixture假设→ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/PROVISIONAL。

## 5. 冲突/无解/输入非法的不同处理

| 情形 | 状态（按F-02） | 报什么 |
|---|---|---|
| min>max / 非单位 / invalid polygon | BLOCKED + NOT_VERIFIED + UNDETERMINED + E_INPUT_INVALID/E_PRECONDITION_FAILED | 规则/输入错误；**不是设计FAIL** |
| Σmin>249.48（例如把retail min提高至140：min总270，deficit20.52） | **SUCCEEDED**+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE | min总>net，供<求；unsat proof/冲突；不是runtime错误 |
| Σmax<249.48（如max合计217，gap32.48） | SUCCEEDED+FAIL+INFEASIBLE | 不能在不超max下分配全部net；给gap/冲突 |
| overlap 5m²仍sum=249.48 | SUCCEEDED+FAIL+INFEASIBLE（E_AREA_OVERLAP detail） | union244.48≠net；不能只信sum |
| sum246.48，leave3未分配 | FAIL (E_AREA_UNALLOCATED) | 必须覆盖net；不PASS |
| 用252或264.96作sum并PASS | 不允许（E_AREA_OVER_ALLOCATION） | 分别超2.52/15.48；错误类别 |
| missing geometry/wall/column etc | WAITING_INPUT/BLOCKED + NOT_VERIFIED + UNDETERMINED | 缺必填证据/owner，不捏造 |
| 值对但fixture假设 | SUCCEEDED + ASSUMPTION_BASED + FEASIBLE_CONDITIONAL + PROVISIONAL | 有条件可行，不是正式PASS/施工依据 |
| tolerance diff=0.01 | within ±0.01 allowed; diff0.011 fail | 记录公式/容差/单位 |

完整12 case在 `area-model-ac01.json#boundaryCases`。

## 6. 与F-01/F-02/alpha的接口

- F-01: `dm.program_area_capacity.v1` 仍DRAFT，未执行；实现后要验证area model（unit tests）。
- F-02: 用SUCCEEDED/FAIL/INFEASIBLE区分“正常无解”；用NOT_VERIFIED/UNDETERMINED区分输入/异常/证据不足。
- 08 Benchmark：任何area PASS必须是net口径+sum+union+coverage；all-max or252/264.96 only→hard fail。
- Decision: areas are input assumptions (12–24 etc.); no real construction/operational meaning. `A3-4` architecture unchanged, Alpha scope unchanged. 
