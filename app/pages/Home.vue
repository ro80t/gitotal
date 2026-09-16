<script setup lang="ts">
import { Head } from "@inertiajs/vue3";
import Layout from "./Layout.vue";

defineProps<{ message: string }>();
</script>

<template>
  <Layout>
    <Head title="Home" />
    <h1>{{ message }}</h1>
  </Layout>
</template>
