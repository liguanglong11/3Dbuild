// A3-2-T2 natural-language change dispatcher (small, deterministic).
// Recognises the frozen T1 change request: increase experience workstations by N.
// It returns a structured change request and applies seats to free north-side
// slots around existing tables; it never changes zone geometry or other props.
import { countCapacity } from './layout-solver.mjs'

export function parseChangeRequest(text) {
  const t = String(text || '')
  const prog = /experience/i.test(t) ? 'experience' : null
  const inc = t.match(/(?:工位|workstation)[^0-9]{0,20}(?:增加|加)\s*(\d+)/i) || t.match(/(?:增加|加)\s*(\d+)\s*(?:个)?\s*(?:工位|workstation)/i)
  const to = t.match(/至\s*(\d+)\s*(?:个)?/i)
  if (!prog || !inc) return { ok: false, code: 'E_CHANGE_UNRECOGNIZED', message: 'cannot parse a change request from text', hint: 'Use e.g. "把 experience 的工位增加 2 个（至 10 个）".', text }
  return { ok: true, kind: 'increaseCapacity', programKey: prog, metric: 'workstations', delta: parseInt(inc[1], 10), targetTotal: to ? parseInt(to[1], 10) : null, text, parser: 'deterministic-keyword-v1' }
}

export function applySeatRequest(candidate, request) {
  if (!request.ok) throw new Error('change request not parsed')
  if (request.kind !== 'increaseCapacity' || request.programKey !== 'experience') throw new Error('this experimental dispatcher only supports experience workstations')
  const c = structuredClone(candidate)
  const zone = c.zones.find((z) => z.key === 'experience'); if (!zone) throw new Error('no experience zone')
  const before = countCapacity(c.props, c.zones)
  const need = (request.targetTotal ?? (before.experience_workstations + request.delta)) - before.experience_workstations
  if (need <= 0) throw new Error('target already reached')
  const tables = c.props.filter((p) => p.zoneKey === 'experience' && p.type === '桌子').sort((a, b) => a.position[0] - b.position[0])
  const occupied = (x, y) => c.props.some((p) => p.zoneKey === 'experience' && Math.abs(p.position[0] - x) < 0.01 && Math.abs(p.position[1] - y) < 0.01)
  const slots = []
  for (const t of tables) { const cx = t.position[0], cy = t.position[1]; for (const [dx, dy, rot] of [[-0.35, 0.8, 180], [0.35, 0.8, 180], [-0.35, -0.8, 0], [0.35, -0.8, 0]]) { const x = Math.round((cx + dx) * 100) / 100, y = Math.round((cy + dy) * 100) / 100; if (!occupied(x, y)) slots.push({ x, y, rot, table: t.name }) } }
  // Spread additions: use one free north slot per table first.
  const picked = []
  for (const t of tables) { const free = slots.find((s) => s.table === t.name && s.rot === 180 && !picked.includes(s)); if (free) picked.push(free); if (picked.length >= need) break }
  if (picked.length < need) for (const s of slots) { if (!picked.includes(s)) picked.push(s); if (picked.length >= need) break }
  if (picked.length < need) return { ok: false, code: 'E_CHANGE_NO_SEAT_SLOT', message: `only ${picked.length}/${need} free slots found`, hint: 'Relax layout or increase zone area.', candidate: c }
  picked.forEach((s, i) => c.props.push({ name: `修订新增体验工位椅${String(i + 1).padStart(2, '0')}`, type: '椅子', zoneKey: 'experience', position: [s.x, s.y, 0.45], rotationDeg: s.rot }))
  const after = countCapacity(c.props, c.zones)
  for (const k of Object.keys(before)) if (k !== 'experience_workstations' && after[k] < before[k]) throw new Error(`change would reduce ${k}: ${before[k]}→${after[k]}`)
  return { ok: true, candidate: c, addedProps: picked.map((s, i) => ({ name: `修订新增体验工位椅${String(i + 1).padStart(2, '0')}`, type: '椅子', position: [s.x, s.y, 0.45], rotationDeg: s.rot, table: s.table })), beforeCapacity: before, afterCapacity: after, deltaRequested: request.delta, targetTotal: request.targetTotal, otherMetricsNonDecrease: true }
}
