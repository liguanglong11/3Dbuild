# A3-1S-F-08 · Evidence Completeness（2026-12-20）

> Round **`3DBUILD-20261220-09`** · **HARNESS_REPORTED**。只处理旧陈设复用分类证据完整性 F-08。
> **不改 A/B 方案，不自动复用旧家具，不改旧 JSON / 门墙结构，不启动后续阶段。**

## 先读

- **[A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md](A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md)** — 5个必答问题、6个必要证据字段、39件重新分类、负向测试、A/B 与数据保护
- [asset-reuse-review.json](evidence/asset-reuse-review.json) — 39 件逐件证据检查；`evidence.*`/`failedEvidenceFields`
- [f08-evidence-audit.json](evidence/f08-evidence-audit.json) — before/after、field pass 计数、A/B revision、保护状态
- [a31s-f08-tests.tap](evidence/a31s-f08-tests.tap) — 97-test raw TAP
- [f08-files-sha256.json](evidence/f08-files-sha256.json) — 本轮修改文件 SHA-256

## 一句话结果

`REUSABLE` 现在必须通过 **uniqueId / type / originalPosition / rotation / sizeSource / provenance** 六组证据；白名单仅是必要条件。
39 件重跑仍为 **REUSABLE 23 / NOT_REUSABLE 0 / INSUFFICIENT_DATA 16**（23件字段都齐全；5件参数冲突、11件类型/外观数据不足）。
新增 6 项负向测试全部拦截错误字段；**97/97 pass**（原91不变 + 新6）。A/B revisions仍 `rev_5a0613…`/`rev_423a34…`，未改方案；旧JSON sha 69c7…7566、469 dirty 不变。
