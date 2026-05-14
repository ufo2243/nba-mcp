export const env = {
  statsBaseUrl: process.env.NBA_STATS_BASE_URL ?? "https://stats.nba.com/stats",
  liveBaseUrl: process.env.NBA_LIVE_BASE_URL ?? "https://cdn.nba.com/static/json/liveData",
  statsTimeoutMs: numberFromEnv("NBA_STATS_TIMEOUT_MS", 30_000),
  liveTimeoutMs: numberFromEnv("NBA_LIVE_TIMEOUT_MS", 10_000),
  maxRetries: numberFromEnv("NBA_MAX_RETRIES", 2),
  statsRateLimitMs: numberFromEnv("NBA_STATS_RATE_LIMIT_MS", 650),
  userAgent:
    process.env.NBA_USER_AGENT ??
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
};

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }

  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}
