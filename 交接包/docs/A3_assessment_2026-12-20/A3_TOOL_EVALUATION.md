# A3_TOOL_EVALUATION — 自研 vs 外部工具、技术选择与许可证风险

> 日期：2026-12-20 · Assessment only。**本轮没有安装任何依赖、没有跑几何/渲染 benchmark**。
> “已验证”= 本轮直接读到官方页面/仓库 API；“未验证”= 只读文档、合理推断或 A0 旧记录，需实际 spike。
> 官方页面/元数据检索日期均为 **2026-12-20**，原文链接见 §8。

## 1. 先分清 5 种职责（不能混）

| 职责 | 例子 | 不是什么 | 本场景需要 |
|---|---|---|---|
| 几何建模内核 | Manifold、OCCT、Blender mesh/Geometry Nodes | 不是“BIM 语义”本身 | **暂时不需要**：不动墙/洞/形体 |
| 建筑语义 & BIM | IFC schema、IfcOpenShell、Bonsai、MBP 的 entity/relation | 不是“几何精度”本身 | 内部语义由 MBP 掌握；IFC 接口暂不需要 |
| 视觉渲染 | Blender Cycles/Eevee、three.js 渲染 | 不负责正确性/面积/合规 | 预览足够；现有 viewer 先行 |
| 交互查看 | 现有 three.js viewer、Bonsai Viewer、IfcViewer | 不等于编辑/审批/版本 | 现有 viewer |
| 图纸/工程交付 | IfcOpenShell 2D drawings、专业 CAD、人工 | 不是“有模型就有施工图” | **本轮不交付** |

**一句话**：对于 B1 1F 概念设计，**没有一项几何内核是 P0**；“设计语义 + 校验 + 量算”才是。外部工具要等真实需求出现才引入，不能拿过去 A0 的候选清单当已选型。

## 2. 候选工具逐项评估

评分：●=强 / ◐=中 / ○=弱或不适配 / —=不适用 / `?`=未验证（未实跑）。
评价维度：精度、语义、自动化/可调用、离线、格式、性能、许可、替代性。

### 2.1 几何内核

| | Manifold | OCCT | Blender (mesh/Geometry Nodes) |
|---|---|---|---|
| 定位 | manifold 三角网格布尔/变换；确定性强 mesh 内核 | 工业 B-Rep/NURBS 精确 CAD 内核 | 通用 3D 内容创作/建模/渲染，不是 CAD 数据库 |
| 精度 | 三角网格；布尔保证 manifold；不是 NURBS/B-Rep | B-Rep 精确，支持 NURBS、布尔、STEP 等 | mesh/曲面；精度取决于算法与建模质量 |
| 建筑语义 | ○（无墙/空间/属性语义）| ○（要自己建语义层）| ○（对象名/collection 不是 MBP 语义）|
| API/自动化 | ● JS/WASM、Python、C++；`Manifold` API 直接 | ◐ C++ 原生，Python bindings 生态；学习成本高 | ● Python API + `--background`/`-b`；candidate headless；状态化 bpy 场景 |
| AI 调用便利 | ● 输入/输出 mesh 明确，功能窄 | ◐ 参数多、上下文/方法重 | ◐ 强但面很大，容易把 UI/文档状态当状态机 |
| 离线 | ● 本地库/WASM（部署需验证）| ● 本地 C++/Python | ● 本地安装；`bpy` 可作 Python module，等价 background 使用 |
| 格式 | mesh 进出（STL/OBJ/glTF 等周边）| STEP/IGES/BRep 等，需转换 | .blend、glTF、OBJ、FBX、STL 等 |
| 性能/资源 | 估计轻；**未在本轮测** | 重；**未在本轮测** | 进程大、启动慢；**未在本轮测** |
| 许可 | Apache-2.0（仓库 API 2026-12-20）| LGPL-2.1 + OCCT exception | GPL-3.0-or-later（官方 license 页/检索）；GPL 合规需具体分析 |
| 可替换性 | 中：mesh 运算结果可换库但要重测 | 中低：BRep 数据/API 绑定深 | 中：输出 glb/png 可换；bpy 脚本是 Blender 绑定 |
| **何时用** | 以后做真实布尔/实体网格（墙开洞、构件交叠）| 以后要精确 B-Rep/STEP，或施工/制造级几何 | 离线复杂几何/高质量渲染 worker、设计师批量处理 |
| **现在结论** | **暂不引入**；等几何需求→A2-2 授权再 spike | **暂不引入**；不是首个内核 | **暂不引入**；预览用现有 viewer；不要把 Blender 当产品底层 |

**方案比较（若以后要布尔）**
- **A：Manifold 先做 mesh 布尔**（快速、JS/WASM、小 API，适合 AI 自动批量）；不足是网格、不提供建筑语义、精度/拓扑要自测。
- **B：OCCT B-Rep**（精确、STEP/IFC 生态）；不足是学习/资源/部署成本大，不宜先做。
- **建议（条件性）**：只有当 A3 场景出现“必须改变墙/洞/形体”时才启动 A2-2，比较 A/B 并实测；**当前不选边**。

### 2.2 BIM / IFC / 图纸

| | IfcOpenShell | Bonsai (Blender) | web-ifc / That Open Engine | 自研 MBP |
|---|---|---|---|---|
| 定位 | 开源 IFC 工具链/几何引擎（C++/Python/TS），读写 IFC、几何、2D 图纸、校验等 | 基于 IfcOpenShell 的 Blender 原生 IFC 创作平台（旧 BlenderBIM）| 浏览器 IFC 解析/查看生态 | MAIBuild 自己的项目语义/操作/版本 |
| 语义 | IFC2x3/4/4x3，BIM 行业标准 | IFC authoring | 通常是 IFC 读取/查看较多 | 为 AI/项目/场景定制的 MBP |
| 自动化 | ● Python/TS/C++ 高 layer API；文档有示例 | ◐ Blender UI+Python | ◐ JS | ● 现有 MBP API |
| 适用点 | 未来 IFC 导入/导出、交付/交换、图纸（**后置**）| 需要人用 Blender 做 IFC 设计时 | 仅网页 IFC 查看时 | **唯一内部事实源** |
| 许可（官方/仓库 API）| LGPL-3.0（GitHub API）| IfcOpenShell 项目；Bonsai 具体 license 未独立核实 | MPL-2.0（GitHub API）| 本项目自研 |
| **现在结论** | 仅登记为未来交换层候选；**不做 IFC 集成**，不把 IFC 当内部 truth | 不引入；不把 Blender 打开当交付 | 暂不需要 | 保持为 truth；IFC/外部格式只是适配 |

**比较结论**：IfcOpenShell 与 Bonsai 是“BIM 交付/交换”的不同位置（库 vs 平台），不是 MBP 的替代。当前 A3 场景不需要 IFC；若未来需要，优先做**I/O 适配器**而非把 IFC/Blender 文档变成内部状态。

### 2.3 视觉渲染 / 交互查看

| | 现有 three.js viewer | Blender headless/Eevee/Cycles | 备注 |
|---|---|---|---|
| 角色 | 现有 0.5 万–7k 行 viewer（A0 记录）；离线单 HTML；有相机/回归截图 | 高质量离线图/复杂材质/可视化 | 不能把“能渲染”当“几何/语义正确” |
| 自动化 | 现在**没有正式 API**；CUA/脚本截图是外围 | `--background -b` + Python | 两者都只出图，不是事实 |
| 许可 | MIT（仓库 API）| GPL-3.0-or-later | 现 viewer 不重写（A2 约束） |
| **现在结论** | **预览首选**；不改 viewer；固定机位截图足够 B1 1F | **暂不引入**；等有质量需求且不成为产品运行依赖 | A0 的“three.js 保留为 view 层”仍合理 |

即使 `three.js r186` 等版本引用是 A0 旧记录，本轮未固定版本；只确认许可证 MIT（2026-12-20 API）。

### 2.4 CAD / DWG / DXF 资料

| | ezdxf | LibreDWG / ODA | 现在 |
|---|---|---|---|
| 范围 | Python DXF 读写；MIT（GitHub API）| LibreDWG：DWG 兼容读写（GPL 风险）；ODA 商业 SDK | 旧 v10 有 36KB DWG；**未在 repo/MBP 注册**；源含义未知 |
| 用途 | DXF 进/出、简单图元提取 | DWG 转换/专业兼容 | 本轮不做；不应把图纸解析结果当测量真值 |
| 现在结论 | 是未来 DXF 适配候选；需要坐标/单位/ID/provenance 合同 | 商业/许可成本 + 正确性需测；不先选 | **首个场景不用 CAD**：规格数据已够演示；缺的横纵向输入另记风险 |

**重要**：旧 v10 的 12 张 JPG 和 1 个 DWG **不在当前 Git 仓库/Workbench**；本轮只确认它们在本地旧目录存在，未用它们做测量或训练。使用前必须登记来源、日期、坐标/分辨率/测量标定。

## 3. 自研/外部的边界结论

| 能力 | 建议 | 理由 |
|---|---|---|
| 项目语义、变更/审批/回滚、来源与信任、方案比较 | **MAIBuild 自研** | 这是产品差异、也是唯一事实边界的守门员；A2-0 已有基础 |
| 设计领域模型：zone/program/constraint/metrics | **MAIBuild 自研** | A3 最大缺口；外部工具没有别的能替你表达这些语义 |
| 面积/边界/重叠/净宽/动线 | **MAIBuild 自研简单算法**；必要时外部 | 2D 简单几何不需要几何内核；检查必须有可解释证据 |
| 规则驱动陈设 / style | 复用旧 `furnish_rules` 并适配；后续再统一到 MBP | 旧 4 风格/13 卡/48 尺寸有很多细节，不应从零写 |
| 精确几何/布尔/复杂曲面 | 外部（以后选） | 不重复造 B-Rep/网格内核 |
| IFC/图纸/施工格式 | 外部适配器（以后做） | 不是内部 truth；现在没有交付需求 |
| 渲染/视觉 | 现有 viewer → 后续 Blender 离线 worker | 快/可替换；不承担正确性 |
| LLM/视觉理解 | 外部模型（provider 无绑定）| 仅做语言/图像理解/候选生成；数值/验证必须回工具 |
| MCP/Agent 协议 | 后置，待操作语义稳定 | 否则只是把空壳包装成协议 |

## 4. 许可证 / 版权 / 维护风险（本轮核实）

| 工具 | 许可证（2026-12-20 核实）| 风险 / 注意事项 |
|---|---|---|
| Manifold | Apache-2.0（GitHub API）| 低；保留 NOTICE/license；需测确定性与精度 |
| OCCT | LGPL-2.1 + OCCT exception（官方 overview/license；GitHub API 标 LGPL-2.1）| LGPL 动态/静态链接与修改需合规审查；保留 copyright/CB 文件；不要轻率静态链接/打包 |
| IfcOpenShell | LGPL-3.0（GitHub API）| 同样做链接/分发审查；别让 IFC 变内部 truth |
| three.js | MIT | 低；保留许可 |
| web-ifc | MPL-2.0 | 文件级 copyleft；保留 license；需评估维护 |
| Blender | GPL-3.0-or-later（官方 license/检索；GitHub 未自动识别）| **最高注意**：若捆绑/链接 bpy 或内置到产品，会有 GPL 分发义务；外置 CLI worker 也需法律确认；“离线 worker”不等于自动无义务。不能把 Blender 当必须运行的产品逻辑 |
| Bonsai | IfcOpenShell 项目（官方 docs 确认）；具体 GPL 兼容条款未核实 | 若要采用需单独核查 |
| ezdxf | MIT（GitHub API）| 低；DXF 不等于 DWG |
| LibreDWG / ODA | 搜索仅确认存在；**许可以官方源为准，未采用** | LibreDWG 常见 GPL；ODA 商业授权；未做本轮选择 |

**维护/活跃度（GitHub API，2026-12-20）**：这些仓库均未 archived 且当日/前一日仍有 push（blender/blender 24026★；manifold 2517★；OCCT 3318★；IfcOpenShell 3090★；three.js 121749★；web-ifc 1127★；ezdxf 1594★）。star/推送**不等于**供应商承诺或某版本质量；只表示活跃，不替代实测。

**商业/数据兼容**：
- 许可证与数据所有权的风险，主要是**再分发代码/链接方式**，不是“把 IFC/GLB 读进系统”就当然可用；具体要法务。
- 外部工具格式（IFC/GLB/DWG）**不直接成为 MAIBuild 唯一事实源**；必须经过适配器映射到 MBP 的 ID/单位/坐标/来源。
- 不能把生成图像的相似度/模型权重版权/训练数据许可当已清；本项目暂不引入生成模型。
- 对供应商 API/云模型的稳定性：provider 多源、可换，是 A0 已经接受的方向；本轮未选 provider。

## 5. 本轮已经验证与未验证的边界

**已验证（2026-12-20）**
- 官方页面/仓库：IfcOpenShell 0.9.1 支持 IFC4X3、Python/TS/C++、2D drawings、geometry；Bonsai 是 Blender 上的 IFC authoring；Manifold 明确是 manifold mesh 布尔库（非 B-Rep，无建筑语义）；Blender 支持 `bpy` 作为 Python module，等价 background；three.js/MIT、IfcOpenShell/LGPL-3.0、Manifold/Apache-2.0、web-ifc/MPL-2.0、ezdxf/MIT、OCCT/LGPL-2.1+exception 的仓库/许可证信息；GitHub API 显示活跃、非 archived。
- 本地文件事实：旧 v10 12 张 JPG、1 个 36KB DWG 存在（不在 repo）；113.7s 源视频文件本机搜索未找到；旧 `规格 JSON` 与 `furnish_rules` / audit / schedule 的名称和运行存在；B1 1F 数据核到 146.01 m² 等（见 A3_SCENARIO）。

**未验证（必须标记，不准写成“测试通过”）**
- 未安装/未运行 Manifold、OCCT、IfcOpenShell、Blender、web-ifc、ezdxf；
- 未测它们的性能、内存、准确性、文件往返、坐标/单位、macOS arm64 打包、许可具体义务；
- 未验证 Blender `bpy` module 在目标机器/版本的可用性和 headless 行为（官方文档页被 403，本轮仅用搜索摘要/许可页）；
- 未访问真实现场/照片做测量；未检查 DWG 内容与坐标系；
- 未做 IFC/STEP/GLB 的导出验收；
- 未做任何云模型/VLM 的数据合规评估。

## 6. 技术选择建议（相对 A0 原路线要改什么）

1. **不启动 Manifold/OCCT/Blender spike**：对 B1 1F 场景没必要；A0 里的“Manifold 首选”只对“几何布尔任务”成立，目前没有授权/没有场景证据。先做设计语义/校验 vertical slice。
2. **three.js 仍只做 view 层**：现有 viewer 只用于预览；绝不能成为状态/业务中心。无需重写。
3. **A2-1 MCP 延后**：操作词表/领域模型还未定义；先把 zone/program/capacity/validation 原型做窄，再考虑 MCP。
4. **IfcOpenShell/OCCT 仍后置**：只有当真实用户要求 IFC/STEP/图纸/精确 B-Rep 交付时才做 A5 适配；IFC 不成为 truth。
5. **Blender 只能作为外置离线 worker**：若用，先合法评估 GPL；不得进核心运行/持久化。
6. **CG 资产/照片/视觉**：作为“参考层”，不能作为测量/正确性依据；后续要带来源与标定。

## 7. 需要 Human 决策的许可/采购问题（如未来）

- 若采用 Blender GPL / OCCT LGPL / IfcOpenShell LGPL 的组合，需要谁做开源合规审查、许可公告、是否允许静态链接/分发？
- DWG 路径：买商业 ODA 还是用 GPL 的 LibreDWG/仅 DXF ezdxf？取决于是否永久兼容客户 DWG 文件。
- 是否允许引入云 VLM/LLM（数据是否可以出公司），以及账单/限额；证据照片/图纸是否涉密。

## 8. 来源（访问日期：2026-12-20）

- IfcOpenShell 官方主页：https://ifcopenshell.org/ （0.9.1；多语言/格式/2D drawing；schema IFC2X3/4/4X3）
- IfcOpenShell docs：https://docs.ifcopenshell.org/ifcopenshell.html
- Bonsai docs：https://docs.bonsaibim.org/ （Blender 上的 Native IFC authoring；IfcOpenShell 项目）
- Manifold README：https://raw.githubusercontent.com/elalish/manifold/master/README.md （mesh booleans，不是 B-Rep/建筑语义）
- Manifold repo/API：https://github.com/elalish/manifold ；https://manifoldcad.org/docs/jsapi/
- Blender Python module：https://docs.blender.org/api/current/info_advanced_blender_as_bpy.html （官方页面；本轮 HTTP 403，用搜索摘要）
- Blender license：https://www.blender.org/about/license/ （官方页面；本轮 HTTP 403，用搜索摘要）
- OCCT overview/license：https://github.com/Open-Cascade-SAS/OCCT （GitHub API license LGPL-2.1）；官方 license 文本在 `https://sources.debian.org/src/opencascade/7.8.1%2bdfsg1-3/OCCT_LGPL_EXCEPTION.txt`
- three.js docs：https://threejs.org/docs/ ；license MIT（GitHub API）
- web-ifc：https://github.com/ThatOpen/engine_web-ifc （MPL-2.0）
- ezdxf：https://github.com/mozman/ezdxf （MIT）
- GitHub repo metadata（stars/pushed/license）通过 GitHub REST API 读取：blender/blender、elalish/manifold、Open-Cascade-SAS/OCCT、IfcOpenShell/IfcOpenShell、mrdoob/three.js、ThatOpen/engine_web-ifc、mozman/ezdxf（2026-12-20）。
- A0 旧路线：`交接包/docs/下一代架构_2026-12-20/07_TECH_SELECTION.md`（历史建议，不是本轮已实测结论）。

> 注：网页为外部资料，引用只作为资料；这些工具在本轮均**未在本机实际安装/运行**。软件许可最终判断请法务/项目负责人确认。
