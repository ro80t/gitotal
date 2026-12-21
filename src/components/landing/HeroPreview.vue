<script setup lang="ts">
// Illustrative numbers, not a real profile.
const rows = [
  { host: "github.com", label: "GitHub", stars: 1280 },
  { host: "gitlab.com", label: "GitLab", stars: 214 },
  { host: "codeberg.org", label: "Forgejo", stars: 97 },
];
</script>

<template>
  <div class="preview-card" aria-hidden="true">
    <div class="preview-head">
      <img src="/icon.svg" alt="" width="40" height="40" />
      <div>
        <strong>your-name</strong>
        <span class="muted small">3 accounts · example</span>
      </div>
    </div>
    <div class="preview-totals">
      <div><strong>57</strong><span>repositories</span></div>
      <div><strong>1,591</strong><span>stars</span></div>
    </div>
    <ul class="preview-rows">
      <li v-for="row in rows" :key="row.host">
        <span class="dot" :class="`dot-${row.label.toLowerCase()}`"></span>
        <span class="grow">{{ row.label }} <span class="muted small">{{ row.host }}</span></span>
        <span class="num">★ {{ row.stars.toLocaleString("en-US") }}</span>
      </li>
    </ul>
  </div>
</template>
