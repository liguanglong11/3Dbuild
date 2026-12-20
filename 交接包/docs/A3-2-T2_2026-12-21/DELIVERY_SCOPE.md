# A3-2-T2 main 交付范围（未合并实验代码）

- **main 只交付**：A3-2-T2 报告、API 契约、证据摘要/验证/成本/history/scorecard、2D HTML、输入和benchmark等（约0.5MB）。
- **不在 main**：实验代码全部在 **分支 `a3-2-t2-exp` @ `baa33a12a1d17dcd0e78ea996155b70e335c4bdc`**（parent main `d01d499`），包括 `mbp/examples/a3-2-t2/*.mjs`、`mbp/test/21_a32t2_toolchain.test.mjs`，以及为T1回归导入的 `mbp/examples/a3-2-t1/*` 和3个T1 baseline state。没有合 main、没有生产部署。
- **main也没有放**：每份1.3MB的A/B/A-v2完整state JSON；每份6.4MB的3D HTML（3份，合计19MB），以避免压垮交付/handoff；它们的路径/大小/SHA在 `evidence/preview/3D_BRANCH_MANIFEST.json`，完整文件在 branch 的同一路径。
- 主报告提到的 `evidence/state-*.json`、`evidence/preview/plan3d-*.html` 请在 `a3-2-t2-exp @ baa33a12…` 查看；2D、validation、cost、history、e2e-summary、bench 都在 main。
- **实验分支 URL**：https://github.com/liguanglong11/3Dbuild/tree/a3-2-t2-exp
- **实验提交**：https://github.com/liguanglong11/3Dbuild/commit/baa33a12a1d17dcd0e78ea996155b70e335c4bdc
- **未改**生产 Vena JSON（sha 69c7f89b…7566）、469 dirty、A/B、门墙结构、旧家具处置；未设 review/accepted 状态。
- 3D实际构建大小6.72MB/个，约116.86ms (benchmark)；2D HTML 3份保留main。
