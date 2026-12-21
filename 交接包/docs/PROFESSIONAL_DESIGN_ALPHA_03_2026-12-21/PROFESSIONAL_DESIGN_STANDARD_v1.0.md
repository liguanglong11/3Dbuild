# MAIBuild Professional Design Standard v1.0 — 执行摘要

> 33条判据，22条硬门；核心硬门不可由加权平均抵消。完整机器可读定义：`PROFESSIONAL_DESIGN_STANDARD_v1.0.json`。**本轮自评 L2 未通过**，见质量门结果。

## 等级

- **L1** — Concept presentation: intent/spatial relationships understood, not client-pitch ready
- **L2** — Client proposal: mature studio discussion level: complete architecture+interior, convincing visuals, sufficiently informative professional drawings. Target of Alpha 03.
- **L3** — Professional development: details/materials/junctions/equipment/disciplines coordinated to stage requirements.
- **L4** — Construction documentation: complete, reviewed by qualified professionals, with responsibility/permits. NEVER claimed without real signoff.

## 33 条可执行判据

|ID|领域|判据|最低级别|硬门|检查|
|---|---|---|---|---|---|
|DQ-01|design-quality|Design concept coherence|L, 1, +|—|manual+evidence|
|DQ-02|design-quality|Completeness of architecture + interior scope|L, 2|Y|checklist|
|DQ-03|design-quality|Site / existing context response|L, 2|Y|manual+evidence|
|DQ-04|design-quality|Functional + commercial fit|L, 2|Y|rubric|
|DQ-05|design-quality|Innovation + identity|L, 2|—|manual|
|DQ-06|design-quality|Buildability/systems plausibility|L, 2|Y|manual+engineering|
|SP-01|space|Area program + allocation|L, 2|Y|automatic|
|SP-02|space|Separated circulation systems|L, 2|Y|manual+geometry|
|SP-03|space|Entrance, arrival and focal hierarchy|L, 2|—|manual|
|SP-04|space|Ergonomics, capacities, furniture clearances|L, 2|Y|automatic+manual|
|SP-05|space|Privacy / openness / acoustic zoning|L, 2|—|manual|
|SP-06|space|Operations & service efficiency|L, 2|—|manual|
|DT-01|detail|Wall/floor/ceiling design|L, 2|Y|manual+model|
|DT-02|detail|Doors/windows/facades/interfaces|L, 2|Y|manual+model|
|DT-03|detail|Lighting design + fixture schedule|L, 2|Y|manual+model|
|DT-04|detail|Furniture, equipment & display system|L, 2|Y|manual+model|
|DT-05|detail|Material palette/joints/detail logic|L, 2|—|manual|
|DT-06|detail|Signage, graphic and accessory layers|L, 2|—|manual|
|VQ-01|visual|Material realism + detail|L, 2|Y|visual|
|VQ-02|visual|Lighting, shadow, reflected/transparent behavior|L, 2|Y|visual|
|VQ-03|visual|Composition / camera / image coherence|L, 2|—|visual|
|VQ-04|visual|Atmosphere + human/plant/context presence|L, 2|—|visual|
|VQ-05|visual|Visual consistency across all media|L, 2|Y|automatic+visual|
|DR-01|drawings|GA plans + FFE + dimensions|L, 2|Y|drawing-check+manual|
|DR-02|drawings|RCP/lighting/floor/reflect plan|L, 2|Y|drawing-check|
|DR-03|drawings|Elevations, sections, key details|L, 2|Y|drawing-check|
|DR-04|drawings|Schedules/titleblocks/revision control|L, 2|Y|automatic+manual|
|TE-01|technical|Structural feasibility / unknowns|L, 2|Y|engineering-review|
|TE-02|technical|Fire/egress/life safety|L, 2|Y|code-review|
|TE-03|technical|Accessibility / universal design|L, 2|Y|rubric|
|TE-04|technical|MEP/lighting/acoustic/ventilation/energy|L, 3|—|engineering|
|TE-05|technical|Cost/quantity coverage + contingency|L, 2|Y|automatic+manual|
|TE-06|technical|Fabrication/installation logic|L, 2|—|manual|

## 每条的机器字段
`scope`, `checkMethod`, `passCondition`, `failCondition`, `evidenceRequired`, `sourceRefs`, `version` 均为必填，详见 JSON。评估结果若为 ASSUMPTION_BASED / NOT_VERIFIED / FAIL / BLOCKED，不会被视为 PASS。
