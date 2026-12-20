// A3-2-T2 quantity / cost governance (isolated branch).
// Counts come only from the evaluated design state. Matched prices are the
// existing project reference estimate table (NOT quotes); uncovered items are
// listed separately and never silently priced. Furniture/soft scope is explicit.
import crypto from 'node:crypto'
import fs from 'node:fs'
import { designView, evaluateDesign } from '../../src/design.mjs'

const PRICE_CLASSES = {
  fixed_price: '确定价格：有生效报价/合同（本项目当前无）',
  reference_price: '参考价格：项目已有静态参考估算表（asset_registry 单价表）',
  estimate_price: '估算价格：agent/经验假设（本轮未用它填补价表缺口）',
  unknown_price: '未知价格：没有可用价，不计入合计'
}

export function quantityCostV2(state, priceDoc, meta = {}) {
  const v = designView(state); if (!v.applicable) throw new Error('quantityCostV2 requires a design state')
  const counts = new Map()
  for (const id of v.floorPropIds) { const p = v.byId.get(id); if (!p) continue; const t = p.attrs?.['类型'] || p.attrs?.type || 'UNKNOWN'; counts.set(t, (counts.get(t) || 0) + 1) }
  const items = []; const unpriced = []; let subtotalLow = 0, subtotalHigh = 0, pricedTypes = 0
  for (const [type, quantity] of [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'))) {
    const rate = priceDoc.prices?.[type]
    if (!rate) { unpriced.push({ type, quantity, priceClass: 'unknown_price', reason: 'no row in original asset_registry unit price table' }); continue }
    pricedTypes++
    const [unitLow, unitHigh] = rate; const low = quantity * unitLow, high = quantity * unitHigh
    subtotalLow += low; subtotalHigh += high
    items.push({ type, quantity, unitLow, unitHigh, low, high, priceClass: 'reference_price', priceBasis: 'asset_registry 单价表 static reference range; not a quote', priceSource: priceDoc.source || '交接包/asset_registry.json', priceDate: meta.priceDate ?? null })
  }
  // Applicable construction quantity: area is known, but no construction rates are supplied.
  const areaMetrics = evaluateDesign(state).metrics || []
  const floorArea = areaMetrics.find((m) => m.id === 'space_area_total')?.value ?? null
  const nonFurniture = [{ kind: 'floor_area_m2', quantity: floorArea, source: 'geometry width×depth recompute', priceClass: 'no_rate_supplied', includedInTotal: false, note: 'applicable construction quantity can be counted; construction rates (labor/material/MEP etc.) are not supplied' }]
  const unknownValue = unpriced.reduce((s, x) => s + x.quantity, 0)
  return {
    schema: 'a3-2-t2-quantity-cost/1', revision: state.manifest.revision, currency: 'CNY',
    quantitySource: 'derived from design state entity counts + property type (schema/state revisions linked below)', stateRevision: state.manifest.revision,
    priceSource: { path: priceDoc.source || '交接包/asset_registry.json', sourceSha256: meta.sourceSha256 || null, description: priceDoc.note || null, priceDate: meta.priceDate ?? null, dateKnown: meta.priceDate != null, retrievedAt: meta.retrievedAt ?? null, grade: 'reference_price', notQuote: true },
    scope: 'furniture & soft goods only; not a construction budget; equipment list not supplied',
    priceClasses: PRICE_CLASSES,
    items, pricedTypes, subtotalLow, subtotalHigh, unpriced, unpricedUnits: unknownValue,
    total: { low: subtotalLow, high: subtotalHigh, coverage: unknownValue === 0 ? 'all counted items priced at reference grade' : 'PARTIAL — unpriced items excluded', includes: 'furniture/soft reference estimate only' },
    nonFurnitureQuantities: nonFurniture,
    constructionCost: { status: 'NOT_AVAILABLE', reason: 'no labor/material/MEP/demolition/transport/tax rates provided; do not infer a construction budget' },
    equipment: { status: 'NOT_AVAILABLE', reason: 'no equipment list/spec supplied' },
    budget: { supplied: false, status: 'UNKNOWN', compliance: 'UNKNOWN', note: 'budget B was not provided; cannot judge compliance' },
    uncertain: ['price table is static reference not quote; no date field; no supplier confirmation', 'quantity assumes design state is final candidate concept; not a procurement takeoff'],
    excluded: ['施工人工', '辅材', '机电', '拆除清运', '运输', '安装', '税费', '设计费', '审批', '设备采购', '照明/布艺/导视制作', '运营']
  }
}

export function writeCostReport(state, priceDoc, outPath, meta = {}) {
  const r = quantityCostV2(state, priceDoc, meta)
  fs.writeFileSync(outPath, JSON.stringify(r, null, 2) + '\n'); return r
}
