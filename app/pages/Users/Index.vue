<script setup lang="ts">
import { Head, Link } from "@inertiajs/vue3";
import Layout from "../Layout.vue";

defineProps<{
  users: { id: number; name: string; email: string; bio: string }[];
}>();
</script>

<template>
  <Layout>
    <Head title="Users" />
    <h1>Users</h1>
    <p>
      <Link href="/users/new">+ New user</Link>
    </p>
    <ul>
      <li v-for="user in users" :key="user.id">
        <Link :href="`/users/${user.id}`">{{ user.name }}</Link>
        &lt;{{ user.email }}&gt;
      </li>
    </ul>
  </Layout>
</template>
