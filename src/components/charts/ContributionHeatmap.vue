<script setup lang="ts">
import { computed } from "vue";
import { utcToday } from "../../chart";
import { plural } from "../../format";
import ChartFrame from "./ChartFrame.vue";

const { days } = defineProps<{ days: Record<string, number>[] }>();

const DAY_MS = 86_400_000;
const CELL = 11;
const GAP = 2;
const MONTH_FMT = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const DATE_FMT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

const countOn = (key: string) => days.reduce((n, d) => n + (d[key] ?? 0), 0);

// 53 week columns ending this week, Sunday on top, like the hosts' own graphs.
const heatmap = computed(() => {
  const today = utcToday();
  const start = today.getTime() - (52 * 7 + today.getUTCDay()) * DAY_MS;
  const cells: { key: string; x: number; y: number; n: number }[] = [];
  for (let t = start; t <= today.getTime(); t += DAY_MS) {
    const key = new Date(t).toISOString().slice(0, 10);
    const i = cells.length;
    cells.push({
      key,
      x: Math.floor(i / 7) * (CELL + GAP),
      y: (i % 7) * (CELL + GAP),
      n: countOn(key),
    });
  }
  // Quartiles of the active days, so one outlier day doesn't flatten the rest into one shade.
  const active = cells
    .map((c) => c.n)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const thresholds = [0.25, 0.5, 0.75].map((q) => active[Math.floor(q * active.length)] ?? 0);
  return { cells, thresholds, width: 53 * (CELL + GAP) - GAP, height: 7 * (CELL + GAP) - GAP };
});

const level = (n: number) =>
  n === 0 ? 0 : 1 + heatmap.value.thresholds.filter((t) => n > t).length;

// A month is labelled over the first week column whose Sunday falls in it.
const monthLabels = computed(() => {
  const sundays = heatmap.value.cells.filter((_, i) => i % 7 === 0);
  return sundays
    .filter((c, i) => i > 0 && c.key.slice(5, 7) !== sundays[i - 1]!.key.slice(5, 7))
    .map((c) => ({ x: c.x, text: MONTH_FMT.format(new Date(c.key)) }));
});
</script>

<template>
  <figure class="chart">
    <figcaption>Contributions per day, last 12 months, all accounts combined</figcaption>
    <ChartFrame v-slot="{ show }">
      <svg
        class="heatmap"
        :viewBox="`0 -16 ${heatmap.width} ${heatmap.height + 16}`"
        :style="{ minWidth: `${heatmap.width}px` }"
        role="img"
        aria-label="Daily contributions heatmap"
      >
        <text v-for="m in monthLabels" :key="m.x" :x="m.x" y="-5" class="axis-label">
          {{ m.text }}
        </text>
        <rect
          v-for="c in heatmap.cells"
          :key="c.key"
          :x="c.x"
          :y="c.y"
          :width="CELL"
          :height="CELL"
          rx="2"
          :class="`lv lv-${level(c.n)}`"
          @mouseenter="show($event, `${plural(c.n)} on ${DATE_FMT.format(new Date(c.key))}`)"
        />
      </svg>
    </ChartFrame>
    <p class="heat-legend muted small" aria-hidden="true">
      Less <span v-for="l in 5" :key="l" :class="`lv lv-${l - 1}`" /> More
    </p>
  </figure>
</template>
