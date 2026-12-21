<script setup lang="ts">
const steps = [
  {
    title: "GitHub is the anchor",
    body: "gitotal reads gitotal/config.json from your profile repository github.com/<you>/<you> to find your other accounts.",
  },
  {
    title: "Every account confirms the link",
    body: "Each listed account must point back to your GitHub username from its own <name>/<name> repository, so nobody can claim accounts that aren't theirs.",
  },
  {
    title: "Stats add up at the edge",
    body: "Public numbers come straight from each host's API and are cached on Cloudflare for up to an hour. No sign-up, no database, no tracking.",
  },
];
</script>

<template>
  <section>
    <p class="eyebrow">How it works</p>
    <h2>Verified in both directions</h2>
    <ol class="cards">
      <li v-for="(step, i) in steps" :key="step.title" class="card">
        <span class="step-no">{{ i + 1 }}</span>
        <h3>{{ step.title }}</h3>
        <p>{{ step.body }}</p>
      </li>
    </ol>
  </section>
</template>
