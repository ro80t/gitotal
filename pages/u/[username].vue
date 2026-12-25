<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from "vue";
import AccountsTable from "../../src/components/profile/AccountsTable.vue";
import NotCounted from "../../src/components/profile/NotCounted.vue";
import ProfileHeader from "../../src/components/profile/ProfileHeader.vue";
import ProfileTotals from "../../src/components/profile/ProfileTotals.vue";
import ReadmeCards from "../../src/components/profile/ReadmeCards.vue";
import type { Props } from "./[username].server";

// Charts render only in the browser, and their code loads as a separate chunk after hydration.
const ContributionCharts = defineAsyncComponent(
  () => import("../../src/components/charts/ContributionCharts.vue"),
);
const mounted = ref(false);
onMounted(() => (mounted.value = true));

const { username, profile, error } = defineProps<Props>();
</script>

<template>
  <section v-if="!profile" class="notice">
    <h1>{{ username }}</h1>
    <p>{{ error }}</p>
    <p><a href="/">Back to gitotal</a></p>
  </section>

  <template v-else>
    <ProfileHeader :profile="profile" />
    <ProfileTotals :totals="profile.totals" />
    <ContributionCharts v-if="mounted" :accounts="profile.accounts" />
    <AccountsTable :accounts="profile.accounts" :fetched-at="profile.fetchedAt" />
    <NotCounted :profile="profile" />
    <ReadmeCards :username="profile.username" />
  </template>
</template>
