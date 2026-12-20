// A3-1S-FINDINGS-RESOLUTION F-04 / F-08: per-item old-asset reuse classification.
//
// DATA-SUFFICIENCY review only. `not_participating` in a design plan is a
// design choice and is never used as evidence for NOT_REUSABLE. This module
// does not claim physical existence/condition/ownership or field measurements.
//
// F-08: a type whitelist is only ONE necessary condition. REUSABLE requires all
// mandatory record-level evidence checks to pass (see REUSE_EVIDENCE_FIELDS).
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { propFootprint, rectOfGeometry, getRules } from '../../src/design.mjs'

export const ASSET_REUSE_SCHEMA = 'a3-1s-asset-reuse-review/2'
export const REUSE_EVIDENCE_SCHEMA = 'a3-1s-reuse-evidence/1'

export const REUSE_EVIDENCE_FIELDS = Object.freeze([
  { key: 'uniqueId', label: '唯一 ID', definition: 'entity.id / attrs.id / legacy.legacyId 非空、各自在本组旧陈设内唯一，且 attrs.id == legacy.legacyId' },
  { key: 'type', label: '类型', definition: 'attrs.类型 是非空字符串且存在于规则尺寸表；只是必要证据，不等于可复用资格' },
  { key: 'originalPosition', label: '原位置', definition: 'transform.position 三个数有限、位于原所属 space 矩形内，且存在 space--contains-->prop 关系' },
  { key: 'rotation', label: '旋转/方向', definition: 'transform.rotationDeg 是有限数；用于 footprint 方向判定（本轮全部类型均要求记录）' },
  { key: 'sizeSource', label: '尺寸或可验证的尺寸来源', definition: 'propFootprint 可算且尺寸均为正；来源是规则快照 propSizes 且对其来源文件 SHA-256 验证通过，或完整可识别的实例参数；参数键不完整/冲突→不通过' },
  { key: 'provenance', label: '原始数据来源及 provenance', definition: 'legacy.sourceSha256 == 当前旧规格文件 SHA-256，legacy.path 可解析到源 JSON 且源对象 id == attrs.id，legacyId 一致' },
])

const ROLE = Object.freeze({
  沙发: '休息/会客座', 茶几: '会客桌', 地毯: '地面软装', 长椅: '休息座', 落地灯: '照明',
  挂画: '墙面装饰', 仙人掌盆栽: '绿植装饰', 书架: '陈列/收纳', 边几: '小桌', 接待台: '入口接待',
  吧椅: '高脚座', 扶手椅: '休息座', 青瓷赏碗: '装饰展示', 仙鹤铜塑: '装饰展示',
  '陶制茶罐·中式': '装饰展示', 壁灯: '墙面照明', 垃圾桶: '辅助',
})

// Necessary only — never sufficient. A whitelisted type with missing evidence
// is downgraded to INSUFFICIENT_DATA by the evidence gate below.
export const REUSABLE_TYPES = new Set(['沙发', '茶几', '地毯', '长椅', '落地灯', '仙人掌盆栽', '边几', '吧椅', '扶手椅', '垃圾桶'])

const INSUFFICIENT_TYPES = new Map([
  ['挂画', '只有主题名、颜色与占位尺寸；没有画芯/图像/风格信息，也无实物状态，无法判断是否适合雨林主题或可继续使用。'],
  ['青瓷赏碗', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['仙鹤铜塑', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['陶制茶罐·中式', '只有名称、颜色和占位尺寸；没有照片、造型/材质/完好度、产权或实物存在信息，无法判断是否可复用。'],
  ['书架', '参数.宽_m=1.6 与 propSizes 默认宽 1.8 不一致；旧记录未说明用哪个口径，实际尺寸/完好度未核实。'],
  ['接待台', '参数.长度_m=2.4 与 propSizes 默认 2.92 不一致（且 propFootprint 当前只识别 长_m/宽_m）；实际尺寸/完好度未核实。'],
  ['壁灯', '参数.高_m=2.2 与规则表高度 0.235 含义不同；安装高度、电压/布线、完好度均无数据，不能判断能否复用。'],
])

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const RULES = getRules()
const SPEC_PATH = join(ROOT, '交接包/维纳乐园_园区规格.json')
const shaFile = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
let sourceRead = null, sourceSha = null
try { sourceRead = JSON.parse(readFileSync(SPEC_PATH, 'utf8')); sourceSha = shaFile(SPEC_PATH) } catch (e) { sourceRead = null; sourceSha = null }
const sizesSourceEntry = (RULES.sources || []).find((s) => String(s.path).replaceAll('\\', '/').endsWith('/tools/prop_sizes.json')) || null
let sizesFileSha = null
try { if (sizesSourceEntry?.path) sizesFileSha = shaFile(join(ROOT, sizesSourceEntry.path)) } catch { sizesFileSha = null }
const sizesSourceVerified = !!(sizesSourceEntry && sizesFileSha && sizesFileSha === sizesSourceEntry.sha256)

function resolveLegacyPath(obj, path) {
  if (typeof path !== 'string' || !path.startsWith('/')) return { found: false, value: null }
  let cur = obj
  for (const seg of path.split('/').filter(Boolean)) {
    if (Array.isArray(cur)) { if (!/^\d+$/.test(seg)) return { found: false, value: null }; cur = cur[Number(seg)] }
    else if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, seg)) cur = cur[seg]
    else return { found: false, value: null }
  }
  return { found: true, value: cur }
}

function addCount(obj, key) { obj[key] = (obj[key] || 0) + 1 }
const inc = addCount

/**
 * Evaluate the mandatory record-level evidence for one old prop.
 * No physical verification is performed; all fields are about the archived record.
 * `idFreq` is an optional scope frequency map keyed by entity.id.
 */
export function evaluateReuseEvidence(prop, { idFreq = null, attrsIdFreq = null, legacyIdFreq = null, oldSpace = null } = {}) {
  const a = prop.attrs || {}
  const type = typeof a['类型'] === 'string' ? a['类型'] : null
  const pos = prop.transform?.position
  const rot = prop.transform?.rotationDeg
  const params = (a['参数'] && typeof a['参数'] === 'object' && !Array.isArray(a['参数'])) ? a['参数'] : null
  const paramKeys = params ? Object.keys(params) : []
  const base = { propId: prop.id || null, type }

  const entityIdOk = typeof prop.id === 'string' && prop.id.length > 0 && (!idFreq || idFreq[prop.id] === 1)
  const attrsIdOk = typeof a.id === 'string' && a.id.length > 0 && (!attrsIdFreq || attrsIdFreq[a.id] === 1)
  const legacyIdOk = typeof prop.legacy?.legacyId === 'string' && prop.legacy.legacyId.length > 0 && (!legacyIdFreq || legacyIdFreq[prop.legacy.legacyId] === 1)
  const idConsistent = !!a.id && a.id === prop.legacy?.legacyId
  const uniqueId = { passed: entityIdOk && attrsIdOk && legacyIdOk && idConsistent, entityId: prop.id || null, attrsId: a.id || null, legacyId: prop.legacy?.legacyId || null, entityIdUnique: entityIdOk, attrsIdUnique: attrsIdOk, legacyIdUnique: legacyIdOk, consistent: idConsistent }

  const typeKnown = typeof type === 'string' && type.length > 0 && !!RULES.propSizes?.[type]
  const typeCheck = { passed: typeKnown, value: type, knownInSizeTable: typeKnown, eligibleGenericType: REUSABLE_TYPES.has(type), note: 'whitelist is necessary, never sufficient' }

  const posFinite = Array.isArray(pos) && pos.length >= 3 && pos.every((x) => Number.isFinite(x))
  let inSpace = false
  if (posFinite && oldSpace?.geometry) {
    const r = rectOfGeometry(oldSpace.geometry)
    inSpace = !!r && pos[0] >= r.x0 - 1e-9 && pos[0] <= r.x1 + 1e-9 && pos[1] >= r.y0 - 1e-9 && pos[1] <= r.y1 + 1e-9
  }
  const originalPosition = { passed: posFinite && !!oldSpace && inSpace, value: pos || null, spaceId: oldSpace?.id || null, insideRecordedSpace: inSpace }

  const rotationOk = Number.isFinite(rot)
  const rotation = { passed: rotationOk, value: Number.isFinite(rot) ? rot : null, requirement: 'finite rotationDeg (footprint/orientation; all current types)' }

  let sizeSource
  const f = propFootprint(prop)
  const positiveFootprint = !!(f && f.width_m > 0 && f.depth_m > 0 && f.height_m > 0)
  if (paramKeys.length === 0) {
    const ps = type ? RULES.propSizes?.[type] : null
    const tableDimsOk = !!(ps && [ps.宽, ps.深, ps.高].every((n) => Number.isFinite(n) && n > 0))
    sizeSource = {
      passed: positiveFootprint && tableDimsOk && sizesSourceVerified,
      basis: 'rule-snapshot type template', template: ps || null, footprint: f ? { width_m: f.width_m, depth_m: f.depth_m, height_m: f.height_m } : null,
      sourcePath: sizesSourceEntry?.path || null, sourceSha256: sizesSourceEntry?.sha256 || null, sourceFileSha256: sizesFileSha, sourceVerified: sizesSourceVerified,
      note: 'type-level template dimension, not an item measurement',
    }
  } else {
    // Recognized instance-level dimensions are allowed; anything else is
    // ambiguous and must be downgraded (e.g. old 书架.宽_m alone, 长度_m, 高_m).
    const onlyTarget = paramKeys.length === 1 && paramKeys[0] === '目标尺寸_m' && Number(params['目标尺寸_m']) > 0
    const pair = Number(params['长_m']) > 0 && Number(params['宽_m']) > 0 && paramKeys.every((k) => k === '长_m' || k === '宽_m' || k === '高_m')
    const recognized = onlyTarget || pair
    sizeSource = { passed: positiveFootprint && recognized, basis: recognized ? 'instance params' : 'UNRECOGNIZED_OR_CONFLICTING_PARAM_KEYS', parameterKeys: paramKeys, footprint: f ? { width_m: f.width_m, depth_m: f.depth_m, height_m: f.height_m } : null, sourcePath: 'entity.attrs.参数', sourceVerified: false, note: 'params are recognized only as 目标尺寸_m OR 长_m+宽_m(+高_m); conflicting keys are not trusted' }
  }

  const leg = prop.legacy || {}
  const pathResolved = sourceRead ? resolveLegacyPath(sourceRead, leg.path) : { found: false, value: null }
  const shaMatches = !!sourceSha && leg.sourceSha256 === sourceSha
  const pathMatchesId = pathResolved.found && pathResolved.value && pathResolved.value.id === a.id
  const provenance = { passed: shaMatches && pathResolved.found && pathMatchesId && leg.legacyId === a.id, sourceSha256: leg.sourceSha256 || null, currentSourceSha256: sourceSha, shaMatches, path: leg.path || null, pathResolves: pathResolved.found, sourceIdMatches: !!pathMatchesId, legacyIdMatches: leg.legacyId === a.id }

  const evidence = { uniqueId, type: typeCheck, originalPosition, rotation, sizeSource, provenance }
  const failedFields = REUSE_EVIDENCE_FIELDS.map((x) => x.key).filter((k) => !evidence[k].passed)
  return { ...base, evidence, allRequiredEvidencePassed: failedFields.length === 0, failedFields, typeEligibleGeneric: REUSABLE_TYPES.has(type), typeKnown }
}

/** Build the 39-item review; `states` maps 'A'/'B' to committed design states. */
export function buildAssetReuseReview({ baseState, states }) {
  const old = baseState.entities.filter((e) => e.type === 'prop' && e.id.startsWith('vena.prop.B1.0.'))
    .slice().sort((a, b) => a.id.localeCompare(b.id))
  const idFreq = {}, attrsIdFreq = {}, legacyIdFreq = {}
  for (const p of old) { inc(idFreq, p.id); inc(attrsIdFreq, p.attrs?.id); inc(legacyIdFreq, p.legacy?.legacyId) }
  const newTypeCounts = {}
  for (const o of Object.keys(states || {})) {
    newTypeCounts[o] = {}
    for (const e of states[o].entities) if (e.type === 'prop' && e.id.startsWith('a3.1s.prop.')) addCount(newTypeCounts[o], e.attrs?.类型 || '<missing>')
  }
  const counts = { REUSABLE: 0, NOT_REUSABLE: 0, INSUFFICIENT_DATA: 0 }
  const fieldPassCounts = Object.fromEntries(REUSE_EVIDENCE_FIELDS.map((x) => [x.key, 0]))
  const items = []
  for (const p of old) {
    const type = p.attrs?.['类型'] || null
    const spaceRel = baseState.relations.find((r) => r.kind === 'contains' && r.to === p.id && baseState.entities.some((e) => e.id === r.from && e.type === 'space'))
    const oldSpace = spaceRel ? baseState.entities.find((e) => e.id === spaceRel.from) : null
    const f = propFootprint(p)
    const ev = evaluateReuseEvidence(p, { idFreq, attrsIdFreq, legacyIdFreq, oldSpace })
    for (const k of Object.keys(fieldPassCounts)) if (ev.evidence[k].passed) fieldPassCounts[k]++
    let classification = 'INSUFFICIENT_DATA'
    let reasonCode = 'REQUIRED_EVIDENCE_INCOMPLETE'
    let basis = 'REQUIRED_EVIDENCE_INCOMPLETE: ' + (ev.failedFields.length ? ev.failedFields.join(', ') : 'unknown')
    const typeReason = INSUFFICIENT_TYPES.get(type)
    if (ev.allRequiredEvidencePassed && ev.typeEligibleGeneric && !typeReason) {
      classification = 'REUSABLE'; reasonCode = 'RECORD_EVIDENCE_COMPLETE_GENERIC_TYPE'
      basis = 'REUSABLE record-level candidate: all mandatory evidence fields pass; generic movable type; no record-level disqualifier. NOT physical acceptance (condition/ownership/measurement unknown).'
    } else if (ev.allRequiredEvidencePassed && ev.typeEligibleGeneric && typeReason) {
      reasonCode = 'TYPE_SPECIFIC_EVIDENCE_INSUFFICIENT'; basis = typeReason
    } else if (ev.allRequiredEvidencePassed && !ev.typeEligibleGeneric) {
      reasonCode = typeReason ? 'TYPE_SPECIFIC_EVIDENCE_INSUFFICIENT' : 'TYPE_NOT_IN_GENERIC_WHITELIST'
      basis = typeReason || 'type is not in the reviewed generic-movable whitelist; cannot classify as REUSABLE'
    }
    counts[classification]++
    const gapReasons = []
    if (typeReason) gapReasons.push(typeReason)
    if (!ev.allRequiredEvidencePassed) gapReasons.unshift('必需证据不完整/无效: ' + ev.failedFields.join(', '))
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
      classification, reasonCode, basis,
      evidence: ev.evidence, failedEvidenceFields: ev.failedFields, allRequiredEvidencePassed: ev.allRequiredEvidencePassed,
      dataGaps: gapReasons,
      aDisposition: 'not_participating', bDisposition: 'not_participating',
      dispositionNote: 'A/B 未采用（设计取舍），不等于 NOT_REUSABLE；本轮没有改动方案。',
      sameTypeNewCountByOption: sameTypeNew,
      directTypeMatchCandidate: classification === 'REUSABLE' && Object.values(sameTypeNew).some((n) => n > 0),
    })
  }
  const whitelistCandidates = old.filter((p) => REUSABLE_TYPES.has(p.attrs?.['类型'])).length
  const whitelistWithEvidence = items.filter((it) => it.evidence.type.eligibleGenericType && it.allRequiredEvidencePassed && !INSUFFICIENT_TYPES.has(it.type)).length
  return {
    schema: ASSET_REUSE_SCHEMA,
    source: 'baseState from 交接包/维纳乐园_园区规格.json (photo-estimated model, not site measurement)',
    scope: 'concept-stage record-level data-sufficiency screen for reuse; NOT physical/legal/ownership acceptance',
    counts, total: items.length,
    evidenceAudit: { total: items.length, requiredFieldPassCounts: fieldPassCounts, allRequiredFieldsPassed: items.filter((it) => it.allRequiredEvidencePassed).length, whitelistCandidates, whitelistAndEvidenceAndNoTypeIssue: whitelistWithEvidence, whitelistButEvidenceFailed: Math.max(0, whitelistCandidates - whitelistWithEvidence) },
    evidenceRules: {
      schema: REUSE_EVIDENCE_SCHEMA, requiredFields: REUSE_EVIDENCE_FIELDS,
      whitelistIsNecessaryNotSufficient: true,
      sourceVerification: { legacySpecPath: '交接包/维纳乐园_园区规格.json', legacySpecSha256: sourceSha, legacySpecReadable: !!sourceRead, propSizesSourcePath: sizesSourceEntry?.path || null, propSizesSourceDeclaredSha256: sizesSourceEntry?.sha256 || null, propSizesSourceFileSha256: sizesFileSha, propSizesSourceVerified: sizesSourceVerified },
      note: 'all passed evidence is about the archived record; physical existence/condition/ownership/measurements remain NOT_VERIFIED',
    },
    classificationDefinition: {
      REUSABLE: 'all required record-level evidence fields pass + reviewed generic movable type + no type-specific insufficiency → next-stage reuse candidate (not physical acceptance)',
      NOT_REUSABLE: '存在明确且可追溯的不适用理由；本轮没有这类记录',
      INSUFFICIENT_DATA: '任一 required evidence field 缺失/无效，或类型/外观/安装等数据不足，不能判断复用可行性',
    },
    categories: {
      reusableTypes: [...REUSABLE_TYPES].sort(),
      insufficientReasonByType: Object.fromEntries([...INSUFFICIENT_TYPES.entries()].map(([k, v]) => [k, v])),
      notReusableCount: 0,
      note: '没有记录明确注明损坏/固定/禁用；不得把设计未采用当作 NOT_REUSABLE。类型白名单只是必要条件。',
    },
    items,
  }
}
