<script setup lang="ts">
import { Head, Link, useForm } from "@inertiajs/vue3";
import Layout from "../Layout.vue";

const props = defineProps<{
  values: { name: string; email: string; bio: string };
  errors: Record<string, string>;
}>();

const form = useForm({
  name: props.values.name,
  email: props.values.email,
  bio: props.values.bio,
});

const submit = () => {
  form.post("/users");
};
</script>

<template>
  <Layout>
    <Head title="New user" />
    <p>
      <Link href="/users">← Back to users</Link>
    </p>
    <h1>New user</h1>
    <form @submit.prevent="submit">
      <div>
        <label for="name">Name</label>
        <input id="name" v-model="form.name" type="text" />
        <p v-if="errors.name" class="error">{{ errors.name }}</p>
      </div>
      <div>
        <label for="email">Email</label>
        <input id="email" v-model="form.email" type="email" />
        <p v-if="errors.email" class="error">{{ errors.email }}</p>
      </div>
      <div>
        <label for="bio">Bio</label>
        <textarea id="bio" v-model="form.bio" />
        <p v-if="errors.bio" class="error">{{ errors.bio }}</p>
      </div>
      <button type="submit" :disabled="form.processing">Create</button>
    </form>
  </Layout>
</template>
