<script setup lang="ts">
import { REPO_URL } from "../src/site";
</script>

<template>
  <section>
    <h1>Terms of use</h1>
    <p class="muted">Last updated: December 19, 2026</p>

    <h2>No warranty</h2>
    <p>
      gitotal is a free service provided as is. The numbers are added up from public data on each
      Git host and may be incomplete or out of date: they are cached for up to an hour, and very
      large accounts are counted only up to a limit. Don't rely on them for anything important.
      gitotal is not liable for any loss arising from its use.
    </p>

    <h2>Using the API</h2>
    <p>
      Anyone may call <code>/api/u/&lt;username&gt;</code>. Please keep the load reasonable: cache
      responses on your side and don't crawl profiles in bulk. Requests that put the service or the
      Git hosts it relies on at risk may be rate-limited or blocked without notice.
    </p>

    <h2>No affiliation</h2>
    <p>
      gitotal is an independent project. It is not affiliated with, endorsed or sponsored by GitHub,
      GitLab, Gitea, Forgejo, Codeberg, Atlassian (Bitbucket) or Cloudflare. Their names and marks
      belong to their respective owners and are used only to describe where data comes from.
    </p>

    <h2>Changes</h2>
    <p>
      These terms may change; the date above shows the latest version. The service itself may change
      or stop at any time.
    </p>

    <h2>Contact</h2>
    <p>Open an issue at <a :href="REPO_URL" rel="noopener">ro80t/gitotal</a>.</p>
  </section>
</template>
