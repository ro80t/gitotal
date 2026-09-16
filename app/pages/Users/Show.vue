<script setup lang="ts">
import { Head, Link } from "@inertiajs/vue3";
import Layout from "../Layout.vue";

defineProps<{
  user: { id: number; name: string; email: string; bio: string };
}>();
</script>

<template>
  <Layout>
    <Head :title="user.name" />
    <p>
      <Link href="/users">← Back to users</Link>
    </p>
    <h1>{{ user.name }}</h1>
    <dl>
      <dt>Email</dt>
      <dd>{{ user.email }}</dd>
      <dt>Bio</dt>
      <dd>{{ user.bio }}</dd>
    </dl>
  </Layout>
</template>
