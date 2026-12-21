<script setup lang="ts">
import { useRouter } from "@void/vue";
import { ref } from "vue";
import { REPO_URL } from "../src/site";

const router = useRouter();
const username = ref("");

function go() {
  const name = username.value.trim();
  if (name) router.visit(`/u/${encodeURIComponent(name)}`);
}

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
  {
    $schema: "https://gitotal.com/schema/linked.json",
    github: "your-github-name",
  },
  null,
  2,
);

const apiExample = "curl https://gitotal.com/api/u/<github-username>";

const copied = ref<string | null>(null);

async function copy(id: string, text: string) {
  await navigator.clipboard.writeText(text);
  copied.value = id;
  setTimeout(() => (copied.value = null), 1500);
}

const hosts = ["GitHub", "GitLab", "Gitea", "Forgejo", "Codeberg", "Bitbucket", "Self-hosted"];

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

// Illustrative numbers for the hero card, not a real profile.
const preview = [
  { host: "github.com", label: "GitHub", stars: 1280 },
  { host: "gitlab.com", label: "GitLab", stars: 214 },
  { host: "codeberg.org", label: "Forgejo", stars: 97 },
];
</script>

<template>
  <section class="hero">
    <div class="hero-copy">
      <p class="eyebrow">Open source · Free · No sign-up</p>
      <h1>All your Git stats,<br /><span class="accent">in one place.</span></h1>
      <p class="lead">
        gitotal adds up your public repositories, stars, forks and followers across GitHub, GitLab,
        Gitea, Forgejo and Bitbucket — including self-hosted instances — on a single, shareable
        page.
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

    <div class="preview-card" aria-hidden="true">
      <div class="preview-head">
        <img src="/icon.svg" alt="" width="40" height="40" />
        <div>
          <strong>your-name</strong>
          <span class="muted small">3 accounts · example</span>
        </div>
      </div>
      <div class="preview-totals">
        <div><strong>57</strong><span>repositories</span></div>
        <div><strong>1,591</strong><span>stars</span></div>
      </div>
      <ul class="preview-rows">
        <li v-for="row in preview" :key="row.host">
          <span class="dot" :class="`dot-${row.label.toLowerCase()}`"></span>
          <span class="grow">{{ row.label }} <span class="muted small">{{ row.host }}</span></span>
          <span class="num">★ {{ row.stars.toLocaleString("en-US") }}</span>
        </li>
      </ul>
    </div>
  </section>

  <section class="hosts" aria-label="Supported hosts">
    <span v-for="host in hosts" :key="host" class="chip">{{ host }}</span>
  </section>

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
      <figure class="code-panel">
        <figcaption>
          <span
            ><span class="badge">1</span>
            github.com/&lt;you&gt;/&lt;you&gt;/gitotal/config.json</span
          >
          <button type="button" @click="copy('github', githubExample)">
            {{ copied === "github" ? "Copied" : "Copy" }}
          </button>
        </figcaption>
        <pre><code>{{ githubExample }}</code></pre>
        <a class="schema-link" href="/schema/github.json">JSON Schema →</a>
      </figure>

      <figure class="code-panel">
        <figcaption>
          <span
            ><span class="badge">2</span>
            &lt;host&gt;/&lt;name&gt;/&lt;name&gt;/gitotal/config.json</span
          >
          <button type="button" @click="copy('linked', linkedExample)">
            {{ copied === "linked" ? "Copied" : "Copy" }}
          </button>
        </figcaption>
        <pre><code>{{ linkedExample }}</code></pre>
        <a class="schema-link" href="/schema/linked.json">JSON Schema →</a>
      </figure>
    </div>

    <p class="muted">
      Then open <code>gitotal.com/u/&lt;you&gt;</code>. Changes show up within an hour, and accounts
      that couldn't be verified are listed with the reason.
    </p>
  </section>

  <section class="split">
    <div>
      <p class="eyebrow">API</p>
      <h2>Same data, as JSON</h2>
      <p class="muted">Public, CORS-enabled and cached. Build your own README widgets with it.</p>
    </div>
    <figure class="code-panel">
      <figcaption>
        <span>Terminal</span>
        <button type="button" @click="copy('api', apiExample)">
          {{ copied === "api" ? "Copied" : "Copy" }}
        </button>
      </figcaption>
      <pre><code>{{ apiExample }}</code></pre>
    </figure>
  </section>

  <section class="cta">
    <h2>Built in the open</h2>
    <p class="muted">gitotal is open source. Issues, ideas and pull requests are welcome.</p>
    <a class="button" :href="REPO_URL" rel="noopener">Star on GitHub</a>
  </section>
</template>
