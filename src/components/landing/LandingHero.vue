<script setup lang="ts">
import { useRouter } from "@void/vue";
import { ref } from "vue";
import HeroPreview from "./HeroPreview.vue";

const router = useRouter();
const username = ref("");

function go() {
  const name = username.value.trim();
  if (name) router.visit(`/u/${encodeURIComponent(name)}`);
}
</script>

<template>
  <section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">Open source · Free · No sign-up</p>
      <h1>All your Git stats,<br /><span class="accent">in one place.</span></h1>
      <p class="lead">
        gitotal adds up your public repositories, stars, forks and followers across GitHub, GitLab,
        Gitea, Forgejo, Codeberg and Bitbucket — including self-hosted instances — on a single,
        shareable page.
      </p>

      <form class="lookup" @submit.prevent="go">
        <label for="username" class="lookup-prefix">gitotal.com/u/</label>
        <input
          id="username"
          v-model="username"
          name="username"
          placeholder="github-username"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          required
        />
        <button type="submit">View stats →</button>
      </form>

      <p class="hint">
        Tip: <code>gitotal.com/&lt;username&gt;</code> redirects to the profile too.
      </p>
    </div>

    <HeroPreview />
  </section>
</template>
