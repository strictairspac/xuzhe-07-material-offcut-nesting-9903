export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; boardId?: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Parameters = Record<string, InputValue>

export type Rect = { x: number; y: number; width: number; height: number }
export type Grain = '沿长边'
export type BoardKind = 'stock' | 'offcut'
export type Board = { id: string; label: string; width: number; height: number; grain: Grain; kind: BoardKind }
export type Offcut = Board & { sourceRunId: string; handoffId: string; boardId: string; at: string; x: number; y: number }
export type OffcutSize = { width: number; height: number }
export type Booking = { boardId: string; runId: string; handoffId: string; at: string }

export type PiecePlacement = { id: string; name: string; order: number; x: number; y: number; width: number; height: number; rotated: boolean }
export type PendingPiece = { id: string; name: string; width: number; height: number; reason: string }
export type Nesting = {
  boardId: string | null
  boardLabel: string
  board: { width: number; height: number; trim: number; kerf: number }
  net: Rect
  placed: PiecePlacement[]
  pending: PendingPiece[]
  remainder: Rect[]
}

export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; nesting?: Nesting }

export type Role = 'operator' | 'reviewer' | 'reader'
export type HandoffStatus = 'issued' | 'superseded'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; boardId?: string | null; boardLabel?: string; result: Result }
export type Handoff = {
  id: string
  runId: string
  at: string
  note: string
  status: HandoffStatus
  attempt: string
  boardId: string | null
  boardLabel: string
  offcuts: OffcutSize[]
  reason: string
}
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; boards: (Board | Offcut)[]; bookings: Booking[]; role: Role }
