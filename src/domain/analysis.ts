import type { Board, Item, Nesting, Parameters, PiecePlacement, Result } from '../core/types'
import { emptyRoom, layout, occupiedArea } from './nesting'

export function evaluate(items: Item[], parameters: Parameters, board?: Board): Result {
  const trim = Math.max(0, Number(parameters.trim) || 0)
  const kerf = Math.max(0, Number(parameters.kerf) || 0)
  const width = Math.max(0, (Number(parameters.width) || 0) - 2 * trim)
  const height = Math.max(0, (Number(parameters.height) || 0) - 2 * trim)
  const net = emptyRoom(Number(parameters.width) || 0, Number(parameters.height) || 0, trim)
  const measured: Board = board
    // 绑定余板时以板册尺寸为上限：实测放不下或填大都不能虚占板外空间。
    ? { ...board, width: Math.min(Number(parameters.width) || board.width, board.width), height: Math.min(Number(parameters.height) || board.height, board.height) }
    : { id: '', label: '临时净尺', width: Number(parameters.width) || 0, height: Number(parameters.height) || 0, grain: '沿长边', kind: 'offcut' }
  const trial = layout(measured, trim, kerf, items)
  const placed: PiecePlacement[] = trial.placed.map((entry, index) => ({
    id: entry.item.id,
    name: entry.item.name,
    order: index + 1,
    x: entry.rect.x,
    y: entry.rect.y,
    width: entry.width,
    height: entry.height,
    rotated: entry.rotated,
  }))
  const used = occupiedArea(trial.placed)
  const pending = trial.pending.length
  const largest = Math.max(0, ...trial.rooms.map(space => space.width * space.height))
  const returned = trial.rooms.reduce((sum, space) => sum + space.width * space.height, 0)
  const findings: Result['findings'] = []
  const marks: Result['plot']['marks'] = []
  for (const piece of placed) {
    findings.push({
      id: piece.id,
      title: piece.name,
      detail: `第 ${piece.order} 刀序 · 起点 (${piece.x}, ${piece.y}) mm${piece.rotated ? ' · 旋转 90°' : ' · 顺纹'} · 板面 ${measured.width} × ${measured.height} mm`,
      value: `${piece.width} × ${piece.height} mm`,
      tone: 'good',
    })
    marks.push({ label: piece.name, value: piece.width * piece.height / 100, group: '已入版' })
  }
  for (const entry of trial.pending) {
    findings.push({
      id: entry.item.id,
      title: entry.item.name,
      detail: `${entry.reason}请换用更大余板或改小零件。`,
      value: '待改板',
      tone: 'warn',
    })
    marks.push({ label: entry.item.name, value: 0, limit: Math.max(0, entry.width * entry.height) / 100, group: '待改板' })
  }
  const nesting: Nesting = {
    boardId: board?.id ?? null,
    boardLabel: board?.label ?? '临时净尺',
    board: { width: measured.width, height: measured.height, trim, kerf },
    net,
    placed,
    pending: trial.pending.map(entry => ({
      id: entry.item.id,
      name: entry.item.name,
      width: entry.width,
      height: entry.height,
      reason: entry.reason,
    })),
    remainder: trial.rooms,
  }
  return {
    headline: !items.length ? '待录入零件' : pending ? `${pending} 件待改板` : '本单零件均已入版',
    summary: `${nesting.boardLabel} 实测 ${measured.width} × ${measured.height} mm，四边各留 ${trim} mm，锯缝 ${kerf} mm；车间按板左上角复核首件坐标。`,
    metrics: [
      { label: '入版数量', value: `${placed.length} / ${items.length}`, detail: '已分配可切矩形' },
      { label: '净面利用率', value: `${(width && height ? used / (width * height) * 100 : 0).toFixed(1)}%`, detail: '零件面积 ÷ 去修边后的净面' },
      { label: '最大连续余料', value: `${Math.round(largest / 100)} cm²`, detail: '可回库的最大剩余矩形' },
      { label: '回库余料合计', value: `${Math.round(returned / 100)} cm²`, detail: `${trial.rooms.length} 块互不重叠的直切矩形` },
    ],
    findings,
    plot: { title: '各零件实际占用面积', unit: 'cm²', variant: 'bars', marks },
    nesting,
  }
}
