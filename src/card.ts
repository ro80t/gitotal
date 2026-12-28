import { barPath, monthDay, niceStep, periodBuckets, sumBucket, type Bucket } from "./chart";
import { fmt, PROVIDER_LABELS } from "./format";
import type { Profile } from "./profile";

type Account = Profile["accounts"][number];

export type CardProfile = Pick<Profile, "username" | "totals" | "fetchedAt"> & {
  accounts: Pick<
    Account,
    | "provider"
    | "host"
    | "username"
    | "repos"
    | "stars"
    | "contributionsLastYear"
    | "contributionDays"
  >[];
};
export type Theme = "light" | "dark";
export const LAYOUTS = [
  "stats",
  "compact",
  "grid",
  "badge",
  "heatmap",
  "hosts",
  "trophies",
  "bars",
  "daily",
  "donut",
] as const;
export type Layout = (typeof LAYOUTS)[number];

const COLORS = {
  light: { bg: "#ffffff", fg: "#0f172a", muted: "#64748b", line: "#e2e8f0", tile: "#f8fafc" },
  dark: { bg: "#111827", fg: "#e2e8f0", muted: "#94a3b8", line: "#1e293b", tile: "#1f2937" },
} as const;
type Colors = (typeof COLORS)[Theme];
const ACCENT = "#f97316";
const FONT = "-apple-system, 'Segoe UI', Helvetica, Arial, 'DejaVu Sans', sans-serif";

const xml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!,
  );

const hostLine = (profile: CardProfile) =>
  xml([...new Set(profile.accounts.map((a) => PROVIDER_LABELS[a.provider]))].join(" · "));

const text = (x: number, y: number, fill: string, size: number, body: string, extra = "") =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}"${extra}>${body}</text>`;

const header = (profile: CardProfile, c: Colors, width: number) =>
  `<circle cx="30" cy="32" r="6" fill="${ACCENT}"/>` +
  text(44, 37, c.fg, 16, xml(profile.username), ` font-weight="700"`) +
  text(width - 24, 37, c.muted, 12, "gitotal.com", ` text-anchor="end"`);

function svg(profile: CardProfile, c: Colors, width: number, height: number, body: string) {
  const title = xml(`${profile.username} on gitotal`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">`,
    `<title>${title}</title>`,
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${Math.min(12, height / 2)}" fill="${c.bg}" stroke="${c.line}"/>`,
    `<g font-family="${FONT}">`,
    body,
    `</g></svg>`,
  ].join("\n");
}

function statsLayout(profile: CardProfile, c: Colors) {
  const { totals } = profile;
  const stats: [string, number | null][] = [
    ["Repositories", totals.repos],
    ["Stars", totals.stars],
    ["Forks", totals.forks],
    ["Followers", totals.followers],
    ["Contributions (last year)", totals.contributionsLastYear],
  ];
  const width = 420;
  const rowsTop = 74;
  const height = rowsTop + stats.length * 26 + 34;
  const rows = stats
    .map(([label, value], i) => {
      const y = rowsTop + i * 26;
      return (
        text(24, y, c.muted, 14, label) +
        text(width - 24, y, c.fg, 14, fmt(value), ` font-weight="600" text-anchor="end"`)
      );
    })
    .join("");
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) +
      `<line x1="24" y1="52" x2="${width - 24}" y2="52" stroke="${c.line}"/>` +
      rows +
      text(24, height - 18, c.muted, 12, hostLine(profile)),
  );
}

/** One row of big numbers: fits beside other README badges. */
function compactLayout(profile: CardProfile, c: Colors) {
  const { totals } = profile;
  const stats: [string, number | null][] = [
    ["Contributions", totals.contributionsLastYear],
    ["Stars", totals.stars],
    ["Repos", totals.repos],
    ["Followers", totals.followers],
  ];
  const width = 480;
  const col = (width - 48) / stats.length;
  const cells = stats
    .map(([label, value], i) => {
      const x = 24 + col * i + col / 2;
      return (
        text(x, 90, c.fg, 22, fmt(value), ` font-weight="700" text-anchor="middle"`) +
        text(x, 110, c.muted, 12, label, ` text-anchor="middle"`)
      );
    })
    .join("");
  return svg(profile, c, width, 132, header(profile, c, width) + cells);
}

/** Contributions as the headline, the other totals as tiles below. */
function gridLayout(profile: CardProfile, c: Colors) {
  const { totals } = profile;
  const tiles: [string, number | null][] = [
    ["Repositories", totals.repos],
    ["Stars", totals.stars],
    ["Forks", totals.forks],
    ["Followers", totals.followers],
  ];
  const width = 420;
  const gap = 12;
  const tileW = (width - 48 - gap) / 2;
  const tileH = 58;
  const tilesTop = 128;
  const height = tilesTop + 2 * tileH + gap + 44;
  const body = tiles
    .map(([label, value], i) => {
      const x = 24 + (i % 2) * (tileW + gap);
      const y = tilesTop + Math.floor(i / 2) * (tileH + gap);
      return (
        `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="8" fill="${c.tile}" stroke="${c.line}"/>` +
        text(x + 14, y + 24, c.muted, 12, label) +
        text(x + 14, y + 46, c.fg, 18, fmt(value), ` font-weight="700"`)
      );
    })
    .join("");
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) +
      text(24, 92, ACCENT, 34, fmt(totals.contributionsLastYear), ` font-weight="800"`) +
      text(24, 112, c.muted, 12, "contributions in the last year") +
      body +
      text(24, height - 18, c.muted, 12, hostLine(profile)),
  );
}

/** Shields-style pill. Width is estimated: SVG can't measure text without a renderer. */
function badgeLayout(profile: CardProfile, c: Colors) {
  const { totals } = profile;
  const value = `${fmt(totals.stars)} stars · ${fmt(totals.contributionsLastYear)} contributions`;
  // ponytail: ~7px per char at 12px; swap for real text metrics if labels start clipping.
  const labelW = 70;
  const valueW = Math.ceil(value.length * 7) + 20;
  const width = labelW + valueW;
  const height = 28;
  return svg(
    profile,
    c,
    width,
    height,
    `<path d="M14 0.5H${labelW}V${height - 0.5}H14A13.5 13.5 0 0 1 14 0.5Z" fill="${ACCENT}"/>` +
      text(labelW / 2, 18.5, "#ffffff", 12, "gitotal", ` font-weight="700" text-anchor="middle"`) +
      text(labelW + valueW / 2, 18.5, c.fg, 12, value, ` font-weight="600" text-anchor="middle"`),
  );
}

/** Last year's contributions from every host, merged into one GitHub-style calendar. */
function heatmapLayout(profile: CardProfile, c: Colors) {
  const DAY_MS = 86_400_000;
  const cell = 10;
  const step = 12;
  const merged = new Map<string, number>();
  for (const account of profile.accounts) {
    for (const [day, n] of Object.entries(account.contributionDays ?? {})) {
      merged.set(day, (merged.get(day) ?? 0) + n);
    }
  }
  // Quartiles of the active days, so one huge day doesn't wash every other day out.
  const active = [...merged.values()].filter((n) => n > 0).sort((a, b) => a - b);
  const quartiles = [0.25, 0.5, 0.75].map((q) => active[Math.floor(q * active.length)] ?? 0);
  const fillAttrs = (n: number) =>
    n === 0
      ? `fill="${c.tile}"`
      : `fill="${ACCENT}" fill-opacity="${[0.3, 0.55, 0.8, 1][quartiles.filter((q) => n > q).length]}"`;

  // Ends on fetchedAt so a cached profile and its card agree; columns are Sunday-first weeks.
  const end = new Date(profile.fetchedAt.slice(0, 10));
  const start = end.getTime() - (52 * 7 + end.getUTCDay()) * DAY_MS;
  const days = Math.round((end.getTime() - start) / DAY_MS) + 1;
  const top = 66;
  const cells = Array.from({ length: days }, (_, i) => {
    const day = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
    const x = 24 + Math.floor(i / 7) * step;
    const y = top + (i % 7) * step;
    return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" ${fillAttrs(merged.get(day) ?? 0)}/>`;
  }).join("");

  const width = 48 + 53 * step - (step - cell);
  const height = top + 7 * step + 40;
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) +
      cells +
      text(
        24,
        height - 18,
        c.muted,
        12,
        `${fmt(profile.totals.contributionsLastYear)} contributions in the last year`,
      ) +
      text(width - 24, height - 18, c.muted, 12, hostLine(profile), ` text-anchor="end"`),
  );
}

/** One row per linked account, so readers see where the totals come from. */
function hostsLayout(profile: CardProfile, c: Colors) {
  const width = 460;
  const rowsTop = 96;
  const rowH = 28;
  const totalY = rowsTop + profile.accounts.length * rowH + 8;
  const height = totalY + 26;
  const rows = profile.accounts
    .map((a, i) => {
      const y = rowsTop + i * rowH;
      const label = xml(`${PROVIDER_LABELS[a.provider]} · ${a.username}`);
      return (
        text(24, y, c.fg, 13, label, ` font-weight="600"`) +
        text(
          270,
          y,
          c.muted,
          12,
          `${fmt(a.repos)} repos · ${fmt(a.stars)} stars`,
          ` text-anchor="end"`,
        ) +
        text(
          width - 24,
          y,
          c.fg,
          13,
          fmt(a.contributionsLastYear),
          ` font-weight="600" text-anchor="end"`,
        )
      );
    })
    .join("");
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) +
      `<line x1="24" y1="52" x2="${width - 24}" y2="52" stroke="${c.line}"/>` +
      text(width - 24, 72, c.muted, 11, "contributions (last year)", ` text-anchor="end"`) +
      rows +
      `<line x1="24" y1="${totalY - 20}" x2="${width - 24}" y2="${totalY - 20}" stroke="${c.line}"/>` +
      text(24, totalY, c.muted, 13, "Total") +
      text(
        width - 24,
        totalY,
        ACCENT,
        14,
        fmt(profile.totals.contributionsLastYear),
        ` font-weight="700" text-anchor="end"`,
      ),
  );
}

// Tier thresholds per metric, lowest first. ponytail: fixed cut-offs; tune once real profiles show the spread.
const TIERS = [
  { name: "Bronze", color: "#b45309" },
  { name: "Silver", color: "#94a3b8" },
  { name: "Gold", color: "#eab308" },
  { name: "Platinum", color: "#22d3ee" },
] as const;

/** Index into TIERS for the highest threshold reached, or -1 below the first. */
const tierOf = (value: number, thresholds: readonly number[]) =>
  thresholds.findLastIndex((t) => value >= t);

const TROPHY_CUP = "M-12,-14H12V-6A12,12 0 0 1 -12,-6Z M-4,6H4V12H-4Z M-10,12H10V16H-10Z";

/** Trophies for each total, coloured by the tier reached. */
function trophiesLayout(profile: CardProfile, c: Colors) {
  const { totals } = profile;
  const trophies: [string, number, readonly number[]][] = [
    ["Contributions", totals.contributionsLastYear, [100, 500, 1000, 3000]],
    ["Stars", totals.stars, [10, 100, 500, 2000]],
    ["Repositories", totals.repos, [5, 20, 50, 100]],
    ["Followers", totals.followers, [10, 50, 200, 1000]],
    ["Forks", totals.forks, [5, 50, 200, 1000]],
    ["Git hosts", new Set(profile.accounts.map((a) => a.provider)).size, [1, 2, 3, 4]],
  ];
  const width = 480;
  const gap = 12;
  const tileW = (width - 48 - 2 * gap) / 3;
  const tileH = 112;
  const top = 64;
  const height = top + 2 * tileH + gap + 24;
  const tiles = trophies
    .map(([label, value, thresholds], i) => {
      const tier = TIERS[tierOf(value, thresholds)];
      const x = 24 + (i % 3) * (tileW + gap);
      const y = top + Math.floor(i / 3) * (tileH + gap);
      const cx = x + tileW / 2;
      return (
        `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="8" fill="${c.tile}" stroke="${tier?.color ?? c.line}"/>` +
        `<path d="${TROPHY_CUP}" transform="translate(${cx} ${y + 30})" fill="${tier?.color ?? c.line}"/>` +
        text(cx, y + 68, c.fg, 16, fmt(value), ` font-weight="700" text-anchor="middle"`) +
        text(cx, y + 86, c.muted, 11, label, ` text-anchor="middle"`) +
        text(
          cx,
          y + 102,
          tier?.color ?? c.muted,
          10,
          tier?.name ?? "—",
          ` font-weight="700" text-anchor="middle"`,
        )
      );
    })
    .join("");
  return svg(profile, c, width, height, header(profile, c, width) + tiles);
}

/** Bar chart with one bar per bucket; a bucket with an empty label gets no tick text. */
function barChart(
  profile: CardProfile,
  c: Colors,
  buckets: Bucket[],
  values: number[],
  caption: string,
) {
  const width = 480;
  const plotLeft = 56;
  const plotTop = 68;
  const plotH = 120;
  const plotW = width - plotLeft - 24;
  const step = niceStep(Math.max(...values, 1) / 4);
  const yMax = step * Math.max(1, Math.ceil(Math.max(...values) / step));
  const yOf = (v: number) => plotTop + plotH - (v / yMax) * plotH;
  const slot = plotW / buckets.length;
  const barW = slot * 0.6;

  const grid = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => {
    const y = yOf(i * step);
    return (
      `<line x1="${plotLeft}" y1="${y}" x2="${width - 24}" y2="${y}" stroke="${c.line}"/>` +
      text(plotLeft - 8, y + 4, c.muted, 10, fmt(i * step), ` text-anchor="end"`)
    );
  }).join("");
  const bars = buckets
    .map((b, i) => {
      const x = plotLeft + slot * i + (slot - barW) / 2;
      const h = plotTop + plotH - yOf(values[i]!);
      return (
        (h > 0
          ? `<path d="${barPath(x, yOf(values[i]!), barW, h, true)}" fill="${ACCENT}"/>`
          : "") +
        (b.label
          ? text(x + barW / 2, plotTop + plotH + 16, c.muted, 10, b.label, ` text-anchor="middle"`)
          : "")
      );
    })
    .join("");
  const height = plotTop + plotH + 52;
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) + grid + bars + text(24, height - 14, c.muted, 12, caption),
  );
}

/** Contributions per month over the last year, from every host's daily counts. */
function barsLayout(profile: CardProfile, c: Colors) {
  const days = profile.accounts.map((a) => a.contributionDays ?? {});
  const buckets = periodBuckets("year", new Date(profile.fetchedAt.slice(0, 10)));
  return barChart(
    profile,
    c,
    buckets,
    buckets.map((b) => sumBucket(days, b)),
    `${fmt(profile.totals.contributionsLastYear)} contributions in the last year`,
  );
}

/** Contributions per day over the last 30 days, ending on fetchedAt. */
function dailyLayout(profile: CardProfile, c: Colors) {
  const days = profile.accounts.flatMap((a) => (a.contributionDays ? [a.contributionDays] : []));
  const buckets = periodBuckets("month", new Date(profile.fetchedAt.slice(0, 10)));
  const values = buckets.map((b) => sumBucket(days, b));
  // No host exposing daily counts is "unknown", not zero.
  const total = days.length ? values.reduce((n, v) => n + v, 0) : null;
  return barChart(
    profile,
    c,
    // 30 dates don't fit under the bars: label one a week, counting back from the last day.
    buckets.map((b, i) => ({
      ...b,
      label: (buckets.length - 1 - i) % 7 === 0 ? monthDay(b.from) : "",
    })),
    values,
    `${fmt(total)} contributions in the last 30 days`,
  );
}

const DONUT_COLORS = [ACCENT, "#3b82f6", "#22c55e", "#a855f7", "#eab308", "#ec4899"];

/** Share of last year's contributions by host, as a donut with a legend. */
function donutLayout(profile: CardProfile, c: Colors) {
  const byHost = new Map<string, number>();
  for (const a of profile.accounts) {
    const label = PROVIDER_LABELS[a.provider];
    byHost.set(label, (byHost.get(label) ?? 0) + (a.contributionsLastYear ?? 0));
  }
  const slices = [...byHost].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const total = slices.reduce((n, [, v]) => n + v, 0);
  const width = 420;
  const height = Math.max(200, 82 + slices.length * 22 + 8);
  const cx = 92;
  const cy = 124;
  const r = 48;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const arcs = slices
    .map(([, value], i) => {
      const length = (value / total) * circumference;
      const arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${DONUT_COLORS[i % DONUT_COLORS.length]}" stroke-width="18" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += length;
      return arc;
    })
    .join("");
  const legend = slices
    .map(([label, value], i) => {
      const y = 82 + i * 22;
      return (
        `<rect x="176" y="${y - 10}" width="10" height="10" rx="2" fill="${DONUT_COLORS[i % DONUT_COLORS.length]}"/>` +
        text(194, y, c.fg, 13, label) +
        text(
          width - 24,
          y,
          c.muted,
          12,
          `${fmt(value)} · ${Math.round((value / total) * 100)}%`,
          ` text-anchor="end"`,
        )
      );
    })
    .join("");
  return svg(
    profile,
    c,
    width,
    height,
    header(profile, c, width) +
      (total > 0
        ? arcs + legend
        : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.line}" stroke-width="18"/>` +
          text(176, cy + 4, c.muted, 13, "No contributions in the last year")) +
      text(
        cx,
        cy + 5,
        c.fg,
        14,
        fmt(profile.totals.contributionsLastYear),
        ` font-weight="700" text-anchor="middle"`,
      ),
  );
}

const RENDERERS: Record<Layout, (profile: CardProfile, c: Colors) => string> = {
  stats: statsLayout,
  compact: compactLayout,
  grid: gridLayout,
  badge: badgeLayout,
  heatmap: heatmapLayout,
  hosts: hostsLayout,
  trophies: trophiesLayout,
  bars: barsLayout,
  daily: dailyLayout,
  donut: donutLayout,
};

/** Renders a README stats card for a gitotal profile as a standalone SVG document. */
export function renderCard(profile: CardProfile, theme: Theme, layout: Layout = "stats"): string {
  return RENDERERS[layout](profile, COLORS[theme]);
}
