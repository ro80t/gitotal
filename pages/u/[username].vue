<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from "vue";
import type { Props } from "./[username].server";

// Charts render only in the browser, and their code loads as a separate chunk after hydration.
const ContributionCharts = defineAsyncComponent(
  () => import("../../src/components/ContributionCharts.vue"),
);
const mounted = ref(false);
onMounted(() => (mounted.value = true));

const { username, profile, error } = defineProps<Props>();

const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));
const LABELS: Record<string, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  gitea: "Gitea",
  forgejo: "Forgejo",
  codeberg: "Codeberg",
  bitbucket: "Bitbucket",
};
</script>

<template>
  <section v-if="!profile" class="notice">
    <h1>{{ username }}</h1>
    <p>{{ error }}</p>
    <p><a href="/">Back to gitotal</a></p>
  </section>

  <template v-else>
    <section class="profile-head">
      <img
        v-if="profile.accounts[0]?.avatarUrl"
        :src="profile.accounts[0].avatarUrl"
        :alt="`${profile.username}'s avatar`"
        width="96"
        height="96"
      />
      <div>
        <h1>{{ profile.accounts[0]?.name || profile.username }}</h1>
        <p class="muted">@{{ profile.username }} · {{ profile.totals.accounts }} account(s)</p>
      </div>
    </section>

    <section class="totals" aria-label="Totals">
      <div><strong>{{ fmt(profile.totals.repos) }}</strong><span>repositories</span></div>
      <div><strong>{{ fmt(profile.totals.stars) }}</strong><span>stars</span></div>
      <div><strong>{{ fmt(profile.totals.forks) }}</strong><span>forks</span></div>
      <div><strong>{{ fmt(profile.totals.followers) }}</strong><span>followers</span></div>
      <div>
        <strong>{{ fmt(profile.totals.contributionsLastYear) }}</strong
        ><span>contributions in the last year</span>
      </div>
      <div v-if="profile.totals.contributionsAllTime !== null">
        <strong>{{ fmt(profile.totals.contributionsAllTime) }}</strong
        ><span>all-time contributions on GitHub</span>
      </div>
    </section>

    <ContributionCharts v-if="mounted" :accounts="profile.accounts" />

    <section>
      <h2>Accounts</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Repos</th>
              <th scope="col">Stars</th>
              <th scope="col">Forks</th>
              <th scope="col">Followers</th>
              <th scope="col">Contrib. (1y)</th>
              <th scope="col">Since</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in profile.accounts" :key="`${a.host}/${a.username}`">
              <th scope="row">
                <a :href="a.url" rel="noopener nofollow">{{ a.username }}</a>
                <span class="muted"> · {{ LABELS[a.provider] }} ({{ a.host }})</span>
              </th>
              <td>{{ fmt(a.repos) }}</td>
              <td>{{ fmt(a.stars) }}</td>
              <td>{{ fmt(a.forks) }}</td>
              <td>{{ fmt(a.followers) }}</td>
              <td>{{ fmt(a.contributionsLastYear) }}</td>
              <td>{{ a.createdAt ? a.createdAt.slice(0, 4) : "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted small">
        Stars and forks count original (non-fork) public repositories. Contributions are each host's
        own count for the last 365 days; all-time is GitHub only. Updated
        {{ new Date(profile.fetchedAt).toUTCString() }}.
      </p>
    </section>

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
</template>
