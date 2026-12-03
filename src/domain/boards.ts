import type { Board, Offcut, State } from '../core/types'

export const seedBoards: Board[] = [
  { id: 'WO-18', label: 'WO-18 胡桃木余板', width: 620, height: 430, grain: '沿长边', kind: 'stock' },
  { id: 'WO-21', label: 'WO-21 白蜡木短档余板', width: 375, height: 420, grain: '沿长边', kind: 'stock' },
  { id: 'WO-24', label: 'WO-24 枫木柜侧余板', width: 520, height: 300, grain: '沿长边', kind: 'stock' },
]

export function allBoards(state: State): Board[] {
  return state.boards
}

export function boardConsumed(state: State, boardId: string | null | undefined) {
  if (!boardId) return false
  return state.bookings.some(booking => booking.boardId === boardId)
}

export function availableBoards(state: State): Board[] {
  const stock = state.boards.filter(board => board.kind === 'stock' && !boardConsumed(state, board.id))
  const offcuts = state.boards
    .filter((board): board is Offcut => board.kind === 'offcut' && !boardConsumed(state, board.id))
    .sort((a, b) => b.at.localeCompare(a.at))
  return [...stock, ...offcuts]
}

export function boardById(state: State, boardId: string | null | undefined) {
  return boardId ? state.boards.find(board => board.id === boardId) : undefined
}

export function boardSizeLabel(board: Pick<Board, 'width' | 'height'>) {
  return `${board.width} × ${board.height} mm`
}
