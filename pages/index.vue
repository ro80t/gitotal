<script setup lang="ts">
import { useRouter } from "@void/vue";
import { ref } from "vue";

const router = useRouter();
const username = ref("");

function go() {
  const name = username.value.trim();
  if (name) router.visit(`/u/${encodeURIComponent(name)}`);
}

const githubExample = JSON.stringify({
  $schema: "https://gitotal.com/schema/github.json",
  accounts: [
    { type: "gitlab", username: "your-gitlab-name" },
    { type: "forgejo", host: "codeberg.org", username: "your-codeberg-name" },
    { type: "gitea", host: "git.example.com", username: "you" },
  ],
});

const linkedExample = JSON.stringify({
  $schema: "https://gitotal.com/schema/linked.json",
  github: "your-github-name",
});
</script>

<template>
  <section class="hero">
    <h1>All your Git stats, in one place.</h1>
    <p class="lead">
      gitotal adds up your public repositories, stars, forks and followers from GitHub, GitLab,
      Gitea and Forgejo — including self-hosted instances — and shows them on a single page.
    </p>
    <form class="lookup" @submit.prevent="go">
      <label for="username">gitotal.com/</label>
      <input
        id="username"
        v-model="username"
        name="username"
        placeholder="github-username"
        autocomplete="off"
        spellcheck="false"
        required
      />
      <button type="submit">View stats</button>
    </form>
    <p class="hint">
      Every profile lives at <code>gitotal.com/u/&lt;github-username&gt;</code>.
      <code>gitotal.com/&lt;github-username&gt;</code> redirects there.
    </p>
  </section>

  <section>
    <h2>How it works</h2>
    <ol class="steps">
      <li>
        <strong>Your GitHub account is the anchor.</strong> gitotal reads
        <code>gitotal/config.json</code> from your profile repository
        <code>github.com/&lt;you&gt;/&lt;you&gt;</code> to find your other accounts.
      </li>
      <li>
        <strong>Each linked account confirms it.</strong> For every GitLab, Gitea or Forgejo account
        listed, gitotal reads <code>gitotal/config.json</code> from that account's
        <code>&lt;name&gt;/&lt;name&gt;</code> repository. The account is counted only if that file
        names your GitHub username — so nobody can claim accounts that are not theirs.
      </li>
      <li>
        <strong>Stats are added up.</strong> Public numbers come straight from each host's API and
        are cached at the edge for up to an hour. No sign-up, no database, no tracking.
      </li>
    </ol>
  </section>

  <section id="setup">
    <h2>Setup</h2>
    <h3>1. On GitHub</h3>
    <p>
      Create <code>gitotal/config.json</code> in
      <code>github.com/&lt;you&gt;/&lt;you&gt;</code> (the repository that holds your profile
      README). <code>type</code> is <code>gitlab</code>, <code>gitea</code> or <code>forgejo</code>;
      <code>host</code> defaults to gitlab.com, gitea.com and codeberg.org respectively. Up to 8
      accounts.
    </p>
    <pre><code>{{ githubExample }}</code></pre>
    <p>Schema: <a href="/schema/github.json">gitotal.com/schema/github.json</a></p>

    <h3>2. On every linked account</h3>
    <p>
      Create a public repository named after your username on that host (for example
      <code>gitlab.com/&lt;name&gt;/&lt;name&gt;</code>) and add <code>gitotal/config.json</code>
      pointing back to your GitHub account:
    </p>
    <pre><code>{{ linkedExample }}</code></pre>
    <p>Schema: <a href="/schema/linked.json">gitotal.com/schema/linked.json</a></p>

    <h3>3. Done</h3>
    <p>
      Open <code>gitotal.com/u/&lt;you&gt;</code>. Changes show up within an hour. Accounts that
      could not be verified are listed with the reason, so you can fix them.
    </p>
  </section>

  <section>
    <h2>API</h2>
    <p>
      The same data is available as JSON at <code>GET /api/u/&lt;github-username&gt;</code>, with
      CORS enabled.
    </p>
  </section>
</template>
