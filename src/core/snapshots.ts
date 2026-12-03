import { evaluate } from '../domain/analysis'
import type { Board, Item, Parameters, Snapshot } from './types'

export function createSnapshot(items: Item[], values: Parameters, scenario: string, board?: Board): Snapshot {
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const parameters = { ...values }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs,
    boardId: board?.id ?? null,
    boardLabel: board?.label ?? '临时净尺',
    result: evaluate(items, parameters, board),
  }
}
