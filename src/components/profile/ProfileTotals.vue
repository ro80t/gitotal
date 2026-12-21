<script setup lang="ts">
import { fmt } from "../../format";
import type { Profile } from "../../profile";

const { totals } = defineProps<{ totals: Profile["totals"] }>();
</script>

<template>
  <section class="totals" aria-label="Totals">
    <div><strong>{{ fmt(totals.repos) }}</strong><span>repositories</span></div>
    <div><strong>{{ fmt(totals.stars) }}</strong><span>stars</span></div>
    <div><strong>{{ fmt(totals.forks) }}</strong><span>forks</span></div>
    <div><strong>{{ fmt(totals.followers) }}</strong><span>followers</span></div>
    <div>
      <strong>{{ fmt(totals.contributionsLastYear) }}</strong
      ><span>contributions in the last year</span>
    </div>
    <div v-if="totals.contributionsAllTime !== null">
      <strong>{{ fmt(totals.contributionsAllTime) }}</strong
      ><span>all-time contributions on GitHub</span>
    </div>
  </section>
</template>
