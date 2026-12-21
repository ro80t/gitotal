<script setup lang="ts">
import { fmt, PROVIDER_LABELS } from "../../format";
import type { AccountStats } from "../../providers";

const { accounts, fetchedAt } = defineProps<{ accounts: AccountStats[]; fetchedAt: string }>();
</script>

<template>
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
          <tr v-for="a in accounts" :key="`${a.host}/${a.username}`">
            <th scope="row">
              <a :href="a.url" rel="noopener nofollow">{{ a.username }}</a>
              <span class="muted"> · {{ PROVIDER_LABELS[a.provider] }} ({{ a.host }})</span>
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
      {{ new Date(fetchedAt).toUTCString() }}.
    </p>
  </section>
</template>
