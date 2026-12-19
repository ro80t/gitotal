import { defineHandler, defineHead, type InferProps } from "void";
import { loadProfile } from "../../src/load";
import { SITE_URL } from "../../src/site";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  const username = c.req.param("username") ?? "";
  const result = await loadProfile(username);

  c.status(result.status);
  if (result.status === 200) c.header("cache-control", "public, max-age=600");

  return result.status === 200
    ? { username, profile: result.profile, error: null }
    : { username, profile: null, error: result.error };
});

export const head = defineHead<Props>((_c, { username, profile }) => {
  if (!profile) {
    return { title: `${username} not found`, meta: [{ name: "robots", content: "noindex" }] };
  }

  const { totals } = profile;
  const title = `${profile.username}'s Git stats`;
  const hosts = profile.accounts.map((a) => a.host).join(", ");
  const description =
    `${profile.username} has ${totals.repos} public repositories and ${totals.stars} stars ` +
    `across ${totals.accounts} Git hosting accounts (${hosts}).`;
  const url = `${SITE_URL}/u/${profile.username}`;

  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:type", content: "profile" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: profile.accounts[0]?.avatarUrl ?? "/icon-512.png" },
    ],
    link: [{ rel: "canonical", href: url }],
  };
});
