export const PERIODS = {
  month: "Last 30 days",
  quarter: "Last 3 months",
  year: "Last 12 months",
} as const;

export type Period = keyof typeof PERIODS;

/** One bar: the UTC days `from` (inclusive) to `to` (exclusive), as "YYYY-MM-DD" keys. */
export interface Bucket {
  from: string;
  to: string;
  label: string;
  title: string;
}

const DAY_MS = 86_400_000;
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });
const MONTH = utc({ month: "short" });
const MONTH_YEAR = utc({ month: "short", year: "numeric" });
const MONTH_DAY = utc({ month: "short", day: "numeric" });
const FULL_DATE = utc({ dateStyle: "medium" });

/** A "YYYY-MM-DD" key as "Jan 5". */
export const monthDay = (key: string) => MONTH_DAY.format(new Date(key));

/** The bars for `period`, oldest first; the last one contains `today` (a UTC midnight). */
export function periodBuckets(period: Period, today: Date): Bucket[] {
  const t = today.getTime();
  if (period === "month")
    return Array.from({ length: 30 }, (_, i) => {
      const start = t - (29 - i) * DAY_MS;
      return {
        from: dayKey(start),
        to: dayKey(start + DAY_MS),
        label: String(new Date(start).getUTCDate()),
        title: FULL_DATE.format(start),
      };
    });

  if (period === "quarter") {
    // Weeks start on Sunday, matching the heatmap's columns.
    const thisWeek = t - today.getUTCDay() * DAY_MS;
    return Array.from({ length: 13 }, (_, i) => {
      const start = thisWeek - (12 - i) * 7 * DAY_MS;
      return {
        from: dayKey(start),
        to: dayKey(start + 7 * DAY_MS),
        label: MONTH_DAY.format(start),
        title: `Week of ${MONTH_DAY.format(start)}`,
      };
    });
  }

  return Array.from({ length: 12 }, (_, i) => {
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + i, 1);
    return {
      from: dayKey(start),
      to: dayKey(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 10 + i, 1)),
      label: MONTH.format(start),
      title: MONTH_YEAR.format(start),
    };
  });
}

/** Sum of the counts in `days` that fall inside `bucket`. ISO day keys sort as strings. */
export const sumBucket = (days: Record<string, number>[], bucket: Bucket) =>
  days.reduce(
    (n, d) =>
      n +
      Object.entries(d).reduce((m, [k, v]) => (k >= bucket.from && k < bucket.to ? m + v : m), 0),
    0,
  );

/** Today at UTC midnight. */
export const utcToday = () => new Date(new Date().toISOString().slice(0, 10));

/** Rounds an axis step up to 1, 2 or 5 times a power of ten. */
export function niceStep(raw: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const n = raw / magnitude;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * magnitude;
}

/** SVG path of a bar sitting on the baseline, with only its top corners rounded when `rounded`. */
export function barPath(x: number, y: number, w: number, h: number, rounded: boolean) {
  const r = rounded ? Math.min(4, h, w / 2) : 0;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
