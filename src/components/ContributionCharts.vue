<script setup lang="ts">
import { computed, ref } from "vue";
import { PERIODS, periodBuckets, sumBucket, type Period } from "../chart";
import type { AccountStats } from "../providers";

const { accounts } = defineProps<{ accounts: AccountStats[] }>();

const DAY_MS = 86_400_000;
const SLOTS = 8;
const MONTH_FMT = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const DATE_FMT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number) => `${fmt(n)} contribution${n === 1 ? "" : "s"}`;

const today = new Date(new Date().toISOString().slice(0, 10));

const CATEGORIES = { account: "By account", host: "By host", total: "All accounts" } as const;
const category = ref<keyof typeof CATEGORIES>("total");
const period = ref<Period>("year");

const allDays = computed(() =>
  accounts.flatMap((a) => (a.contributionDays ? [a.contributionDays] : [])),
);

// Hues are assigned in group order and never recycled; a 9th group folds into "Other".
const series = computed(() => {
  const withDays = accounts.filter((a) => a.contributionDays !== null);
  const groups = new Map<string, Record<string, number>[]>();
  for (const a of withDays) {
    const label =
      category.value === "account"
        ? `${a.username} · ${a.host}`
        : category.value === "host"
          ? a.host
          : "All accounts";
    groups.set(label, [...(groups.get(label) ?? []), a.contributionDays!]);
  }
  const entries = [...groups];
  const named = entries.slice(0, entries.length > SLOTS ? SLOTS - 1 : SLOTS);
  const list = named.map(([label, days], i) => ({ label, slot: i + 1, days }));
  const rest = entries.slice(named.length).flatMap(([, days]) => days);
  if (rest.length) list.push({ label: "Other", slot: SLOTS, days: rest });
  return list;
});

const countOn = (days: Record<string, number>[], key: string) =>
  days.reduce((n, d) => n + (d[key] ?? 0), 0);

// Heatmap: 53 week columns ending this week, Sunday on top, like the hosts' own graphs.
const CELL = 11;
const GAP = 2;
const heatmap = computed(() => {
  const all = allDays.value;
  const start = today.getTime() - (52 * 7 + today.getUTCDay()) * DAY_MS;
  const cells: { key: string; x: number; y: number; n: number }[] = [];
  for (let t = start; t <= today.getTime(); t += DAY_MS) {
    const key = new Date(t).toISOString().slice(0, 10);
    const i = cells.length;
    cells.push({
      key,
      x: Math.floor(i / 7) * (CELL + GAP),
      y: (i % 7) * (CELL + GAP),
      n: countOn(all, key),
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

const level = (n: number, thresholds: number[]) =>
  n === 0 ? 0 : 1 + thresholds.filter((t) => n > t).length;

// A month is labelled over the first week column whose Sunday falls in it.
const monthLabels = computed(() => {
  const sundays = heatmap.value.cells.filter((_, i) => i % 7 === 0);
  return sundays
    .filter((c, i) => i > 0 && c.key.slice(5, 7) !== sundays[i - 1]!.key.slice(5, 7))
    .map((c) => ({ x: c.x, text: MONTH_FMT.format(new Date(c.key)) }));
});

// Bars for the selected period, stacked by the selected category.
const BAR_SIZES: Record<Period, { w: number; gap: number }> = {
  month: { w: 14, gap: 6 },
  quarter: { w: 28, gap: 12 },
  year: { w: 34, gap: 14 },
};
const PLOT_H = 160;
const AXIS_W = 40;
const bars = computed(() => {
  const { w: BAR_W, gap: BAR_GAP } = BAR_SIZES[period.value];
  const columns = periodBuckets(period.value, today).map((b) => ({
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
    barWidth: BAR_W,
    width: AXIS_W + columns.length * (BAR_W + BAR_GAP),
    columns: columns.map((c, i) => {
      const x = AXIS_W + i * (BAR_W + BAR_GAP) + BAR_GAP / 2;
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

function niceStep(raw: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const n = raw / magnitude;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * magnitude;
}

/** A bar with only its top corners rounded, so it still sits flat on the baseline. */
function topRounded(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const tip = ref<{ chart: "heat" | "bars"; x: number; y: number; text: string } | null>(null);
function showTip(e: MouseEvent | FocusEvent, chart: "heat" | "bars", text: string) {
  const target = e.currentTarget as Element;
  const box = target.getBoundingClientRect();
  const frame = target.closest(".chart-frame")!.getBoundingClientRect();
  tip.value = { chart, x: box.left - frame.left + box.width / 2, y: box.top - frame.top, text };
}
</script>

<template>
  <section v-if="allDays.length" class="charts" aria-label="Contribution charts">
    <h2>Activity</h2>

    <figure class="chart">
      <figcaption>Contributions per day, last 12 months, all accounts combined</figcaption>
      <div class="chart-frame" @mouseleave="tip = null">
        <div class="chart-scroll">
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
              :class="`lv lv-${level(c.n, heatmap.thresholds)}`"
              @mouseenter="
                showTip($event, 'heat', `${plural(c.n)} on ${DATE_FMT.format(new Date(c.key))}`)
              "
            />
          </svg>
        </div>
        <div
          v-if="tip?.chart === 'heat'"
          class="chart-tip"
          :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"
        >
          {{ tip.text }}
        </div>
      </div>
      <p class="heat-legend muted small" aria-hidden="true">
        Less <span v-for="l in 5" :key="l" :class="`lv lv-${l - 1}`" /> More
      </p>
    </figure>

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
      <div class="chart-frame" @mouseleave="tip = null">
        <div class="chart-scroll">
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
              <template v-for="seg in c.segments" :key="seg.s.label">
                <path
                  v-if="seg.isTop"
                  :d="topRounded(seg.x, seg.y, bars.barWidth, seg.h)"
                  :fill="`var(--series-${seg.s.slot})`"
                  tabindex="0"
                  @mouseenter="
                    showTip($event, 'bars', `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)
                  "
                  @focus="showTip($event, 'bars', `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)"
                  @blur="tip = null"
                />
                <rect
                  v-else
                  :x="seg.x"
                  :y="seg.y"
                  :width="bars.barWidth"
                  :height="seg.h"
                  :fill="`var(--series-${seg.s.slot})`"
                  tabindex="0"
                  @mouseenter="
                    showTip($event, 'bars', `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)
                  "
                  @focus="showTip($event, 'bars', `${seg.s.label} · ${c.title}: ${plural(seg.n)}`)"
                  @blur="tip = null"
                />
              </template>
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
        </div>
        <div
          v-if="tip?.chart === 'bars'"
          class="chart-tip"
          :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"
        >
          {{ tip.text }}
        </div>
      </div>
    </figure>
  </section>
</template>
