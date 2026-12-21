<script setup lang="ts">
import ApiExample from "../src/components/landing/ApiExample.vue";
import HowItWorks from "../src/components/landing/HowItWorks.vue";
import LandingHero from "../src/components/landing/LandingHero.vue";
import SetupGuide from "../src/components/landing/SetupGuide.vue";
import { REPO_URL } from "../src/site";

const hosts = ["GitHub", "GitLab", "Gitea", "Forgejo", "Codeberg", "Bitbucket", "Self-hosted"];
</script>

<template>
  <LandingHero />

  <section class="hosts" aria-label="Supported hosts">
    <span v-for="host in hosts" :key="host" class="chip">{{ host }}</span>
  </section>

  <HowItWorks />
  <SetupGuide />
  <ApiExample />

  <section class="cta">
    <h2>Built in the open</h2>
    <p class="muted">gitotal is open source. Issues, ideas and pull requests are welcome.</p>
    <a class="button" :href="REPO_URL" rel="noopener">Star on GitHub</a>
  </section>
</template>
