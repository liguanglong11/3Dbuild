# Project Workbench handoff — 3DBUILD-20261220-09

> 固定版本审查页。请只审查本页指向的 commit；分支名只是导航，不是版本依据。

| Field | Value |
|---|---|
| Project | 维纳乐园陈设工具链（MAIBuild） |
| Repository | liguanglong11/3Dbuild |
| Round | 3DBUILD-20261220-09 |
| Commit | `4e81dc7c7b0fd7ce9803f94c72fb49608e103941` · [commit](https://github.com/liguanglong11/3Dbuild/commit/4e81dc7c7b0fd7ce9803f94c72fb49608e103941) |
| Base | `e551b62a0d73e75aee1dc7ddfce83ad21aa8329f` · [compare](https://github.com/liguanglong11/3Dbuild/compare/e551b62a0d73e75aee1dc7ddfce83ad21aa8329f...4e81dc7c7b0fd7ce9803f94c72fb49608e103941) |
| Branch | a3-1s-f08 |
| Mode | delivery |
| Generated | 2026-12-20T13:21:48.182Z |

## Ask

请独立复审 A3-1S-F-08（round 09，base e551b62，fixed 4e81dc7，HARNESS_REPORTED）。逐项确认：1) REUSABLE 的六组必要证据（uniqueId/type/originalPosition/rotation/sizeSource/provenance）定义是否充分；type 白名单是否只是必要不充分；2) 强制证据门禁重跑39件：字段通过数 uniqueId39/type39/originalPosition39/rotation39/sizeSource34/provenance39，allRequired34，whiteList23且全部字段通过→仍 REUSABLE23/NOT_REUSABLE0/INSUFFICIENT_DATA16；这一“计数未变但门禁已强化”的解释是否成立，23件记录级候选与实物可复用性的区分是否清楚；3) 缺失/重复ID、缺类型、缺失/NaN/越界位置、缺失/NaN旋转、无效/冲突尺寸、缺legacy/错源SHA/无法解析/源id不匹配、白名单但缺位置，是否全部被测试降级为INSUFFICIENT_DATA（6新tests；总97/97，原91保留）；4) 是否完全没有改变 A/B方案/validation、旧JSON/469dirty、门墙结构；5) round09报告和evidence是否完整，还有哪些未决。请指出是否接受本轮 F-08 修正、哪些需 Human，以及是否仍需独立复审/接受状态由 ChatGPT/Human填。

## This Round's changed files

| File | Change | Lines | Bytes | SHA-256 | Links |
|---|---|---:|---:|---|---|
| [`mbp/README.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/README.md) | modified | 64 | 5317 | `3791d465f7188545f7a2dd4d6e2d5603cef3f2696959c1628a08660cfd41e6c5` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/README.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/README.md) |
| [`mbp/examples/a3-1s/reuse-review.mjs`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/examples/a3-1s/reuse-review.mjs) | modified | 225 | 17573 | `a1bf2dbdfd61f2176e64c7473b659741212626a96020ac02ec8f47d6705e5c12` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/examples/a3-1s/reuse-review.mjs) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/examples/a3-1s/reuse-review.mjs) |
| [`mbp/test/19_f08_evidence_completeness.test.mjs`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/test/19_f08_evidence_completeness.test.mjs) | added | 125 | 7585 | `71f390f875d8815aab94d23b5fc7e3dac4ea1ea175c885a9eaa14bd090a92d54` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/test/19_f08_evidence_completeness.test.mjs) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/mbp/test/19_f08_evidence_completeness.test.mjs) |
| [`state/current.json`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/current.json) | modified | 355 | 18785 | `2ae39b5e2eae8ed95e7d0dbecc07f2f5f0b7786c7ccb327231e24caafc0673cd` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/current.json) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/current.json) |
| [`state/findings.jsonl`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/findings.jsonl) | modified | 18 | 23511 | `8d64c9eddfe88dd5e93b0ec6bd43b02fd5b7a3df744449e30ef64a5cd09e5d42` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/findings.jsonl) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/findings.jsonl) |
| [`state/plan.json`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/plan.json) | modified | 739 | 28061 | `bcd44de636e1b6a59bab7ac6fd6238581c0ce4bd56ade84fa7e5098d15aebecd` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/plan.json) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/state/plan.json) |
| [`交接包/docs/A3-1S-F08_2026-12-20/A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md) | added | 113 | 11445 | `c42695d39c9d437f6b4e92069430240a2bef67205e50db5c3a2b0db27bcb0636` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md) |
| [`交接包/docs/A3-1S-F08_2026-12-20/README.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/README.md) | added | 18 | 1439 | `ad12dc8f8e428a78a2854bb90201ee82e11786dba4d11936d4640d89833e5ce7` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/README.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/README.md) |
| [`交接包/docs/A3-1S-F08_2026-12-20/evidence/a31s-f08-tests.tap`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/a31s-f08-tests.tap) | added | 495 | 22157 | `533c546252df71310ca996ec403e245f0464905e843061dbb733999f95815038` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/a31s-f08-tests.tap) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/a31s-f08-tests.tap) |
| [`交接包/docs/A3-1S-F08_2026-12-20/evidence/asset-reuse-review.json`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/asset-reuse-review.json) | added | 4316 | 158558 | `4ccb920aca43cb6a66039874c3619c2954e33a803964d0e5fe54fc326a8147ca` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/asset-reuse-review.json) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/asset-reuse-review.json) |
| [`交接包/docs/A3-1S-F08_2026-12-20/evidence/f08-evidence-audit.json`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/f08-evidence-audit.json) | added | 122 | 4915 | `d912b7644809dac78e31c12f4aebbfbc6ece77967c610320b839d8d600804f24` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/f08-evidence-audit.json) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/f08-evidence-audit.json) |
| [`交接包/docs/A3-1S-F08_2026-12-20/evidence/round09-files-sha256.json`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/round09-files-sha256.json) | added | 94 | 3262 | `37b2769252d5dd0e0f2834f9a6c504ce879ce21f0f31a5beb227b558ad2cba34` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/round09-files-sha256.json) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-F08_2026-12-20/evidence/round09-files-sha256.json) |
| [`交接包/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F04_OLD_ASSET_REUSE.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F04_OLD_ASSET_REUSE.md) | modified | 105 | 13901 | `685c2a9e9afc7ea3ba06a60d9345e7fa74740d0fa1b9a7d5afb7907b561e1141` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F04_OLD_ASSET_REUSE.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F04_OLD_ASSET_REUSE.md) |
| [`交接包/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md) | modified | 344 | 38025 | `377c6c864c827fcdb9e76d8ed64a5bbf03b18f909d81abc14ce0a12684d9788b` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md) |
| [`交接包/docs/A3-1S_2026-12-20/A3_1S_OPEN_FINDINGS.md`](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S_2026-12-20/A3_1S_OPEN_FINDINGS.md) | modified | 77 | 8338 | `de1644cec2aedcb31c2a5e64616dbca1b84f910a2bc908561784dfc9e2b7bdf7` | [blob](https://github.com/liguanglong11/3Dbuild/blob/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S_2026-12-20/A3_1S_OPEN_FINDINGS.md) · [raw](https://raw.githubusercontent.com/liguanglong11/3Dbuild/4e81dc7c7b0fd7ce9803f94c72fb49608e103941/%E4%BA%A4%E6%8E%A5%E5%8C%85/docs/A3-1S_2026-12-20/A3_1S_OPEN_FINDINGS.md) |

## Change scope

- This Round's declared changes: **15** file(s) (table above).
- Cumulative base → commit delta: **15** file(s) — [compare](https://github.com/liguanglong11/3Dbuild/compare/e551b62a0d73e75aee1dc7ddfce83ad21aa8329f...4e81dc7c7b0fd7ce9803f94c72fb49608e103941). This includes earlier Rounds and is **not** this Round's change list.
- Mode: **delivery**

## Validation / checks

本轮 node --test mbp/test/*.test.mjs → 97 tests / 97 pass / 0 fail（14.35s；原91未改全过 + 新F08 6）。TAP: 交接包/docs/A3-1S-F08_2026-12-20/evidence/a31s-f08-tests.tap。F-08: reuse-review.mjs v2 强制 required fields [uniqueId,type,originalPosition,rotation,sizeSource,provenance]；pass counts 39/39/39/39/34/39；allRequired34；whitelistCandidates23全过→REUSABLE23/NOT_REUSABLE0/INSUFFICIENT_DATA16（计数与round08同；5个sizeSource(书架2/接待台2/壁灯1)+11类型special data不足=16）；来源验证：旧规格sha69c7…与prop_sizes sha…均实际匹配、39 legacy path可解析且id一致。负向6 tests: 漏/重ID、缺/未知type、缺/NaN/越界position、缺/NaNrotation、无效/冲突尺寸、缺/错provenance/不匹配id、白名单但缺position全部INSUFFICIENT_DATA；未知类型/无效尺寸 fail closed。A/B未改：candidate revisions A rev_5a0613… B rev_423a34…=round08；git diff未含 scenario/design/build/A-B validation。旧JSON sha256 69c7…7566不变；原工作区469 dirty、mbp下0；无改门墙/结构、无新依赖/内核。

## Reply format

先写明确的 Verdict 字段（PASS / PASS_WITH_FINDINGS / FAIL），例如 `Verdict: PASS`。

只把**本轮新增** findings 写在 `## Findings` 区域；无新 findings 写 `No new findings.`。历史 Review、引用和已解决说明不要放进该区域。

- F-01: …（文件路径 + 行号）
- F-02: …

## Report files in this publication

| Layer | Report | SHA-256 |
|---|---|---|
| L1 | [L1.md](./L1.md) | `3ac410e7514b9bf86d76d9adf6f08aa0aa4fe241f6004bea99fd4b11f76dcabb` |
| L2 | [L2.md](./L2.md) | `0807fb91078f1fc47b81f10853eeb04c5b266b17a53f30f1e665e5dc3aa646cc` |
| L3 | [L3.json](./L3.json) | `2c7993ca1896e97d936b0bf799a4f64fdb60d6d41b36d3e241817e6f1d3ef146` |

These files are siblings of this page in the same Round directory. The displayed SHA-256 values are the fixed report hashes for this publication; use them to verify the files you read.
