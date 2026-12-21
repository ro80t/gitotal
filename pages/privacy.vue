<script setup lang="ts">
import { REPO_URL } from "../src/site";
</script>

<template>
  <section>
    <h1>Privacy</h1>

    <h2>What gitotal reads</h2>
    <p>
      Only public data: profile and repository statistics from the public APIs of GitHub, GitLab,
      Gitea and Forgejo instances (including Codeberg), Bitbucket, and the public
      <code>gitotal/config.json</code> files you publish. gitotal never asks for a login and cannot
      see private repositories.
    </p>

    <h2>What gitotal stores</h2>
    <p>
      No database. Each profile is kept in Cloudflare's edge cache for up to one hour (ten minutes
      for unknown users) and then discarded. There are no cookies, no analytics and no tracking
      scripts.
    </p>

    <h2>Hosting</h2>
    <p>
      gitotal runs on Cloudflare Workers. Cloudflare processes request metadata such as IP addresses
      to deliver and protect the site, as described in
      <a href="https://www.cloudflare.com/privacypolicy/" rel="noopener">its privacy policy</a>.
    </p>

    <h2>Removing linked accounts</h2>
    <p>
      Delete or edit the <code>gitotal/config.json</code> files. The change shows up once the cache
      expires (within about an hour). GitHub statistics are public and shown for any GitHub user,
      just like on GitHub itself.
    </p>

    <h2>Contact</h2>
    <p>
      Open an issue at <a :href="REPO_URL" rel="noopener">ro80t/gitotal</a>. Report security issues
      privately through
      <a :href="`${REPO_URL}/security/advisories/new`" rel="noopener">GitHub security advisories</a
      >.
    </p>
  </section>
</template>
