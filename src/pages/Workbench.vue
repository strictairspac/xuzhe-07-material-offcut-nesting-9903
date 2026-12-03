<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios, scenarioBoard } from '../domain/controls'
import { availableBoards } from '../domain/boards'
import { evaluate } from '../domain/analysis'
import { useWorkspace, workspace } from '../store'
import type { Snapshot } from '../core/types'
import FieldInput from '../components/FieldInput.vue'
import LayoutPanel from '../components/LayoutPanel.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const boardId = ref<string>(scenarios[0].boardId ?? '')
const excluded = ref<string[]>([])
const error = ref('')
const saved = ref('')
const runs = computed(() => app.state.runs)
const boards = computed(() => availableBoards(app.state))
const selectedBoard = computed(() => boards.value.find(board => board.id === boardId.value) ?? boards.value[0])
const selectedItems = computed(() => app.state.items.filter(item => !excluded.value.includes(item.id)))
// 试排不占板：在内存中演算，不写库存、不生成凭证，直到签发才扣原板。
const preview = computed(() => evaluate(selectedItems.value, values.value, selectedBoard.value))
const activeRun = computed(() => runs.value[0])
const boardStatus = computed(() => {
  const board = selectedBoard.value
  if (!board) return '暂无可用余板，请先回库或录入新的余料。'
  return board.kind === 'offcut' ? '上一位工位回库的余料' : '库管量取的整板余料'
})

watch(boards, rows => {
  if (!rows.some(row => row.id === boardId.value)) boardId.value = rows[0]?.id ?? ''
}, { immediate: true })

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  const board = scenarioBoard(scenarios[index], app.state.boards)
  if (board) boardId.value = board.id
  error.value = ''
  saved.value = ''
}

function pickBoard(event: Event) {
  boardId.value = (event.target as HTMLSelectElement).value
  error.value = ''
  saved.value = ''
}

function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}

function submit() {
  const board = selectedBoard.value
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selectedItems.value.map(item => item.id), board)
  saved.value = error.value ? '' : `已存入${board ? ' ' + board.label : ''} 的试排结果，待交接签发。`
}

function loadRun(row: Snapshot) {
  if (row.boardId) boardId.value = row.boardId
  values.value = { ...row.parameters }
  const index = scenarios.findIndex(scenario => scenario.name === row.scenario)
  if (index >= 0) scenarioIndex.value = index
  // 按历史快照的输入清单还原勾选状态，让试排可复现。
  excluded.value = app.state.items.filter(item => !row.inputs.includes(item.name + ' · ' + item.id)).map(item => item.id)
  error.value = ''
  saved.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择余板与输入记录，生成可以复核的首件坐标；试排不占板。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <label class="field"><span>余板 / 回库余料</span>
          <select :value="selectedBoard?.id ?? ''" name="board" @change="pickBoard">
            <option v-if="!boards.length" value="">暂无可用余板</option>
            <option v-for="board in boards" :key="board.id" :value="board.id">{{ board.label }} · {{ board.width }} × {{ board.height }} mm</option>
          </select>
          <small>{{ boardStatus }}</small>
        </label>
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="activeRun" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <p v-if="saved" class="feedback ok" role="status">{{ saved }}</p>
        <p class="muted small">试排只保存在当前页面，不扣原板；签发时才锁定原板并把切剩矩形回库。</p>
      </form>
      <div class="result-stack">
        <LayoutPanel :nesting="preview.nesting!" live />
        <ResultPanel :result="preview" />
      </div>
    </div>
    <section v-if="runs.length" class="panel">
      <h2>已存入的试排 <small>{{ runs.length }} 份 · 未占板</small></h2>
      <p class="muted small">同一块余板可以留多份不同试排，签发时只认其中一份；载入后可在本页继续改刀路再存。</p>
      <div class="run-list">
        <button v-for="row in runs" :key="row.id" class="run-choice" @click="loadRun(row)">
          <div class="run-choice-head"><strong>{{ row.scenario }} · {{ row.boardLabel }}</strong><StatusPill :tone="app.state.handoffs.some(h => h.runId === row.id && h.status === 'issued') ? 'good' : app.state.handoffs.some(h => h.runId === row.id) ? 'warn' : 'neutral'">{{ app.state.handoffs.some(h => h.runId === row.id && h.status === 'issued') ? '已签发' : app.state.handoffs.some(h => h.runId === row.id) ? '已拒签' : '待签发' }}</StatusPill></div>
          <small>{{ rowTime(row.at) }} · {{ row.result.headline }} · {{ row.parameters.width }} × {{ row.parameters.height }} mm</small>
        </button>
      </div>
    </section>
  </main>
</template>
