<script setup lang="ts">
import type { ErrorPageProps } from "@void/vue";

defineProps<ErrorPageProps>();
</script>

<template>
  <section class="notice">
    <h1>{{ error.status }} — Something went wrong</h1>
    <p>{{ error.message }}</p>
    <p class="muted small">Reference: {{ error.id }}</p>
    <p><a href="/">Back to gitotal</a></p>
  </section>
</template>
