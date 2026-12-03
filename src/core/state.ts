import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { seedBoards, boardConsumed } from '../domain/boards'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { Board, Handoff, Item, Offcut, Parameters, Role, State } from './types'

function initial(): State {
  return {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    boards: structuredClone(seedBoards),
    bookings: [],
    role: 'operator',
  }
}

export type SignOutcome = 'signed' | 'superseded' | 'blocked' | 'failed'

export function createWorkspace() {
  let current: State = readState() ?? initial()
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  function reload() {
    const stored = readState()
    // 其它标签页可能刚写入，重新读取后同步本页；身份切换只影响当前页面。
    if (stored) {
      current = { ...stored, role: current.role }
      for (const refresh of observers) refresh()
    }
    return current
  }

  function sign(runId: string, note: string, attempt: string) {
    if (current.role !== 'reviewer') return { error: '请切换到复核员后签发。', outcome: 'blocked' as SignOutcome }
    if (!note.trim()) return { error: '请填写交接说明。', outcome: 'blocked' as SignOutcome }
    // 签发前先对齐其它标签页写入的库存与凭证，再作唯一判定。
    reload()
    const run = current.runs.find(row => row.id === runId)
    if (!run) return { error: '这份演算记录已经不存在。', outcome: 'blocked' as SignOutcome }
    const prior = current.handoffs.find(handoff => handoff.runId === runId && handoff.attempt === attempt)
    if (prior) {
      return prior.status === 'issued'
        ? { error: '', outcome: 'signed' as SignOutcome }
        : { error: prior.reason, outcome: 'superseded' as SignOutcome }
    }
    // 同一份试排已有结论：重试沿用原凭证，不重复扣板或回库；异板结论不影响本板。
    const settled = current.handoffs.find(handoff => handoff.runId === runId)
    if (settled) {
      return settled.status === 'issued'
        ? { error: '这份记录已签发，未重复扣板。', outcome: 'signed' as SignOutcome }
        : { error: settled.reason, outcome: 'superseded' as SignOutcome }
    }
    const boardId = run.result.nesting?.boardId ?? run.boardId ?? null
    const boardLabel = run.boardLabel ?? run.result.nesting?.boardLabel ?? '临时净尺'
    const base = {
      id: crypto.randomUUID(),
      runId,
      at: new Date().toISOString(),
      note: note.trim(),
      attempt,
      boardId,
      boardLabel,
    }
    if (boardConsumed(current, boardId)) {
      // 先签成的一份已占用该板：本份保留原试排，仅追加拒签原因，不拦其它板。
      const held = current.bookings.find(booking => booking.boardId === boardId)
      const reason = `余板 ${boardLabel} 已由先签成的交接凭证占用，本份保留原试排并拒签` + (held ? `（凭证 ${held.handoffId.slice(0, 8)}）。` : '。')
      const handoffs: Handoff[] = [{ ...base, status: 'superseded', offcuts: [], reason }, ...current.handoffs]
      const error = commit({ ...current, handoffs })
      return error
        ? { error, outcome: 'failed' as SignOutcome }
        : { error: reason, outcome: 'superseded' as SignOutcome }
    }
    const board = current.boards.find(row => row.id === boardId)
    const offcuts: Offcut[] = (run.result.nesting?.remainder ?? [])
      .filter(tile => tile.width > 0 && tile.height > 0)
      .map((tile, index) => ({
        id: `OFF-${base.id.slice(0, 8)}-${index + 1}`,
        label: `${boardLabel} 回库余料 ${tile.width} × ${tile.height} mm`,
        width: tile.width,
        height: tile.height,
        grain: board?.grain ?? '沿长边',
        kind: 'offcut' as const,
        sourceRunId: runId,
        handoffId: base.id,
        boardId: boardId ?? '',
        at: base.at,
        x: tile.x,
        y: tile.y,
      }))
    const next: State = {
      ...current,
      handoffs: [
        {
          ...base,
          status: 'issued',
          offcuts: offcuts.map(tile => ({ width: tile.width, height: tile.height })),
          reason: '',
        },
        ...current.handoffs,
      ],
      bookings: boardId
        ? [{ boardId, runId, handoffId: base.id, at: base.at }, ...current.bookings]
        : current.bookings,
      boards: offcuts.length ? [...current.boards, ...offcuts] : current.boards,
    }
    const error = commit(next)
    return error ? { error, outcome: 'failed' as SignOutcome } : { error: '', outcome: 'signed' as SignOutcome }
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    reload,
    role(role: Role) {
      const base = reload()
      return commit({ ...base, role })
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      // 以最新存储为基线合并，避免覆盖另一标签页刚写入的试排与凭证。
      const base = reload()
      if (!item.id) return commit({ ...base, items: [...base.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...base, items: base.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const base = reload()
      return commit({ ...base, items: base.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[], board?: Board) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const base = reload()
      const items = base.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const snapshot = createSnapshot(items, parameters, scenario, board)
        return commit({ ...base, runs: [snapshot, ...base.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign,
  }
}

export const workspace = createWorkspace()
