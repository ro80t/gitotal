import type { Provider } from "./providers";

/** Counts as "1,234"; null (a host without that count) as "—". */
export const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));

export const plural = (n: number) => `${fmt(n)} contribution${n === 1 ? "" : "s"}`;

export const PROVIDER_LABELS: Record<Provider, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  gitea: "Gitea",
  forgejo: "Forgejo",
  codeberg: "Codeberg",
  bitbucket: "Bitbucket",
};
