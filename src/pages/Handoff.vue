<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { boardById } from '../domain/boards'
import { useWorkspace, workspace } from '../store'
import LayoutPanel from '../components/LayoutPanel.vue'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const message = ref('')
const tone = ref<'good' | 'warn' | 'neutral'>('neutral')
function runStatus(runId: string) {
  const record = app.state.handoffs.find(item => item.runId === runId)
  return record?.status === 'issued' ? '已签发' : record?.status === 'superseded' ? '已拒签' : '待签发'
}
function runTone(runId: string) {
  const status = runStatus(runId)
  return status === '已签发' ? 'good' : status === '已拒签' ? 'warn' : 'neutral'
}

const run = computed(() => app.state.runs.find(row => row.id === selected.value)
  // 优先落在最早一份仍未结论的试排；若无，则停在最近的拒签记录，方便工位查看原因；最后才停最新一份。
  ?? app.state.runs.find(row => !app.state.handoffs.some(item => item.runId === row.id))
  ?? app.state.runs.find(row => app.state.handoffs.some(item => item.runId === row.id && item.status === 'superseded'))
  ?? app.state.runs[0])
const records = computed(() => run.value
  ? app.state.handoffs.filter(item => item.runId === run.value!.id).sort((a, b) => b.at.localeCompare(a.at))
  : [])
const current = computed(() => records.value[0])
const signed = computed(() => current.value?.status === 'issued')
const rejected = computed(() => current.value?.status === 'superseded')
const board = computed(() => boardById(app.state, run.value?.result.nesting?.boardId ?? run.value?.boardId))

// 同一标签页的重试沿用同一尝试号（sessionStorage 每个标签页独立）；
// 跨标签页则各持不同尝试号，由签发簿记在第一份写盘后拒绝后到者。
function token(runId: string) {
  const key = `xuzhe-07:attempt:${runId}`
  const existing = sessionStorage.getItem(key)
  if (existing) return existing
  const fresh = crypto.randomUUID()
  sessionStorage.setItem(key, fresh)
  return fresh
}

function choose(id: string) {
  selected.value = id
  note.value = ''
  message.value = ''
  tone.value = 'neutral'
}

function sign() {
  if (!run.value) return
  const outcome = workspace.sign(run.value.id, note.value, token(run.value.id))
  tone.value = outcome.outcome === 'signed' ? 'good' : outcome.outcome === 'superseded' ? 'warn' : 'neutral'
  message.value = outcome.error || '已签发，原板已扣减，切剩矩形已回库。'
  if (outcome.outcome === 'signed') note.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。">
      <AppButton @click="workspace.reload()">同步库存</AppButton>
    </SectionHead>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><div class="actions"><h2>演算历史</h2></div>
          <div class="run-list">
            <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
              <div class="run-choice-head"><strong>{{ row.scenario }} · {{ row.boardLabel }}</strong><StatusPill :tone="runTone(row.id)">{{ runStatus(row.id) }}</StatusPill></div>
              <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入 · {{ row.result.headline }}</small>
            </button>
          </div>
        </section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : rejected ? 'warn' : 'neutral'">{{ signed ? '已签发' : rejected ? '已拒签' : '待签发' }}</StatusPill></div>
          <p class="muted small">原板：{{ board?.label ?? run.boardLabel }} · {{ board ? board.width + ' × ' + board.height + ' mm' : '（临时净尺）' }}{{ board?.kind === 'offcut' ? ' · 回库余料' : '' }}</p>
          <div v-if="current">
            <p class="signed-note" :class="{ rejected }">{{ signed ? current.note : current.reason }}<br /><small>{{ rowTime(current.at) }} · 尝试 {{ current.attempt.slice(0, 8) }}</small></p>
            <template v-if="signed">
              <h3>回库余料 <small>{{ current.offcuts.length }} 块</small></h3>
              <ul class="offcut-list">
                <li v-for="(tile, index) in current.offcuts" :key="index">{{ tile.width }} × {{ tile.height }} mm</li>
                <li v-if="!current.offcuts.length" class="muted">没有可回库的余料。</li>
              </ul>
            </template>
            <p v-if="rejected" class="muted small">本份保留原试排与刀路，未扣板、未回库；请换用其它余板另行试排。</p>
          </div>
          <label v-if="!current" class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!current" primary :disabled="app.state.role !== 'reviewer' || !run.result.nesting?.boardId" @click="sign">{{ meta.handoff }}</AppButton>
            <AppButton v-if="signed" :disabled="app.state.role === 'reader'" @click="exportHandoff(run, current)">导出凭证</AppButton>
          </div>
          <p v-if="message" class="feedback" :class="{ ok: tone === 'good' }" role="alert">{{ message }}</p>
          <p v-if="!current && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
          <p v-if="!current && !run.result.nesting?.boardId" class="feedback">这份试排没有绑定余板，不能签发扣板。</p>
        </section>
      </div>
      <div class="result-stack">
        <LayoutPanel v-if="run.result.nesting" :nesting="run.result.nesting" />
        <ResultPanel :result="run.result" />
      </div>
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
