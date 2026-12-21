<script setup lang="ts">
import type { Profile } from "../../profile";

const { profile } = defineProps<{ profile: Profile }>();
</script>

<template>
  <section v-if="profile.configError || profile.rejected.length" class="notice">
    <h2>Not counted</h2>
    <p v-if="profile.configError">
      github.com/{{ profile.username }}/{{ profile.username }}/gitotal/config.json:
      {{ profile.configError }}
    </p>
    <ul>
      <li v-for="r in profile.rejected" :key="`${r.host}/${r.username}`">
        {{ r.username }} on {{ r.host }} — {{ r.reason }}
      </li>
    </ul>
    <p><a href="/#setup">How to link accounts</a></p>
  </section>
</template>
