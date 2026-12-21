<script setup lang="ts">
import { computed, ref } from "vue";
import { barPath, niceStep, PERIODS, periodBuckets, sumBucket, utcToday } from "../../chart";
import type { Period } from "../../chart";
import { fmt, plural } from "../../format";
import type { AccountStats } from "../../providers";
import ChartFrame from "./ChartFrame.vue";

const { accounts } = defineProps<{ accounts: AccountStats[] }>();

const SLOTS = 8;
const PLOT_H = 160;
const AXIS_W = 40;
const BAR_SIZES: Record<Period, { w: number; gap: number }> = {
  month: { w: 14, gap: 6 },
  quarter: { w: 28, gap: 12 },
  year: { w: 34, gap: 14 },
};
const CATEGORIES = { account: "By account", host: "By host", total: "All accounts" } as const;

const category = ref<keyof typeof CATEGORIES>("total");
const period = ref<Period>("year");

// Hues are assigned in group order and never recycled; a 9th group folds into "Other".
const series = computed(() => {
  const groups = new Map<string, Record<string, number>[]>();
  for (const a of accounts) {
    if (!a.contributionDays) continue;
    const label =
      category.value === "account"
        ? `${a.username} · ${a.host}`
        : category.value === "host"
          ? a.host
          : "All accounts";
    groups.set(label, [...(groups.get(label) ?? []), a.contributionDays]);
  }
  const entries = [...groups];
  const named = entries.slice(0, entries.length > SLOTS ? SLOTS - 1 : SLOTS);
  const list = named.map(([label, days], i) => ({ label, slot: i + 1, days }));
  const rest = entries.slice(named.length).flatMap(([, days]) => days);
  if (rest.length) list.push({ label: "Other", slot: SLOTS, days: rest });
  return list;
});

// Bars for the selected period, stacked by the selected category.
const bars = computed(() => {
  const { w, gap } = BAR_SIZES[period.value];
  const columns = periodBuckets(period.value, utcToday()).map((b) => ({
    ...b,
    values: series.value.map((s) => ({ s, n: sumBucket(s.days, b) })),
  }));
  const max = Math.max(1, ...columns.map((c) => c.values.reduce((a, v) => a + v.n, 0)));
  const step = niceStep(max / 3);
  const top = Math.ceil(max / step) * step;
  const scale = (n: number) => (n / top) * PLOT_H;

  return {
    ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step),
    scale,
    barWidth: w,
    width: AXIS_W + columns.length * (w + gap),
    columns: columns.map((c, i) => {
      const x = AXIS_W + i * (w + gap) + gap / 2;
      let y = PLOT_H;
      const nonZero = c.values.filter((v) => v.n > 0);
      const segments = nonZero.map((v, j) => {
        // A 2px surface gap separates stacked segments.
        const h = Math.max(1, scale(v.n) - (j > 0 ? 2 : 0));
        y -= h + (j > 0 ? 2 : 0);
        return { ...v, x, y, h, isTop: j === nonZero.length - 1 };
      });
      return { ...c, x, segments };
    }),
  };
});
</script>

<template>
  <figure class="chart">
    <figcaption class="chart-head">
      <span>Contributions over time</span>
      <span class="chart-controls">
        <select v-model="period" aria-label="Period">
          <option v-for="(text, key) in PERIODS" :key="key" :value="key">{{ text }}</option>
        </select>
        <select v-model="category" aria-label="Category">
          <option v-for="(text, key) in CATEGORIES" :key="key" :value="key">{{ text }}</option>
        </select>
      </span>
    </figcaption>
    <ul v-if="series.length > 1" class="legend">
      <li v-for="s in series" :key="s.label">
        <span class="swatch" :style="{ background: `var(--series-${s.slot})` }" />{{ s.label }}
      </li>
    </ul>
    <ChartFrame v-slot="{ show, hide }">
      <svg
        class="bars"
        :viewBox="`0 -8 ${bars.width} ${PLOT_H + 32}`"
        :style="{ minWidth: `${bars.width}px` }"
        role="img"
        :aria-label="`Contributions bar chart, ${PERIODS[period].toLowerCase()}`"
      >
        <g v-for="t in bars.ticks" :key="t">
          <line
            :x1="AXIS_W"
            :x2="bars.width"
            :y1="PLOT_H - bars.scale(t)"
            :y2="PLOT_H - bars.scale(t)"
            class="grid"
          />
          <text
            :x="AXIS_W - 6"
            :y="PLOT_H - bars.scale(t) + 4"
            text-anchor="end"
            class="axis-label"
          >
            {{ fmt(t) }}
          </text>
        </g>
        <g v-for="c in bars.columns" :key="c.from">
          <path
            v-for="seg in c.segments"
            :key="seg.s.label"
            :d="barPath(seg.x, seg.y, bars.barWidth, seg.h, seg.isTop)"
            :fill="`var(--series-${seg.s.slot})`"
            tabindex="0"
            @mouseenter="show($event, `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)"
            @focus="show($event, `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)"
            @blur="hide"
          />
          <text
            :x="c.x + bars.barWidth / 2"
            :y="PLOT_H + 18"
            text-anchor="middle"
            class="axis-label"
          >
            {{ c.label }}
          </text>
        </g>
      </svg>
    </ChartFrame>
  </figure>
</template>
