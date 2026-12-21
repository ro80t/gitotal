<script setup lang="ts">
import CodePanel from "../CodePanel.vue";
</script>

<template>
  <section class="split">
    <div>
      <p class="eyebrow">API</p>
      <h2>Same data, as JSON</h2>
      <p class="muted">Public, CORS-enabled and cached. Build your own README widgets with it.</p>
    </div>
    <CodePanel code="curl https://gitotal.com/api/u/<github-username>">Terminal</CodePanel>
  </section>
</template>
