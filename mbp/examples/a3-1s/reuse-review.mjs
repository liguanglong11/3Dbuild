// A3-1S-FINDINGS-RESOLUTION F-04: per-item old-asset reuse classification.
//
// This is a DATA-SUFFICIENCY review, not an assertion about the physical state
// of an asset. `not_participating` in a design plan is a design choice and is
// never used as evidence for NOT_REUSABLE here. The actual condition,
// existence and measured dimensions of every item are NOT_VERIFIED.
import { propFootprint } from '../../src/design.mjs'

export const ASSET_REUSE_SCHEMA = 'a3-1s-asset-reuse-review/1'

const ROLE = Object.freeze({
  沙发: '休息/会客座', 茶几: '会客桌', 地毯: '地面软装', 长椅: '休息座', 落地灯: '照明',
  挂画: '墙面装饰', 仙人掌盆栽: '绿植装饰', 书架: '陈列/收纳', 边几: '小桌', 接待台: '入口接待',
  吧椅: '高脚座', 扶手椅: '休息座', 青瓷赏碗: '装饰展示', 仙鹤铜塑: '装饰展示',
  '陶制茶罐·中式': '装饰展示', 壁灯: '墙面照明', 垃圾桶: '辅助',
})

// The following generic movable types have an unambiguous rule-table footprint,
// original position/rotation and ID. This supports *reuse candidacy*, not a
// physical acceptance. All items still lack physical-condition evidence.
const REUSABLE_TYPES = new Set(['沙发', '茶几', '地毯', '长椅', '落地灯', '仙人掌盆栽', '边几', '吧椅', '扶手椅', '垃圾桶'])

// Missing visual content, ambiguous dimension params, mounting/electrical data.
const INSUFFICIENT_TYPES = new Map([
  ['挂画', '只有主题名、颜色与占位尺寸；没有画芯/图像/风格信息，也无实物状态，无法判断是否适合雨林主题或可继续使用。'],
  ['青瓷赏碗', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['仙鹤铜塑', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['陶制茶罐·中式', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['书架', '参数.宽_m=1.6 与 propSizes 默认宽 1.8 不一致；旧记录未说明用哪个口径，实际尺寸/完好度未核实。'],
  ['接待台', '参数.长度_m=2.4 与 propSizes 默认 2.92 不一致（且 propFootprint 当前只识别 长_m/宽_m）；实际尺寸/完好度未核实。'],
  ['壁灯', '参数.高_m=2.2 与规则表高度 0.235 含义不同；安装高度、电压/布线、完好度均无数据，不能判断能否复用。'],
])

function addCount(obj, key) { obj[key] = (obj[key] || 0) + 1 }

/** Build a 39-item review. `states` maps 'A'/'B' to committed design states. */
export function buildAssetReuseReview({ baseState, states }) {
  const old = baseState.entities.filter((e) => e.type === 'prop' && e.id.startsWith('vena.prop.B1.0.'))
    .slice().sort((a, b) => a.id.localeCompare(b.id))
  const newTypeCounts = {}
  for (const o of Object.keys(states || {})) {
    newTypeCounts[o] = {}
    for (const e of states[o].entities) if (e.type === 'prop' && e.id.startsWith('a3.1s.prop.')) addCount(newTypeCounts[o], e.attrs?.类型 || '<missing>')
  }
  const counts = { REUSABLE: 0, NOT_REUSABLE: 0, INSUFFICIENT_DATA: 0 }
  const items = []
  for (const p of old) {
    const type = p.attrs?.['类型'] || null
    const spaceRel = baseState.relations.find((r) => r.kind === 'contains' && r.to === p.id && baseState.entities.some((e) => e.id === r.from && e.type === 'space'))
    const oldSpace = spaceRel ? baseState.entities.find((e) => e.id === spaceRel.from) : null
    const f = propFootprint(p)
    const classification = REUSABLE_TYPES.has(type) ? 'REUSABLE' : 'INSUFFICIENT_DATA'
    counts[classification]++
    const gapReasons = []
    if (INSUFFICIENT_TYPES.has(type)) gapReasons.push(INSUFFICIENT_TYPES.get(type))
    gapReasons.push('实物是否存在、现状/完好度、产权与可否搬入未核实（源数据为照片推定粗模型，非实测清单）。')
    if (classification === 'REUSABLE') gapReasons.push('尺寸来自旧 propSizes 模板/参数，不是现场实测；以概念阶段的数据充分性筛选为准。')
    const sameTypeNew = Object.fromEntries(Object.entries(newTypeCounts).map(([o, c]) => [o, c[type] || 0]))
    items.push({
      index: items.length + 1, id: p.id, name: p.name, type,
      oldSpaceId: oldSpace?.id || null, oldSpaceName: oldSpace?.name || null,
      oldPosition: p.transform?.position || null, oldRotationDeg: p.transform?.rotationDeg ?? 0,
      footprintByRule_m: f ? { width_m: f.width_m, depth_m: f.depth_m, height_m: f.height_m } : null,
      footprintBasis: 'propFootprint(prop) — template dimension + original rotation; NOT a field measurement',
      knownAttrs: { 托管: p.attrs?.['托管'] || null, 颜色: p.attrs?.['颜色'] || null, 参数: p.attrs?.['参数'] || null },
      originalFunctionFromRecord: '原记录没有独立的功能/用途字段；此处按类型与位置的角色推断',
      originalRoleInferred: ROLE[type] || 'unknown',
      classification,
      basis: classification === 'REUSABLE'
        ? '记录有唯一 ID、类型、原位置/旋转、规则表尺寸、托管来源；属通用可移动家具，未发现记录内的硬性不适用证据。可进入下一步复用候选评审（非实物验收）。'
        : (INSUFFICIENT_TYPES.get(type) || '缺少必要数据'),
      dataGaps: gapReasons,
      aDisposition: 'not_participating', bDisposition: 'not_participating',
      dispositionNote: 'A/B 未采用（设计取舍），不等于 NOT_REUSABLE；本轮没有改动方案。',
      sameTypeNewCountByOption: sameTypeNew,
      directTypeMatchCandidate: classification === 'REUSABLE' && Object.values(sameTypeNew).some((n) => n > 0),
    })
  }
  return {
    schema: ASSET_REUSE_SCHEMA,
    source: 'baseState from 交接包/维纳乐园_园区规格.json (photo-estimated model, not site measurement)',
    scope: 'concept-stage data-sufficiency screen for reuse; not physical/legal/ownership acceptance',
    counts, total: items.length,
    classificationDefinition: {
      REUSABLE: '现有记录足以支持把该件作为下一阶段复用候选（不为实物可继续使用背书）',
      NOT_REUSABLE: '存在明确且可追溯的不适用理由；本轮没有这类记录',
      INSUFFICIENT_DATA: '缺少必要数据，不能判断复用可行性',
    },
    categories: {
      reusableTypes: [...REUSABLE_TYPES].sort(),
      insufficientReasonByType: Object.fromEntries([...INSUFFICIENT_TYPES.entries()].map(([k, v]) => [k, v])),
      notReusableCount: 0,
      note: '没有记录明确注明损坏/固定/禁用；不得把设计未采用当作 NOT_REUSABLE。',
    },
    items,
  }
}
