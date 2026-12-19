<script setup lang="ts">
import { Link } from "@void/vue";
import { REPO_URL } from "../src/site";
import "../src/styles.css";
</script>

<template>
  <header class="site-header">
    <div class="site-header-inner">
      <Link href="/" class="logo"
        ><img src="/icon.svg" alt="" width="28" height="28" />git<span>otal</span></Link
      >
      <nav>
        <a href="/#setup">Setup</a>
        <a href="/schema/github.json">Schema</a>
        <a class="nav-cta" :href="REPO_URL" rel="noopener">GitHub</a>
      </nav>
    </div>
  </header>

  <main>
    <slot />
  </main>

  <footer class="site-footer">
    <div class="site-footer-inner">
      <p>
        gitotal is open source. Data comes from the public APIs of each Git host and is cached for
        up to an hour.
      </p>
      <nav>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a :href="REPO_URL" rel="noopener">Source</a>
        <a :href="`${REPO_URL}/blob/main/.github/CONTRIBUTING.md`" rel="noopener">Contributing</a>
      </nav>
    </div>
  </footer>
</template>
