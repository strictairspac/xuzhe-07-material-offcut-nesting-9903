import type { Board, Item, Rect } from '../core/types'

export function emptyRoom(width: number, height: number, trim: number): Rect {
  return { x: trim, y: trim, width: Math.max(0, width - 2 * trim), height: Math.max(0, height - 2 * trim) }
}

export function roomCandidates(rooms: Rect[], width: number, height: number, locked: boolean) {
  const orientations: { width: number; height: number; rotated: boolean }[] = [{ width, height, rotated: false }]
  if (!locked && width !== height) orientations.push({ width: height, height: width, rotated: true })
  return rooms.flatMap(rect => orientations
    .filter(value => value.width <= rect.width && value.height <= rect.height)
    .map(value => {
      const side = rect.width - value.width
      const end = rect.height - value.height
      return { rect, ...value, side: Math.min(side, end), end: Math.max(side, end) }
    }))
}

export function bestRoom(rooms: Rect[], width: number, height: number, locked: boolean) {
  return roomCandidates(rooms, width, height, locked)
    .sort((a, b) => a.side - b.side || a.end - b.end || a.rect.y - b.rect.y || a.rect.x - b.rect.x)[0]
}

export function splitRoom(room: Rect, width: number, height: number, kerf: number): Rect[] {
  const across = room.width - width - kerf
  const down = room.height - height - kerf
  const right: Rect = { x: room.x + width + kerf, y: room.y, width: across, height }
  const below: Rect = { x: room.x, y: room.y + height + kerf, width, height: down }
  if (across > down) right.height = room.height
  else below.width = room.width
  return [right, below].filter(space => space.width > 0 && space.height > 0)
}

export type SortedPiece = { item: Item; width: number; height: number }

export function sortPieces(items: Item[]): SortedPiece[] {
  return items
    .map(item => ({ item, width: Number(item.values.width), height: Number(item.values.height) }))
    .sort((a, b) => b.width * b.height - a.width * a.height || a.item.id.localeCompare(b.item.id))
}

export function isLocked(item: Item) {
  return item.values.grain === '锁定长边'
}

export type Layout = {
  rooms: Rect[]
  placed: { item: Item; rect: Rect; width: number; height: number; rotated: boolean }[]
  pending: { item: Item; width: number; height: number; reason: string }[]
}

export function layout(board: Board, trim: number, kerf: number, items: Item[]): Layout {
  const net = emptyRoom(board.width, board.height, trim)
  let rooms: Rect[] = net.width > 0 && net.height > 0 ? [net] : []
  const laid: Layout['placed'] = []
  const pending: Layout['pending'] = []
  for (const entry of sortPieces(items)) {
    const width = entry.width
    const height = entry.height
    if (!(width > 0 && height > 0)) {
      pending.push({ item: entry.item, width, height, reason: '尺寸无效，无法上板。' })
      continue
    }
    const fit = bestRoom(rooms, width, height, isLocked(entry.item))
    if (!fit) {
      pending.push({ item: entry.item, width, height, reason: `${width} × ${height} mm 在现有余料或纹向限制下放不下。` })
      continue
    }
    const inner: Rect = { x: fit.rect.x, y: fit.rect.y, width: fit.width, height: fit.height }
    // 余空间在扣除锯缝与修边后按直切分割，两块互不重叠。
    rooms = [...rooms.filter(room => room !== fit.rect), ...splitRoom(fit.rect, fit.width, fit.height, kerf)]
    laid.push({ item: entry.item, rect: inner, width: fit.width, height: fit.height, rotated: fit.rotated })
  }
  return { rooms, placed: laid, pending }
}

export function occupiedArea(placed: Layout['placed']) {
  return placed.reduce((sum, piece) => sum + piece.width * piece.height, 0)
}
