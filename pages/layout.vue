<script setup lang="ts">
import { Link } from "@void/vue";
import { REPO_URL } from "../src/site";
import "../src/styles.css";
</script>

<template>
  <header class="site-header">
    <Link href="/" class="logo"
      ><img src="/icon.svg" alt="" width="28" height="28" />git<span>otal</span></Link
    >
    <nav>
      <a href="/#setup">Setup</a>
      <a :href="REPO_URL" rel="noopener">GitHub</a>
    </nav>
  </header>
  <main>
    <slot />
  </main>
  <footer class="site-footer">
    <p>
      gitotal is open source — <a :href="REPO_URL" rel="noopener">ro80t/gitotal</a>. Data comes from
      the public APIs of each Git host and is cached for up to an hour.
      <a href="/privacy">Privacy</a>
    </p>
  </footer>
</template>
