<script setup lang="ts">
import { computed, useId } from 'vue'

const props = withDefaults(defineProps<{
  data: number[]
  color?: 'primary' | 'success' | 'warning' | 'error' | 'neutral'
  height?: number
  width?: number
  fill?: boolean
  smooth?: boolean
}>(), {
  color: 'primary',
  height: 32,
  width: 96,
  fill: true,
  smooth: true
})

const gradId = useId()

const strokeColor = computed(() => {
  if (props.color === 'success') return 'var(--ui-success)'
  if (props.color === 'warning') return 'var(--ui-warning)'
  if (props.color === 'error') return 'var(--ui-error)'
  if (props.color === 'neutral') return 'var(--ui-text-muted)'
  return 'var(--ui-primary)'
})

const geometry = computed(() => {
  const vals = props.data.filter(v => Number.isFinite(v))
  if (!vals.length) return { line: '', area: '', last: null as { x: number, y: number } | null }
  const pad = 3
  const w = Math.max(24, props.width)
  const h = Math.max(16, props.height)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const pts = vals.map((val, idx) => {
    const x = vals.length === 1 ? w / 2 : pad + (idx / (vals.length - 1)) * (w - pad * 2)
    const y = h - pad - ((val - min) / span) * (h - pad * 2)
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
  })

  if (pts.length === 1) {
    const p = pts[0]!
    return { line: `M ${pad} ${p.y} L ${w - pad} ${p.y}`, area: '', last: p }
  }

  let line = `M ${pts[0]!.x} ${pts[0]!.y}`
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1]!
    const curr = pts[i]!
    if (props.smooth) {
      const mx = Math.round(((prev.x + curr.x) / 2) * 10) / 10
      line += ` C ${mx} ${prev.y}, ${mx} ${curr.y}, ${curr.x} ${curr.y}`
    } else {
      line += ` L ${curr.x} ${curr.y}`
    }
  }
  const first = pts[0]!
  const last = pts[pts.length - 1]!
  const area = `${line} L ${last.x} ${h - pad} L ${first.x} ${h - pad} Z`
  return { line, area, last }
})
</script>

<template>
  <svg
    :width="width"
    :height="height"
    :viewBox="`0 0 ${Math.max(24, width)} ${Math.max(16, height)}`"
    class="shrink-0 overflow-visible"
    aria-hidden="true"
  >
    <defs>
      <linearGradient
        :id="gradId"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop offset="0%" :stop-color="strokeColor" stop-opacity="0.24" />
        <stop offset="100%" :stop-color="strokeColor" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path
      v-if="fill && geometry.area"
      :d="geometry.area"
      :fill="`url(#${gradId})`"
    />
    <path
      v-if="geometry.line"
      :d="geometry.line"
      fill="none"
      :stroke="strokeColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <circle
      v-if="geometry.last"
      :cx="geometry.last.x"
      :cy="geometry.last.y"
      r="2.25"
      :fill="strokeColor"
    />
  </svg>
</template>
