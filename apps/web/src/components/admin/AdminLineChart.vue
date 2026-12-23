<script setup lang="ts">
import { computed } from 'vue'

interface LineSeries {
  name: string
  color: string
  values: number[]
}

const props = withDefaults(
  defineProps<{
    labels: string[]
    series: LineSeries[]
    height?: number
  }>(),
  { height: 220 },
)

const width = 640
const padding = { top: 16, right: 16, bottom: 30, left: 36 }

const chart = computed(() => {
  const count = Math.max(props.labels.length, 1)
  const maxValue = Math.max(
    1,
    ...props.series.flatMap((item) => item.values),
  )
  const innerWidth = width - padding.left - padding.right
  const innerHeight = props.height - padding.top - padding.bottom
  const xAt = (index: number) =>
    count === 1 ? padding.left + innerWidth / 2 : padding.left + (index / (count - 1)) * innerWidth
  const yAt = (value: number) => padding.top + innerHeight - (value / maxValue) * innerHeight
  const lines = props.series.map((item) => ({
    ...item,
    points: item.values
      .map((value, index) => `${xAt(index).toFixed(1)},${yAt(value).toFixed(1)}`)
      .join(' '),
    dots: item.values.map((value, index) => ({
      x: xAt(index),
      y: yAt(value),
      value,
    })),
  }))
  const gridValues = [0, 0.5, 1].map((ratio) => ({
    y: padding.top + innerHeight - ratio * innerHeight,
    label: Math.round(maxValue * ratio),
  }))
  const labelIndexes = props.labels
    .map((_, index) => index)
    .filter((index) => {
      if (count <= 7) return true
      const step = Math.ceil(count / 6)
      return index % step === 0 || index === count - 1
    })
  return {
    lines,
    gridValues,
    labelIndexes,
    xAt,
    yAt,
    innerHeight,
  }
})
</script>

<template>
  <div class="w-full">
    <div class="mb-2 flex flex-wrap items-center gap-3 text-xs text-muted">
      <span v-for="item in series" :key="item.name" class="inline-flex items-center gap-1.5">
        <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" />
        {{ item.name }}
      </span>
    </div>
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      class="h-auto w-full"
      role="img"
      :aria-label="series.map((item) => item.name).join(', ')"
    >
      <line
        v-for="grid in chart.gridValues"
        :key="grid.label"
        :x1="padding.left"
        :x2="width - padding.right"
        :y1="grid.y"
        :y2="grid.y"
        stroke="currentColor"
        class="text-default"
        stroke-dasharray="3 4"
        stroke-width="1"
      />
      <text
        v-for="grid in chart.gridValues"
        :key="`label-${grid.label}`"
        :x="padding.left - 6"
        :y="grid.y + 3"
        text-anchor="end"
        class="fill-muted text-[10px]"
      >
        {{ grid.label }}
      </text>
      <text
        v-for="index in chart.labelIndexes"
        :key="`x-${index}`"
        :x="chart.xAt(index)"
        :y="height - 8"
        text-anchor="middle"
        class="fill-muted text-[10px]"
      >
        {{ labels[index]?.slice(5) ?? '' }}
      </text>
      <g v-for="line in chart.lines" :key="line.name">
        <polyline
          :points="line.points"
          fill="none"
          :stroke="line.color"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle
          v-for="(dot, dotIndex) in line.dots"
          :key="dotIndex"
          :cx="dot.x"
          :cy="dot.y"
          r="2.5"
          :fill="line.color"
        >
          <title>{{ labels[dotIndex] }} · {{ line.name }}: {{ dot.value }}</title>
        </circle>
      </g>
    </svg>
  </div>
</template>
