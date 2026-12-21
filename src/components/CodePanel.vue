<script setup lang="ts">
import { ref } from "vue";

const { code, schema } = defineProps<{ code: string; schema?: string }>();

const copied = ref(false);

async function copy() {
  await navigator.clipboard.writeText(code);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
  <figure class="code-panel">
    <figcaption>
      <span><slot /></span>
      <button type="button" @click="copy">{{ copied ? "Copied" : "Copy" }}</button>
    </figcaption>
    <pre><code>{{ code }}</code></pre>
    <a v-if="schema" class="schema-link" :href="schema">JSON Schema →</a>
  </figure>
</template>
