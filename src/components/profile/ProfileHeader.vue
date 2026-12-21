<script setup lang="ts">
import { computed } from "vue";
import type { Profile } from "../../profile";

const { profile } = defineProps<{ profile: Profile }>();
const main = computed(() => profile.accounts[0]);
</script>

<template>
  <section class="profile-head">
    <img
      v-if="main?.avatarUrl"
      :src="main.avatarUrl"
      :alt="`${profile.username}'s avatar`"
      width="96"
      height="96"
    />
    <div>
      <h1>{{ main?.name || profile.username }}</h1>
      <p class="muted">@{{ profile.username }} · {{ profile.totals.accounts }} account(s)</p>
    </div>
  </section>
</template>
