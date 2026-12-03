<script setup lang="ts">
import { computed } from 'vue'
import type { Nesting } from '../core/types'
import { numberLabel } from '../core/workspace'

const props = defineProps<{ nesting: Nesting; live?: boolean }>()
const caption = computed(() => props.live ? '本页试排（不占板）' : '签发时按此刀路切板')
const boardLabel = computed(() => props.nesting.boardLabel)
</script>

<template>
  <section class="panel">
    <div class="actions"><h2>板面刀路</h2><StatusPill :tone="nesting.pending.length ? 'warn' : 'good'">{{ caption }}</StatusPill></div>
    <p class="muted small">{{ boardLabel }} · 净面 {{ nesting.board.width }} × {{ nesting.board.height }} mm · 每边修边 {{ nesting.board.trim }} mm · 锯缝 {{ nesting.board.kerf }} mm</p>
    <div class="board-scroll">
      <svg class="board-map" :viewBox="`0 0 ${Math.max(nesting.board.width, 1)} ${Math.max(nesting.board.height, 1)}`" role="img" :aria-label="`${boardLabel} 试排刀路`">
        <rect x="0" y="0" :width="nesting.board.width" :height="nesting.board.height" class="board-outline" />
        <rect :x="nesting.net.x" :y="nesting.net.y" :width="nesting.net.width" :height="nesting.net.height" class="board-net" />
        <g v-for="piece in nesting.placed" :key="'p-' + piece.id">
          <rect :x="piece.x" :y="piece.y" :width="piece.width" :height="piece.height" class="piece" />
          <text :x="piece.x + piece.width / 2" :y="piece.y + piece.height / 2" class="piece-label" text-anchor="middle" dominant-baseline="middle">{{ piece.order }}</text>
        </g>
        <g v-for="(tile, index) in nesting.remainder" :key="'r-' + index">
          <rect :x="tile.x" :y="tile.y" :width="tile.width" :height="tile.height" class="remainder" />
          <text :x="tile.x + tile.width / 2" :y="tile.y + tile.height / 2" class="remainder-label" text-anchor="middle" dominant-baseline="middle">{{ tile.width }}×{{ tile.height }}</text>
        </g>
      </svg>
    </div>
    <div class="board-legend">
      <span class="legend piece">已入版零件</span>
      <span class="legend remainder">回库余料</span>
      <span class="legend net">修边净面</span>
    </div>
    <div class="table-scroll board-table">
      <table aria-label="首件刀序">
        <thead><tr><th scope="col">刀序</th><th scope="col">零件</th><th scope="col">尺寸</th><th scope="col">起点</th><th scope="col">朝向</th></tr></thead>
        <tbody>
          <tr v-for="piece in nesting.placed" :key="'row-' + piece.id">
            <td>{{ piece.order }}</td><td>{{ piece.name }}</td><td>{{ piece.width }} × {{ piece.height }} mm</td>
            <td>({{ piece.x }}, {{ piece.y }})</td><td>{{ piece.rotated ? '旋转 90°' : '顺纹' }}</td>
          </tr>
          <tr v-if="!nesting.placed.length"><td colspan="5" class="muted">暂无可入版零件。</td></tr>
        </tbody>
      </table>
    </div>
    <div class="remainder-list">
      <h3>回库余料 <small>{{ nesting.remainder.length }} 块 · {{ numberLabel(nesting.remainder.reduce((sum, tile) => sum + tile.width * tile.height, 0) / 100) }} cm²</small></h3>
      <ul>
        <li v-for="(tile, index) in nesting.remainder" :key="'tile-' + index">{{ tile.width }} × {{ tile.height }} mm · 起点 ({{ tile.x }}, {{ tile.y }})</li>
        <li v-if="!nesting.remainder.length" class="muted">没有可回库的余料。</li>
      </ul>
    </div>
  </section>
</template>
