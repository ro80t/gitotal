<script setup lang="ts">
import { computed } from "vue";
import type { AccountStats } from "../../providers";
import ContributionBars from "./ContributionBars.vue";
import ContributionHeatmap from "./ContributionHeatmap.vue";

const { accounts } = defineProps<{ accounts: AccountStats[] }>();

const allDays = computed(() =>
  accounts.flatMap((a) => (a.contributionDays ? [a.contributionDays] : [])),
);
</script>

<template>
  <section v-if="allDays.length" class="charts" aria-label="Contribution charts">
    <h2>Activity</h2>
    <ContributionHeatmap :days="allDays" />
    <ContributionBars :accounts="accounts" />
  </section>
</template>
