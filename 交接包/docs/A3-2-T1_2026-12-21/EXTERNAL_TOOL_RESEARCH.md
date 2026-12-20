# A3-2-T1 外部工具与替代技术研究（research only）

> 不是工具选型定案；本轮没有安装新外部依赖，也没有接几何内核。依据方法：本地可用性探测 + 官方资料阅读 + 与本次失败记录对照。当前环境探测见 `evidence/tool-availability.json`（Blender、Shapely、OR-Tools、IfcOpenShell、trimesh、ezdxf、numpy、PIL 均不在本机/当前 worktree；node 有，worktree 无 node_modules）。**无网络安装实验，不能声称性能/许可/精度已经实测。**

| 候选 | 官方入口 | 能解决什么 | 对 A3-2-T1 的判断 |
|---|---|---|---|
| **Google OR-Tools CP-SAT** | https://developers.google.cn/optimization/cp/cp_solver?hl=en | 离散约束求解：把功能分区/面积/数量/邻近/禁配/容量编成约束，求可行方案或证明不可行 | **最值得后续试的路线**：本轮的“Layout服务缺失”是空间分配与可行性的组合问题。可现在未安装、未试；需先造小实例、与现有确定性 checker 对拍。不能为用新库而改用新库 |
| **Shapely** | https://shapely.readthedocs.io/en/stable/manual.html | 2D 多边形几何（交集/距离/缓冲区/拓扑） | 当前需求以矩形/AABB 为主，现有 `rectOfGeometry`/简单冲突已够；若今后有非矩形 zone、斜墙、门扇开合或精确净距，**值得试**。没有它并不解释本轮主要失败 |
| **Blender Python (`bpy`)** | https://docs.blender.org/api/current/bpy.types.Object.html | 3D 场景、材质、灯光、高质量预览、可选几何 | 本次只缺 2D 计划表达，3D 既有 viewer 已够；Blender 重、不可当 Agent 每日主接口，**暂不接主线**。若以后需要离线渲染/资产制造，再评估其输出与坐标/尺度一致性 |
| **IfcOpenShell** | https://docs.ifcopenshell.org/autoapi/ifcopenshell/index.html | IFC 读写与构件语义，适合 BIM/构件级数据 | 当前 Vena 只有照片推定的旧规格，无 wall/slab/column/beam/结构、IFC/施工资料；先上 IFC 工具会掩盖数据缺口。**现在不接**；未来拿到结构/MEP/IFC 输入后再评估 |
| **Manifold** | https://manifoldcad.org/docs/jsapi/interfaces/manifold.ManifoldToplevel.html | 稳健 3D 布尔/实体几何，适合复杂实体可行性 | 本次没有新墙/开洞/布尔需求（不允许改结构），**不需要**。没有证据说明它可提升本轮得分 |
| **three.js / 既有 viewer** | https://threejs.org/docs/ | 3D 可视化；当前已有 viewer | 不改 viewer/不重构；本轮 evaluator 的 2D SVG 供验证，**不作为合规/测量证明**。3D 只作表达，不是验证真值 |

## 结论
1. 首要缺口不是几何内核，而是 **布局候选/search、确定性检查反馈、可追溯增量修改、数据缺口进入模型**。前面三者中增量修改本轮做了小实验；布局服务用 CP-SAT 值得后续小规模研究；数据缺口需 Human/现场。
2. **不替换技术主线**：没有任何在 A3-2-T1 中证明“明显不合适必须换”的既有工具；Blender/Manifold/IfcOpenShell 不解决当前最高优先问题，且它们缺失/成本高，不能只因开源或已有集成使用。
3. **下一候选实验**：OR-Tools CP-SAT 小实例（zone、capacity、e.g. width constraints）与现有 `evaluateDesign` 对拍；未授权前不做。若只做可视化增强，直接扩展 2D SVG 已足够。
4. 外部工具比较必须成对记录：设计质量、几何/工程精度、Agent 可操作性、接口稳定、性能、数据兼容、扩展、维护、替换难度。本轮仅桌面研究，未声称实测。
