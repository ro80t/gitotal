<script setup lang="ts">
import { computed, ref } from "vue";
import { LAYOUTS, type Layout } from "../../card";
import { SITE_URL } from "../../site";
import CodePanel from "../CodePanel.vue";

const { username } = defineProps<{ username: string }>();

const LABELS: Record<Layout, string> = {
  stats: "Stats",
  compact: "Compact",
  grid: "Grid",
  badge: "Badge",
  heatmap: "Heatmap",
  hosts: "Hosts",
  trophies: "Trophies",
  bars: "Bar chart",
  daily: "Last 30 days",
  donut: "Donut",
};

const theme = ref<"light" | "dark">("light");
const selected = ref<Layout>("stats");

// Previews load from this origin (works in dev); the README snippet needs absolute URLs.
// "stats" and "light" are the defaults, so they stay out of the query.
const cardPath = (layout: Layout, cardTheme: "light" | "dark") => {
  const query = new URLSearchParams();
  if (layout !== "stats") query.set("layout", layout);
  if (cardTheme === "dark") query.set("theme", "dark");
  const search = query.toString();
  return `/card/${encodeURIComponent(username)}.svg${search ? `?${search}` : ""}`;
};
const cardUrl = (layout: Layout, cardTheme: "light" | "dark") =>
  SITE_URL + cardPath(layout, cardTheme);

const snippet = computed(
  () => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="${cardUrl(selected.value, "dark")}" />
  <img src="${cardUrl(selected.value, "light")}" alt="${username}'s gitotal stats" />
</picture>`,
);
</script>

<template>
  <section class="readme-cards" aria-labelledby="readme-cards-title">
    <div class="section-head">
      <h2 id="readme-cards-title">README cards</h2>
      <div class="chart-controls">
        <select v-model="theme" aria-label="Preview theme">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
    </div>
    <p class="muted">
      Pick a card and paste the snippet into your README. It follows the reader's light or dark
      mode.
    </p>

    <div class="card-gallery">
      <figure
        v-for="layout in LAYOUTS"
        :key="layout"
        :class="{ selected: layout === selected }"
        @click="selected = layout"
      >
        <img :src="cardPath(layout, theme)" :alt="`${LABELS[layout]} card`" loading="lazy" />
        <figcaption>
          <button type="button" :aria-pressed="layout === selected">
            {{ LABELS[layout] }}
          </button>
          <a :href="cardPath(layout, theme)" target="_blank" rel="noopener">SVG ↗</a>
        </figcaption>
      </figure>
    </div>

    <CodePanel :code="snippet">README.md · {{ LABELS[selected] }}</CodePanel>
  </section>
</template>
