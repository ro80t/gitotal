<script setup lang="ts">
import CodePanel from "../CodePanel.vue";

const githubExample = JSON.stringify(
  {
    $schema: "https://gitotal.com/schema/github.json",
    accounts: [
      { type: "gitlab", username: "your-gitlab-name" },
      { type: "gitlab", host: "gitlab.example.com", username: "you" },
      { type: "codeberg", username: "your-codeberg-name" },
      { type: "gitea", host: "git.example.com", username: "you" },
      { type: "bitbucket", username: "your-bitbucket-workspace" },
    ],
  },
  null,
  2,
);

const linkedExample = JSON.stringify(
  { $schema: "https://gitotal.com/schema/linked.json", github: "your-github-name" },
  null,
  2,
);
</script>

<template>
  <section id="setup">
    <p class="eyebrow">Setup</p>
    <h2>Two small JSON files</h2>
    <p class="muted">
      <code>type</code> is <code>gitlab</code>, <code>gitea</code>, <code>forgejo</code>,
      <code>codeberg</code> or <code>bitbucket</code>. <code>host</code> defaults to gitlab.com,
      gitea.com, codeberg.org and bitbucket.org (Codeberg and Bitbucket support only their own
      host). Up to 8 accounts.
    </p>

    <div class="code-grid">
      <CodePanel :code="githubExample" schema="/schema/github.json">
        <span class="badge">1</span> github.com/&lt;you&gt;/&lt;you&gt;/gitotal/config.json
      </CodePanel>
      <CodePanel :code="linkedExample" schema="/schema/linked.json">
        <span class="badge">2</span> &lt;host&gt;/&lt;name&gt;/&lt;name&gt;/gitotal/config.json
      </CodePanel>
    </div>

    <p class="muted">
      Then open <code>gitotal.com/u/&lt;you&gt;</code>. Changes show up within an hour, and accounts
      that couldn't be verified are listed with the reason.
    </p>
  </section>
</template>
